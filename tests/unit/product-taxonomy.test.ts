import { it, expect } from 'vitest'
import catalog from '@/lib/product-icon-map.json'
import { branchSuggestions, resolveBranches, searchBranches } from '@/lib/product-taxonomy'
import { workRule, workSelection } from '@/lib/product-work'
import {
  SPECIALIZATION_TO_PRODUCT_CATEGORIES as specs,
  CATEGORY_SLUG_TO_PRODUCT_CATEGORIES as parents,
  SUBCATEGORY_SLUG_TO_PRODUCT_CATEGORIES as jobs,
  getProductCategoriesForCategorySlugs,
  getProductCategoriesForMasterSubcategorySlugs,
  getProductCategoriesForSpecializations,
} from '@/lib/specialization-product-mapping'
const cats = catalog.map((c) => ({ ...c, id: c.slug }))
const rows = cats.flatMap((c) =>
  c.children.map((s) => ({ ...s, id: s.slug, category_id: c.id, product_categories: { slug: c.slug } })),
)
const db = {
  from() {
    return this
  },
  select() {
    return this
  },
  in() {
    return { data: rows }
  },
} as unknown as Parameters<typeof resolveBranches>[0]
it('checks all recommendation sets against real parents', () => {
  for (const group of [specs, parents, jobs])
    for (const kit of Object.values(group)) {
      for (const slug of kit.categories)
        expect(
          cats.some((c) => c.slug === slug),
          slug,
        ).toBe(true)
      for (const slug of kit.subcategories || [])
        expect(kit.categories, slug).toContain(rows.find((r) => r.slug === slug)?.category_id)
    }
})
it('keeps personal and automotive climate separate across both dictionaries', () => {
  expect(jobs['dom-kond'].categories).toContain('ventilation-ac')
  expect(jobs['av-kondicioner']).toEqual(jobs['kondicioner-klimat'])
  expect(specs['auto-ac'].categories).toEqual(['auto-climate'])
  expect(specs.painting.categories).toEqual(['auto-body-paint'])
  expect(getProductCategoriesForSpecializations(['auto-ac', 'kondicionery-dom']).categorySlugs).toContain(
    'auto-climate',
  )
  expect(searchBranches('кондиционер авто').every((k) => k.startsWith('auto-climate-'))).toBe(true)
  expect(searchBranches('Установка кондиционера')).toContain('ventilation-splits')
  expect(searchBranches('кондиционер для дома')).not.toContain('auto-climate-compressors')
  expect(searchBranches('кондиционер Samsung')).toEqual([])
})
it('keeps whole categories when professions are combined', () => {
  const both = getProductCategoriesForCategorySlugs(['kondicionery-dom', 'otdelka'])
  expect(both.categorySlugs).toEqual(expect.arrayContaining(['ventilation-ac', 'tile-stone', 'flooring']))
  const narrowed = new Set(both.subcategorySlugs.map((slug) => rows.find((r) => r.slug === slug)?.category_id))
  expect(narrowed.has('ventilation-ac')).toBe(true)
  for (const slug of parents.otdelka.categories) expect(narrowed.has(slug), slug).toBe(false)
  for (const slug of jobs['podsobnye-na-stroyke'].categories.filter((c) => c !== 'power-tools'))
    expect(getProductCategoriesForMasterSubcategorySlugs(['podsobnye-na-stroyke'], []).categorySlugs).toContain(slug)
  expect(getProductCategoriesForMasterSubcategorySlugs(['unknown-job'], ['unknown-category'])).toEqual({
    categorySlugs: [],
    subcategorySlugs: [],
  })
})
it('separates sensors but merges tile synonyms', async () => {
  expect(branchSuggestions('датчики', rows, cats)).toHaveLength(3)
  expect(branchSuggestions('плиточный клей', rows, cats)).toHaveLength(1)
  const aliases = await resolveBranches(db, '', 'tile-stone', ['tile-adhesive'])
  expect(aliases?.extra.sort()).toEqual(['building-mixes-tile-adhesive', 'tile-adhesive'])
  expect((await resolveBranches(db, '', 'heating-boilers', ['tile-adhesive']))?.extra).toEqual([])
})
it('preselects only the correct work branch and never sends a service', () => {
  const child = rows.find((r) => r.slug === 'auto-climate-compressors')!
  const rule = workRule({ id: child.category_id, slug: child.category_id }, child)
  const tree = [{ name: 'Автосервис', id: 'a', children: [{ name: 'Автокондиционер', id: 'b' }] }]
  expect(workSelection(tree, rule)).toEqual({ categoryId: 'a', subcategoryId: 'b' })
  expect(workSelection([{ ...tree[0], name: 'Отделка' }], rule).categoryId).toBe('')
})
it('does not promote universal machinery to a profession', () => {
  for (const r of rows.filter((r) => r.category_id === 'site-machinery'))
    expect(workRule({ id: r.category_id, slug: r.category_id }, r)).toBeUndefined()
})

it('keeps only actual IDs for the requested domain',async()=>{
  expect((await resolveBranches(db,'автокондиционер','',[]))?.ids).toEqual(searchBranches('автокондиционер'))
  const mismatch={from(){return this},select(){return this},in(){return {data:rows.map(r=>({...r,product_categories:{slug:'auto-electronics'}}))}}} as unknown as typeof db
  expect((await resolveBranches(mismatch,'кондиционер для дома','',[]))?.ids).toEqual([])
})
