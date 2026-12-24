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
  getAchievementRequirements, getApprovedAchievements, getCurrentCadetRank, getTimeInGrade, resolveApprovalDate,
} from '../domain/cadet.js'
import { getEsAchievementTasks } from '../domain/es.js'
import { calculateLevelsProgress, deriveLevelPathMap, type LevelsProgress } from '../domain/senior.js'
import type { ComputedEsSummary, ComputedMemberDetail, ComputedPromotion, Jsonified } from '../domain/computedTypes.js'
import type { RequirementKey } from '../domain/constants/cadetConstants.js'
import type {
  CadetPath, CurrencyItem, CurrencyState, EsQual, EsTrainee, FlightSlot, MemberRecord, NextUp, SeniorLevel, SeniorPath,
} from '../shared/recordContracts.js'
import { ACTIVITY_NAMES, CADET_STEPS, ELEMENT_OF, GLIDER, PHASE_NAMES, plainRequirement, POWERED } from '../record/cadetProgram.js'
import { ribbonsOnRecord } from '../record/ribbons.js'
import { resolveOwnCapid } from './myProgress.js'
import { loadOrgInfo } from './scope.js'
import { isoDate, parseIntParam, unitLabel } from './util.js'

const DAY = 86_400_000
const SOON_DAYS = 60

