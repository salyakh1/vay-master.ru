import {it,expect} from 'vitest'
import {entryKey,feedbackPage,summarizeFeedback,type Entry} from '../../lib/owner-feedback'
import {orderSections} from '../../lib/owner-profile-model'
const items:Entry[]=Array.from({length:15},(_,i)=>({
  id:String(i),rating:i?5:2,kind:i?'product':'seller',created_at:new Date(1000*i).toISOString(),
}))
it('puts store information and reviews before every seller product',()=>{
  expect(orderSections('seller',['products','about','reviews'])).toEqual(['about','reviews','products'])
})
it('counts each review equally instead of averaging two source averages',()=>{
  const summary=summarizeFeedback(items)
  expect(summary.rating).toBeCloseTo(4.8)
  expect(summary.counts).toEqual({all:15,seller:1,product:14})
  expect(summary.list[0].id).toBe('14')
})
it('distinguishes equal IDs from different tables',()=>{
  const list=summarizeFeedback([items[0],items[0],{...items[0],kind:'product'}]).list
  expect(list.map(entryKey).sort()).toEqual(['product:0','seller:0'])
})
it('handles only product reviews and an empty store',()=>{
  expect(summarizeFeedback(items.slice(1)).counts.seller).toBe(0)
  expect(summarizeFeedback([]).rating).toBeNull()
  expect(summarizeFeedback([]).counts.all).toBe(0)
})
it('filters before paging and reaches past ten reviews',()=>{
  const {list}=summarizeFeedback(items)
  expect(feedbackPage(list,'product',10,5).map(row=>row.id)).toEqual(['4','3','2','1'])
  expect(feedbackPage(list,'seller',0,5)).toEqual([items[0]])
})
