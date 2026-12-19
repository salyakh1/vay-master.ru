import { describe, expect, it } from 'vitest'
import { catalogDomain, matchCatalog, problemSearchQuery, type CatalogService } from '@/lib/catalog-match'
import { climateIntent, isApplianceMachinePhrase } from '@/lib/search-intent'
import { textHasToken, tokenizeSearch } from '@/lib/search-text'
import {
  changeCategory,
  exactServiceMatches,
  searchParamsToSelection,
  selectService,
  selectionToSearchParams,
} from '@/lib/search-selection'

const catalog: CatalogService[] = [
  svc('auto-charge', 'Заправка кондиционера', 'Кондиционер и климат', 'Автосервис'),
  svc('auto-diag', 'Диагностика кондиционера', 'Кондиционер и климат', 'Автосервис'),
  svc('home-install', 'Установка кондиционеров', 'Монтаж на высоте', 'Пром-альпинизм'),
  svc('home-electric', 'Щит и автоматика', 'Электромонтаж', 'Отделка и ремонт'),
  svc('auto-electric', 'Диагностика электрики', 'Автоэлектрик', 'Автосервис'),
  svc('home-rad', 'Монтаж радиаторов', 'Отопление', 'Отделка и ремонт'),
  svc('auto-rad', 'Замена радиатора/испарителя', 'Кондиционер и климат', 'Автосервис'),
  svc('home-tile', 'Укладка плитки', 'Плитка и камень', 'Отделка и ремонт'),
  svc('yard-tile', 'Тротуарная плитка', 'Мощение и брусчатка', 'Благоустройство'),
  svc('faucet', 'Замена смесителя', 'Мелкие сантехнические работы', 'Мастер на час'),
  svc('clog', 'Прочистка труб канализации', 'Прочистка труб канализации', 'Откачка и очистка канализации'),
  svc('washer', 'Стиральные машины', 'Бытовая техника', 'Ремонт техники'),
]

function svc(id: string, name: string, subcategoryName: string, categoryName: string): CatalogService {
  return {
    id,
    name,
    slug: id,
    subcategoryId: `${id}-sub`,
    subcategoryName,
    subcategorySlug: `${id}-sub`,
    categoryId: `${categoryName}-cat`,
    categoryName,
    categorySlug: categoryName,
  }
}

describe('search intent', () => {
  it('asks where the master is needed for a bare AC query', () => {
    expect(climateIntent('не холодит кондиционер').clarify).toBe(true)
    expect(climateIntent('кондёр').clarify).toBe(true)
  })

  it('prefers home installation and keeps apartment context', () => {
    expect(climateIntent('установка кондиционера').preferred).toBe('home')
    expect(climateIntent('кондеринер в квартире').domain).toBe('home')
    expect(climateIntent('сплит-система').domain).toBe('home')
    expect(climateIntent('кондиционер в машине').domain).toBe('auto')
    expect(climateIntent('кондиционер дома', 'auto').conflict).toBe(true)
  })

  it('does not treat a washing machine as a car', () => {
    expect(isApplianceMachinePhrase('кондиционер не работает в стиральной машине')).toBe(true)
    expect(climateIntent('кондиционер не работает в стиральной машине').aboutClimate).toBe(false)
  })

  it('does not match электрик inside автоэлектрик', () => {
    expect(textHasToken('Автоэлектрик', 'электрик')).toBe(false)
    expect(textHasToken('Электромонтаж', 'электрик')).toBe(true)
    expect(tokenizeSearch('Сплит-система')).toContain('кондиционер')
  })
})

