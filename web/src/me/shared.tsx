import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Check, CircleDashed, Clock } from 'lucide-react'
import type { CurrencyItem, MemberRecord } from '@shared/recordContracts'
import { day, span, unitName } from '../lib'
import { EsDetail } from './Details'

export function Section({ title, lead, tone, children, id }: { title: string; lead?: ReactNode; tone?: 'tint'; children: ReactNode; id?: string }) {
  return (
    <section className={tone ? `band ${tone}` : 'band'} id={id}>
      <div className="wrap">
        <h2>{title}</h2>
        {lead && <p className="lead">{lead}</p>}
        {children}
      </div>
    </section>
  )
}

/** Shown whenever the extract is more than a few days old, so nobody argues with a stale record. */
export function RecordDate({ asOf, brief }: { asOf: string | null; brief?: boolean }) {
  if (!asOf) return null
  const [y, m, d] = asOf.split('-').map(Number)
  const age = Math.floor((Date.now() - new Date(y!, m! - 1, d!).getTime()) / 86_400_000)
  if (brief) return age > 4 ? <p className="asof brief">Records from {day(asOf, 'long')}</p> : null
  return <p className={age > 4 ? 'asof old' : 'asof'}>{age > 4 ? `From CAPWATCH on ${day(asOf, 'long')}. Anything entered in eServices since then isn’t here yet.` : `From CAPWATCH, ${day(asOf, 'long')}`}</p>
}

const STATE = {
  good: { word: 'Current', Icon: Check }, soon: { word: 'Due soon', Icon: Clock }, check: { word: 'Check eServices', Icon: Clock }, overdue: { word: 'Overdue', Icon: AlertTriangle },
  missing: { word: 'Not on record', Icon: AlertTriangle }, open: { word: 'Open to you now', Icon: CircleDashed },
} as const

/** Time left on everything that runs out, drawn like fuel gauges. */
export function Gauges({ items }: { items: readonly CurrencyItem[] }) {
  return (
    <ul className="gauges">
      {items.map(c => {
        const { word, Icon } = STATE[c.state]
        const pct = c.daysLeft === null || !c.windowDays ? 0 : Math.max(0, Math.min(100, (c.daysLeft / c.windowDays) * 100))
        return (
          <li key={c.key} className={`gauge ${c.state}`}>
            <div className="g-top"><strong>{c.key.startsWith('es-') && c.note ? c.note : c.label}</strong><span className="state"><Icon size={18} aria-hidden />{c.word ?? word}</span></div>
            <div className="tank" aria-hidden><i style={{ width: `${pct}%` }} /></div>
            <div className="g-sub">
              <span>{c.until ? `${c.state === 'check' ? 'Came due' : c.daysLeft! < 0 ? 'Ran out' : c.firstTime ? 'First course due by' : 'Good through'} ${day(c.until)}` : c.note}</span>
              <span>{c.until && c.daysLeft! >= 0 && `${span(c.daysLeft!)} left`}</span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** "Marked present at 8 of 9 logged meetings" */
export function turnoutWords(r: MemberRecord): string {
  return r.turnout ? `Marked present at ${r.turnout.present} of the ${r.turnout.logged} meetings logged in the 90 days before ${day(r.asOf, 'long')}.` : ''
}

export function UnitLink({ r }: { r: MemberRecord }) {
  return r.member.unit && <span><Link to={`/unit/${r.member.unit.orgid}`}>{unitName(r.member.unit.name)}</Link></span>
}
export function Who({ r }: { r: MemberRecord }) {
  return <p className="who">{r.member.grade} {r.member.first} {r.member.last}{r.member.unit && <span><Link to={`/unit/${r.member.unit.orgid}`}>{unitName(r.member.unit.name)}</Link>{r.duties[0] && `, ${r.duties[0].title}`}</span>}</p>
}

export function EmergencyServices({ r }: { r: MemberRecord }) {
  const { es } = r
  const cadet = r.member.kind === 'cadet'
  const [look, setLook] = useState<number | null>(null)
  if (es.held.length + es.training.length + es.expired.length + es.open.length === 0) {
    return <p className="empty">No emergency services qualifications yet. General Emergency Services (GES) is where everyone starts{cadet ? ', and cadets can earn it' : ''}.</p>
  }
  return (
    <div className="es">
      {es.training.length > 0 && (
        <div>
          <h3>In training</h3>
          <ul className="trainees">
            {es.training.map(t => {
              const full = t.total > 0 && t.done === t.total
              return (
                <li key={t.achvId} className={full ? 'full' : undefined}>
                  <div className="t-top"><strong><button type="button" onClick={() => setLook(t.achvId)}>{t.name}</button></strong><span>{t.done} of {t.total}</span></div>
                  <div className="tasks" aria-hidden>{Array.from({ length: t.total }, (_, i) => <i key={i} className={i < t.done ? 'on' : undefined} />)}</div>
                  <p>{full ? 'Every task shows as signed. Check Ops Quals for what it’s waiting on.' : t.nextTask ? `Next: ${t.nextTask.trim().replace(/^Complete Task /, '')}` : null}</p>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <div>
        <h3>Qualified</h3>
        {es.held.length + es.expired.length === 0 && <p>Nothing yet. General Emergency Services (GES) is where everyone starts.</p>}
        <ul className="quals">
          {es.held.map(q => <li key={q.achvId}><b>{q.code || q.name}</b>{q.code && <span>{q.name}</span>}<em>{q.until ? `to ${day(q.until)}` : 'no expiration'}</em></li>)}
          {es.expired.map(q => <li key={q.achvId} className="out"><b>{q.code || q.name}</b>{q.code && <span>{q.name}</span>}<em>{!q.until ? 'expired' : r.asOf && q.until >= r.asOf ? `came due ${day(q.until)}, check eServices` : `expired ${day(q.until)}`}</em></li>)}
        </ul>
      </div>
      {es.open.length > 0 && (
        <div className="es-open">
          <h3>Could start next</h3>
          <p>Prerequisites are on record for these. Tap one to see its tasks.</p>
          <div className="names">{es.open.slice(0, 10).map(q => <button key={q.achvId} type="button" className="chip" onClick={() => setLook(q.achvId)}><b>{q.code}</b>{q.name}</button>)}</div>
        </div>
      )}
      {look !== null && <EsDetail capid={r.member.capid} id={look} onClose={() => setLook(null)} />}
    </div>
  )
}
