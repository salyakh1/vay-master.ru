export type Role = 'master' | 'seller' | 'client'
export type Section = 'services' | 'portfolio' | 'reviews' | 'products' | 'orders' | 'about'
export type Metric = 'rating' | 'reviews' | 'followers' | 'following' | 'products' | 'orders'

const first: Record<Role, readonly Section[]> = {
  master: ['services', 'reviews', 'portfolio', 'about'],
  seller: ['about', 'reviews', 'products'],
  client: ['orders', 'about', 'reviews'],
}

export function orderSections(role: Role, visible: readonly Section[]): Section[] {
  const allowed = new Set(visible)
  return Array.from(new Set([...first[role], ...visible])).filter((key) => allowed.has(key))
}

export function formatMetric(id: Metric, value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return '—'
  if (id === 'rating') return value > 0 && value <= 5 ? value.toFixed(1).replace('.', ',') : '—'
  return new Intl.NumberFormat('ru-RU').format(value)
}

export interface Offer {
  key: string
  label: string
  parent: string
  priceText: string | null
  iconPath?: string[]
}

export function summarise(offers: readonly Offer[]): string {
  const word = (s: string) => s.trim().toLowerCase().replace(/ё/g, 'е')
  const firstTwo = offers.slice(0, 2).map((offer) => {
    const ambiguous = offers.some(
      (other) =>
        other.key !== offer.key &&
        word(other.label) === word(offer.label) &&
        word(other.parent) !== word(offer.parent)
    )
    return ambiguous && offer.parent ? `${offer.label} · ${offer.parent}` : offer.label
  })
  return firstTwo.join(', ') + (offers.length > 2 ? ` и ещё ${offers.length - 2}` : '')
}
