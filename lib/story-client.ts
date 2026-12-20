import { supabase } from '@/lib/supabase'
export async function storyRequest(url: string, viewer?: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  if (viewer) {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session || session.user.id !== viewer) throw new Error('Сессия изменилась')
    headers.set('Authorization', 'Bearer ' + session.access_token)
  }
  return fetch(url, { ...init, headers, cache: 'no-store' })
}
