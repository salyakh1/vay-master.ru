import {expect,it} from 'vitest'
import {inquiry,readInquiry,addQuestion,mergeMessages,delivered} from '../../components/chats/product-contact'
const a={id:'82885045-59d2-4276-844d-d59f81022585',name:'Дрель',price:2900}
const b={...a,id:a.id.slice(0,-1)+'6'}
it('distinguishes items with identical names and prices',()=>{
  const row=readInquiry(inquiry('Когда?',a))
  expect(row.path).toBe('/products/'+a.id)
  expect(row.path).not.toBe(readInquiry(inquiry('Когда?',b)).path)
  expect(row.label).toContain('Дрель')
  expect(row.body).toBe('Когда?')
})
it('preserves multiline text and other links',()=>{
  const body='Сравните с /products/'+b.id+'\nЕсть доставка?'
  expect(readInquiry(inquiry(body,a)).body).toBe(body)
})
it('supports old messages',()=>{
  expect(readInquiry('Вопрос\n/products/'+a.id)).toEqual({body:'Вопрос',path:'/products/'+a.id,label:''})
  expect(readInquiry('Привет').body).toBe('Привет')
})
it('never duplicates a question or wipes a draft',()=>{
  const text=addQuestion('Добрый день','Когда?')
  expect(addQuestion(text,'Когда?')).toBe('Добрый день\nКогда?')
})
it('merges insert and realtime in either order',()=>{
  const rows=[{id:'a'},{id:'b'}]
  expect(mergeMessages(rows,[rows[1]])).toEqual(rows)
  expect(mergeMessages(rows.slice(0,1),rows)).toEqual(rows)
})
it('finds an unconfirmed message only among new rows',()=>{
  const sent={content:'Есть?',sender:'u',known:new Set(['old'])}
  expect(delivered([{id:'old',sender_id:'u',content:'Есть?'}],sent)).toBe(false)
  expect(delivered([{id:'new',sender_id:'v',content:'Есть?'}],sent)).toBe(false)
  expect(delivered([{id:'new',sender_id:'u',content:'Есть?'}],sent)).toBe(true)
})

import {vi} from 'vitest'
import {findOrCreateChat} from '../../lib/chatHelpers'
const lookup=vi.hoisted(()=>vi.fn())
const insert=vi.hoisted(()=>vi.fn())
vi.mock('@/lib/supabase',()=>({
  supabase:{from:()=>({
    select(){return this}, or(){return this}, order(){return this}, limit(){return this},
    maybeSingle:lookup, insert
  })}
}))
it('shares concurrent chat opens and reuses existing chat',async()=>{
  lookup.mockResolvedValueOnce({data:{id:'existing'}})
  const pair = await Promise.all([findOrCreateChat('a','b'),findOrCreateChat('a','b')])
  expect(pair).toEqual(['existing','existing'])
  expect(lookup).toHaveBeenCalledTimes(1)
  expect(insert).not.toHaveBeenCalled()
})
it('does not create a second chat on read error and allows retry',async()=>{
  lookup.mockResolvedValueOnce({error:new Error('offline')})
  await expect(findOrCreateChat('a','b')).rejects.toThrow('offline')
  expect(insert).not.toHaveBeenCalled()
  lookup.mockResolvedValueOnce({data:{id:'existing'}})
  expect(await findOrCreateChat('a','b')).toBe('existing')
})
it('rejects self-contact',async()=>{
  await expect(findOrCreateChat('a','a')).rejects.toThrow()
})
