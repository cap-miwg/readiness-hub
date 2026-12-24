/** GET /api/orgs/:orgid/staff: the staff chart of one unit, from today's records. */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { requireAuth } from '../auth/guard.js'
import { snapshotRoute, type DatabaseReader } from '../db/snapshot.js'
import { buildCommittees, buildStaffChart, type StaffDuty } from '../domain/staffChart.js'
import type { StaffPerson, StaffResponse, StaffUnit } from '../shared/staffContracts.js'
import { resolveOrgScope } from './orgs.js'
import { tidyGrade } from './record.js'
import { loadOrgSettings, loadPlaces } from './scope.js'
import { normalizeUnit, unitLabel } from './util.js'

interface Named { capid: number; name_first: string; name_last: string; rank: string | null }
const person = (r: Named, asst = false): StaffPerson => ({ capid: r.capid, name: `${r.name_first} ${r.name_last}`.trim(), grade: tidyGrade(r.rank ?? ''), asst })

async function handleStaff(req: FastifyRequest, reply: FastifyReply, db: DatabaseReader): Promise<void> {
  const ctx = await resolveOrgScope(req, reply, db)
  if (ctx === null) return
  const id = ctx.orgid
  const below = [...new Set(ctx.closure.filter(c => c.ancestor === id).map(c => c.descendant))]

  const [held, orgs, commanders, free, strength, settings, unlisted, seats, places] = await Promise.all([
    db.query<Named & { duty: string; area: string | null; asst: boolean | null; cadet: boolean }>(
      `SELECT d.capid, m.name_first, m.name_last, m.rank, d.duty, d.funct_area AS area, d.asst, d.cadet
       FROM (SELECT capid, duty, funct_area, asst, orgid, false AS cadet FROM duty_positions
             UNION ALL SELECT capid, duty, funct_area, asst, orgid, true FROM cadet_duty_positions) d
       JOIN members m USING (capid)
       WHERE d.orgid = $1 AND trim(d.duty) <> '' AND d.duty NOT LIKE '%#REF%' AND upper(m.mbr_status) = 'ACTIVE'
       ORDER BY m.name_last, m.name_first`, [id]),
    db.query<{ orgid: number; name: string; type: string | null; next_level: number | null; region: string; wing: string; unit: string }>(
      'SELECT orgid, name, type, next_level, region, wing, unit FROM organizations WHERE orgid = ANY($1::int[])', [below]),
    db.query<Named & { orgid: number; asst: boolean | null }>(
      `SELECT d.orgid, d.capid, d.asst, m.name_first, m.name_last, m.rank FROM duty_positions d JOIN members m USING (capid)
       WHERE upper(trim(d.duty)) = 'COMMANDER' AND NOT coalesce(d.asst, false) AND d.orgid = ANY($1::int[]) AND upper(m.mbr_status) = 'ACTIVE' ORDER BY m.name_last`, [below]),
    db.query<Named>(
      `SELECT c.capid, c.name_first, c.name_last, c.rank FROM computed_member c
       WHERE c.orgid = $1 AND c.is_senior_scope AND NOT EXISTS (SELECT 1 FROM duty_positions d WHERE d.capid = c.capid AND trim(d.duty) <> '') ORDER BY c.name_last, c.name_first`, [id]),
    db.query<{ orgid: number; seniors: number; cadets: number }>(
      `SELECT orgid, count(*) FILTER (WHERE is_senior_scope)::int AS seniors, count(*) FILTER (WHERE is_cadet_scope)::int AS cadets
       FROM computed_member WHERE orgid = ANY($1::int[]) GROUP BY orgid`, [below]),
    loadOrgSettings(db),
    db.query<{ n: number }>(`SELECT count(*)::int AS n FROM duty_positions d WHERE d.orgid = $1 AND NOT EXISTS (SELECT 1 FROM members m WHERE m.capid = d.capid)`, [id]),
    db.query<Named & { committee: string; chair: string | null }>(
      `SELECT c.capid, c.committee, c.chair, m.name_first, m.name_last, m.rank FROM mbr_committee c JOIN members m USING (capid)
       WHERE c.orgid = $1 AND trim(c.committee) <> '' AND upper(m.mbr_status) = 'ACTIVE' ORDER BY m.name_last, m.name_first`, [id]),
    loadPlaces(below, db),
  ])
  const sizeOf = new Map(strength.rows.map(r => [r.orgid, r]))

  const org = orgs.rows.find(o => o.orgid === id)
  const duties: StaffDuty[] = held.rows.map(r => ({ ...person(r, r.asst === true), duty: r.duty, area: r.area, cadet: r.cadet }))
  const chart = buildStaffChart({ type: org?.type ?? '', wing: org?.wing ?? '', hasCadets: (sizeOf.get(id)?.cadets ?? 0) > 0 }, duties)

  const hidden = new Set(settings.excludedUnits.map(normalizeUnit))
  const under = (up: number): StaffUnit[] => orgs.rows
    .filter(o => o.next_level === up && o.orgid !== up && !hidden.has(normalizeUnit(o.unit)))
    .map(o => ({
      orgid: o.orgid, name: o.name.trim(), label: unitLabel(o.region, o.wing, o.unit).split('-').slice(1).join('-'),
      city: places.get(o.orgid)?.city ?? null, seniors: sizeOf.get(o.orgid)?.seniors ?? 0, cadets: sizeOf.get(o.orgid)?.cadets ?? 0,
      commander: commanders.rows.filter(c => c.orgid === o.orgid).map(c => person(c)), units: under(o.orgid),
    }))
    // Groups before the squadrons that answer straight to the wing.
    .sort((a, b) => Number(b.units.length > 0) - Number(a.units.length > 0) || a.label.localeCompare(b.label))

  const boards = buildCommittees(org?.type ?? '', seats.rows.map(r => ({ ...person(r), committee: r.committee, chair: /^(1|true|y)/i.test(r.chair ?? '') })))
  const body: StaffResponse = { orgid: id, ...chart, ...boards, units: under(id), free: free.rows.map(r => person(r)), unlisted: unlisted.rows[0]?.n ?? 0 }
  reply.send(body)
}

export function registerStaffRoutes(app: FastifyInstance): void {
  app.get('/api/orgs/:orgid/staff', { preHandler: requireAuth }, snapshotRoute(handleStaff))
}
