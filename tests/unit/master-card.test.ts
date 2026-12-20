import { describe, expect, it } from 'vitest'
import { getCardServices, reviewText, getSelectedServices } from '@/lib/master-card'

const services = ['Монтаж кровли', 'Водосток', 'Утепление', 'Мягкая кровля', 'Замена окна']
const rows = services.map((name, i) => ({
  service: { id: String(i), name, subcategory: { id: i === 4 ? 'window' : 'roof', category: { id: 'build' } } },
  price: i === 3 ? '650' : 1100,
  price_unit: i === 3 ? 'm2' : 'm',
}))
const profile = { profile_services: rows }
const names = (card: ReturnType<typeof getCardServices>) => card.items.map((item) => item.name)

describe('Список мастеров', () => {
  it.each([0, 1, 2, 3, 4, 5])('ограничивает список из %i услуг и ставит многоточие только при наличии продолжения', (n) => {
    const card = getCardServices({ profile_services: rows.slice(0, n) })
    expect(names(card)).toEqual(services.slice(0, Math.min(n, 3)))
    expect(card.more).toBe(n > 3)
    expect(card.items.every((item) => !item.matched && !item.price)).toBe(true)
  })
  it('не теряет другие услуги при совпадении с ценой за квадратный метр', () => {
    const card = getCardServices(profile, { serviceIds: ['3'] })
    expect(names(card)).toEqual([services[3], services[0], services[1]])
    expect(card.items.map((item) => item.price)).toEqual(['650 ₽/м²', null, null])
    expect(card.more).toBe(true)
    expect(profile.profile_services.map((r) => r.service.name)).toEqual(services)
  })
  it('сохраняет порядок нескольких совпадений и не подставляет цену похожей услуги', () => {
    const card = getCardServices(profile, { serviceIds: ['4', '3'], query: 'монтаж' })
    expect(names(card)).toEqual([services[3], services[4], services[0]])
    expect(card.items.map((s) => s.matched)).toEqual([true, true, false])
    expect(card.items[1].price).toContain('₽/м')
    expect(card.items[2].price).toBeNull()
  })
  it('по тексту без ID выделяет совпадение за пределами первых трёх', () => {
    const card = getCardServices(profile, { query: ' МЯГКАЯ ' })
    expect(card.items[0]).toMatchObject({ name: 'Мягкая кровля', matched: true, price: '650 ₽/м²' })
  })
  it('не выдаёт цену по случайному тексту при точном выборе другой услуги', () => {
    const card = getCardServices(profile, { serviceIds: ['different'], query: 'кровл' })
    expect(card.items.every((item) => !item.matched && !item.price)).toBe(true)
  })
  it('поднимает выбранную подкатегорию, без вымышленного точного совпадения', () => {
    const card = getCardServices(profile, { categoryId: 'build', subcategoryId: 'window' })
    expect(names(card)[0]).toBe(services[4])
    expect(card.items[0].matched).toBe(false)
    expect(card.items[0].price).toBeNull()
  })
  it('пропускает пустые записи, повторы названий и ID до подсчёта', () => {
    const card = getCardServices({ profile_services: [
      ...rows.slice(0, 3), { service: null }, { service: { name: '   ' } },
      { service: { name: '  МОНТАЖ   КРОВЛИ ' } }, { service: { id: '1', name: 'Другая подпись' } },
    ] })
    expect(names(card)).toEqual(services.slice(0, 3))
    expect(card.more).toBe(false)
  })
  it('не показывает нулевую цену из пустой строки или отрицательной цены', () => {
    for (const price of ['', ' ', -1, undefined, 'ошибка', null]) {
      const card = getCardServices({ profile_services: [{ ...rows[0], price }] }, { serviceIds: ['0'] })
      expect(card.items[0].price).toBeNull()
    }
  })
  it('сохраняет прежние замены при пустом списке услуг', () => {
    expect(getCardServices({ profile_subcategories: [{ subcategory: { name: 'Полы' } }], specialization: 'Монтажник' }).fallback).toBe('Полы')
    expect(getCardServices({ profile_services: [{ service: null }], specialization: 'Маляр' }).fallback).toBe('Маляр')
    expect(getCardServices({ description: 'Стаж 12 лет' }).fallback).toBe('Стаж 12 лет')
    expect(getCardServices({})).toEqual({ items: [], more: false, fallback: '' })
  })
  it('находит названия из разных веток дерева в порядке выбора', () => {
    const tree = [{ name: 'Строительство', subcategories: rows.map(({ service }) => ({ name: 'Кровля', services: [service] })) }]
    const selected = getSelectedServices(tree, ['3', '1', 'неизвестно'])
    expect(selected.map((s) => s.name)).toEqual(['Мягкая кровля', 'Водосток'])
    expect(selected[0].path).toEqual(['Строительство', 'Кровля', 'Мягкая кровля'])
    expect(getSelectedServices([], ['3'])).toEqual([])
  })
  it('выводит только имеющиеся отзывы и согласует числительные', () => {
    expect([undefined, 0, 1, 2, 5, 11, 21, 114].map(reviewText)).toEqual([
      '', '', '1 отзыв', '2 отзыва', '5 отзывов', '11 отзывов', '21 отзыв', '114 отзывов',
    ])
  })
})
