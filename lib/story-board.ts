import type { Story, User } from '@/lib/supabase'

export type Board = 'products' | 'feed' | 'search'
export const destination = (role?: string) => (role === 'seller' ? 'Товары' : 'Мастера')
export function validMedia(kind: unknown, media: unknown, base: string) {
  return (
    Array.isArray(media) &&
    media.length > 0 &&
    ((kind === 'photos' && media.length <= 4) || (kind === 'video' && media.length === 1)) &&
    media.every(
      (url) =>
        typeof url === 'string' &&
        url.startsWith(base) &&
        /^[\w-]+\.[a-z0-9]+$/i.test(url.slice(base.length)),
    )
  )
}
export function groupStories(rows: Story[], page: Board, me?: string, now = Date.now()) {
  const groups = new Map<string, { user: User; stories: Story[] }>()
  const seen = new Set<string>()
  for (const s of rows) {
    const u = s?.user
    if (
      !u?.id ||
      s.user_id !== u.id ||
      !s.id ||
      seen.has(s.id) ||
      !s.is_active ||
      !(Date.parse(s.expires_at) > now)
    )
      continue
    if (u.role !== 'master' && u.role !== 'seller') continue
    if ((page === 'search' && u.role !== 'master') || (page === 'products' && u.role !== 'seller')) continue
    if (!Array.isArray(s.media) || !['photos', 'video'].includes(s.media_type)) continue
    const media = s.media.filter((url) => typeof url === 'string' && url.trim())
    if (!media.length) continue
    seen.add(s.id)
    const g = groups.get(u.id) ?? { user: u, stories: [] as Story[] }
    g.stories.push({ ...s, media })
    groups.set(u.id, g)
  }
  const list = Array.from(groups.values())
  for (const group of list) group.stories.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  return list.sort(
    (a, b) =>
      Number(b.user.id === me) - Number(a.user.id === me) ||
      Number(b.stories.some((s) => !s.viewed_by_user)) - Number(a.stories.some((s) => !s.viewed_by_user)) ||
      Date.parse(b.stories[0].created_at) - Date.parse(a.stories[0].created_at),
  )
}
