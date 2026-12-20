import { NextRequest, NextResponse } from 'next/server'
import {getBearerUser} from '@/lib/api-auth'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
)

export const dynamic = 'force-dynamic'

// POST - Отметить историю как просмотренную
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const viewer=await getBearerUser(request)
    if(!viewer)return NextResponse.json({error:'Войдите в аккаунт'},{status:401})
    const viewerId=viewer.id
    const storyId=params.id
    const {data:story,error:lookup}=await supabaseAdmin.from('stories').select('id').eq('id',storyId)
      .eq('is_active',true).gt('expires_at',new Date().toISOString()).maybeSingle()
    if(lookup)throw lookup
    if(!story)return NextResponse.json({error:'История недоступна'},{status:404})

    // Создаем просмотр
    const { error } = await supabaseAdmin
      .from('story_views')
      .insert({
        story_id: storyId,
        viewer_id: viewerId,
      })

    if (error) {
      // Если ошибка из-за уникальности - значит уже просмотрена
      if (error.code === '23505') {
        return NextResponse.json({ viewed: true })
      }
      throw error
    }

    return NextResponse.json({ viewed: true })
  } catch (error: any) {
    console.error('Error marking story as viewed:', error)
    return NextResponse.json({ error: 'Не удалось отметить просмотр' }, { status: 500 })
  }
}
