import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { POST as create } from '@/app/api/payments/tinkoff/create-session/route'
import { POST as webhook } from '@/app/api/payments/tinkoff/notification/route'
import type { Draft } from '@/lib/order-catalog'

const db = vi.hoisted(() => ({
  category: '90000000-0000-4000-8000-000000000001',
  child: '90000000-0000-4000-8000-000000000002',
  sessions: [] as Array<{ id: string; payload: Draft; status: string }>,
  orders: [] as Array<Record<string, unknown>>,
}))
vi.mock('@/lib/tinkoff', () => ({ tinkoffVerifyNotificationToken: () => true }))
vi.mock('@/lib/proSubscription', () => ({ extendProByDays: vi.fn() }))
vi.mock('@/lib/notify', () => ({ notifyUser: vi.fn() }))
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => ({ success: true }), getClientIp: () => '' }))
vi.mock('@/lib/payment-settings-server', () => ({
  getPaymentOrderSettings: async () => ({
    orderPaymentProvider: 'tinkoff',
    paymentTinkoffEnabled: true,
    tinkoffEnvConfigured: true,
    orderPublicationPriceRub: 200,
  }),
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'author' } } }) },
    from(table: string) {
      const source: Record<string, object[]> = {
        categories: [{ id: db.category, name: 'Отделка и ремонт' }],
        subcategories: [{ id: db.child, category_id: db.category }],
        payment_sessions: db.sessions,
        orders: db.orders,
      }
      const records = source[table]
      let rows = records.slice()
      let patch: object | undefined
      const run = () => {
        if (patch) rows.forEach((item) => Object.assign(item, patch))
        return { data: rows }
      }
      return {
        select() {
          return this
        },
        gte() {
          return this
        },
        order() {
          return this
        },
        limit: run,
        eq(k: string, v: unknown) {
          rows = rows.filter((x) => Reflect.get(x, k) === v)
          return this
        },
        insert(value: object) {
          const row = { id: String(records.length + 1), ...value }
          records.push(row)
          rows = [row]
          return this
        },
        update(value: object) {
          patch = value
          return this
        },
        single: () => ({ data: run().data[0] }),
        maybeSingle: () => ({ data: run().data[0] }),
        then(resolve: (v: unknown) => void) {
          resolve(run())
        },
      }
    },
  }),
}))
const order: Draft = {
  title: 'Уложить ламинат',
  description: 'Две комнаты и коридор. Материалы уже купили.',
  location: { city: 'Грозный', address: 'Центр' },
  category: 'Игнорировать',
  category_id: db.category,
  subcategory_id: db.child,
  imageUrls: ['1', '2', '3'],
}
function request(data: unknown) {
  return new Request('http://localhost/test', {
    method: 'POST',
    headers: { authorization: 'Bearer demo' },
    body: JSON.stringify(data),
  })
}
describe('Публикация с оплатой на тестовых данных', () => {
  beforeEach(() => {
    db.sessions.length = 0
    db.orders.length = 0
    vi.stubEnv('TINKOFF_PASSWORD', 'fixture')
  })
  afterEach(() => vi.unstubAllEnvs())
  it('до оплаты отклоняет неверную пару и четыре фотографии', async () => {
    for (const partial of [
      { subcategory_id: db.category },
      { subcategory_id: null },
      { imageUrls: ['1', '2', '3', '4'] },
      { service_id: db.category },
    ]) {
      expect((await create(request({ ...order, ...partial }))).status).toBe(400)
    }
    expect(db.sessions).toHaveLength(0)
  })
  it('повторяет только совпадающий черновик', async () => {
    for (const payload of [order, order, { ...order, imageUrls: ['3', '1'] }]) {
      expect((await create(request(payload))).status).toBe(200)
    }
    expect(db.sessions).toHaveLength(2)
    expect(db.orders).toHaveLength(0)
  })
  it('сохраняет оба ID и фото, повторное уведомление не создаёт второй заказ', async () => {
    const response = await create(request(order))
    const { sessionId } = await response.json()
    for (let n = 0; n < 2; n++)
      expect((await webhook(request({ OrderId: sessionId, Status: 'CONFIRMED' }))).status).toBe(200)
    expect(db.orders).toHaveLength(1)
    expect(db.orders[0]).toMatchObject({
      category: 'Отделка и ремонт',
      category_id: db.category,
      subcategory_id: db.child,
      images: order.imageUrls,
      client_id: 'author',
    })
    expect(db.sessions[0].status).toBe('paid')
  })
})
