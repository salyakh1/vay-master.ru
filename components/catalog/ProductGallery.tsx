'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ChevronLeft, ChevronRight, ShoppingBag, X } from '@/components/icons'
import { cardPhotos } from '@/lib/product-card'

export default function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const [bad, reject] = useState<string[]>([])
  const [chosen, choose] = useState('')
  const [zoom, setZoom] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const touch = useRef<{x:number;y:number} | null>(null)
  const swiped = useRef(false)
  const photos = cardPhotos(images).filter(url => !bad.includes(url))
  const index = Math.max(0, photos.indexOf(chosen))
  const source = photos[index]
  const move = (by:number) => {
    if (photos.length) choose(photos[(index + by + photos.length) % photos.length])
  }
  useEffect(() => {
    if (!zoom || !dialog.current) return
    const el = dialog.current
    const overflow = document.body.style.overflow
    el.showModal()
    document.body.style.overflow = 'hidden'
    return () => { el.close(); document.body.style.overflow = overflow }
  }, [zoom])
  const photo = (url:string, small=false) => (
    <Image key={url} src={url} alt={small ? '' : name} fill priority={!small}
      sizes={small ? '60px' : zoom ? '100vw' : '(max-width:512px) 100vw, 512px'}
      unoptimized={!url.startsWith('/') && !/^https:\/\/[a-z0-9.-]+\.supabase\.(co|in)\/storage\/v1\/object\/public\//i.test(url)}
      onError={() => reject(prev => prev.includes(url) ? prev : [...prev, url])}/>
  )
  const stage = (large:boolean) => (
    <div className="pd-stage" onTouchStart={e=>{
      swiped.current=false
      touch.current=e.touches.length===1 ? {x:e.touches[0].clientX,y:e.touches[0].clientY} : null
    }} onTouchCancel={()=>{touch.current=null}} onTouchEnd={e=>{
      const start=touch.current
      touch.current=null
      if (!start || !e.changedTouches.length) return
      const dx=e.changedTouches[0].clientX-start.x
      if (Math.abs(dx)>48 && Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-start.y)) {
        swiped.current=true
        move(dx<0?1:-1)
      }
    }}>
      {!source ? <div className="pd-missing"><ShoppingBag size={36}/>Нет фото</div> :
        large ? photo(source) :
        <button type="button" className="pd-expand" aria-label="Увеличить фото" onClick={e=>{
          if (!swiped.current || e.detail===0) setZoom(true)
          swiped.current=false
        }}>{photo(source)}</button>}
      {photos.length>1 && <>
        <button type="button" className="pd-arrow" aria-label="Предыдущее фото" onClick={()=>move(-1)}><ChevronLeft/></button>
        <button type="button" className="pd-arrow pd-next" aria-label="Следующее фото" onClick={()=>move(1)}><ChevronRight/></button>
        <span aria-live="polite">{index+1} / {photos.length}</span>
      </>}
    </div>
  )
  const thumbs = () => photos.length>1 && <div className="pd-thumbs">{photos.map((url,i)=>
    <button key={url} type="button" aria-label={'Фото '+(i+1)} aria-pressed={source===url}
      onClick={()=>choose(url)}>{photo(url,true)}</button>)}</div>
  return <div className="pd-gallery" onKeyDown={e=>{
    if (e.key==='ArrowRight'||e.key==='ArrowLeft') { e.preventDefault(); move(e.key==='ArrowRight'?1:-1) }
  }}>
    {stage(false)}{thumbs()}
    {zoom && <dialog ref={dialog} className="pd-viewer" aria-label="Просмотр фото"
      onCancel={e=>{e.preventDefault();setZoom(false)}}>
      <button className="pd-close" type="button" aria-label="Закрыть" onClick={()=>setZoom(false)}><X/></button>
      {stage(true)}{thumbs()}
    </dialog>}
  </div>
}
