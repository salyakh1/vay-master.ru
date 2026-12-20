export const productQuery = (s: string) => s.slice(0, 100).replace(/[\u0000-\u001f]+/g, ' ').trim().replace(/\s+/g, ' ')
export const productKey = (s: string) => productQuery(s).toLowerCase().replace(/ё/g, 'е').replace(/[\s‐‑–—-]+/g, ' ')

// PostgreSQL ARE, case-insensitive. Treat punctuation in brands and models literally.
// Keep commas and parentheses out of the PostgREST OR grammar as well.
export function productPattern(text: string) {
  return Array.from(productKey(text), ch => {
    if (ch === 'е') return '[её]'
    if (ch === ' ') return '[-[:space:]‐‑–—]+'
    if (/^[a-z0-9а-я]$/i.test(ch) || ch.charCodeAt(0) > 127) return ch
    return '\\x' + ch.charCodeAt(0).toString(16).padStart(2, '0')
  }).join('')
}
export function productOr(text: string) {
  const p = JSON.stringify(productPattern(text))
  return 'name.imatch.' + p + ',description.imatch.' + p
}
export type SearchHit = {
  id: string
  name: string
  type: 'category' | 'subcategory' | 'product' | 'shop'
  category_id?: string
  category_name?: string | null
  city?: string | null
}

export function hitHref(hit: SearchHit) {
  const id = encodeURIComponent(hit.id)
  return hit.type === 'shop' ? '/profile/' + id : hit.type === 'product' ? '/products/' + id : ''
}
