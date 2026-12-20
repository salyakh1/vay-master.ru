import type { Story, User } from '@/lib/supabase'

export function canAddStory(role?: string) {
  return role === 'master' || role === 'seller'
}

export function groupMasterStories(rows: Story[], now = Date.now()) {
  const grouped = new Map<string, { user: User; stories: Story[] }>()
  for (const story of rows) {
    const user = story?.user
    if (!user?.id || user.role !== 'master' || story.is_active === false) continue
    if (story.expires_at && Date.parse(story.expires_at) <= now) continue
    const media = Array.isArray(story.media) ? story.media.filter((url) => typeof url === 'string' && url.trim()) : []
    if (!media.length) continue
    const group = grouped.get(user.id) ?? { user, stories: [] as Story[] }
    group.stories.push({ ...story, media })
    grouped.set(user.id, group)
  }
  return Array.from(grouped.values()).map((group) => ({
    ...group,
    stories: group.stories.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
  }))
}
