export const productSorts = {
  newest: 'Сначала новые',
  price_asc: 'Сначала дешевле',
  price_desc: 'Сначала дороже',
}
export type ProductSort = keyof typeof productSorts
export type Point = { lat: number; lng: number }
export type ProductFilters = {
  city: string
  category: string
  subs: string[]
  min: string
  max: string
  // null inherits the existing location preference, 0 explicitly removes the distance limit.
  radius: number | null
  sort: ProductSort
}

export function clearProductFilters(): ProductFilters {
  return { city: '', category: '', subs: [], min: '', max: '', radius: 0, sort: 'newest' }
}

export function validPoint(point?: Point | null): point is Point {
  return !!point && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lng) && Math.abs(point.lng) <= 180
}

export const money = (s: string) => s.replace(/\s/g, '').replace(',', '.')
export function priceIssue({ min, max }: Pick<ProductFilters, 'min' | 'max'>) {
  if ([min, max].some(s => s && !/^\d{1,8}(\.\d{1,2})?$/.test(money(s)))) {
    return 'Укажите цену от 0 до 99 999 999,99 ₽, до двух знаков после запятой.'
  }
  return min && max && Number(money(min)) > Number(money(max)) ? 'Цена «от» больше цены «до».' : ''
}

export function readProductFilters(p: Pick<URLSearchParams, 'get' | 'getAll'>): ProductFilters {
  const f = clearProductFilters()
  const id = (x: string) => /^[a-zA-Z0-9_-]{1,100}$/.test(x)
  const cat = p.get('category') || ''
  f.category = id(cat) ? cat : ''
  f.subs = Array.from(new Set(p.getAll('subcategory').flatMap(v => v.split(',')).filter(id)))
  f.city = (p.get('city') || '').trim().slice(0, 80)
  const radius = p.get('radius')
  f.radius = radius && /^\d+$/.test(radius) && +radius <= 200 ? +radius : null
  const sort = p.get('sort')
  if (sort === 'price_asc' || sort === 'price_desc') f.sort = sort
  f.min = money(p.get('min') || '')
  f.max = money(p.get('max') || '')
  if (priceIssue(f)) f.min = f.max = ''
  return f
}

export function productParams(f: ProductFilters, q: string, base = '') {
  const p = new URLSearchParams(base)
  const fields = { q: q.trim(), city: f.city.trim(), category: f.category, min: money(f.min),
    max: money(f.max), radius: f.radius == null ? '' : String(f.radius), sort: f.sort === 'newest' ? '' : f.sort }
  for (const [k, v] of Object.entries(fields)) {
    if (v) p.set(k, v)
    else p.delete(k)
  }
  p.delete('subcategory')
  for (const id of f.subs) p.append('subcategory', id)
  return p
}

export function pickCategory(f: ProductFilters, category: string): ProductFilters {
  return { ...f, category, subs: category && category === f.category ? f.subs : [] }
}

export function toggleSub(f: ProductFilters, id: string): ProductFilters {
  return { ...f, subs: f.subs.includes(id) ? f.subs.filter(x => x !== id) : [...f.subs, id] }
}

export function filterKey(f: ProductFilters, q: string, origin: Point | null) {
  return JSON.stringify([productParams({ ...f, radius: f.radius ?? 0 }, q).toString(), f.radius ? origin?.lat : null, f.radius ? origin?.lng : null])
}

export function productCount(n: number) {
  const rem = n % 10
  return n + ' ' + (n % 100 >= 11 && n % 100 <= 14 ? 'товаров' :
    rem === 1 ? 'товар' : rem >= 2 && rem <= 4 ? 'товара' : 'товаров')
}
