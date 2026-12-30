// 시트 코드(sheet/Code.gs)를 가짜 시트에서 실행해 표 모양과 수정 처리를 확인한다
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const code = readFileSync(new URL('../../sheet/Code.gs', import.meta.url), 'utf8')

function load(data) {
  const cells = []
  const calls = []
  const toasts = []
  const at = (r, c) => cells[r - 1]?.[c - 1] ?? ''
  const range = (r, c, rows = 1, cols = 1) => ({
    getSheet: () => sheet, getRow: () => r, getColumn: () => c,
    getNumRows: () => rows, getNumColumns: () => cols,
    getValue: () => at(r, c),
    getValues: () => Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => at(r + i, c + j))),
    setValues: (values) => values.forEach((line, i) => {
      assert.equal(line.length, cols)
      // vm 안에서 만든 배열은 비교가 안 되므로 이쪽 배열로 옮긴다
      cells[r - 1 + i] = Array.from(line, (v) => (typeof v === 'string' ? v.replace(/^'/, '') : v))
    }),
    clearContent: () => cells.splice(r - 1, rows),
    setFontWeight() {}, setFontColor() {},
  })
  const sheet = {
    getName: () => '유저 현황', getLastRow: () => cells.length, getLastColumn: () => cells[0]?.length ?? 0,
    getMaxRows: () => 1000, getMaxColumns: () => 26, getRange: (...a) => range(...a),
    hideRows() {}, hideColumns() {}, setFrozenRows() {}, setFrozenColumns() {},
    insertColumnsAfter() {}, insertRowsAfter() {},
  }
  const context = vm.createContext({
    SpreadsheetApp: {
      getActive: () => ({ getSheetByName: () => sheet, toast: (m) => toasts.push(m) }),
      flush() {},
    },
    LockService: { getDocumentLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getUserProperties: () => ({ getProperty: () => 'token' }) },
    UrlFetchApp: {
      fetch: (url, options) => {
        const name = url.split('/').pop()
        const body = JSON.parse(options.payload)
        calls.push([name, body])
        const failure = name === 'sheet_set' && data.fail
        return {
          getResponseCode: () => (failure ? 400 : 200),
          getContentText: () => (failure ? JSON.stringify({ message: data.fail }) : name === 'sheet_set' ? '' : JSON.stringify(data)),
        }
      },
    },
  })
  vm.runInContext(code, context)
  const edit = (r, c, oldValue, value, rows = 1) => {
    calls.length = 0
    context.handleEdit({ range: range(r, c, rows), oldValue, value })
    return { sent: calls.find(([name]) => name === 'sheet_set')?.[1], toast: toasts.at(-1) }
  }
  return { cells, context, edit }
}

const user = (id, nickname, total, items = {}) =>
  ({ id, login_id: `${id}_login`, nickname, total, attendance: 10, bonus: total, spent: 10, items })
const sample = () => ({
  items: [{ id: 'pizza', name: '피자' }, { id: 'doll', name: '인형' }],
  users: [user('u1', '=1+1', 500, { doll: 2 }), user('u2', '나', 0)],
})

test('유저마다 포인트와 아이템 개수가 한 줄로 나온다', () => {
  const { cells, context } = load(sample())
  context.refresh()
  assert.deepEqual(cells[1].slice(1), ['아이디', '닉네임', '총 포인트', '출석', '추가 활동', '사용', '피자', '인형'])
  assert.deepEqual(cells[2], ['u1', 'u1_login', '=1+1', 500, 10, 500, 10, 0, 2])
  assert.equal(cells.length, 4)
})

test('새 상품은 오른쪽에 붙고 없어진 유저 줄은 지워진다', () => {
  const data = sample()
  const { cells, context } = load(data)
  context.refresh()
  data.items.unshift({ id: 'new', name: '새 상품' })
  data.users.pop()
  context.refresh()
  assert.deepEqual(cells[0].slice(7), ['pizza', 'doll', 'new'])
  assert.equal(cells.length, 3)
})

test('총 포인트와 아이템 개수를 고치면 이전 값과 함께 보낸다', () => {
  const { context, edit } = load(sample())
  context.refresh()
  assert.deepEqual(edit(3, 4, '500', '700').sent, { p_token: 'token', p_user_id: 'u1', p_item_id: null, p_old: 500, p_new: 700 })
  assert.deepEqual(edit(4, 9, '0', '3').sent, { p_token: 'token', p_user_id: 'u2', p_item_id: 'doll', p_old: 0, p_new: 3 })
})

test('잘못된 수정은 보내지 않는다', () => {
  const { context, edit } = load(sample())
  context.refresh()
  assert.equal(edit(3, 3, '가', '나').sent, undefined)
  assert.equal(edit(3, 5, '10', '20').sent, undefined)
  assert.equal(edit(2, 4, '총 포인트', '5').sent, undefined)
  assert.equal(edit(3, 4, '500', undefined).sent, undefined)
  assert.equal(edit(3, 4, '500', '-5').sent, undefined)
  assert.equal(edit(3, 4, undefined, undefined, 2).sent, undefined)
})

test('그 사이 값이 바뀌었으면 이유를 알려주고 실제 값으로 되돌린다', () => {
  const data = sample()
  const { cells, context, edit } = load(data)
  context.refresh()
  data.fail = 'STALE'
  data.users[0].total = 400
  assert.match(edit(3, 4, '500', '700').toast, /반영하지 않았어요/)
  assert.equal(cells[2][3], 400)
})
