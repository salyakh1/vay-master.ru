import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Search, Store, X } from '@/components/icons'
import ProductFilterIcon from '@/components/catalog/ProductFilterIcon'
import type { ProductCategory, ProductSubcategory, Product } from '@/lib/supabase'
import { hitHref, productKey, productQuery, type SearchHit } from '@/lib/product-search'
import {branchSuggestions,searchBranches} from '@/lib/product-taxonomy'
import './product-search.css'

type Props = {
  value: string
  change: (value: string) => void
  pick: (hit: SearchHit) => void
  categories: ProductCategory[]
  subs: ProductSubcategory[]
  products: Product[]
}

export default function ProductSearch({ value, change, pick, categories, subs, products }: Props) {
  const field = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const [expanded, expand] = useState(false)
  const [index, highlight] = useState(-1)
  const [retry, refresh] = useState(0)
  const [result, update] = useState<{ key: string; shops: SearchHit[]; error?: boolean }>()
  const key = productKey(value)
  const enabled = key.length >= 2
  useEffect(() => {
    if (!enabled) { update(undefined); return }
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/autocomplete?for=products&scope=shops&q=' + encodeURIComponent(key), {signal:ctrl.signal})
        if (!res.ok) throw new Error('shops')
        const data = await res.json()
        if (!ctrl.signal.aborted) update({ key, shops: data.suggestions.filter((s: SearchHit) => s.type === 'shop') })
      } catch {
        if (!ctrl.signal.aborted) update({ key, shops: [], error:true })
      }
    }, 300)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [enabled, key, retry])
  const shops = result?.key === key ? result.shops : []
  const section = (id?:string) => categories.find(c => c.id === id)
  const matches = (x:{name:string}) => productKey(x.name).includes(key)
  const sections: SearchHit[] = enabled ? [
    ...categories.filter(c=>searchBranches(key).length ? (c.slug==='auto-climate' && searchBranches(key).some(k=>k.startsWith('auto-climate-'))) : matches(c)).map(c => ({type:'category' as const, id:c.id, name:c.name})),
    ...branchSuggestions(key,subs,categories).map(s => ({type:'subcategory' as const, id:s.id, name:s.name,
      category_id:s.category_id, category_name:section(s.category_id)?.name})),
  ].sort((a,b) => Number(productKey(b.name) === key) - Number(productKey(a.name) === key)).slice(0,5) : []
  const goods: SearchHit[] = enabled ? products.filter(matches).slice(0,3).map(p => ({
    type:'product', id:p.id, name:p.name, category_id:p.category_id,
    category_name:[p.seller?.full_name, p.price.toLocaleString('ru-RU')+' ₽'].filter(Boolean).join(' · '),
  })) : []
  const hits = [...sections,...goods,...shops]
  const visible = enabled && expanded && hits.length > 0
  const active = visible ? hits[index] : undefined
  const identity = hits.map(h => h.type + h.id).join('|')
  useEffect(() => { highlight(-1) }, [identity, expanded])
  useEffect(() => {
    if (index >= 0) document.getElementById('vm-hit-'+index)?.scrollIntoView({block:'nearest'})
  }, [index])
  const close = () => { expand(false); highlight(-1) }
  useEffect(() => {
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close() }
    document.addEventListener('pointerdown',outside)
    return () => document.removeEventListener('pointerdown',outside)
  }, [])
  const label = (h: SearchHit) => {
    if (h.type === 'shop') return 'Магазин · ' + (h.city || 'Город не указан')
    if (h.type === 'product') return 'Товар · ' + h.category_name
    return h.type === 'subcategory' ? 'Подкатегория · ' + (h.category_name || 'Каталог') : 'Категория'
  }
  return <div className="vm-search" ref={root} onBlur={e=>{
    if (!e.currentTarget.contains(e.relatedTarget)) close()
  }}>
    <div className="vm-input">
      <Search size={18} />
      <input ref={field} role="combobox" aria-label="Поиск товаров и магазинов" aria-autocomplete="list"
        aria-expanded={visible} aria-controls={visible?'vm-matches':undefined}
        aria-activedescendant={active?'vm-hit-'+index:undefined}
        placeholder="Товары и магазины" autoComplete="off" enterKeyHint="search" maxLength={100}
        value={value} onChange={e=>{change(e.target.value);expand(true);highlight(-1)}}
        onFocus={()=>expand(true)} onClick={()=>expand(true)}
        onKeyDown={e=>{
          if (e.nativeEvent.isComposing) return
          if (e.key==='Escape') { close(); return }
          if (hits.length && (e.key==='ArrowDown'||e.key==='ArrowUp')) {
            e.preventDefault();expand(true)
            highlight(e.key==='ArrowDown'?(index+1)%hits.length:index<=0?hits.length-1:index-1)
          }
          if (e.key==='Enter') {
            e.preventDefault()
            if (active) document.getElementById('vm-hit-'+index)?.click()
            else { change(productQuery(value));close();field.current?.blur() }
          }
        }}/>
      {value && <button type="button" aria-label="Очистить запрос" onClick={()=>{change('');close();field.current?.focus()}}><X size={16}/></button>}
    </div>
    {visible && <div id="vm-matches" role="listbox" aria-label="Подсказки" className="vm-options">
      {hits.map((h,i)=>{
        const props = {id:'vm-hit-'+i,role:'option','aria-selected':index===i,tabIndex:-1,
          onMouseDown:(e:React.MouseEvent)=>e.preventDefault()}
        const body = <>{h.type==='shop'?<Store size={21}/>:<ProductFilterIcon size={21}
          category={section(h.category_id || h.id)} subcategory={h.type==='subcategory'?subs.find(s=>s.id===h.id):undefined}/>}
          <span><strong>{h.name}</strong><small>{label(h)}</small></span></>
        return hitHref(h) ? <Link key={h.type+h.id} {...props} href={hitHref(h)} prefetch={false}>{body}</Link>
          : <button key={h.type+h.id} {...props} type="button" onClick={()=>{close();pick(h);field.current?.blur()}}>{body}</button>
      })}
    </div>}
    {!expanded && !!shops.length && <div className="vm-shops">
      <b>Магазины по названию</b>
      {shops.map(h=><Link key={h.id} href={hitHref(h)} prefetch={false}><Store size={16}/><span>{h.name} · {h.city || 'Город не указан'}</span></Link>)}
    </div>}
    {enabled && result?.key===key && result.error && <button className="vm-retry" onClick={()=>{update(undefined);refresh(n=>n+1)}}>Магазины не загрузились. Повторить</button>}
  </div>
}
