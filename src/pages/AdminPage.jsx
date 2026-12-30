import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'
import { imageUrl } from '../lib/imageUrl.js'
import { useItems } from '../lib/useItems.js'

const TABS = [
  { hash: '#admin', name: '유저' },
  { hash: '#admin/shop', name: '상점' },
  { hash: '#admin/draw', name: '뽑기' },
]
const IMAGE_TYPES = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/jpeg': 'jpg' }
const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export default function AdminPage({ hash }) {
  const [allowed, setAllowed] = useState(null)
  const [error, setError] = useState(null)

  // 화면을 가리는 용도일 뿐이고, 실제 권한은 DB 함수가 매번 다시 확인한다
  useEffect(() => {
    supabase.rpc('is_admin').then(({ data, error }) => {
      setError(error)
      setAllowed(data === true)
    })
  }, [])

  if (allowed === null) return <main className="page"><p className="notice">불러오는 중…</p></main>
  if (!allowed) {
    return (
      <main className="page">
        <p className="notice error" role="alert">
          {error ? errorMessage(error) : '관리자 계정으로 로그인해야 볼 수 있어요.'}
        </p>
        <footer className="foot">
          <a href="#attendance">사이트로 가기</a>
          <button className="text-button" onClick={() => supabase.auth.signOut()}>로그아웃</button>
        </footer>
      </main>
    )
  }

  const current = TABS.find((tab) => tab.hash === hash) ?? TABS[0]
  return (
    <main className="page">
      <header className="top title">
        <nav aria-label="관리자 메뉴">
          {TABS.map(({ hash, name }) => (
            <a key={hash} href={hash} aria-current={hash === current.hash ? 'page' : undefined}>{name}</a>
          ))}
        </nav>
      </header>
      {current.hash === '#admin' && <Users />}
      {current.hash === '#admin/shop' && <Items key="shop" kind="shop" />}
      {current.hash === '#admin/draw' && <Items key="draw" kind="draw" />}
      <footer className="foot">
        <a href="#attendance">사이트로 가기</a>
        <button className="text-button" onClick={() => supabase.auth.signOut()}>로그아웃</button>
      </footer>
    </main>
  )
}

