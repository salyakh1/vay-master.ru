import { NextRequest, NextResponse } from 'next/server'
import { getBearerUser, getServiceClient } from '@/lib/api-auth'
import { getClientIp, rateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { parseProduct, checkPair, uuid, validImages } from '@/lib/product-editor'

export const dynamic = 'force-dynamic'
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

async function save(request: NextRequest, editing: boolean) {
  const { success } = rateLimit('products-create:' + getClientIp(request), 20, 60000)
  if (!success) return rateLimitResponse()
  const user = await getBearerUser(request)
  if (!user) return fail('Войдите в аккаунт', 401)
  const admin = getServiceClient()
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (profileError) return fail('Не удалось проверить профиль', 503)
  if (profile?.role !== 'seller') return fail('Товары доступны для изменения только продавцам', 403)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('Некорректные данные')
  const id = editing ? body.id : body.draft_id
  if ((editing || id != null) && !uuid(id)) return fail('Некорректный идентификатор')
  let fields
  try {
    fields = parseProduct(body)
  } catch (e) {
    return fail((e as Error).message)
  }
  const { data: category, error: catError } = await admin
    .from('product_categories')
    .select('name')
    .eq('id', fields.category_id)
    .maybeSingle()
  const { data: sub, error: subError } = await admin
    .from('product_subcategories')
    .select('id,category_id')
    .eq('id', fields.subcategory_id)
    .maybeSingle()
  if (catError || subError) return fail('Не удалось проверить каталог. Повторите попытку', 503)
  if (!category) return fail('Категория недоступна')
  try {
    checkPair(fields.category_id, fields.subcategory_id, sub)
  } catch (e) {
    return fail((e as Error).message)
  }
  let previous: string[] = []
  if (editing) {
    const { data: original, error } = await admin
      .from('products')
      .select('images')
      .eq('id', id)
      .eq('seller_id', user.id)
      .maybeSingle()
    if (error) return fail('Не удалось проверить товар', 503)
    if (!original) return fail('Товар не найден или у вас нет доступа', 404)
    previous = original.images || []
  }
  const prefix = admin.storage
    .from('product-images')
    .getPublicUrl(user.id + '/photo.jpg')
    .data.publicUrl.slice(0, -9)
  const images = body.images
  if (!validImages(images, prefix, previous))
    return fail('Проверьте фотографии. Допускается до 10 разных снимков из вашего хранилища')
  const payload = { ...fields, category: category.name, images }
  const query = editing
    ? admin.from('products').update(payload).eq('id', id).eq('seller_id', user.id)
    : admin.from('products').insert({ ...payload, seller_id: user.id, ...(id ? { id } : {}) })
  const { data, error } = await query.select('id').maybeSingle()
  if (!editing && id && error?.code === '23505') {
    const { data: prior } = await admin
      .from('products')
      .select('id')
      .eq('id', id)
      .eq('seller_id', user.id)
      .maybeSingle()
    if (prior) return NextResponse.json({ id: prior.id, repeated: true })
  }
  if (error) return fail('Товар не удалось сохранить. Проверьте данные и повторите попытку', 500)
  if (!data) return fail('Товар недоступен', 404)
  return NextResponse.json({ id: data.id })
}
export function POST(request: NextRequest) {
  return save(request, false)
}
export function PATCH(request: NextRequest) {
  return save(request, true)
}
