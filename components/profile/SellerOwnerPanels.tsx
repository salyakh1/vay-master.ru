'use client'

import {useEffect, useState, type ComponentProps} from 'react'
import Link from 'next/link'
import {supabase, type User} from '@/lib/supabase'
import {entryKey, feedbackIndex, feedbackDetails, feedbackPage, type Filter, type Detail} from '@/lib/owner-feedback'
import {Clock,MapPin,Truck,Pencil} from '@/components/icons'
import {OwnerSection} from './OwnerProfileTab'
import {Star} from '@/components/icons'
import ReviewForm from '@/components/ReviewForm'
import ReviewCard from '@/components/ReviewCard'
import ReviewReplyForm from '@/components/ReviewReplyForm'
import './seller-owner.css'

export function useSellerFeedback(owner?:string) {
  const [index,setIndex]=useState<Awaited<ReturnType<typeof feedbackIndex>>>()
  const [version,refresh]=useState(0)
  const [failed,fail]=useState(false)
  useEffect(()=>{
    if (!owner) return
    const controller=new AbortController()
    fail(false)
    setIndex(undefined)
    feedbackIndex(supabase,owner,controller.signal).then(result=>{
      if (!controller.signal.aborted) setIndex(result)
    }).catch(()=>{if (!controller.signal.aborted) fail(true)})
    return ()=>controller.abort()
  },[owner,version])
  return {index,failed,reload:()=>refresh(x=>x+1)}
}

