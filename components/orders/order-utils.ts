import type { Order, OrderStatus } from '@/lib/supabase'
import { getMasterCategoryIcon, type LucideIcon } from '@/components/icons'

export function getCategoryIcon(category?: string | null): LucideIcon {
  return getMasterCategoryIcon(null, category)
}

export const STATUS_CONFIG: Record<
  OrderStatus,
  { label: string; pill: string; card: string }
> = {
  open: {
    label: 'Открыт',
    pill: 'bg-[#E6F1FB] text-[#0C447C]',
    card: 'border-[#c5daf0] bg-[#f5f9fd]',
  },
  new: {
    label: 'Открыт',
    pill: 'bg-[#E6F1FB] text-[#0C447C]',
    card: 'border-[#c5daf0] bg-[#f5f9fd]',
  },
  in_progress: {
    label: 'В работе',
    pill: 'bg-[#fff8e6] text-[#cc8800]',
    card: 'border-[#f4a228] bg-[#fffaf0]',
  },
  completed: {
    label: 'Готово',
    pill: 'bg-[#edfff5] text-[#22a85e]',
    card: 'border-[#d0ead0] bg-[#f8fff8]',
  },
  cancelled: {
    label: 'Отменён',
    pill: 'bg-[#f5f5f7] text-[#aaa]',
    card: 'border-[#f0f0f0]',
  },
}

export function formatOrderDate(dateStr: string): string {
  const diffSec = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000)
  if (diffSec < 60) return 'Только что'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} мин назад`
  if (diffSec < 86400) return 'Сегодня'
  if (diffSec < 172800) return 'Вчера'
  const days = Math.floor(diffSec / 86400)
  if (days < 30) {
    const mod10 = days % 10
    const mod100 = days % 100
    let unit = 'дней'
    if (mod10 === 1 && mod100 !== 11) unit = 'день'
    else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) unit = 'дня'
    return `${days} ${unit} назад`
  }
  try {
    return new Date(dateStr).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })
  } catch {
    return `${days} дней назад`
  }
}

export function pluralResponse(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 14) return 'откликов'
  if (n % 10 === 1) return 'отклик'
  if (n % 10 >= 2 && n % 10 <= 4) return 'отклика'
  return 'откликов'
}

export function countByStatus(orders: Order[]) {
  return {
    new: orders.filter((o) => o.status === 'open' || o.status === 'new').length,
    in_progress: orders.filter((o) => o.status === 'in_progress').length,
    completed: orders.filter((o) => o.status === 'completed').length,
    cancelled: orders.filter((o) => o.status === 'cancelled').length,
  }
}
