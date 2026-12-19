import { iconFor } from '@/lib/catalog-icons'

type FilterIconProps = {
  path: readonly string[]
  size?: number
  className?: string
  base?: string
}

/** Единая SVG-иконка справочника. Цвет берётся из currentColor родителя. */
export default function FilterIcon({ path, size = 28, className = '', base = '/vm-icons' }: FilterIconProps) {
  const icon = iconFor(path)
  const mask = `url("${base}/${icon}.svg") center / contain no-repeat`
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{
        width: size,
        height: size,
        mask,
        WebkitMask: mask,
      }}
    />
  )
}
