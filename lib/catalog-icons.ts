import rows from '@/lib/catalog-icon-mapping.json'

export type CatalogIconRow = {
  path: string[]
  icon: string
}

export const CATALOG_ICON_ROWS = rows as CatalogIconRow[]

function normalizeSegment(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ')
}

function pathKey(path: readonly string[]): string {
  return JSON.stringify(path.map(normalizeSegment))
}

const byPath = new Map(CATALOG_ICON_ROWS.map((row) => [pathKey(row.path), row.icon] as const))

export function iconFor(path: readonly string[]): string {
  for (let length = path.length; length > 0; length -= 1) {
    const icon = byPath.get(pathKey(path.slice(0, length)))
    if (icon) return icon
  }
  return 'Wrench'
}

export function iconResolution(path: readonly string[]): { icon: string; matchedDepth: number; exact: boolean } {
  for (let length = path.length; length > 0; length -= 1) {
    const icon = byPath.get(pathKey(path.slice(0, length)))
    if (icon) return { icon, matchedDepth: length, exact: length === path.length }
  }
  return { icon: 'Wrench', matchedDepth: 0, exact: false }
}

export function catalogPathFromLabel(label: string | null | undefined): string[] {
  if (!label) return []
  return label
    .split('→')
    .map((part) => part.trim())
    .filter(Boolean)
}

export function iconPathFromSuggestion(item: {
  name?: string | null
  path?: string | null
  category_name?: string | null
}): string[] {
  const parts = catalogPathFromLabel(item.path)
  const name = (item.name || '').trim()
  if (name && parts[parts.length - 1] !== name) return [...parts, name]
  if (parts.length > 0) return parts
  if (item.category_name) return [item.category_name]
  return name ? [name] : []
}
