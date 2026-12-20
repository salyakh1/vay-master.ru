import { describe, expect, it } from 'vitest'
import catalog from '@/lib/product-icon-map.json'
import { productIcon } from '@/lib/product-icons'

describe('Иконки товарного фильтра', () => {
  it('содержит отдельный контур для каждого пункта каталога', () => {
    const items = catalog.flatMap(c => [c, ...c.children])
    expect(catalog.length).toBeGreaterThanOrEqual(30)
    expect(items.length - catalog.length).toBeGreaterThanOrEqual(336)
    expect(new Set(items.map(item => item.slug)).size).toBe(items.length)
    expect(new Set(items.map(item => item.d)).size).toBe(items.length)
    for (const item of items) expect(item.d).toMatch(/^M[0-9 MmLlVvHhCcSsQqTtAaZz.,-]+$/)
  })
  it('находит каждый значок по slug и по точному названию в своём разделе', () => {
    for (const c of catalog) {
      expect(productIcon({ slug: c.slug }).d).toBe(c.d)
      expect(productIcon({ name: c.name }).d).toBe(c.d)
      for (const sub of c.children) {
        expect(productIcon({ slug: c.slug }, { slug: sub.slug }).d).toBe(sub.d)
        expect(productIcon({ name: c.name }, { name: sub.name }).d).toBe(sub.d)
      }
    }
  })
  it('различает одноимённые датчики и трубы', () => {
    const named = (slug: string, name: string) => productIcon({ slug }, { name }).slug
    expect(named('electrical-lighting', 'Датчики')).toBe('electrical-sensors')
    expect(named('low-voltage-smart-home', 'Датчики')).toBe('smart-home-sensors')
    expect(named('auto-electronics', 'Датчики')).toBe('auto-sensors')
    expect(named('heating-boilers', 'Трубы')).toBe('heating-pipes')
    expect(named('plumbing-water-supply', 'Трубы')).toBe('plumbing-pipes')
  })
  it('учитывает пробелы, регистр и букву ё', () => {
    expect(productIcon({ name: '  КРЕПЁЖ  и метизы ' }).slug).toBe('fasteners-hardware')
    expect(productIcon({ slug: 'heating-boilers' }, { name: '  Тёплый Пол ' }).slug).toBe('heating-floor')
  })
  it('сохраняет значок после переименования', () => {
    expect(productIcon({ slug: 'flooring', name: 'Пол' }, { slug: 'flooring-laminate', name: 'Другое' }).slug)
      .toBe('flooring-laminate')
  })
  it('для неизвестной подкатегории возвращает родительский значок', () => {
    expect(productIcon({ slug: 'auto-electronics' }, { slug: 'ventilation-home-ac' }).slug).toBe('auto-electronics')
    expect(productIcon({ slug: 'ventilation-ac' }, { name: 'Кондиционеры для дома' }).slug).toBe('ventilation-home-ac')
  })
  it('неизвестным категориям даёт нейтральный значок', () => {
    expect(productIcon(null).slug).toBe('package')
    expect(productIcon({ name: 'Новая группа' }, { name: 'Трубы' }).slug).toBe('package')
  })
})