function Users() {
  const [users, setUsers] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase.rpc('admin_list_users').then(({ data, error }) => {
      setError(error)
      setUsers(data)
    })
  }, [])

  if (error) return <p className="notice error" role="alert">{errorMessage(error)}</p>
  if (!users) return <p className="notice">불러오는 중…</p>
  return (
    <>
      <h2 className="list-title">유저 {users.length}명</h2>
      <ul>
        {users.map((user) => (
          <li key={user.id} className="row">
            <div className="grow">
              <h3>{user.nickname}</h3>
              <p className="sub">
                <span>{user.login_id}</span>
                {user.is_admin && <span>관리자</span>}
              </p>
            </div>
            <span className="value">{user.total_points.toLocaleString()}P</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function Items({ kind }) {
  const isShop = kind === 'shop'
  const { items, error, reload } = useItems(kind)
  const [editingId, setEditingId] = useState(null)
  const [savedId, setSavedId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  function open({ editing = null, deleting = null }) {
    setSavedId(null)
    setMessage(null)
    setEditingId(editing)
    setDeletingId(deleting)
  }

  async function remove(item) {
    setBusy(true)
    const { error } = await supabase.rpc('admin_delete_item', { p_id: item.id })
    if (!error) await reload()
    setBusy(false)
    setDeletingId(null)
    setMessage(error ? { type: 'error', text: errorMessage(error) } : { type: 'info', text: `${item.name} 삭제 완료!` })
  }

  return (
    <>
      <ItemForm isShop={isShop} onSaved={reload} />

      {error && <p className="notice error" role="alert">{errorMessage(error)}</p>}
      {items && <h2 className="list-title">{isShop ? '상점' : '뽑기'} 상품 {items.length}개</h2>}
      {message && <p className={`notice ${message.type}`} role="status">{message.text}</p>}
      <ul className="shop">
        {items?.map((item) => {
          const editing = editingId === item.id
          return (
            <li key={item.id}>
              <div className="row">
                <img src={imageUrl(item.image_path)} alt="" />
                <div className="grow">
                  <h3>{item.name}</h3>
                  <p className="sub" role="status">
                    {isShop && <strong>{item.price.toLocaleString()}P</strong>}
                    {savedId === item.id && <span>수정했어요</span>}
                  </p>
                </div>
                <button
                  className="small-button"
                  aria-expanded={editing}
                  aria-label={`${item.name} ${editing ? '수정 닫기' : '수정'}`}
                  onClick={() => open({ editing: editing ? null : item.id })}
                  disabled={busy}
                >
                  {editing ? '닫기' : '수정'}
                </button>
                <button
                  className="small-button"
                  aria-expanded={deletingId === item.id}
                  aria-label={`${item.name} 삭제`}
                  onClick={() => open({ deleting: item.id })}
                  disabled={busy}
                >
                  삭제
                </button>
              </div>
              {deletingId === item.id && (
                <div className="row confirm" role="group" aria-label={`${item.name} 삭제 확인`}>
                  <p className="grow">
                    정말 삭제할까요?
                    <span className="muted">이미 가진 유저의 인벤토리에는 남아요.</span>
                  </p>
                  <button className="small-button" onClick={() => open({})} disabled={busy}>취소</button>
                  <button className="small-button strong" onClick={() => remove(item)} disabled={busy}>삭제하기</button>
                </div>
              )}
              {editing && (
                <ItemForm
                  isShop={isShop}
                  item={item}
                  onSaved={async () => {
                    await reload()
                    setEditingId(null)
                    setSavedId(item.id)
                  }}
                />
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

// item 이 있으면 수정, 없으면 추가
function ItemForm({ isShop, item, onSaved }) {
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  function pickImage(event) {
    const file = event.target.files[0]
    let problem = null
    if (file && !IMAGE_TYPES[file.type]) problem = 'PNG, WebP, GIF, JPG 이미지만 올릴 수 있어요.'
    else if (file?.size > MAX_IMAGE_BYTES) problem = '이미지는 2MB까지 올릴 수 있어요.'
    if (problem) event.target.value = ''
    setMessage(problem && { type: 'error', text: problem })
    setPreview(file && !problem ? URL.createObjectURL(file) : null)
  }

  async function save(form) {
    const { image, name, price } = Object.fromEntries(new FormData(form))
    const values = { p_name: name.trim(), p_image_url: null, p_price: isShop ? Number(price) : null }
    if (image.size > 0) {
      const bucket = supabase.storage.from('items')
      const path = `${crypto.randomUUID()}.${IMAGE_TYPES[image.type]}`
      const { error } = await bucket.upload(path, image, { contentType: image.type, cacheControl: '31536000' })
      if (error) return error
      values.p_image_url = bucket.getPublicUrl(path).data.publicUrl
    }
    const { error } = item
      ? await supabase.rpc('admin_update_item', { p_id: item.id, ...values })
      : await supabase.rpc('admin_add_item', values)
    return error
  }

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const name = form.elements.name.value.trim()
    setBusy(true)
    setMessage(null)
    const error = await save(form)
    if (error) {
      setMessage({ type: 'error', text: errorMessage(error) })
    } else {
      if (!item) {
        form.reset()
        setPreview(null)
        setMessage({ type: 'info', text: `${name} 추가 완료!` })
      }
      await onSaved()
    }
    setBusy(false)
  }

  const label = item ? '저장' : isShop ? '상점에 추가' : '뽑기에 추가'
  return (
    <form className={`item-form ${item ? 'editing' : ''}`} onSubmit={submit}>
      <label className="field">
        <span>{item ? '새 이미지' : '이미지'}</span>
        <input name="image" type="file" accept={Object.keys(IMAGE_TYPES).join(',')} required={!item} onChange={pickImage} />
        {preview && <img src={preview} alt="고른 이미지 미리보기" />}
      </label>
      <label className="field">
        <span>이름</span>
        <input name="name" defaultValue={item?.name} required maxLength={30} pattern=".*\S.*" autoComplete="off" />
      </label>
      {isShop && (
        <label className="field">
          <span>가격</span>
          <input
            name="price"
            type="number"
            inputMode="numeric"
            defaultValue={item?.price}
            required
            min={1}
            max={1000000}
            step={1}
            placeholder="포인트"
          />
        </label>
      )}
      {item && <p className="message muted">이미지는 바꿀 때만 고르세요.</p>}
      {!item && !isShop && <p className="message muted">뽑기는 실루엣이 보이도록 배경이 투명한 이미지를 써 주세요.</p>}
      {message && <p className={`message ${message.type}`} role="status">{message.text}</p>}
      <button className="main-button" disabled={busy}>{busy ? '저장하는 중…' : label}</button>
    </form>
  )
}
