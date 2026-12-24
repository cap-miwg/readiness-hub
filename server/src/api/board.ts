/**
 * GET /api/board/:orgid?sub=1: one compact row per member plus unit facts,
 * for the Squadron, Cadets and Seniors pages at squadron, group or wing level.
 * GET /api/find?q=: member lookup by name or CAP ID.
 *
 * Open to every signed-in member by design: members help each other best when
 * they can see what is needed. Birth dates, contact details and parent
 * information never leave the server here.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { pool } from '../db/pool.js'
import { requireAuth } from '../auth/guard.js'
import { snapshotRoute, type DatabaseReader } from '../db/snapshot.js'
import type { ComputedEsSummary, ComputedMemberDetail, ComputedPromotion, Jsonified } from '../domain/computedTypes.js'
import type { LevelsProgress } from '../domain/senior.js'
import { TEAM_ACHV_IDS, teamCounts } from '../domain/esUnit.js'
import { buildTrainingIndex, protectionToday, type TrainingEntry, type TrainingRecord } from '../domain/cadetProtection.js'
import type { UnitOrgStatsMetrics } from '../domain/orgStats.js'
import type { Board, BoardCurrency, BoardMember, BoardUnit, FoundMember, NearbyUnit } from '../shared/boardContracts.js'
import { CADET_STEPS, LEADER_CONFIRMS } from '../record/cadetProgram.js'
import { ageToday, daysTo, promotionToday, realDate, splitQual, stateOf, stillOpen, tidyGrade, trackName } from './record.js'
import { resolveOrgScope } from './orgs.js'
import { loadOrgInfo, loadOrgSettings, loadPlaces } from './scope.js'
import { isCommandHqType, isoDate, normalizeUnit, unitLabel } from './util.js'
import { miles } from '../domain/places.js'
import { safetyToday } from '../domain/safety.js'
import { nextRating } from '../domain/tracks.js'
import type { TrackRating } from '../shared/trackContracts.js'
import { loadTrackFiles, trackFacts } from './trackFacts.js'

interface Row {
  capid: number; orgid: number; name_last: string; name_first: string; rank: string; joined: Date | null; expiration: Date | null
  dob: Date | null; is_senior_scope: boolean; is_cadet_scope: boolean
  level_progress: Jsonified<LevelsProgress> | null; promotion: ComputedPromotion | null
  next_achv_id: number | null; tig_complete_on: Date | null; hfz_valid_until: Date | null; last_promotion_on: Date | null
  es_summary: ComputedEsSummary | null; detail: ComputedMemberDetail
}

const LEVELS = [['L1'], ['L2P1', 'L2P2'], ['L3'], ['L4'], ['L5']] as const
type LevelKey = (typeof LEVELS)[number][number]
/** The levels still to finish for the next grade, in the words a member would use. */
export function levelsMissing(required: string, lp: Jsonified<LevelsProgress> | null): string[] {
  const open = (id: LevelKey) => lp === null || lp[id].status !== 'completed'
  // "Level 1 + Level 2 (Part 1)" names its parts; "Level 3" means everything above what is already complete, up to 3.
  if (required.includes('+')) return [open('L1') && 'Level 1', open('L2P1') && 'Level 2 Part 1'].filter((x): x is string => x !== false)
  const have = LEVELS.map(ids => !ids.some(open)).lastIndexOf(true) + 1
  return LEVELS.slice(have, Number(required.replace(/\D/g, '')) || 0).map((ids, i) => {
    const left = ids.filter(open)
    return `Level ${have + i + 1}${ids.length === 2 && left.length === 1 ? ` Part ${left[0] === 'L2P1' ? 1 : 2}` : ''}`
  })
}
const short = (label: string) => label.split('-').slice(1).join('-')

