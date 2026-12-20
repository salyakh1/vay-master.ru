import Link from 'next/link'
import {Package} from '@/components/icons'
export function InquiryLink({path,label}:{path:string;label:string}){
  return <Link href={path} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 my-1 max-w-full">
    <Package size={18} className="shrink-0 text-brand-accent"/>
    <span className="min-w-0 text-xs leading-5 text-slate-800 [overflow-wrap:anywhere]">
      {label && <span className="block font-semibold">{label}</span>}
      <span className="text-brand-accent">Открыть товар · {path.slice(-8)}</span>
    </span>
  </Link>
}
