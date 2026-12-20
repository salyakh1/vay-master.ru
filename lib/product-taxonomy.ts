import type { SupabaseClient } from '@supabase/supabase-js'
import { productKey } from './product-search'

const home = ['ventilation-home-ac', 'ventilation-splits', 'ventilation-multisplit', 'ventilation-mobile-ac']
const car = [
  'auto-climate-compressors',
  'auto-climate-condensers',
  'auto-climate-evaporators',
  'auto-climate-lines',
  'auto-climate-dryers',
]
const twins = [
  ['tile-adhesive', 'building-mixes-tile-adhesive'],
  ['tile-grout', 'building-mixes-grout'],
]
const parents: Record<string, string> = {
  'tile-adhesive': 'tile-stone',
  'tile-grout': 'tile-stone',
  'building-mixes-tile-adhesive': 'building-mixes',
  'building-mixes-grout': 'building-mixes',
}
export function searchBranches(value: string): string[] {
  const q = productKey(value)
  if (
    /^(автокондиционер(ы|а)?|авто кондиционер(ы|а)?|кондиционер(ы)? (авто|для авто|в машину|для автомобиля)|ремонт автокондиционера)$/.test(
      q,
    )
  )
    return car
  if (
    /^(кондиционер(ы)? (для дома|домой|для квартиры|в квартиру)|домашн(ий кондиционер|ие кондиционеры)|установка (домашнего )?кондиционера|сплит( систем(а|ы)?)?)$/.test(
      q,
    )
  )
    return home
  if (/^кондиционер(ы)?$/.test(q)) return [...home, ...car]
  if (/^(плиточный клей|клей плиточный|клей для плитки)$/.test(q)) return twins[0]
  if (/^затирк(и|а)( для плитки)?$/.test(q)) return twins[1]
  return []
}
type Row = { slug: string; name: string; category_id: string; id: string }
type Parent = { id: string; slug: string }
function expected(slug: string) {
  return home.includes(slug) ? 'ventilation-ac' : car.includes(slug) ? 'auto-climate' : parents[slug]
}
export function branchSuggestions<T extends Row>(value: string, rows: T[], categories: Parent[]) {
  const keys = searchBranches(value)
  const q = productKey(value)
  const hits = rows.filter((r) =>
    keys.length
      ? keys.includes(r.slug) && categories.some((c) => c.id === r.category_id && c.slug === expected(r.slug))
      : productKey(r.name).includes(q),
  )
  const seen = new Set<string>()
  return hits
    .sort((a, b) => keys.indexOf(a.slug) - keys.indexOf(b.slug))
    .filter((r) => {
      const alias = twins.find((t) => t.includes(r.slug))
      const key = alias?.[0] || r.id
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}
// Only resolve controlled catalog codes. Never interpolate a search term into a filter.
export async function resolveBranches(
  db: SupabaseClient,
  q: string,
  category: string,
  subs: string[],
  signal?: AbortSignal,
) {
  const keys = searchBranches(q)
  if (!keys.length && !subs.length) return null
  const wanted = Array.from(new Set([...keys, ...(subs.length ? twins.flat() : [])]))
  let lookup = db
    .from('product_subcategories')
    .select('id,slug,category_id,product_categories(slug)')
    .in('slug', wanted)
  if (signal) lookup = lookup.abortSignal(signal)
  const { data, error } = await lookup
  if (error) throw error
  const rows = (data || []).filter((r) => {
    const c = Array.isArray(r.product_categories) ? r.product_categories[0] : r.product_categories
    return c?.slug === expected(r.slug)
  })
  const selected = rows.filter((r) => subs.includes(r.id) && (!category || category === r.category_id))
  const aliases = twins.filter((t) => selected.some((r) => t.includes(r.slug))).flat()
  const extra = rows.filter((r) => aliases.includes(r.slug)).map((r) => r.id as string)
  const ids = rows.filter((r) => keys.includes(r.slug)).map((r) => r.id as string)
  return { ids: keys.length ? ids : null, extra }
}
