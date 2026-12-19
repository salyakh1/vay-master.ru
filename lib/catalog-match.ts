import { climateIntent, detectDomain, type SearchDomain } from '@/lib/search-intent'
import { matchedTokenCount, normalizeSearchText, stemToken, textHasToken, tokenizeSearch } from '@/lib/search-text'

export type CatalogService = {
  id: string
  name: string
  slug: string
  subcategoryId: string
  subcategoryName: string
  subcategorySlug: string
  categoryId: string
  categoryName: string
  categorySlug: string
}

export type CatalogHit = {
  id: string
  type: 'category' | 'subcategory' | 'service' | 'clarify'
  name: string
  label: string
  path: string
  categoryId?: string
  subcategoryId?: string
  serviceId?: string
  domain?: SearchDomain
  score: number
}

const AUTO_CATEGORIES = new Set(['автосервис', 'автоперевозки', 'автоподбор'])
const YARD_HINTS = ['благоустрой', 'тротуар', 'брусчат', 'мощен', 'озелен']

export function catalogDomain(entry: Pick<CatalogService, 'categoryName' | 'subcategoryName' | 'name'>): SearchDomain {
  const category = normalizeSearchText(entry.categoryName)
  const path = normalizeSearchText(`${entry.categoryName} ${entry.subcategoryName} ${entry.name}`)
  const tokens = path.split(' ').filter(Boolean)
  const autoToken = tokens.some(
    (token) =>
      token === 'авто' ||
      (token.startsWith('авто') && !token.startsWith('автомат'))
  )
  if (AUTO_CATEGORIES.has(category) || autoToken) return 'auto'
  if (YARD_HINTS.some((hint) => path.includes(hint))) return 'yard'
  return 'home'
}

export function pathLabel(entry: Pick<CatalogService, 'name' | 'subcategoryName' | 'categoryName'>): string {
  return `${entry.name} · ${entry.subcategoryName} · ${entry.categoryName}`
}

function queryTokensForMatch(raw: string): string[] {
  const stop = new Set([
    'в',
    'на',
    'и',
    'для',
    'по',
    'не',
    'нужен',
    'нужна',
    'нужно',
    'мастер',
    'дома',
    'доме',
    'квартире',
    'квартира',
    'квартиру',
    'квартиры',
    'машине',
    'машина',
    'машины',
    'авто',
    'офисе',
    'офис',
    'ванной',
    'ванная',
    'ванную',
    'доме',
    'дома',
  ])
  return tokenizeSearch(raw).filter((token) => !stop.has(token))
}

function scoreText(query: string, catalogText: string): number {
  const tokens = queryTokensForMatch(query)
  if (tokens.length === 0) return 0
  let matched = 0
  for (const token of tokens) {
    if (textHasToken(catalogText, token)) matched += 1
  }
  if (matched === 0) return 0
  const objectTokens = new Set(['кондиционер', 'плитка', 'радиатор', 'электромонтаж', 'смеситель', 'канализация'])
  const objectMatched = tokens.some((token) => {
    const stem = stemToken(token)
    return (objectTokens.has(token) || objectTokens.has(stem) || stem.startsWith('смесител') || stem.startsWith('канализац')) && textHasToken(catalogText, token)
  })
  if (tokens.length >= 2 && matched < 2 && !objectMatched) return 0
  const coverage = matched / tokens.length
  const nameBonus = matchedTokenCount(tokens.join(' '), catalogText) === tokens.length ? 4 : 0
  return matched * 10 + coverage * 5 + nameBonus
}

