'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase, type Product, type User, type Story } from '@/lib/supabase'
import { isProActive } from '@/lib/masterAccess'
import { profileLoginUrl } from '@/lib/guest-access'
import { phoneLink } from '@/lib/product-detail'
import { groupOf, selection, readStore } from '@/lib/public-store'
import { MapPin, MessageCircle, Phone, Share2, Star } from '@/components/icons'
import StoriesCircle from '@/components/StoriesCircle'
import ProductGridCardCompact from '@/components/ProductGridCardCompact'
import ProductFilterIcon from '@/components/catalog/ProductFilterIcon'
import { getInitials, yearsOnSiteLabel } from './profile-utils'
import { OwnerProfileTab, OwnerSection } from './OwnerProfileTab'
import { StoreInfo, StoreFeedback, useSellerFeedback } from './SellerOwnerPanels'
import './public-store.css'

type Props = {
  profile: User
  viewer: User | null
  stories: Story[]
  roleLabel: string
  followers: number | null
  following: boolean
  working: boolean
  canReview: boolean
  backHref: string | null
  onMessage: () => void
  openingChat?: boolean
  chatError?: string
  onFollow: () => void
  onMap: () => void
  onFollowers: () => void
}

const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })

function Shelf({ items, failed, retry }: { items?: Product[]; failed: boolean; retry: () => void }) {
  const [query, search] = useState('')
  const [category, choose] = useState('')
  const [sort, order] = useState('new')
  const [limit, show] = useState(12)
  const groups = useMemo(
    () =>
      Array.from(
        new Map(
          items?.map((item) => {
            const group = groupOf(item)
            return [group.key, group] as const
          }),
        ).values(),
      ),
    [items],
  )
  const rows = useMemo(() => selection(items || [], category, query, sort), [items, category, query, sort])
  return (
    <OwnerSection id="items" title="Товары" count={items ? rows.length : undefined}>
      {failed ? (
        <button className="vm-link" onClick={retry}>
          Не удалось загрузить товары. Повторить
        </button>
      ) : !items ? (
        <p role="status">Загрузка товаров…</p>
      ) : !items.length ? (
        <p className="so-muted">Сейчас нет товаров в наличии.</p>
      ) : (
        <>
          <input
            type="search"
            placeholder="Найти в магазине"
            aria-label="Поиск по названию товара"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              show(12)
            }}
          />
          <div className="ps-groups" role="group" aria-label="Категории товаров">
            {[{ key: '', name: 'Все' }, ...groups].map((g) => (
              <button
                key={g.key}
                aria-pressed={g.key === category}
                onClick={() => {
                  choose(g.key)
                  show(12)
                }}
              >
                {g.key && <ProductFilterIcon category={{ name: g.name }} size={16} />}
                {g.name}
              </button>
            ))}
          </div>
          <div className="vm-between">
            <span role="status">Найдено · {rows.length}</span>
            <select
              aria-label="Сортировка"
              value={sort}
              onChange={(e) => {
                order(e.target.value)
                show(12)
              }}
            >
              <option value="new">Сначала новые</option>
              <option value="asc">Сначала дешевле</option>
              <option value="desc">Сначала дороже</option>
            </select>
          </div>
          {!rows.length && (
            <>
              <p>Ничего не найдено</p>
              <button
                className="vm-link"
                onClick={() => {
                  search('')
                  choose('')
                  show(12)
                }}
              >
                Сбросить фильтры
              </button>
            </>
          )}
          <div className="ps-grid">
            {rows.slice(0, limit).map((item) => (
              <ProductGridCardCompact key={item.id} product={item} storefront />
            ))}
          </div>
          {rows.length > limit && (
            <button className="vm-btn ps-more" onClick={() => show(limit + 12)}>
              Показать ещё · {Math.min(12, rows.length - limit)}
            </button>
          )}
        </>
      )}
    </OwnerSection>
  )
}

