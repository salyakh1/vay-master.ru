import { describe, it, expect } from 'vitest'
import { canAddStory, groupMasterStories } from '@/lib/search-stories'
import type { Story } from '@/lib/supabase'

const now = Date.UTC(2026, 6, 4, 12)
function sample(id: string, owner = 'a', seconds = 0): Story {
  return {
    id, user_id: owner, user: { id: owner, role: 'master', full_name: 'Мастер', email: '', created_at: '' },
    is_active: true, media_type: 'photos', media: ['photo'], views_count: 0,
    created_at: new Date(now + seconds * 1000).toISOString(),
    expires_at: new Date(now + 3600000).toISOString(),
  }
}

describe('Истории над списком мастеров', () => {
  it('создание доступно мастеру и продавцу', () => {
    expect(['master', 'seller', 'client', 'user', undefined].map(canAddStory)).toEqual([true, true, false, false, false])
  })
  it('нет пустых кружков у отсутствующего автора и неподходящих записей', () => {
    const missing = sample('1')
    const seller = sample('2')
    if (seller.user) seller.user.role = 'seller'
    expect(groupMasterStories([
      { ...missing, user: undefined }, seller,
      { ...sample('3'), media: [] }, { ...sample('4'), media: [' '] },
      { ...sample('5'), is_active: false }, { ...sample('6'), expires_at: new Date(now).toISOString() },
    ], now)).toEqual([])
  })
  it('один автор занимает одно место, новые истории открываются первыми', () => {
    const entries = [sample('1'), sample('2', 'b'), sample('3', 'a', 20)]
    const groups = groupMasterStories(entries, now)
    expect(groups.map((g) => g.user.id)).toEqual(['a', 'b'])
    expect(groups[0].stories.map((s) => s.id)).toEqual(['3', '1'])
    expect(entries[0].id).toBe('1')
  })
  it('пропускает пустые ссылки и сохраняет видео', () => {
    const rows = groupMasterStories([{ ...sample('1'), media_type: 'video', media: ['', 'movie'] }], now)
    expect(rows[0].stories[0]).toMatchObject({ media_type: 'video', media: ['movie'] })
  })
})