describe('catalog match', () => {
  it('ranks home installation first for AC install', () => {
    const result = matchCatalog(catalog, 'установка кондиционера')
    expect(result.hits[0]?.id).toBe('home-install')
    expect(result.hits.some((hit) => hit.id === 'auto-charge')).toBe(true)
    expect(result.hits.find((hit) => hit.id === 'auto-charge')!.score).toBeLessThan(result.hits[0].score)
  })

  it('keeps apartment AC away from auto services', () => {
    const result = matchCatalog(catalog, 'кондиционер в квартире')
    expect(result.hits.every((hit) => hit.domain !== 'auto')).toBe(true)
    expect(result.hits.some((hit) => hit.id === 'home-install')).toBe(true)
  })

  it('keeps car AC on auto services', () => {
    const result = matchCatalog(catalog, 'заправка автокондиционера')
    expect(result.hits.length).toBeGreaterThan(0)
    expect(result.hits.every((hit) => hit.domain === 'auto')).toBe(true)
    expect(result.hits.some((hit) => hit.id === 'auto-charge')).toBe(true)
  })

  it('separates home electrician and auto electrician', () => {
    const home = matchCatalog(catalog, 'электрик в квартиру')
    const auto = matchCatalog(catalog, 'автоэлектрик')
    expect(home.hits.some((hit) => hit.path.includes('Автосервис') || hit.label.includes('Автосервис'))).toBe(false)
    expect(auto.hits.every((hit) => hit.domain === 'auto')).toBe(true)
  })

  it('separates heating radiator and car radiator', () => {
    const home = matchCatalog(catalog, 'замена батареи отопления')
    const auto = matchCatalog(catalog, 'радиатор машины')
    expect(home.hits.some((hit) => hit.id === 'home-rad')).toBe(true)
    expect(home.hits.some((hit) => hit.id === 'auto-rad')).toBe(false)
    expect(auto.hits.some((hit) => hit.id === 'auto-rad')).toBe(true)
    expect(auto.hits.some((hit) => hit.id === 'home-rad')).toBe(false)
  })

  it('separates bathroom tile and paving tile', () => {
    const home = matchCatalog(catalog, 'кафель в ванной')
    const yard = matchCatalog(catalog, 'тротуарная плитка')
    expect(home.hits.some((hit) => hit.id === 'home-tile')).toBe(true)
    expect(home.hits.some((hit) => hit.id === 'yard-tile')).toBe(false)
    expect(yard.hits.some((hit) => hit.id === 'yard-tile')).toBe(true)
  })

  it('maps household problems to catalog phrases', () => {
    expect(problemSearchQuery('течёт кран')).toContain('смесител')
    expect(problemSearchQuery('засор')).toContain('канализац')
    expect(problemSearchQuery('выбивает автомат')).toContain('автоматик')
    const faucet = matchCatalog(catalog, problemSearchQuery('течёт кран'))
    expect(faucet.hits.some((hit) => hit.id === 'faucet')).toBe(true)
  })

  it('does not treat автоматика as an auto service', () => {
    expect(
      catalogDomain({
        categoryName: 'Отделка и ремонт',
        subcategoryName: 'Электромонтаж',
        name: 'Щит и автоматика',
      })
    ).toBe('home')
  })

  it('asks for climate clarification in search mode', () => {
    const result = matchCatalog(catalog, 'не холодит кондиционер', undefined, 'search')
    expect(result.clarify).toBe(true)
    expect(matchCatalog(catalog, 'установка кондиционера', undefined, 'suggest').clarify).toBe(false)
  })

  it('keeps home installation only in search results for split install', () => {
    const result = matchCatalog(catalog, 'монтаж сплита дома', undefined, 'search')
    expect(result.serviceIds).toContain('home-install')
    expect(result.serviceIds).not.toContain('auto-charge')
  })
})

describe('search selection and exact masters', () => {
  it('writes service path into the URL snapshot', () => {
    const next = selectService(
      { q: 'кондиционер', page: 2 },
      {
        label: 'Установка кондиционеров · Монтаж на высоте · Пром-альпинизм',
        name: 'Установка кондиционеров',
        categoryId: 'cat-1',
        subcategoryId: 'sub-1',
        serviceId: 'home-install',
        domain: 'home',
      }
    )
    const params = selectionToSearchParams(next)
    expect(params.get('service')).toBe('home-install')
    expect(params.get('category')).toBe('cat-1')
    expect(params.get('subcategory')).toBe('sub-1')
    expect(searchParamsToSelection(params).service).toBe('home-install')
  })

  it('clears old service when category changes', () => {
    const next = changeCategory(
      { q: 'плитка', category: 'old', subcategory: 'sub', service: 'svc', page: 3 },
      'new'
    )
    expect(next.subcategory).toBeUndefined()
    expect(next.service).toBeUndefined()
    expect(next.page).toBe(1)
  })

  it('requires the same master to offer the exact service', () => {
    const masters = [
      { id: 'A', offers: [{ serviceId: 'clean', domain: 'auto' }] },
      { id: 'B', offers: [{ serviceId: 'install', domain: 'home' }] },
      { id: 'C', offers: [{ serviceId: 'clean', domain: 'home' }, { serviceId: 'install', domain: 'auto' }] },
    ]
    expect(exactServiceMatches(masters, ['install'], 'home').map((m) => m.id)).toEqual(['B'])
  })
})