export function boardMember(m: Row, duty: string | null, training: TrainingEntry | undefined, asOf: string | null, now: Date, safety?: BoardMember['safety'], files?: Parameters<typeof trackFacts>[0]): BoardMember {
  const due: BoardCurrency[] = []
  const add = (key: BoardCurrency['key'], label: string, until: string | null) => {
    const daysLeft = daysTo(until, now)
    let state = stateOf(daysLeft)
    if (state === 'overdue' && asOf !== null && until !== null && until >= asOf) state = 'check'
    if (state !== 'good' && state !== 'open') due.push({ key, label, state, until, daysLeft })
  }
  add('membership', 'Membership', realDate(m.expiration))
  const age = ageToday(m.dob, now)
  const adult = !m.is_cadet_scope || (age ?? 0) >= 18
  const cp = protectionToday(training, m.joined, !m.is_cadet_scope)
  const cpUntil = cp.kind === 'none' ? null : isoDate(cp.until)
  if (adult) {
    if (cp.kind === 'none' || (cp.kind === 'due-by' && !stillOpen(cpUntil!, asOf, now))) due.push({ key: 'cadet-protection', label: 'Cadet Protection', state: 'missing', until: null, daysLeft: null })
    else add('cadet-protection', 'Cadet Protection', cpUntil)
  }
  const quals = m.es_summary?.qualifications ?? []
  const code = (name: string) => { const q = splitQual(name); return q.code || q.name }
  for (const q of quals) if (q.status === 'Active') add('es', code(q.name), realDate(q.expiration))
  const live = (q: (typeof quals)[number]) => { const d = daysTo(realDate(q.expiration), now); return d === null || d >= 0 }

  const base: BoardMember = {
    capid: m.capid, first: m.name_first, last: m.name_last, grade: tidyGrade(m.rank), kind: m.is_cadet_scope ? 'cadet' : 'senior', orgid: m.orgid, duty, due,
    // The dashboard list leaves GES out once it is held; the full list has everything.
    es: { held: m.detail.esAll.filter(q => q.status === 'Active' && live(q)).map(q => code(q.name)), training: quals.filter(q => q.status === 'Training').map(q => code(q.name)) },
    ...(safety ? { safety } : {}),
  }
  if (m.is_cadet_scope) {
    const step = m.next_achv_id === null ? 21 : m.next_achv_id - 1
    const def = CADET_STEPS[Math.min(step, 20)]!
    const until = realDate(m.hfz_valid_until)
    // Two of these run on dates, so a stored "done" can lapse between loads: fitness
    // after 180 days, and Cadet Protection for a cadet who is 18 today.
    const reqs = (m.detail.cadet?.nextRequirements?.requirements ?? []).filter(r => r.key !== 'timeInGrade' && r.key !== 'cadetProtection')
      .map(r => ({ key: r.key as string, done: r.completed && !(r.key === 'physicalFitness' && until !== null && daysTo(until, now)! < 0) }))
    if (adult) reqs.push({ key: 'cadetProtection', done: cp.kind === 'credit' && daysTo(cpUntil, now)! >= 0 })
    const open = step === 21 ? [] : reqs.filter(r => !r.done).map(r => r.key)
    const timeOn = step === 0 || step === 20 || step === 21 ? null : isoDate(m.tig_complete_on)
    base.cadet = {
      step, phase: def.phase, nextName: def.name, nextGrade: def.grade, newGrade: step === 0 || def.grade !== CADET_STEPS[step - 1]?.grade,
      todo: open.filter(k => !LEADER_CONFIRMS.has(k)), review: open.filter(k => LEADER_CONFIRMS.has(k)),
      done: reqs.length - open.length, total: reqs.length,
      timeOn, timeMet: timeOn === null || daysTo(timeOn, now)! <= 0, lastPromotion: isoDate(m.last_promotion_on), fitnessUntil: until,
    }
  } else {
    const lp = m.level_progress
    const done = LEVELS.map(ids => lp !== null && ids.every(id => lp[id].status === 'completed'))
    const firstOpen = done.indexOf(false)
    const p = promotionToday(m.promotion, now, { joined: m.joined, age })
    const level = p?.gates.find(g => g.key === 'level')
    const facts = files && trackFacts(files, lp, m.detail, isoDate(now)!)
    base.senior = {
      level: done.lastIndexOf(true) + 1, working: firstOpen < 0 ? null : firstOpen + 1,
      pending: lp !== null && LEVELS.some(ids => ids.some(id => lp[id].approvalStatus === 'pending')),
      nextGrade: p?.nextGrade ?? null, eligible: p?.eligible ?? false, open: p?.gates.filter(g => !g.met).map(g => g.key) ?? [], earliest: p?.earliest ?? null,
      missing: level && !level.met ? levelsMissing(level.label, lp) : [],
      tracks: (m.detail.senior?.tracks ?? []).map(t => {
        const rating = (['TECHNICIAN', 'SENIOR', 'MASTER'].includes(t.level) ? t.level : 'NONE') as TrackRating
        const next = facts && nextRating(t.name, rating, realDate(t.date), facts)
        return { name: trackName(t.name), rating, ready: next?.ready ? ({ TECHNICIAN: 'Technician', SENIOR: 'Senior', MASTER: 'Master' } as const)[next.to] : null }
      }),
    }
  }
  return base
}

