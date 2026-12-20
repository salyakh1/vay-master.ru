import type { SupabaseClient } from '@supabase/supabase-js'
import type { Product } from '@/types/db'
import { groupOf, selection } from './public-store'

export type Item = Product & { is_active?: boolean }
export const labels = { all: 'Все', live: 'В продаже', empty: 'Закончились', off: 'Сняты', hidden: 'Скрыты' }
export type Status = keyof typeof labels
export function status(p: Item): Status {
  if (p.is_active === false) return 'hidden'
  if (!p.in_stock) return 'off'
  if (p.stock_count != null && p.stock_count <= 0) return 'empty'
  return 'live'
}
export function groups(rows: Item[]) {
  const map = new Map<string, { key: string; name: string; count: number }>()
  for (const p of rows) {
    const g = groupOf(p)
    map.set(g.key, { ...g, count: (map.get(g.key)?.count || 0) + 1 })
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'))
}
export const initial = { q: '', category: '', sort: 'new', tab: 'all' as Status, limit: 12 }
export function inventory(rows: Item[], f: typeof initial) {
  const matching = selection(rows, f.category, f.q, f.sort) as Item[]
  const counts = { all: matching.length, live: 0, empty: 0, off: 0, hidden: 0 }
  for (const p of matching) counts[status(p)]++
  const filtered = matching.filter((p) => f.tab === 'all' || status(p) === f.tab)
  if (f.sort === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  if (f.sort === 'stock') filtered.sort((a, b) => (a.stock_count ?? Infinity) - (b.stock_count ?? Infinity))
  return { counts, total: filtered.length, visible: filtered.slice(0, f.limit) }
}
export async function readInventory(db: SupabaseClient, owner: string, signal: AbortSignal) {
  const rows: Item[] = []
  let active = true
  const fields =
    'id,seller_id,name,price,images,category,category_id,created_at,in_stock,stock_count,category_ref:product_categories(id,name,section)'
  for (;;) {
    signal.throwIfAborted()
    const { data, count, error } = await db
      .from('products')
      .select(fields + (active ? ',is_active' : ''), { count: 'exact' })
      .eq('seller_id', owner)
      .order('created_at', { ascending: false })
      .order('id')
      .range(rows.length, rows.length + 249)
      .abortSignal(signal)
    if (error) {
      if (!rows.length && active && error.code === '42703' && error.message.includes('is_active')) {
        active = false
        continue
      }
      throw error
    }
    if (count == null || !data || (!data.length && rows.length < count))
      throw new Error('Incomplete inventory')
    for (const row of data as unknown as Item[]) {
      if (row.seller_id !== owner) throw new Error('Unexpected owner')
      rows.push(row)
    }
    if (rows.length >= count) {
      if (rows.length !== count || new Set(rows.map((x) => x.id)).size !== count)
        throw new Error('Inventory changed')
      return rows
    }
  }
}
