import { expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { clearProductFilters, priceIssue, readProductFilters, productParams, pickCategory, toggleSub, productCount } from '../../lib/product-filters'
import { inRadius, loadCatalog } from '../../lib/product-catalog-query'

const origin = { lat: 43, lng: 45 }
const filters = { ...clearProductFilters(), city: 'Грозный', category: 'tools', subs: ['a', 'b'], min: '0', max: '100.50', sort: 'price_asc' as const }
const request = { filters, origin, q: 'дрель', offset: 0, limit: 6 }
it('round trips filter links and preserves unrelated parameters', () => {
  const p = productParams(filters, request.q, 'ref=x&subcategory=c')
  expect(readProductFilters(p)).toEqual(filters)
  expect(p.get('ref')).toBe('x')
  expect(readProductFilters(new URLSearchParams('subcategory=a,b&subcategory=a')).subs).toEqual(['a','b'])
})
it('clears dependent IDs only on category change', () => {
  expect(pickCategory(filters,'tools').subs).toEqual(filters.subs)
  expect(pickCategory(filters,'roof').subs).toEqual([])
  expect(toggleSub(filters,'a').subs).toEqual(['b'])
  expect(filters.subs).toHaveLength(2)
})
it('validates prices before sending a request', () => {
  expect(priceIssue({min:'1 000,50',max:'1001'})).toBe('')
  for (const min of ['-1','1.222','10','NaN']) expect(priceIssue({min,max:'9'})).toBeTruthy()
})
it('declines counts', () => {
  expect([0,1,2,11,21].map(productCount)).toEqual(['0 товаров','1 товар','2 товара','11 товаров','21 товар'])
})
const shop = (km: number) => ({seller_lat:43+km/111.2,seller_lng:45})
it('includes only shops inside the circle', () => {
  expect(inRadius(origin,shop(2),5)).toBe(true)
  expect(inRadius(origin,shop(12),5)).toBe(false)
  expect(inRadius(origin,shop(12),20)).toBe(true)
  expect(inRadius(origin,{seller_lat:null,seller_lng:null},20)).toBe(false)
})
function fake(respond:(p:URLSearchParams)=>Response) {
  return createClient('https://example.test','test',{auth:{persistSession:false},global:{fetch:async u=>{
    const url=new URL(String(u))
    if(url.pathname.endsWith('/product_subcategories')) {
      expect(url.searchParams.get('slug')).toContain('tile-adhesive')
      return rows([],0)
    }
    return respond(url.searchParams)
  }}})
}
function rows(items:unknown[],n:number) {
  return new Response(JSON.stringify(items),{headers:{'content-range':'0-0/'+n}})
}
it('uses the same conditions for preview and grid',async()=>{
  const calls: URLSearchParams[]=[]
  const db=fake(p=>{calls.push(p);return rows([{id:'one'}],7)})
  for(const countOnly of [true,false]) expect((await loadCatalog(db,{...request,countOnly,limit:countOnly?1:6})).total).toBe(7)
  for(const p of calls) {
    expect(p.get('seller.or')).toContain('Грозный')
    expect(p.get('category_id')).toBe('eq.tools')
    expect(p.get('subcategory_id')).toBe('in.(a,b)')
    expect(p.get('order')).toBe('price.asc,created_at.desc,id.asc')
    expect(p.get('in_stock')).toBe('eq.true')
    expect(p.getAll('price')).toEqual(['gte.0','lte.100.5'])
    expect(p.getAll('or')).toHaveLength(2)
  }
})
it('paginates after distance filtering across batches',async()=>{
  const calls:string[]=[]
  const db=fake(p=>{
    calls.push(p.get('id')||p.get('offset')||'0')
    if(p.has('id')) return rows([{id:'b'}],1)
    if(p.get('offset')==='2') return rows([{id:'b',seller:shop(3)}],3)
    return rows([{id:'x',seller:shop(12)},{id:'a',seller:shop(1)}],3)
  })
  expect(await loadCatalog(db,{...request,filters:{...filters,radius:5},offset:1})).toEqual({items:[{id:'b'}],total:2})
  expect(calls).toEqual(['0','2','in.(b)'])
})
it('retries only for a missing is_active column',async()=>{
  const err=(field:string)=>new Response(JSON.stringify({code:'42703',message:'missing '+field}),{status:400})
  const db=fake(p=>p.has('is_active')?err('is_active'):rows([],0))
  expect((await loadCatalog(db,request)).total).toBe(0)
  await expect(loadCatalog(fake(()=>err('price')),request)).rejects.toMatchObject({code:'42703'})
})
