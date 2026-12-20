'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import Navbar from '@/components/Navbar'
import { ArrowLeft, Search, Plus, Package, Pencil } from '@/components/icons'
import ProductFilterIcon from '@/components/catalog/ProductFilterIcon'
import { supabase } from '@/lib/supabase'
import { cardPhotos, cardPrice } from '@/lib/product-card'
import { groupOf } from '@/lib/public-store'
import { parseStock } from '@/lib/product-editor'
import {
  initial,
  groups,
  inventory,
  labels,
  status,
  readInventory,
  type Item,
  type Status,
} from '@/lib/inventory'
import './inventory.css'

export default function ManagePage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  useEffect(() => {
    if (!loading && user?.role !== 'seller') router.replace('/products')
  }, [user, loading, router])
  if (loading || user?.role !== 'seller') return <p role="status">Проверяем доступ…</p>
  return (
    <>
      <Navbar />
      <Manager key={user.id} owner={user.id} />
    </>
  )
}

function Quick({
  item,
  owner,
  cancel,
  saved,
  reload,
}: {
  item: Item
  owner: string
  cancel: () => void
  saved: (p: Item) => void
  reload: () => void
}) {
  const [price, setPrice] = useState(String(item.price).replace('.', ','))
  const [count, setCount] = useState(String(item.stock_count ?? ''))
  const [sale, setSale] = useState(item.in_stock)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [conflict, setConflict] = useState(false)
  async function save() {
    if (busy || conflict) return
    setBusy(true)
    fail('')
    try {
      const fields = parseStock({ price, stock_count: count, in_stock: sale })
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session || session.user.id !== owner) throw new Error('Проверьте аккаунт продавца')
      const res = await fetch('/api/products/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({
          id: item.id,
          ...fields,
          before: {
            price: Number(item.price),
            stock_count: item.stock_count ?? null,
            in_stock: item.in_stock,
          },
        }),
      })
      if (res.status === 409) setConflict(true)
      const data = await res.json()
      if (!res.ok || data.id !== item.id) throw new Error(data.error || 'Не удалось сохранить изменения')
      saved({ ...item, price: data.price, in_stock: data.in_stock, stock_count: data.stock_count })
    } catch (e) {
      fail(
        e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)
          ? e.message
          : 'Проверьте соединение и повторите попытку.',
      )
      setBusy(false)
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <fieldset disabled={busy}>
        <div className="iv-pair">
          <label>
            Цена, ₽
            <input autoFocus inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label>
            Остаток, шт.
            <input
              inputMode="numeric"
              placeholder="Не указан"
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </label>
        </div>
        <label className="iv-check">
          <input type="checkbox" checked={sale} onChange={(e) => setSale(e.target.checked)} />В продаже
        </label>
        <p>
          {item.is_active === false
            ? 'Товар скрыт. Эти настройки не меняют видимость.'
            : !sale
              ? 'Товар не появится в каталоге.'
              : count.trim() && Number(count) === 0
                ? 'При нулевом остатке товар не виден в каталоге.'
                : 'Оставьте остаток пустым, если количество неизвестно.'}
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="iv-pair">
          <button type="button" onClick={cancel}>
            Отмена
          </button>
          {conflict ? (
            <button type="button" onClick={reload}>
              Обновить список
            </button>
          ) : (
            <button className="iv-red" type="submit">
              {busy ? 'Сохраняем…' : 'Сохранить'}
            </button>
          )}
        </div>
      </fieldset>
    </form>
  )
}

function Photo({ item }: { item: Item }) {
  const [i, next] = useState(0)
  const src = cardPhotos(item.images)[i]
  return (
    <span className="iv-photo">
      {src ? (
        <Image
          unoptimized
          width={84}
          height={84}
          src={src}
          alt=""
          loading="lazy"
          onError={() => next(i + 1)}
        />
      ) : (
        <Package size={26} />
      )}
    </span>
  )
}