export function StoreInfo({profile,onMap,visitor=false}:{visitor?:boolean;profile:User;onMap:()=>void}) {
  const [open,setOpen]=useState(false)
  const description=profile.description?.trim()||''
  const address=profile.store_address?.trim() || profile.city?.trim()
  const canMap=profile.seller_lat!=null && profile.seller_lng!=null
  const delivery=profile.delivery_available ? profile.delivery_zones?.trim() || 'Есть доставка' :
    profile.delivery_available===false ? 'Нет доставки' : 'Не указана'
  return <OwnerSection id="info" title="О магазине" action={!visitor && <Link className="vm-link" href="/settings?open=profile"><Pencil size={14}/>Изменить</Link>}>
    {description ? <p className="vm-copy">{open || description.length<=150 ? description : description.slice(0,150)+'…'}</p> :
      visitor ? null : <Link className="so-help" href="/settings?open=profile">Добавить описание магазина</Link>}
    {description.length>150 && <button className="vm-link" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Свернуть':'Читать полностью'}</button>}
    <dl className="so-info">
      <div><dt><MapPin size={16}/>Адрес</dt><dd>{address || 'Не указан'}
        {canMap && <button type="button" onClick={onMap}>На карте</button>}</dd></div>
      <div><dt><Clock size={16}/>График</dt><dd>{profile.work_hours?.trim() || 'Не указан'}</dd></div>
      <div><dt><Truck size={16}/>Доставка</dt><dd>{delivery}</dd></div>
    </dl>
    {!visitor && <Link href="/settings?open=store" className="so-address">{profile.store_address?'Изменить адрес':'Указать адрес магазина'}</Link>}
  </OwnerSection>
}

const tabs={all:'Все',seller:'Магазин',product:'Товары'}
type FeedbackProps = {
  model: ReturnType<typeof useSellerFeedback>
  user:User|null
  storeId?:string
  canReview?:boolean
  remove:(id:string,kind:'seller'|'product')=>Promise<boolean>
}
export function StoreFeedback({model,user,remove,storeId,canReview}:FeedbackProps) {
  const sellerId=storeId || user?.id || ''
  const [form,edit]=useState<Detail|'new'|null>(null)
  const {index,failed,reload}=model
  const [expanded,expand]=useState(false)
  const [filter,choose]=useState<Filter>('all')
  const [rows,setRows]=useState<Detail[]>([])
  const [offset,advance]=useState(0)
  const [loading,busy]=useState(true)
  const [error,fail]=useState(false)
  const [reply,respond]=useState('')
  const [retry,repeat]=useState(0)
  const total=index?.counts.all
  const count=index?.counts[filter] ?? 0
  const reset=(next:Filter,visible:boolean)=>{
    choose(next);expand(visible);advance(0);respond('');setRows([]);busy(true);fail(false)
  }
  const refresh=()=>{reset('all',expanded);reload()}
  useEffect(()=>{
    if (!index) return
    const controller=new AbortController()
    const page=feedbackPage(index.list,filter,offset,expanded?5:1)
    busy(true);fail(false)
    feedbackDetails(supabase,sellerId,page,controller.signal).then(items=>{
      if (controller.signal.aborted) return
      setRows(old=>[...old.slice(0,offset),...items,...old.slice(offset+items.length)])
    }).catch(()=>{if (!controller.signal.aborted) fail(true)})
      .finally(()=>{if (!controller.signal.aborted) busy(false)})
    return ()=>controller.abort()
  },[index,filter,expanded,offset,sellerId,retry])

  return <div id="reviews"><OwnerSection title="Отзывы" count={total} action={total ?
    <button type="button" className="vm-link" aria-expanded={expanded} onClick={()=>reset('all',!expanded)}>{expanded?'Свернуть':'Все отзывы'}</button>:null}>
    {storeId && user && (form ?
      <ReviewForm key={form==='new'?'new':entryKey(form)} currentUserId={user.id}
        targetId={form!=='new' && form.kind==='product' ? form.product!.id : sellerId}
        targetType={form==='new'?'seller':form.kind} sellerId={sellerId}
        existingReview={form==='new'?undefined:form}
        onCancel={()=>edit(null)} onSuccess={()=>{edit(null);refresh()}}/> :
      canReview && <button className="vm-link" onClick={()=>edit('new')}>Оставить отзыв о магазине</button>)}
    {failed ? <button className="vm-link" onClick={refresh}>Не удалось получить оценки. Повторить</button> :
      total===0 ? <p className="so-muted">Пока нет отзывов о магазине и товарах.</p> : <>
      {expanded && index && <div className="so-tabs" role="group" aria-label="Тип отзыва">
        {(Object.keys(tabs) as Filter[]).map(k=><button key={k} aria-pressed={filter===k}
          onClick={()=>{if (k!==filter) reset(k,true)}}>{tabs[k]} · {index.counts[k]}</button>)}
      </div>}
      {index && rows.map((item,position)=>{
        const key=entryKey(item)
        const label=item.kind==='seller'?'О магазине':item.product?.name || 'О товаре'
        return expanded ? <div className="so-review" key={key}>
          {item.kind==='product' && item.product?.id ? <Link href={'/products/'+item.product.id}>Товар · {label}</Link> : <strong>{label}</strong>}
          <ReviewCard review={item as unknown as ComponentProps<typeof ReviewCard>['review']} reviewType={item.kind}
            currentUser={user} onReply={!storeId?()=>respond(reply===key?'':key):undefined}
            onEdit={storeId && user && (item.kind==='seller'||item.product?.id) ? ()=>{
              edit(item);document.getElementById('reviews')?.scrollIntoView()
            }:undefined}
            onDelete={async()=>{if (await remove(item.id,item.kind)) refresh()}}/>
          {!storeId && user && reply===key && <ReviewReplyForm reviewId={item.id} reviewType={item.kind} currentUserId={user.id}
            onCancel={()=>respond('')} onSuccess={()=>{respond('');advance(Math.floor(position/5)*5);repeat(x=>x+1)}}/>}
        </div> : <button key={key} className="vm-review-peek so-preview" onClick={()=>reset('all',true)}>
          <span className="so-by"><strong>{item.reviewer?.full_name || 'Клиент'}</strong><span aria-label={item.rating+" из 5"}>{[1,2,3,4,5].map(x=><Star aria-hidden key={x} size={15} fill={x<=item.rating?"#d99112":"#e3e5e9"} color={x<=item.rating?"#d99112":"#e3e5e9"}/>)}</span></span>
          <span className="so-muted">{item.kind==='product'?'Товар · ':''}{label}</span>
          {item.comment && <span className="vm-snippet">{item.comment}</span>}
        </button>
      })}
      {error ? <button className="vm-link" onClick={offset ? ()=>repeat(x=>x+1) : refresh}>Не удалось загрузить отзывы. Повторить</button> :
       loading ? <p role="status" className="so-muted">Загрузка отзывов…</p> :
       !count ? <p className="so-muted">В этом разделе пока нет отзывов.</p> :
       expanded && rows.length<count && <button className="vm-link" onClick={()=>advance(rows.length)}>Показать ещё отзывы</button>}
    </>}
  </OwnerSection></div>
}
