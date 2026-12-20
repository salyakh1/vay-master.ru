import { productIcon } from '@/lib/product-icons'

type Props = {
  category?: Parameters<typeof productIcon>[0]
  subcategory?: Parameters<typeof productIcon>[1]
  size?: number
  className?: string
}

export default function ProductFilterIcon({ category, subcategory, size = 24, className = '' }: Props) {
  const icon = productIcon(category, subcategory)
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={`inline-block shrink-0 ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={size <= 18 ? 1.9 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      data-product-icon={icon.slug}
    >
      <path d={icon.d} />
    </svg>
  )
}
