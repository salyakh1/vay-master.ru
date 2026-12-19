import { describe, expect, it } from 'vitest'
import rows from '@/lib/catalog-icon-mapping.json'
import {
  buildOrderTree,
  initialSelection,
  orderSelection,
  filterOrderTree,
  orderPath,
  validOrderIds,
  validOrderPhotos,
  sameOrderDraft,
  orderBudget,
  orderSearchText,
} from '@/lib/order-catalog'
import { pluralResponse } from '@/components/orders/order-utils'

const roots = rows.filter((r) => r.path.length === 1).map(({ path: [name] }) => ({ name, id: name }))
const children = rows
  .filter((r) => r.path.length === 2)
  .map(({ path: [category_id, name] }, i) => ({ category_id, name, id: String(i) }))
const tree = buildOrderTree(roots, children)
describe('Каталог заказов', () => {
  it('сохраняет все ветки первых двух уровней и их связь', () => {
    expect(tree.length).toBe(roots.length)
    expect(tree.flatMap((c) => c.children).length).toBe(children.length)
    for (const row of children) {
      const value = initialSelection(tree, row.category_id, row.id)
      expect(orderSelection(tree, value).subcategory?.name).toBe(row.name)
      expect(orderSelection(tree, { ...value, categoryId: 'wrong' }).subcategory).toBeUndefined()
    }
  })
  it('находит ламинат и показывает только два уровня', () => {
    const result = filterOrderTree(tree, ' ЛАМИНАТ ')
    expect(result.map((row) => row.name)).toEqual(['Отделка и ремонт'])
    expect(result[0].children.map((s) => s.name)).toEqual(['Ламинат'])
    expect(filterOrderTree(tree, 'ремонт ламинат')).toEqual(result)
    expect(filterOrderTree(tree, 'укладка ламината')).toEqual([])
    expect(initialSelection(tree, 'Автосервис', result[0].children[0].id).subcategoryId).toBe('')
    expect(orderPath({ category: 'Старая категория' })).toEqual(['Старая категория'])
  })
  it('поддерживает добавление новых подкатегорий независимо от карты иконок', () => {
    expect(
      buildOrderTree([{ id: '1', name: 'Любая' }], [{ category_id: '1', name: 'Новая', id: '2' }])[0]
        .children[0].id,
    ).toBe('2')
  })
  it('отклоняет отсутствующий или некорректный ID', () => {
    const id = '442650ac-ee32-48e0-9d7b-9a10f4c88f44'
    expect(validOrderIds(id, id)).toBe(true)
    expect(validOrderIds('', id)).toBe(false)
    expect(validOrderIds(id, null)).toBe(false)
  })
  it('принимает от нуля до трёх фото', () => {
    for (const n of [0, 1, 2, 3, 4, 10]) expect(validOrderPhotos(Array(n).fill('a.jpg'))).toBe(n <= 3)
    for (const bad of ['a.jpg', [null], [' '], {}]) expect(validOrderPhotos(bad)).toBe(false)
  })
  it('различает черновики с другими фото или подкатегорией', () => {
    const a = {
      title: 'Нужен мастер',
      description: 'Ламинат',
      category: 'Отделка',
      category_id: 'a',
      subcategory_id: 'b',
      location: { city: 'Грозный', address: 'Центр' },
      imageUrls: ['1', '2'],
    }
    expect(sameOrderDraft(a, a)).toBe(true)
    expect(sameOrderDraft({ ...a, subcategory_id: 'c' }, a)).toBe(false)
    expect(sameOrderDraft({ ...a, imageUrls: ['2', '1'] }, a)).toBe(false)
    expect(sameOrderDraft({ ...a, imageUrls: [] }, a)).toBe(false)
  })
  it('проверяет бюджет и поисковый текст', () => {
    expect(orderBudget(' 12 500,20')).toBe(12500.2)
    expect(orderBudget('')).toBeNull()
    for (const bad of ['0', '10.2.3', '1руб', '-50', '100000000']) expect(orderBudget(bad)).toBeNaN()
    expect(orderSearchText('  Урус-Мартан, 45 м²  ')).toBe('Урус-Мартан 45 м')
  })
  it('правильно склоняет отклики', () => {
    expect([0, 1, 4, 11, 21, 22, 29].map(pluralResponse)).toEqual([
      'откликов',
      'отклик',
      'отклика',
      'откликов',
      'отклик',
      'отклика',
      'откликов',
    ])
  })
})
