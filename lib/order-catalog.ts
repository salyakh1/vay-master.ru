export type Branch = { id: string; name: string }
export type Category = Branch & { children: Branch[] }
export type Selection = { categoryId: string; subcategoryId: string }
export const EMPTY_SELECTION: Selection = { categoryId: '', subcategoryId: '' }
export const MAX_ORDER_PHOTOS = 3

export function buildOrderTree(
  categories: Branch[],
  children: (Branch & { category_id: string })[],
): Category[] {
  return categories.map(({ id, name }) => ({
    id,
    name,
    children: children.filter((row) => row.category_id === id).map((row) => ({ id: row.id, name: row.name })),
  }))
}

export function orderSelection(tree: Category[], value: Selection) {
  const category = tree.find((row) => row.id === value.categoryId)
  const subcategory = category?.children.find((row) => row.id === value.subcategoryId)
  return { category, subcategory }
}

export function initialSelection(tree: Category[], parent: string | null, child: string | null): Selection {
  const category = parent
    ? tree.find((row) => row.id === parent || row.name === parent)
    : tree.find((row) => row.children.some((sub) => sub.id === child))
  const subcategory = category?.children.find((row) => row.id === child)
  return { categoryId: category?.id || '', subcategoryId: subcategory?.id || '' }
}

export function filterOrderTree(tree: Category[], query: string): Category[] {
  const normalize = (text: string) => text.toLowerCase().replace(/ё/g, 'е').trim()
  const words = normalize(query).split(/\s+/)
  if (!words[0]) return tree
  return tree
    .map((row) => ({
      ...row,
      children: row.children.filter((sub) => {
        const name = normalize(row.name + ' ' + sub.name)
        return words.every((word) => name.includes(word))
      }),
    }))
    .filter((row) => row.children.length > 0)
}

export function orderPath(row: { category: string; subcategory_name?: string | null }) {
  return [row.category, row.subcategory_name || ''].filter(Boolean)
}

export function validOrderPhotos(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_ORDER_PHOTOS &&
    value.every((url) => typeof url === 'string' && !!url.trim())
  )
}

export function validOrderIds(categoryId: unknown, subcategoryId: unknown) {
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
  return [categoryId, subcategoryId].every((id) => typeof id === 'string' && uuid.test(id))
}

export type Draft = {
  title: string
  description: string
  category: string
  category_id: string
  subcategory_id: string
  location: { city: string; address: string }
  budget?: number | null
  imageUrls: string[]
}

export function sameOrderDraft(a: Partial<Draft>, b: Draft) {
  return (
    a.title === b.title &&
    a.description === b.description &&
    a.category_id === b.category_id &&
    a.subcategory_id === b.subcategory_id &&
    a.category === b.category &&
    a.location?.city === b.location.city &&
    a.location?.address === b.location.address &&
    (a.budget ?? null) === (b.budget ?? null) &&
    Array.isArray(a.imageUrls) &&
    a.imageUrls.length === b.imageUrls.length &&
    a.imageUrls.every((url, i) => url === b.imageUrls[i])
  )
}

export function orderBudget(value: string) {
  const raw = value.replace(/\s/g, '').replace(',', '.')
  if (!raw) return null
  return /^\d{1,8}(\.\d{1,2})?$/.test(raw) && Number(raw) > 0 ? Number(raw) : NaN
}

// A single PostgREST filter token. Keep commas, wildcard and group syntax out of .or().
export function orderSearchText(text: string) {
  return text
    .replace(/[^a-zA-Z0-9а-яА-ЯёЁ -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
