type Stock = { in_stock?: boolean | null; stock_count?: number | null }

export function cardStock({in_stock, stock_count}: Stock) {
  if (in_stock === false || (stock_count != null && stock_count <= 0)) return 'Нет в наличии'
  return in_stock === true ? 'В наличии' : 'Уточните наличие'
}

export function cardPrice(price: number | null | undefined) {
  if (price == null || String(price).trim() === '' || !Number.isFinite(Number(price)) || Number(price) < 0) {
    return 'Цена не указана'
  }
  return Number(price).toLocaleString('ru-RU', { minimumFractionDigits: Number.isInteger(Number(price)) ? 0 : 2, maximumFractionDigits: 2 }) + ' ₽'
}

export function recentProduct(created: string, now: number) {
  const age = now - Date.parse(created)
  return age >= 0 && age < 7 * 24 * 60 * 60 * 1000
}

export function cardPhotos(images?: (string | null)[] | null) {
  const photos = new Set<string>()
  if (Array.isArray(images)) {
    for (const value of images) {
      const src = typeof value === 'string' ? value.trim() : ''
      if (!src || src.startsWith('//')) continue
      if (src.startsWith('/')) photos.add(src)
      else {
        try {
          const u = new URL(src)
          if (u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === 'localhost')) photos.add(src)
        } catch { /* Skip incomplete addresses. */ }
      }
    }
  }
  return Array.from(photos)
}
