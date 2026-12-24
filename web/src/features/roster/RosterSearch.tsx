import { useRef } from 'react'
import { Search, X } from 'lucide-react'

export function matchesMember(member: { nameFirst: string; nameLast: string; capid: number }, query: string): boolean {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const text = normalize(`${member.nameFirst} ${member.nameLast} ${member.capid}`)
  return normalize(query).split(/[\s,]+/).filter(Boolean).every(word => text.includes(word))
}

export default function RosterSearch({ query, onChange, count, total, compact = false }: {
  query: string; onChange: (value: string) => void; count: number; total: number; compact?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className={compact ? "min-w-0 flex-1 basis-40 sm:basis-64 print:hidden" : "flex flex-wrap items-center justify-between gap-3 print:hidden"}>
      <div className={compact ? "sr-only" : undefined}>
        <h2 className="font-display text-xl font-semibold text-ink">Member roster</h2>
        <p className="tnum mt-0.5 text-sm text-ink2" role="status">{query.trim() ? `${count} of ${total} members match your search` : `${count} members · select a name for their record`}</p>
      </div>
      <div className={compact ? "relative w-full" : "relative w-full sm:w-80"}>
        <Search aria-hidden className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-ink2" />
        <input ref={inputRef} type="search" aria-label="Find a member" placeholder="Find a name or CAPID" value={query} maxLength={200}
          onChange={event => onChange(event.target.value)}
          className="min-h-11 w-full rounded-md border border-hairline bg-paper py-2 pl-9 pr-12 text-sm text-ink [&::-webkit-search-cancel-button]:hidden" />
        {query !== '' && <button type="button" aria-label="Clear member search" onClick={() => { onChange(''); inputRef.current?.focus() }} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-ink2 hover:bg-sunken"><X className="h-4 w-4" aria-hidden /></button>}
      </div>
    </div>
  )
}