function daysTo(iso: string | null, now: Date): number | null {
  if (iso === null) return null
  const [y, m, d] = iso.split('-').map(Number)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((new Date(y!, m! - 1, d!).getTime() - today.getTime()) / DAY)
}
function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(y!, m! - 1 + months, d!)
  // Clamp month-end overflow (31 Jan + 1 month is 28 or 29 Feb).
  if (t.getDate() !== d) t.setDate(0)
  return isoDate(t)!
}
/** CAPWATCH writes 01/31/1900 for "does not expire". */
const realDate = (v: string | Date | null | undefined): string | null => {
  const iso = isoDate(v ?? null)
  return iso !== null && iso > '1950' ? iso : null
}
function stateOf(days: number | null): CurrencyState {
  if (days === null) return 'good'
  return days < 0 ? 'overdue' : days <= SOON_DAYS ? 'soon' : 'good'
}
const splitQual = (name: string): { code: string; name: string } => {
  const i = name.indexOf(' - ')
  return i > 0 && i <= 9 ? { code: name.slice(0, i), name: name.slice(i + 3) } : { code: '', name }
}
const fmt = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m! - 1]} ${y}`
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const GRADE_FIX: Record<string, string> = {
  'C/2DLT': 'C/2d Lt', 'C/1STLT': 'C/1st Lt', 'C/LTCOL': 'C/Lt Col', 'C/LT COL': 'C/Lt Col', 'C/2D LT': 'C/2d Lt', 'C/1ST LT': 'C/1st Lt',
}
export const tidyGrade = (g: string): string => g.trim().toUpperCase() === 'CADET' ? 'Cadet' : GRADE_FIX[g.trim().toUpperCase()] ?? g.trim()

interface MemberRow {
  capid: number; orgid: number; name_last: string; name_first: string; rank: string
  joined: Date | null; expiration: Date | null; age_asof_compute: number | null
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
  const validUntil = attained === null ? null : isoDate(new Date(hfz!.dateTaken!.getTime() + 180 * DAY))

  let next: CadetPath['next'] = null
  if (nextId !== null) {
    const def = CADET_STEPS[nextId - 1]!
    const prev = nextId > 1 ? CADET_STEPS[nextId - 2]! : null
    const since = (current > 0 ? resolveApprovalDate(ds, m.capid, current) : null) ?? getCurrentCadetRank(ds, m.capid)?.rankDate ?? null
    const tig = getTimeInGrade(since, now)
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
        note: r.key === 'physicalFitness' && attained !== null
          ? (daysTo(validUntil, now)! >= 0 ? `Credit good through ${fmt(validUntil!)}` : `Last attained ${fmt(attained)}`)
          : r.key === 'encampment' && r.completed && r.value ? r.value.replace(/^Completed on (\d{4}-\d\d-\d\d) at /, (_, d: string) => `${fmt(d)}, `) : null,
      }))
    next = {
      id: nextId, name: def.name, honors: def.honors, grade: def.grade, newGrade: def.grade !== prev?.grade, ribbon: def.ribbon,
      requirements, done: requirements.filter(r => r.done).length, total: requirements.length,
      timeOn: noWait ? null : isoDate(tig.eligibleOn), timeMet: noWait || tig.isEligible,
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
        powered: slot(POWERED), glider: slot(GLIDER), backSeat: flights.filter(f => Number(f.syllabus) === 99).length,
        closed: (m.age_asof_compute ?? 0) >= 18,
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

async function seniorPath(m: MemberRow): Promise<{ path: SeniorPath; openTasks: string[] }> {
  const client = await pool.connect()
  let input
  try { input = await loadMemberLevelDataset(client, m.capid) } finally { client.release() }
  const ds = buildDataset(input)
  const { progress, detail } = calculateLevelsProgress(ds, m.capid, deriveLevelPathMap(ds.plPaths), { detail: true })
  const lp: LevelsProgress = progress
  const parts = (id: keyof typeof LEVEL_META) => (id === 'L2' ? [lp.L2P1, lp.L2P2] : [lp[id]])
  let working = false
  const levels: SeniorLevel[] = (Object.keys(LEVEL_META) as (keyof typeof LEVEL_META)[]).map(id => {
    const ps = parts(id)
    const done = ps.every(p => p.status === 'completed')
    const pending = !done && ps.some(p => p.approvalStatus === 'pending')
    const state = done ? 'done' : pending ? 'pending' : working ? 'ahead' : 'working'
    if (!done) working = true
    const dates = ps.map(p => isoDate(p.date)).filter((d): d is string => d !== null).sort()
    return {
      id, ...LEVEL_META[id], state, completed: done ? dates[dates.length - 1] ?? null : null,
      // Level II has four alternative paths (CAPR 40-1 7.1); one count across them would be wrong.
      tasksDone: id === 'L2' ? 0 : Math.min(ps[0]!.totalComp, ps[0]!.totalReq), tasksTotal: id === 'L2' ? 0 : ps[0]!.totalReq,
    }
  })
  const w = levels.find(l => l.state === 'working')
  const openTasks: string[] = []
  if (w && detail) {
    for (const id of w.id === 'L2' ? (['L2P1', 'L2P2'] as const) : ([w.id] as const)) {
      for (const g of detail[id]) if (g.completedCount < g.required) openTasks.push(...g.tasks.filter(t => !t.completed).map(t => t.taskName.replace(/^\d+\s+/, '')))
    }
  }

  const p = m.promotion?.kind === 'senior' ? m.promotion.details : null
  let promotion: SeniorPath['promotion'] = null
  if (p) {
    const earliest = realDate(p.eligibleDate)
    const now = new Date()
    const timeMet = earliest !== null ? daysTo(earliest, now)! <= 0 : p.isTigMet
    const months = p.rankDate ? Math.floor((now.getTime() - new Date(p.rankDate).getTime()) / (30.4375 * DAY)) : p.tigMonthsCurrent
    const lvlNeed = Number(p.levelRequired.replace(/\D/g, '')) || 0
    const lvlHave = Number(p.levelCurrent.replace(/\D/g, '')) || 0
    const gates: NonNullable<SeniorPath['promotion']>['gates'] = []
    if (p.tigMonthsRequired > 0) gates.push({
      key: 'time', label: 'Time in grade', met: timeMet, have: Math.min(months, p.tigMonthsRequired), need: p.tigMonthsRequired,
      detail: timeMet ? 'Met' : `${months} of ${p.tigMonthsRequired} months`,
    })
    gates.push({ key: 'level', label: p.levelRequired, met: p.isLevelMet, have: lvlHave, need: lvlNeed, detail: p.isLevelMet ? 'Complete' : `You hold ${p.levelCurrent}` })
    if (p.dutyReq !== null) gates.push({
      key: 'duty', label: p.dutyReq, met: p.isDutyMet, have: null, need: null,
      detail: p.isDutyMet ? 'You hold the position' : POSITION_NOTE[p.dutyReq] ?? 'Not assigned',
    })
    if (p.membershipMonthsRequired !== null) gates.push({
      key: 'membership', label: 'Time as a member', met: p.isMembershipMet, have: Math.min(p.membershipMonthsCurrent, p.membershipMonthsRequired), need: p.membershipMonthsRequired,
      detail: p.isMembershipMet ? 'Met' : `${p.membershipMonthsCurrent} of ${p.membershipMonthsRequired} months`,
    })
    promotion = { nextGrade: p.nextRank, eligible: gates.every(g => g.met), earliest, gates }
  }
  const order = { MASTER: 0, SENIOR: 1, TECHNICIAN: 2, NONE: 3 } as const
  const tracks: SeniorPath['tracks'] = (m.detail.senior?.tracks ?? [])
    .map(t => ({ name: trackName(t.name), rating: (t.level in order ? t.level : 'NONE') as keyof typeof order, since: realDate(t.date), hasDuty: t.hasDuty }))
    .sort((a, b) => order[a.rating] - order[b.rating] || a.name.localeCompare(b.name))
  return { path: { promotion, levels, tracks }, openTasks }
}

function trackName(raw: string): string {
  return raw.replace(/ OFFICER$/i, '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\bAnd\b/g, 'and')
}

// --- Assembly ---

export async function buildRecord(capid: number, self: boolean, now = new Date()): Promise<MemberRecord | null> {
  const mres = await pool.query<MemberRow>(
    `SELECT capid, orgid, name_last, name_first, rank, joined, expiration, age_asof_compute, is_senior_scope, is_cadet_scope, promotion, es_summary, detail
     FROM computed_member WHERE capid = $1`, [capid])
  const m = mres.rows[0]
  if (!m) return null

  const [training, seniorAwards, cadetAwards, flights, acts, meta, orgs, esClient] = await Promise.all([
    pool.query<{ type_crs: string; completed: Date | null }>('SELECT type_crs, completed FROM training WHERE capid = $1', [capid]),
    pool.query<{ award: string; completed: Date | null }>('SELECT award, completed FROM senior_awards WHERE capid = $1', [capid]),
    pool.query<{ award: string; completed: Date | null }>('SELECT award, completed FROM cadet_awards WHERE capid = $1', [capid]),
    pool.query<{ syllabus: string; flt_date: Date | null }>('SELECT syllabus, flt_date FROM o_flight WHERE capid = $1', [capid]),
    pool.query<{ type: string; location: string | null; completed: Date | null }>('SELECT type, location, completed FROM cadet_activities WHERE capid = $1 ORDER BY completed DESC', [capid]),
    pool.query<{ d: Date | null }>(`SELECT download_date AS d FROM ingest_runs WHERE status = 'succeeded' AND download_date IS NOT NULL ORDER BY id DESC LIMIT 1`),
    loadOrgInfo([m.orgid]),
    pool.connect(),
  ])
  let esInput
  try { esInput = await loadMemberEsDataset(esClient, capid) } finally { esClient.release() }

  const asOf = isoDate(meta.rows[0]?.d ?? null)
  const trainings = training.rows.map(t => ({ type: t.type_crs, completed: realDate(t.completed) }))
  const latest = (re: RegExp) => trainings.filter(t => re.test(t.type) && t.completed).map(t => t.completed!).sort().pop() ?? null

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
    if (m.is_senior_scope) ({ path: senior, openTasks } = await seniorPath(m))
    const ids: Record<string, number> = { 'WRIGHT BROTHERS': 4, MITCHELL: 10, EARHART: 14, EAKER: 20, SPAATZ: 21 }
    achievements = cadetAwards.rows.flatMap(a => (ids[a.award] ? [{ id: ids[a.award]!, approved: realDate(a.completed) }] : []))
  }

  // Emergency services
  const es = buildDataset(esInput)
  const quals = m.es_summary?.qualifications ?? []
  const qual = (q: Jsonified<(typeof quals)[number]>): EsQual => {
    const until = realDate(q.expiration)
    return { achvId: q.achvId, ...splitQual(q.name), until, daysLeft: daysTo(until, now), evaluator: q.isSkillsEvaluator }
  }
  const active = quals.filter(q => q.status === 'Active').map(qual)
  const held = active.filter(q => q.daysLeft === null || q.daysLeft >= 0)
  const expired = [...active.filter(q => q.daysLeft !== null && q.daysLeft < 0), ...quals.filter(q => q.status === 'Expired').map(qual)]
  const training_: EsTrainee[] = quals.filter(q => q.status === 'Training').map(q => {
    const tasks = getEsAchievementTasks(es, q.achvId, capid).flatMap(s => s.tasks)
    const open = tasks.find(t => !t.completed)
    return { achvId: q.achvId, ...splitQual(q.name), done: tasks.filter(t => t.completed).length, total: tasks.length, nextTask: open?.taskName ?? null, until: realDate(q.expiration) }
  }).sort((a, b) => b.done / (b.total || 1) - a.done / (a.total || 1))

  // Currency
  const currency: CurrencyItem[] = []
  const push = (key: string, label: string, until: string | null, windowDays: number | null, note: string | null = null) => {
    const daysLeft = daysTo(until, now)
    // Still good when CAPWATCH was pulled, past now: it may well have been renewed since.
    const state = daysLeft !== null && daysLeft < 0 && asOf !== null && until! >= asOf ? 'check' : stateOf(daysLeft)
    currency.push({ key, label, state, until, daysLeft, windowDays, note })
  }
  push('membership', 'Membership', realDate(m.expiration), 365)
  const age = m.age_asof_compute
  const basic = latest(m.is_cadet_scope ? /^Cadet Protection - (Cadet|Basic) Course/i : /^Cadet Protection - Basic Course/i)
  const advanced = latest(/^Cadet Protection - Advanced Course/i)
  if (!m.is_cadet_scope || (age ?? 0) >= 17) {
    // Advanced renews in lieu of Basic once Basic is on record (CAPR 60-2 3.2.4); every 12 months (3.2, 3.3).
    const done = basic !== null && advanced !== null && advanced > basic ? advanced : basic ?? advanced
    if (done) push('cadet-protection', 'Cadet Protection', addMonths(done, 12), 365, advanced !== null && advanced === done ? 'Advanced Course' : m.is_cadet_scope ? 'Cadet Course' : 'Basic Course')
    else currency.push({ key: 'cadet-protection', label: 'Cadet Protection', state: m.is_cadet_scope && (age ?? 0) < 18 ? 'open' : 'missing', until: null, daysLeft: null, windowDays: 365, note: m.is_cadet_scope ? 'Due before you turn 18' : 'Not on record' })
  }
  for (const q of [...held, ...expired].filter(q => q.until !== null)) push(`es-${q.achvId}`, q.code || q.name, q.until, 1095, q.code ? q.name : null)
  currency.sort((a, b) => (a.key === 'membership' ? -2 : a.key === 'cadet-protection' ? -1 : 0) - (b.key === 'membership' ? -2 : b.key === 'cadet-protection' ? -1 : 0) || (a.daysLeft ?? 9e9) - (b.daysLeft ?? 9e9))

  // Next up: what lapses first, then what is ready, then what builds.
  const nextUp: NextUp[] = []
  const thing = (c: CurrencyItem) => (c.key === 'membership' ? 'your membership' : c.key === 'cadet-protection' ? 'Cadet Protection training' : c.note ?? c.label)
  for (const c of currency) {
    if (c.state === 'overdue') nextUp.push({ tone: 'act', title: `Renew ${thing(c)}`, detail: `Ran out ${fmt(c.until!)}.` })
    else if (c.state === 'check') nextUp.push({ tone: 'act', title: `Check that ${thing(c)} is renewed`, detail: `It came due ${fmt(c.until!)}, after these records were pulled.` })
    else if (c.state === 'soon') nextUp.push({ tone: 'act', title: `Renew ${thing(c)}`, detail: `Runs out ${fmt(c.until!)}, ${plural(c.daysLeft!, 'day')} from now.` })
    else if (c.state === 'missing') nextUp.push({ tone: 'act', title: `Complete ${thing(c)}`, detail: 'Not on record.' })
  }
  if (senior) {
    if (senior.promotion?.eligible) nextUp.push({ tone: 'ready', title: `Ask about promotion to ${senior.promotion.nextGrade}`, detail: 'Every requirement on record is met. Your commander submits it.' })
    const lv = senior.levels.find(l => l.state === 'pending')
    if (lv) nextUp.push({ tone: 'ready', title: `${lv.name} is waiting for approval`, detail: 'Your part is done.' })
    for (const t of training_.filter(t => t.total > 0 && t.done === t.total)) nextUp.push({ tone: 'ready', title: `Check on ${t.name}`, detail: `All ${t.total} tasks show as signed, but it’s still listed as training. Ops Quals will show what it’s waiting for.` })
    for (const t of training_.filter(t => t.done > 0 && t.done < t.total).slice(0, 1)) nextUp.push({ tone: 'build', title: `Finish ${t.name}`, detail: `${t.done} of ${t.total} tasks signed.${t.nextTask ? ` Next: ${t.nextTask.trim()}.` : ''}` })
    const w = senior.levels.find(l => l.state === 'working')
    if (w) nextUp.push({ tone: 'build', title: `Work on ${w.name}`, detail: `${w.tasksTotal ? `${w.tasksDone} of ${w.tasksTotal} done. ` : ''}${openTasks[0] ? `Next: ${openTasks[0]}.` : ''}`.trim() })
    const enrolled = senior.tracks.find(t => t.rating === 'NONE' && t.hasDuty)
    if (enrolled) nextUp.push({ tone: 'build', title: `Earn your ${enrolled.name} Technician rating`, detail: 'You are enrolled and already hold the duty.' })
  }

  const best = senior?.tracks[0]
  const org = orgs.get(m.orgid)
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
    duties,
    ribbons: ribbonsOnRecord({ isCadet: m.is_cadet_scope, training: trainings, seniorAwards: seniorAwards.rows.map(a => ({ award: a.award, completed: realDate(a.completed) })), achievements, rating: best?.rating ?? 'NONE', ratingSince: senior?.tracks.filter(t => t.rating !== 'NONE').map(t => t.since).filter((d): d is string => d !== null).sort()[0] ?? null }),
    nextUp, currency,
    es: { held, training: training_, expired },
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

export function registerRecordRoutes(app: FastifyInstance): void {
  app.get('/api/record', { preHandler: requireAuth }, handleRecord)
  app.get('/api/record/:capid', { preHandler: requireAuth }, handleRecord)
}
