import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, ExternalLink, Printer, X } from 'lucide-react'
import type { SeniorPath } from '@shared/recordContracts'
import type { MemberAchievementDetailResponse, MemberEsTreeResponse, MemberLevelDetailResponse } from '@shared/contracts'
import { apiFetch } from '../api/client'
import { day, monthYear, plural } from '../lib'

export function Sheet({ title, sub, onClose, children }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <dialog className="sheet wide" ref={d => { if (d && !d.open) d.showModal() }} onClose={onClose} aria-labelledby="dt-h" onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
      <div className="row between"><h2 id="dt-h">{title}</h2><button type="button" className="icon-btn dark" onClick={onClose} aria-label="Close"><X size={28} aria-hidden /></button></div>
      {sub && <p className="lead">{sub}</p>}
      {children}
    </dialog>
  )
}
function Tasks({ list }: { list: { id: number; name: string; done: boolean; note?: string | null }[] }) {
  return <ul className="checks">{list.map(t => <li key={t.id} className={t.done ? 'on' : undefined}><i aria-hidden>{t.done && <Check size={17} strokeWidth={3.5} />}</i><span>{t.name}<span className="vh">{t.done ? ', done' : ', not done'}</span>{t.note && <em>{t.note}</em>}</span></li>)}</ul>
}
const wait = (q: { isPending: boolean; isError: boolean }) => q.isPending ? <p role="status">Looking that up…</p> : q.isError ? <p role="alert">That didn’t load. Close this and try again.</p> : null

/** Level II is two parts in eServices; everyone calls it one level. */
export function LevelDetail({ capid, level, onClose }: { capid: number; level: string; onClose: () => void }) {
  const ids = level === 'L2' ? ['L2P1', 'L2P2'] : [level]
  const q = useQuery<MemberLevelDetailResponse[]>({ queryKey: ['level', capid, level], queryFn: () => Promise.all(ids.map(id => apiFetch<MemberLevelDetailResponse>(`/api/members/${capid}/level/${id}`))) })
  const legacy = q.data?.some(p => p.legacy && p.status === 'completed')
  return (
    <Sheet title={`Level ${level.slice(1)}`} onClose={onClose} sub={legacy ? 'Completed under the earlier program, so not every task below will be checked.' : level === 'L2' ? 'Members follow one of several paths through Level 2, so nobody needs every group below.' : undefined}>
      {wait(q)}
      {q.data?.map(p => p.groups.map((g, i) => (
        <section key={`${p.levelId}${i}`}><h3>{g.groupName.replace(/^Level \d( Part \d)?\s*[-:]?\s*/i, '') || `Group ${i + 1}`}<span>{g.completedCount} of {g.required} needed</span></h3>
          <Tasks list={g.tasks.map(t => ({ id: t.taskId, name: t.taskName.replace(/^\d+\s+/, ''), done: t.completed }))} /></section>)))}
    </Sheet>
  )
}

export function EsDetail({ capid, id, onClose }: { capid: number; id: number; onClose: () => void }) {
  const q = useQuery<MemberEsTreeResponse>({ queryKey: ['es', capid, id], queryFn: () => apiFetch(`/api/members/${capid}/es/${id}/tree`) })
  return (
    <Sheet title={q.data?.name.replace(/^\S+ - /, '') ?? 'Qualification'} onClose={onClose} sub={q.data && (q.data.reasons.length === 0 ? 'Prerequisites are on record.' : `Prerequisites still needed: ${q.data.reasons.join('; ')}.`)}>
      {wait(q)}
      {q.data?.steps.map(s => <section key={s.stepId}><h3>{s.stepName}<span>{s.tasks.filter(t => t.completed).length} of {s.tasks.length}</span></h3><Tasks list={s.tasks.map(t => ({ id: t.taskId, name: t.taskName.trim(), done: t.completed, note: t.completed ? day(t.completedDate) : null }))} /></section>)}
    </Sheet>
  )
}

