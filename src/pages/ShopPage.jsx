import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'
import { imageUrl } from '../lib/imageUrl.js'
import { useItems } from '../lib/useItems.js'

export default function ShopPage({ profile, reloadProfile }) {
  const { items, error, reload } = useItems('shop')
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  async function run(name, args, success) {
    setBusy(true)
    const { data, error } = await supabase.rpc(name, args)
    setToast(error ? { type: 'error', text: errorMessage(error) } : { type: 'info', text: success(data) })
    await Promise.all([reload(), reloadProfile()])
    setBusy(false)
  }

  const buy = (item) =>
    run('purchase_item', { p_item_id: item.id, p_quantity: 1 }, () => `${item.name} 1개를 샀어요.`)
  const grantTestPoints = () =>
    run('grant_test_points', {}, (data) => `테스트용 ${data.points.toLocaleString()}포인트를 받았어요.`)

  return (
    <>
      {error && <p className="notice error" role="alert">{errorMessage(error)}</p>}
      {!items && !error && <p className="notice">불러오는 중…</p>}
      <ul className="shop">
        {/* 개발 서버(npm run dev)에서만 보이고 배포용 빌드에는 들어가지 않는다 */}
        {import.meta.env.DEV && (
          <li className="row">
            <span className="grow">테스트 포인트 1,000P</span>
            <button className="small-button" onClick={grantTestPoints} disabled={busy}>받기</button>
          </li>
        )}
        {items?.map((item) => (
            <li key={item.id} className="row">
              <img src={imageUrl(item.image_path)} alt="" />
              <div className="grow">
                <h3>{item.name}</h3>
                <p className="sub">
                  <strong>{item.price.toLocaleString()}P</strong>
                  {item.owned > 0 && <span>보유 {item.owned}</span>}
                </p>
              </div>
              <button
                className="small-button"
                onClick={() => buy(item)}
                disabled={busy || profile.total_points < item.price}
                aria-label={`${item.name} 구매, ${item.price}포인트`}
              >
                구매
              </button>
            </li>
        ))}
      </ul>
      <p className={`toast ${toast?.type ?? ''}`} role="status">{toast?.text}</p>
    </>
  )
}
