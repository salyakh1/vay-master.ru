import { MASTER_SPECS_LIMIT, getMasterSpecs } from './master-display'
import { formatServicePrice, type ProfileServicePriceRow } from './service-price'

type CardServiceRow = ProfileServicePriceRow & {
  service?: {
    subcategory?: { id?: string; category?: { id?: string } | null } | null
  } | null
}

type CardSource = Omit<Parameters<typeof getMasterSpecs>[0], 'profile_services'> & {
  profile_services?: CardServiceRow[] | null
}

type CardSelection = {
  serviceIds?: string[]
  query?: string
  categoryId?: string
  subcategoryId?: string
}

export function getCardServices(master: CardSource, selection: CardSelection = {}) {
  const ids = new Set(selection.serviceIds?.filter(Boolean))
  const query = selection.query?.trim().toLowerCase() || ''
  const rows = Array.isArray(master.profile_services) ? master.profile_services : []

  // Сначала выбираем совпадения, затем ограничиваем число строк. Порядок мастеров и данные профиля не меняются.
  const ordered = rows.flatMap((row) => {
    const service = row?.service
    const name = service?.name?.trim().replace(/\s+/g, ' ')
    if (!name) return []
    const id = service?.id || row.service_id
    const key = name.toLowerCase()
    const matched = ids.size ? !!id && ids.has(id) : query.length >= 2 && key.includes(query)
    const sub = service?.subcategory
    const related = selection.subcategoryId
      ? sub?.id === selection.subcategoryId
      : !!selection.categoryId && sub?.category?.id === selection.categoryId
    const price = matched && String(row.price ?? '').trim()
      ? formatServicePrice(row.price, row.price_unit)
      : null
    return [{ name, key, id, matched, price, priority: matched ? 2 : related ? 1 : 0 }]
  }).sort((a, b) => b.priority - a.priority)

  const names = new Set<string>()
  const seenIds = new Set<string>()
  const distinct = ordered.filter(({ key, id }) => {
    if (names.has(key) || (id && seenIds.has(id))) return false
    names.add(key)
    if (id) seenIds.add(id)
    return true
  })

  return {
    items: distinct.slice(0, MASTER_SPECS_LIMIT),
    more: distinct.length > MASTER_SPECS_LIMIT,
    fallback: distinct.length ? '' : getMasterSpecs({ ...master, profile_services: [] }),
  }
}

const plural = new Intl.PluralRules('ru-RU')
export function reviewText(count?: number | null) {
  if (count == null || !Number.isSafeInteger(count) || count <= 0) return ''
  const form = plural.select(count)
  return `${count} ${form === 'one' ? 'отзыв' : form === 'few' ? 'отзыва' : 'отзывов'}`
}

type FilterTree = Array<{
  name: string
  subcategories: Array<{ name: string; services: Array<{ id: string; name: string }> }>
}>

export function getSelectedServices(tree: FilterTree, ids: string[]) {
  if (!ids.length) return []
  const wanted = new Set(ids)
  const byId = new Map<string, { name: string; path: string[] }>()
  for (const category of tree) {
    for (const sub of category.subcategories) {
      for (const service of sub.services) {
        if (!wanted.has(service.id)) continue
        const name = service.name.trim()
        if (name) byId.set(service.id, { name, path: [category.name, sub.name, name] })
      }
    }
  }
  return ids.flatMap((id) => byId.get(id) ?? [])
}
