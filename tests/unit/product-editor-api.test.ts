import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { PATCH, POST } from '@/app/api/products/route'

const state = vi.hoisted(() => ({
  owner: 'me',
  role: 'seller',
  id: '00000000-0000-4000-8000-000000000003',
  a: '00000000-0000-4000-8000-000000000001',
  b: '00000000-0000-4000-8000-000000000002',
  writes: [] as Record<string, unknown>[],
  filters: {} as Record<string, string>,
}))
vi.mock('@/lib/rate-limit', () => ({ getClientIp: () => '', rateLimit: () => ({ success: true }) }))
vi.mock('@/lib/api-auth', () => ({
  getBearerUser: async () => ({ id: 'me' }),
  getServiceClient: () => ({
    storage: {
      from: () => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: 'https://example.org/' + path } }),
      }),
    },
    from: (table: string) => {
      const filters: Record<string, string> = {}
      let write = false
      return {
        select() {
          return this
        },
        eq(k: string, v: string) {
          filters[k] = v
          return this
        },
        insert(data: Record<string, unknown>) {
          write = true
          state.writes.push(data)
          return this
        },
        update(data: Record<string, unknown>) {
          write = true
          state.writes.push(data)
          return this
        },
        async maybeSingle() {
          if (table === 'profiles') return { data: { role: state.role } }
          if (table === 'product_categories') return { data: { name: 'Инструменты' } }
          if (table === 'product_subcategories') return { data: { category_id: state.a, id: state.b } }
          if (write) {
            state.filters = filters
            return { data: { id: state.id } }
          }
          return { data: filters.seller_id === state.owner ? { images: ['old.jpg'] } : null }
        },
      }
    },
  }),
}))
function request(fields: Record<string, unknown> = {}) {
  return new NextRequest('https://example.org/api/products', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Дрель',
      description: '18 В',
      price: 1,
      category_id: state.a,
      subcategory_id: state.b,
      images: [],
      in_stock: true,
      id: state.id,
      ...fields,
    }),
  })
}
beforeEach(() => {
  state.role = 'seller'
  state.owner = 'me'
  state.writes = []
})
it('does not edit a different seller’s product', async () => {
  state.owner = 'other'
  expect((await PATCH(request())).status).toBe(404)
  expect(state.writes).toHaveLength(0)
})
it('rejects a client on both routes', async () => {
  state.role = 'client'
  for (const save of [PATCH, POST]) expect((await save(request())).status).toBe(403)
  expect(state.writes).toHaveLength(0)
})
it('rejects invalid prices, foreign photos and category mismatch before writing', async () => {
  for (const save of [PATCH, POST]) {
    for (const change of [
      { price: 0 },
      { category_id: state.id },
      { images: ['https://example.org/other/new.jpg'] },
    ]) {
      expect((await save(request(change))).status).toBe(400)
    }
  }
  expect(state.writes).toHaveLength(0)
})
it('uses seller and category from the server', async () => {
  expect(
    (
      await POST(
        request({ seller_id: 'other', category: 'Подмена', images: ['https://example.org/me/new.jpg'] }),
      )
    ).status,
  ).toBe(200)
  expect(state.writes[0]).toMatchObject({ seller_id: 'me', category: 'Инструменты' })
})
it('binds the update to the seller and item and preserves a legacy image', async () => {
  expect((await PATCH(request({ images: ['old.jpg'] }))).status).toBe(200)
  expect(state.filters).toEqual({ id: state.id, seller_id: 'me' })
})
