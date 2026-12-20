import {it, expect} from 'vitest'
import {hitHref, productKey, productPattern, productOr, productQuery} from '../../lib/product-search'

it('normalizes queries without losing the typed spelling',()=>{
  expect(productQuery(' Шуруповёрт  X2  ')).toBe('Шуруповёрт X2')
  expect(productKey(' ШуруповЁрт  X2  ')).toBe(productKey('шуруповерт x2'))
  expect(productKey('Урус-Мартан')).toBe(productKey('Урус  Мартан'))
  expect(productQuery('a'.repeat(110))).toHaveLength(100)
})
it('generates identical conditions for ё and е, including multiple occurrences',()=>{
  expect(productOr('Ёлёчка')).toBe(productOr('елечка'))
  expect(productPattern('её')).toBe('[её][её]')
  expect(productOr('шуруповёрт')).toEqual('name.imatch."шурупов[её]рт",description.imatch."шурупов[её]рт"')
})
it('matches model punctuation literally',()=>{
  expect(productPattern('X2.0+')).toBe('x2\\x2e0\\x2b')
  expect(productOr('a,b(2)%*')).toContain('name.imatch.')
  expect(productOr('a,b(2)%*').split(',')).toHaveLength(2)
})
it('keeps shop and product destinations distinct even for identical names',()=>{
  const row={id:'123',name:'Мастер'}
  expect(hitHref({...row,type:'shop'})).toBe('/profile/123')
  expect(hitHref({...row,type:'product'})).toBe('/products/123')
  expect(hitHref({...row,type:'subcategory'})).toBe('')
})
