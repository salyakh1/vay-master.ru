import { productPattern, productQuery, type SearchHit } from '@/lib/product-search'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { getClientIp, rateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { clarifySuggestions, parseSearchDomain, resolveCatalogSearch } from '@/lib/search-resolve'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
)

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { success } = rateLimit(getClientIp(request), 60, 60_000)
  if (!success) return rateLimitResponse()

  try {
    const searchParams = request.nextUrl.searchParams
    const query = (searchParams.get('q') || '').trim()
    const type = searchParams.get('type') || 'all'
    const forSearch = searchParams.get('for') === 'search'
    const forProducts = searchParams.get('for') === 'products'
    const selectedDomain = parseSearchDomain(searchParams.get('domain'))

    if (!query || query.length < 2) {
      return NextResponse.json(
        forSearch ? { suggestions: [], main: null, services: [] } : forProducts ? { suggestions: [] } : { suggestions: [] }
      )
    }

    if (forProducts) {
      const term = productQuery(query)
      if (term.length < 2) return NextResponse.json({ suggestions: [] })
      const pattern = productPattern(term)
      // Public shop directory only. The new client takes product hits from its filtered grid.
      const stores = await supabase.from('profiles').select('id,full_name,city')
        .eq('role', 'seller').filter('full_name', 'imatch', pattern)
        .order('full_name').order('city').order('id').limit(4)
      if (stores.error) return NextResponse.json({ suggestions: [] }, { status: 503 })
      const shops: SearchHit[] = (stores.data ?? []).map(s => ({
        type: 'shop', id: s.id, name: s.full_name, city: s.city,
      }))
      if (searchParams.get('scope') === 'shops') return NextResponse.json({ suggestions: shops })

      // Compatibility for clients using the combined autocomplete endpoint.
      const [subs, cats, goods] = await Promise.all([
        supabase.from('product_subcategories').select('id,name,category_id,product_categories(name)')
          .filter('name','imatch',pattern).order('name').limit(4),
        supabase.from('product_categories').select('id,name').filter('name','imatch',pattern).order('name').limit(3),
        supabase.from('products').select('id,name,product_categories(name)').eq('in_stock',true)
          .or('stock_count.is.null,stock_count.gt.0').filter('name','imatch',pattern).order('name').limit(3),
      ])
      if (subs.error || cats.error || goods.error) return NextResponse.json({ suggestions: [] }, { status: 503 })
      const parentName = (v: unknown) => ((Array.isArray(v) ? v[0] : v) as {name?: string} | null)?.name
      return NextResponse.json({ suggestions: [
        ...subs.data.map(x => ({ type:'subcategory', id:x.id, name:x.name, category_id:x.category_id, category_name:parentName(x.product_categories) })),
        ...cats.data.map(x => ({ type:'category', id:x.id, name:x.name })),
        ...goods.data.map(x => ({ type:'product', id:x.id, name:x.name, category_name:parentName(x.product_categories) })),
        ...shops,
      ] })
    }

    // Режим «поиск мастеров»: каталожные подсказки с путём и ID
    if (forSearch) {
      const resolved = await resolveCatalogSearch(supabaseAdmin, query, selectedDomain, 'suggest')
      const catalogHits = resolved.hits.map((hit) => ({
        id: hit.serviceId || hit.subcategoryId || hit.categoryId || hit.id,
        name: hit.name,
        label: hit.label,
        path: hit.path,
        type: hit.type,
        category_id: hit.categoryId || null,
        subcategory_id: hit.subcategoryId || null,
        service_id: hit.serviceId || null,
        category_name: hit.path,
        domain: hit.domain || null,
      }))
      const suggestions = [
        ...(resolved.clarify && !selectedDomain ? clarifySuggestions() : []),
        ...catalogHits,
      ]
      const mainOne = catalogHits.find((hit) => hit.type === 'subcategory' || hit.type === 'category') ?? null
      const servicesList = catalogHits.filter((hit) => hit.type === 'service')
      return NextResponse.json({
        suggestions,
        main: mainOne,
        services: servicesList,
        clarify: resolved.clarify && !selectedDomain,
        conflict: resolved.conflict,
        domain: resolved.domain || null,
      })
    }

    const suggestions: Array<{
      id: string
      name: string
      type:
        | 'master'
        | 'product'
        | 'service'
        | 'category'
        | 'subcategory'
        | 'product_category'
        | 'product_subcategory'
        | 'clarify'
      path?: string
      label?: string
      category_id?: string
      subcategory_id?: string
      service_id?: string
      domain?: string
    }> = []

    // Поиск мастеров
    if (type === 'all' || type === 'master') {
      try {
        const { data: masters } = await supabase
          .from('profiles')
          .select('id, full_name')
          .eq('role', 'master')
          .ilike('full_name', `%${query}%`)
          .limit(5)

        if (masters) {
          suggestions.push(
            ...masters.map((m) => ({
              id: m.id,
              name: m.full_name,
              type: 'master' as const,
            }))
          )
        }
      } catch (error) {
        console.error('Error fetching masters:', error)
      }
    }

    // Поиск товаров
    if (type === 'all' || type === 'product') {
      try {
        const { data: products } = await supabase
          .from('products')
          .select('id, name')
          .ilike('name', `%${query}%`)
          .eq('in_stock', true)
          .limit(5)

        if (products) {
          suggestions.push(
            ...products.map((p) => ({
              id: p.id,
              name: p.name,
              type: 'product' as const,
            }))
          )
        }
      } catch (error) {
        console.error('Error fetching products:', error)
      }
    }

    // Поиск услуг и веток каталога по общим правилам
    if (type === 'all' || type === 'master') {
      try {
        const resolved = await resolveCatalogSearch(supabaseAdmin, query, selectedDomain, 'suggest')
        if (resolved.clarify && !selectedDomain) {
          suggestions.push(
            ...clarifySuggestions().map((hit) => ({
              id: hit.id,
              name: hit.name,
              type: 'clarify' as const,
              path: hit.path,
              domain: hit.domain,
            }))
          )
        }
        for (const hit of resolved.hits) {
          if (hit.type === 'clarify') continue
          suggestions.push({
            id: hit.serviceId || hit.subcategoryId || hit.categoryId || hit.id,
            name: hit.name,
            type: hit.type,
            path: hit.path,
            label: hit.label,
            category_id: hit.categoryId,
            subcategory_id: hit.subcategoryId,
            service_id: hit.serviceId,
            domain: hit.domain,
          })
        }
      } catch (error) {
        console.error('Error fetching catalog suggestions:', error)
      }
    }

    // Поиск категорий и подкатегорий каталога товаров
    if (type === 'all' || type === 'product') {
      try {
        const [prodCatRes, prodSubRes] = await Promise.all([
          supabase.from('product_categories').select('id, name').ilike('name', `%${query}%`).limit(3),
          supabase.from('product_subcategories').select('id, name').ilike('name', `%${query}%`).limit(3),
        ])
        if (prodCatRes.data?.length) {
          suggestions.push(
            ...prodCatRes.data.map((c) => ({
              id: c.id,
              name: c.name,
              type: 'product_category' as const,
            }))
          )
        }
        if (prodSubRes.data?.length) {
          suggestions.push(
            ...prodSubRes.data.map((s) => ({
              id: s.id,
              name: s.name,
              type: 'product_subcategory' as const,
            }))
          )
        }
      } catch (error) {
        console.error('Error fetching product categories/subcategories:', error)
      }
    }

    // Ограничиваем общее количество подсказок
    return NextResponse.json({ suggestions: suggestions.slice(0, 10) })
  } catch (error) {
    console.error('Error in autocomplete API:', error)
    return NextResponse.json({ suggestions: [] }, { status: 500 })
  }
}

