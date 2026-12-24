/**
 * GET /api/record (my own) and GET /api/record/:capid (a member I may see):
 * the whole member record behind the My page screens. Rules are evaluated now,
 * from this member's CAPWATCH rows, so nothing here is a stale snapshot.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { pool } from '../db/pool.js'
import { requireAuth } from '../auth/guard.js'
import { buildDataset } from '../domain/dataset.js'
import { loadMemberCadetDataset, loadMemberEsDataset, loadMemberLevelDataset } from '../domain/loadDataset.js'
import {
  cadetStandingOf, getAchievementRequirements, getApprovedAchievements, requiredTimeInGradeDays, resolveApprovalDate,
} from '../domain/cadet.js'
import { buildTrainingIndex, CADET_PROTECTION_CONFIG, protectionToday } from '../domain/cadetProtection.js'
import { addCalendarDays, ageOn, wholeMonthsBetween } from '../domain/dates.js'
import { assessEsPrerequisites, getEsAchievementTasks } from '../domain/es.js'
import { ES_AGE_REQUIREMENTS } from '../domain/constants/index.js'
import { calculateLevelsProgress, deriveLevelPathMap, type LevelsProgress } from '../domain/senior.js'
import type { ComputedEsSummary, ComputedMemberDetail, ComputedPromotion, Jsonified } from '../domain/computedTypes.js'
import type { RequirementKey } from '../domain/constants/cadetConstants.js'
import type {
  CadetPath, CurrencyItem, CurrencyState, EsQual, EsTrainee, FlightSlot, MemberRecord, NextUp, SeniorLevel, SeniorPath,
} from '../shared/recordContracts.js'
import { ACTIVITY_NAMES, CADET_STEPS, ELEMENT_OF, GLIDER_CODES, PHASE_NAMES, plainRequirement, POWERED } from '../record/cadetProgram.js'
import { guideFor, nextRating } from '../domain/tracks.js'
import { loadTrackFiles, trackFacts } from './trackFacts.js'
import { safetyToday } from '../domain/safety.js'
import { buildRack, type RibbonSources } from '../record/ribbons.js'
import { resolveOwnCapid } from './myProgress.js'
import { loadOrgInfo } from './scope.js'
import { isoDate, parseIntParam, unitLabel } from './util.js'

const DAY = 86_400_000
const SOON_DAYS = 60

export function daysTo(iso: string | null, now: Date): number | null {
  if (iso === null) return null
  const [y, m, d] = iso.split('-').map(Number)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((new Date(y!, m! - 1, d!).getTime() - today.getTime()) / DAY)
}
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(y!, m! - 1 + months, d!)
  // Clamp month-end overflow (31 Jan + 1 month is 28 or 29 Feb).
  if (t.getDate() !== d) t.setDate(0)
  return isoDate(t)!
}
/** CAPWATCH writes 01/31/1900 for "does not expire". */
export const realDate = (v: string | Date | null | undefined): string | null => {
  const iso = isoDate(v ?? null)
  return iso !== null && iso > '1950' ? iso : null
}
export function stateOf(days: number | null): CurrencyState {
  if (days === null) return 'good'
  return days < 0 ? 'overdue' : days <= SOON_DAYS ? 'soon' : 'good'
}
export const splitQual = (name: string): { code: string; name: string } => {
  const i = name.indexOf(' - ')
  return i > 0 && i <= 9 ? { code: name.slice(0, i), name: name.slice(i + 3) } : { code: '', name }
}
const fmt = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m! - 1]} ${y}`
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthYearOf = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** From the birthday, today. The birthday itself never leaves the server. */
export const ageToday = (dob: Date | null, now: Date): number | null => (dob === null ? null : ageOn(dob, now))
/** Not yet due, or came due after these records were pulled and may since have been done. */
export const stillOpen = (until: string, asOf: string | null, now: Date): boolean => daysTo(until, now)! >= 0 || (asOf !== null && until >= asOf)

const GRADE_FIX: Record<string, string> = {
  'C/2DLT': 'C/2d Lt', 'C/1STLT': 'C/1st Lt', 'C/LTCOL': 'C/Lt Col', 'C/LT COL': 'C/Lt Col', 'C/2D LT': 'C/2d Lt', 'C/1ST LT': 'C/1st Lt',
}
export const tidyGrade = (g: string): string => g.trim().toUpperCase() === 'CADET' ? 'Cadet' : GRADE_FIX[g.trim().toUpperCase()] ?? g.trim()

interface MemberRow {
  capid: number; orgid: number; name_last: string; name_first: string; rank: string
  joined: Date | null; expiration: Date | null; dob: Date | null
  is_senior_scope: boolean; is_cadet_scope: boolean
  promotion: ComputedPromotion | null; es_summary: ComputedEsSummary | null; detail: ComputedMemberDetail
}

// --- Cadet ---

async function cadetPath(m: MemberRow, now: Date, flights: { syllabus: string; date: string }[], activities: CadetPath['activities']): Promise<{ path: CadetPath; achievements: { id: number; approved: string | null }[] }> {
  const client = await pool.connect()
  let input
  try { input = await loadMemberCadetDataset(client, m.capid) } finally { client.release() }
  const ds = buildDataset(input)
  const approved = getApprovedAchievements(ds, m.capid)
  const achievements = approved.map(id => ({ id, approved: isoDate(resolveApprovalDate(ds, m.capid, id)) }))
  const current = approved.length > 0 ? Math.max(...approved) : 0
  const nextId = current < 21 ? current + 1 : null

  const steps = CADET_STEPS.map(d => ({
    ...d,
    approved: achievements.find(a => a.id === d.id)?.approved ?? null,
    state: d.id <= current ? ('done' as const) : d.id === nextId ? ('next' as const) : ('ahead' as const),
  }))

  const hfz = [...(ds.cadetHfzByCapid.get(m.capid) ?? [])]
    .filter(h => h.isPassed === true && h.dateTaken !== null)
    .sort((a, b) => b.dateTaken!.getTime() - a.dateTaken!.getTime())[0]
  const attained = isoDate(hfz?.dateTaken ?? null)
  // Achievements 1 to 3 only ask that the test was taken (CAPR 60-1 5.4.5.3).
  const taken = [...(ds.cadetHfzByCapid.get(m.capid) ?? [])].flatMap(h => (h.dateTaken === null ? [] : [h.dateTaken])).sort((a, b) => b.getTime() - a.getTime())[0]
  const validUntil = attained === null ? null : isoDate(addCalendarDays(hfz!.dateTaken!, 180))

  let next: CadetPath['next'] = null
  if (nextId !== null) {
    const def = CADET_STEPS[nextId - 1]!
    const prev = nextId > 1 ? CADET_STEPS[nextId - 2]! : null
    const { timeInGrade: tig } = cadetStandingOf(ds, m.capid, now)
    const raw = getAchievementRequirements(ds, m.capid, nextId, tig, now)
    // Achievement 1 is earned on joining and Spaatz follows Eaker directly: no wait (CAPR 60-1 5.6.2).
    const noWait = nextId === 1 || nextId === 21
    const requirements = raw.requirements
      .filter(r => ELEMENT_OF[r.key as RequirementKey] !== 'time')
      .map(r => ({
        key: r.key,
        element: ELEMENT_OF[r.key as RequirementKey] as Exclude<(typeof ELEMENT_OF)[RequirementKey], 'time'>,
        label: plainRequirement(r.key as RequirementKey, nextId),
        done: r.completed,
        note: r.key === 'physicalFitness' && nextId <= 3
          ? (taken === undefined ? null : r.completed ? `Taken ${fmt(isoDate(taken)!)}, counts through ${fmt(isoDate(addCalendarDays(taken, 180))!)}` : `Last taken ${fmt(isoDate(taken)!)}. It counts for 180 days`)
          : r.key === 'physicalFitness' && attained !== null
          ? (daysTo(validUntil, now)! >= 0 ? `Credit good through ${fmt(validUntil!)}` : `Last attained ${fmt(attained)}. Extensions and medical exemptions aren’t in these records`)
          : r.key === 'encampment' && r.completed && r.value ? r.value.replace(/^Completed on (\d{4}-\d\d-\d\d) at /, (_, d: string) => `${fmt(d)}, `) : null,
      }))
    next = {
      id: nextId, name: def.name, honors: def.honors, grade: def.grade, newGrade: def.grade !== prev?.grade, ribbon: def.ribbon,
      requirements, done: requirements.filter(r => r.done).length, total: requirements.length,
      timeOn: noWait ? null : isoDate(tig?.eligibleOn ?? null), timeMet: noWait || (tig?.isEligible ?? false),
    }
  }
  const slot = (list: readonly [number, string][]): FlightSlot[] =>
    list.map(([n, title]) => ({ syllabus: n, title, flown: flights.filter(f => Number(f.syllabus) === n).map(f => f.date).sort()[0] ?? null }))
  const phase = nextId !== null ? CADET_STEPS[nextId - 1]!.phase : 4
  return {
    achievements,
    path: {
      steps, phase, phaseName: PHASE_NAMES[phase], next,
      fitness: { attained, validUntil, daysLeft: daysTo(validUntil, now) },
      flights: {
        powered: slot(POWERED), glider: flights.filter(f => GLIDER_CODES.has(Number(f.syllabus))).length, backSeat: flights.filter(f => Number(f.syllabus) === 99).length,
        closed: (ageToday(m.dob, now) ?? 0) >= 18,
      },
      activities,
    },
  }
}

// --- Senior ---

/** CAPR 35-5 figure 9: how many each echelon may have. */
const POSITION_NOTE: Record<string, string> = {
  'Squadron/Flight NCO': 'By selection, one per squadron or flight',
  'NCO Advisor': 'By selection, one per group, wing or region',
  'Senior Enlisted Leader': 'By selection, one per wing or region',
}

const LEVEL_META = {
  L1: { name: 'Level 1', ribbon: 'membership', award: 'Membership Award' },
  L2: { name: 'Level 2', ribbon: null, award: 'Davis Award' },
  L3: { name: 'Level 3', ribbon: 'loening', award: 'Loening Award' },
  L4: { name: 'Level 4', ribbon: 'garber', award: 'Garber Award' },
  L5: { name: 'Level 5', ribbon: 'wilson', award: 'Wilson Award' },
} as const

/** The four promotion gates, evaluated today. */
export function promotionToday(promotion: ComputedPromotion | null, now: Date, who: { joined: Date | null; age: number | null } = { joined: null, age: null }): SeniorPath['promotion'] {
  const p = promotion?.kind === 'senior' ? promotion.details : null
  if (!p) return null
  const earliest = realDate(p.eligibleDate)
  const timeMet = earliest !== null ? daysTo(earliest, now)! <= 0 : p.isTigMet
  const months = p.rankDate ? wholeMonthsBetween(new Date(p.rankDate), now) : p.tigMonthsCurrent
  const lvlNeed = Number(p.levelRequired.replace(/\D/g, '')) || 0
  const lvlHave = Number(p.levelCurrent.replace(/\D/g, '')) || 0
  const gates: NonNullable<SeniorPath['promotion']>['gates'] = []
  if (p.tigMonthsRequired > 0) gates.push({
    key: 'time', label: 'Time in grade', met: timeMet, have: Math.min(months, p.tigMonthsRequired), need: p.tigMonthsRequired,
    detail: timeMet ? 'Met' : `${months} of ${p.tigMonthsRequired} months`,
  })
  gates.push({ key: 'level', label: p.levelRequired, met: p.isLevelMet, have: lvlHave, need: lvlNeed, detail: p.isLevelMet ? 'Complete' : p.levelCurrent.includes(':') ? p.levelCurrent.replaceAll(' | ', ', ') : `At ${p.levelCurrent}` })
  if (p.dutyReq !== null) gates.push({
    key: 'duty', label: p.dutyReq, met: p.isDutyMet, have: null, need: null,
    detail: p.isDutyMet ? 'Holds the position' : POSITION_NOTE[p.dutyReq] ?? 'Not assigned',
  })
  if (p.membershipMonthsRequired !== null) {
    const need = p.membershipMonthsRequired, have = who.joined !== null ? wholeMonthsBetween(who.joined, now) : p.membershipMonthsCurrent
    gates.push({ key: 'membership', label: 'Time as a member', met: have >= need, have: Math.min(have, need), need, detail: have >= need ? 'Met' : `${have} of ${need} months` })
  }
  // Flight Officer is the first grade only until 21; after that the same terms lead to 2d Lt (CAPR 35-5 7.4.1.1).
  const nextGrade = p.nextRank === 'FO' && (who.age ?? 0) >= 21 ? '2d Lt' : p.nextRank
  return { nextGrade, eligible: gates.every(g => g.met), earliest, gates, notes: p.notes ?? [] }
}

async function seniorPath(m: MemberRow, now: Date): Promise<{ path: SeniorPath; openTasks: string[] }> {
  const client = await pool.connect()
  let input
  try { input = await loadMemberLevelDataset(client, m.capid) } finally { client.release() }
  const files = await loadTrackFiles([m.capid], pool)
  const ds = buildDataset(input)
  const { progress, detail } = calculateLevelsProgress(ds, m.capid, deriveLevelPathMap(ds.plPaths), { detail: true })
  const lp: LevelsProgress = progress
  const parts = (id: keyof typeof LEVEL_META) => (id === 'L2' ? [lp.L2P1, lp.L2P2] : [lp[id]])
  let working = false
  const levels: SeniorLevel[] = (Object.keys(LEVEL_META) as (keyof typeof LEVEL_META)[]).map(id => {
    const ps = parts(id)
    const done = ps.every(p => p.status === 'completed')
    const known = ps.every(p => p.percent !== null)
    const pending = !done && ps.some(p => p.approvalStatus === 'pending')
    const state = done ? 'done' : pending ? 'pending' : working ? 'ahead' : 'working'
    if (!done) working = true
    const dates = ps.map(p => isoDate(p.date)).filter((d): d is string => d !== null).sort()
    return {
      id, ...LEVEL_META[id], state, completed: done ? dates[dates.length - 1] ?? null : null,
      // Level II has four paths; the engine counts only the member's own, and says nothing when none is on record.
      tasksDone: known ? ps.reduce((n, p) => n + Math.min(p.totalComp, p.totalReq), 0) : 0, tasksTotal: known ? ps.reduce((n, p) => n + p.totalReq, 0) : 0,
    }
  })
  const w = levels.find(l => l.state === 'working')
  const openTasks: string[] = []
  if (w && detail) {
    for (const id of w.id === 'L2' ? (['L2P1', 'L2P2'] as const) : ([w.id] as const)) {
      for (const g of detail[id]) if (g.completedCount < g.required) openTasks.push(...g.tasks.filter(t => !t.completed).map(t => t.taskName.replace(/^\d+\s+/, '')))
    }
  }

  const promotion = promotionToday(m.promotion, now, { joined: m.joined, age: ageToday(m.dob, now) })
  const order = { MASTER: 0, SENIOR: 1, TECHNICIAN: 2, NONE: 3 } as const
  const facts = trackFacts(files(m.capid), lp, m.detail, isoDate(now)!)
  const tracks: SeniorPath['tracks'] = (m.detail.senior?.tracks ?? [])
    .map(t => {
      const rating = (t.level in order ? t.level : 'NONE') as keyof typeof order, since = realDate(t.date)
      return { name: trackName(t.name), rating, since, hasDuty: t.hasDuty, guide: guideFor(t.name)?.guide ?? null, next: nextRating(t.name, rating, since, facts) }
    })
    .sort((a, b) => order[a.rating] - order[b.rating] || a.name.localeCompare(b.name))
  return { path: { promotion, levels, tracks }, openTasks }
}

const rung = (t: SeniorPath['tracks'][number]) => ({ TECHNICIAN: 'Technician', SENIOR: 'Senior', MASTER: 'Master' })[t.next!.to]
const share = (t: SeniorPath['tracks'][number]) => t.next!.checks.filter(c => c.done).length / (t.next!.checks.length || 1)

/** eServices still uses some old names. */
const TRACK_NOW: Readonly<Record<string, string>> = { 'PROFESSIONAL DEVELOPMENT': 'Education and Training', AEROSPACE: 'Aerospace Education', 'STANDARDS AND EVALUATIONS': 'Standardization/Evaluation' }
export function trackName(raw: string): string {
  return TRACK_NOW[raw.trim().toUpperCase()] ?? raw.replace(/ OFFICER$/i, '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\bAnd\b/g, 'and')
}

// --- Assembly ---

const ECHELONS = ['squadron', 'group', 'wing', 'region', 'national'] as const
/** The highest command held now; squadrons and flights count alike. */
function commandHeld(rows: readonly { type: string | null; since: Date | null }[]): RibbonSources['command'] {
  const held = rows.map(r => ({ echelon: ECHELONS.find(e => e.toUpperCase() === r.type?.trim().toUpperCase()) ?? ('squadron' as const), since: realDate(r.since) }))
  return held.sort((a, b) => ECHELONS.indexOf(b.echelon) - ECHELONS.indexOf(a.echelon))[0] ?? null
}
/** "Cadet WCAC Representative" and the like: the highest council a cadet sits on. */
function councilSeat(duties: readonly string[]): RibbonSources['council'] {
  const level = { G: 'group', W: 'wing', R: 'region', N: 'national' } as const
  const seats = duties.flatMap(d => { const c = /^Cadet ([GWRN])CAC/.exec(d)?.[1]; return c ? [level[c as keyof typeof level]] : [] })
  return seats.sort((a, b) => ECHELONS.indexOf(b) - ECHELONS.indexOf(a))[0] ?? null
}

/** Mission qualifications worth suggesting. Courses and paperwork items are left out. */
const START_NEXT = ['GES', 'ICUT', 'GTM3', 'UDF', 'MRO', 'MSA', 'FLM', 'UAST', 'GTM2', 'GTM1', 'GTL', 'MS', 'MO', 'AP', 'UASMP', 'FLS', 'CUL', 'LO', 'PIO', 'GBD', 'AOBD', 'LSC', 'FASC', 'PSC', 'OSC']

export async function buildRecord(capid: number, self: boolean, now = new Date()): Promise<MemberRecord | null> {
  const mres = await pool.query<MemberRow>(
    `SELECT c.capid, c.orgid, c.name_last, c.name_first, c.rank, c.joined, c.expiration, m.dob, c.is_senior_scope, c.is_cadet_scope, c.promotion, c.es_summary, c.detail
     FROM computed_member c LEFT JOIN members m ON m.capid = c.capid WHERE c.capid = $1 LIMIT 1`, [capid])
  const m = mres.rows[0]
  if (!m) return null

  const [training, seniorAwards, cadetAwards, approvals, commands, councils, flights, acts, meta, orgs, esClient] = await Promise.all([
    pool.query<{ type_crs: string; completed: Date | null }>('SELECT type_crs, completed FROM training WHERE capid = $1', [capid]),
    pool.query<{ award: string; completed: Date | null }>('SELECT award, completed FROM senior_awards WHERE capid = $1', [capid]),
    pool.query<{ award: string; completed: Date | null }>('SELECT award, completed FROM cadet_awards WHERE capid = $1', [capid]),
    pool.query<{ id: number; approved: Date | null }>(`SELECT cadet_achv_id AS id, min(date_mod) AS approved FROM cadet_achv_aprs WHERE capid = $1 AND status = 'APR' GROUP BY 1`, [capid]),
    pool.query<{ type: string | null; since: Date | null }>('SELECT o.type, c.date_asg AS since FROM commanders c JOIN organizations o USING (orgid) WHERE c.capid = $1', [capid]),
    pool.query<{ duty: string }>(`SELECT duty FROM computed_member_duty WHERE capid = $1 AND duty ~ '^Cadet [GWRN]CAC'`, [capid]),
    pool.query<{ syllabus: string; flt_date: Date | null }>('SELECT syllabus, flt_date FROM o_flight WHERE capid = $1', [capid]),
    pool.query<{ type: string; location: string | null; completed: Date | null }>('SELECT type, location, completed FROM cadet_activities WHERE capid = $1 ORDER BY completed DESC', [capid]),
    pool.query<{ d: Date | null }>(`SELECT download_date AS d FROM ingest_runs WHERE status = 'succeeded' AND download_date IS NOT NULL ORDER BY id DESC LIMIT 1`),
    loadOrgInfo([m.orgid]),
    pool.connect(),
  ])
  let esInput
  try { esInput = await loadMemberEsDataset(esClient, capid) } finally { esClient.release() }

  const asOf = isoDate(meta.rows[0]?.d ?? null)
  const age = ageToday(m.dob, now)
  const trainings = training.rows.map(t => ({ type: t.type_crs, completed: realDate(t.completed) }))

  // Path
  let cadet: CadetPath | null = null
  let senior: SeniorPath | null = null
  let openTasks: string[] = []
  let achievements: { id: number; approved: string | null }[] = []
  if (m.is_cadet_scope) {
    const activities = acts.rows.filter(a => realDate(a.completed)).map(a => ({
      type: a.type, name: ACTIVITY_NAMES[a.type] ?? a.type, location: a.location?.trim() || null, completed: realDate(a.completed)!,
    }))
    const r = await cadetPath(m, now, flights.rows.filter(f => f.flt_date).map(f => ({ syllabus: f.syllabus, date: isoDate(f.flt_date)! })), activities)
    cadet = r.path
    achievements = r.achievements
  } else {
    if (m.is_senior_scope) ({ path: senior, openTasks } = await seniorPath(m, now))
    const ids: Record<string, number> = { 'WRIGHT BROTHERS': 4, MITCHELL: 10, EARHART: 14, EAKER: 20, SPAATZ: 21 }
    // A former cadet's achievements are in the approvals; the awards file has only the milestones, and only for some.
    const known = new Map(approvals.rows.map(a => [a.id, realDate(a.approved)]))
    for (const a of cadetAwards.rows) { const id = ids[a.award]; if (id !== undefined) known.set(id, realDate(a.completed)) }
    achievements = [...known].map(([id, approved]) => ({ id, approved }))
  }

  const [safe, safeFile] = await Promise.all([
    pool.query<{ last: Date | null }>('SELECT max(date_completed) AS last FROM safety_education WHERE capid = $1 AND date_completed <= $2::date', [capid, isoDate(now)]),
    pool.query('SELECT 1 FROM safety_education LIMIT 1'),
  ])
  const safety = safeFile.rows.length > 0 ? safetyToday(isoDate(safe.rows[0]?.last ?? null), isoDate(now)!) : null

  const seen = await pool.query<{ logged: number; present: number }>(
    `SELECT count(*)::int AS logged, count(*) FILTER (WHERE a.present)::int AS present FROM attendance_attendees a
     JOIN (SELECT DISTINCT attendance_log_id, start_date FROM attendance_meetings) m USING (attendance_log_id)
     WHERE a.capid = $1 AND m.start_date > $2::date - 90 AND m.start_date <= $2::date`, [capid, asOf ?? isoDate(now)])
  const turnout = seen.rows[0] && seen.rows[0].logged > 0 ? seen.rows[0] : null

  // Emergency services
  const es = buildDataset(esInput)
  const quals = m.es_summary?.qualifications ?? []
  const qual = (q: Jsonified<(typeof quals)[number]>): EsQual => {
    const until = realDate(q.expiration)
    return { achvId: q.achvId, ...splitQual(q.name), until, daysLeft: daysTo(until, now), evaluator: q.isSkillsEvaluator }
  }
  // The dashboard summary drops GES and OPSEC once held; the full list has everything.
  const active = m.detail.esAll.filter(q => q.status === 'Active').map(qual)
  const held = active.filter(q => q.daysLeft === null || q.daysLeft >= 0)
  const expired = [...active.filter(q => q.daysLeft !== null && q.daysLeft < 0), ...quals.filter(q => q.status === 'Expired').map(qual)]
  const training_: EsTrainee[] = quals.filter(q => q.status === 'Training').map(q => {
    const tasks = getEsAchievementTasks(es, q.achvId, capid).flatMap(s => s.tasks)
    const open = tasks.find(t => !t.completed)
    return { achvId: q.achvId, ...splitQual(q.name), done: tasks.filter(t => t.completed).length, total: tasks.length, nextTask: open?.taskName ?? null, until: realDate(q.expiration) }
  }).sort((a, b) => b.done / (b.total || 1) - a.done / (a.total || 1))

  // What they could start next, in the order people usually take them.
  const have = new Set([...held, ...training_].map(q => q.achvId))
  const byCode = new Map([...es.esAchievementById.values()].map(a => [splitQual(a.achv.trim()).code, a]))
  const open = START_NEXT.flatMap(code => {
    const a = byCode.get(code)
    if (!a || have.has(a.achvId) || (age ?? 0) < (ES_AGE_REQUIREMENTS.get(a.achvId) ?? 0)) return []
    return assessEsPrerequisites(es, a.achvId, capid, m.is_cadet_scope).eligible ? [{ achvId: a.achvId, ...splitQual(a.achv.trim()) }] : []
  })

  // Currency
  const currency: CurrencyItem[] = []
  const push = (key: string, label: string, until: string | null, windowDays: number | null, note: string | null = null, firstTime = false) => {
    const daysLeft = daysTo(until, now)
    // Still good when CAPWATCH was pulled, past now: it may well have been renewed since.
    const state = daysLeft !== null && daysLeft < 0 && asOf !== null && until! >= asOf ? 'check' : stateOf(daysLeft)
    currency.push({ key, label, state, until, daysLeft, windowDays, note, ...(firstTime ? { firstTime } : {}) })
  }
  push('membership', 'Membership', realDate(m.expiration), 365)
  let firstCourseDue = false
  if (!m.is_cadet_scope || (age ?? 0) >= 17) {
    // Renewal, Advanced in lieu of Basic, and the 60 days a new adult has are all settled in one place (CAPR 60-2 3.2, 3.3).
    const index = buildTrainingIndex(training.rows.map(t => ({ capid, typeCrs: t.type_crs, completed: t.completed })))
    const cp = protectionToday(index.get(capid), m.joined, !m.is_cadet_scope)
    const until = cp.kind === 'none' ? null : isoDate(cp.until)
    firstCourseDue = cp.kind === 'due-by' && stillOpen(until!, asOf, now)
    if (cp.kind === 'credit') push('cadet-protection', 'Cadet Protection', until, 365, cp.renewedBy === 'advanced' ? 'Advanced Course' : m.is_cadet_scope ? 'Cadet Course' : 'Basic Course')
    else if (firstCourseDue) push('cadet-protection', 'Cadet Protection', until, CADET_PROTECTION_CONFIG.newAdultGraceDays, 'New members have 60 days from joining', true)
    else currency.push({ key: 'cadet-protection', label: 'Cadet Protection', state: m.is_cadet_scope && (age ?? 0) < 18 ? 'open' : 'missing', until: null, daysLeft: null, windowDays: 365, note: m.is_cadet_scope ? 'Due before turning 18' : 'Not on record' })
  }
  if (safety) {
    const thisMonth = MONTHS[now.getMonth()]!
    currency.push({
      key: 'safety', label: 'Safety education', windowDays: 62, until: safety.until, daysLeft: daysTo(safety.until, now),
      ...(safety.kind === 'done' ? { state: 'good', word: `Done for ${thisMonth}`, note: null }
        // Some briefings go in weeks late, so this never says the member skipped it.
        : { state: 'soon', word: safety.kind === 'due' ? `Due in ${thisMonth}` : 'Not recorded', note: safety.last ? `None recorded since ${monthYearOf(safety.last)}` : 'None recorded in the past year' }),
    })
  }
  for (const q of [...held, ...expired].filter(q => q.until !== null)) push(`es-${q.achvId}`, q.code || q.name, q.until, 1095, q.code ? q.name : null)
  const place = (k: string) => { const i = ['membership', 'cadet-protection', 'safety'].indexOf(k); return i < 0 ? 3 : i }
  currency.sort((a, b) => place(a.key) - place(b.key) || (a.daysLeft ?? 9e9) - (b.daysLeft ?? 9e9))

  // Next up: what lapses first, then what is ready, then what builds.
  const nextUp: NextUp[] = []
  const thing = (c: CurrencyItem) => (c.key === 'membership' ? (self ? 'your membership' : 'their membership') : c.key === 'cadet-protection' ? 'Cadet Protection training' : c.note ?? c.label)
  for (const c of currency) {
    // Monthly for everyone, so it goes at the end of the list and never leads the page over something rarer.
    if (c.key === 'safety') continue
    if (c.key === 'cadet-protection' && firstCourseDue) nextUp.push({ tone: 'act', title: `Complete ${thing(c)}`, detail: c.state === 'check' ? `It was due ${fmt(c.until!)}, after these records were pulled.` : `Due ${fmt(c.until!)}, 60 days after joining.` })
    else if (c.state === 'overdue') nextUp.push({ tone: 'act', title: `Renew ${thing(c)}`, detail: `Ran out ${fmt(c.until!)}.` })
    else if (c.state === 'check') nextUp.push({ tone: 'act', title: `Check that ${thing(c)} is renewed`, detail: `It came due ${fmt(c.until!)}, after these records were pulled.` })
    else if (c.state === 'soon') nextUp.push({ tone: 'act', title: `Renew ${thing(c)}`, detail: `Runs out ${fmt(c.until!)}, ${plural(c.daysLeft!, 'day')} from now.` })
    else if (c.state === 'missing') nextUp.push({ tone: 'act', title: `Complete ${thing(c)}`, detail: 'Not on record.' })
  }
  if (senior) {
    if (senior.promotion?.eligible) nextUp.push({ tone: 'ready', title: self ? `Ask about promotion to ${senior.promotion.nextGrade}` : `Ready for ${senior.promotion.nextGrade}`, detail: self ? 'Every requirement on record is met. Your commander submits it.' : 'Every requirement on record is met. The commander submits it.' })
    const lv = senior.levels.find(l => l.state === 'pending')
    if (lv) nextUp.push({ tone: 'ready', title: `${lv.name} is waiting for approval`, detail: self ? 'Your part is done.' : 'The member’s part is done.' })
    for (const t of training_.filter(t => t.total > 0 && t.done === t.total)) nextUp.push({ tone: 'ready', title: `Check on ${t.name}`, detail: `All ${t.total} tasks show as signed, but it’s still listed as training. Ops Quals will show what it’s waiting for.` })
    for (const t of training_.filter(t => t.done > 0 && t.done < t.total).slice(0, 1)) nextUp.push({ tone: 'build', title: `Finish ${t.name}`, detail: `${t.done} of ${t.total} tasks signed.${t.nextTask ? ` Next: ${t.nextTask.trim()}.` : ''}` })
    const w = senior.levels.find(l => l.state === 'working')
    if (w) nextUp.push({ tone: 'build', title: `Work on ${w.name}`, detail: `${w.tasksTotal ? `${w.tasksDone} of ${w.tasksTotal} done. ` : ''}${openTasks[0] ? `Next: ${openTasks[0]}.` : ''}`.trim() })
    // Earned on record: after anything running out, before anything still to build. Otherwise, the track nearest its next rating.
    const slot = nextUp.findIndex(n => n.tone !== 'act')
    for (const t of senior.tracks.filter(t => t.next?.ready)) nextUp.splice(slot < 0 ? nextUp.length : slot, 0, { tone: 'ready', title: `${self ? 'Ask about your' : 'Check on the'} ${t.name} ${rung(t)} rating`, detail: 'Everything eServices keeps for it is done. A mentor and the commander sign off the rest.' })
    const close = senior.tracks.filter(t => t.hasDuty && t.next && !t.next.ready && (t.rating === 'NONE' || t.next.exam)).sort((a, b) => share(b) - share(a))[0]
    if (close?.next) {
      const left = close.next.checks.find(c => !c.done && c.kind !== 'months') ?? close.next.checks.find(c => !c.done)
      nextUp.push({ tone: 'build', title: `Work toward ${self ? 'your' : 'a'} ${close.name} ${rung(close)} rating`, detail: `${close.next.checks.filter(c => c.done).length} of ${close.next.checks.length} on record.${left ? ` Next: ${left.text}.` : ''}` })
    }
  }

  if (safety && safety.kind !== 'done') nextUp.push({ tone: 'build', title: `${self ? 'Get' : 'Record'} ${MONTHS[now.getMonth()]}’s safety education`, detail: 'Everyone needs it once a month. A unit briefing counts, and so do the online courses.' })

  const org = orgs.get(m.orgid)
  const honors = new Set((m.detail.cadet?.honorCreditAchievements ?? []).map(h => h.achievementId))
  const duties = m.detail.senior
    ? m.detail.senior.duties.map(d => ({ title: d.name, assistant: d.isAsst, unit: d.orgString, since: realDate(d.date) }))
    : (m.detail.cadet?.cadetDuties ?? []).map(d => ({ title: d.duty, assistant: false, unit: d.orgName, since: realDate(d.date) }))
  return {
    member: {
      capid, first: m.name_first, last: m.name_last, grade: tidyGrade(m.rank), kind: m.is_cadet_scope ? 'cadet' : m.is_senior_scope ? 'senior' : 'other',
      unit: org ? { orgid: m.orgid, name: org.name.trim(), label: unitLabel(org.region, org.wing, org.unit) } : null,
      joined: realDate(m.joined), self,
    },
    asOf,
    turnout,
    duties,
    rack: buildRack({
      isCadet: m.is_cadet_scope, today: isoDate(now)!, joined: realDate(m.joined), training: trainings,
      seniorAwards: seniorAwards.rows.map(a => ({ award: a.award, completed: realDate(a.completed) })),
      achievements: achievements.map(a => ({ ...a, honor: honors.has(a.id) })),
      activities: acts.rows.map(a => ({ type: a.type, completed: realDate(a.completed) })),
      tracks: senior?.tracks ?? [], duties: duties.map(d => d.title),
      levels: (senior?.levels ?? []).flatMap(l => (l.state === 'done' && l.id !== 'L2' ? [{ id: l.id, completed: l.completed }] : [])),
      command: commandHeld(commands.rows), council: councilSeat(councils.rows.map(r => r.duty)),
    }),
    nextUp, currency,
    es: { held, training: training_, expired, open },
    cadet, senior,
  }
}

async function handleRecord(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const own = await resolveOwnCapid(req.rhSession!.email)
  const asked = (req.params as { capid?: string }).capid
  const capid = asked === undefined ? own : parseIntParam(asked)
  if (capid === null) { reply.code(404).send({ error: 'No member record matches this sign-in.' }); return }
  const record = await buildRecord(capid, capid === own)
  if (record === null) { reply.code(404).send({ error: 'No such member.' }); return }
  reply.send(record)
}

/** GET /api/record/:capid/step/:id: what one step of the cadet ladder asked for, and what is on record. */
async function handleStep(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const { capid: c, id: i } = req.params as { capid: string; id: string }
  const capid = parseIntParam(c), id = parseIntParam(i)
  if (capid === null || id === null || id < 1 || id > 21) { reply.code(400).send({ error: 'Unknown step.' }); return }
  const m = await pool.query('SELECT 1 FROM computed_member WHERE capid = $1 AND is_cadet_scope', [capid])
  if (m.rowCount === 0) { reply.code(404).send({ error: 'No such cadet.' }); return }
  const client = await pool.connect()
  let input
  try { input = await loadMemberCadetDataset(client, capid) } finally { client.release() }
  const ds = buildDataset(input)
  const approved = getApprovedAchievements(ds, capid)
  const def = CADET_STEPS[id - 1]!
  const now = new Date()
  const { nextAchievement, timeInGrade } = cadetStandingOf(ds, capid, now)
  const wait = requiredTimeInGradeDays(ds, capid, id)
  const reqs = getAchievementRequirements(ds, capid, id, null, now).requirements.filter(r => ELEMENT_OF[r.key as RequirementKey] !== 'time')
  reply.send({
    name: def.honors ? `${def.name}, ${def.honors}` : def.name, approved: approved.includes(id),
    plain: [...reqs.map(r => ({ key: r.key, label: plainRequirement(r.key as RequirementKey, id), done: r.completed, note: null })),
      ...(wait === 0 ? [] : [{ key: 'time', label: wait === 28 ? 'Four weeks since the last step, with the accelerated waiver' : 'Eight weeks since the last step', done: approved.includes(id) || (id === nextAchievement && timeInGrade.isEligible), note: null }])],
  })
}

export function registerRecordRoutes(app: FastifyInstance): void {
  app.get('/api/record/:capid/step/:id', { preHandler: requireAuth }, handleStep)
  app.get('/api/record', { preHandler: requireAuth }, handleRecord)
  app.get('/api/record/:capid', { preHandler: requireAuth }, handleRecord)
}
