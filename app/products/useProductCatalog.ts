import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { LIST_PAGE_SIZE } from '@/lib/scrollerApi'
import { filterKey, type Point, type ProductFilters } from '@/lib/product-filters'
import { loadCatalog, type CatalogPage } from '@/lib/product-catalog-query'

type Result = CatalogPage & { key: string; busy: boolean; error: boolean }
export type InitialCatalog = CatalogPage & { key: string }

export function useProductCatalog(filters: ProductFilters, q: string, origin: Point | null, initial?: InitialCatalog | null) {
  const key = filterKey(filters, q, origin)
  const request = useMemo(() => ({ filters, q, origin, limit: LIST_PAGE_SIZE }), [filters, q, origin])
  const seed = useRef(initial)
  const [state, set] = useState<Result>(() => ({
    items: initial?.items ?? [], total: initial?.total ?? 0, key: initial?.key ?? '',
    busy: !initial, error: false,
  }))
  const active = useRef<AbortController | null>(null)
  const fetchPage = useCallback(async (previous?: CatalogPage) => {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    const prev = previous ?? { items: [], total: 0 }
    set({ ...prev, key, error: false, busy: true })
    try {
      const page = await loadCatalog(supabase, {
        ...request, signal: controller.signal, offset: prev.items.length,
      })
      if (controller.signal.aborted) return
      const items = Array.from(new Map([...prev.items, ...page.items].map(p => [p.id, p])).values())
      if (previous && items.length === previous.items.length && page.total > items.length) {
        throw new Error('Страница каталога не обновилась')
      }
      set({ items: items.slice(0, page.total), total: page.total, key, busy: false, error: false })
    } catch {
      if (!controller.signal.aborted) set({ ...prev, key, busy: false, error: true })
    }
  }, [key, request])

  useEffect(() => {
    if (seed.current?.key === key) return () => active.current?.abort()
    seed.current = null
    const timer = window.setTimeout(() => void fetchPage(), request.q ? 220 : 0)
    return () => { window.clearTimeout(timer); active.current?.abort() }
  }, [key, fetchPage, request.q])

  const fresh = state.key === key
  const items = fresh ? state.items : []
  const loading = !fresh || (state.busy && !items.length)
  const failed = fresh && state.error
  return {
    products: items, loading, failed,
    loadingMore: fresh && state.busy && items.length > 0,
    totalCount: loading || (failed && !items.length) ? null : state.total,
    hasMore: fresh && items.length < state.total && !failed,
    loadMore: () => { if (fresh && !state.busy) void fetchPage(items.length ? state : undefined) },
  }
}
