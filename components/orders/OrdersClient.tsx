'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ClipboardList, LockKeyhole, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { useAuth } from '@/app/providers'
import { supabase, type Order } from '@/lib/supabase'
import { EMPTY_SELECTION, validOrderIds, orderSearchText, orderSelection } from '@/lib/order-catalog'
import { getMasterAccess } from '@/lib/masterAccess'
import { getProFeatureFlags, restrictionsDisabledForRole } from '@/lib/proSettings'
import Navbar from '@/components/Navbar'
import OrderGridCard from './OrderGridCard'
import OrderPicker, { Sheet, useOrderTree } from './OrderPicker'
import '@/app/orders/orders.css'

const DAY = 86400000
const LIMIT = 20
const ownTabs = [
  ['all', 'Все'],
  ['new', 'Открытые'],
  ['working', 'В работе'],
  ['completed', 'Готово'],
]
const masterTabs = [
  ['available', 'Доступные'],
  ['responses', 'Отклики'],
  ['working', 'В работе'],
  ['mine', 'Мои заказы'],
]
const emptyFilters = { city: '', selection: EMPTY_SELECTION, relevant: false }
const messages: Record<string, string> = {
  responses: 'Вы ещё не откликались на заказы',
  working: 'Сейчас нет заказов в работе',
  available: 'Пока нет доступных заказов',
  completed: 'Здесь появятся выполненные заказы',
  new: 'Нет открытых заказов',
}

export default function OrdersClient() {
  const { user, loading } = useAuth()
  const router = useRouter()
  useEffect(() => {
    if (!loading && !user) router.replace('/')
  }, [router, loading, user])
  if (!user) return null
  return <OrdersList key={user.id + user.role} user={user} />
}