export default function PublicStore(p: Props) {
  const { profile, viewer } = p
  const router = useRouter()
  const phone = viewer && phoneLink(profile.phone)
  const feedback = useSellerFeedback(profile.id)
  const [items, setItems] = useState<Product[]>()
  const [failed, fail] = useState(false)
  const [version, retry] = useState(0)
  const [notice, tell] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    fail(false)
    setItems(undefined)
    readStore(supabase, profile.id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setItems(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [profile.id, version])
  async function share() {
    const url = location.origin + '/profile/' + encodeURIComponent(profile.id)
    try {
      if (navigator.share) await navigator.share({ title: profile.full_name, url })
      else {
        await navigator.clipboard.writeText(url)
        tell('Ссылка скопирована')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') window.prompt('Скопируйте ссылку', url)
    }
  }
  async function remove(id: string, kind: 'seller' | 'product') {
    if (!viewer || !confirm('Удалить свой отзыв?')) return false
    try {
      const { error, count } = await supabase
        .from(kind + '_reviews')
        .delete({ count: 'exact' })
        .eq('id', id)
        .eq('reviewer_id', viewer.id)
        .eq('seller_id', profile.id)
      if (!error && count === 1) return true
    } catch {}
    alert('Не удалось удалить отзыв. Попробуйте ещё раз.')
    return false
  }
  const reviews = () => jump('reviews')
  return (
    <div className="so-owner ps-public">
      <OwnerProfileTab
        role="seller"
        headerLabel="Витрина магазина"
        accountName={profile.full_name}
        roleLabel={p.roleLabel}
        city={profile.city}
        locationIcon={<MapPin size={14} />}
        memberSince={yearsOnSiteLabel(profile.created_at)}
        proBadge={isProActive(profile) ? 'PRO' : undefined}
        blankBanner={!profile.cover_photo_url}
        banner={
          profile.cover_photo_url && (
            <Image src={profile.cover_photo_url} alt="" width={1024} height={360} unoptimized />
          )
        }
        avatar={
          profile.avatar_url ? (
            <Image src={profile.avatar_url} alt="" width={96} height={96} unoptimized />
          ) : (
            getInitials(profile.full_name)
          )
        }
        back={
          <button
            className="vm-btn vm-square"
            aria-label="Назад"
            onClick={() =>
              p.backHref
                ? router.push(p.backHref)
                : history.length > 1
                  ? router.back()
                  : router.replace('/products')
            }
          >
            ←
          </button>
        }
        changeCover={
          <button className="vm-btn vm-square" aria-label="Поделиться" onClick={share}>
            <Share2 size={18} />
          </button>
        }
        editAction={
          <>
            {p.chatError && <span role="alert" className="text-sm text-red-700">{p.chatError}</span>}
            {notice && <span role="status">{notice}</span>}
            {viewer ? (
              <>
                <button className="vm-btn" disabled={p.working} onClick={p.onFollow}>
                  {p.working ? '…' : p.following ? 'Отписаться' : 'Подписаться'}
                </button>
                {phone && (
                  <a aria-label="Позвонить" className="vm-btn vm-square" href={phone}>
                    <Phone size={17} />
                  </a>
                )}
                <button className="vm-btn ps-message" disabled={p.openingChat} onClick={p.onMessage}>
                  <MessageCircle size={16} />
                  {p.openingChat ? "Открываем…" : "Написать"}
                </button>
              </>
            ) : (
              <Link className="vm-btn ps-message" href={profileLoginUrl(profile.id)}>
                Войти, чтобы написать
              </Link>
            )}
          </>
        }
        statistics={[
          {
            id: 'rating',
            label: 'Рейтинг',
            value: feedback.index?.rating,
            icon: <Star size={13} fill="#d99112" color="#d99112" />,
            onSelect: reviews,
          },
          { id: 'reviews', label: 'Отзывы', value: feedback.index?.counts.all, onSelect: reviews },
          { id: 'products', label: 'Товары', value: items?.length, onSelect: () => jump('items') },
          { id: 'followers', label: 'Подписчики', value: p.followers, onSelect: p.onFollowers },
        ]}
        sections={{
          about: <StoreInfo visitor profile={profile} onMap={p.onMap} />,
          reviews: (
            <StoreFeedback
              model={feedback}
              user={viewer}
              storeId={profile.id}
              canReview={p.canReview}
              remove={remove}
            />
          ),
          products: (
            <>
              {!!p.stories.length && (
                <section className="vm-card vm-panel">
                  <StoriesCircle stories={p.stories} currentUser={viewer} showCreateButton={false} />
                </section>
              )}
              <Shelf items={items} failed={failed} retry={() => retry((x) => x + 1)} />
            </>
          ),
        }}
      />
    </div>
  )
}
