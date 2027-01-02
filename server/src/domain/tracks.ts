/**
 * What the next rating in a specialty track asks for, checked against the record.
 *
 * The requirements come from CAP's own study guides (constants/specialtyTracks.json;
 * editions and page numbers are listed in docs/rules/TRACKS.md). eServices keeps
 * some of the proof: exams, courses, levels, awards, qualifications, and how long
 * a member has held a job they still hold. The rest is between the member and
 * their mentor, so it is listed and never marked as missing.
 */

import guides from './constants/specialtyTracks.json' with { type: 'json' }
import { isSameTrack, tracksForDuty } from './dutyTrack.js'
import type { TrackCheck, TrackGuide, TrackNext, TrackRating } from '../shared/trackContracts.js'

export type Rung = Exclude<TrackRating, 'NONE'>
const LADDER: readonly TrackRating[] = ['NONE', 'TECHNICIAN', 'SENIOR', 'MASTER']
const RUNG: Record<Rung, string> = { TECHNICIAN: 'Technician', SENIOR: 'Senior', MASTER: 'Master' }

type Check =
  | { type: 'exam' } | { type: 'rating' }
  | {
      type: 'months'; months: number; since: 'TECHNICIAN' | 'SENIOR' | null; scope: 'any' | 'group' | 'wing'
      /** Assistant time doesn't count. */
      primary?: boolean
      /** Any staff job counts, whatever its track. */
      anyDuty?: boolean
      /** Only these jobs count. */
      titles?: string[]
      /** The guide has another route the records can't show: count this one if proven, else leave it to the mentor. */
      either?: boolean
    }
  | { type: 'level'; level: number } | { type: 'award'; award: string } | { type: 'course'; name: string }
  /** `current` asks for a qualification held now; otherwise a lapsed one counts. */
  | { type: 'es'; name: string; ids: number[]; current?: boolean }
interface Item { section: 'serve' | 'do' | 'know'; text: string; page: number; check?: Check }
interface Guide { track: string; guide: TrackGuide; ratings: Record<Rung, Item[]> }
const GUIDES = guides as unknown as Guide[]

/** The part of "Technician Rating Exam: AE" after the colon. */
const EXAM: Readonly<Record<string, string>> = {
  AEROSPACE: 'AE', ADMINISTRATION: 'Administrative Officer', 'CADET PROGRAMS': 'Cadet Program', COMMUNICATIONS: 'Communications', 'EMERGENCY SERVICES': 'Emergency Services',
  HISTORIAN: 'Historian', 'INFORMATION TECHNOLOGY OFFICER': 'IT', LOGISTICS: 'Logistics', OPERATIONS: 'Ops Officer', PERSONNEL: 'Personnel Officer', 'PUBLIC AFFAIRS': 'Public Affairs Officer',
  SAFETY: 'Safety', 'STANDARDS AND EVALUATIONS': 'Stan/Eval',
}
export function examName(track: string, to: Rung): string | null {
  const t = track.trim().toUpperCase()
  if (t === 'FINANCE') return `Finance ${RUNG[to]} Specialty Track Test (202${to[0]})`
  // Only the first Historian exam is online.
  if (EXAM[t] === undefined || (t === 'HISTORIAN' && to !== 'TECHNICIAN')) return null
  return `${RUNG[to]} Rating Exam: ${EXAM[t]}`
}

export const guideFor = (track: string): Guide | undefined => GUIDES.find(g => isSameTrack(g.track, track))
/** Every qualification a check can look for. */
export const TRACK_QUALS: readonly number[] = [...new Set(GUIDES.flatMap(g => (['TECHNICIAN', 'SENIOR', 'MASTER'] as const).flatMap(r => g.ratings[r].flatMap(i => (i.check?.type === 'es' ? i.check.ids : [])))))]
/** Every training record name a check can look for, so a query can ask for only those. */
export const TRACK_COURSES: readonly string[] = [...new Set(GUIDES.flatMap(g => (['TECHNICIAN', 'SENIOR', 'MASTER'] as const).flatMap(r => [
  examName(g.track, r), ...g.ratings[r].map(i => (i.check?.type === 'course' ? i.check.name : null)),
].filter((x): x is string => x !== null))))]