export function matchCatalog(
  services: CatalogService[],
  rawQuery: string,
  selectedDomain?: SearchDomain,
  mode: 'suggest' | 'search' = 'suggest'
): { hits: CatalogHit[]; clarify: boolean; domain?: SearchDomain; serviceIds: string[]; subcategoryIds: string[]; categoryIds: string[] } {
  const climate = climateIntent(rawQuery, selectedDomain)
  const domain = climate.aboutClimate ? climate.domain ?? climate.preferred : detectDomain(rawQuery, selectedDomain)
  const clarify = climate.aboutClimate && climate.clarify && !climate.install && !selectedDomain

  const hits: CatalogHit[] = []
  const query = rawQuery.trim()
  if (query.length < 2) {
    return { hits, clarify: false, domain, serviceIds: [], subcategoryIds: [], categoryIds: [] }
  }

  for (const service of services) {
    const serviceDomain = catalogDomain(service)
    if (selectedDomain && serviceDomain !== selectedDomain) continue
    const explicitDomain = Boolean(selectedDomain) || Boolean(climate.domain) || Boolean(detectDomain(rawQuery, selectedDomain) && !climate.aboutClimate)
    if (!explicitDomain && mode === 'suggest' && climate.preferred) {
      if (serviceDomain !== 'home' && serviceDomain !== 'auto') continue
    } else {
      if (!selectedDomain && domain === 'auto' && serviceDomain !== 'auto') continue
      if (!selectedDomain && domain === 'yard' && serviceDomain !== 'yard') continue
      if (!selectedDomain && domain === 'home' && serviceDomain !== 'home') continue
    }

    const path = `${service.categoryName} ${service.subcategoryName} ${service.name}`
    let score = Math.max(scoreText(query, service.name), scoreText(query, path) * 0.8)
    if (score <= 0) continue

    if (climate.aboutClimate) {
      const name = normalizeSearchText(service.name)
      if (climate.install && name.includes('установ')) score += 20
      if (climate.preferred === 'home' && serviceDomain === 'home') score += 12
      if (climate.preferred === 'auto' && serviceDomain === 'auto') score += 12
      if (climate.preferred && serviceDomain !== climate.preferred) score -= 18
      if (!climate.install && name.includes('заправ')) score += 1
    }

    const normalizedQuery = normalizeSearchText(query)
    if (normalizedQuery.includes('электромонтаж') && !normalizedQuery.includes('авто')) {
      if (serviceDomain === 'home') score += 8
      if (serviceDomain === 'auto') score -= 12
    }

    hits.push({
      id: service.id,
      type: 'service',
      name: service.name,
      label: pathLabel(service),
      path: `${service.categoryName} → ${service.subcategoryName}`,
      categoryId: service.categoryId,
      subcategoryId: service.subcategoryId,
      serviceId: service.id,
      domain: serviceDomain,
      score,
    })
  }

  const seenSub = new Set<string>()
  const seenCat = new Set<string>()
  for (const service of services) {
    const serviceDomain = catalogDomain(service)
    if (selectedDomain && serviceDomain !== selectedDomain) continue
    if (domain === 'home' && serviceDomain !== 'home') continue
    if (domain === 'auto' && serviceDomain !== 'auto') continue
    if (domain === 'yard' && serviceDomain !== 'yard') continue

    if (!seenSub.has(service.subcategoryId)) {
      const score = scoreText(query, service.subcategoryName)
      if (score > 0) {
        seenSub.add(service.subcategoryId)
        hits.push({
          id: service.subcategoryId,
          type: 'subcategory',
          name: service.subcategoryName,
          label: `${service.subcategoryName} · ${service.categoryName}`,
          path: service.categoryName,
          categoryId: service.categoryId,
          subcategoryId: service.subcategoryId,
          domain: serviceDomain,
          score: score + 2,
        })
      }
    }
    if (!seenCat.has(service.categoryId)) {
      const score = scoreText(query, service.categoryName)
      if (score > 0) {
        seenCat.add(service.categoryId)
        hits.push({
          id: service.categoryId,
          type: 'category',
          name: service.categoryName,
          label: service.categoryName,
          path: 'Категория',
          categoryId: service.categoryId,
          domain: serviceDomain,
          score,
        })
      }
    }
  }

  hits.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label, 'ru'))

  const top = hits.slice(0, 8)
  const searchDomain = selectedDomain ?? (mode === 'search' ? climate.preferred ?? domain : domain)
  const bestServices = hits.filter(
    (hit) =>
      hit.type === 'service' &&
      hit.score >= (hits[0]?.score ?? 0) - 8 &&
      (!searchDomain || hit.domain === searchDomain)
  )
  return {
    hits: top,
    clarify,
    domain: selectedDomain ?? domain,
    serviceIds: bestServices.map((hit) => hit.serviceId!).filter(Boolean),
    subcategoryIds: hits.filter((hit) => hit.type === 'subcategory').map((hit) => hit.subcategoryId!).filter(Boolean),
    categoryIds: hits.filter((hit) => hit.type === 'category').map((hit) => hit.categoryId!).filter(Boolean),
  }
}

export function problemSearchQuery(raw: string): string {
  const normalized = normalizeSearchText(raw)
  if (normalized.includes('автокран') || normalized.includes('башенн')) return raw
  if (normalized.includes('течет кран') || normalized.includes('капает кран') || normalized === 'кран') return 'замена смесителя'
  if (normalized.includes('засор')) return 'прочистка канализации'
  if (normalized.includes('выбивает автомат') || normalized.includes('нет света')) return 'щит автоматика розетк'
  if (normalized.includes('стиралк')) return 'стиральные машины'
  if (normalized.includes('переобу')) return 'шиномонтаж'
  return raw
}
