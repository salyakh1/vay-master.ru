'use client'
import Link from 'next/link'
import { ChevronRight, Images, MapPin } from 'lucide-react'
import type { Order } from '@/lib/supabase'
import { orderPath } from '@/lib/order-catalog'
import { STATUS_CONFIG, formatOrderDate, pluralResponse } from './order-utils'
import FilterIcon from '@/components/catalog/FilterIcon'

type Props = { order: Order; isClient: boolean; responseCount?: number; responded?: boolean }
export default function OrderGridCard({ order, isClient, responseCount = 0, responded = false }: Props) {
  const path = orderPath(order)
  const cover = order.images?.[0]
  const open = ['new', 'open'].includes(order.status)
  const action = !open
    ? 'Подробнее'
    : isClient
      ? responseCount
        ? `${responseCount} ${pluralResponse(responseCount)}`
        : 'Ждём отклики'
      : responded
        ? 'Мой отклик'
        : 'Откликнуться'
  return (
    <Link href={'/orders/' + order.id} className="vo-card vo-box">
      <div className="vo-row">
        <div className="vo-branch">
          <FilterIcon path={path} size={20} />
          <span>{path.join(' › ')}</span>
        </div>
        <span className={'vo-tag vo-' + order.status}>{STATUS_CONFIG[order.status]?.label || 'Открыт'}</span>
      </div>
      <div className="vo-summary">
        <div>
          <h2>{order.title}</h2>
          <p className="vo-short">{order.description}</p>
          <b>{order.budget ? `до ${order.budget.toLocaleString('ru-RU')} ₽` : 'По договорённости'}</b>
        </div>
        {cover && (
          <div className="vo-cover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover} loading="lazy" alt="" />
            {(order.images?.length || 0) > 1 && (
              <span>
                <Images size={12} />
                {order.images?.length}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="vo-meta">
        <span>
          {order.city && (
            <>
              <MapPin size={14} />
              {order.city} ·{' '}
            </>
          )}
          {formatOrderDate(order.created_at)}
        </span>
        <span>
          {action}
          <ChevronRight size={16} />
        </span>
      </div>
    </Link>
  )
}
