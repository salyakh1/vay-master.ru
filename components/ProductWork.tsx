'use client'
import Link from 'next/link'
import { useState } from 'react'
import { ClipboardList, HardHat } from '@/components/icons'
import { MastersScrollerSection } from '@/components/scrollers/MastersScrollerSection'
import OrderPicker, { useOrderTree } from '@/components/orders/OrderPicker'
import { orderSelection, type Selection } from '@/lib/order-catalog'
import { workSelection, workLinks, type workRule } from '@/lib/product-work'
import '@/app/orders/orders.css'
import './product-work.css'

type Props = {
  rule?: ReturnType<typeof workRule>
  productId?: string
  role?: string
  city?: string
  lat?: number | null
  lng?: number | null
  radiusKm?: number
}
export default function ProductWork({ rule, productId, role, city, lat, lng, radiusKm }: Props) {
  const catalog = useOrderTree()
  const [manual, set] = useState<Selection>()
  const value = manual ?? workSelection(catalog.tree, rule)
  const { category, subcategory } = orderSelection(catalog.tree, value)
  const ready = !!(category && subcategory)
  const title = manual ? '' : rule?.label || ''
  const links = workLinks(value, title, city, productId)
  return (
    <>
      <section className="pw-work vo" aria-label="Подбор мастера">
        <div className="pw-line">
          <span>
            <HardHat size={22} />
          </span>
          <div>
            <h2>Нужен мастер?</h2>
            <p>
              {ready ? title || 'Вы выбрали направление работ' : 'Выберите, какую работу нужно выполнить.'}
            </p>
          </div>
        </div>
        <div className="vo-field">
          <OrderPicker catalog={catalog} value={value} onChange={set} />
        </div>
        <div className="pw-actions">
          <Link href={links.search}>{ready ? 'Найти мастера' : 'Все мастера'}</Link>
          <Link href={links.create}>
            <ClipboardList size={16} />
            Создать заказ
          </Link>
        </div>
        <p className="pw-note">Заказ на работу оформляется отдельно от покупки товара.</p>
        {role === 'master' && ready && (
          <Link className="pw-available" href={links.orders}>
            Посмотреть доступные заказы →
          </Link>
        )}
      </section>
      {ready && (
        <MastersScrollerSection
          key={subcategory.id + ':' + city}
          title={subcategory.name}
          label="Мастера по направлению"
          labelVariant="green"
          href={links.search}
          category={category.id}
          subcategory={subcategory.id}
          city={city || undefined}
          lat={lat}
          lng={lng}
          radiusKm={radiusKm}
          showRadius={false}
        />
      )}
    </>
  )
}
