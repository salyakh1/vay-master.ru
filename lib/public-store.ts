import type { SupabaseClient } from '@supabase/supabase-js'
import type { Product } from '@/types/db'
import { productKey } from './product-search'

export function groupOf(p: Product) {
  const name = p.category_ref?.name?.trim() || p.category?.trim() || 'Прочее'
  return { name, key: p.category_id || 'legacy:' + productKey(name) }
}

export function selection(items: Product[], category: string, query: string, sort: string) {
  const needle = productKey(query)
  const result = items.filter(
    (p) => (!category || groupOf(p).key === category) && productKey(p.name).includes(needle),
  )
  if (sort === 'asc' || sort === 'desc')
    result.sort((a, b) => (a.price - b.price) * (sort === 'asc' ? 1 : -1))
  return result
}

// Only the tile fields. Keep server order as the tie breaker for equal prices.
export async function readStore(db: SupabaseClient, id: string, signal: AbortSignal) {
  const result: Product[] = []
  let active = true
  for (;;) {
    signal.throwIfAborted()
    let req = db
      .from('products')
      .select(
        'id,seller_id,name,price,images,category,category_id,created_at,in_stock,stock_count,category_ref:product_categories(id,name,section)',
        { count: 'exact' },
      )
      .eq('seller_id', id)
      .eq('in_stock', true)
      .or('stock_count.is.null,stock_count.gt.0')
    if (active) req = req.eq('is_active', true)
    const { data, count, error } = await req
      .order('created_at', { ascending: false })
      .order('id')
      .range(result.length, result.length + 249)
      .abortSignal(signal)
    if (error) {
      if (active && !result.length && error.code === '42703' && error.message.includes('is_active')) {
        active = false
        continue
      }
      throw error
    }
    if (!data || count == null || (!data.length && result.length < count)) throw new Error('Incomplete store')
    result.push(...(data as unknown as Product[]))
    if (result.length >= count) {
      if (new Set(result.map((p) => p.id)).size !== result.length || result.length !== count)
        throw new Error('Store changed')
      return result
    }
  }
}
