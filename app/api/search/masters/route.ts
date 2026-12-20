import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getClientIp, rateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { haversineKm } from '@/lib/geo'
import { stripPhone } from '@/lib/guest-access'
import { geocodeQuery } from '@/lib/geocode-server'
import { findMasterIdsServingLocation } from '@/lib/masters-serve-location'
import {
  parseSearchDomain,
  profileIdsForCategory,
  profileIdsForServices,
  profileIdsForSubcategories,
  resolveCatalogSearch,
} from '@/lib/search-resolve'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAdmin = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
})

export const dynamic = 'force-dynamic'

const ITEMS_PER_PAGE = 20
const MAX_LOCATION_FETCH = 2000

function stripPhonesAlways<T extends { phone?: string | null }>(masters: T[]): T[] {
  return masters.map((m) => stripPhone(m) as T)
}

function uniqueIds(ids: string[]): string[] {
  return Array.from(new Set(ids.filter(Boolean)))
}

const PROFILE_SELECT = `
  *,
  profile_subcategories (
    subcategory:subcategories (id, name, slug, category:categories (id, name, slug))
  ),
  profile_services (
    price,
    price_unit,
    service:services (id, name, slug, subcategory:subcategories (id, name, slug, category:categories (id, name, slug)))
  ),
  master_rating,
  master_reviews_count
`

/**
 * GET /api/search/masters?q=&city=&category=&subcategory=&service=&domain=&lat=&lng=&radius_km=&page=1
 * Поиск мастеров: каталог, точная услуга, фильтры, сортировка по расстоянию.
 */
