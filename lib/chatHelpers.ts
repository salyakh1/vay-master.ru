import { supabase } from '@/lib/supabase'

/** Найти или создать чат между двумя пользователями (клиентский supabase). */
const pending = new Map<string,Promise<string>>()

export function findOrCreateChat(a:string,b:string) {
  const key = JSON.stringify([a,b])
  const existing = pending.get(key)
  if(existing) return existing
  const result = openChat(a,b).finally(()=>pending.delete(key))
  pending.set(key,result)
  return result
}

async function openChat(currentUserId: string, otherUserId: string): Promise<string> {
  if (!currentUserId || !otherUserId || currentUserId === otherUserId) {
    throw new Error('Некорректные участники чата')
  }

  const { data: existingChat, error: lookupError } = await supabase
    .from('chats')
    .select('id')
    .or(
      `and(user1_id.eq.${currentUserId},user2_id.eq.${otherUserId}),and(user1_id.eq.${otherUserId},user2_id.eq.${currentUserId})`
    )
    .order('updated_at',{ascending:false})
    .limit(1)
    .maybeSingle()

  if (lookupError) throw lookupError

  if (existingChat?.id) return existingChat.id

  const { data, error } = await supabase
    .from('chats')
    .insert({ user1_id: currentUserId, user2_id: otherUserId })
    .select('id')
    .single()

  if (error) throw error
  if (!data?.id) throw new Error('Не удалось создать чат')
  return data.id
}
