import { describe, expect, it } from 'vitest'
import { formatMetric, orderSections, summarise } from '@/lib/owner-profile-model'

describe('owner profile model', () => {
  it('orders only visible sections for each role', () => {
    expect(orderSections('master', ['reviews', 'services', 'portfolio'])).toEqual(['services', 'reviews', 'portfolio'])
    expect(orderSections('seller', ['reviews', 'products', 'about'])).toEqual(['about', 'reviews', 'products'])
    expect(orderSections('client', ['about', 'orders'])).toEqual(['orders', 'about'])
    expect(orderSections('seller', ['products', 'reviews', 'about'])).toEqual(['about', 'reviews', 'products'])
    expect(orderSections('master', ['portfolio', 'about', 'services', 'reviews'])).toEqual([
      'services',
      'reviews',
      'portfolio',
      'about',
    ])
  })

  it('keeps missing rating separate from zero reviews', () => {
    expect(formatMetric('rating', 0)).toBe('—')
    expect(formatMetric('rating', null)).toBe('—')
    expect(formatMetric('reviews', 0)).toBe('0')
    expect(formatMetric('rating', 4.8)).toBe('4,8')
  })

  it('keeps duplicate service names distinct by parent', () => {
    const offers = ['Водосточная система', 'Мягкая кровля', 'Карнизные работы'].map((label, index) => ({
      key: String(index),
      label,
      parent: 'Кровельные работы',
      priceText: null,
    }))
    expect(summarise(offers)).toBe('Водосточная система, Мягкая кровля и ещё 1')
    const two = ['Авто', 'Дом'].map((parent, index) => ({
      key: String(index),
      parent,
      label: 'Кондиционер',
      priceText: null,
    }))
    expect(summarise(two)).toBe('Кондиционер · Авто, Кондиционер · Дом')
  })
})
