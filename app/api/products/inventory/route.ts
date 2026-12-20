import { NextRequest, NextResponse } from 'next/server'
import { getBearerUser, getServiceClient } from '@/lib/api-auth'
import { getClientIp, rateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { parseStock, uuid } from '@/lib/product-editor'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
export async function PATCH(request: NextRequest) {
  if (!rateLimit('inventory:' + getClientIp(request), 60, 60000).success) return rateLimitResponse()
  const user = await getBearerUser(request)
  if (!user) return fail('Войдите в аккаунт', 401)
  const db = getServiceClient()
  const profile = await db.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (profile.error) return fail('Не удалось проверить профиль', 503)
  if (profile.data?.role !== 'seller') return fail('Требуется профиль продавца', 403)
  const body = await request.json().catch(() => null)
  if (
    !uuid(body?.id) ||
    !body.before ||
    body.stock_count === undefined ||
    !Number.isFinite(body.before.price) ||
    typeof body.before.in_stock !== 'boolean' ||
    (body.before.stock_count !== null && !Number.isInteger(body.before.stock_count))
  )
    return fail('Обновите список товаров', 400)
  let patch
  try {
    patch = parseStock(body)
  } catch (e) {
    return fail((e as Error).message, 400)
  }
  let query = db
    .from('products')
    .update(patch)
    .eq('id', body.id)
    .eq('seller_id', user.id)
    .eq('price', body.before.price)
    .eq('in_stock', body.before.in_stock)
  query =
    body.before.stock_count === null
      ? query.is('stock_count', null)
      : query.eq('stock_count', body.before.stock_count)
  const { data, error } = await query.select('id,price,stock_count,in_stock').maybeSingle()
  if (error) return fail('Сохранение не подтверждено. Обновите список.', 503)
  if (!data) return fail('Товар изменён или недоступен. Обновите список.', 409)
  return NextResponse.json(data)
}
