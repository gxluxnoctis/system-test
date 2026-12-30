import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errorMessage } from '../lib/errors.js'
import { imageUrl } from '../lib/imageUrl.js'

const COLUMNS = 4
const MIN_SLOTS = COLUMNS * 5

export default function InventoryPage() {
  const [owned, setOwned] = useState(null)
  const [error, setError] = useState(null)
  const [selectedId, setSelectedId] = useState(null)

  useEffect(() => {
    // 처음 얻은 순서대로. 판매가 끝난 상품도 가지고 있으면 보인다.
    Promise.all([
      supabase.from('inventory').select('item_id, quantity').order('acquired_at'),
      supabase.from('items').select('id, name, image_path'),
    ]).then(([inventory, items]) => {
      const failure = inventory.error ?? items.error
      if (failure) {
        setError(failure)
        return
      }
      const byId = new Map(items.data.map((item) => [item.id, item]))
      setOwned(inventory.data.map((row) => ({ ...byId.get(row.item_id), quantity: row.quantity })))
    })
  }, [])

  if (error) return <p className="notice error" role="alert">{errorMessage(error)}</p>
  if (!owned) return <p className="notice">불러오는 중…</p>

  const selected = owned.find((item) => item.id === selectedId) ?? owned[0]
  const slots = Math.max(MIN_SLOTS, Math.ceil(owned.length / COLUMNS) * COLUMNS)

  return (
    <>
      <p className="selected-item" role="status">
        {selected ? (
          <>
            <span>{selected.name}</span>
            <span>{selected.quantity.toLocaleString()}개</span>
          </>
        ) : (
          '아직 가진 게 없어요. 상점이나 뽑기에서 모아 보세요.'
        )}
      </p>
      <ul className="slots">
        {owned.map((item) => (
          <li key={item.id}>
            <button
              onClick={() => setSelectedId(item.id)}
              aria-pressed={item.id === selected.id}
              aria-label={`${item.name} ${item.quantity}개`}
            >
              <img src={imageUrl(item.image_path)} alt="" />
              {item.quantity > 1 && <span className="count">{item.quantity.toLocaleString()}</span>}
            </button>
          </li>
        ))}
        {Array.from({ length: slots - owned.length }, (_, i) => <li key={i} aria-hidden="true" />)}
      </ul>
    </>
  )
}
