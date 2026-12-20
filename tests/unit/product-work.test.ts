import { it, expect } from 'vitest'
import { workRule, workSelection, workLinks, catalogRule } from '@/lib/product-work'
import { EMPTY_SELECTION, initialSelection } from '@/lib/order-catalog'
import type { Product, ProductCategory, ProductSubcategory } from '@/types/db'
import { loginUrl } from '@/lib/guest-access'
const id = (n: number) => '00000000-0000-4000-8000-00000000000' + n
const parent = { id: id(1), slug: 'flooring' } as ProductCategory
const child = {
  category_id: id(1),
  id: id(2),
  name: 'Ламинат',
  slug: 'flooring-laminate',
} as ProductSubcategory
const p = { category_id: id(1), subcategory_id: id(2) } as Product
const tree = [{ name: 'Отделка и ремонт', id: id(3), children: [{ name: 'Ламинат', id: id(4) }] }]
const expected = { categoryId: id(3), subcategoryId: id(4) }
const rule = workRule(parent, child)
const read = (href: string) => new URL(href, 'https://example.org').searchParams
it('matches the work IDs, independently of product IDs', () => {
  expect(workSelection(tree, rule)).toEqual(expected)
  expect(rule?.label).toBe('Уложить ламинат')
  expect(workSelection([...tree, ...tree], rule)).toEqual(EMPTY_SELECTION)
  expect(workSelection([{ ...tree[0], name: 'Автосервис' }], rule)).toEqual(EMPTY_SELECTION)
})
it('does not use an unrelated parent or a brand as work', () => {
  expect(workRule({ ...parent, slug: 'power-tools' }, child)).toBeUndefined()
  expect(workRule(parent, { ...child, category_id: id(5) })).toBeUndefined()
  expect(catalogRule([p], [parent], [child], [], 'Makita', 1)).toBeUndefined()
  expect(catalogRule([p], [parent], [child], [], '', 1)).toBeUndefined()
})
it('uses only a single confirmed direction', () => {
  expect(catalogRule([p], [parent], [child], [], ' ЛАМИНАТ ', 1)).toEqual(rule)
  expect(catalogRule([p], [parent], [child], [], 'ламинат', 13)).toBeUndefined()
  expect(catalogRule([p], [parent], [child], [child.id], '', 13)).toEqual(rule)
  expect(catalogRule([p], [parent], [child], [child.id, id(5)], '', 13)).toBeUndefined()
  expect(catalogRule([], [parent], [child], [child.id], '', 0)).toBeUndefined()
  expect(
    catalogRule([p, { ...p, subcategory_id: id(5) }], [parent], [child], [], 'ламинат', 2),
  ).toBeUndefined()
})
it('does not substitute car climate or work at height for domestic AC', () => {
  const ac = workRule({ ...parent, slug: 'ventilation-ac' }, { ...child, slug: 'ventilation-splits' })
  const other = [
    { name: 'Автосервис', id: id(5), children: [{ name: 'Кондиционер и климат', id: id(6) }] },
    { name: 'Пром-альпинизм', id: id(7), children: [{ name: 'Монтаж на высоте', id: id(8) }] },
  ]
  expect(workSelection(other, ac)).toEqual(EMPTY_SELECTION)
  expect(
    workSelection(
      [
        ...other,
        {
          name: 'Кондиционеры и вентиляция дома',
          id: id(3),
          children: [{ name: 'Домашний кондиционер', id: id(4) }],
        },
      ],
      ac,
    ),
  ).toEqual(expected)
})
it('keeps the order path after login, never passes a price, service or assignee', () => {
  const urls = workLinks(expected, rule!.label, 'Урус-Мартан', id(5))
  for (const href of Object.values(urls)) {
    const params = read(href)
    expect(initialSelection(tree, params.get('category'), params.get('subcategory'))).toEqual(expected)
    for (const key of ['master', 'service', 'seller_id', 'price', 'budget', 'q'])
      expect(params.has(key)).toBe(false)
  }
  expect(read(urls.create).get('productId')).toBe(id(5))
  expect(read(urls.create).get('title')).toBe(rule!.label)
  expect(read(urls.search).get('city')).toBe('Урус-Мартан')
  expect(read(loginUrl(urls.create)).get('returnTo')).toBe(urls.create)
})
it('does not supply a guessed title for manual selection', () => {
  expect(workLinks(EMPTY_SELECTION, 'Не должно попасть').create).toBe('/orders/new?from=products')
})
