import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'
import { imageUrl } from '../lib/imageUrl.js'
import { useItems } from '../lib/useItems.js'

const TABS = [
  { hash: '#admin', name: '유저' },
  { hash: '#admin/shop', name: '상점 추가' },
  { hash: '#admin/draw', name: '뽑기 추가' },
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
      {current.hash === '#admin/shop' && <AddItem key="shop" kind="shop" />}
      {current.hash === '#admin/draw' && <AddItem key="draw" kind="draw" />}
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

function AddItem({ kind }) {
  const isShop = kind === 'shop'
  const { items, error, reload } = useItems(kind)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  const pickImage = useCallback((event) => {
    const file = event.target.files[0]
    let problem = null
    if (file && !IMAGE_TYPES[file.type]) problem = 'PNG, WebP, GIF, JPG 이미지만 올릴 수 있어요.'
    else if (file?.size > MAX_IMAGE_BYTES) problem = '이미지는 2MB까지 올릴 수 있어요.'
    if (problem) event.target.value = ''
    setMessage(problem && { type: 'error', text: problem })
    setPreview(file && !problem ? URL.createObjectURL(file) : null)
  }, [])

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const { image, name, price } = Object.fromEntries(new FormData(form))
    setBusy(true)
    setMessage(null)

    const bucket = supabase.storage.from('items')
    const path = `${crypto.randomUUID()}.${IMAGE_TYPES[image.type]}`
    let { error } = await bucket.upload(path, image, { contentType: image.type, cacheControl: '31536000' })
    if (!error) {
      ;({ error } = await supabase.rpc('admin_add_item', {
        p_name: name.trim(),
        p_image_url: bucket.getPublicUrl(path).data.publicUrl,
        p_price: isShop ? Number(price) : null,
      }))
    }
    setBusy(false)
    if (error) {
      setMessage({ type: 'error', text: errorMessage(error) })
      return
    }
    form.reset()
    setPreview(null)
    setMessage({ type: 'info', text: `${name.trim()} 추가 완료!` })
    reload()
  }

  return (
    <>
      <form className="add-item" onSubmit={submit}>
        <label className="field">
          <span>이미지</span>
          <input name="image" type="file" accept={Object.keys(IMAGE_TYPES).join(',')} required onChange={pickImage} />
          {preview && <img src={preview} alt="고른 이미지 미리보기" />}
        </label>
        <label className="field">
          <span>이름</span>
          <input name="name" required maxLength={30} pattern=".*\S.*" autoComplete="off" />
        </label>
        {isShop && (
          <label className="field">
            <span>가격</span>
            <input name="price" type="number" inputMode="numeric" required min={1} max={1000000} step={1} placeholder="포인트" />
          </label>
        )}
        {!isShop && <p className="message muted">뽑기는 실루엣이 보이도록 배경이 투명한 이미지를 써 주세요.</p>}
        {message && <p className={`message ${message.type}`} role="status">{message.text}</p>}
        <button className="main-button" disabled={busy}>
          {busy ? '추가하는 중…' : isShop ? '상점에 추가' : '뽑기에 추가'}
        </button>
      </form>

      {error && <p className="notice error" role="alert">{errorMessage(error)}</p>}
      {items && <h2 className="list-title">{isShop ? '상점' : '뽑기'} 상품 {items.length}개</h2>}
      <ul className="shop">
        {items?.map((item) => (
          <li key={item.id} className="row">
            <img src={imageUrl(item.image_path)} alt="" />
            <h3 className="grow">{item.name}</h3>
            {isShop && <span className="value">{item.price.toLocaleString()}P</span>}
          </li>
        ))}
      </ul>
    </>
  )
}
