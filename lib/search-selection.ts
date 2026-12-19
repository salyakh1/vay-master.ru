export type SearchSelection = {
  q: string
  category?: string
  subcategory?: string
  service?: string
  city?: string
  radius?: number
  domain?: string
  page: number
}

export type ServiceHit = {
  label: string
  name?: string
  categoryId?: string
  subcategoryId?: string
  serviceId?: string
  domain?: string
  type?: string
}

export function selectService(prev: SearchSelection, hit: ServiceHit): SearchSelection {
  return {
    ...prev,
    q: hit.name || hit.label,
    category: hit.categoryId,
    subcategory: hit.subcategoryId,
    service: hit.serviceId,
    domain: hit.domain || prev.domain,
    page: 1,
  }
}

export function changeCategory(prev: SearchSelection, category?: string): SearchSelection {
  return { ...prev, category, subcategory: undefined, service: undefined, page: 1 }
}

export function changeSubcategory(prev: SearchSelection, subcategory?: string): SearchSelection {
  return { ...prev, subcategory, service: undefined, page: 1 }
}

export function clearFilters(prev: SearchSelection): SearchSelection {
  return { ...prev, category: undefined, subcategory: undefined, service: undefined, city: undefined, domain: undefined, page: 1 }
}

export function clearAll(prev: SearchSelection): SearchSelection {
  return { q: '', page: 1 }
}

export function selectionToSearchParams(selection: SearchSelection): URLSearchParams {
  const params = new URLSearchParams()
  if (selection.q.trim()) params.set('q', selection.q.trim())
  if (selection.category) params.set('category', selection.category)
  if (selection.subcategory) params.set('subcategory', selection.subcategory)
  if (selection.service) params.set('service', selection.service)
  if (selection.city?.trim()) params.set('city', selection.city.trim())
  if (selection.domain) params.set('domain', selection.domain)
  if (selection.radius && selection.radius > 0) params.set('radius', String(selection.radius))
  return params
}

export function searchParamsToSelection(params: URLSearchParams): SearchSelection {
  const radiusRaw = Number(params.get('radius'))
  return {
    q: params.get('q') || '',
    category: params.get('category') || undefined,
    subcategory: params.get('subcategory') || undefined,
    service: params.get('service') || undefined,
    city: params.get('city') || undefined,
    domain: params.get('domain') || undefined,
    radius: Number.isFinite(radiusRaw) && radiusRaw > 0 ? radiusRaw : undefined,
    page: Math.max(1, Number(params.get('page')) || 1),
  }
}

export function uniqueIds(ids: string[]): string[] {
  return Array.from(new Set(ids.filter(Boolean)))
}

export type MasterOffer = { serviceId: string; domain?: string }
export type MasterWithOffers = { id: string; offers: MasterOffer[] }

/** Мастер подходит, только если нужная услуга есть в его подтверждённых связях. */
export function exactServiceMatches(
  masters: MasterWithOffers[],
  serviceIds: string[],
  domain?: string
): MasterWithOffers[] {
  const wanted = new Set(serviceIds)
  return masters.filter((master) =>
    master.offers.some((offer) => wanted.has(offer.serviceId) && (!domain || !offer.domain || offer.domain === domain))
  )
}
