import { cardStock } from './product-card'
import type { Product, User } from '@/types/db'

export function detailStock(product: Pick<Product,'in_stock'|'stock_count'>) {
  const label = cardStock(product)
  return label === 'В наличии' && product.stock_count != null && product.stock_count > 0
    ? label + ' · ' + product.stock_count + ' шт.' : label
}

export function phoneLink(value?: string | null) {
  const phone = value?.replace(/[\s().-]/g,'') || ''
  return /^\+?\d{5,15}$/.test(phone) ? 'tel:' + phone : ''
}

export function deliveryLabel(seller?: Pick<User,'delivery_available'|'delivery_zones'> | null) {
  if (!seller?.delivery_available) return ''
  return seller.delivery_zones?.trim() || 'Зоны и стоимость уточните у продавца'
}
