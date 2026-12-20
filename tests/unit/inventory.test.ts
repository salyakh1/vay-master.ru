import { it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { inventory, initial, groups, readInventory, status, type Item } from '@/lib/inventory'
import { PATCH } from '@/app/api/products/inventory/route'

const rows = Array.from({ length: 25 }, (_, i) => ({
  id: String(i),
  seller_id: 'mine',
  category_id: i === 24 ? 'b' : 'a',
  category: 'Инструменты',
  price: 25 - i,
  name: i === 24 ? 'Шуруповёрт' : 'Молоток',
  in_stock: i !== 2,
  stock_count: i === 3 ? 0 : undefined,
})) as Item[]
it('sorts before pagination and finds categories from the final page', () => {
  const data = inventory(rows, { ...initial, sort: 'asc' })
  expect(data.visible).toHaveLength(12)
  expect(data.visible[0].id).toBe('24')
  expect(data.counts).toEqual({ all: 25, live: 23, empty: 1, off: 1, hidden: 0 })
  expect(groups(rows).map((x) => x.count)).toEqual([24, 1])
  expect(inventory(rows, { ...initial, category: 'b', q: ' шуруповерт ' }).total).toBe(1)
  expect(inventory(rows, { ...initial, category: 'a', q: ' шуруповерт ' }).total).toBe(0)
})
it('keeps zero, unknown and manually removed distinct', () => {
  expect(status(rows[0])).toBe('live')
  expect(status({ ...rows[3], in_stock: false })).toBe('off')
  expect(status({ ...rows[0], is_active: false })).toBe('hidden')
  expect(inventory(rows, { ...initial, tab: 'empty' }).visible).toEqual([rows[3]])
  expect(inventory([], { ...initial }).total).toBe(0)
})
it('continues through capped pages, checks owner and fails on partial data', async () => {
  let missing = false
  const db = {
    from: () => ({
      select() {
        return this
      },
      order() {
        return this
      },
      eq() {
        return this
      },
      range(i: number) {
        return { abortSignal: () => ({ count: 25, data: missing && i ? [] : rows.slice(i, i + 5) }) }
      },
    }),
  } as unknown as Parameters<typeof readInventory>[0]
  const load = (id: string) => readInventory(db, id, new AbortController().signal)
  expect(await load('mine')).toHaveLength(25)
  await expect(load('other')).rejects.toThrow()
  missing = true
  await expect(load('mine')).rejects.toThrow()
})

const mock = vi.hoisted(() => ({
  role: 'seller',
  owner: 'me',
  patch: null as unknown,
  where: {} as Record<string, unknown>,
}))
vi.mock('@/lib/rate-limit', () => ({ getClientIp: () => '', rateLimit: () => ({ success: true }) }))
vi.mock('@/lib/api-auth', () => ({
  getBearerUser: async () => (mock.role ? { id: 'me' } : null),
  getServiceClient: () => ({
    from: (table: string) => ({
      update(value: unknown) {
        mock.where = {}
        mock.patch = value
        return this
      },
      select() {
        return this
      },
      eq(k: string, v: unknown) {
        mock.where[k] = v
        return this
      },
      is(k: string, v: null) {
        return this.eq(k, v)
      },
      async maybeSingle() {
        return {
          data:
            table === 'profiles'
              ? { role: mock.role }
              : mock.where.seller_id === mock.owner && mock.where.price === 10
                ? { id: mock.where.id }
                : null,
        }
      },
    }),
  }),
}))
const id = '00000000-0000-4000-8000-000000000001'
const req = (price: unknown = 15, before = 10) =>
  new NextRequest('https://example.org/api/products/inventory', {
    method: 'PATCH',
    body: JSON.stringify({
      id,
      price,
      seller_id: 'other',
      name: 'ignore',
      stock_count: '0',
      in_stock: false,
      before: { price: before, stock_count: null, in_stock: true },
    }),
  })
beforeEach(() => {
  mock.role = 'seller'
  mock.owner = 'me'
  mock.patch = null
  mock.where = {}
})
it('updates only the three permitted fields and checks the original values', async () => {
  expect((await PATCH(req())).status).toBe(200)
  expect(mock.where).toEqual({ id, seller_id: 'me', price: 10, stock_count: null, in_stock: true })
  expect(mock.patch).toEqual({ price: 15, stock_count: 0, in_stock: false })
})
it('rejects a different seller and a stale price', async () => {
  expect((await PATCH(req(15, 9))).status).toBe(409)
  mock.owner = 'other'
  expect((await PATCH(req())).status).toBe(409)
})
it.each(['', 'client', 'master'])('prevents mutations for %s', async (role) => {
  mock.role = role
  expect((await PATCH(req())).status).toBe(role ? 403 : 401)
  expect(mock.patch).toBeNull()
})
it('rejects a malformed price', async () => {
  expect((await PATCH(req('1.001'))).status).toBe(400)
  expect(mock.patch).toBeNull()
})
