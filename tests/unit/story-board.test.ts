import { it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { groupStories, validMedia, destination } from '@/lib/story-board'
import type { Story } from '@/types/db'
import { GET, POST } from '@/app/api/stories/route'
import { POST as view } from '@/app/api/stories/[id]/view/route'
const example = (id: string, user_id: string, role = 'seller', n = 1) =>
  ({
    id,
    user_id,
    user: { id: user_id, role },
    created_at: new Date(n).toISOString(),
    expires_at: new Date(9000).toISOString(),
    is_active: true,
    media_type: 'photos',
    media: ['a'],
  }) as Story
const rows = [
  example('1', 'a'),
  example('2', 'b', 'master'),
  example('3', 'a', 'seller', 5),
  example('4', 'c'),
]
it('groups unexpired seller stories with the latest first', () => {
  const groups = groupStories([...rows, ...rows, { ...example('5', 'd'), media: [] }], 'products', 'c', 100)
  expect(groups.map((x) => x.user.id)).toEqual(['c', 'a'])
  expect(groups[1].stories.map((x) => x.id)).toEqual(['3', '1'])
  expect(groupStories(rows, 'search', undefined, 100)).toHaveLength(1)
  expect(groupStories(rows, 'feed', undefined, 100)).toHaveLength(3)
  expect(groupStories(rows, 'feed', undefined, 9000)).toHaveLength(0)
})
it('excludes inactive and mismatched rows', () => {
  expect(
    groupStories(
      [
        { ...rows[0], user_id: 'd' },
        { ...rows[1], is_active: false },
      ],
      'feed',
      'a',
      1,
    ),
  ).toEqual([])
  expect(destination('seller')).toBe('Товары')
  expect(destination('master')).toBe('Мастера')
})
it('checks photo and video counts and owner folder', () => {
  const base = 'https://test/me/'
  const media = [1, 2, 3, 4].map((i) => base + i + '.jpg')
  expect(validMedia('photos', media, base)).toBe(true)
  expect(validMedia('photos', [...media, ...media], base)).toBe(false)
  expect(validMedia('photos', [], base)).toBe(false)
  expect(validMedia('video', media, base)).toBe(false)
  expect(validMedia('video', [base + 'clip.mp4'], base)).toBe(true)
  expect(validMedia('photos', ['https://test/other/a.jpg'], base)).toBe(false)
})
const state = vi.hoisted(() => ({
  role: 'seller',
  pro: true,
  trial: false,
  authors: [] as string[],
  insert: {} as Record<string, unknown>,
  followers: [] as string[],
  filters: {} as Record<string, string>,
}))
vi.mock('@/lib/api-auth', () => ({ getBearerUser: async () => (state.role ? { id: 'me' } : null) }))
vi.mock('@/lib/rate-limit', () => ({ getClientIp: () => '', rateLimit: () => ({ success: true }) }))
vi.mock('@/lib/masterAccess', () => ({ getMasterAccess: () => ({ isPro: state.pro, isTrial: state.trial }) }))
const db = vi.hoisted(() => ({
  storage: {
    from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: 'https://test/' + path } }) }),
  },
  from: (table: string) => ({
    select() {
      return this
    },
    order() {
      return this
    },
    range() {
      return this
    },
    gt() {
      return this
    },
    eq(k: string, v: string) {
      state.filters[k] = v
      return this
    },
    in(k: string, ids: string[]) {
      if (k === 'user_id') state.authors = ids
      return this
    },
    insert(row: Record<string, unknown>) {
      state.insert = row
      return this
    },
    maybeSingle() {
      return { data: table === 'profiles' ? { role: state.role } : { id: '1' } }
    },
    single() {
      return { data: state.insert }
    },
    then(done: (v: unknown) => void) {
      done({
        data: table === 'follows' ? state.followers.map((following_id) => ({ following_id })) : [],
        count: state.followers.length,
      })
    },
  }),
}))
vi.mock('@/lib/supabase', () => ({ supabase: db }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => db }))
beforeEach(() => {
  state.role = 'seller'
  state.pro = true
  state.trial = false
  state.insert = {}
  state.followers = []
  state.filters = {}
})
function req(page = 'feed') {
  return new NextRequest('https://example.org/api/stories?page=' + page + '&currentUserId=other', {
    headers: { authorization: 'Bearer demo' },
    method: 'POST',
    body: JSON.stringify({ viewerId: 'other', media: ['https://test/me/a.jpg'], mediaType: 'photos' }),
  })
}
it('includes own stories even without subscriptions', async () => {
  expect((await GET(req())).status).toBe(200)
  expect(state.authors).toEqual(['me'])
  state.followers = ['store', 'me']
  await GET(req())
  expect(state.authors).toEqual(['me', 'store'])
  expect(state.filters.follower_id).toBe('me')
})
it('filters by actual store role', async () => {
  await GET(req('products'))
  expect(state.filters['user.role']).toBe('seller')
})
it('uses session for views', async () => {
  expect((await view(req(), { params: { id: '1' } })).status).toBe(200)
  expect(state.insert.viewer_id).toBe('me')
})
it.each(['', 'client'])('rejects posting for %s', async (role) => {
  state.role = role
  expect((await POST(req())).status).toBe(role ? 403 : 401)
  expect(state.insert).toEqual({})
})
it('enforces PRO after trial', async () => {
  state.pro = false
  expect((await POST(req())).status).toBe(403)
  state.trial = true
  expect((await POST(req())).status).toBe(200)
  expect(state.insert.user_id).toBe('me')
  expect(Date.parse(String(state.insert.expires_at)) - Date.now()).toBeCloseTo(86400000, -3)
})
