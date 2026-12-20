import {it,expect} from 'vitest'
import {phoneLink,deliveryLabel,detailStock} from '../../lib/product-detail'
import {messageProductPath,hasProductContextMessage,withProductContext,stripProductPathFromContent} from '../../components/chats/chat-utils'
const a='82885045-59d2-4276-844d-d59f81022585'
const b='82885045-59d2-4276-844d-d59f81022586'
const interest='Интересует товар «Дрель»'
it('does not treat a shared title as a product ID',()=>{
  expect(hasProductContextMessage([{content:interest}],a)).toBe(false)
  expect(hasProductContextMessage([{content:withProductContext(interest,a)}],b)).toBe(false)
})
it('returns to A after discussing B and keeps the original text',()=>{
  const text=withProductContext(interest,b)
  const list=[{content:withProductContext(interest,a)},{content:text},{content:'Добрый день'}]
  expect(hasProductContextMessage(list,b)).toBe(true)
  expect(hasProductContextMessage(list,a)).toBe(false)
  expect(withProductContext(text,b)).toBe(text)
  expect(stripProductPathFromContent(text)).toBe(interest)
  expect(messageProductPath(text)).toBe('/products/'+b)
})
it('keeps zero and withdrawn stock out of the available state',()=>{
  expect(detailStock({in_stock:true,stock_count:0})).toBe('Нет в наличии')
  expect(detailStock({in_stock:false,stock_count:3})).toBe('Нет в наличии')
  expect(detailStock({in_stock:true})).toBe('В наличии')
  expect(detailStock({in_stock:true,stock_count:3})).toBe('В наличии · 3 шт.')
})
it('only generates a call link for a number',()=>{
  expect(phoneLink(' +7 (000) 123-45-67 ')).toBe('tel:+70001234567')
  expect(phoneLink('   ')).toBe('')
  expect(phoneLink('не указан')).toBe('')
})
it('does not promise delivery when disabled',()=>{
  expect(deliveryLabel({delivery_available:false,delivery_zones:'Аргун'})).toBe('')
  expect(deliveryLabel({delivery_available:true,delivery_zones:'Аргун'})).toBe('Аргун')
  expect(deliveryLabel({delivery_available:true})).toContain('уточните')
})
