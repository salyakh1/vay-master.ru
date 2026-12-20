import { it, expect } from 'vitest'
import { parseProduct, checkPair, reorder, uploadPhotos, validImages } from '../../lib/product-editor'
const a = '00000000-0000-4000-8000-000000000001',
  b = '00000000-0000-4000-8000-000000000002'
const fields = {
  name: ' Дрель ',
  description: ' 18 В ',
  category_id: a,
  subcategory_id: b,
  price: '1',
  stock_count: '',
  in_stock: true,
}
it.each(['0', '0,50', '3.141', '1e2', '-1', '1 2', '100000000', ''])('rejects %s', (price) =>
  expect(() => parseProduct({ ...fields, price })).toThrow(),
)
it('reads a localized price and distinguishes null from zero', () => {
  expect(parseProduct({ ...fields, price: '1 000,50' })).toMatchObject({
    price: 1000.5,
    name: 'Дрель',
    description: '18 В',
    stock_count: null,
  })
  expect(parseProduct({ ...fields, stock_count: '0' })).toMatchObject({ price: 1, stock_count: 0 })
  expect(parseProduct({ ...fields, in_stock: false, stock_count: 4 })).toMatchObject({
    in_stock: false,
    stock_count: 4,
  })
})
it.each([
  { name: ' ' },
  { description: '' },
  { stock_count: -1 },
  { stock_count: 1.1 },
  { category_id: '' },
  { in_stock: 'true' },
])('rejects bad data %o', (bad) => expect(() => parseProduct({ ...fields, ...bad })).toThrow())
it('checks the category pair', () => {
  expect(() => checkPair(a, b, { id: b, category_id: b })).toThrow()
  expect(() => checkPair(a, b, { id: b, category_id: a })).not.toThrow()
})
it('makes a cover without mutating the original', () => {
  const x = ['a', 'b', 'c']
  expect(reorder(x, 2, 0)).toEqual(['c', 'a', 'b'])
  expect(x[0]).toBe('a')
})
it('accepts existing photos and up to ten unique own paths', () => {
  const base = 'https://test/owner/'
  const ten = Array.from({ length: 10 }, (_, i) => base + i + '.webp')
  expect(validImages(ten, base, [])).toBe(true)
  expect(validImages([...ten, base + '11.jpg'], base, [])).toBe(false)
  expect(validImages([ten[0], ten[0]], base, [])).toBe(false)
  expect(validImages(['legacy.png'], base, ['legacy.png'])).toBe(true)
  expect(validImages([base + '../other.jpg'], base, [])).toBe(false)
  expect(validImages([], base, [])).toBe(true)
})
it('keeps the order and retries only failed photos', async () => {
  const calls: string[] = []
  const list = ['a', 'b', 'c'].map((key) => ({ key, file: {} as File, src: key }))
  const upload = async (_: File, key: string) => {
    calls.push(key)
    if (calls.length === 2) throw new Error()
    return key
  }
  const once = await uploadPhotos(list, upload)
  expect(once[1].failed).toBe(true)
  expect((await uploadPhotos(once, upload)).map((x) => x.url)).toEqual(['a', 'b', 'c'])
  expect(calls).toEqual(['a', 'b', 'c', 'b'])
})
