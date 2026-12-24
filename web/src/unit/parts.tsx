import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { BoardMember } from '@shared/boardContracts'
import { Insignia } from '../art/Insignia'
import { day, plural } from '../lib'
import { ELEMENTS, reqWord } from '../words'
import type { CadetRow, Need } from './insight'

const ORDER = ['Col', 'Lt Col', 'Maj', 'Capt', '1st Lt', '2d Lt', 'SFO', 'TFO', 'FO', 'CMSgt', 'SMSgt', 'MSgt', 'TSgt', 'SSgt', 'SM'].map(g => g.toUpperCase())
export const byGrade = (a: BoardMember, b: BoardMember): number => {
  const r = (m: BoardMember) => (m.cadet ? 100 - m.cadet.step : (ORDER.indexOf(m.grade.toUpperCase()) + 1 || 50))
  return r(a) - r(b) || a.last.localeCompare(b.last)
}
/** "Gulley S." keeps brothers and sisters apart. */
export const shortName = (m: { first: string; last: string }): string => `${m.last} ${m.first[0] ?? ''}.`

export function Name({ m }: { m: BoardMember }) {
  return <Link className="chip" to={`/m/${m.capid}`}><Insignia grade={m.grade} />{shortName(m)}</Link>
}

/** A run of names that never floods the page. */
export function Names({ list, max = 14 }: { list: readonly BoardMember[]; max?: number }) {
  const [all, setAll] = useState(false)
  const shown = all ? list : list.slice(0, max)
  return <div className="names">{shown.map(m => <Name key={m.capid} m={m} />)}{!all && list.length > max && <button type="button" className="chip more" onClick={() => setAll(true)}>and {list.length - max} more</button>}</div>
}

export function NeedCard({ n }: { n: Need }) {
  const el = reqWord(n.key).element
  const { Icon } = ELEMENTS[el]
  const rest = n.all.filter(c => !n.last.includes(c))
  return (
    <li className={`need ${el}`}>
      <span className="badge" aria-hidden><Icon size={26} /></span>
      <div>
        <h3>{n.label}<span>{plural(n.all.length, 'cadet')}</span></h3>
        {n.last.length > 0 && <><p className="only">The last thing for {n.last.length === 1 ? 'one' : n.last.length}</p><Names list={n.last} /></>}
        {rest.length > 0 && <><p>{n.last.length > 0 ? 'Also on the list for' : 'On the list for'}</p><Names list={rest} max={n.last.length > 0 ? 8 : 14} /></>}
      </div>
    </li>
  )
}

/** Strength over two years. Two lines, named at their ends. */
export function Strength({ data }: { data: readonly { month: string; senior: number; cadet: number }[] }) {
  const [at, setAt] = useState<number | null>(null)
  if (data.length < 3) return <p className="empty">Not enough membership history on record yet.</p>
  const W = 640, H = 250, L = 40, R = 104, T = 18, B = 34
  const max = Math.max(...data.map(d => Math.max(d.senior, d.cadet)))
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 250, 500].find(s => max / s <= 4) ?? 1000
  const top = Math.ceil(max / step) * step || 1
  const x = (i: number) => L + (i / (data.length - 1)) * (W - L - R), y = (v: number) => T + (1 - v / top) * (H - T - B)
  const path = (k: 'senior' | 'cadet') => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d[k]).toFixed(1)}`).join('')
  const end = data[data.length - 1]!
  const label = (m: string) => { const [yr, mo] = m.split('-'); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(mo) - 1]} ${yr}` }
  // Keep the two end labels from landing on each other.
  let ys = y(end.senior), yc = y(end.cadet)
  if (Math.abs(ys - yc) < 24) { const mid = (ys + yc) / 2, up = ys <= yc ? 1 : -1; ys = mid - 12 * up; yc = mid + 12 * up }
  const d = at === null ? null : data[at]!
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Membership from ${label(data[0]!.month)} to ${label(end.month)}: seniors ${data[0]!.senior} to ${end.senior}, cadets ${data[0]!.cadet} to ${end.cadet}`}
        onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(data.length - 1, Math.round((((e.clientX - r.left) / r.width) * W - L) / ((W - L - R) / (data.length - 1)))))) }} onPointerLeave={() => setAt(null)}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => <g key={i}><path d={`M${L} ${y(i * step)}H${W - R}`} className="grid" /><text x={L - 9} y={y(i * step) + 5} textAnchor="end">{i * step}</text></g>)}
        {[0, Math.floor((data.length - 1) / 2), data.length - 1].map(i => <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}>{label(data[i]!.month)}</text>)}
        {at !== null && <path d={`M${x(at)} ${T}V${H - B}`} className="cross" />}
        <path d={path('senior')} className="l-senior" /><path d={path('cadet')} className="l-cadet" />
        {[at ?? data.length - 1].map(i => <g key={i}><circle cx={x(i)} cy={y(data[i]!.senior)} r="5" className="d-senior" /><circle cx={x(i)} cy={y(data[i]!.cadet)} r="5" className="d-cadet" /></g>)}
        <text x={W - R + 12} y={ys + 6} className="end">{end.senior} seniors</text><text x={W - R + 12} y={yc + 6} className="end">{end.cadet} cadets</text>
      </svg>
      <figcaption aria-live="polite">{d ? <><b>{label(d.month)}</b> <i className="k senior" /> {d.senior} seniors <i className="k cadet" /> {d.cadet} cadets</> : <><i className="k senior" /> Seniors <i className="k cadet" /> Cadets</>}</figcaption>
    </figure>
  )
}

/** Requirement bar for a roster row: no words, the row says them. */
export function MiniBar({ c }: { c: CadetRow['cadet'] }) {
  return <span className="mini" role="img" aria-label={`${c.done} of ${c.total} done`}>{Array.from({ length: c.total }, (_, i) => <i key={i} className={i < c.done ? 'on' : undefined} />)}</span>
}

export function dueWords(m: BoardMember): { text: string; bad: boolean }[] {
  return m.due.map(d => ({
    text: d.state === 'missing' ? `${d.label}: not on record` : d.state === 'overdue' ? `${d.label} ran out ${day(d.until)}` : d.state === 'check' ? `${d.label} came due ${day(d.until)}` : `${d.label} due ${day(d.until)}`,
    bad: d.state === 'overdue' || d.state === 'missing',
  }))
}

export function Tile({ to, children }: { to: string; children: ReactNode }) { return <Link className="tile" to={to}>{children}</Link> }
