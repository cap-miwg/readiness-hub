/**
 * Compute step, called by the ingest run with the staging suffix so computed
 * tables participate in the same atomic swap as the mirrors (ingest/run.ts
 * calls runCompute(client, INCOMING_SUFFIX, log) after the mirrors are staged
 * and before the swap transaction; anything named <table><suffix> rides the
 * swap).
 *
 * org_closure is rebuilt AFTER compute inside the swap transaction
 * (ingest/load.ts rebuildOrgClosure), so the subtree is derived here from the
 * staged organizations/members rows with the same buildOrgClosure helper the
 * ingest uses; both produce identical trees from identical inputs.
 *
 * asOf = new Date() is allowed here: compute time is a fact recorded in the
 * output. Read-time flags re-derive from the stored dates via timeSensitive.ts
 * (docs/ARCHITECTURE.md, Compute).
 *
 * Row assembly is factored into pure functions (assembleMemberRow,
 * assembleOrgRows) so the readiness output is testable without a database.
 */

import type pg from 'pg'
import { config } from '../config.js'
import { buildOrgClosure, UNASSIGNED_ORGID } from '../ingest/orgTree.js'
import { buildInsertStatements } from '../ingest/load.js'
import type { CellValue } from '../ingest/parse.js'
import {
  buildDataset,
  type Dataset,
  type DutyPositionRow,
  type MemberRow,
  type OrganizationRow,
} from './dataset.js'
import { loadDatasetInput } from './loadDataset.js'
import { deriveLevelPathMap, isSeniorMember, processSenior, type PromotionDetails } from './senior.js'
import {
  processCadet,
  publicAchievementNumber,
  tallyRequirements,
  type ProcessedCadet,
} from './cadet.js'
import { ageOn, addCalendarMonths } from './dates.js'
import { trackForDuty } from './dutyTrack.js'
import { buildEsQualifications, type EsQualification } from './es.js'
import { analyzeUnit } from './esUnit.js'
import { classifyMemberType, getMetricsForUnit } from './orgStats.js'
import type { LevelId } from './constants/index.js'
import {
  COMPUTED_MEMBER_COLUMNS,
  COMPUTED_MEMBER_DUTY_COLUMNS,
  COMPUTED_MEMBER_DUTY_TABLE,
  COMPUTED_MEMBER_TABLE,
  COMPUTED_MEMBER_TRACK_COLUMNS,
  COMPUTED_MEMBER_TRACK_TABLE,
  COMPUTED_ORG_COLUMNS,
  COMPUTED_ORG_TABLE,
  type CadetStateFacts,
  type ComputedEsSummary,
  type ComputedMemberDutyRow,
  type ComputedMemberRow,
  type ComputedMemberTrackRow,
  type ComputedOrgRow,
  type ComputedOrgScope,
  type ComputedPromotion,
  type Jsonified,
} from './computedTypes.js'

export interface ComputeLog {
  info: (msg: string) => void
}

/** JSONB payloads store Dates as ISO strings; round-trip once at assembly. */
function jsonify<T>(value: T): Jsonified<T> {
  return JSON.parse(JSON.stringify(value)) as Jsonified<T>
}

/**
 * Calendar-date string for a Date that is either UTC midnight (the parse
 * layer's convention) or local midnight (what pg returns for date columns);
 * either way the intended calendar date is preserved.
 */
