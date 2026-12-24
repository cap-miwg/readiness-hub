/**
 * Pure helpers shared by the report generators: date shaping, unit naming,
 * Cadet Protection and TLC status from Training.txt, and request-time senior
 * promotion recomputation through the domain layer.
 */

import { getPromotionDetails, type LevelProgress, type LevelsProgress, type PromotionDetails, type SeniorDutyBase } from '../domain/senior.js'
import type { MemberRow } from '../domain/dataset.js'
import {
  CADET_PROTECTION_CONFIG,
  basicCreditOf,
  newAdultDueBy,
  trainingValidUntil,
  type TrainingEntry,
} from '../domain/cadetProtection.js'
import { addCalendarMonths } from '../domain/dates.js'
import { LEVELS, MODERATED_LOOKUP, normalizeTaskName, type LevelId } from '../domain/constants/index.js'
import type { JsonLevelsProgress, OrgInfo, ReportMember } from './types.js'

export {
  CADET_PROTECTION_CONFIG,
  buildTrainingIndex,
  type TlcRecord,
  type TrainingEntry,
} from '../domain/cadetProtection.js'

export const DAY_MS = 24 * 60 * 60 * 1000

export function reviveDate(value: string | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Local-date ISO string; pg date columns come back as local-midnight Dates. */
export function isoDate(d: Date | null | undefined): string | null {
  if (d === null || d === undefined) return null
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function daysSince(date: Date | null, asOf: Date): number | null {
  if (date === null) return null
  return Math.floor((asOf.getTime() - date.getTime()) / DAY_MS)
}

export function daysUntilCeil(date: Date | null, asOf: Date): number | null {
  if (date === null) return null
  return Math.ceil((date.getTime() - asOf.getTime()) / DAY_MS)
}

export function memberName(m: ReportMember): string {
  return `${m.nameLast}, ${m.nameFirst}`
}

const padUnit = (val: string): string => {
  const stripped = val.replace(/^0+/, '')
  return (stripped !== '' ? stripped : '0').padStart(3, '0')
}

/** GLR-MI-205 display form (v1 ServicesDataService.html buildUnitName). */
export function unitDisplayName(orgs: ReadonlyMap<number, OrgInfo>, orgid: number): string {
  if (orgid === -1) return 'Unassigned'
  const org = orgs.get(orgid)
  if (org === undefined) return 'Unknown'
  return `${org.region}-${org.wing}-${padUnit(org.unit !== '' ? org.unit : '000')}`
}

export interface UnitInfo {
  unitNum: string
  unitType: string
}

export function unitInfoOf(orgs: ReadonlyMap<number, OrgInfo>, orgid: number): UnitInfo {
  const org = orgs.get(orgid)
  return {
    unitNum: org !== undefined && org.unit !== '' ? padUnit(org.unit) : '',
    unitType: (org?.type ?? '').toUpperCase(),
  }
}

// --- Cadet Protection and TLC ---

/**
 * TLC lasts 36 months from 1 Jan 2026 (CAPR 60-1 2.3.2.5.1). The year of warning
 * and the year of grace are this app's own.
 */
export const TLC_CONFIG = { renewalMonths: 36, warningDays: 365, graceDays: 365 } as const

/**
 * Units that need two members with a current TLC: "every cadet and composite
 * squadron or flight" (CAPR 60-1 2.3.2.5). A flight has no cadet or senior type
 * in CAPWATCH, so cadets on its roster decide.
 */
export function requiresTlc(unit: UnitInfo, hasCadets: boolean): boolean {
  if (unit.unitNum === '000' || unit.unitNum === '999') return false
  if (/COMPOSITE|CADET/.test(unit.unitType)) return true
  if (/SENIOR|GROUP|WING|REGION|NATIONAL/.test(unit.unitType)) return false
  return hasCadets
}

export type CpCourseStatus =
  | 'current'
  | 'due-soon'
  /** A new adult inside the first 60 days: see expirationDate for the day it is due. */
  | 'due-by'
  | 'overdue'
  | 'missing'
  | 'eligible'
  | 'not-required'

export interface CpCourse {
  id: 'basic' | 'advanced'
  label: string
  required: boolean
  eligible: boolean
  lastCompleted: Date | null
  /** When the course runs out, or for 'due-by' the last day to complete it. */
  expirationDate: Date | null
  daysRemaining: number | null
  daysText: string
  status: CpCourseStatus
  statusLabel: string
  /** 'advanced' when a later Advanced course keeps Basic current (CAPR 60-2 3.2.4). */
  renewedBy: 'basic' | 'advanced' | null
}

export interface CpStatus {
  age: number | null
  basic: CpCourse
  advanced: CpCourse
  requiredCourses: CpCourse[]
  isCompliant: boolean
  basicEligibleUnstarted: boolean
}

const CP_STATUS_LABELS: Record<CpCourseStatus, string> = {
  current: 'Current',
  'due-soon': 'Due soon',
  'due-by': 'Due by',
  overdue: 'Overdue',
  missing: 'Missing',
  eligible: 'Eligible',
  'not-required': 'Not required',
}

function buildCpCourse(
  id: 'basic' | 'advanced',
  label: string,
  lastCompleted: Date | null,
  required: boolean,
  eligible: boolean,
  asOf: Date,
  extra: { renewedBy?: 'basic' | 'advanced'; dueBy?: Date | null } = {},
): CpCourse {
  let status: CpCourseStatus = 'not-required'
  const dueBy = lastCompleted === null && required ? (extra.dueBy ?? null) : null
  const expirationDate = lastCompleted !== null ? trainingValidUntil(lastCompleted) : dueBy
  const daysRemaining = daysUntilCeil(expirationDate, asOf)
  if (required) {
    if (lastCompleted === null) status = dueBy !== null ? 'due-by' : 'missing'
    else if (daysRemaining !== null && daysRemaining < 0) status = 'overdue'
    else if (daysRemaining !== null && daysRemaining <= CADET_PROTECTION_CONFIG.dueSoonDays)
      status = 'due-soon'
    else status = 'current'
  } else if (eligible) {
    status = 'eligible'
  }
  const daysText =
    daysRemaining === null
      ? 'N/A'
      : daysRemaining >= 0
        ? `${daysRemaining} days ${dueBy !== null ? 'to complete it' : 'remaining'}`
        : `${Math.abs(daysRemaining)} days overdue`
  return {
    id,
    label,
    required,
    eligible,
    lastCompleted,
    expirationDate,
    daysRemaining,
    daysText,
    status,
    statusLabel: CP_STATUS_LABELS[status],
    renewedBy: lastCompleted === null ? null : (extra.renewedBy ?? id),
  }
}

/**
 * Duties that need the Advanced course (CAPR 60-2 3.3.1; v1 Index.html:899-927).
 * Encampment commanders, commandants of cadets and NCSA directors and deputies
 * need it too, but activity roles are not in the duty file.
 */
export function isAdvancedCpDuty(
  dutyName: string,
  heldAtOrgid: number,
  orgs: ReadonlyMap<number, OrgInfo>,
): boolean {
  const name = dutyName.toUpperCase().replace(/\s+/g, ' ').trim()
  if (name === '') return false
  const commanderTitles = new Set([
    'COMMANDER',
    'SQUADRON COMMANDER',
    'GROUP COMMANDER',
    'WING COMMANDER',
    'REGION COMMANDER',
    'UNIT COMMANDER',
  ])
  const heldType = unitInfoOf(orgs, heldAtOrgid).unitType
  const isGroupOrHigher =
    heldType.includes('GROUP') ||
    heldType.includes('WING') ||
    heldType.includes('REGION') ||
    heldType.includes('NATIONAL')
  return (
    commanderTitles.has(name) ||
    (name.includes('DEPUTY COMMANDER') && isGroupOrHigher) ||
    (name.includes('DEPUTY COMMANDER') && name.includes('CADET')) ||
    (name.includes('DIRECTOR') && name.includes('CADET PROGRAM')) ||
    name.includes('CHIEF OF STAFF') ||
    name.includes('LEGAL OFFICER') ||
    name.includes('INSPECTOR GENERAL')
  )
}

/**
 * Cadet Protection compliance (CAPR 60-2 3.2, 3.3; v1 Index.html:884-1082). Age
 * is the compute-time age (age gates need only age; exact DOB stays admin-gated
 * per docs/ARCHITECTURE.md, PII posture).
 */
export function getCadetProtectionStatus(
  member: ReportMember,
  training: ReadonlyMap<number, TrainingEntry>,
  advancedRequired: boolean,
  asOf: Date,
): CpStatus {
  const age = member.ageAsofCompute
  const isCadet = member.isCadetScope
  const isSenior = member.isSeniorScope
  const { cadetRequiredAge, cadetEligibleAge } = CADET_PROTECTION_CONFIG
  const basicRequired = isSenior || (isCadet && age !== null && age >= cadetRequiredAge)
  const basicEligible = isCadet && age !== null && age >= cadetEligibleAge
  const completion = training.get(member.capid)
  const effectiveBasicRequired = basicRequired && !advancedRequired
  const effectiveBasicEligible = basicEligible && !advancedRequired

  const basicLabel = isCadet ? 'Cadet Protection - Cadet Course' : 'Cadet Protection - Basic Course'
  const credit = basicCreditOf(completion)
  const basic = buildCpCourse(
    'basic',
    basicLabel,
    credit?.date ?? null,
    effectiveBasicRequired,
    effectiveBasicEligible,
    asOf,
    {
      ...(credit !== null ? { renewedBy: credit.renewedBy } : {}),
      // Adults have 60 days from joining (CAPR 60-2 3.2.3). Cadets finish before they turn 18.
      dueBy: isSenior ? newAdultDueBy(member.joined, asOf) : null,
    },
  )
  const advanced = buildCpCourse(
    'advanced',
    'Cadet Protection - Advanced Course',
    completion?.advanced ?? null,
    advancedRequired,
    advancedRequired,
    asOf,
  )
  const requiredCourses = [basic, advanced].filter(c => c.required)
  const isCompliant =
    requiredCourses.length === 0
      ? true
      : requiredCourses.every(c => ['current', 'due-soon', 'due-by'].includes(c.status))
  return {
    age,
    basic,
    advanced,
    requiredCourses,
    isCompliant,
    basicEligibleUnstarted:
      requiredCourses.length === 0 && effectiveBasicEligible && basic.lastCompleted === null,
  }
}

export type TlcStatusKey = 'current' | 'due-soon' | 'expired'

export interface TlcStatus {
  course: string
  completed: Date
  expirationDate: Date
  daysRemaining: number
  daysText: string
  status: TlcStatusKey
  statusLabel: string
}

/** TLC currency, port of v1 Index.html:1084-1124; null past the 1-year grace. */
export function getTlcStatus(
  capid: number,
  training: ReadonlyMap<number, TrainingEntry>,
  asOf: Date,
): TlcStatus | null {
  const tlcRecord = training.get(capid)?.tlc ?? null
  if (tlcRecord === null) return null
  const expirationDate = addCalendarMonths(tlcRecord.date, TLC_CONFIG.renewalMonths)
  const daysRemaining = daysUntilCeil(expirationDate, asOf)
  if (daysRemaining === null || daysRemaining < -TLC_CONFIG.graceDays) return null
  let status: TlcStatusKey = 'current'
  if (daysRemaining < 0) status = 'expired'
  else if (daysRemaining <= TLC_CONFIG.warningDays) status = 'due-soon'
  const labels: Record<TlcStatusKey, string> = {
    current: 'Current',
    'due-soon': 'Due soon',
    expired: 'Expired',
  }
  return {
    course: tlcRecord.label,
    completed: tlcRecord.date,
    expirationDate,
    daysRemaining,
    daysText:
      daysRemaining >= 0
        ? `${daysRemaining} days remaining`
        : `${Math.abs(daysRemaining)} days overdue`,
    status,
    statusLabel: labels[status],
  }
}

/**
 * Whether a PL task is one of the level's moderated (instructor-led) modules,
 * with the loose name matching v1 used when catalog and PDF names vary
 * (v1 Index.html:1497-1504).
 */
export function isModeratedTaskForLevel(levelId: LevelId, taskName: string): boolean {
  const normalized = normalizeTaskName(taskName)
  const allowed = MODERATED_LOOKUP.get(levelId)
  if (allowed === undefined || allowed.size === 0) return false
  if (allowed.has(normalized)) return true
  return [...allowed].some(entry => normalized.includes(entry) || entry.includes(normalized))
}

// --- Request-time senior promotion recomputation ---

export function reviveLevelsProgress(lp: JsonLevelsProgress | null | undefined): LevelsProgress {
  const out = {} as LevelsProgress
  for (const def of LEVELS) {
    const p = lp?.[def.id]
    const fallback: LevelProgress = {
      percent: 0,
      status: 'not-started',
      approvalStatus: null,
      date: null,
      pathId: null,
      totalReq: 0,
      totalComp: 0,
      legacy: false,
    }
    out[def.id] = p !== undefined ? { ...p, date: reviveDate(p.date) } : fallback
  }
  return out
}

/**
 * Re-run getPromotionDetails against the corrected PROMOTION_RULES with
 * request-time now, from the stored detail->senior payload. Time gates (time in
 * grade, membership months) move with asOf; level status only changes at
 * ingest.
 */
export function promotionDetailsNow(m: ReportMember, asOf: Date): PromotionDetails | null {
  if (!m.isSeniorScope) return null
  const memberRow: MemberRow = {
    capid: m.capid,
    nameLast: m.nameLast,
    nameFirst: m.nameFirst,
    nameMiddle: null,
    nameSuffix: null,
    dob: null,
    orgid: m.orgid,
    wing: '',
    unit: '',
    rank: m.rank,
    joined: m.joined,
    expiration: m.expiration,
    orgJoined: null,
    dateMod: null,
    type: m.memberType,
    rankDate: m.rankDate,
    region: '',
    mbrStatus: 'ACTIVE',
  }
  const duties: SeniorDutyBase[] = (m.seniorDuties ?? []).map(d => ({
    name: d.name,
    isAsst: d.isAsst,
    date: reviveDate(d.date),
    orgString: d.orgString,
    displayName: d.displayName,
  }))
  const progress = reviveLevelsProgress(m.levelProgress)
  const currentLevel =
    m.seniorCurrentLevelNum ??
    (m.currentLevel !== null ? Number.parseInt(m.currentLevel.replace('Level ', ''), 10) || 0 : 0)
  return getPromotionDetails(memberRow, duties, progress, currentLevel, asOf, m.ageAsofCompute)
}
