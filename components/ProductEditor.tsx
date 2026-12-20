'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import {
  supabase,
  PRODUCT_CATEGORY_SECTIONS,
  type Product,
  type ProductCategory,
  type ProductSubcategory,
} from '@/lib/supabase'
import { checkPair, maxPhotos, parseProduct, reorder, uploadPhotos, type Photo } from '@/lib/product-editor'
import { ArrowLeft, Camera, Plus, Trash2, ChevronLeft, ChevronRight, Star } from '@/components/icons'
import Navbar from '@/components/Navbar'
import ProductFilterIcon from '@/components/catalog/ProductFilterIcon'
import './product-editor.css'

type Source = { item?: Product; cats: ProductCategory[]; subs: ProductSubcategory[] }
async function allRows(table: string) {
  const rows = []
  for (;;) {
    const { data, error, count } = await supabase
      .from(table)
      .select('*', { count: 'exact' })
      .order('name')
      .order('id')
      .range(rows.length, rows.length + 499)
    if (error || !data || count == null || (!data.length && rows.length < count))
      throw new Error('Не удалось получить каталог')
    rows.push(...data)
    if (rows.length >= count) return rows
  }
}
export default function ProductEditor({ productId }: { productId?: string }) {
  const { user, loading } = useAuth()
  const router = useRouter()
  useEffect(() => {
    if (!loading && user?.role !== 'seller') router.replace('/products')
  }, [loading, user, router])
  if (loading || user?.role !== 'seller') return <p role="status">Проверяем доступ…</p>
  return (
    <>
      <Navbar />
      <Load key={user.id + ':' + productId} owner={user.id} id={productId} />
    </>
  )
}

function Load({ owner, id }: { owner: string; id?: string }) {
  const [source, set] = useState<Source>()
  const [error, fail] = useState('')
  const [version, retry] = useState(0)
  useEffect(() => {
    let closed = false
    fail('')
    async function load() {
      const [cats, subs, product] = await Promise.all([
        allRows('product_categories'),
        allRows('product_subcategories'),
        id ? supabase.from('products').select('*').eq('id', id).eq('seller_id', owner).maybeSingle() : null,
      ])
      if (id && (!product?.data || product.error))
        throw new Error('Товар не найден или недоступен для редактирования')
      if (!cats.length || !subs.length) throw new Error('Каталог пока недоступен')
      if (!closed) set({ cats, subs, item: product?.data })
    }
    load().catch((e) => {
      if (!closed) fail(e.message || 'Ошибка загрузки')
    })
    return () => {
      closed = true
    }
  }, [id, owner, version])
  return (
    <main className="pe">
      {source ? (
        <Editor owner={owner} {...source} />
      ) : error ? (
        <section role="alert">
          {error} <button onClick={() => retry((x) => x + 1)}>Повторить</button>
        </section>
      ) : (
        <p role="status">Загружаем форму…</p>
      )}
    </main>
  )
}

