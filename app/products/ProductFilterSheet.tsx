'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Check, ChevronDown, MapPin, Search, X } from '@/components/icons'
import ProductFilterIcon from '@/components/catalog/ProductFilterIcon'
import { PRODUCT_CATEGORY_SECTIONS, supabase, type ProductCategory, type ProductSubcategory } from '@/lib/supabase'
import { loadCatalog } from '@/lib/product-catalog-query'
import { clearProductFilters, filterKey, money, pickCategory, priceIssue, productCount, productSorts,
  toggleSub, type Point, type ProductFilters, type ProductSort } from '@/lib/product-filters'

const RadiusPicker = dynamic(() => import('@/components/RadiusPickerModal'), { ssr: false })
const norm = (s: string) => s.trim().toLowerCase().replace(/ё/g, 'е')
type Props = {
  applied: ProductFilters
  center: Point | null
  query: string
  categories: ProductCategory[]
  subs: ProductSubcategory[]
  catalogState: 'loading' | 'ready' | 'error'
  retry: () => void
  close: (next?: ProductFilters, point?: Point) => void
}

export default function ProductFilterSheet({ applied, center, query, categories, subs, catalogState, retry, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<'filters' | 'categories' | 'subs'>('filters')
  const [draft, set] = useState(applied)
  const [custom, setCustom] = useState<Point>()
  const origin = custom ?? center
  const [map, openMap] = useState(false)
  const [term, search] = useState('')
  const [preview, setPreview] = useState<{ key: string; n: number | null }>()
  const invalid = priceIssue(draft)
  const needPoint = !!draft.radius && !origin
  const key = filterKey(draft, query, origin)
  const parent = draft.category || subs.find(s => s.id === draft.subs[0])?.category_id
  const cat = categories.find(c => c.id === parent)
  const chosen = subs.filter(s => draft.subs.includes(s.id))
  const match = norm(term)
  const listed = subs.filter(s => s.category_id === parent && norm(s.name).includes(match))
  const go = (next: typeof step) => {
    setStep(next)
    search('')
    body.current?.scrollTo(0, 0)
  }
  useEffect(() => {
    const el = dialog.current!
    const before = document.body.style.overflow
    el.showModal()
    document.body.style.overflow = 'hidden'
    return () => { el.close(); document.body.style.overflow = before }
  }, [])
  useEffect(() => {
    if (!map) document.body.style.overflow = 'hidden'
  }, [map])
  useEffect(() => {
    if (invalid || needPoint) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const data = await loadCatalog(supabase, {
          filters: draft, q: query, origin, offset: 0, limit: 1, countOnly: true, signal: controller.signal,
        })
        if (!controller.signal.aborted) setPreview({ key, n: data.total })
      } catch {
        if (!controller.signal.aborted) setPreview({ key, n: null })
      }
    }, 320)
    return () => { clearTimeout(timer); controller.abort() }
  }, [draft, key, query, invalid, needPoint, origin])
  const apply = () => {
    if (invalid || needPoint) { go('filters'); return }
    close({ ...draft, min: money(draft.min), max: money(draft.max), city: draft.city.trim() },
      draft.radius ? custom : undefined)
  }
  const count = preview?.key === key ? preview.n : undefined
  const title = step === 'filters' ? 'Фильтры' : step === 'categories' ? 'Категории' : 'Подкатегории'
  const chips = (choices: ProductSubcategory[]) => choices.map(s => (
    <button type="button" className="pf-tag" key={s.id} onClick={() => set(toggleSub(draft, s.id))}
      aria-label={'Убрать ' + s.name}>{s.name} <X size={14} /></button>
  ))

  return (
    <dialog ref={dialog} className="pf-modal" aria-labelledby="pf-title"
      onKeyDown={e => { if (map && e.key === 'Escape') e.preventDefault() }}
      onCancel={e => { e.preventDefault(); if (map) openMap(false); else close() }}
      onClick={e => { if (e.target === dialog.current && !map) close() }}>
      <div className="pf-card">
        <header>
          {step === 'filters' ? <button type="button" aria-label="Закрыть" onClick={() => close()}><X size={21} /></button>
            : <button type="button" aria-label="Назад" onClick={() => go(step === 'subs' ? 'categories' : 'filters')}>←</button>}
          <h2 id="pf-title">{title}</h2>
          <button type="button" onClick={() => { set(clearProductFilters()); setCustom(undefined); go('filters') }}>Сбросить</button>
        </header>

        <div ref={body} className="pf-body">
          {step === 'filters' ? <>
            <section>
              <h3>Категория</h3>
              <button className="pf-row" type="button" onClick={() => go('categories')}>
                <ProductFilterIcon category={cat} size={23} />
                <span>{cat?.name || (draft.category ? 'Выбранная категория' : 'Все категории')}</span>
                <ChevronDown size={17} className="-rotate-90" />
              </button>
              {cat && <button type="button" className="pf-link" onClick={() => go('subs')}>
                {draft.subs.length ? 'Изменить подкатегории' : 'Выбрать подкатегории'}</button>}
              {!!chosen.length && <div className="pf-wrap">{chips(chosen)}</div>}
              {catalogState === 'error' && <button type="button" className="pf-link" onClick={retry}>Не удалось загрузить категории. Повторить</button>}
            </section>
            <section>
              <h3>Цена, ₽</h3>
              <div className="pf-prices">{(['min','max'] as const).map(k =>
                <label key={k}>{k === 'min' ? 'От' : 'До'}
                  <input inputMode="decimal" autoComplete="off" maxLength={16} value={draft[k]} placeholder={k === 'min' ? '0' : 'Любая'}
                    aria-invalid={!!invalid} onChange={e => set({ ...draft, [k]: e.target.value })} />
                </label>)}</div>
              {invalid && <p className="pf-warning" role="alert">{invalid}</p>}
            </section>
            <section>
              <h3>Где искать</h3>
              <div className="pf-field">
                <MapPin size={18} />
                <input aria-label="Город продавца" placeholder="Город или адрес магазина" value={draft.city}
                  maxLength={80} onChange={e => set({ ...draft, city: e.target.value })} />
                {draft.city && <button type="button" aria-label="Очистить город" onClick={() => set({ ...draft, city: '' })}><X size={16} /></button>}
              </div>
              <div className="pf-between"><b>Радиус</b><button className="pf-link" type="button" onClick={() => openMap(true)}>
                {origin ? 'Изменить на карте' : 'Выбрать на карте'}</button></div>
              <div className="pf-wrap pf-distances">
                {[0,5,10,25,50,100,...(draft.radius && ![5,10,25,50,100].includes(draft.radius) ? [draft.radius] : [])].map(km =>
                  <button type="button" key={km} aria-pressed={(draft.radius || 0) === km}
                    onClick={() => set({ ...draft, radius: km })}>{km ? km + ' км' : 'Везде'}</button>)}
              </div>
              {!!draft.radius && <p className={needPoint ? 'pf-warning' : 'pf-help'}>{needPoint
                ? 'Нет геопозиции. Выберите точку на карте или нажмите «Везде».'
                : 'Только магазины с координатами в заданном радиусе.' + (draft.city.trim() ? ' Город тоже учитывается.' : '')}</p>}
            </section>
            <section>
              <h3>Сортировка</h3>
              <div className="pf-stack">{(Object.keys(productSorts) as ProductSort[]).map(sort =>
                <button type="button" key={sort} aria-pressed={draft.sort === sort} onClick={() => set({ ...draft, sort })}>
                  {productSorts[sort]}{sort === draft.sort && <Check size={18} />}</button>)}</div>
            </section>
          </> : <>
            <div className="pf-field"><Search size={18} />
              <input type="search" aria-label="Поиск по списку" placeholder={step === 'subs' ? 'Найти подкатегорию' : 'Категория или подкатегория'}
                value={term} onChange={e => search(e.target.value)} /></div>
            {catalogState === 'loading' ? <p className="pf-help">Загружаем категории…</p> :
              catalogState === 'error' ? <button type="button" className="pf-link" onClick={retry}>Ошибка загрузки. Повторить</button> :
              step === 'categories' ? <>
                <button className="pf-row" type="button" aria-pressed={!draft.category && !draft.subs.length}
                  onClick={() => { set(pickCategory(draft, '')); go('filters') }}>Все категории</button>
                {PRODUCT_CATEGORY_SECTIONS.map(section => {
                  const rows = categories.filter(c => c.section === section.id && (norm(c.name).includes(match) ||
                    subs.some(s => s.category_id === c.id && norm(s.name).includes(match))))
                  if (!rows.length) return null
                  return <section key={section.id} className="pf-group">
                    <h3>{section.label}</h3>
                    <div className="pf-cats">{rows.map(c =>
                      <button key={c.id} type="button" aria-pressed={draft.category === c.id}
                        onClick={() => { set(pickCategory({ ...draft, category: parent || '' }, c.id)); go('subs'); if (!norm(c.name).includes(match)) search(term) }}>
                        <ProductFilterIcon category={c} size={32} /><span>{c.name}</span>
                      </button>)}</div>
                  </section>
                })}
                {!categories.some(c => norm(c.name).includes(match)) && !subs.some(s => norm(s.name).includes(match)) &&
                  <p className="pf-help">Совпадений нет. Измените запрос.</p>}
              </> : <>
                <button className="pf-row" type="button" aria-pressed={!draft.subs.length}
                  onClick={() => set({ ...draft, subs: [] })}>
                  <ProductFilterIcon category={cat} /><span>Вся категория · {cat?.name}</span>
                  {!draft.subs.length && <Check size={17} />}</button>
                <div className="pf-between"><b>Выбрано {draft.subs.length}</b>
                  <button type="button" className="pf-link" onClick={() => go('filters')}>К остальным фильтрам</button></div>
                <div className="pf-subs">{listed.map(s =>
                  <button type="button" key={s.id} aria-pressed={draft.subs.includes(s.id)} onClick={() => set(toggleSub(draft, s.id))}>
                    <ProductFilterIcon category={cat} subcategory={s} /><span>{s.name}</span>
                    {draft.subs.includes(s.id) && <Check size={15} />}
                  </button>)}</div>
                {!listed.length && <p className="pf-help">{term ? 'Совпадений нет. Измените запрос.' : 'Можно выбрать всю категорию.'}</p>}
              </>}
          </>}
        </div>

        <footer>
          <button type="button" className="pf-cancel" onClick={() => close()}>Отмена</button>
          <button type="button" className="pf-apply" disabled={step === 'filters' && !!(invalid || needPoint)}
            onClick={apply}>{invalid || needPoint ? 'Уточнить фильтры' : count == null ? 'Применить' :
              count ? 'Показать ' + productCount(count) : 'Применить · 0 товаров'}</button>
        </footer>
        {map && <RadiusPicker isOpen currentRadiusKm={draft.radius || 50} lat={origin?.lat} lng={origin?.lng}
          onClose={() => openMap(false)} onSelect={(radius, point) => { set({ ...draft, radius }); if (point) setCustom(point) }} />}
      </div>
    </dialog>
  )
}