const DAYS: Record<string, string> = { SUNDAY: 'Sundays', MONDAY: 'Mondays', TUESDAY: 'Tuesdays', WEDNESDAY: 'Wednesdays', THURSDAY: 'Thursdays', FRIDAY: 'Fridays', SATURDAY: 'Saturdays' }
function meetsText(day: string | null, time: string | null): string | null {
  const d = day ? DAYS[day.trim().toUpperCase()] : undefined
  if (!d) return null
  const t = time?.trim().replace(/^(\d{2}):?(\d{2})\s*-\s*(\d{2}):?(\d{2})$/, '$1$2 to $3$4')
  return t ? `${d}, ${t}` : d
}

async function handleBoard(req: FastifyRequest, reply: FastifyReply, db: DatabaseReader): Promise<void> {
  const q = req.query as Record<string, unknown>
  if (q['sub'] !== undefined) (req.query as Record<string, unknown>)['descendants'] = q['sub']
  const ctx = await resolveOrgScope(req, reply, db)
  if (ctx === null) return
  const now = new Date()
  const ids = [...ctx.scopeOrgids]

  // One unit on its own can be compared with its neighbors; a group or wing already lists them.
  const alone = !ctx.descendants
  const everyone = [...new Set(ctx.closure.filter(c => c.descendant > 0).map(c => c.descendant))]
  const [members, duties, training, meta, orgRows, meetings, commanders, computed, web, onTeams, places, safe, safeMonths, uplineRows, settings] = await Promise.all([
    db.query<Row>(`SELECT c.capid, c.orgid, c.name_last, c.name_first, c.rank, c.joined, c.expiration, m.dob, c.is_senior_scope, c.is_cadet_scope, c.level_progress, c.promotion,
        c.next_achv_id, c.tig_complete_on, c.hfz_valid_until, c.last_promotion_on, c.es_summary, c.detail
      FROM computed_member c LEFT JOIN members m ON m.capid = c.capid
      WHERE c.orgid = ANY($1::int[]) AND (c.is_senior_scope OR c.is_cadet_scope) ORDER BY c.name_last, c.name_first, c.capid`, [ids]),
    db.query<{ capid: number; duty: string; held: number }>(`SELECT DISTINCT ON (d.capid) d.capid, d.duty, d.held_at_orgid AS held FROM computed_member_duty d JOIN computed_member m USING (capid)
      WHERE m.orgid = ANY($1::int[]) ORDER BY d.capid, d.asst, (trim(d.duty) ILIKE 'commander') DESC, (trim(d.duty) ~* '^(deputy commander|cadet commander|chief of staff)') DESC, (d.held_at_orgid = m.orgid) DESC, d.duty`, [ids]),
    db.query<TrainingRecord>(`SELECT t.capid, t.type_crs AS "typeCrs", t.completed FROM training t JOIN computed_member m USING (capid)
      WHERE m.orgid = ANY($1::int[]) AND (t.type_crs ILIKE 'Cadet Protection%' OR t.type_crs ILIKE 'CPPT%')`, [ids]),
    db.query<{ d: Date | null }>(`SELECT download_date AS d FROM ingest_runs WHERE status = 'succeeded' AND download_date IS NOT NULL ORDER BY id DESC LIMIT 1`),
    db.query<{ orgid: number; name: string; type: string | null; next_level: number | null; region: string; wing: string; unit: string }>('SELECT orgid, name, type, next_level, region, wing, unit FROM organizations WHERE orgid = ANY($1::int[]) OR orgid IN (SELECT next_level FROM organizations WHERE orgid = ANY($1::int[]))', [ids]),
    db.query<{ orgid: number; meet_day: string | null; meet_time: string | null }>('SELECT orgid, meet_day, meet_time FROM org_meetings WHERE orgid = ANY($1::int[])', [ids]),
    db.query<{ orgid: number; capid: number; date_asg: Date | null; name_last: string; name_first: string; rank: string }>('SELECT orgid, capid, date_asg, name_last, name_first, rank FROM commanders WHERE orgid = ANY($1::int[])', [ids]),
    db.query<{ orgid: number; scope: string; org_stats: Jsonified<UnitOrgStatsMetrics> | null; senior_count: number; cadet_count: number }>(
      `SELECT orgid, scope, org_stats, senior_count, cadet_count FROM computed_org WHERE orgid = ANY($1::int[])`, [ids]),
    db.query<{ contact: string }>(`SELECT contact FROM org_contact WHERE orgid = $1 AND type = 'URL' ORDER BY priority LIMIT 1`, [ctx.orgid]),
    // Who can fill a team seat today, not on the day of the last load.
    db.query<{ capid: number; achvId: number; orgid: number }>(`SELECT DISTINCT a.capid, a.achv_id AS "achvId", c.orgid FROM mbr_achievements a JOIN computed_member c USING (capid) JOIN members m USING (capid)
      WHERE c.orgid = ANY($1::int[]) AND upper(a.status) = 'ACTIVE' AND a.achv_id = ANY($2::int[]) AND (a.expiration IS NULL OR a.expiration < '1950-01-01' OR a.expiration >= $3::date)
        AND upper(m.mbr_status) = 'ACTIVE' AND upper(m.type) NOT IN ('PATRON', 'CADET SPONSOR')`, [alone ? everyone : ids, TEAM_ACHV_IDS, isoDate(now)]),
    loadPlaces(everyone, db),
    db.query<{ capid: number; last: Date | null }>(`SELECT s.capid, max(s.date_completed) AS last FROM safety_education s JOIN computed_member c USING (capid)
      WHERE c.orgid = ANY($1::int[]) AND s.date_completed <= $2::date GROUP BY s.capid`, [ids, isoDate(now)]),
    // Each month against the members of today who had joined by then.
    db.query<{ month: Date; done: number; of: number }>(`WITH months AS (SELECT generate_series(date_trunc('month', $2::date) - interval '11 months', date_trunc('month', $2::date), interval '1 month')::date AS month),
        people AS (SELECT capid, joined FROM computed_member WHERE orgid = ANY($1::int[]) AND (is_senior_scope OR is_cadet_scope)),
        credit AS (SELECT DISTINCT capid, date_trunc('month', date_completed)::date AS month FROM safety_education)
      SELECT m.month, count(c.capid)::int AS done, count(p.capid)::int AS of FROM months m
      JOIN people p ON p.joined IS NULL OR p.joined < m.month + interval '1 month' LEFT JOIN credit c ON c.capid = p.capid AND c.month = m.month
      WHERE EXISTS (SELECT 1 FROM safety_education) GROUP BY m.month ORDER BY m.month`, [ids, isoDate(now)]),
    db.query<{ capid: number; name_first: string; name_last: string; rank: string; duty: string; orgid: number }>(`SELECT d.capid, m.name_first, m.name_last, m.rank, trim(d.duty) AS duty, d.orgid FROM duty_positions d JOIN members m USING (capid)
      WHERE d.orgid = (SELECT next_level FROM organizations WHERE orgid = $1 LIMIT 1) AND NOT coalesce(d.asst, false) AND upper(m.mbr_status) = 'ACTIVE'
        AND upper(trim(d.duty)) IN ('EMERGENCY SERVICES OFFICER', 'DIRECTOR OF EMERGENCY SERVICES') ORDER BY d.duty, m.name_last`, [ctx.orgid]),
    loadOrgSettings(db),
  ])

  const asOf = isoDate(meta.rows[0]?.d ?? null)
  const dutyOf = new Map(duties.rows.map(d => [d.capid, d.duty]))
  const trainingOf = buildTrainingIndex(training.rows)
  const orgOf = new Map(orgRows.rows.map(o => [o.orgid, o]))
  const label = (o: { region: string; wing: string; unit: string }) => unitLabel(o.region, o.wing, o.unit)
  const cc = new Map(commanders.rows.map(c => [c.orgid, c]))
  const meets = new Map(meetings.rows.map(m => [m.orgid, meetsText(m.meet_day, m.meet_time)]))
  const self = orgOf.get(ctx.orgid)
  const parent = self?.next_level != null && ctx.orgid !== ctx.anchorOrgid ? orgOf.get(self.next_level) : undefined
  const mine = computed.rows.find(c => c.orgid === ctx.orgid && c.scope === (ctx.descendants ? 'subtree' : 'self'))

  const here = places.get(ctx.orgid)?.at ?? null
  const hidden = new Set(settings.excludedUnits.map(normalizeUnit))
  let nearby: NearbyUnit[] = []
  if (alone && here && !isCommandHqType(self?.type ?? '')) {
    const info = await loadOrgInfo(everyone, db)
    nearby = everyone.flatMap(id => {
      const o = info.get(id), p = places.get(id)
      if (id === ctx.orgid || !o || !p?.at || isCommandHqType(o.type) || hidden.has(normalizeUnit(o.unit))) return []
      const t = teamCounts(onTeams.rows.filter(r => r.orgid === id))
      return [{ orgid: id, name: o.name.trim(), label: short(unitLabel(o.region, o.wing, o.unit)), city: p.city, miles: Math.round(miles(here, p.at)), ground: t.ground, udf: t.udf, aircrew: t.aircrew, suas: t.suas }]
    }).sort((a, b) => a.miles - b.miles || a.label.localeCompare(b.label))
  }
  const loaded = safeMonths.rows.length > 0
  const trackFiles = await loadTrackFiles(members.rows.filter(m => !m.is_cadet_scope).map(m => m.capid), db)
  const safeOf = new Map(safe.rows.map(r => [r.capid, isoDate(r.last)]))
  const today = isoDate(now)!

  const units: BoardUnit[] = !ctx.descendants ? [] : computed.rows.filter(c => c.scope === 'self' && c.orgid !== ctx.orgid).flatMap(c => {
    const o = orgOf.get(c.orgid)
    if (!o || isCommandHqType(o.type ?? '')) return []
    const up = o.next_level === null ? undefined : orgOf.get(o.next_level)
    const series = strengthOf(c.org_stats)
    const last = series[series.length - 1], year = series[series.length - 13]
    const who = cc.get(c.orgid)
    const teams = teamCounts(onTeams.rows.filter(r => r.orgid === c.orgid))
    return [{
      orgid: c.orgid, name: o.name.trim(), label: short(label(o)), type: o.type ?? '', group: up && up.orgid !== ctx.orgid ? up.name.trim() : null,
      seniors: c.senior_count, cadets: c.cadet_count, change12: last && year ? last.senior + last.cadet - year.senior - year.cadet : null,
      commander: who ? `${who.rank} ${who.name_last}` : null, meets: meets.get(c.orgid) ?? null, city: places.get(c.orgid)?.city ?? null,
      ground: teams.ground, aircrew: teams.aircrew, suas: teams.suas,
    }]
  }).sort((a, b) => a.label.localeCompare(b.label))

  const boss = cc.get(ctx.orgid)
  const body: Board = {
    org: {
      orgid: ctx.orgid, name: self?.name.trim() ?? '', label: self ? label(self) : '', type: self?.type ?? '', command: isCommandHqType(self?.type ?? ''),
      parent: parent ? { orgid: parent.orgid, name: parent.name.trim() } : null, meets: meets.get(ctx.orgid) ?? null, city: places.get(ctx.orgid)?.city ?? null,
      website: web.rows[0]?.contact.trim() || null,
      commander: boss ? { capid: boss.capid, name: `${boss.name_first} ${boss.name_last}`, grade: boss.rank, since: realDate(boss.date_asg) } : null,
    },
    sub: ctx.descendants, asOf,
    members: members.rows.map(m => boardMember(m, dutyOf.get(m.capid) ?? null, trainingOf.get(m.capid), asOf, now, loaded ? safetyToday(safeOf.get(m.capid) ?? null, today).kind : undefined, m.is_cadet_scope ? undefined : trackFiles(m.capid))),
    units, teams: teamCounts(alone ? onTeams.rows.filter(r => r.orgid === ctx.orgid) : onTeams.rows), strength: strengthOf(mine?.org_stats ?? null),
    safety: loaded ? safeMonths.rows.map(r => ({ month: isoDate(r.month)!.slice(0, 7), done: r.done, of: r.of })) : null, nearby,
    esUpline: uplineRows.rows.map(r => ({ capid: r.capid, name: `${r.name_first} ${r.name_last}`, grade: tidyGrade(r.rank), title: r.duty, unit: orgOf.get(r.orgid)?.name.trim() ?? '' })),
  }
  reply.send(body)
}