function OrdersList({ user }: { user: NonNullable<ReturnType<typeof useAuth>['user']> }) {
  const id = user.id
  const master = user.role === 'master'
  const params = useSearchParams()
  const [tab, setTab] = useState(master ? (params.get('tab') === 'mine' ? 'mine' : 'available') : 'all')
  const own = !master || tab === 'mine'
  const [orders, setOrders] = useState<Order[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [badges, setBadges] = useState<Record<string, number>>({})
  const [hidden, setHidden] = useState(0)
  const [inputs, edit] = useState(emptyFilters)
  const [filters, apply] = useState(()=>{
    const categoryId=params.get('category')||''
    const subcategoryId=params.get('subcategory')||''
    if(!master||tab!=='available'||params.get('from')!=='products'||!validOrderIds(categoryId,subcategoryId))return emptyFilters
    return {...emptyFilters,selection:{categoryId,subcategoryId}}
  })
  const [sheet, show] = useState(false)
  const [text, type] = useState('')
  const [q, search] = useState('')
  const [early, access] = useState<boolean | null>(master ? null : true)
  const [pending, wait] = useState(true)
  const [failed, error] = useState(false)
  const [more, setMore] = useState(false)
  const [page, setPage] = useState(0)
  const [retry, refresh] = useState(0)
  const sentinel = useRef<HTMLButtonElement>(null)
  const catalog = useOrderTree()
  const { category, subcategory } = orderSelection(catalog.tree, filters.selection)
  const unknown = !!catalog.tree.length && !!filters.selection.categoryId && (!category || (!!filters.selection.subcategoryId && !subcategory))
  useEffect(() => {
    if (unknown) apply((value) => ({ ...value, selection: EMPTY_SELECTION }))
  }, [unknown])
  const relevant = tab === 'available' && filters.relevant
  const hasFilter = !!(filters.city || filters.selection.categoryId || relevant)
  const active = hasFilter || !!q
  const reset = () => {
    type('')
    search('')
    apply(emptyFilters)
    setPage(0)
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      const term = orderSearchText(text)
      if (term !== q) {
        setPage(0)
        search(term)
      }
    }, 260)
    return () => clearTimeout(timer)
  }, [text, q])
  useEffect(() => {
    if (!master) return
    let stale = false
    getProFeatureFlags().then((flags) => {
      const info = getMasterAccess(user)
      if (!stale) access(restrictionsDisabledForRole(user.role, flags) || info.isPro || info.isTrial)
    })
    return () => {
      stale = true
    }
  }, [user, master])

  useEffect(() => {
    if (early === null) return
    let stale = false
    const visible = new Date(Date.now() - DAY).toISOString()
    const since = new Date(Date.now() - 60 * DAY).toISOString()
    const base = () => supabase.from('orders').select('id', { head: true, count: 'exact' })
    const mine = () => base().eq('client_id', id)
    const available = () => base().neq('client_id', id).in('status', ['open', 'new']).gte('created_at', since)
    async function load() {
      const requests = master
        ? [
            early ? available() : available().lte('created_at', visible),
            supabase.from('order_responses').select('id', { head: true, count: 'exact' }).eq('master_id', id),
            base().eq('selected_master_id', id).eq('status', 'in_progress'),
            mine(),
            ...(!early ? [available().gt('created_at', visible)] : []),
          ]
        : [
            mine(),
            mine().in('status', ['open', 'new']),
            mine().eq('status', 'in_progress'),
            mine().eq('status', 'completed'),
          ]
      const results = await Promise.all(requests)
      if (stale) return
      const next: Record<string, number> = {}
      ;(master ? masterTabs : ownTabs).forEach(([key], i) => {
        const n = results[i].count
        if (n != null) next[key] = n
      })
      setBadges(next)
      setHidden(results[4]?.count || 0)
    }
    void load().catch(() => {})
    return () => {
      stale = true
    }
  }, [id, master, early, retry])

  useEffect(() => {
    if (early === null) return
    let stale = false
    wait(true)
    error(false)
    if (!page) {
      setOrders([])
      setCounts({})
      setMore(false)
    }
    async function fetchList() {
      const select = tab === 'responses' ? '*,order_responses!inner(master_id)' : '*'
      let query = supabase.from('orders').select(select, { count: 'exact' })
      if (own) {
        query = query.eq('client_id', id)
        if (tab === 'new') query = query.in('status', ['new', 'open'])
        if (tab === 'working') query = query.eq('status', 'in_progress')
        if (tab === 'completed') query = query.eq('status', 'completed')
      } else if (tab === 'available') {
        query = query
          .neq('client_id', id)
          .in('status', ['open', 'new'])
          .gte('created_at', new Date(Date.now() - 60 * DAY).toISOString())
        if (!early) query = query.lte('created_at', new Date(Date.now() - DAY).toISOString())
        if (relevant) {
          const { data, error } = await supabase
            .from('profile_subcategories')
            .select('subcategory_id')
            .eq('profile_id', id)
          if (error) throw error
          if (!data.length) {
            if (!stale) {
              setOrders([])
              setMore(false)
            }
            return
          }
          query = query.in(
            'subcategory_id',
            data.map((row) => row.subcategory_id),
          )
        }
      } else if (tab === 'responses') {
        query = query.eq('order_responses.master_id', id)
      } else {
        query = query.eq('status', 'in_progress').eq('selected_master_id', id)
      }
      const { categoryId, subcategoryId } = filters.selection
      if (categoryId) {
        // Include old category-only orders without guessing their subcategory.
        if (!subcategoryId && category) {
          const quoted = JSON.stringify(category.name)
          query = query.or(
            'category_id.eq.' + categoryId + ',and(category_id.is.null,category.eq.' + quoted + ')',
          )
        } else query = query.eq('category_id', categoryId)
      }
      if (subcategoryId) query = query.eq('subcategory_id', subcategoryId)
      if (q)
        query = query.or(
          ['title', 'description', 'category', 'subcategory_name']
            .map((field) => field + '.ilike.%' + q + '%')
            .join(','),
        )
      if (filters.city) query = query.ilike('city', '%' + filters.city + '%')
      const { data, error, count } = await query
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(page * LIMIT, (page + 1) * LIMIT - 1)
      if (error) throw error
      if (stale) return
      const list = data as unknown as Order[]
      const nextCounts: Record<string, number> = {}
      if (list.length && (own || tab === 'available')) {
        let responses = supabase
          .from('order_responses')
          .select('order_id')
          .in(
            'order_id',
            list.map((row) => row.id),
          )
        responses = own ? responses.eq('status', 'pending') : responses.eq('master_id', id)
        const result = await responses
        if (result.error) throw result.error
        for (const row of result.data) nextCounts[row.order_id] = (nextCounts[row.order_id] || 0) + 1
      }
      if (stale) return
      setCounts((old) => (page ? { ...old, ...nextCounts } : nextCounts))
      setOrders((old) => (page ? [...old, ...list.filter((row) => !old.some((o) => o.id === row.id))] : list))
      setMore(list.length === LIMIT && (page + 1) * LIMIT < (count ?? Infinity))
    }
    void fetchList()
      .catch(() => {
        if (!stale) error(true)
      })
      .finally(() => {
        if (!stale) wait(false)
      })
    return () => {
      stale = true
    }
  }, [id, early, own, tab, filters, category, relevant, q, page, retry])
  useEffect(() => {
    const el = sentinel.current
    if (!el || pending || !more || failed) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect()
          setPage(page + 1)
        }
      },
      { rootMargin: '180px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [page, more, pending, failed])

  return (
    <div className="vo">
      <Navbar />
      <header className="vo-top">
        <div className="vo-row">
          <h1>{master ? 'Заказы' : 'Мои заказы'}</h1>
          <Link href="/orders/new" className="vo-primary">
            <Plus size={18} />
            Создать заказ
          </Link>
        </div>
        <nav aria-label="Разделы заказов" className="vo-tabs">
          {(master ? masterTabs : ownTabs).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={() => {
                if (tab !== key) {
                  setPage(0)
                  setTab(key)
                }
              }}
            >
              {label}
              {!active && badges[key] > 0 && <span>{badges[key]}</span>}
            </button>
          ))}
        </nav>
        <div className="vo-row">
          <label className="vo-search">
            <Search size={19} />
            <input
              type="search"
              value={text}
              aria-label="Поиск заказов"
              placeholder="Поиск заказов"
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button
            className="vo-square"
            aria-label="Фильтры"
            aria-pressed={hasFilter}
            onClick={() => {
              edit(filters)
              show(true)
            }}
          >
            <SlidersHorizontal size={20} />
          </button>
        </div>
        {hasFilter && (
          <button
            className="vo-back"
            aria-label="Сбросить фильтры"
            onClick={() => {
              apply(emptyFilters)
              setPage(0)
            }}
          >
            {[subcategory?.name || category?.name || (filters.selection.categoryId?'Направление работ':''), filters.city, relevant ? 'Мои направления' : '']
              .filter(Boolean)
              .join(' · ')}
            <X size={16} />
          </button>
        )}
      </header>
      {tab === 'available' && hidden > 0 && !active && (
        <Link href="/pro" className="vo-note">
          <LockKeyhole size={16} />
          Ещё {hidden} · с PRO заказы видны на сутки раньше
        </Link>
      )}
      <section className="vo-list" aria-label="Список заказов" aria-busy={pending}>
        {orders.map((order) => (
          <OrderGridCard
            key={order.id}
            order={order}
            isClient={own}
            responseCount={counts[order.id] || 0}
            responded={tab === 'responses' || (!own && !!counts[order.id])}
          />
        ))}
        {pending && (
          <div className="vo-box vo-hint" role="status">
            Загружаем заказы…
          </div>
        )}
        {failed && (
          <button className="vo-error" onClick={() => refresh((n) => n + 1)}>
            Не удалось загрузить заказы. Повторить
          </button>
        )}
        {!failed && !pending && !orders.length && (
          <div className="vo-box vo-empty">
            <ClipboardList size={35} />
            <h2>{active ? 'Заказы не найдены' : messages[tab] || 'Здесь будут ваши заказы'}</h2>
            {active ? (
              <button className="vo-back" onClick={reset}>
                Сбросить поиск и фильтры
              </button>
            ) : master && !own && tab !== 'available' ? (
              <button
                className="vo-back"
                onClick={() => {
                  setTab('available')
                  setPage(0)
                }}
              >
                Смотреть доступные
              </button>
            ) : (
              <Link href="/orders/new" className="vo-back">
                Создать заказ
              </Link>
            )}
          </div>
        )}
        {more && !pending && !failed && (
          <button className="vo-back" ref={sentinel} onClick={() => setPage(page + 1)}>
            Показать ещё
          </button>
        )}
      </section>
      {sheet && (
        <Sheet title="Фильтры" close={() => show(false)}>
          <div className="vo-field">
            Категория и подкатегория
            <OrderPicker
              catalog={catalog}
              allowParent
              value={inputs.selection}
              onChange={(selection) => edit({ ...inputs, selection })}
            />
          </div>
          <label className="vo-field">
            Город
            <input
              placeholder="Все города"
              value={inputs.city}
              onChange={(e) => edit({ ...inputs, city: e.target.value })}
            />
          </label>
          {tab === 'available' && (
            <label className="vo-inline">
              <input
                type="checkbox"
                checked={inputs.relevant}
                onChange={(e) => edit({ ...inputs, relevant: e.target.checked })}
              />
              Только мои подкатегории
            </label>
          )}
          <div className="vo-row">
            <button className="vo-back" onClick={() => edit(emptyFilters)}>
              Сбросить
            </button>
            <button
              className="vo-primary"
              onClick={() => {
                setPage(0)
                apply({ ...inputs, city: orderSearchText(inputs.city) })
                show(false)
              }}
            >
              Применить
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
