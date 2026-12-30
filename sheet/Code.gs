// 구글 시트 연동. 시트의 확장 프로그램 > Apps Script에 전체를 붙여넣는다.
// 아래 두 값은 사이트에도 공개되는 값이다. 연동 암호는 여기에 적지 말고 메뉴에서 입력한다.
const SUPABASE_URL = 'https://fetluunwflnpbuovyeoy.supabase.co'
const SUPABASE_KEY = 'sb_publishable_qiJMZzydNlOf5rGccwNxnA_3WwJRHRB'

const SHEET_NAME = '유저 현황'
// 1행(숨김)에는 구분용 id, 2행에는 제목, 3행부터 유저가 들어간다
const BASE_COLUMNS = [
  ['user_id', 'user_id'],
  ['login_id', '아이디'],
  ['nickname', '닉네임'],
  ['total', '총 포인트'],
  ['attendance', '출석'],
  ['bonus', '추가 활동'],
  ['spent', '사용'],
]
const FIRST_ROW = 3

const MESSAGES = {
  BAD_TOKEN: '연동 암호가 맞지 않아요. 메뉴의 [연동 시작]에서 다시 입력하세요.',
  STALE: '그 사이 유저의 값이 바뀌어서 반영하지 않았어요. 새 숫자를 확인하고 다시 고치세요.',
  INVALID_NUMBER: '0 이상의 정수만 넣을 수 있어요.',
  USER_NOT_FOUND: '없어진 유저예요.',
  ITEM_NOT_FOUND: '없어진 상품이에요.',
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('사이트 연동')
    .addItem('지금 새로고침', 'refresh')
    .addItem('연동 시작', 'setup')
    .addToUi()
}

// 처음 한 번 실행: 연동 암호를 저장하고 자동 실행을 등록한다
function setup() {
  const ui = SpreadsheetApp.getUi()
  const answer = ui.prompt('연동 암호를 붙여넣으세요', ui.ButtonSet.OK_CANCEL)
  if (answer.getSelectedButton() !== ui.Button.OK) return
  // 시트를 같이 편집하는 사람에게도 보이지 않는 내 계정 전용 저장소
  PropertiesService.getUserProperties().setProperty('SHEET_TOKEN', answer.getResponseText().trim())
  refresh()

  const spreadsheet = SpreadsheetApp.getActive()
  ScriptApp.getProjectTriggers().forEach((trigger) => ScriptApp.deleteTrigger(trigger))
  ScriptApp.newTrigger('handleEdit').forSpreadsheet(spreadsheet).onEdit().create()
  ScriptApp.newTrigger('refresh').forSpreadsheet(spreadsheet).onOpen().create()
  ScriptApp.newTrigger('refresh').timeBased().everyMinutes(5).create()
  spreadsheet.toast('연동됐어요. 시트를 열 때와 5분마다 새로고침돼요.')
}

function refresh() {
  withLock(() => writeSheet(call('sheet_export', {})))
}

// 총 포인트나 아이템 개수 한 칸을 고치면 사이트에 반영한다
function handleEdit(e) {
  const sheet = e.range.getSheet()
  if (sheet.getName() !== SHEET_NAME) return
  withLock(() => {
    let message
    try {
      message = applyEdit(sheet, e)
    } catch (error) {
      message = error.message
    }
    // 성공하든 실패하든 사이트의 실제 값으로 다시 맞춘다
    writeSheet(call('sheet_export', {}))
    SpreadsheetApp.getActive().toast(message)
  })
}