function strengthOf(stats: Jsonified<UnitOrgStatsMetrics> | null): Board['strength'] {
  return (stats?.monthlyData ?? []).slice(-25).map(p => ({ month: isoDate(p.date)!.slice(0, 7), senior: p.senior.total, cadet: p.cadet.total }))
}

async function handleFind(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const q = String((req.query as { q?: unknown }).q ?? '').trim().slice(0, 60)
  if (q.length < 2) { reply.send([]); return }
  const words = q.toLowerCase().replace(/[%_\\,]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 4)
  if (words.length === 0) { reply.send([]); return }
  const res = await pool.query<{ capid: number; name_first: string; name_last: string; rank: string; orgid: number }>(
    `SELECT capid, name_first, name_last, rank, orgid FROM computed_member
     WHERE ${words.map((_, i) => `(lower(name_first || ' ' || name_last) LIKE '%' || $${i + 1} || '%' OR capid::text LIKE $${i + 1} || '%')`).join(' AND ')}
     ORDER BY (lower(name_last) LIKE $1 || '%') DESC, name_last, name_first LIMIT 12`, words)
  const info = await loadOrgInfo([...new Set(res.rows.map(r => r.orgid))])
  const out: FoundMember[] = res.rows.map(r => { const o = info.get(r.orgid); return { capid: r.capid, name: `${r.name_first} ${r.name_last}`, grade: tidyGrade(r.rank), unit: o ? o.name.trim() : '' } })
  reply.send(out)
}

export function registerBoardRoutes(app: FastifyInstance): void {
  // One snapshot, so a nightly load can never mix old and new records on a page.
  app.get('/api/board/:orgid', { preHandler: requireAuth }, snapshotRoute(handleBoard))
  app.get('/api/find', { preHandler: requireAuth }, handleFind)
}