function Manager({ owner }: { owner: string }) {
  const router = useRouter()
  const [rows, setRows] = useState<Item[]>()
  const [failed, fail] = useState(false)
  const [version, retry] = useState(0)
  const [edit, open] = useState('')
  const [notice, tell] = useState('')
  const [filters, set] = useState(initial)
  const key = 'inventory:v1:' + owner
  useEffect(() => {
    const ctl = new AbortController()
    fail(false)
    setRows(undefined)
    readInventory(supabase, owner, ctl.signal)
      .then((data) => {
        if (ctl.signal.aborted) return
        setRows(data)
        if (!version) {
          try {
            const raw = sessionStorage.getItem(key)
            sessionStorage.removeItem(key)
            if (raw) {
              const saved = JSON.parse(raw)
              if (
                saved.time > Date.now() - 3600000 &&
                typeof saved.filters.q === 'string' &&
                Object.keys(labels).includes(saved.filters.tab)
              ) {
                set(saved.filters)
                requestAnimationFrame(() => {
                  if (!ctl.signal.aborted) window.scrollTo(0, saved.y)
                })
              }
            }
          } catch {}
        }
      })
      .catch(() => {
        if (!ctl.signal.aborted) fail(true)
      })
    return () => ctl.abort()
  }, [owner, version, key])
  function remember() {
    try {
      sessionStorage.setItem(key, JSON.stringify({ time: Date.now(), filters, y: window.scrollY }))
    } catch {}
  }
  function change(values: Partial<typeof initial>) {
    set({ ...filters, limit: 12, ...values })
    tell('')
  }
  const data = useMemo(() => inventory(rows || [], filters), [rows, filters])
  const categories = useMemo(() => groups(rows || []), [rows])
  const group = categories.find((g) => g.key === filters.category)
  function reload() {
    open('')
    tell('')
    retry((n) => n + 1)
  }
  const add = (
    <Link className="iv-red" onClick={remember} href="/products/new?from=inventory">
      <Plus size={17} />
      Добавить
    </Link>
  )
  return (
    <main className="iv">
      <div className="iv-title">
        <button
          aria-label="Назад"
          onClick={() => (history.length > 1 ? router.back() : router.replace('/profile/' + owner))}
        >
          <ArrowLeft size={19} />
        </button>
        <h1>Мои товары</h1>
        {!edit && add}
      </div>
      {failed ? (
        <section role="alert">
          Не удалось загрузить товары.<button onClick={reload}>Повторить</button>
        </section>
      ) : !rows ? (
        <section role="status">Загрузка ассортимента…</section>
      ) : !rows.length ? (
        <section className="iv-empty">
          <Package size={36} />
          <h2>Здесь будут ваши товары</h2>
          <p>Нажмите «Добавить», чтобы разместить первый товар.</p>
        </section>
      ) : (
        <>
          <section className="iv-controls">
            <fieldset disabled={!!edit}>
              <label className="iv-search">
                <Search size={19} />
                <input
                  aria-label="Найти товар"
                  type="search"
                  placeholder="Поиск по названию"
                  maxLength={100}
                  value={filters.q}
                  onChange={(e) => change({ q: e.target.value })}
                />
              </label>
              <div className="iv-tabs">
                {(Object.keys(labels) as Status[])
                  .filter((t) => t !== 'hidden' || data.counts.hidden || filters.tab === t)
                  .map((t) => (
                    <button key={t} aria-pressed={t === filters.tab} onClick={() => change({ tab: t })}>
                      {labels[t]} <b>{data.counts[t]}</b>
                    </button>
                  ))}
              </div>
              <div className="iv-pair">
                <div className="iv-category">
                  {group && <ProductFilterIcon category={group} size={16} />}
                  <select
                    aria-label="Категория"
                    value={filters.category}
                    onChange={(e) => change({ category: e.target.value })}
                  >
                    <option value="">Все категории</option>
                    {filters.category && !group && (
                      <option value={filters.category}>Категория удалена</option>
                    )}
                    {categories.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.name} · {g.count}
                      </option>
                    ))}
                  </select>
                </div>
                <select
                  aria-label="Сортировка"
                  value={filters.sort}
                  onChange={(e) => change({ sort: e.target.value })}
                >
                  <option value="new">Сначала новые</option>
                  <option value="asc">Сначала дешевле</option>
                  <option value="desc">Сначала дороже</option>
                  <option value="stock">Меньше остаток</option>
                  <option value="name">По названию</option>
                </select>
              </div>
            </fieldset>
          </section>
          <div className="iv-summary">
            <b role="status">
              Найдено {data.total} из {rows.length}
            </b>
            <button disabled={!!edit} onClick={() => change(initial)}>
              Сбросить
            </button>
          </div>
          {notice && (
            <p className="iv-notice" role="status">
              {notice}
            </p>
          )}
          {!data.total && (
            <section className="iv-empty">
              <h2>Нет совпадений</h2>
              <button onClick={() => change(initial)}>Показать все товары</button>
            </section>
          )}
          {data.visible.map((item) => {
            const state = status(item)
            return (
              <article key={item.id}>
                <div className="iv-head">
                  <Photo item={item} />
                  <div>
                    <small>{groupOf(item).name}</small>
                    <h2>{item.name}</h2>
                    <strong>{cardPrice(item.price)}</strong>
                  </div>
                </div>
                <div className="iv-meta">
                  <span data-stock={state}>
                    {state === 'live'
                      ? 'В продаже'
                      : state === 'empty'
                        ? 'Закончился'
                        : state === 'hidden'
                          ? 'Скрыт'
                          : 'Снят с продажи'}
                  </span>
                  <span>
                    {item.stock_count == null
                      ? 'Остаток не указан'
                      : 'Остаток · ' + item.stock_count + ' шт.'}
                  </span>
                </div>
                {edit === item.id ? (
                  <Quick
                    item={item}
                    owner={owner}
                    cancel={() => open('')}
                    reload={reload}
                    saved={(updated) => {
                      const changed = rows.map((x) => (x.id === updated.id ? updated : x))
                      setRows(changed)
                      open('')
                      tell(
                        'Изменения сохранены · ' +
                          updated.name +
                          (filters.tab !== 'all' && filters.tab !== status(updated)
                            ? '. Товар больше не входит в эту выборку.'
                            : ''),
                      )
                    }}
                  />
                ) : (
                  <div className="iv-actions" style={edit ? { visibility: 'hidden' } : undefined}>
                    <button
                      onClick={() => {
                        open(item.id)
                        tell('')
                      }}
                    >
                      Цена и остаток
                    </button>
                    <Link onClick={remember} href={'/products/' + item.id + '/edit?from=inventory'}>
                      <Pencil size={15} />
                      Изменить
                    </Link>
                    <Link onClick={remember} href={'/products/' + item.id}>
                      Открыть
                    </Link>
                  </div>
                )}
              </article>
            )
          })}
          {!edit && data.total > filters.limit && (
            <button className="iv-more" onClick={() => set({ ...filters, limit: filters.limit + 12 })}>
              Показать ещё · {Math.min(12, data.total - filters.limit)}
            </button>
          )}
        </>
      )}
    </main>
  )
}