export async function GET(request: NextRequest) {
  const { success } = rateLimit(getClientIp(request), 60, 60_000)
  if (!success) return rateLimitResponse()

  try {
    const { searchParams } = new URL(request.url)
    const q = (searchParams.get('q') || '').trim()
    const city = (searchParams.get('city') || '').trim()
    const category = searchParams.get('category') || ''
    const subcategory = searchParams.get('subcategory') || ''
    const serviceParam = searchParams.get('service') || ''
    const serviceIds = serviceParam ? serviceParam.split(',').map((s) => s.trim()).filter(Boolean) : []
    const selectedDomain = parseSearchDomain(searchParams.get('domain'))
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get('limit') || String(ITEMS_PER_PAGE), 10))
    )
    const lat = Number(searchParams.get('lat')?.trim() || NaN)
    const lng = Number(searchParams.get('lng')?.trim() || NaN)
    const hasLocation = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180
    const unbounded = searchParams.get('unbounded') === '1'
    const radiusKm = unbounded
      ? Number.POSITIVE_INFINITY
      : Math.min(200, Math.max(1, Number(searchParams.get('radius_km')) || 50))
    const hasTextOrFilters = !!(q || city || category || subcategory || serviceIds.length > 0 || selectedDomain)

    const from = (page - 1) * limit

    let profileIds: string[] | null = null
    let matchedServiceIds: string[] = [...serviceIds]
    let clarify = false
    let conflict = false
    let emptyReason: 'clarify' | 'no_masters' | 'no_match' | null = null
    let suggestions: unknown[] = []

    if (serviceIds.length === 0 && q) {
      const resolved = await resolveCatalogSearch(supabaseAdmin, q, selectedDomain, 'search')
      clarify = resolved.clarify && !selectedDomain && !category && !subcategory
      conflict = resolved.conflict
      suggestions = resolved.hits
      if (clarify) {
        return NextResponse.json({
          masters: [],
          hasMore: false,
          total: 0,
          clarify: true,
          conflict,
          question: 'Где нужен мастер?',
          suggestions,
          matchedServiceIds: [],
          emptyReason: 'clarify',
        })
      }
      if (resolved.serviceIds.length > 0) {
        matchedServiceIds = resolved.serviceIds
        profileIds = await profileIdsForServices(supabaseAdmin, resolved.serviceIds)
        if (profileIds.length === 0) emptyReason = 'no_masters'
      } else {
        const { data: named } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .eq('role', 'master')
          .ilike('full_name', `%${q}%`)
        profileIds = uniqueIds((named || []).map((row: { id: string }) => row.id))
        if (profileIds.length === 0) emptyReason = 'no_match'
      }
    }

    let filteredIds: string[] | null = null
    if (serviceIds.length > 0) {
      filteredIds = await profileIdsForServices(supabaseAdmin, serviceIds)
      matchedServiceIds = serviceIds
      if (filteredIds.length === 0) emptyReason = 'no_masters'
    } else if (subcategory) {
      filteredIds = await profileIdsForSubcategories(supabaseAdmin, [subcategory])
    } else if (category) {
      filteredIds = await profileIdsForCategory(supabaseAdmin, category)
    }

    let finalProfileIds: string[] | null = null
    if (profileIds && filteredIds) {
      finalProfileIds = profileIds.filter((id) => filteredIds!.includes(id))
    } else if (profileIds) {
      finalProfileIds = profileIds
    } else if (filteredIds) {
      finalProfileIds = filteredIds
    }

    if (city) {
      let cityMatchIds: string[] = []
      const { data: cityData } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('role', 'master')
        .ilike('city', `%${city}%`)
      cityMatchIds = (cityData || []).map((r: { id: string }) => r.id)

      let serveIds: string[] = []
      try {
        const geo = await geocodeQuery(city)
        if (geo?.lat != null && geo?.lng != null) {
          serveIds = await findMasterIdsServingLocation(Number(geo.lat), Number(geo.lng))
        }
      } catch (geoErr) {
        console.error('search/masters geocode/serve-location failed:', geoErr)
      }
      const locationIds = Array.from(new Set([...cityMatchIds, ...serveIds]))
      if (locationIds.length > 0) {
        finalProfileIds = finalProfileIds
          ? finalProfileIds.filter((id) => locationIds.includes(id))
          : locationIds
      } else {
        finalProfileIds = []
      }
    }

    if (finalProfileIds && finalProfileIds.length === 0) {
      return NextResponse.json({
        masters: [],
        hasMore: false,
        total: 0,
        clarify,
        conflict,
        suggestions,
        matchedServiceIds,
        emptyReason: emptyReason || 'no_masters',
      })
    }

    let queryBuilder = supabaseAdmin
      .from('profiles')
      .select(PROFILE_SELECT, hasLocation ? undefined : { count: 'exact' })
      .eq('role', 'master')

    if (finalProfileIds && finalProfileIds.length > 0) {
      queryBuilder = queryBuilder.in('id', finalProfileIds)
    }

    if (hasLocation) {
      const { data: masters, error } = await queryBuilder.limit(MAX_LOCATION_FETCH)
      if (error) throw error

      let list = (masters || []).map((m: any) => {
        const mLat = m.master_lat != null ? Number(m.master_lat) : NaN
        const mLng = m.master_lng != null ? Number(m.master_lng) : NaN
        const distance_km =
          Number.isFinite(mLat) && Number.isFinite(mLng)
            ? Math.round(haversineKm(lat, lng, mLat, mLng) * 10) / 10
            : null
        return { ...m, distance_km }
      })

      if (Number.isFinite(radiusKm)) {
        list = list.filter((m) => m.distance_km == null || m.distance_km <= radiusKm)
      }

      list.sort((a, b) => {
        const aMatch = matchedServiceIds.length > 0 && (a.profile_services || []).some((row: any) => matchedServiceIds.includes(row.service?.id))
        const bMatch = matchedServiceIds.length > 0 && (b.profile_services || []).some((row: any) => matchedServiceIds.includes(row.service?.id))
        if (aMatch !== bMatch) return aMatch ? -1 : 1
        const da = a.distance_km ?? Number.POSITIVE_INFINITY
        const db = b.distance_km ?? Number.POSITIVE_INFINITY
        if (da !== db) return da - db
        return (b.master_rating ?? 0) - (a.master_rating ?? 0)
      })

      const total = list.length
      const pageSlice = stripPhonesAlways(list.slice(from, from + limit))
      const hasMore = from + limit < total
      return NextResponse.json({
        masters: pageSlice,
        hasMore,
        total,
        clarify,
        conflict,
        suggestions,
        matchedServiceIds,
        emptyReason: total === 0 ? emptyReason || (hasTextOrFilters ? 'no_masters' : null) : null,
      })
    }

    queryBuilder = queryBuilder.range(from, from + limit - 1)

    const { data: masters, error, count } = await queryBuilder

    if (error) throw error

    const list = stripPhonesAlways((masters || []) as any[])
    list.sort((a, b) => (b.master_rating ?? 0) - (a.master_rating ?? 0))
    const hasMore = list.length === limit && (count || 0) > page * limit

    return NextResponse.json({
      masters: list,
      hasMore,
      total: count || 0,
      clarify,
      conflict,
      suggestions,
      matchedServiceIds,
      emptyReason: (count || 0) === 0 ? emptyReason || (hasTextOrFilters ? 'no_masters' : null) : null,
    })
  } catch (e) {
    console.error('search/masters error:', e)
    return NextResponse.json(
      { error: 'Ошибка поиска мастеров' },
      { status: 500 }
    )
  }
}
