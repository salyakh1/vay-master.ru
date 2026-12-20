import { useEffect, useRef, type MouseEvent } from 'react'

type Position = { url:string; y:number; count:number }
const inputs = ['wheel','touchstart','keydown','pointerdown'] as const

function settle(y:number) {
  if (Math.abs(window.scrollY-y) < 2) return
  const observer=new ResizeObserver(()=>{
    window.scrollTo({top:y,behavior:'instant'})
    if (Math.abs(window.scrollY-y) < 2) stop()
  })
  const timer=setTimeout(()=>stop(),4000)
  function stop() {
    observer.disconnect()
    clearTimeout(timer)
    for (const type of inputs) window.removeEventListener(type,stop)
  }
  for (const type of inputs) window.addEventListener(type,stop,{passive:true})
  observer.observe(document.body)
  return stop
}

export function useCatalogReturn(count:number, busy:boolean, more:boolean, load:()=>void) {
  const pending = useRef<Position | undefined>()
  const stop = useRef<() => void>()
  useEffect(()=>{
    pending.current = window.history.state?.vmCatalogReturn
    return ()=>stop.current?.()
  },[])
  useEffect(()=>{
    const p = pending.current
    if (!p || busy) return
    if (p.url !== location.href) { pending.current=undefined; return }
    if (count < p.count && more) { load();return }
    const frame=requestAnimationFrame(()=>{
      pending.current=undefined
      const state={...history.state}
      delete state.vmCatalogReturn
      history.replaceState(state,'')
      window.scrollTo({top:p.y,behavior:'instant'})
      stop.current=settle(p.y)
    })
    return ()=>cancelAnimationFrame(frame)
  },[count,busy,more,load])
  return (e:MouseEvent<HTMLElement>)=>{
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    const link=(e.target as Element).closest('a')
    if (!link || link.origin!==location.origin || !/^\/(?:products\/[^/]+|profile\/[^/]+|search|orders(?:\/new)?)$/.test(link.pathname)) return
    history.replaceState({...history.state,vmCatalogReturn:{url:location.href,y:window.scrollY,count}},'')
  }
}
