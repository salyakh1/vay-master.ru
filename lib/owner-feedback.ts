import type { SupabaseClient } from '@supabase/supabase-js'

export type Source = 'seller' | 'product'
export type Entry = { id: string; created_at: string; rating: number; kind: Source }
export type Filter = Source | 'all'
export const entryKey = (entry: Entry) => entry.kind + ':' + entry.id
export const sources = ['seller','product'] as const

export function summarizeFeedback(entries: Entry[]) {
  const list = Array.from(new Map(entries.map(row => [entryKey(row), row])).values())
  list.sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at) || entryKey(a).localeCompare(entryKey(b)))
  const scores = list.map(x=>Number(x.rating)).filter(x=>x>=1 && x<=5)
  const seller = list.filter(x=>x.kind==='seller').length
  return {
    list,
    counts: {all:list.length, seller, product:list.length-seller},
    rating: scores.length ? scores.reduce((a,b)=>a+b,0)/scores.length : null,
  }
}

export function feedbackPage(list:Entry[], filter:Filter, offset:number, size:number) {
  return list.filter(row=>filter==='all'||row.kind===filter).slice(offset,offset+size)
}

// Read only IDs, times and scores for the total. Fetch comments and replies for visible rows.
export async function feedbackIndex(db: SupabaseClient, owner:string, signal:AbortSignal) {
  const groups = await Promise.all(sources.map(async kind=>{
    const rows:Entry[]=[]
    for (;;) {
      signal.throwIfAborted()
      const {data,count,error}=await db.from(kind+'_reviews')
        .select('id,created_at,rating',{count:'exact'}).eq('seller_id',owner)
        .order('created_at',{ascending:false}).order('id').range(rows.length,rows.length+499).abortSignal(signal)
      if (error) throw error
      if (!data?.length) {
        if (count!=null && rows.length<count) throw new Error('Incomplete ratings')
        break
      }
      rows.push(...data.map(row=>({...row,kind})))
      if (count!=null && rows.length>=count) break
    }
    return rows
  }))
  return summarizeFeedback(groups.flat())
}

export type Detail = Entry & {
  reviewer?: {full_name?:string}
  comment?:string
  product?: {id:string; name:string}
  replies:unknown[]
}

export async function feedbackDetails(db:SupabaseClient, owner:string, page:Entry[], signal:AbortSignal) {
  const byKey=new Map<string,Detail>()
  await Promise.all(sources.map(async kind=>{
    const ids=page.filter(x=>x.kind===kind).map(x=>x.id)
    if (!ids.length) return
    const fields=kind==='product'?',product:products!product_id(id,name)':''
    const [comments, replies]=await Promise.all([
      db.from(kind+'_reviews').select('*,reviewer:profiles!reviewer_id(id,full_name,avatar_url,role)'+fields)
        .eq('seller_id',owner).in('id',ids).abortSignal(signal),
      db.from('review_replies').select('*,author:profiles!author_id(id,full_name,avatar_url)')
        .eq('review_type',kind).in('review_id',ids).order('created_at').abortSignal(signal),
    ])
    if (comments.error || replies.error) throw comments.error || replies.error
    for (const row of (comments.data || []) as unknown as Entry[]) {
      byKey.set(entryKey({...row,kind}),{...row,kind,replies:(replies.data||[]).filter(x=>x.review_id===row.id)})
    }
  }))
  return page.map(item=>{
    const detail=byKey.get(entryKey(item))
    if (!detail) throw new Error('Review list changed')
    return detail
  })
}
