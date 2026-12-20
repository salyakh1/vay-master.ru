import { validMedia } from '@/lib/story-board'
import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { createClient } from '@supabase/supabase-js'
import { getBearerUser } from '@/lib/api-auth'
import { getClientIp, rateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { getMasterAccess } from '@/lib/masterAccess'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
)

export const dynamic = 'force-dynamic'

async function getBoolSetting(key: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from('system_settings').select('value').eq('key', key).maybeSingle()
  return data?.value === true
}

// GET - Получить истории
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const userId = searchParams.get('userId') // Для конкретного пользователя
    const page = searchParams.get('page') // 'search', 'products', 'feed'
    const viewer = request.headers.has('authorization') ? await getBearerUser(request) : null
    const currentUserId = viewer?.id
    if (page === 'feed' && !viewer) return NextResponse.json({ error: 'Войдите в аккаунт' }, { status: 401 })

    const now = new Date().toISOString()

    const batches: string[][] = []
    if (page === 'feed' && currentUserId) {
      const ids = new Set([currentUserId])
      for (let offset = 0; ;) {
        const {
          data: following,
          error,
          count,
        } = await supabaseAdmin
          .from('follows')
          .select('following_id', { count: 'exact' })
          .eq('follower_id', currentUserId)
          .order('following_id')
          .range(offset, offset + 499)
        if (error || !following) throw error || new Error('follows')
        following.forEach((x) => ids.add(x.following_id))
        offset += following.length
        if (!following.length || offset >= (count ?? 0)) break
      }
      const authors = Array.from(ids)
      for (let i = 0; i < authors.length; i += 100) batches.push(authors.slice(i, i + 100))
    } else batches.push([])

    const data = []
    for (const authors of batches) {
      let query = supabase
        .from('stories')
        .select('*,user:profiles!user_id!inner(id,full_name,avatar_url,role)')
        .eq('is_active', true)
        .gt('expires_at', now)
        .order('created_at', { ascending: false })
        .order('id')
      if (userId) query = query.eq('user_id', userId)
      if (page === 'products' || page === 'search')
        query = query.eq('user.role', page === 'products' ? 'seller' : 'master')
      if (authors.length) query = query.in('user_id', authors)
      const result = await query
      if (result.error) throw result.error
      data.push(...(result.data || []))
    }
    data.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))

    // Проверяем просмотры для текущего пользователя
    if (currentUserId && data && data.length > 0) {
      const storyIds = data.map((s) => s.id)
      const viewedStoryIds = new Set<string>()
      for (let i = 0; i < storyIds.length; i += 100) {
        const { data: views, error } = await supabaseAdmin
          .from('story_views')
          .select('story_id')
          .eq('viewer_id', currentUserId)
          .in('story_id', storyIds.slice(i, i + 100))
        if (error) throw error
        views?.forEach((v) => viewedStoryIds.add(v.story_id))
      }

      // Добавляем флаг viewed_by_user
      const storiesWithViews = data.map((story: any) => ({
        ...story,
        viewed_by_user: viewedStoryIds.has(story.id),
      }))

      return NextResponse.json({ stories: storiesWithViews })
    }

    return NextResponse.json({ stories: data || [] })
  } catch (error) {
    console.error('Error fetching stories:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST - Создать историю
export async function POST(request: NextRequest) {
  try {
    const { success } = rateLimit(`stories:${getClientIp(request)}`, 20, 60_000)
    if (!success) return rateLimitResponse()

    const user = await getBearerUser(request)
    if (!user) {
      return NextResponse.json({ error: 'Не авторизован' }, { status: 401 })
    }
    const userId = user.id

    const { media, mediaType, description } = (await request.json().catch(() => null)) || {}
    const prefix = supabaseAdmin.storage
      .from('stories')
      .getPublicUrl(userId + '/x')
      .data.publicUrl.slice(0, -1)
    if (
      !validMedia(mediaType, media, prefix) ||
      (description != null && (typeof description !== 'string' || description.length > 200))
    ) {
      return NextResponse.json(
        { error: 'Выберите до 4 фото или одно видео и описание до 200 символов' },
        { status: 400 },
      )
    }

    // Ограничение PRO: после пробной недели мастера/продавцы не могут публиковать истории без PRO
    try {
      const { data: profile, error: profileError } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()

      if (profileError || !profile) throw new Error('profile')
      const role = profile.role
      if (role !== 'master' && role !== 'seller')
        return NextResponse.json({ error: 'Публикация доступна продавцам и мастерам' }, { status: 403 })
      if (role === 'master' || role === 'seller') {
        const [disableMasters, disableSellers] = await Promise.all([
          getBoolSetting('pro_disable_master_restrictions'),
          getBoolSetting('pro_disable_seller_restrictions'),
        ])
        const restrictionsDisabled =
          (role === 'master' && disableMasters) || (role === 'seller' && disableSellers)

        if (!restrictionsDisabled) {
          const access = getMasterAccess(profile)
          if (!access.isPro && !access.isTrial) {
            return NextResponse.json(
              { error: 'Истории доступны только в PRO после пробной недели', code: 'PRO_REQUIRED_STORIES' },
              { status: 403 },
            )
          }
        }
      }
    } catch (e) {
      return NextResponse.json({ error: 'Не удалось проверить доступ. Повторите попытку.' }, { status: 503 })
    }

    // Создаем историю
    const { data, error } = await supabaseAdmin
      .from('stories')
      .insert({
        user_id: userId,
        media: media,
        media_type: mediaType,
        description: description || null,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 часа
      })
      .select(
        `
        *,
        user:profiles!user_id(id, full_name, avatar_url, role)
      `,
      )
      .single()

    if (error) throw error

    return NextResponse.json({ story: data })
  } catch (error: any) {
    console.error('Error creating story:', error)
    return NextResponse.json({ error: 'Не удалось сохранить историю' }, { status: 500 })
  }
}