function applyEdit(sheet, e) {
  const { range } = e
  if (range.getNumRows() > 1 || range.getNumColumns() > 1) return '한 번에 한 칸씩만 고칠 수 있어요.'
  const row = range.getRow()
  const field = String(sheet.getRange(1, range.getColumn()).getValue())
  const isTotal = field === 'total'
  const isBase = BASE_COLUMNS.some(([key]) => key === field)
  if (row < FIRST_ROW || !field || (isBase && !isTotal)) return '총 포인트와 아이템 개수만 고칠 수 있어요.'
  if (!/^\d+$/.test(e.value || '') || !/^\d+$/.test(e.oldValue || '')) return MESSAGES.INVALID_NUMBER

  call('sheet_set', {
    p_user_id: sheet.getRange(row, 1).getValue(),
    p_item_id: isTotal ? null : field,
    p_old: Number(e.oldValue),
    p_new: Number(e.value),
  })
  return `${sheet.getRange(row, 3).getValue()}: ${sheet.getRange(2, range.getColumn()).getValue()} ${e.oldValue} → ${e.value}`
}

function writeSheet(data) {
  const spreadsheet = SpreadsheetApp.getActive()
  let sheet = spreadsheet.getSheetByName(SHEET_NAME)
  if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME)
  const lastRow = sheet.getLastRow()
  const oldIds = lastRow ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String) : []
  if (lastRow && oldIds[0] !== 'user_id') {
    throw new Error(`'${SHEET_NAME}' 시트에 다른 내용이 있어요. 그 시트의 이름을 바꾼 뒤 다시 하세요.`)
  }

  // 이미 있는 상품의 열 위치는 그대로 두고 새 상품만 오른쪽에 붙인다
  const items = new Map(data.items.map((item) => [item.id, item.name]))
  const kept = oldIds.slice(BASE_COLUMNS.length).filter((id) => items.has(id))
  const itemIds = [...kept, ...[...items.keys()].filter((id) => !kept.includes(id))]

  const rows = [
    [...BASE_COLUMNS.map(([key]) => key), ...itemIds],
    [...BASE_COLUMNS.map(([, name]) => name), ...itemIds.map((id) => plainText(items.get(id)))],
    ...data.users.map((user) => [
      user.id,
      plainText(user.login_id),
      plainText(user.nickname),
      user.total,
      user.attendance,
      user.bonus,
      user.spent,
      ...itemIds.map((id) => user.items[id] || 0),
    ]),
  ]
  const width = rows[0].length
  if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns())
  if (sheet.getMaxRows() < rows.length) sheet.insertRowsAfter(sheet.getMaxRows(), rows.length - sheet.getMaxRows())
  sheet.getRange(1, 1, rows.length, width).setValues(rows)
  if (lastRow > rows.length) sheet.getRange(rows.length + 1, 1, lastRow - rows.length, width).clearContent()

  if (!lastRow) {
    sheet.hideRows(1)
    sheet.hideColumns(1)
    sheet.setFrozenRows(2)
    sheet.setFrozenColumns(3)
    sheet.getRange('2:2').setFontWeight('bold')
    sheet.getRange('E:G').setFontColor('#888888')
  }
}

// 닉네임이 =로 시작해도 수식으로 실행되지 않게 한다
function plainText(text) {
  return `'${text}`
}

function call(name, args) {
  const token = PropertiesService.getUserProperties().getProperty('SHEET_TOKEN')
  if (!token) throw new Error('메뉴의 [사이트 연동 > 연동 시작]을 먼저 실행하세요.')
  const response = UrlFetchApp.fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: SUPABASE_KEY },
    payload: JSON.stringify({ p_token: token, ...args }),
    muteHttpExceptions: true,
  })
  const text = response.getContentText()
  if (response.getResponseCode() >= 300) {
    let code = ''
    try {
      code = JSON.parse(text).message
    } catch (error) {
      // JSON이 아닌 오류 응답
    }
    throw new Error(MESSAGES[code] || `사이트에 연결하지 못했어요. (${response.getResponseCode()} ${code})`)
  }
  return text ? JSON.parse(text) : null
}

function withLock(work) {
  const lock = LockService.getDocumentLock()
  lock.waitLock(20000)
  try {
    work()
    SpreadsheetApp.flush()
  } finally {
    lock.releaseLock()
  }
}
