import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'
import { imageUrl } from '../lib/imageUrl.js'
import { useItems } from '../lib/useItems.js'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export default function DrawPage({ profile, reloadProfile }) {
  const { items, error, reload } = useItems('draw')
  const [cost, setCost] = useState(null)
  const [drawing, setDrawing] = useState(false)
  const [shownId, setShownId] = useState(null) // 무대에 보이는 상품
  const [revealed, setRevealed] = useState(false) // false면 실루엣
  const [message, setMessage] = useState(null)

  useEffect(() => {
    supabase.from('settings').select('draw_cost').single().then(({ data, error }) => {
      if (error) setMessage({ type: 'error', text: errorMessage(error) })
      else setCost(data.draw_cost)
    })
  }, [])

  if (!items || cost === null) {
    const text = error ? errorMessage(error) : message?.text
    return <p className={`notice ${text ? 'error' : ''}`}>{text ?? '불러오는 중…'}</p>
  }

  // 결과는 서버가 정하고, 실루엣은 그 결과에 맞춰 멈춘다
  async function draw() {
    setDrawing(true)
    setRevealed(false)
    setMessage(null)
    let result = null
    const request = supabase.rpc('draw_item').then((response) => (result = response))

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let last = shownId
      const show = async (id, ms) => {
        last = id
        setShownId(id)
        await wait(ms)
      }
      // 직전 실루엣과 다른 상품을 아무거나 고른다 (except도 피한다)
      const other = (except) => {
        const ids = items.map((item) => item.id).filter((id) => id !== last)
        const pool = ids.filter((id) => id !== except)
        const from = pool.length ? pool : ids.length ? ids : [last ?? items[0].id]
        return from[Math.floor(Math.random() * from.length)]
      }
      for (let i = 0; !result || i < 16; i++) await show(other(), 60)
      if (!result.error) {
        const slowing = 12
        for (let i = 1; i <= slowing; i++) {
          const beforeLast = i === slowing
          await show(other(beforeLast ? result.data.item_id : undefined), 60 + 440 * (i / slowing) ** 2)
        }
        await show(result.data.item_id, 700)
      }
    }
    await request
    await Promise.all([reload(), reloadProfile()])

    if (result.error) {
      setMessage({ type: 'error', text: errorMessage(result.error) })
    } else {
      const won = items.find((item) => item.id === result.data.item_id)
      setShownId(result.data.item_id)
      setRevealed(true)
      setMessage({ type: '', text: `${won?.name ?? '새 상품'} 당첨!` })
    }
    setDrawing(false)
  }

  const shown = items.find((item) => item.id === shownId) ?? items[0]

  let label = `${cost.toLocaleString()}P로 1번 뽑기`
  if (drawing) label = '뽑는 중…'
  else if (items.length === 0) label = '뽑을 상품이 없어요'
  else if (profile.total_points < cost) label = `${(cost - profile.total_points).toLocaleString()}P 더 필요해요`

  return (
    <>
      <div className="stage">
        {shown && (
          <img src={imageUrl(shown.image_path)} alt="" className={revealed ? 'won' : 'silhouette'} />
        )}
        <p className={`title ${message?.type ?? ''}`} role="status">{message?.text}</p>
      </div>
      <button
        className="main-button"
        onClick={draw}
        disabled={drawing || items.length === 0 || profile.total_points < cost}
      >
        {label}
      </button>
      <ul className="lineup" aria-label="나오는 상품">
        {items.map((item) => (
          <li key={item.id}>
            <img src={imageUrl(item.image_path)} alt={item.name} />
          </li>
        ))}
      </ul>
    </>
  )
}
