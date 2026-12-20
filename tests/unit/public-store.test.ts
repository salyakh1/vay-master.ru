import { it, expect } from 'vitest'
import type { Product } from '../../types/db'
import { selection, groupOf, readStore } from '../../lib/public-store'

const goods = Array.from({ length: 13 }, (_, i) => ({
  id: String(i),
  name: i === 12 ? 'Шуруповёрт' : 'Товар',
  category: 'Инструмент',
  category_id: i === 12 ? 'b' : 'a',
  price: 13 - i,
})) as Product[]
it('sorts before limiting the shelf', () => {
  expect(selection(goods, '', '', 'asc')[0].id).toBe('12')
  expect(goods[0].id).toBe('0')
})
it('isolates categories with identical titles', () => {
  expect(selection(goods, 'b', '', 'new')).toEqual([goods[12]])
  expect(groupOf(goods[0]).key).not.toBe(groupOf(goods[12]).key)
})
it('normalizes case, spaces and ё', () => {
  expect(selection(goods, '', ' Шуруповерт ', 'new')).toEqual([goods[12]])
  expect(selection(goods, 'a', ' Шуруповерт ', 'new')).toEqual([])
})
it('reads beyond a capped response and rejects partial failures', async () => {
  let broken = false
  const db = {
    from: () => ({
      select() {
        return this
      },
      eq() {
        return this
      },
      or() {
        return this
      },
      order() {
        return this
      },
      range(start: number) {
        return {
          abortSignal: () =>
            broken && start
              ? { error: new Error('retry') }
              : { data: goods.slice(start, start + 6), count: 13 },
        }
      },
    }),
  } as unknown as Parameters<typeof readStore>[0]
  const load = () => readStore(db, 'store', new AbortController().signal)
  expect(await load()).toEqual(goods)
  broken = true
  await expect(load()).rejects.toThrow('retry')
})
