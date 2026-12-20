'use client'

import ProductFilterIcon from '@/components/catalog/ProductFilterIcon'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import ProductGridCardCompact from '@/components/ProductGridCardCompact'
import { MapPin, Plus } from '@/components/icons'
import type { Product } from '@/lib/supabase'

type SellerProductsSectionProps = {
  products: Product[]
  totalCount: number
  isOwnProfile: boolean
  storeAddress?: string | null
  city?: string | null
  hasMap?: boolean
  onShowMap?: () => void
  hasMore?: boolean
  loadMoreRef?: React.RefObject<HTMLDivElement | null>
  pending?: boolean
  failed?: boolean
  retry?: () => void
  embedded?: boolean
}

export default function SellerProductsSection({
  products,
  totalCount,
  isOwnProfile,
  storeAddress,
  city,
  hasMap,
  onShowMap,
  hasMore,
  loadMoreRef,
  pending, failed, retry,
  embedded = false,
}: SellerProductsSectionProps) {
  const [category, setCategory] = useState<string>('all')
  const [sortPriceAsc, setSortPriceAsc] = useState(true)

  const categories = useMemo(() => {
    const map = new Map<string, number>()
    for (const p of products) {
      const name = (p as any).category_ref?.name || p.category || 'Прочее'
      map.set(name, (map.get(name) || 0) + 1)
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1])
  }, [products])

  const visible = useMemo(() => {
    let list = [...products]
    if (category !== 'all') {
      list = list.filter((p) => {
        const name = (p as any).category_ref?.name || p.category || 'Прочее'
        return name === category
      })
    }
    list.sort((a, b) => (sortPriceAsc ? a.price - b.price : b.price - a.price))
    return list
  }, [products, category, sortPriceAsc])

  const countLabel = totalCount || products.length

  return (
    <div className={embedded ? 'vm-card vm-panel' : 'bg-white mt-2 px-3.5 pt-3 pb-4'}>
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <p className="text-[13px] font-medium text-[#111111]">Товары · {pending || (failed && !products.length) ? '…' : countLabel}</p>
        {isOwnProfile && (
          <div className="flex items-center gap-2">
            {hasMap && onShowMap && (
              <button
                type="button"
                onClick={onShowMap}
                className="text-[10px] text-[#6b7280] flex items-center gap-0.5"
              >
                <MapPin size={11} />
                Карта
              </button>
            )}
            <Link
              href="/products/new"
              className="text-[11px] font-medium text-brand-accent flex items-center gap-0.5"
            >
              <Plus size={12} />
              Добавить
            </Link>
          </div>
        )}
      </div>

      {(storeAddress || city) && (
        <p className="text-[10px] text-[#9ca3af] mb-2.5 flex items-center gap-1">
          <MapPin size={10} className="text-brand-accent shrink-0" />
          <span className="truncate">{storeAddress || city}</span>
        </p>
      )}

      {pending ? <p role="status">Загрузка товаров…</p> :
        embedded && isOwnProfile && products.length === 0 ?
          failed ? <button className="vm-link" onClick={retry}>Не удалось загрузить товары. Повторить</button> :
          <p className="vm-copy">Пока нет товаров. Нажмите «Добавить», чтобы разместить первый товар.</p> : <>
      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide mb-2.5 -mx-0.5 px-0.5">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={`flex-shrink-0 text-[10px] font-medium px-2.5 py-1.5 rounded-full ${
            category === 'all'
              ? 'bg-brand-accent text-white'
              : 'bg-[#f4f4f4] text-[#374151]'
          }`}
        >
          Все
        </button>
        {categories.map(([name, count]) => (
          <button
            key={name}
            type="button"
            onClick={() => setCategory(name)}
            className={`inline-flex gap-1 items-center flex-shrink-0 text-[10px] px-2.5 py-1.5 rounded-full whitespace-nowrap ${
              category === name
                ? 'bg-brand-accent text-white font-medium'
                : 'bg-[#f4f4f4] text-[#374151]'
            }`}
          >
            <ProductFilterIcon category={{ name }} size={16} />
            {name} ({count})
          </button>
        ))}
      </div>

      <div className="flex justify-end mb-2.5">
        <button
          type="button"
          onClick={() => setSortPriceAsc((v) => !v)}
          className="text-[10px] text-[#6b7280] flex items-center gap-1"
        >
          <span aria-hidden>⇅</span>
          По цене {sortPriceAsc ? '↑' : '↓'}
        </button>
      </div>

      {visible.length === 0 ? (
        failed ? null : <p className="text-center text-[12px] text-[#9ca3af] py-8">Пока нет товаров</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {visible.map((p) => (
            <ProductGridCardCompact key={p.id} product={p} storefront />
          ))}
        </div>
      )}

      {failed && <button type="button" className="vm-link" onClick={retry}>Не удалось загрузить товары. Повторить</button>}
      </>}
      {hasMore && <div ref={loadMoreRef as any} className="h-4" aria-hidden />}
    </div>
  )
}
