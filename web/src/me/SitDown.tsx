import { Printer } from 'lucide-react'
import type { MemberRecord } from '@shared/recordContracts'
import { gradeWords, Insignia } from '../art/Insignia'
import { day, unitName } from '../lib'
import { CREDO } from '../words'

const REVIEW = new Set(['leadershipExpectations', 'uniformWear', 'activeParticipation', 'cadetOath', 'leadershipFeedback'])

export function SitDownButton({ self }: { self: boolean }) {
  return <button type="button" className="btn quiet noprint" onClick={() => window.print()}><Printer size={20} aria-hidden />{self ? 'Print my one-page plan' : 'Print a sit-down sheet'}</button>
}

/** One page to talk over at a meeting. Only appears on paper. */
export function SitDown({ r }: { r: MemberRecord }) {
  const n = r.cadet?.next
  const todo = n ? n.requirements.filter(q => !q.done && !REVIEW.has(q.key)).map(q => q.label) : r.nextUp.map(u => `${u.title}. ${u.detail}`)
  const box = (t: string) => <li key={t}><i />{t}</li>
  return (
    <div className="paper" aria-hidden>
      <header><Insignia grade={r.member.grade} /><div><h1>{gradeWords(r.member.grade)} {r.member.first} {r.member.last}</h1><p>{r.member.unit && unitName(r.member.unit.name)}. Records from {day(r.asOf, 'long')}.</p></div></header>
      {n && <h2>Next: {n.name}{n.newGrade && `, ${gradeWords(n.grade)}`}{n.timeOn && (n.timeMet ? '. Time in grade is met' : `. Time in grade is met ${day(n.timeOn, 'long')}`)}</h2>}
      <section><h3>To do</h3><ul>{todo.length ? todo.map(box) : <li>Nothing left. Ready for review.</li>}</ul></section>
      {n && <section><h3>Leaders confirm at the review</h3><ul>{n.requirements.filter(q => REVIEW.has(q.key)).map(q => <li key={q.key}><i>{q.done ? '✓' : ''}</i>{q.label}</li>)}</ul></section>}
      <section className="cols"><div><h3>Dates to watch</h3><ul>{[...(r.cadet?.fitness.validUntil ? [{ key: 'hfz', label: 'Fitness credit', until: r.cadet.fitness.validUntil }] : []), ...r.currency.filter(c => c.until)].map(c => <li key={c.key}>{c.label}: {day(c.until)}</li>)}</ul></div>
        <div><h3>Emergency services in training</h3><ul>{r.es.training.length ? r.es.training.slice(0, 5).map(t => <li key={t.achvId}>{t.name}, {t.done} of {t.total}</li>) : <li>None right now</li>}</ul></div></section>
      <section><h3>What we agreed</h3><hr /><hr /><hr /><hr /></section>
      <footer>{CREDO}</footer>
    </div>
  )
}
