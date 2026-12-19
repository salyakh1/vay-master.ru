'use client'

import Link from 'next/link'
import Image from 'next/image'
import type { OrderResponse } from '@/lib/supabase'
import { formatOrderDate } from './order-utils'

type OrderResponseCardProps = {
  response: OrderResponse
  orderId: string
  canAct: boolean
  onAccept: () => void
  onReject?: () => void
}

export default function OrderResponseCard({
  response,
  orderId,
  canAct,
  onAccept,
}: OrderResponseCardProps) {
  const master = response.master
  const initials =
    master?.full_name
      ?.split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'

  const pricePart =
    response.price != null ? `Предложил ${response.price.toLocaleString('ru-RU')} ₽` : 'Без цены'
  const when = response.created_at ? formatOrderDate(response.created_at) : ''

  return (
    <div className="vo-box flex items-center gap-2.5 mb-2">
      <Link href={`/profile/${response.master_id}?returnTo=/orders/${orderId}`} className="flex-shrink-0">
        {master?.avatar_url ? (
          <Image
            src={master.avatar_url}
            alt=""
            width={36}
            height={36}
            className="rounded-full object-cover w-9 h-9"
          />
        ) : (
          <div className="w-9 h-9 rounded-full bg-brand-accent flex items-center justify-center text-white text-[13px] font-medium">
            {initials}
          </div>
        )}
      </Link>
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-semibold text-[#111] truncate">{master?.full_name || 'Мастер'}</p>
        <p className="text-[12px] text-[#626876] mt-0.5">
          {pricePart}
          {when ? ` · ${when}` : ''}
        </p>
        {response.message && <p className="text-[13px] mt-1.5 whitespace-pre-wrap">{response.message}</p>}
      </div>
      {response.status === 'pending' && canAct && (
        <button
          type="button"
          onClick={onAccept}
          className="vo-primary"
        >
          Принять
        </button>
      )}
      {response.status === 'accepted' && (
        <span className="flex-shrink-0 text-[12px] font-semibold text-[#187549]">Выбран</span>
      )}
    </div>
  )
}
