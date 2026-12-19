import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getClientIp, rateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { validOrderIds } from '@/lib/order-catalog'

export const dynamic = 'force-dynamic'

// Only count matching profiles. No messages, creation or changes to the order.
export async function GET(request: NextRequest) {
  const { success } = rateLimit(getClientIp(request), 30, 60_000)
  if (!success) return rateLimitResponse()
  const params = new URL(request.url).searchParams
  const category = params.get('category')
  const subcategory = params.get('subcategory')
  if (!validOrderIds(category, subcategory))
    return NextResponse.json({ error: 'Выберите категорию и подкатегорию.' }, { status: 400 })
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
  const { data, error } = await db
    .from('subcategories')
    .select('id')
    .eq('id', subcategory)
    .eq('category_id', category)
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Не удалось загрузить категории.' }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Подкатегория не найдена.' }, { status: 400 })
  const { count, error: err } = await db
    .from('profile_subcategories')
    .select('profile_id,profiles!inner(role)', { count: 'exact', head: true })
    .eq('subcategory_id', subcategory)
    .eq('profiles.role', 'master')
  if (err) return NextResponse.json({ error: 'Не удалось подсчитать мастеров.' }, { status: 500 })
  return NextResponse.json({ total: count ?? 0 })
}
