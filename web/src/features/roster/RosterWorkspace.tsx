import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react'
import clsx from 'clsx'
import { Button } from '../../components/ui'

export function ProgramHeader({ eyebrow, title, children, actions }: { eyebrow: string; title: string; children: ReactNode; actions?: ReactNode }) {
  return <header className="flex flex-wrap items-end justify-between gap-5 pb-1">
    <div><p className="kicker mb-2 text-symbol">{eyebrow}</p><h1 className="font-display text-[40px] font-semibold leading-none tracking-tight text-ink sm:text-[52px]">{title}</h1><p className="mt-3 max-w-[65ch] text-[15px] leading-relaxed text-ink2">{children}</p></div>
    {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
  </header>
}

export function ProgramOverview({ total, noun, scope, children, testid }: { total: ReactNode; noun: string; scope: string; children: ReactNode; testid: string }) {
  return <section aria-label="Program overview" className="grid overflow-hidden rounded-2xl border border-hairline bg-paper lg:grid-cols-[240px_minmax(0,1fr)]" data-testid={testid}>
    <div className="flex items-center justify-between gap-5 bg-symbol px-5 py-4 text-paper lg:flex-col lg:items-start lg:justify-center lg:py-6">
      <div className="flex items-baseline gap-3 lg:block"><span className="tnum font-display text-[44px] font-medium leading-none tracking-tight lg:text-[64px]">{total}</span><span className="font-display text-xl font-medium lg:mt-1 lg:block">{noun}</span></div>
      <p className="max-w-[22ch] text-right text-xs leading-relaxed text-paper/80 lg:text-left">{scope}</p>
    </div>
    <div className="min-w-0 px-4 py-4 sm:px-6">{children}</div>
  </section>
}

export function WorkView({ active, count, children, onClick, testid, title }: { active: boolean; count: number | string; children: ReactNode; onClick: () => void; testid?: string; title?: string }) {
  return <button type="button" onClick={onClick} aria-pressed={active} data-testid={testid} title={title} className={clsx('flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors', active ? 'border-symbol bg-symbol text-paper' : 'border-hairline bg-paper text-ink2 hover:border-symbol hover:text-symbol')}>
    {children}<span className={clsx('tnum rounded px-1.5 py-0.5 text-xs', active ? 'bg-paper/15 text-paper' : 'bg-sunken text-ink')}>{count}</span>
  </button>
}

export function RosterTools({ view, onViewChange, filtersOpen, onFiltersToggle, filterCount, search, children }: { view: string; onViewChange: (view: string) => void; filtersOpen: boolean; onFiltersToggle: () => void; filterCount: number; search?: ReactNode; children: ReactNode }) {
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      {search}
      <div className="order-3 flex min-h-11 w-full rounded-lg sm:order-none sm:w-auto border border-hairline bg-paper p-1" role="group" aria-label="Member display">
        {[{id:'cards',label:'Progress cards',Icon:LayoutGrid},{id:'roster',label:'Detailed roster',Icon:List}].map(({id,label,Icon})=><button key={id} type="button" aria-pressed={view===id} onClick={()=>onViewChange(id)} className={clsx('flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md sm:flex-none sm:whitespace-nowrap px-3 text-sm font-medium',view===id?'bg-sunken text-symbol':'text-ink2 hover:text-ink')}><Icon className="h-4 w-4" aria-hidden />{label}</button>)}
      </div>
      <Button variant="secondary" onClick={onFiltersToggle} aria-expanded={filtersOpen}><SlidersHorizontal className="h-4 w-4" aria-hidden />Filters{filterCount>0&&<span className="tnum rounded bg-symbol px-1.5 text-xs text-paper">{filterCount}</span>}</Button>
    </div>
    {children}
  </div>
}

export function CardDirectory<T>({ rows, rowKey, render, resetKey, empty }: { rows: readonly T[]; rowKey: (row:T)=>string|number; render:(row:T)=>ReactNode; resetKey:string; empty:ReactNode }) {
  const [page,setPage]=useState(1)
  const directoryRef=useRef<HTMLDivElement>(null)
  const goToPage=(next:number)=>{setPage(next); directoryRef.current?.scrollIntoView?.({block:"start"}); directoryRef.current?.focus({preventScroll:true})}
  const size=18
  const pages=Math.max(1,Math.ceil(rows.length/size))
  const current=Math.min(page,pages)
  useEffect(()=>setPage(1),[resetKey])
  if(rows.length===0)return <>{empty}</>
  return <div ref={directoryRef} tabIndex={-1} aria-label="Member progress cards" className="scroll-mt-20 space-y-5 outline-none">
    <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 2xl:grid-cols-3">{rows.slice((current-1)*size,current*size).map(row=><div key={rowKey(row)} className="min-w-0">{render(row)}</div>)}</div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
      <p className="tnum text-sm text-ink2" role="status">Showing {(current-1)*size+1}–{Math.min(current*size,rows.length)} of {rows.length} members</p>
      {pages>1&&<div className="flex items-center gap-3"><Button variant="secondary" disabled={current===1} onClick={()=>goToPage(current-1)} aria-label="Previous member page"><ChevronLeft className="h-4 w-4" aria-hidden /></Button><span className="tnum text-sm">{current} / {pages}</span><Button variant="secondary" disabled={current===pages} onClick={()=>goToPage(current+1)} aria-label="Next member page"><ChevronRight className="h-4 w-4" aria-hidden /></Button></div>}
    </div>
  </div>
}

export function ActiveFilters({items,onReset}:{items:{label:string;remove:()=>void}[];onReset:()=>void}) {
  if(!items.length)return null
  return <div className="flex flex-wrap items-center gap-2" aria-label="Active filters"><span className="text-xs text-ink2">Showing</span>{items.map((item,index)=><button type="button" key={`${item.label}-${index}`} onClick={item.remove} aria-label={`Remove ${item.label} filter`} className="flex min-h-11 items-center gap-2 rounded-lg border border-hairline bg-paper px-3 text-xs text-ink"><span>{item.label}</span><X className="h-3.5 w-3.5 text-ink2" aria-hidden /></button>)}<button type="button" onClick={onReset} className="min-h-11 px-2 text-xs font-medium text-symbol hover:underline">Clear all</button></div>
}
