import type { BoardMember } from '@shared/boardContracts'
import { count, plural } from '../lib'
import { cap, reqWord } from '../words'

export type CadetRow = BoardMember & { cadet: NonNullable<BoardMember['cadet']> }
export type SeniorRow = BoardMember & { senior: NonNullable<BoardMember['senior']> }
export const cadetsOf = (m: readonly BoardMember[]): CadetRow[] => m.filter((x): x is CadetRow => x.cadet !== undefined)
export const seniorsOf = (m: readonly BoardMember[]): SeniorRow[] => m.filter((x): x is SeniorRow => x.senior !== undefined)

export const isReady = (c: CadetRow): boolean => c.cadet.step < 21 && c.cadet.todo.length === 0 && c.cadet.timeMet
/** Done with everything but the calendar. */
export const isWaiting = (c: CadetRow): boolean => c.cadet.step < 21 && c.cadet.todo.length === 0 && !c.cadet.timeMet
/** One requirement away, with the time in grade already served. */
export const oneAway = (c: CadetRow): boolean => c.cadet.todo.length === 1 && c.cadet.timeMet

/** Everything for the next grade is done except one level, or one part of one. */
export const oneLevelAway = (s: SeniorRow): boolean => s.senior.open.length === 1 && s.senior.open[0] === 'level' && s.senior.missing.length === 1

export interface Need { key: string; label: string; offer: string; all: CadetRow[]; last: CadetRow[] }

/** Every open requirement, most useful first: what would promote the most cadets, then what the most cadets need. */
export function needsOf(cadets: readonly CadetRow[]): Need[] {
  const m = new Map<string, Need>()
  for (const c of cadets) for (const key of c.cadet.todo) {
    const w = reqWord(key)
    // Exams for different milestones share a bar label; the offer keeps them apart.
    const n = m.get(w.offer) ?? { key, label: cap(w.offer.replace(/^(a|an|the) /, '')), offer: w.offer, all: [], last: [] }
    n.all.push(c)
    if (oneAway(c)) n.last.push(c)
    m.set(w.offer, n)
  }
  return [...m.values()].sort((a, b) => b.last.length - a.last.length || b.all.length - a.all.length)
}

export interface Insight { title: string; detail: string }

/** The one sentence a commander would want first. */
export function unitInsight(members: readonly BoardMember[], label: string): Insight {
  if (members.length === 0) return { title: `No one is listed in ${label}`, detail: 'If that’s wrong, the unit’s roster in eServices is the place to check.' }
  const cadets = cadetsOf(members), seniors = seniorsOf(members)
  const ready = cadets.filter(isReady), best = needsOf(cadets).find(n => n.last.length > 0)
  if (best && best.last.length >= Math.max(1, ready.length)) {
    const n = best.last.length
    return { title: `${cap(best.offer)} would put ${n === 1 ? 'one cadet' : `${count(n).toLowerCase()} cadets`} up for promotion`, detail: ready.length > 0 ? `${count(ready.length)} more ${ready.length === 1 ? 'is' : 'are'} ready now.` : 'It’s the last thing standing between them and the next step.' }
  }
  if (ready.length > 0) return { title: `${count(ready.length)} ${ready.length === 1 ? 'cadet is' : 'cadets are'} ready to go up for promotion`, detail: 'Their work is done and they have the time in grade.' }
  const up = seniors.filter(s => s.senior.eligible)
  if (up.length > 0) return { title: `${count(up.length)} senior ${up.length === 1 ? 'member meets' : 'members meet'} every promotion requirement`, detail: 'Their commander starts the promotion.' }
  const due = members.filter(m => m.due.length > 0)
  if (due.length > 0) return { title: `${plural(due.length, 'member')} ${due.length === 1 ? 'has' : 'have'} something to renew`, detail: 'Memberships, Cadet Protection and qualifications.' }
  return { title: `Everyone in ${label} is current`, detail: 'Nothing on record needs attention.' }
}
