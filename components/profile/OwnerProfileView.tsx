'use client'

import { useEffect, useMemo, useState, type ReactNode, type RefObject } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { Order, PortfolioItem, Product, Story, User } from '@/lib/supabase'
import { supabase } from '@/lib/supabase'
import { isProActive } from '@/lib/masterAccess'
import { formatServicePrice } from '@/lib/service-price'
import { catalogPathFromLabel } from '@/lib/catalog-icons'
import type { Offer, Role } from '@/lib/owner-profile-model'
import { Camera, ChevronDown, MapPin, Pencil, Plus, Star, Wrench } from '@/components/icons'
import StoriesCircle from '@/components/StoriesCircle'
import SellerProductsSection from '@/components/profile/SellerProductsSection'
import type { PricedServiceItem } from '@/components/profile/ProfileServicesSheet'
import { getInitials, yearsOnSiteLabel } from '@/components/profile/profile-utils'
import { OwnerProfileTab, OwnerSection, OwnerServices } from '@/components/profile/OwnerProfileTab'
import { STATUS_CONFIG, formatOrderDate } from '@/components/orders/order-utils'
import RatingStars from '@/components/RatingStars'
import ReviewCard from '@/components/ReviewCard'
import ReviewReplyForm from '@/components/ReviewReplyForm'

type ReviewPreview = {
  id: string
  rating?: number
  comment?: string | null
  reviewer?: { full_name?: string | null }
  [key: string]: unknown
}

type Props = {
  profile: User
  roleLabel: string
  currentUser: User
  followersCount: number | null
  followingCount: number | null
  productsCount: number | null
  stories: Story[]
  services: PricedServiceItem[]
  subcategoryFallback: Array<{ id: string; name: string; path?: string }>
  reviews: ReviewPreview[]
  reviewsCount: number
  reviewsLoading: boolean
  reviewsExpanded: boolean
  reviewsSectionRef: RefObject<HTMLDivElement>
  sellerReviews: ReviewPreview[]
  productReviews: ReviewPreview[]
  replyingToReview: string | null
  onReply: (reviewId: string) => void
  onCancelReply: () => void
  onReplySuccess: () => void
  onDeleteReview: (reviewId: string, kind: 'master' | 'seller' | 'product') => void
  portfolioItems: PortfolioItem[]
  portfolioCount: number | null
  portfolioHasMore: boolean
  portfolioSectionRef: RefObject<HTMLDivElement>
  portfolioLoadMoreRef: RefObject<HTMLDivElement>
  products: Product[]
  productsHasMore: boolean
  productsLoadMoreRef: RefObject<HTMLDivElement>
  onFollowers: () => void
  onFollowing: () => void
  onOpenServices: () => void
  onShowAllReviews: () => void
  onPortfolioClick: (item: PortfolioItem, index: number) => void
  onLoadMorePortfolio: () => void
  onShowStoreMap: () => void
  onStoryCreated: () => void
  extraContent?: ReactNode
}

function serviceLabel(item: PricedServiceItem): string {
  return item.name.split(' · ')[0] || item.name
}

