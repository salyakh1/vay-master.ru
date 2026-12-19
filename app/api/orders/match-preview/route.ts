import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getClientIp, rateLimit, rateLimitResponse } from '@/lib/rate-limit'
import {
  parseSearchDomain,
  profileIdsForServices,
  resolveCatalogSearch,
} from '@/lib/search-resolve'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
)

export const dynamic = 'force-dynamic'

/**
 * GET /api/orders/match-preview?q=&service=&domain=
 * Тестовый подбор исполнителей без публикации заказа и без уведомлений.
 */
export async function GET(request: NextRequest) {
  const { success } = rateLimit(getClientIp(request), 30, 60_000)
  if (!success) return rateLimitResponse()

  try {
    const { searchParams } = new URL(request.url)
    const q = (searchParams.get('q') || '').trim()
    const serviceParam = searchParams.get('service') || ''
    const selectedDomain = parseSearchDomain(searchParams.get('domain'))
    let serviceIds = serviceParam ? serviceParam.split(',').map((s) => s.trim()).filter(Boolean) : []

    const resolved = q ? await resolveCatalogSearch(supabaseAdmin, q, selectedDomain, 'search') : null
    if (resolved?.clarify && !selectedDomain && serviceIds.length === 0) {
      return NextResponse.json({
        clarify: true,
        question: 'Где нужен мастер?',
        suggestions: resolved.hits,
        masters: [],
        total: 0,
      })
    }
    if (serviceIds.length === 0 && resolved?.serviceIds.length) {
      serviceIds = resolved.serviceIds
    }

    if (serviceIds.length > 0) {
      const { data: services } = await supabaseAdmin
        .from('services')
        .select('id, name, subcategory:subcategories(id, name, category:categories(id, name))')
        .in('id', serviceIds)
      const foundIds = (services || []).map((row: { id: string }) => row.id)
      if (foundIds.length !== serviceIds.length) {
        return NextResponse.json({ error: 'Услуга не найдена в справочнике' }, { status: 400 })
      }
    }

    const masterIds = await profileIdsForServices(supabaseAdmin, serviceIds)
    let masters: Array<{ id: string; full_name: string | null; city: string | null }> = []
    if (masterIds.length > 0) {
      const { data } = await supabaseAdmin
        .from('profiles')
        .select('id, full_name, city')
        .eq('role', 'master')
        .in('id', masterIds)
        .limit(20)
      masters = (data || []) as typeof masters
    }

    return NextResponse.json({
      clarify: false,
      serviceIds,
      suggestions: resolved?.hits || [],
      masters,
      total: masters.length,
    })
  } catch (error) {
    console.error('orders/match-preview:', error)
    return NextResponse.json({ error: 'Не удалось подобрать исполнителей' }, { status: 500 })
  }
}
