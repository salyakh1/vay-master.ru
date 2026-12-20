'use client'

import { useState } from 'react'
import Image from 'next/image'
import GuestAwareProfileLink from '@/components/GuestAwareProfileLink'
import type { MasterScrollerItem } from '@/lib/scrollerApi'
import { getInitials, getMasterAvatarAlt } from '@/lib/master-display'
import { getCardServices, reviewText } from '@/lib/master-card'
import { isProActive } from '@/lib/masterAccess'
import { trackFunnel } from '@/lib/track-funnel'
import { Crown, MapPin, Star } from '@/components/icons'
import './master-results.css'

const AVATAR_COLORS = ['#9e3933', '#514f70', '#945527', '#365977', '#2c6963', '#71496a']

export function MasterListCardSkeleton() {
  return (
    <div className="vm-master animate-pulse" aria-hidden="true">
      <div className="vm-master__head">
        <div className="vm-master__portrait rounded-full bg-slate-100" />
        <div className="flex-1 space-y-2">
          <div className="h-3 bg-slate-100 rounded w-2/3" />
          <div className="h-3 bg-slate-100 rounded w-4/5" />
        </div>
      </div>
      <div className="vm-master__name h-4 bg-slate-100 rounded w-4/5" />
      <div className="vm-master__location h-3 bg-slate-100 rounded w-2/3" />
      <div className="vm-master__work">
        <div className="h-3.5 bg-slate-100 rounded w-3/4" />
        <div className="h-3.5 bg-slate-100 rounded w-2/3" />
        <div className="h-3.5 bg-slate-100 rounded w-1/2" />
      </div>
    </div>
  )
}

export function MasterListCard({
  master,
  colorIndex = 0,
  matchedServiceIds,
  searchQuery,
  categoryId,
  subcategoryId,
}: {
  master: MasterScrollerItem
  colorIndex?: number
  matchedServiceIds?: string[]
  searchQuery?: string
  categoryId?: string
  subcategoryId?: string
}) {
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null)
  const { items, more, fallback } = getCardServices(master, {
    serviceIds: matchedServiceIds, query: searchQuery, categoryId, subcategoryId,
  })
  const rating = Number(master.master_rating)
  const rated = Number.isFinite(rating) && rating > 0
  const reviews = reviewText(master.master_reviews_count)
  const city = master.city?.trim()
  const distance = master.distance_km
  const showDistance = distance != null && Number.isFinite(distance) && distance >= 0

  return (
    <GuestAwareProfileLink
      profileId={master.id}
      className="vm-master"
      onClick={() => {
        void trackFunnel('click_master', { masterId: master.id })
      }}
    >
      <div className="vm-master__head">
        <div className="vm-master__portrait">
          {master.avatar_url && master.avatar_url !== brokenPhoto ? (
            <Image
              src={master.avatar_url}
              alt={getMasterAvatarAlt(master.full_name)}
              width={60}
              height={60}
              className="vm-master__photo"
              onError={() => setBrokenPhoto(master.avatar_url || null)}
            />
          ) : (
            <span
              className="vm-master__photo"
              aria-hidden="true"
              style={{ background: AVATAR_COLORS[colorIndex % AVATAR_COLORS.length] }}
            >
              {getInitials(master.full_name)}
            </span>
          )}
          {isProActive(master) && (
            <span className="vm-master__pro"><Crown size={11} strokeWidth={2.5} aria-hidden />PRO</span>
          )}
        </div>
        <div className="vm-master__rating">
          {rated ? (
            <strong>
              <Star size={14} fill="currentColor" aria-hidden />
              <span className="sr-only">Рейтинг </span>{rating.toFixed(1).replace('.', ',')}
            </strong>
          ) : <span>Пока нет оценок</span>}
          {reviews && <span>{reviews}</span>}
        </div>
      </div>
      <h3 className="vm-master__name">{master.full_name?.trim() || 'Мастер'}</h3>
      {(city || showDistance) && (
        <p className="vm-master__location">
          <MapPin size={13} aria-hidden />
          <span>
            {city}{city && showDistance && ' · '}
            {showDistance && (
              <span className="inline-block">
                {distance.toLocaleString('ru-RU')} км<span className="sr-only"> от вас</span>
              </span>
            )}
          </span>
        </p>
      )}

      {items.length > 0 ? (
        <ul className="vm-master__work" aria-label="Услуги">
          {items.map(({ key, matched, name, price }, index) => (
            <li key={key} className={matched ? 'vm-master__match' : undefined}>
              <span>
                {matched && <span className="sr-only">По вашему запросу. </span>}
                {name}{more && index === items.length - 1 && <span className="vm-master__more">...</span>}
              </span>
              {price && <strong>{price}</strong>}
            </li>
          ))}
        </ul>
      ) : fallback ? <p className="vm-master__work">{fallback}</p> : null}
    </GuestAwareProfileLink>
  )
}
