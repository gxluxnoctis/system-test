import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase.js'

// 상점: 가격이 있는 상품, 뽑기: 뽑기 확률이 있는 상품
const QUERIES = {
  shop: (items) => items.eq('is_active', true).not('price', 'is', null).order('price').order('name'),
  draw: (items) => items.eq('is_active', true).gt('draw_weight', 0).order('name'),
}

export function useItems(kind) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  const reload = useCallback(async () => {
    const [found, inventory] = await Promise.all([
      QUERIES[kind](supabase.from('items').select('*')),
      supabase.from('inventory').select('item_id, quantity'),
    ])
    const failure = found.error ?? inventory.error
    setError(failure)
    if (failure) return
    const owned = new Map(inventory.data.map((row) => [row.item_id, row.quantity]))
    setItems(found.data.map((item) => ({ ...item, owned: owned.get(item.id) ?? 0 })))
  }, [kind])

  useEffect(() => {
    reload()
  }, [reload])

  return { items, error, reload }
}