const formats: Record<string, string> = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }
function Editor({ item, cats, subs, owner }: Source & { owner: string }) {
  const router = useRouter()
  const [draft, update] = useState({
    name: item?.name || '',
    description: item?.description || '',
    price: String(item?.price ?? '').replace('.', ','),
    category_id: item?.category_id || '',
    subcategory_id: item?.subcategory_id || '',
    in_stock: item?.in_stock ?? true,
    stock_count: String(item?.stock_count ?? ''),
  })
  const original = () => (item?.images || []).map((url, i) => ({ key: 'old-' + i, url, src: url }))
  const [photos, set] = useState<Photo[]>(original)
  const [active, pick] = useState(0)
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [dirty, mark] = useState(false)
  const [warning, warn] = useState('')
  const urls = useRef(new Set<string>())
  const draftId = useRef('')
  const input = useRef<HTMLInputElement>(null)
  const current = photos[active]
  const category = cats.find((c) => c.id === draft.category_id)
  const options = subs.filter((s) => s.category_id === category?.id)
  const sub = options.find((s) => s.id === draft.subcategory_id)
  const missing = photos.filter((p) => p.failed).length
  useEffect(() => {
    const list = urls.current
    return () => list.forEach((src) => URL.revokeObjectURL(src))
  }, [])
  useEffect(() => {
    if (!dirty) return
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [dirty])
  function change(next: Partial<typeof draft>) {
    mark(true)
    fail('')
    update({ ...draft, ...next })
  }
  function replace(next: Photo[], index: number) {
    mark(true)
    fail('')
    warn('')
    for (const p of photos)
      if (p.file && !next.includes(p)) {
        URL.revokeObjectURL(p.src)
        urls.current.delete(p.src)
      }
    set(next)
    pick(Math.max(0, Math.min(next.length - 1, index)))
  }
  function add(files: File[]) {
    const next = [...photos]
    const skipped = new Set<string>()
    for (const file of files) {
      if (next.length >= maxPhotos) {
        skipped.add('Можно добавить до 10 фото.')
        break
      }
      if (!file.size || !formats[file.type]) {
        skipped.add('Выберите JPG, PNG или WebP.')
        continue
      }
      if (
        next.some(
          (p) =>
            p.file?.name === file.name &&
            p.file.size === file.size &&
            p.file.lastModified === file.lastModified,
        )
      ) {
        skipped.add('Повторные файлы пропущены.')
        continue
      }
      const src = URL.createObjectURL(file)
      urls.current.add(src)
      next.push({ key: crypto.randomUUID(), src, file })
    }
    if (next.length > photos.length) replace(next, photos.length)
    warn(Array.from(skipped).join(' '))
  }
  function move(to: number) {
    replace(reorder(photos, active, to), to)
  }
  function destination(fallback:string) {
    return new URLSearchParams(window.location.search).get('from')==='inventory' ? '/products/manage?resume=1' : fallback
  }
  function cancel() {
    if (!dirty || confirm('Выйти без сохранения изменений?'))
      router.replace(destination(item ? '/products/' + item.id : '/profile/' + owner))
  }
  async function remove() {
    if (!item || busy || !confirm('Удалить товар «' + item.name + '»? Это действие нельзя отменить.')) return
    lock(true)
    try {
      const { error, count } = await supabase
        .from('products')
        .delete({ count: 'exact' })
        .eq('id', item.id)
        .eq('seller_id', owner)
      if (error || count !== 1) throw new Error()
      mark(false)
      router.replace(destination('/products'))
    } catch {
      fail('Удалить товар не удалось. Повторите попытку.')
      lock(false)
    }
  }
  async function save() {
    if (busy) return
    lock(true)
    fail('')
    try {
      const fields = parseProduct(draft)
      checkPair(fields.category_id, fields.subcategory_id, sub)
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session?.access_token || session.user.id !== owner)
        throw new Error('Сессия изменилась. Войдите в аккаунт продавца.')
      const bucket = supabase.storage.from('product-images')
      const next = await uploadPhotos(photos, async (file, key) => {
        const path = owner + '/' + key + '.' + formats[file.type]
        const { error } = await bucket.upload(path, file, { upsert: true, cacheControl: '3600' })
        if (error) throw error
        return bucket.getPublicUrl(path).data.publicUrl
      })
      set(next)
      const bad = next.findIndex((p) => !p.url)
      if (bad >= 0) {
        pick(bad)
        throw new Error(
          'Не все фото загружены. Повторите загрузку или уберите отмеченные снимки. Товар не сохранён.',
        )
      }
      if (!draftId.current) draftId.current = crypto.randomUUID()
      const res = await fetch('/api/products', {
        method: item ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({
          ...fields,
          images: next.map((p) => p.url),
          ...(item ? { id: item.id } : { draft_id: draftId.current }),
        }),
      })
      const result = await res.json()
      if (!res.ok || !result.id) throw new Error(result.error || 'Не удалось сохранить товар')
      mark(false)
      if (result.repeated)
        alert('Товар был создан ранее. Проверьте его данные и при необходимости внесите изменения.')
      router.replace(destination('/products/' + result.id))
    } catch (e) {
      lock(false)
      fail(
        e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)
          ? e.message
          : 'Не удалось подтвердить сохранение. Проверьте сеть и повторите попытку.',
      )
    }
  }
  const sections = [
    ...PRODUCT_CATEGORY_SECTIONS.map((s) => ({ ...s, list: cats.filter((c) => c.section === s.id) })),
    {
      id: 'other',
      label: 'Другие разделы',
      list: cats.filter((c) => !PRODUCT_CATEGORY_SECTIONS.some((s) => s.id === c.section)),
    },
  ]
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      noValidate
    >
      <fieldset disabled={busy}>
        <div className="pe-title">
          <button type="button" aria-label="Назад" onClick={cancel}>
            <ArrowLeft size={20} />
          </button>
          <h1>{item ? 'Редактирование товара' : 'Новый товар'}</h1>
        </div>
        <section>
          <div className="pe-row">
            <h2>Фотографии</h2>
            <span>{photos.length} / 10</span>
          </div>
          <input
            type="file"
            hidden
            ref={input}
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              add(Array.from(e.target.files || []))
              e.target.value = ''
            }}
          />
          {current ? (
            <>
              <div className="pe-main">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={current.src} alt={'Фото ' + (active + 1)} />
                <b>{active === 0 ? 'Обложка' : 'Фото ' + (active + 1)}</b>
                {current.failed && <strong>Ошибка загрузки</strong>}
              </div>
              <div className="pe-rail">
                {photos.map((photo, i) => (
                  <button
                    type="button"
                    key={photo.key}
                    aria-pressed={active === i}
                    aria-label={'Фото ' + (i + 1)}
                    onClick={() => pick(i)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.src} alt="" />
                    {photo.failed && <b>!</b>}
                  </button>
                ))}
                {photos.length < 10 && (
                  <button type="button" aria-label="Добавить фото" onClick={() => input.current?.click()}>
                    <Plus size={20} />
                  </button>
                )}
              </div>
              <div className="pe-tools">
                <button type="button" disabled={!active} aria-label="Левее" onClick={() => move(active - 1)}>
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  disabled={active === photos.length - 1}
                  aria-label="Правее"
                  onClick={() => move(active + 1)}
                >
                  <ChevronRight size={18} />
                </button>
                <button type="button" disabled={!active} onClick={() => move(0)}>
                  <Star size={15} />
                  На обложку
                </button>
                <button
                  type="button"
                  aria-label="Убрать фото"
                  onClick={() =>
                    replace(
                      photos.filter((p) => p !== current),
                      active,
                    )
                  }
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </>
          ) : (
            <button className="pe-add" type="button" onClick={() => input.current?.click()}>
              <Camera size={28} />
              Добавить фотографии<small>JPG, PNG или WebP · до 10 фото</small>
            </button>
          )}
          {warning && <p role="alert">{warning}</p>}
          {!!item && (
            <button className="pe-undo" type="button" onClick={() => replace(original(), 0)}>
              Восстановить исходные фото
            </button>
          )}
        </section>
        <section>
          <h2>О товаре</h2>
          <label>
            Название
            <input
              required
              placeholder="Например, дрель-шуруповёрт 18 В"
              value={draft.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </label>
          <label>
            Категория
            <select
              required
              value={category?.id || ''}
              onChange={(e) => change({ category_id: e.target.value, subcategory_id: '' })}
            >
              <option value="">Выберите категорию</option>
              {sections
                .filter((g) => g.list.length)
                .map((g) => (
                  <optgroup label={g.label} key={g.id}>
                    {g.list.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
            </select>
          </label>
          <label>
            Подкатегория
            <select
              required
              disabled={!category}
              value={sub?.id || ''}
              onChange={(e) => change({ subcategory_id: e.target.value })}
            >
              <option value="">
                {!category
                  ? 'Сначала выберите категорию'
                  : options.length
                    ? 'Выберите подкатегорию'
                    : 'Нет доступных подкатегорий'}
              </option>
              {options.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {category && (
            <p className="pe-path">
              <ProductFilterIcon category={category} subcategory={sub} size={20} />
              {category.name}
              {sub ? ' / ' + sub.name : ''}
            </p>
          )}
          <label>
            Описание
            <textarea
              required
              rows={4}
              placeholder="Характеристики, размеры и комплектация"
              value={draft.description}
              onChange={(e) => change({ description: e.target.value })}
            />
          </label>
        </section>
        <section>
          <h2>Цена и наличие</h2>
          <div className="pe-pair">
            <label>
              Цена, ₽
              <input
                inputMode="decimal"
                required
                placeholder="от 1 ₽"
                value={draft.price}
                onChange={(e) => change({ price: e.target.value })}
              />
            </label>
            <label>
              Остаток, шт.
              <input
                inputMode="numeric"
                placeholder="Не указан"
                value={draft.stock_count}
                onChange={(e) => change({ stock_count: e.target.value })}
              />
            </label>
          </div>
          <label className="pe-switch">
            <input
              type="checkbox"
              checked={draft.in_stock}
              onChange={(e) => change({ in_stock: e.target.checked })}
            />
            В продаже
          </label>
          <p>
            {!draft.in_stock
              ? 'Товар снят с продажи.'
              : draft.stock_count.trim() !== '' && Number(draft.stock_count) === 0
                ? 'Остаток равен нулю. Товар скрыт из каталога.'
                : 'Если точное количество неизвестно, оставьте остаток пустым.'}
          </p>
        </section>
        {error && (
          <p className="pe-error" role="alert">
            {error}
          </p>
        )}
        {!!missing && (
          <button
            className="pe-undo"
            type="button"
            onClick={() =>
              replace(
                photos.filter((p) => !p.failed),
                0,
              )
            }
          >
            Убрать незагруженные фото ({missing})
          </button>
        )}
        <button className="pe-save" type="submit">
          {busy
            ? 'Сохраняем…'
            : missing
              ? 'Повторить загрузку и сохранить'
              : item
                ? 'Сохранить изменения'
                : 'Создать товар'}
        </button>
        <button type="button" className="pe-cancel" onClick={cancel}>
          Отмена
        </button>
        {item && (
          <button className="pe-delete" type="button" onClick={remove}>
            <Trash2 size={16} />
            Удалить товар
          </button>
        )}
      </fieldset>
    </form>
  )
}
