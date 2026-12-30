import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { asUser, createLocalDb } from './local-db.js'

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
let db

beforeEach(async () => {
  db = await createLocalDb()
  for (const [id, nickname] of [[A, '가'], [B, '나']]) {
    await db.query('insert into auth.users values ($1, $2, $3)', [id, { nickname }, `user_${id.slice(-1)}@id.invalid`])
  }
})

afterEach(() => db.close())

const grant = (n, id = A) => db.query(`select public.grant_bonus_points($1, $2, '테스트')`, [id, n])
const profile = async (id = A) =>
  (await db.query('select * from public.profiles where id = $1', [id])).rows[0]

test('출석은 하루 한 번만 되고 출석 포인트로 쌓인다', async () => {
  await asUser(db, A, 'select public.check_in()')
  await assert.rejects(asUser(db, A, 'select public.check_in()'), /ALREADY_CHECKED_IN/)
  const p = await profile()
  assert.equal(p.attendance_points, 10)
  assert.equal(p.total_points, 10)
})

test('총 포인트는 출석 + 추가 - 사용이다', async () => {
  await asUser(db, A, 'select public.check_in()')
  await grant(500)
  await asUser(db, A, `select public.purchase_item('pizza')`)
  const p = await profile()
  assert.deepEqual(
    [p.attendance_points, p.bonus_points, p.spent_points, p.total_points],
    [10, 500, 150, 360],
  )
})

test('포인트가 부족하거나 수량이 잘못되면 아무것도 바뀌지 않는다', async () => {
  await assert.rejects(asUser(db, A, `select public.purchase_item('pizza')`), /NOT_ENOUGH_POINTS/)
  await assert.rejects(asUser(db, A, 'select public.draw_item()'), /NOT_ENOUGH_POINTS/)
  await grant(10000)
  await assert.rejects(asUser(db, A, `select public.purchase_item('pizza', -1)`), /INVALID_QUANTITY/)
  assert.equal((await profile()).total_points, 10000)
})

test('가중치가 0인 상품은 뽑히지 않고, 뽑을 상품이 없으면 포인트를 쓰지 않는다', async () => {
  await grant(10000)
  await db.exec(`update public.items set draw_weight = 0 where id <> 'leblanc'`)
  for (let i = 0; i < 20; i++) {
    const [row] = await asUser(db, A, 'select public.draw_item() as r')
    assert.equal(row.r.item_id, 'leblanc')
  }
  await db.exec('update public.items set draw_weight = 0')
  await assert.rejects(asUser(db, A, 'select public.draw_item()'), /NO_DRAW_ITEMS/)
  assert.equal((await profile()).total_points, 8000)
})

test('같은 상품을 또 얻어도 처음 얻은 순서가 유지된다', async () => {
  await grant(10000)
  for (const id of ['pizza', 'carrot', 'pizza']) {
    await asUser(db, A, 'select public.purchase_item($1)', [id])
  }
  const rows = await asUser(db, A, 'select item_id, quantity from public.inventory order by acquired_at')
  assert.deepEqual(rows, [{ item_id: 'pizza', quantity: 2 }, { item_id: 'carrot', quantity: 1 }])
})

test('뽑기 확률이 가중치 비율에 가깝다', async () => {
  await grant(100000)
  await db.exec(`update public.items set draw_weight = 0;
                 update public.items set draw_weight = 90 where id = 'leblanc';
                 update public.items set draw_weight = 10 where id = 'han-nari'`)
  for (let i = 0; i < 1000; i++) await asUser(db, A, 'select public.draw_item()')
  const { rows } = await db.query(`select quantity from public.inventory where item_id = 'han-nari'`)
  assert.ok(rows[0].quantity > 50 && rows[0].quantity < 150, `10% 상품이 ${rows[0].quantity}/1000회`)
})

test('유저는 데이터를 직접 고치거나 남의 정보를 볼 수 없다', async () => {
  const denied = /permission denied/
  await assert.rejects(asUser(db, A, 'update public.profiles set bonus_points = 9999'), denied)
  await assert.rejects(asUser(db, A, `insert into public.attendances values ('${A}', '2020-01-01', 10)`), denied)
  await assert.rejects(asUser(db, A, 'update public.items set price = 1'), denied)
  await assert.rejects(asUser(db, A, `select public.grant_bonus_points('${A}', 9999, '')`), denied)
  const rows = await asUser(db, A, 'select id from public.profiles')
  assert.deepEqual(rows.map((r) => r.id), [A])
})

test('상점에는 음식 12개, 뽑기에는 인형 5개만 있고 인형은 살 수 없다', async () => {
  const { rows } = await db.query(`select count(*) filter (where price is not null)::int as shop,
    count(*) filter (where draw_weight > 0)::int as draw,
    count(*) filter (where price is not null and draw_weight > 0)::int as both from public.items`)
  assert.deepEqual(rows[0], { shop: 12, draw: 5, both: 0 })
  await grant(10000)
  await assert.rejects(asUser(db, A, `select public.purchase_item('leblanc')`), /ITEM_NOT_FOUND/)
})

test('테스트 포인트는 본인의 추가 포인트로만 쌓인다', async () => {
  await asUser(db, A, 'select public.grant_test_points()')
  assert.equal((await profile(A)).bonus_points, 1000)
  assert.equal((await profile(B)).total_points, 0)
})

