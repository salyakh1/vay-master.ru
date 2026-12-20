import { expect, it } from 'vitest'
import { cardPhotos, cardPrice, cardStock, recentProduct } from '../../lib/product-card'

it('shows an empty stock or an explicit withdrawal as unavailable',()=>{
  expect(cardStock({in_stock:true,stock_count:0})).toBe('Нет в наличии')
  expect(cardStock({in_stock:false,stock_count:12})).toBe('Нет в наличии')
  expect(cardStock({in_stock:true,stock_count:-1})).toBe('Нет в наличии')
})
it('does not turn unknown quantity into zero',()=>{
  expect(cardStock({in_stock:true,stock_count:null})).toBe('В наличии')
  expect(cardStock({in_stock:true,stock_count:1})).toBe('В наличии')
  expect(cardStock({})).toBe('Уточните наличие')
})
it('keeps kopecks and separates thousands',()=>{
  expect(cardPrice(123456.75).replace(/\s/g,' ')).toBe('123 456,75 ₽')
  expect(cardPrice(895.5)).toBe('895,50 ₽')
  expect(cardPrice(0)).toBe('0 ₽')
  expect(cardPrice(null)).toBe('Цена не указана')
  expect(cardPrice(NaN)).toBe('Цена не указана')
})
it('keeps usable images in order',()=>{
  expect(cardPhotos([null,' ','  /a.jpg ','/a.jpg','oops','https://example.org/b.jpg'])).toEqual(['/a.jpg','https://example.org/b.jpg'])
  expect(cardPhotos(null)).toEqual([])
})
it('only marks items less than seven days old',()=>{
  const d='2026-01-01T00:00:00Z'
  const t=Date.parse(d)
  expect(recentProduct(d,t)).toBe(true)
  expect(recentProduct(d,t-1)).toBe(false)
  expect(recentProduct(d,t+604800000)).toBe(false)
  expect(recentProduct('invalid',t)).toBe(false)
})
