/** Loads what a rating can be checked against, for one member or a whole unit. */

import type { DatabaseReader } from '../db/snapshot.js'
import type { Jsonified } from '../domain/computedTypes.js'
import type { LevelsProgress } from '../domain/senior.js'
import { TRACK_COURSES, TRACK_QUALS, type TrackFacts } from '../domain/tracks.js'
import { isoDate } from './util.js'

type FromFiles = Pick<TrackFacts, 'duties' | 'training' | 'awards' | 'es' | 'esNow'>
export async function loadTrackFiles(capids: readonly number[], db: DatabaseReader): Promise<(capid: number) => FromFiles> {
  const [duties, training, awards, quals] = await Promise.all([
    db.query<{ capid: number; duty: string; lvl: string | null; since: Date | null; asst: boolean | null }>('SELECT capid, duty, lvl, date_mod AS since, asst FROM duty_positions WHERE capid = ANY($1::int[])', [capids]),
    db.query<{ capid: number; name: string; done: Date | null }>('SELECT capid, trim(type_crs) AS name, max(completed) AS done FROM training WHERE capid = ANY($1::int[]) AND trim(type_crs) = ANY($2::text[]) GROUP BY 1, 2', [capids, TRACK_COURSES]),
    db.query<{ capid: number; award: string }>('SELECT DISTINCT capid, upper(trim(award)) AS award FROM senior_awards WHERE capid = ANY($1::int[])', [capids]),
    // The records themselves, not the member's qualification list: that list has no pilot
    // ratings, shows a lapsed one being retrained as training only, and drops old ones.
    db.query<{ capid: number; achv_id: number; now: boolean }>("SELECT capid, achv_id, bool_or(upper(status) = 'ACTIVE') AS now FROM mbr_achievements WHERE capid = ANY($1::int[]) AND achv_id = ANY($2::int[]) AND upper(status) IN ('ACTIVE', 'EXPIRED') GROUP BY 1, 2", [capids, TRACK_QUALS]),
  ])
  const d = new Map<number, { title: string; since: string | null; level: string | null; asst: boolean }[]>(), t = new Map<number, Map<string, string | null>>(), a = new Map<number, Set<string>>()
  for (const r of duties.rows) { const l = d.get(r.capid) ?? []; l.push({ title: r.duty.trim(), since: isoDate(r.since), level: r.lvl, asst: r.asst === true }); d.set(r.capid, l) }
  for (const r of training.rows) { const m = t.get(r.capid) ?? new Map<string, string | null>(); m.set(r.name, isoDate(r.done)); t.set(r.capid, m) }
  for (const r of awards.rows) { const s = a.get(r.capid) ?? new Set<string>(); s.add(r.award); a.set(r.capid, s) }
  const held = new Map<number, Set<number>>(), now = new Map<number, Set<number>>()
  const add = (to: Map<number, Set<number>>, capid: number, id: number) => { const s = to.get(capid) ?? new Set<number>(); s.add(id); to.set(capid, s) }
  for (const r of quals.rows) { add(held, r.capid, r.achv_id); if (r.now) add(now, r.capid, r.achv_id) }
  return capid => ({ es: held.get(capid) ?? new Set(), esNow: now.get(capid) ?? new Set(), duties: d.get(capid) ?? [], training: t.get(capid) ?? new Map(), awards: a.get(capid) ?? new Set() })
}

const PARTS = [['L1'], ['L2P1', 'L2P2'], ['L3'], ['L4'], ['L5']] as const
export function trackFacts(files: FromFiles, lp: Jsonified<LevelsProgress> | LevelsProgress | null, today: string): TrackFacts {
  return {
    today, ...files,
    levels: new Set(PARTS.flatMap((ids, i) => (lp !== null && ids.every(id => lp[id].status === 'completed') ? [i + 1] : []))),
  }
}