test('관리자가 아니면 관리자 기능을 하나도 쓸 수 없다', async () => {
  const denied = /NOT_ADMIN/
  await assert.rejects(asUser(db, A, 'select * from public.admin_list_users()'), denied)
  await assert.rejects(asUser(db, A, `select public.admin_add_item('가짜', 'https://x/a.png', 1)`), denied)
  await assert.rejects(asUser(db, A, `insert into storage.objects values ('items', 'a.png')`), /row-level security/)
  await assert.rejects(asUser(db, A, `insert into public.admins values ('${A}')`), /permission denied/)
  await assert.rejects(asUser(db, A, 'select * from public.admins'), /permission denied/)
})

test('관리자는 전체 유저의 아이디와 포인트를 볼 수 있다', async () => {
  await db.query('insert into public.admins values ($1)', [A])
  await grant(70, B)
  const users = await asUser(db, A, 'select login_id, nickname, total_points, is_admin from public.admin_list_users() order by login_id')
  assert.deepEqual(users, [
    { login_id: 'user_a', nickname: '가', total_points: 0, is_admin: true },
    { login_id: 'user_b', nickname: '나', total_points: 70, is_admin: false },
  ])
})

test('관리자가 추가한 상품은 가격이 있으면 상점, 없으면 뽑기에 나온다', async () => {
  await db.query('insert into public.admins values ($1)', [A])
  await asUser(db, A, `insert into storage.objects values ('items', 'a.png')`)
  await assert.rejects(asUser(db, A, `insert into storage.objects values ('other', 'a.png')`), /row-level security/)

  const add = (name, price) =>
    asUser(db, A, 'select public.admin_add_item($1, $2, $3) as id', [name, 'https://x/a.png', price]).then((r) => r[0].id)
  const shopId = await add(' 사과 ', 30)
  const drawId = await add('새 인형', null)
  const { rows } = await db.query('select id, name, price, draw_weight from public.items where id = any($1) order by price', [[shopId, drawId]])
  assert.deepEqual(rows, [
    { id: shopId, name: '사과', price: 30, draw_weight: 0 },
    { id: drawId, name: '새 인형', price: null, draw_weight: 20 },
  ])
  await assert.rejects(add('', 30), /INVALID_ITEM/)
  await assert.rejects(add('공짜', 0), /INVALID_ITEM/)

  await grant(100, B)
  await asUser(db, B, 'select public.purchase_item($1)', [shopId])
  assert.equal((await profile(B)).total_points, 70)
})

// 시트처럼 로그인 없이 공개 키로 접속한다
const asSheet = (sql, params) =>
  db.transaction(async (tx) => {
    await tx.exec('set local role anon')
    return (await tx.query(sql, params)).rows
  })
const createToken = async () => (await db.query('select public.create_sheet_token() as t')).rows[0].t
const sheetSet = (token, item, before, after) =>
  asSheet('select public.sheet_set($1, $2, $3, $4, $5)', [token, A, item, before, after])

test('시트 연동은 암호가 맞아야만 되고 새로 만들면 이전 암호는 막힌다', async () => {
  await assert.rejects(asSheet('select public.sheet_export(null)'), /BAD_TOKEN/)
  const old = await createToken()
  const token = await createToken()
  await assert.rejects(asSheet('select public.sheet_export($1)', [old]), /BAD_TOKEN/)
  await assert.rejects(sheetSet(old, null, 0, 5), /BAD_TOKEN/)
  await assert.rejects(asSheet('select public.create_sheet_token()'), /permission denied/)
  await assert.rejects(asSheet('select * from public.sheet_tokens'), /permission denied/)
  await assert.rejects(asUser(db, A, 'select public.sheet_export($1)', [token]), /permission denied/)

  const [{ d }] = await asSheet('select public.sheet_export($1) as d', [token])
  assert.equal(d.items.length, 17)
  assert.deepEqual(d.users.map((u) => [u.login_id, u.nickname, u.total, u.items]), [['user_a', '가', 0, {}], ['user_b', '나', 0, {}]])
})

test('시트에서 고친 총 포인트가 그대로 반영되고, 그 사이 바뀐 값은 덮어쓰지 않는다', async () => {
  const token = await createToken()
  await asUser(db, A, 'select public.check_in()')
  const points = async () => {
    const p = await profile()
    return [p.attendance_points, p.bonus_points, p.spent_points, p.total_points]
  }
  await sheetSet(token, null, 10, 110)
  assert.deepEqual(await points(), [10, 100, 0, 110])
  await sheetSet(token, null, 110, 60)
  assert.deepEqual(await points(), [10, 50, 0, 60])
  await sheetSet(token, null, 60, 3)
  assert.deepEqual(await points(), [10, 0, 7, 3])
  await assert.rejects(sheetSet(token, null, 60, 999), /STALE/)
  await assert.rejects(sheetSet(token, null, 3, -1), /INVALID_NUMBER/)
  assert.equal((await profile()).total_points, 3)
  const { rows } = await db.query('select sum(amount)::int as sum from public.point_logs where user_id = $1', [A])
  assert.equal(rows[0].sum, 3)
})

test('시트에서 아이템을 주고, 개수를 바꾸고, 없앨 수 있다', async () => {
  const token = await createToken()
  const owned = async () => (await db.query('select item_id, quantity from public.inventory')).rows
  await sheetSet(token, 'leblanc', 0, 3)
  assert.deepEqual(await owned(), [{ item_id: 'leblanc', quantity: 3 }])
  await sheetSet(token, 'leblanc', 3, 1)
  assert.deepEqual(await owned(), [{ item_id: 'leblanc', quantity: 1 }])
  await sheetSet(token, 'leblanc', 1, 0)
  assert.deepEqual(await owned(), [])
  await assert.rejects(sheetSet(token, 'nothing', 0, 1), /ITEM_NOT_FOUND/)
})
