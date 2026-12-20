export const maxPhotos = 10
export const uuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const numeric = (v: unknown) => (typeof v === 'number' ? String(v) : text(v))
export function parseProduct(b: Record<string, unknown>) {
  const name = text(b.name),
    description = text(b.description)
  if (!name) throw new Error('Введите название товара')
  if (!description) throw new Error('Добавьте описание товара')
  const { price, stock_count, in_stock } = parseStock(b)
  const category_id = b.category_id,
    subcategory_id = b.subcategory_id
  if (!uuid(category_id) || !uuid(subcategory_id)) throw new Error('Выберите категорию и подкатегорию')
  return { name, description, price, stock_count, in_stock, category_id, subcategory_id }
}

export function parseStock(b: Record<string, unknown>) {
  const raw = numeric(b.price)
  if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d{1,2})?$/.test(raw))
    throw new Error('Укажите цену в рублях, например 1 000,50')
  const price = Number(raw.replace(/\s/g, '').replace(',', '.'))
  if (price < 1 || price > 99999999.99) throw new Error('Цена должна быть от 1 до 99 999 999,99 ₽')
  const count = numeric(b.stock_count)
  if (
    b.stock_count != null &&
    ((typeof b.stock_count !== 'number' && typeof b.stock_count !== 'string') ||
      (count && (!/^\d+$/.test(count) || Number(count) > 2147483647)))
  )
    throw new Error('Остаток должен быть целым числом от 0 до 2 147 483 647')
  if (typeof b.in_stock !== 'boolean') throw new Error('Уточните наличие товара')
  return { price, stock_count: count ? Number(count) : null, in_stock: b.in_stock }
}

export function checkPair(
  category: string,
  subcategory: string,
  sub?: { id: string; category_id: string } | null,
) {
  if (!sub || sub.id !== subcategory || sub.category_id !== category)
    throw new Error('Выберите подкатегорию из указанной категории')
}

export function validImages(value: unknown, base: string, previous: string[]): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= maxPhotos &&
    new Set(value).size === value.length &&
    value.every(
      (v) =>
        typeof v === 'string' &&
        (previous.includes(v) ||
          (v.startsWith(base) && /^[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(v.slice(base.length)))),
    )
  )
}

export type Photo = { key: string; src: string; file?: File; url?: string; failed?: boolean }
export function reorder<T>(items: T[], from: number, to: number) {
  const next = [...items]
  if (from >= 0 && from < items.length && to >= 0 && to < items.length)
    next.splice(to, 0, next.splice(from, 1)[0])
  return next
}
export async function uploadPhotos(photos: Photo[], upload: (file: File, key: string) => Promise<string>) {
  return Promise.all(
    photos.map(async (p) => {
      if (p.url || !p.file) return p
      try {
        return { ...p, url: await upload(p.file, p.key), failed: false }
      } catch {
        return { ...p, failed: true }
      }
    }),
  )
}
