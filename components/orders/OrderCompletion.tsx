'use client'
import { useState } from 'react'
import { supabase, type Order } from '@/lib/supabase'
import { Sheet } from './OrderPicker'

export default function OrderCompletion({
  order,
  actor,
  reload,
}: {
  order: Order
  actor: string
  reload: () => Promise<void>
}) {
  const [open, show] = useState(false)
  const [sending, send] = useState(false)
  const [error, fail] = useState('')
  if (
    order.status !== 'in_progress' ||
    !order.selected_master_id ||
    (actor !== order.client_id && actor !== order.selected_master_id)
  )
    return null
  if (order.complete_requested_by === actor)
    return (
      <p className="vo-box mb-3" role="status">
        Ждём подтверждения второй стороны.
      </p>
    )
  const last = !!order.complete_requested_by
  async function submit() {
    if (sending) return
    send(true)
    fail('')
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error()
      const res = await fetch('/api/orders/' + order.id + '/complete', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token },
      })
      if (!res.ok) throw new Error()
      await reload()
      show(false)
    } catch {
      fail('Не удалось завершить заказ. Повторите попытку.')
    } finally {
      send(false)
    }
  }
  return (
    <>
      <button className="vo-primary w-full mb-3" onClick={() => show(true)}>
        {last ? 'Подтвердить завершение' : 'Работа выполнена'}
      </button>
      {open && (
        <Sheet
          title="Завершить заказ?"
          close={() => {
            if (!sending) show(false)
          }}
        >
          <p>
            {last
              ? 'Вторая сторона уже подтвердила выполнение. После вашего подтверждения заказ будет завершён.'
              : 'Заказ останется в работе, пока вторая сторона не подтвердит завершение.'}
          </p>
          {error && (
            <p className="vo-error" role="alert">
              {error}
            </p>
          )}
          <button type="button" disabled={sending} className="vo-primary" onClick={submit}>
            {sending ? 'Отправляем…' : last ? 'Завершить заказ' : 'Запросить подтверждение'}
          </button>
        </Sheet>
      )}
    </>
  )
}
