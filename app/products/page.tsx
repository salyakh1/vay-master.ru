import { productQuery } from '@/lib/product-search'
import { readProductFilters } from '@/lib/product-filters'
import ProductsClient from './ProductsClient'
import { getBannersForPage } from '@/lib/server-data'
import { getInitialProductsForCatalog } from '../search/getInitialSearchData'
import type { Metadata, Viewport } from 'next'

export const metadata: Metadata = {
  title: 'Каталог материалов',
  description: 'Инструменты и строительные материалы от продавцов рядом. VayMaster.',
}

export const dynamic = 'force-dynamic'
export const revalidate = 0

/** Pinch-zoom разрешён (WCAG 1.4.4). */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
}

type SearchParams = Record<string, string | string[] | undefined>

export default async function ProductsPage({
  searchParams,
}: {
  searchParams?: SearchParams
}) {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(searchParams ?? {})) {
    if (Array.isArray(value)) value.forEach(v => params.append(name, v))
    else if (value != null) params.set(name, value)
  }
  const [banners, initial] = await Promise.all([
    getBannersForPage('products'),
    getInitialProductsForCatalog(productQuery(params.get('q') || ''), readProductFilters(params)),
  ])

  return (
    <ProductsClient
      initialBanners={banners}
      initial={initial}
    />
  )
}
