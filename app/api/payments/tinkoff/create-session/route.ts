import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getPaymentOrderSettings } from '@/lib/payment-settings-server'
import { sameOrderDraft, validOrderPhotos, validOrderIds, type Draft } from '@/lib/order-catalog'
import { validateOrderFields } from '@/lib/order-validation'
import { getClientIp, rateLimit, rateLimitResponse } from '@/lib/rate-limit'

const supabaseAnon = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

const supabaseService = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const { success } = rateLimit(`tinkoff-create:${getClientIp(request)}`, 15, 60_000)
  if (!success) return rateLimitResponse()

  try {
    const authHeader = request.headers.get('authorization')
    const jwt = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
    if (!jwt) {
      return NextResponse.json({ error: 'Не авторизован' }, { status: 401 })
    }

    const {
      data: { user },
      error: authError,
    } = await supabaseAnon().auth.getUser(jwt)
    if (authError || !user) {
      return NextResponse.json({ error: 'Не авторизован' }, { status: 401 })
    }

    const settings = await getPaymentOrderSettings()
    if (settings.orderPaymentProvider !== 'tinkoff') {
      return NextResponse.json(
        { error: 'Выбранный банк/провайдер для заказов пока не реализован' },
        { status: 400 },
      )
    }
    if (!settings.paymentTinkoffEnabled || !settings.tinkoffEnvConfigured) {
      return NextResponse.json({ error: 'Оплата Тинькофф отключена' }, { status: 400 })
    }

    const body = (await request.json()) as Draft
    if (
      !body ||
      !validOrderIds(body.category_id, body.subcategory_id) ||
      'service_id' in body ||
      'service' in body
    ) {
      return NextResponse.json({ error: 'Выберите категорию и подкатегорию' }, { status: 400 })
    }
    if (!validOrderPhotos(body.imageUrls ?? [])) {
      return NextResponse.json({ error: 'Допускается до 3 фотографий' }, { status: 400 })
    }
    if (
      typeof body.location?.city !== 'string' ||
      !body.location.city.trim() ||
      typeof body.location.address !== 'string' ||
      !body.location.address.trim()
    ) {
      return NextResponse.json({ error: 'Укажите город и адрес' }, { status: 400 })
    }
    if (
      body.budget != null &&
      (!Number.isFinite(body.budget) || body.budget <= 0 || body.budget > 99999999.99)
    ) {
      return NextResponse.json({ error: 'Проверьте бюджет' }, { status: 400 })
    }
    const admin = supabaseService()
    const [root, leaf] = await Promise.all([
      admin.from('categories').select('name').eq('id', body.category_id).maybeSingle(),
      admin
        .from('subcategories')
        .select('id')
        .eq('id', body.subcategory_id)
        .eq('category_id', body.category_id)
        .maybeSingle(),
    ])
    if (root.error || leaf.error)
      return NextResponse.json({ error: 'Не удалось проверить категорию' }, { status: 503 })
    if (!root.data || !leaf.data)
      return NextResponse.json({ error: 'Подкатегория не найдена в выбранной категории' }, { status: 400 })
    const validated = validateOrderFields({
      title: body.title,
      description: body.description,
      category: root.data.name,
    })
    if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 })

    const amountKopecks = Math.round(settings.orderPublicationPriceRub * 100)
    if (amountKopecks <= 0) {
      return NextResponse.json({ error: 'Некорректная сумма' }, { status: 400 })
    }

    const payload = {
      title: validated.title,
      description: validated.description,
      category: validated.category,
      category_id: body.category_id,
      subcategory_id: body.subcategory_id,
      location: {
        city: body.location.city.trim(),
        address: body.location.address.trim(),
      },
      budget: body.budget ?? null,
      imageUrls: Array.isArray(body.imageUrls) ? body.imageUrls : [],
    }

    // Идемпотентность: переиспользуем свежую pending-сессию с тем же черновиком
    const since = new Date(Date.now() - 30 * 60 * 1000).toISOString()
    const { data: pendingRows } = await admin
      .from('payment_sessions')
      .select('id, payload, created_at')
      .eq('user_id', user.id)
      .eq('kind', 'order_publication')
      .eq('amount_kopecks', amountKopecks)
      .eq('status', 'pending')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(10)

    const reuse = (pendingRows || []).find((row) =>
      sameOrderDraft((row.payload || {}) as Partial<Draft>, payload),
    )
    if (reuse) {
      return NextResponse.json({ sessionId: reuse.id })
    }

    const { data: row, error: insError } = await admin
      .from('payment_sessions')
      .insert({
        user_id: user.id,
        kind: 'order_publication',
        payload,
        amount_kopecks: amountKopecks,
        status: 'pending',
      })
      .select('id')
      .single()

    if (insError || !row) {
      console.error('payment_sessions insert', insError)
      return NextResponse.json(
        { error: 'Не удалось создать сессию оплаты. Выполните SQL: supabase/payment_sessions.sql' },
        { status: 500 },
      )
    }

    return NextResponse.json({ sessionId: row.id })
  } catch (e: any) {
    console.error('create-session', e)
    return NextResponse.json({ error: e?.message || 'Ошибка' }, { status: 500 })
  }
}