export function AchievementDetail({ capid, id, onClose }: { capid: number; id: number; onClose: () => void }) {
  const q = useQuery<MemberAchievementDetailResponse & { plain?: { key: string; label: string; done: boolean; note: string | null }[] }>({ queryKey: ['achv', capid, id], queryFn: () => apiFetch(`/api/record/${capid}/step/${id}`) })
  return (
    <Sheet title={q.data?.name ?? 'Step'} onClose={onClose} sub={q.data && (q.data.approved ? 'Earned. Older steps may show gaps where the requirement changed or wasn’t recorded.' : 'What this step asks for.')}>
      {wait(q)}
      {q.data?.plain && <Tasks list={q.data.plain.map((r, i) => ({ id: i, name: r.label, done: r.done, note: r.note }))} />}
    </Sheet>
  )
}

export type Track = SeniorPath['tracks'][number]
export const RUNG = { TECHNICIAN: 'Technician', SENIOR: 'Senior', MASTER: 'Master' } as const
const edition = (t: Track) => `${t.guide!.number}, ${/^\d{4}-\d{2}$/.test(t.guide!.date) ? monthYear(`${t.guide!.date}-01`) : monthYear(t.guide!.date)}`
const noteOf = (c: NonNullable<Track['next']>['checks'][number]) => c.kind === 'months' && !c.done ? `${c.have === 0 ? 'No matching job on record now' : `${plural(c.have!, 'month')} on record`}. Earlier jobs aren’t in the file.` : c.on ? day(c.on) : null

/** One rating at a time: what the record proves, what a mentor confirms, and what to be able to explain. */
export function TrackDetail({ t, onClose }: { t: Track; onClose: () => void }) {
  const n = t.next
  const done = n?.checks.filter(c => c.done).length ?? 0
  return (
    <Sheet title={n ? `${t.name}: ${RUNG[n.to]} rating` : t.name} onClose={onClose} sub={!t.guide ? 'CAP has no current study guide for this track, so ask a mentor what the next rating takes.' : !n ? 'The Master rating is the top of this track.' : n.ready ? 'Everything eServices keeps for this rating is done. Go over the rest with a mentor, then ask the commander to award it.' : 'Work through this with a mentor who holds the rating.'}>
      {t.guide && <div className="row"><a className="btn quiet" href={t.guide.url} target="_blank" rel="noreferrer"><ExternalLink size={19} aria-hidden />Open the guide</a>{n && <button type="button" className="btn quiet" onClick={() => window.print()}><Printer size={19} aria-hidden />Print this checklist</button>}</div>}
      {n && n.checks.length > 0 && <section><h3>On record<span>{done} of {n.checks.length}</span></h3><Tasks list={n.checks.map((c, i) => ({ id: i, name: c.text, done: c.done, note: noteOf(c) }))} /></section>}
      {n && n.todo.length > 0 && <section><h3>With a mentor<span>{n.todo.length}</span></h3><p className="cap">eServices doesn’t keep these, so some may already be done.</p><ul className="checks ask">{n.todo.map(x => <li key={x}><i aria-hidden /><span>{x}</span></li>)}</ul></section>}
      {n && n.know.length > 0 && <section><h3>Be ready to explain</h3><ul className="topics">{n.know.map(x => <li key={x}>{x}</li>)}</ul></section>}
      {t.guide && <p className="cap">From {edition(t)}. The guide has the full wording.</p>}
    </Sheet>
  )
}

/** The same checklist on paper, with room for a mentor to sign. */
export function TrackPaper({ t, name }: { t: Track; name: string }) {
  const n = t.next
  if (!n || !t.guide) return null
  return (
    <div className="paper">
      <header><div><h1>{t.name}: {RUNG[n.to]} rating</h1><p>{name}. From {edition(t)}.</p></div></header>
      {n.checks.length > 0 && <><h3>On record</h3><ul>{n.checks.map(c => <li key={c.text}><i>{c.done ? '✓' : ''}</i><span>{c.text}{c.on && ` (${day(c.on)})`}</span></li>)}</ul></>}
      {n.todo.length > 0 && <><h3>With a mentor</h3><ul>{n.todo.map(x => <li key={x}><i /><span>{x}</span></li>)}</ul></>}
      {n.know.length > 0 && <><h3>Be ready to explain</h3><ul>{n.know.map(x => <li key={x}><i /><span>{x}</span></li>)}</ul></>}
      <section className="cols sign"><div><hr /><p>Mentor, date</p></div><div><hr /><p>Commander, date</p></div></section>
      <footer>eServices is always the official record. The Hub makes it easier to read.</footer>
    </div>
  )
}
