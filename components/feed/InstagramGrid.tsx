'use client'

import { Image as ImageIcon, Play, ShoppingBag } from '@/components/icons'

export type InstagramGridItem = {
  key: string
  kind: 'portfolio' | 'product'
  imageUrl?: string | null
  videoUrl?: string | null
  title?: string
  likesCount?: number
  price?: number | null
  mediaCount?: number
}

type Props = {
  items: InstagramGridItem[]
  onItemClick: (item: InstagramGridItem, index: number, tile: HTMLButtonElement) => void
}

function priceText(price: number | null | undefined): string | null {
  if (price == null || !Number.isFinite(Number(price))) return null
  return `${Number(price).toLocaleString('ru-RU')} ₽`
}

/** Three-column recommendation tiles. The whole tile is one button. */
export default function InstagramGrid({ items, onItemClick }: Props) {
  if (items.length === 0) return null

  return (
    <div className="vf-grid">
      {items.map((item, index) => {
        const price = item.kind === 'product' ? priceText(item.price) : null
        const mediaCount = item.mediaCount ?? 0
        const label = [item.title, price, mediaCount > 1 ? `Фото ${mediaCount}` : '']
          .filter(Boolean)
          .join(' · ')
        return (
          <button
            key={item.key}
            type="button"
            data-feed-key={item.key}
            aria-label={label || 'Публикация'}
            onClick={(event) => onItemClick(item, index, event.currentTarget)}
            className={'vf-btn vf-tile' + (item.kind === 'product' ? ' vf-product' : '')}
          >
            {item.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.imageUrl} alt="" loading="lazy" draggable={false} />
            ) : item.videoUrl ? (
              <video src={item.videoUrl} muted playsInline preload="metadata" />
            ) : (
              <span className="vf-fallback">
                {item.kind === 'product' ? <ShoppingBag size={22} /> : <ImageIcon size={22} />}
              </span>
            )}
            {!item.imageUrl && item.videoUrl ? (
              <span className="vf-video" aria-hidden>
                <Play size={12} fill="white" />
              </span>
            ) : null}
            {mediaCount > 1 ? <span className="vf-album">{mediaCount}</span> : null}
            {price ? <span className="vf-price">{price}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
