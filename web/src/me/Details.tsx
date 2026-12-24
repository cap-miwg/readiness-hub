import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import type { MemberAchievementDetailResponse, MemberEsTreeResponse, MemberLevelDetailResponse } from '@shared/contracts'
import { apiFetch } from '../api/client'
import { day } from '../lib'

function Sheet({ title, sub, onClose, children }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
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
