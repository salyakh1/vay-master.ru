import { createClient } from '@supabase/supabase-js'
import type { MasterScrollerItem } from '@/lib/scrollerApi'
import { LIST_PAGE_SIZE } from '@/lib/scrollerApi'
import { filterKey, type ProductFilters } from '@/lib/product-filters'
import { loadCatalog } from '@/lib/product-catalog-query'

function serverSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  )
}

/** Первая страница мастеров для SSR /search (без гео — гео догрузит клиент). */
export async function getInitialMastersForSearch(opts?: {
  q?: string
  category?: string
}): Promise<{ items: MasterScrollerItem[]; total: number }> {
  try {
    const supabase = serverSupabase()
    const limit = LIST_PAGE_SIZE
    let query = supabase
      .from('profiles')
      .select(
        'id, full_name, avatar_url, role, city, specialization, description, is_pro, pro_until, master_rating, master_reviews_count, master_lat, master_lng, profile_subcategories(subcategory:subcategories(name)), profile_services(service:services(id,name))',
        { count: 'exact' }
      )
      .eq('role', 'master')
      .order('master_rating', { ascending: false, nullsFirst: false })
      .range(0, limit - 1)

    if (opts?.q?.trim() || opts?.category) {
      // Текстовый и категорийный поиск считает клиент через /api/search/masters,
      // чтобы SSR не подмешивал совпадения по имени или описанию.
      return { items: [], total: 0 }
    }

    const { data, count, error } = await query
    if (error) {
      console.error('getInitialMastersForSearch', error)
      return { items: [], total: 0 }
    }
    const items = (data || []).map((row) => {
      const { phone: _phone, ...rest } = row as Record<string, unknown> & { phone?: string | null }
      void _phone
      return rest
    }) as unknown as MasterScrollerItem[]
    return {
      items,
      total: count ?? items.length,
    }
  } catch (e) {
    console.error('getInitialMastersForSearch', e)
    return { items: [], total: 0 }
  }
}

/** Геопозиция остаётся на устройстве. Для радиуса дождёмся координат. */
export async function getInitialProductsForCatalog(q: string, filters: ProductFilters) {
  if (filters.radius) return null
  try {
    const page = await loadCatalog(serverSupabase(), {
      filters, q, origin: null, offset: 0, limit: LIST_PAGE_SIZE,
    })
    return { ...page, key: filterKey(filters, q, null) }
  } catch (error) {
    console.error('getInitialProductsForCatalog', error)
    return null
  }
}
