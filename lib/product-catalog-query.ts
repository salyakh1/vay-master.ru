import {resolveBranches} from './product-taxonomy'
import { productOr } from './product-search'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Product } from '@/types/db'
import { haversineKm } from './geo'
import { money, validPoint, type Point, type ProductFilters } from './product-filters'

export type CatalogPage = { items: Product[]; total: number }
export type CatalogRequest = {
  filters: ProductFilters
  q: string
  origin: Point | null
  offset: number
  limit: number
  countOnly?: boolean
  signal?: AbortSignal
}

const missingActive = new WeakSet<SupabaseClient>()
const fields = '*, seller:profiles!seller_id!inner(id, full_name, avatar_url, city)'
const geoFields = 'id, seller:profiles!seller_id!inner(seller_lat,seller_lng)'

export function inRadius(p: Point, seller: { seller_lat: number | null; seller_lng: number | null }, km: number) {
  const { seller_lat: lat, seller_lng: lng } = seller
  return lat != null && lng != null && validPoint({lat, lng}) && haversineKm(p.lat,p.lng,lat,lng) <= km
}

// Quote text values in PostgREST's OR grammar. Never let punctuation change the filter tree.
function like(s: string) {
  return JSON.stringify('%' + s.trim().replace(/[%*_]/g, ' ') + '%')
}

async function read(db: SupabaseClient, request: CatalogRequest, activeColumn: boolean): Promise<CatalogPage> {
  const { filters: f, origin, offset, limit, signal, countOnly, q } = request
  const branches=await resolveBranches(db,q,f.category,f.subs,signal)
  if(branches?.ids?.length===0)return {items:[],total:0}
  const geo = !!f.radius && validPoint(origin)
  function query(scan: boolean) {
    let sel = db.from('products')
      .select(scan ? geoFields : countOnly ? 'id, seller:profiles!seller_id!inner(id)' : fields, { count: 'exact' })
      .eq('in_stock', true)
      .or('stock_count.is.null,stock_count.gt.0')
      .eq('seller.role', 'seller')
    if (activeColumn) sel = sel.eq('is_active', true)
    if (branches?.extra.length && f.category) {
      const valid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
      if (![f.category,...f.subs,...branches.extra].every(id=>valid.test(id))) throw new Error('Неверный код фильтра')
      sel=sel.or('and(category_id.eq.'+f.category+',subcategory_id.in.('+f.subs.join(',')+')),subcategory_id.in.('+branches.extra.join(',')+')')
    } else {
      if (f.category) sel = sel.eq('category_id', f.category)
      if (f.subs.length) sel = sel.in('subcategory_id', [...f.subs,...(branches?.extra||[])])
    }
    if (f.min) sel = sel.gte('price', Number(money(f.min)))
    if (f.max) sel = sel.lte('price', Number(money(f.max)))
    if(branches?.ids)sel=sel.in('subcategory_id',branches.ids)
    else if (q.trim()) sel = sel.or(productOr(q))
    if (f.city.trim()) {
      const city = like(f.city)
      sel = sel.or('city.ilike.' + city + ',store_address.ilike.' + city, { referencedTable: 'seller' })
    }
    if (geo && origin && f.radius) {
      // Latitude band first. Exact distance below also works at the antimeridian.
      const dy = f.radius / 111
      sel = sel.gte('seller.seller_lat', origin.lat - dy).lte('seller.seller_lat', origin.lat + dy)
        .not('seller.seller_lng', 'is', null)
      const dx = dy / Math.cos((Math.abs(origin.lat) + dy) * Math.PI / 180)
      if (dx > 0 && Math.abs(origin.lng) + dx < 180) {
        sel = sel.gte('seller.seller_lng', origin.lng - dx).lte('seller.seller_lng', origin.lng + dx)
      }
    }
    if (f.sort !== 'newest') sel = sel.order('price', { ascending: f.sort === 'price_asc' })
    sel = sel.order('created_at', { ascending: false }).order('id', { ascending: true })
    if (signal) sel = sel.abortSignal(signal)
    return sel
  }

  // Only scan IDs and shop coordinates when a radius is active. Page AFTER distance filtering.
  if (geo && origin && f.radius) {
    let cursor = 0
    let total = 0
    const ids: string[] = []
    while (true) {
      signal?.throwIfAborted()
      const { data, count, error } = await query(true).range(cursor, cursor + 499)
      if (error) throw error
      const batch = (data || []) as unknown as { id: string; seller: { seller_lat: number; seller_lng: number } }[]
      for (const row of batch) {
        if (!row.seller || !inRadius(origin, row.seller, f.radius)) continue
        if (!countOnly && total >= offset && ids.length < limit) ids.push(row.id)
        total++
      }
      cursor += batch.length
      if (!batch.length || (count != null && cursor >= count)) break
    }
    if (ids.length === 0) return { items: [], total }
    const { data, error } = await query(false).in('id', ids)
    if (error) throw error
    return { items: (data || []) as unknown as Product[], total }
  }

  const { data, count, error } = await query(false).range(offset, offset + limit - 1)
  if (error) throw error
  return { items: countOnly ? [] : (data || []) as unknown as Product[], total: count ?? data?.length ?? 0 }
}

export async function loadCatalog(db: SupabaseClient, request: CatalogRequest): Promise<CatalogPage> {
  const active = !missingActive.has(db)
  try {
    return await read(db, request, active)
  } catch (err) {
    const e = err as { code?: string; message?: string }
    // Some installations only have in_stock. Do not swallow other schema or network errors.
    if (!active || e.code !== '42703' || !e.message?.includes('is_active')) throw err
    missingActive.add(db)
    return read(db, request, false)
  }
}