export interface TrackFacts {
  /** Today's calendar day. */
  today: string
  duties: readonly { title: string; since: string | null; level: string | null; asst: boolean }[]
  /** Course and exam name to the day it was completed. */
  training: ReadonlyMap<string, string | null>
  levels: ReadonlySet<number>
  awards: ReadonlySet<string>
  /** Qualifications held now or before. */
  es: ReadonlySet<number>
  /** Qualifications held now. */
  esNow: ReadonlySet<number>
}

function monthsBetween(from: string, to: string): number {
  const n = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7))
  return Number(to.slice(8, 10)) < Number(from.slice(8, 10)) ? n - 1 : n
}
const HIGH = { any: () => true, group: (l: string) => /GROUP|WING|REGION|NATIONAL|NHQ/.test(l), wing: (l: string) => /WING|REGION|NATIONAL|NHQ/.test(l) } as const

/** Months in the longest-held matching job, counted from the lower rating when the guide says so. */
function monthsServed(track: string, c: Extract<Check, { type: 'months' }>, ratedOn: string | null, f: TrackFacts): number {
  const starts = f.duties.filter(d => d.since !== null && !(c.primary && d.asst) && (c.titles ? c.titles.includes(d.title.toUpperCase()) : c.anyDuty || tracksForDuty(d.title).some(t => isSameTrack(t, track))) && HIGH[c.scope]((d.level ?? '').toUpperCase())).map(d => d.since!)
  if (starts.length === 0) return 0
  const first = starts.sort()[0]!
  const from = c.since !== null && ratedOn !== null && ratedOn > first ? ratedOn : first
  return Math.max(0, monthsBetween(from, f.today))
}

/** What stands between this member and the next rating; null at Master, or when CAP has no current guide. */
export function nextRating(track: string, rating: TrackRating, ratedOn: string | null, f: TrackFacts): TrackNext | null {
  const to = LADDER[LADDER.indexOf(rating) + 1] as Rung | undefined
  const g = guideFor(track)
  if (to === undefined || g === undefined) return null
  const checks: TrackCheck[] = [], todo: string[] = [], know: string[] = []
  for (const i of g.ratings[to]) {
    const c = i.check
    if (i.section === 'know') { know.push(i.text); continue }
    if (!c) { todo.push(i.text); continue }
    if (c.type === 'rating') continue // It is the rung they stand on.
    if (c.type === 'exam') {
      const name = examName(g.track, to)
      if (name === null) { todo.push(i.text); continue }
      checks.push({ text: i.text, kind: 'exam', done: f.training.has(name), on: f.training.get(name) ?? null })
    } else if (c.type === 'course') checks.push({ text: i.text, kind: 'course', done: f.training.has(c.name), on: f.training.get(c.name) ?? null })
    else if (c.type === 'level') checks.push({ text: i.text, kind: 'level', done: f.levels.has(c.level), on: null })
    else if (c.type === 'award') checks.push({ text: i.text, kind: 'award', done: f.awards.has(c.award), on: null })
    else if (c.type === 'es') checks.push({ text: i.text, kind: 'es', done: c.ids.some(id => (c.current ? f.esNow : f.es).has(id)), on: null })
    else {
      const have = monthsServed(track, c, ratedOn, f)
      if (have < c.months && c.either) todo.push(i.text)
      else checks.push({ text: i.text, kind: 'months', done: have >= c.months, on: null, have: Math.min(have, c.months), need: c.months })
    }
  }
  const exam = checks.find(c => c.kind === 'exam')
  return { to, checks, todo, know, exam: exam?.done ?? null, ready: exam?.done === true && checks.every(c => c.done) }
}
