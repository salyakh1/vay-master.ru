'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { Camera, ShoppingBag, Store } from '@/components/icons'
import type { Product } from '@/lib/supabase'
import { cardPhotos, cardPrice, cardStock, recentProduct } from '@/lib/product-card'
import './product-grid-card.css'

function ProductPhoto({ photos }: { photos: string[] }) {
  const [index, setIndex] = useState(0)
  const src = photos[index]
  if (!src) return <span className="vm-pc-missing"><ShoppingBag size={28} aria-hidden/>Нет фото</span>
  const optimized = src.startsWith('/') || /^https:\/\/[a-z0-9.-]+\.supabase\.(co|in)\/storage\/v1\/object\/public\//i.test(src)
  return <>
    <Image key={src} src={src} alt="" fill sizes="(max-width: 512px) 48vw, 240px"
      unoptimized={!optimized} className="vm-pc-photo" onError={() => setIndex(index + 1)} />
    {photos.length - index > 1 && <span className="vm-pc-count">
      <Camera size={13} aria-hidden/><span className="sr-only">Фото </span>{photos.length - index}
    </span>}
  </>
}

export default function ProductGridCardCompact({ product, storefront = false }: {
  product: Product
  storefront?: boolean
}) {
  const [fresh, setFresh] = useState(false)
  useEffect(() => { setFresh(recentProduct(product.created_at, Date.now())) }, [product.created_at])
  const photos = cardPhotos(product.images)
  const stock = cardStock(product)
  const seller = !storefront && product.seller?.full_name?.trim()
  return (
    <Link href={`/products/${product.id}`} className="vm-product-tile">
      <div className="vm-pc-media">
        <ProductPhoto key={JSON.stringify(photos)} photos={photos}/>
        {fresh && stock === 'В наличии' && <span className="vm-pc-new">Новинка</span>}
      </div>
      <div className="vm-pc-body">
        <strong className="vm-pc-price">{cardPrice(product.price)}</strong>
        <span className="vm-pc-name" title={product.name}>{product.name || 'Товар'}</span>
        {seller && <span className="vm-pc-shop"><Store size={14} aria-hidden/><span title={seller}>{seller}</span></span>}
        <span className="vm-pc-stock" data-available={stock === 'В наличии'}>{stock}</span>
      </div>
    </Link>
  )
}
