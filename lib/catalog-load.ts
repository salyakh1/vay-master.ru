import type { SupabaseClient } from '@supabase/supabase-js'
import type { CatalogService } from '@/lib/catalog-match'

type CategoryRow = { id: string; name: string; slug: string }
type SubcategoryRow = { id: string; name: string; slug: string; category_id: string }
type ServiceRow = { id: string; name: string; slug: string; subcategory_id: string }

/** Загружает услуги вместе с реальными родителями. Сохраняет действующие ID. */
export async function loadCatalogServices(client: SupabaseClient): Promise<CatalogService[]> {
  const [catsRes, subsRes, svcRes] = await Promise.all([
    client.from('categories').select('id, name, slug').limit(500),
    client.from('subcategories').select('id, name, slug, category_id').limit(2000),
    client.from('services').select('id, name, slug, subcategory_id').limit(4000),
  ])

  if (catsRes.error || subsRes.error || svcRes.error) return []

  const categories = new Map((catsRes.data as CategoryRow[] | null || []).map((row) => [row.id, row]))
  const subcategories = new Map((subsRes.data as SubcategoryRow[] | null || []).map((row) => [row.id, row]))

  return ((svcRes.data as ServiceRow[] | null) || [])
    .map((row) => {
      const subcategory = subcategories.get(row.subcategory_id)
      const category = subcategory ? categories.get(subcategory.category_id) : undefined
      if (!subcategory || !category) return null
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        subcategoryId: subcategory.id,
        subcategoryName: subcategory.name,
        subcategorySlug: subcategory.slug,
        categoryId: category.id,
        categoryName: category.name,
        categorySlug: category.slug,
      } satisfies CatalogService
    })
    .filter((row): row is CatalogService => Boolean(row))
}
