'use client'
import {cardStock} from '@/lib/product-card'

import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  MessageCircle,
  MessageSquare,
  ShoppingBag,
} from '@/components/icons'
import { formatDistanceToNow } from 'date-fns'
import { ru } from 'date-fns/locale'
import { isProActive } from '@/lib/masterAccess'
import type { PortfolioComment, PortfolioItem, Product } from '@/lib/supabase'

export type FeedPortfolioItem = PortfolioItem & {
  liked?: boolean
  comments?: PortfolioComment[]
  showComments?: boolean
}

export type FeedProductItem = Product & {
  seller?: {
    id: string
    full_name?: string | null
    avatar_url?: string | null
    role?: string
    city?: string | null
    is_pro?: boolean | null
    pro_until?: string | null
  } | null
}

type PortfolioProps = {
  type: 'portfolio'
  item: FeedPortfolioItem
  commentText: string
  submittingComment: boolean
  onCommentChange: (text: string) => void
  onLike: () => void
  onToggleComments: () => void
  onSubmitComment: () => void
}

type ProductProps = {
  type: 'product'
  item: FeedProductItem
  createdAt: string
}

type Props = PortfolioProps | ProductProps

function FeedGallery({
  images,
  alt,
  product,
}: {
  images: string[]
  alt: string
  product?: boolean
}) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const touchStartX = useRef(0)
  const touchStartY = useRef(0)

  if (!images.length) return null

  const goToNext = () => setCurrentIndex((prev) => (prev + 1) % images.length)
  const goToPrevious = () => setCurrentIndex((prev) => (prev - 1 + images.length) % images.length)

  return (
    <div className={'vf-photo' + (product ? ' vf-show-product' : '')}>
      <div
        className="absolute inset-0"
        onTouchStart={(event) => {
          touchStartX.current = event.touches[0].clientX
          touchStartY.current = event.touches[0].clientY
        }}
        onTouchEnd={(event) => {
          const dx = touchStartX.current - event.changedTouches[0].clientX
          const dy = touchStartY.current - event.changedTouches[0].clientY
          if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return
          if (dx > 0) goToNext()
          else goToPrevious()
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={images[currentIndex]} alt={alt} />
      </div>
      {images.length > 1 ? (
        <>
          <span className="vf-page">
            {currentIndex + 1}/{images.length}
          </span>
          <button type="button" className="vf-btn vf-step" aria-label="Предыдущее фото" onClick={goToPrevious}>
            <span>
              <ChevronLeft size={18} />
            </span>
          </button>
          <button
            type="button"
            className="vf-btn vf-step vf-step-right"
            aria-label="Следующее фото"
            onClick={goToNext}
          >
            <span>
              <ChevronRight size={18} />
            </span>
          </button>
          <div className="vf-pips" aria-hidden>
            {images.map((_, index) => (
              <i key={index} className={index === currentIndex ? 'selected' : undefined} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

function AuthorLine({
  href,
  name,
  avatar,
  roleLabel,
  city,
  createdAt,
  pro,
}: {
  href: string
  name: string
  avatar?: string | null
  roleLabel: string
  city?: string | null
  createdAt: string
  pro: boolean
}) {
  return (
    <div className="vf-byline">
      <Link href={href} className="vf-author">
        <span className="vf-avatar">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" />
          ) : (
            name[0]?.toUpperCase() || '•'
          )}
        </span>
        <span className="vf-id">
          <span className="vf-name">
            <span>{name}</span>
            {pro ? <span className="vf-pro">PRO</span> : null}
            <span className="vf-type">{roleLabel}</span>
          </span>
          <span className="vf-meta">
            {city ? (
              <>
                <MapPin size={11} /> {city} ·{' '}
              </>
            ) : null}
            {formatDistanceToNow(new Date(createdAt), { addSuffix: true, locale: ru })}
          </span>
        </span>
      </Link>
    </div>
  )
}

function ExpandableText({ title, text, price }: { title?: string | null; text?: string | null; price?: string | null }) {
  const [open, setOpen] = useState(false)
  const body = text?.trim() || ''
  const long = body.length > 140
  if (!title && !body && !price) return null
  return (
    <div className="vf-copy">
      {title || price ? (
        <h2>
          {title || ''}
          {price ? <span>{price}</span> : null}
        </h2>
      ) : null}
      {body ? <p>{open || !long ? body : `${body.slice(0, 140).trim()}…`}</p> : null}
      {long ? (
        <button type="button" className="vf-btn vf-expand" onClick={() => setOpen((value) => !value)}>
          {open ? 'Свернуть' : 'Читать дальше'}
        </button>
      ) : null}
    </div>
  )
}

export default function FeedPostCard(props: Props) {
  if (props.type === 'product') {
    const product = props.item
    const seller = product.seller
    const images = product.images?.filter(Boolean) || []
    const price =
      product.price == null || !Number.isFinite(Number(product.price))
        ? null
        : `${Number(product.price).toLocaleString('ru-RU')} ₽`
    return (
      <article className="vf-post" data-feed-key={`product-${product.id}`}>
        <AuthorLine
          href={`/profile/${seller?.id || ''}`}
          name={seller?.full_name || 'Продавец'}
          avatar={seller?.avatar_url}
          roleLabel="Продавец"
          city={seller?.city}
          createdAt={props.createdAt}
          pro={isProActive(seller)}
        />
        {images.length > 0 ? (
          <FeedGallery images={images} alt={product.name} product />
        ) : (
          <div className="vf-photo vf-show-product flex items-center justify-center text-[#ccc]">
            <ShoppingBag size={40} />
          </div>
        )}
        <ExpandableText title={product.name} text={product.description} price={price} />
        <div className="vf-contact">
          <span className="vf-meta">{cardStock(product)}</span>
          <Link href={`/products/${product.id}`} className="vf-btn">
            Открыть товар
          </Link>
        </div>
      </article>
    )
  }

  const item = props.item
  const isSeller = item.master?.role === 'seller'
  const images = item.images?.filter(Boolean) || []

  return (
    <article className="vf-post" data-feed-key={`portfolio-${item.id}`}>
      <AuthorLine
        href={`/profile/${item.master?.id}`}
        name={item.master?.full_name || 'Мастер'}
        avatar={item.master?.avatar_url}
        roleLabel={isSeller ? 'Продавец' : 'Мастер'}
        city={item.master?.city}
        createdAt={item.created_at}
        pro={isProActive(item.master)}
      />

      {images.length > 0 ? (
        <FeedGallery images={images} alt={item.title || ''} />
      ) : item.videos && item.videos.length > 0 ? (
        <div className="vf-photo">
          <video src={item.videos[0]} controls className="w-full h-full object-contain" />
        </div>
      ) : null}

      <div className="vf-tools">
        <button type="button" className="vf-btn" onClick={props.onLike} aria-label="Нравится" aria-pressed={!!item.liked}>
          <Heart size={22} className={item.liked ? 'fill-[#c7362f] text-[#c7362f]' : 'text-[#111]'} />
          {(item.likes_count ?? 0) > 0 ? <span>{item.likes_count}</span> : null}
        </button>
        <button type="button" className="vf-btn" onClick={props.onToggleComments} aria-label="Комментарии">
          <MessageCircle size={22} />
          {(item.comments_count ?? 0) > 0 ? <span>{item.comments_count}</span> : null}
        </button>
        <Link href={`/profile/${item.master?.id}`} className="vf-btn vf-direct" aria-label="Написать">
          <MessageSquare size={20} />
        </Link>
      </div>

      <ExpandableText title={item.title} text={item.description} />

      {item.showComments ? (
        <div className="vf-comments">
          {(item.comments ?? []).length === 0 ? (
            <p className="vf-meta mb-2">Комментариев пока нет</p>
          ) : (
            <ul className="space-y-1.5 mb-2">
              {(item.comments ?? []).map((comment) => (
                <li key={comment.id} className="text-[13px] text-[#111]">
                  <span className="font-semibold mr-1">{comment.user?.full_name || 'Пользователь'}</span>
                  {comment.content}
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={props.commentText}
              onChange={(event) => props.onCommentChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') props.onSubmitComment()
              }}
              placeholder="Добавьте комментарий…"
              className="flex-1 text-[16px] outline-none placeholder:text-[#c7c7c7] min-w-0"
            />
            <button
              type="button"
              disabled={!props.commentText.trim() || props.submittingComment}
              onClick={props.onSubmitComment}
              className="text-[13px] font-semibold text-[#c7362f] disabled:opacity-40"
            >
              Опубликовать
            </button>
          </div>
        </div>
      ) : null}
    </article>
  )
}
