import { useEffect, useRef, type MouseEvent } from 'react'

type Position = { url:string; y:number; count:number }
export function useCatalogReturn(count:number, busy:boolean, more:boolean, load:()=>void) {
  const pending = useRef<Position | undefined>()
  useEffect(()=>{
    pending.current = window.history.state?.vmCatalogReturn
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
    })
    return ()=>cancelAnimationFrame(frame)
  },[count,busy,more,load])
  return (e:MouseEvent<HTMLElement>)=>{
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    const link=(e.target as Element).closest('a')
    if (!link || !/^\/(products|profile)\/[^/]+$/.test(link.pathname)) return
    history.replaceState({...history.state,vmCatalogReturn:{url:location.href,y:window.scrollY,count}},'')
  }
}