function isoDate(d: Date): string {
  if (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  ) {
    return d.toISOString().slice(0, 10)
  }
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// --- Org compute context (anchor subtree without org_closure) ---

export interface OrgComputeContext {
  anchorOrgid: number
  /** Real orgids in the anchor subtree (excludes UNASSIGNED_ORGID). */
  subtreeOrgids: ReadonlySet<number>
  /** Ancestor -> descendants including self; the anchor's set includes UNASSIGNED_ORGID. */
  descendants: ReadonlyMap<number, ReadonlySet<number>>
}

/**
 * memberHomeOrgids: the UNFILTERED member home orgids
 * (loadDatasetInput allMemberHomeOrgids), so anchor derivation matches
 * ingest/run.ts deriveOrgTree exactly. dataset.members is already narrowed by
 * the org.member_types include list; deriving the LCA from it would move the
 * anchor when the list is narrowed and drop computed_org rows for orgs the
 * staged org_closure still serves. The dataset.members fallback exists for
 * fixtures that carry no separate raw member set.
 */
export function buildOrgComputeContext(
  dataset: Dataset,
  anchorOverride?: number,
  memberHomeOrgids?: Iterable<number>,
): OrgComputeContext {
  const tree = buildOrgClosure(
    dataset.organizations.map(o => ({ orgid: o.orgid, nextLevel: o.nextLevel })),
    memberHomeOrgids ?? dataset.members.map(m => m.orgid),
    anchorOverride,
  )
  const descendants = new Map<number, Set<number>>()
  for (const row of tree.closureRows) {
    let set = descendants.get(row.ancestorOrgid)
    if (!set) {
      set = new Set()
      descendants.set(row.ancestorOrgid, set)
    }
    set.add(row.descendantOrgid)
  }
  return { anchorOrgid: tree.anchorOrgid, subtreeOrgids: tree.subtreeOrgids, descendants }
}

// --- Cadet state facts ---

export function buildCadetStateFacts(processed: ProcessedCadet): CadetStateFacts {
  const tigEligibleOn = processed.tigCompleteOn !== null ? isoDate(processed.tigCompleteOn) : null
  const reqs = processed.nextRequirements
  if (processed.nextAchievement === null || reqs === null) {
    return {
      spaatzComplete: true,
      reqsReady: false,
      hfzCounted: false,
      hfzValidUntil: null,
      tigEligibleOn,
      hardDone: 0,
      controllableDone: 0,
      controllableTotal: 0,
      stateAtCompute: processed.promotion.state,
    }
  }

  const done = (key: string): boolean => reqs.requirements.some(r => r.key === key && r.completed)
  const tally = tallyRequirements(reqs.requirements)
  return {
    spaatzComplete: false,
    reqsReady: tally.controllableDone === tally.controllableTotal,
    hfzCounted: done('physicalFitness') && processed.hfz?.validUntil != null,
    hfzValidUntil: processed.hfzValidUntil !== null ? isoDate(processed.hfzValidUntil) : null,
    tigEligibleOn,
    noWait: processed.timeInGrade.requiredDays === 0,
    protectionValidUntil:
      done('cadetProtection') && processed.protectionValidUntil !== null
        ? isoDate(processed.protectionValidUntil)
        : null,
    hardDone: tally.hardDone,
    controllableDone: tally.controllableDone,
    controllableTotal: tally.controllableTotal,
    stateAtCompute: processed.promotion.state,
  }
}

// --- Senior promotable_on ---

/**
 * The date a senior becomes fully promotion-eligible assuming only time
 * remains: the later of the time in grade date and the membership-minimum date.
 * Null while a non-time requirement (level, duty position) is outstanding or a
 * required date is unknowable (no RankDate / no Joined).
 */
export function seniorPromotableOn(
  member: MemberRow,
  details: PromotionDetails | null,
): Date | null {
  if (details === null) return null
  if (!details.isLevelMet || !details.isDutyMet) return null
  if (details.eligibleDate === null) return null

  const candidates: number[] = [details.eligibleDate.getTime()]

  if (details.membershipMonthsRequired !== null && !details.isMembershipMet) {
    if (member.joined === null) return null
    candidates.push(addCalendarMonths(member.joined, details.membershipMonthsRequired).getTime())
  }

  return new Date(Math.max(...candidates))
}

// --- Per-member assembly ---

export interface AssembledMember {
  member: ComputedMemberRow
  duties: ComputedMemberDutyRow[]
  tracks: ComputedMemberTrackRow[]
}

function esCounts(quals: readonly EsQualification[]): ComputedEsSummary['counts'] {
  const counts = { active: 0, training: 0, expired: 0, missing: 0, notApproved: 0 }
  for (const q of quals) {
    if (q.status === 'Active') counts.active++
    else if (q.status === 'Training') counts.training++
    else if (q.status === 'Expired') counts.expired++
    else if (q.status === 'Missing') counts.missing++
    else counts.notApproved++
  }
  return counts
}

function dutyJunctionRows(dataset: Dataset, capid: number): ComputedMemberDutyRow[] {
  const rows: ComputedMemberDutyRow[] = []
  const push = (d: DutyPositionRow, source: 'senior' | 'cadet'): void => {
    rows.push({
      capid,
      duty: d.duty,
      asst: d.asst,
      heldAtOrgid: d.orgid,
      functArea: d.functArea ?? trackForDuty(d.duty),
      lvl: d.lvl,
      source,
    })
  }
  for (const d of dataset.dutiesByCapid.get(capid) ?? []) push(d, 'senior')
  for (const d of dataset.cadetDutiesByCapid.get(capid) ?? []) {
    // v1 drops empty and spreadsheet-artifact cadet duties (ServicesCadetDataService.html:912 parity in cadet.ts).
    if (d.duty === '' || d.duty.toUpperCase().includes('#REF')) continue
    push(d, 'cadet')
  }
  return rows
}

export function assembleMemberRow(
  dataset: Dataset,
  member: MemberRow,
  asOf: Date,
  ctx: OrgComputeContext,
  levelPathMap?: ReadonlyMap<LevelId, number>,
): AssembledMember {
  const type = member.type.toUpperCase()
  const isCadetScope = type === 'CADET'
  const isSeniorScope = isSeniorMember(member.type)

  const processedSenior = isSeniorScope ? processSenior(dataset, member, asOf, levelPathMap) : null
  const processedCadet = isCadetScope ? processCadet(dataset, member, asOf) : null

  const esDashboard = buildEsQualifications(
    dataset,
    member,
    { forDashboard: true, forCadet: isCadetScope },
    asOf,
  )
  const esAll = buildEsQualifications(
    dataset,
    member,
    { forDashboard: false, forCadet: isCadetScope },
    asOf,
  )

  const facts = processedCadet !== null ? buildCadetStateFacts(processedCadet) : null

  let promotion: ComputedPromotion | null = null
  if (processedCadet !== null) {
    promotion = { kind: 'cadet', readiness: processedCadet.promotion }
  } else if (processedSenior !== null && processedSenior.promotion !== null) {
    promotion = { kind: 'senior', details: jsonify(processedSenior.promotion) }
  }

  let promotableOn: Date | null = null
  if (processedSenior !== null) {
    promotableOn = seniorPromotableOn(member, processedSenior.promotion)
  } else if (facts !== null && facts.reqsReady && !facts.spaatzComplete) {
    // A step with no wait and no date on record is open today.
    promotableOn = processedCadet?.tigCompleteOn ?? (facts.noWait === true ? asOf : null)
  }

  const rank =
    processedCadet !== null && processedCadet.rank !== null ? processedCadet.rank : member.rank
  const rankDate =
    processedCadet !== null && processedCadet.rankDate !== null
      ? processedCadet.rankDate
      : member.rankDate
  const fullName = `${rank} ${member.nameLast}, ${member.nameFirst}`.trim()

  const ageAsofCompute = member.dob !== null ? ageOn(member.dob, asOf) : null
  const dobYear = member.dob !== null ? Number(isoDate(member.dob).slice(0, 4)) : null

  const row: ComputedMemberRow = {
    capid: member.capid,
    orgid: ctx.subtreeOrgids.has(member.orgid) ? member.orgid : UNASSIGNED_ORGID,
    nameLast: member.nameLast,
    nameFirst: member.nameFirst,
    fullName,
    rank,
    memberType: member.type,
    joined: member.joined,
    expiration: member.expiration,
    rankDate,
    dobYear,
    ageAsofCompute,
    isSeniorScope,
    isCadetScope,
    currentLevel:
      processedSenior !== null && processedSenior.currentLevel > 0
        ? `Level ${processedSenior.currentLevel}`
        : null,
    levelProgress: processedSenior !== null ? jsonify(processedSenior.levelsProgress) : null,
    promotion,
    promotableOn,
    tigEligibleOn: processedSenior?.promotion?.eligibleDate ?? null,
    nextAchvId: processedCadet?.nextAchievement ?? null,
    nextAchvPublicNumber:
      processedCadet !== null && processedCadet.nextAchievement !== null
        ? publicAchievementNumber(processedCadet.nextAchievement)
        : null,
    cadetStateFacts: facts,
    tigCompleteOn: processedCadet?.tigCompleteOn ?? null,
    hfzValidUntil: processedCadet?.hfzValidUntil ?? null,
    lastPromotionOn:
      processedCadet !== null ? processedCadet.lastPromotionDate : member.rankDate,
    phase:
      processedCadet !== null && processedCadet.phase > 0 ? String(processedCadet.phase) : null,
    honorCredit: processedCadet !== null ? processedCadet.honorCreditAchievements.length > 0 : null,
    esSummary: { counts: esCounts(esDashboard), qualifications: jsonify(esDashboard) },
    esExpiringCount: esDashboard.filter(q => q.isExpiringSoon).length,
    detail: {
      senior: processedSenior !== null ? jsonify(processedSenior) : null,
      cadet: processedCadet !== null ? jsonify(processedCadet) : null,
      esDashboard: jsonify(esDashboard),
      esAll: jsonify(esAll),
    },
  }

  return {
    member: row,
    duties: dutyJunctionRows(dataset, member.capid),
    tracks: (dataset.specTracksByCapid.get(member.capid) ?? []).map(t => ({
      capid: member.capid,
      track: t.track,
      trackLevel: t.trackLevel,
    })),
  }
}

// --- Per-org assembly ---

function activeIncluded(members: readonly MemberRow[]): MemberRow[] {
  return members.filter(m => m.mbrStatus.toUpperCase() === 'ACTIVE')
}

function orgRow(
  dataset: Dataset,
  org: OrganizationRow,
  scope: ComputedOrgScope,
  scopeMembers: readonly MemberRow[],
  scopeOrgids: ReadonlySet<number>,
  asOf: Date,
): ComputedOrgRow {
  const active = activeIncluded(scopeMembers)
  let seniorCount = 0
  let cadetCount = 0
  for (const m of active) {
    const category = classifyMemberType(m.type)
    if (category === 'senior') seniorCount++
    else if (category === 'cadet') cadetCount++
  }
  const capids = new Set(active.map(m => m.capid))
  // chartMonths widens the served strength series to 24 months without
  // touching the metric windows (they stay on the default 12-month range).
  const metrics = getMetricsForUnit(dataset, scopeOrgids, { chartMonths: 24 }, asOf)
  return {
    orgid: org.orgid,
    scope,
    memberCount: active.length,
    seniorCount,
    cadetCount,
    es: jsonify(analyzeUnit(dataset, org.orgid, capids, asOf)),
    orgStats: metrics !== null ? jsonify(metrics) : null,
  }
}

export function assembleOrgRows(
  dataset: Dataset,
  ctx: OrgComputeContext,
  asOf: Date,
): ComputedOrgRow[] {
  const unassignedMembers = dataset.members.filter(m => !ctx.subtreeOrgids.has(m.orgid))
  const rows: ComputedOrgRow[] = []

  for (const orgid of ctx.subtreeOrgids) {
    const org = dataset.orgByOrgid.get(orgid)
    if (org === undefined) continue

    const selfMembers = dataset.membersByOrgid.get(orgid) ?? []
    const selfOrgids = new Set([orgid])
    rows.push(orgRow(dataset, org, 'self', selfMembers, selfOrgids, asOf))

    const descendantSet = ctx.descendants.get(orgid) ?? selfOrgids
    const subtreeOrgids = new Set<number>()
    const subtreeMembers: MemberRow[] = []
    for (const descendant of descendantSet) {
      if (descendant === UNASSIGNED_ORGID) {
        // Only the anchor's descendant set carries the synthetic node; its
        // subtree row keeps out-of-tree members countable.
        subtreeMembers.push(...unassignedMembers)
        continue
      }
      subtreeOrgids.add(descendant)
      subtreeMembers.push(...(dataset.membersByOrgid.get(descendant) ?? []))
    }
    rows.push(orgRow(dataset, org, 'subtree', subtreeMembers, subtreeOrgids, asOf))
  }

  return rows
}

// --- Staging and the entry point ---

function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`
}

function dateCell(d: Date | null): CellValue {
  return d !== null ? isoDate(d) : null
}

function jsonCell(value: unknown): CellValue {
  return value !== null && value !== undefined ? JSON.stringify(value) : null
}

function memberValues(r: ComputedMemberRow): CellValue[] {
  return [
    r.capid,
    r.orgid,
    r.nameLast,
    r.nameFirst,
    r.fullName,
    r.rank,
    r.memberType,
    dateCell(r.joined),
    dateCell(r.expiration),
    dateCell(r.rankDate),
    r.dobYear,
    r.ageAsofCompute,
    r.isSeniorScope,
    r.isCadetScope,
    r.currentLevel,
    jsonCell(r.levelProgress),
    jsonCell(r.promotion),
    dateCell(r.promotableOn),
    dateCell(r.tigEligibleOn),
    r.nextAchvId,
    r.nextAchvPublicNumber,
    jsonCell(r.cadetStateFacts),
    dateCell(r.tigCompleteOn),
    dateCell(r.hfzValidUntil),
    dateCell(r.lastPromotionOn),
    r.phase,
    r.honorCredit,
    jsonCell(r.esSummary),
    r.esExpiringCount,
    jsonCell(r.detail),
  ]
}

function dutyValues(r: ComputedMemberDutyRow): CellValue[] {
  return [r.capid, r.duty, r.asst, r.heldAtOrgid, r.functArea, r.lvl, r.source]
}

function trackValues(r: ComputedMemberTrackRow): CellValue[] {
  return [r.capid, r.track, r.trackLevel]
}

function orgValues(r: ComputedOrgRow): CellValue[] {
  return [
    r.orgid,
    r.scope,
    r.memberCount,
    r.seniorCount,
    r.cadetCount,
    jsonCell(r.es),
    jsonCell(r.orgStats),
  ]
}

/** Same staging pattern as ingest/load.ts loadParsedTable: recreate <table><suffix> and bulk-insert. */
async function stageComputedTable(
  client: pg.PoolClient,
  table: string,
  suffix: string,
  columns: readonly string[],
  rows: readonly (readonly CellValue[])[],
): Promise<void> {
  const staged = `${table}${suffix}`
  await client.query(`DROP TABLE IF EXISTS ${quoteIdent(staged)}`)
  await client.query(`CREATE TABLE ${quoteIdent(staged)} (LIKE ${quoteIdent(table)} INCLUDING ALL)`)
  for (const stmt of buildInsertStatements(staged, columns, rows)) {
    await client.query(stmt.sql, stmt.params)
  }
}

export async function runCompute(
  client: pg.PoolClient,
  suffix: string,
  log: ComputeLog,
): Promise<void> {
  if (suffix === '') {
    throw new Error('compute: suffix must be non-empty; computed tables stage and swap, never write live')
  }

  const loaded = await loadDatasetInput(client, suffix)
  const dataset = buildDataset(loaded.input)
  const asOf = new Date()
  const ctx = buildOrgComputeContext(dataset, config.ANCHOR_ORGID, loaded.allMemberHomeOrgids)
  const levelPathMap = deriveLevelPathMap(dataset.plPaths)

  const memberRows: CellValue[][] = []
  const dutyRows: CellValue[][] = []
  const trackRows: CellValue[][] = []
  const seenCapids = new Set<number>()
  for (const member of dataset.members) {
    if (member.mbrStatus.toUpperCase() !== 'ACTIVE') continue
    if (seenCapids.has(member.capid)) continue
    seenCapids.add(member.capid)
    const assembled = assembleMemberRow(dataset, member, asOf, ctx, levelPathMap)
    memberRows.push(memberValues(assembled.member))
    for (const duty of assembled.duties) dutyRows.push(dutyValues(duty))
    for (const track of assembled.tracks) trackRows.push(trackValues(track))
  }

  const orgRows = assembleOrgRows(dataset, ctx, asOf)

  await stageComputedTable(client, COMPUTED_MEMBER_TABLE, suffix, COMPUTED_MEMBER_COLUMNS, memberRows)
  await stageComputedTable(client, COMPUTED_MEMBER_DUTY_TABLE, suffix, COMPUTED_MEMBER_DUTY_COLUMNS, dutyRows)
  await stageComputedTable(client, COMPUTED_MEMBER_TRACK_TABLE, suffix, COMPUTED_MEMBER_TRACK_COLUMNS, trackRows)
  await stageComputedTable(client, COMPUTED_ORG_TABLE, suffix, COMPUTED_ORG_COLUMNS, orgRows.map(orgValues))

  log.info(
    `compute: staged ${memberRows.length} members (${dutyRows.length} duties, ${trackRows.length} tracks), ` +
      `${orgRows.length} org rows across ${ctx.subtreeOrgids.size} orgs (anchor ${ctx.anchorOrgid}), asOf ${asOf.toISOString()}`,
  )
}
