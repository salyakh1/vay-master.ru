'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { formatMetric, orderSections, summarise } from '@/lib/owner-profile-model'
import type { Metric, Offer, Role, Section } from '@/lib/owner-profile-model'
import FilterIcon from '@/components/catalog/FilterIcon'
import './owner-profile.css'

type Stat = {
  id: Metric
  label: string
  value: number | null | undefined
  icon?: ReactNode
  onSelect?: () => void
}

type Props = {
  headerLabel?: string
  accountName: string
  role: Role
  roleLabel: string
  city?: string
  locationIcon?: ReactNode
  memberSince?: string
  proBadge?: ReactNode
  banner: ReactNode
  blankBanner?: boolean
  avatar: ReactNode
  back?: ReactNode
  changeCover?: ReactNode
  storyAction?: ReactNode
  storyRail?: ReactNode
  editAction: ReactNode
  statistics: readonly Stat[]
  sections: Partial<Record<Section, ReactNode>>
  extraContent?: ReactNode
}

export function OwnerProfileTab(p: Props) {
  const keys = (Object.keys(p.sections) as Section[]).filter((key) => p.sections[key] != null)
  const ordered = orderSections(p.role, keys)
  return (
    <div className="vm-profile">
      <div className="vm-stack">
        <section className="vm-card" aria-label={p.headerLabel || "Мой профиль"}>
          <div className={'vm-cover' + (p.blankBanner ? ' vm-blank' : '')}>
            {p.banner}
            {p.back && <div className="vm-back">{p.back}</div>}
            {p.changeCover && <div className="vm-cover-tools">{p.changeCover}</div>}
          </div>
          <div className="vm-main">
            <div className="vm-top">
              <div className="vm-avatar">
                {p.avatar}
                {p.proBadge && <span className="vm-pro">{p.proBadge}</span>}
              </div>
              <div className="vm-actions">
                {p.storyAction}
                {p.editAction}
              </div>
            </div>
            <h1>{p.accountName}</h1>
            <div className="vm-meta">
              <span className="vm-label">{p.roleLabel}</span>
              {p.city && (
                <span className="vm-inline">
                  {p.locationIcon}
                  {p.city}
                </span>
              )}
              {p.memberSince && <span className="vm-tenure">{p.memberSince}</span>}
            </div>
            {p.statistics.length > 0 && (
              <div className="vm-stats">
                {p.statistics.map((stat) => {
                  const display = formatMetric(stat.id, stat.value)
                  const value = (
                    <>
                      <strong>
                        {display !== '—' && stat.icon}
                        {display}
                      </strong>
                      {stat.label}
                    </>
                  )
                  const label =
                    stat.id === 'rating' && display === '—' ? 'Пока нет рейтинга' : `${stat.label} ${display}`
                  return stat.onSelect ? (
                    <button key={stat.id} type="button" aria-label={label} onClick={stat.onSelect}>
                      {value}
                    </button>
                  ) : (
                    <span key={stat.id}>{value}</span>
                  )
                })}
              </div>
            )}
          </div>
        </section>
        {p.role !== 'seller' && p.storyRail}
        {ordered.map((key) => (
          <div key={key}>{p.sections[key]}</div>
        ))}
        {p.role === 'seller' && p.storyRail}
        {p.extraContent}
      </div>
    </div>
  )
}

export function OwnerSection({
  title,
  count,
  action,
  children,
  id,
}: {
  title: string
  count?: number
  action?: ReactNode
  children: ReactNode
  id?: string
}) {
  return (
    <section className="vm-card vm-panel" id={id}>
      <div className="vm-between">
        <h2 className="vm-inline">
          {title}
          {count != null && <span className="vm-count">{count}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function OwnerServices({
  offers,
  icon,
  add,
  onEdit,
  chevron,
}: {
  offers: readonly Offer[]
  icon: ReactNode
  add?: ReactNode
  onEdit?: (offer: Offer) => void
  chevron?: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)
  const contexts = new Set(offers.map((item) => item.parent).filter(Boolean))
  const description = expanded && contexts.size === 1 ? offers[0]?.parent : summarise(offers)
  const show = expanded || offers.length === 0
  return (
    <section className="vm-card">
      <button
        className="vm-summary"
        type="button"
        aria-expanded={show}
        onClick={() => setExpanded((value) => !value)}
        disabled={offers.length === 0}
      >
        <span className="vm-symbol" aria-hidden="true">
          {icon}
        </span>
        <span>
          <span className="vm-inline">
            <b>Услуги</b>
            <span className="vm-count">{offers.length}</span>
          </span>
          <small>{description || 'Услуги пока не указаны'}</small>
        </span>
        {offers.length > 0 && (
          <span aria-hidden="true" style={{ transform: expanded ? 'rotate(180deg)' : undefined }}>
            {chevron}
          </span>
        )}
      </button>
      {show && (
        <div className="vm-detail">
          {offers.map((offer) => {
            const content = (
              <>
                <span className="vm-service-name">
                  <span className="vm-inline">
                    {offer.iconPath && offer.iconPath.length > 0 ? (
                      <FilterIcon path={offer.iconPath} size={22} className="text-slate-500" />
                    ) : null}
                    {offer.label}
                  </span>
                  {contexts.size > 1 && offer.parent ? <small>{offer.parent}</small> : null}
                </span>
                <span className="vm-service-val">
                  {offer.priceText ?? (onEdit ? 'Указать цену' : 'Цена не указана')}
                </span>
              </>
            )
            return onEdit ? (
              <button type="button" key={offer.key} className="vm-row vm-rate" onClick={() => onEdit(offer)}>
                {content}
              </button>
            ) : (
              <div key={offer.key} className="vm-row vm-rate">
                {content}
              </div>
            )
          })}
          {add}
        </div>
      )}
    </section>
  )
}