export default function OwnerProfileView(props: Props) {
  const router = useRouter()
  const { profile } = props
  const role = (profile.role === 'master' || profile.role === 'seller' || profile.role === 'client'
    ? profile.role
    : 'client') as Role
  const [storyCreateSignal, setStoryCreateSignal] = useState(0)
  const [orders, setOrders] = useState<Order[]>([])
  const [ordersCount, setOrdersCount] = useState<number | null>(role === 'client' ? null : 0)
  const [orderTab, setOrderTab] = useState<'active' | 'done'>('active')

  useEffect(() => {
    if (role !== 'client') return
    let cancelled = false
    ;(async () => {
      const { data, count, error } = await supabase
        .from('orders')
        .select('id, title, description, status, budget, created_at, category', { count: 'exact' })
        .eq('client_id', profile.id)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(8)
      if (cancelled) return
      if (error) {
        setOrders([])
        setOrdersCount(0)
        return
      }
      setOrders((data as Order[]) || [])
      setOrdersCount(count ?? 0)
    })()
    return () => {
      cancelled = true
    }
  }, [profile.id, role])

  const offers = useMemo<Offer[]>(() => {
    if (props.services.length > 0) {
      return props.services.map((item) => {
        const label = serviceLabel(item)
        const parent = item.path || ''
        const iconPath = [...catalogPathFromLabel(item.path), label].filter(Boolean)
        return {
          key: item.profileServiceId || item.id,
          label,
          parent,
          priceText: formatServicePrice(item.price, item.price_unit),
          iconPath,
        }
      })
    }
    return props.subcategoryFallback.map((item) => ({
      key: item.id,
      label: item.name,
      parent: item.path || '',
      priceText: null,
      iconPath: catalogPathFromLabel(item.path).concat(item.name),
    }))
  }, [props.services, props.subcategoryFallback])

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const rating = role === 'master' ? profile.master_rating : role === 'seller' ? profile.seller_rating : undefined
  const canStories = role === 'master' || role === 'seller'
  const aboutText = profile.description?.trim() || ''
  const firstReview = props.reviews.find((review) => review.comment || review.rating)

  const statistics =
    role === 'client'
      ? [
          { id: 'orders' as const, label: 'Заказы', value: ordersCount, onSelect: () => scrollTo('orders') },
          { id: 'following' as const, label: 'Подписки', value: props.followingCount, onSelect: props.onFollowing },
          { id: 'followers' as const, label: 'Подписчики', value: props.followersCount, onSelect: props.onFollowers },
        ]
      : role === 'seller'
        ? [
            { id: 'rating' as const, label: 'Рейтинг', value: rating ?? null, icon: <Star size={14} className="text-[#eab308]" />, onSelect: () => scrollTo('reviews') },
            { id: 'reviews' as const, label: 'Отзывы', value: props.reviewsCount, onSelect: () => scrollTo('reviews') },
            { id: 'products' as const, label: 'Товары', value: props.productsCount, onSelect: () => scrollTo('items') },
            { id: 'following' as const, label: 'Подписки', value: props.followingCount, onSelect: props.onFollowing },
          ]
        : [
            { id: 'rating' as const, label: 'Рейтинг', value: rating ?? null, icon: <Star size={14} className="text-[#eab308]" />, onSelect: () => scrollTo('reviews') },
            { id: 'reviews' as const, label: 'Отзывы', value: props.reviewsCount, onSelect: () => scrollTo('reviews') },
            { id: 'followers' as const, label: 'Подписчики', value: props.followersCount, onSelect: props.onFollowers },
            { id: 'following' as const, label: 'Подписки', value: props.followingCount, onSelect: props.onFollowing },
          ]

  const visibleOrders = orders.filter((order) =>
    orderTab === 'done' ? order.status === 'completed' : order.status === 'open' || order.status === 'new' || order.status === 'in_progress'
  )

  const sections: Record<string, ReactNode> = {}

  if (role === 'master') {
    sections.services = (
      <OwnerServices
        offers={offers}
        icon={<Wrench size={20} />}
        chevron={<ChevronDown size={18} />}
        onEdit={() => props.onOpenServices()}
        add={
          <Link href="/settings?open=specializations" className="vm-link">
            Изменить услуги
          </Link>
        }
      />
    )
  }

  if (role === 'master' || role === 'seller') {
    sections.reviews = (
      <div ref={props.reviewsSectionRef} id="reviews">
        {props.reviewsExpanded ? (
          <OwnerSection
            title="Отзывы"
            count={props.reviewsCount}
            action={
              <button type="button" className="vm-link" onClick={props.onShowAllReviews}>
                Свернуть
              </button>
            }
          >
            {props.reviewsLoading ? (
              <p className="vm-copy">Загрузка…</p>
            ) : props.reviews.length === 0 && props.productReviews.length === 0 ? (
              <p className="vm-copy">Пока нет отзывов</p>
            ) : (
              <>
                {(role === 'seller' ? props.sellerReviews : props.reviews).map((review) => (
                  <ReviewCard
                    key={review.id}
                    review={review as any}
                    reviewType={role === 'seller' ? 'seller' : 'master'}
                    currentUser={props.currentUser}
                    onReply={props.onReply}
                    onDelete={(reviewId) => props.onDeleteReview(reviewId, role === 'seller' ? 'seller' : 'master')}
                    showReplies={role === 'master'}
                  />
                ))}
                {role === 'seller' &&
                  props.productReviews.map((review) => (
                    <ReviewCard
                      key={review.id}
                      review={review as any}
                      reviewType="product"
                      currentUser={props.currentUser}
                      onReply={props.onReply}
                      onDelete={(reviewId) => props.onDeleteReview(reviewId, 'product')}
                    />
                  ))}
                {props.replyingToReview ? (
                  <ReviewReplyForm
                    reviewId={props.replyingToReview}
                    reviewType={role === 'seller' ? 'seller' : 'master'}
                    currentUserId={props.currentUser.id}
                    onSuccess={props.onReplySuccess}
                    onCancel={props.onCancelReply}
                  />
                ) : null}
              </>
            )}
          </OwnerSection>
        ) : (
          <OwnerSection
            title="Отзывы"
            count={props.reviewsCount}
            action={
              props.reviewsCount > 0 ? (
                <button type="button" className="vm-link" onClick={props.onShowAllReviews}>
                  Все отзывы
                </button>
              ) : null
            }
          >
            {props.reviewsLoading ? (
              <p className="vm-copy">Загрузка…</p>
            ) : props.reviewsCount === 0 ? (
              <p className="vm-copy">Пока нет отзывов</p>
            ) : firstReview ? (
              <button type="button" className="vm-review-peek" onClick={props.onShowAllReviews}>
                <strong>{firstReview.reviewer?.full_name || 'Клиент'}</strong>
                <RatingStars rating={firstReview.rating ?? 0} readonly size="sm" />
                {firstReview.comment ? <span className="vm-snippet">{firstReview.comment}</span> : null}
              </button>
            ) : (
              <button type="button" className="vm-link" onClick={props.onShowAllReviews}>
                Смотреть отзывы
              </button>
            )}
          </OwnerSection>
        )}
      </div>
    )
  }

  if (role === 'master') {
    sections.portfolio = (
      <div ref={props.portfolioSectionRef}>
        <OwnerSection
          title="Портфолио"
          count={props.portfolioCount ?? undefined}
          action={
            <Link href="/portfolio/new" className="vm-link">
              <Plus size={16} />
              Добавить
            </Link>
          }
        >
          {props.portfolioItems.length === 0 ? (
            <p className="vm-copy">Работ пока нет</p>
          ) : (
            <div className="vm-gallery">
              {props.portfolioItems.map((item, index) => {
                const cover = item.images[0]
                const mediaCount = item.images.length + item.videos.length
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="vm-item"
                    onClick={() => props.onPortfolioClick(item, index)}
                  >
                    <span className="vm-thumb">
                      {cover ? (
                        <Image src={cover} alt="" fill sizes="120px" className="object-cover" unoptimized={!cover.includes('supabase')} />
                      ) : item.videos[0] ? (
                        <video src={item.videos[0]} muted />
                      ) : null}
                    </span>
                    <strong>{item.title}</strong>
                    {item.images.length > 0 ? <small>{item.images.length} фото</small> : null}
                  </button>
                )
              })}
            </div>
          )}
          {props.portfolioHasMore ? (
            <button type="button" className="vm-link" onClick={props.onLoadMorePortfolio}>
              Показать ещё
            </button>
          ) : null}
          <div ref={props.portfolioLoadMoreRef} className="h-4" aria-hidden />
        </OwnerSection>
      </div>
    )
  }

  if (role === 'seller') {
    sections.about = (
      <OwnerSection
        id="info"
        title="О магазине"
        action={
          <Link href="/settings?open=profile" className="vm-link">
            Изменить
          </Link>
        }
      >
        {aboutText ? (
          <p className="vm-copy">{aboutText}</p>
        ) : (
          <p className="vm-copy">
            Добавьте описание магазина.{' '}
            <Link href="/settings?open=profile" className="vm-link">
              Заполнить
            </Link>
          </p>
        )}
      </OwnerSection>
    )
    sections.products = (
      <div id="items">
        <SellerProductsSection
          products={props.products}
          totalCount={props.productsCount || props.products.length}
          isOwnProfile
          storeAddress={profile.store_address}
          city={profile.city}
          hasMap={profile.seller_lat != null && profile.seller_lng != null}
          onShowMap={props.onShowStoreMap}
          hasMore={props.productsHasMore}
          loadMoreRef={props.productsLoadMoreRef}
          embedded
        />
      </div>
    )
  } else if (aboutText) {
    sections.about = (
      <OwnerSection
        id="info"
        title={role === 'client' ? 'О себе' : 'О себе'}
        action={
          <Link href="/settings?open=profile" className="vm-link">
            Изменить
          </Link>
        }
      >
        <p className="vm-copy">{aboutText}</p>
      </OwnerSection>
    )
  }

  if (role === 'client') {
    sections.orders = (
      <OwnerSection
        id="orders"
        title="Мои заказы"
        count={ordersCount ?? undefined}
        action={
          <Link href="/orders/new" className="vm-link">
            <Plus size={16} />
            Создать заказ
          </Link>
        }
      >
        <div className="vm-filters">
          <button type="button" className="vm-filter" aria-pressed={orderTab === 'active'} onClick={() => setOrderTab('active')}>
            Активные
          </button>
          <button type="button" className="vm-filter" aria-pressed={orderTab === 'done'} onClick={() => setOrderTab('done')}>
            Завершённые
          </button>
        </div>
        {ordersCount == null ? (
          <p className="vm-copy">Загрузка…</p>
        ) : visibleOrders.length === 0 ? (
          <p className="vm-copy">{orderTab === 'done' ? 'Завершённых заказов пока нет' : 'Активных заказов пока нет'}</p>
        ) : (
          visibleOrders.slice(0, 4).map((order) => (
            <article key={order.id} className="vm-order">
              <div className="vm-between">
                <span className="vm-label">{STATUS_CONFIG[order.status]?.label || order.status}</span>
                <span className="vm-tenure">{formatOrderDate(order.created_at)}</span>
              </div>
              <strong>{order.title}</strong>
              <p className="vm-copy">{order.description}</p>
              {order.budget ? <span className="vm-price">{order.budget.toLocaleString('ru-RU')} ₽</span> : null}
              <Link href={`/orders/${order.id}`} className="vm-link">
                Подробнее
              </Link>
            </article>
          ))
        )}
        <Link href="/orders" className="vm-link">
          Все заказы
        </Link>
      </OwnerSection>
    )
  }

  return (
    <OwnerProfileTab
      accountName={profile.full_name}
      role={role}
      roleLabel={props.roleLabel}
      city={profile.city}
      locationIcon={<MapPin size={14} />}
      memberSince={yearsOnSiteLabel(profile.created_at)}
      proBadge={isProActive(profile) ? 'PRO' : undefined}
      blankBanner={!profile.cover_photo_url}
      banner={
        profile.cover_photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.cover_photo_url} alt="" />
        ) : null
      }
      avatar={
        profile.avatar_url ? (
          <Image src={profile.avatar_url} alt="" width={96} height={96} />
        ) : (
          getInitials(profile.full_name)
        )
      }
      back={
        <button type="button" className="vm-btn vm-square" aria-label="Назад" onClick={() => router.back()}>
          ←
        </button>
      }
      changeCover={
        <Link href="/settings?open=profile" className="vm-btn vm-square" aria-label="Изменить обложку">
          <Camera size={18} />
        </Link>
      }
      storyAction={
        canStories ? (
          <button type="button" className="vm-btn vm-primary" onClick={() => setStoryCreateSignal((value) => value + 1)}>
            <Plus size={16} />
            История
          </button>
        ) : null
      }
      editAction={
        <Link href="/settings?open=profile" className="vm-btn" aria-label="Редактировать профиль">
          <Pencil size={16} />
          <span className="vm-desktop">Изменить</span>
          <span className="vm-mobile">Изменить</span>
        </Link>
      }
      statistics={statistics}
      storyRail={
        canStories ? (
          <StoriesCircle
            stories={props.stories}
            currentUser={props.currentUser}
            isOwnProfile
            showCreateButton
            hideCreateTile
            createSignal={storyCreateSignal}
            onStoryCreated={props.onStoryCreated}
          />
        ) : props.stories.length > 0 ? (
          <StoriesCircle stories={props.stories} currentUser={props.currentUser} />
        ) : null
      }
      sections={sections}
      extraContent={props.extraContent}
    />
  )
}
