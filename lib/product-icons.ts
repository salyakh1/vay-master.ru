import catalog from './product-icon-map.json'

type Ref = { slug?: string | null; name?: string | null }
type Icon = { slug: string; name: string; d: string }

const key = (text?: string | null) =>
  (text ?? '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ')

function index<T extends Icon>(items: T[]) {
  const slugs = new Map(items.map(item => [item.slug, item] as const))
  const names = new Map(items.map(item => [key(item.name), item] as const))
  return (ref?: Ref | null) => slugs.get(key(ref?.slug)) ?? names.get(key(ref?.name))
}

const categories = index(catalog.map(item => ({
  ...item,
  findChild: index(item.children),
})))

const fallback: Icon = {
  slug: 'package',
  name: 'Товар',
  d: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M8 5l9 5',
}

// Одинаковые подписи («Трубы», «Датчики») встречаются в разных разделах.
// Ищем по slug, затем по точному названию только внутри выбранной категории.
export function productIcon(category?: Ref | null, subcategory?: Ref | null): Icon {
  const parent = categories(category)
  if (!parent) return fallback
  return (subcategory && parent.findChild(subcategory)) || parent
}
