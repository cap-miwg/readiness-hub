/**
 * Unit-level Emergency Services readiness analysis, ported from v1
 * ServicesESUnitAnalysisService.html. The caller passes the member set
 * (self vs subtree), so both computed_org granularities reuse the same
 * function (docs/ARCHITECTURE.md: unit ES readiness is a step function over
 * the merged member set and is not additive).
 *
 * Every team is counted in people: nobody fills two seats, however many
 * qualifications they hold. Each kind of team is counted on its own, so the
 * same people can appear in the ground, UDF and aircrew figures.
 */
import type { Dataset, MbrAchievementRow, MemberRow } from './dataset.js'
import { checkSkillsEvaluator } from './es.js'
import {
  ES_ACHV_TO_POSITION,
  ES_DASHBOARD_SPECIAL,
  ES_EXCLUDED_ACHIEVEMENT_IDS,
  ES_EXCLUDED_FUNCTIONAL_AREAS,
  ES_NO_SKILLS_EVALUATOR_IDS,
  ES_READINESS_THRESHOLDS,
  ES_READINESS_WEIGHTS,
  ES_SKILLS_EVALUATOR_ALLOWED_FUNCTIONAL_AREAS,
  ES_TEAM_REQUIREMENTS,
} from './constants/index.js'

const MS_PER_DAY = 86_400_000

// Patrons and Cadet Sponsors cannot participate in ES (v1 ServicesESUnitAnalysisService.html:29).
const EXCLUDED_MEMBER_TYPES: ReadonlySet<string> = new Set(['PATRON', 'CADET SPONSOR'])

function isEligibleEsMember(m: MemberRow): boolean {
  return m.mbrStatus.toUpperCase() === 'ACTIVE' && !EXCLUDED_MEMBER_TYPES.has(m.type.toUpperCase())
}

/** Active members of the given orgs eligible for ES (cadets included). */
export function getMembersForOrg(dataset: Dataset, orgids: ReadonlySet<number>): MemberRow[] {
  const out: MemberRow[] = []
  for (const orgid of orgids) {
    for (const m of dataset.membersByOrgid.get(orgid) ?? []) {
      if (isEligibleEsMember(m)) out.push(m)
    }
  }
  return out
}

function isDisplayableQual(dataset: Dataset, a: MbrAchievementRow): boolean {
  if (ES_EXCLUDED_ACHIEVEMENT_IDS.has(a.achvId)) return false
  const functionalArea = dataset.esAchievementById.get(a.achvId)?.functionalArea
  return !(functionalArea != null && ES_EXCLUDED_FUNCTIONAL_AREAS.has(functionalArea))
}

function getMemberActiveQuals(dataset: Dataset, capid: number): MbrAchievementRow[] {
  return (dataset.esAchievementsByCapid.get(capid) ?? []).filter(
    a => a.status.toUpperCase() === 'ACTIVE' && isDisplayableQual(dataset, a),
  )
}

/** One row per AchvID, preferring Active > Training > Not Approved > Expired. */
function getMemberAllQuals(dataset: Dataset, capid: number): MbrAchievementRow[] {
  const statusPriority: Record<string, number> = {
    ACTIVE: 1,
    TRAINING: 2,
    'NOT APPROVED': 3,
    EXPIRED: 4,
  }
  const byId = new Map<number, MbrAchievementRow>()
  for (const q of (dataset.esAchievementsByCapid.get(capid) ?? []).filter(a =>
    isDisplayableQual(dataset, a),
  )) {
    const existing = byId.get(q.achvId)
    if (existing === undefined) {
      byId.set(q.achvId, q)
      continue
    }
    const currentPriority = statusPriority[q.status.toUpperCase()] ?? 999
    const existingPriority = statusPriority[existing.status.toUpperCase()] ?? 999
    if (currentPriority < existingPriority) byId.set(q.achvId, q)
  }
  return [...byId.values()]
}

export interface QualifiedMember {
  capid: number
  name: string
  rank: string
  positions: string[]
}

export type TeamColor = 'green' | 'blue' | 'amber' | 'red'

/** Who holds each position, each person once, and the people behind it. */
interface Holders {
  byCode: Map<string, Set<number>>
  qualifiedMembers: QualifiedMember[]
}

function holdersOf(
  dataset: Dataset,
  members: readonly MemberRow[],
  positions: readonly { code: string; achvId: number }[],
): Holders {
  const byCode = new Map(positions.map(p => [p.code, new Set<number>()] as const))
  const qualifiedMembers: QualifiedMember[] = []
  for (const m of members) {
    const held = new Set(getMemberActiveQuals(dataset, m.capid).map(q => q.achvId))
    const codes = positions.filter(p => held.has(p.achvId)).map(p => p.code)
    for (const code of codes) byCode.get(code)?.add(m.capid)
    if (codes.length > 0) {
      qualifiedMembers.push({
        capid: m.capid,
        name: `${m.nameFirst} ${m.nameLast}`,
        rank: m.rank,
        positions: codes,
      })
    }
  }
  return { byCode, qualifiedMembers }
}

/** Everyone holding at least one of the positions, each person once. */
function peopleWith(holders: Holders, codes: readonly string[]): Set<number> {
  const people = new Set<number>()
  for (const code of codes) for (const capid of holders.byCode.get(code) ?? []) people.add(capid)
  return people
}

const union = (a: ReadonlySet<number>, b: ReadonlySet<number>): Set<number> => new Set([...a, ...b])

/**
 * How many whole teams two pools of people can fill at once when each team
 * takes `a.seats` from one and `b.seats` from the other and nobody sits twice.
 */
function teamsFrom(
  a: { people: ReadonlySet<number>; seats: number },
  b: { people: ReadonlySet<number>; seats: number },
): number {
  return Math.min(
    Math.floor(a.people.size / a.seats),
    Math.floor(b.people.size / b.seats),
    Math.floor(union(a.people, b.people).size / (a.seats + b.seats)),
  )
}

/** The most seats different people can fill at the same time, one seat each. */
export function seatsFilled(seats: readonly ReadonlySet<number>[]): number {
  const seatOf = new Map<number, number>()
  const place = (seat: number, tried: Set<number>): boolean => {
    for (const capid of seats[seat] ?? []) {
      if (tried.has(capid)) continue
      tried.add(capid)
      const taken = seatOf.get(capid)
      if (taken === undefined || place(taken, tried)) {
        seatOf.set(capid, seat)
        return true
      }
    }
    return false
  }
  return seats.filter((_, seat) => place(seat, new Set())).length
}

const GTM_PER_TEAM = 3
const UDF_PER_TEAM = 2

type People = ReadonlySet<number>
const groundTeams = (leaders: People, gtms: People): number =>
  teamsFrom({ people: leaders, seats: 1 }, { people: gtms, seats: GTM_PER_TEAM })
const udfTeams = (udf: People): number => Math.floor(udf.size / UDF_PER_TEAM)
const aircrews = (pilots: People, scanners: People): number =>
  teamsFrom({ people: pilots, seats: 1 }, { people: scanners, seats: 1 })
const suasCrews = (pilots: People, either: People): number =>
  teamsFrom({ people: pilots, seats: 1 }, { people: either, seats: 1 })

export interface TeamCounts {
  ground: number
  udf: number
  aircrew: number
  suas: number
}

const TEAM_IDS = (() => {
  const { fieldOps: f, aircrew: a, suas: s } = ES_TEAM_REQUIREMENTS
  return {
    leaders: [f.achvIds.GTL], gtms: [f.achvIds.GTM1, f.achvIds.GTM2, f.achvIds.GTM3], udf: [f.achvIds.UDF],
    pilots: [a.achvIds.MP], scanners: [a.achvIds.MS, a.achvIds.MO],
    suasPilots: [s.achvIds.UASMP], suasEither: [s.achvIds.UASMP, s.achvIds.UAST],
  }
})()
/** Every qualification that fills a seat on a team. */
export const TEAM_ACHV_IDS: readonly number[] = [...new Set(Object.values(TEAM_IDS).flat())]

/** The same team counts from whoever holds each qualification right now. */
export function teamCounts(held: readonly { capid: number; achvId: number }[]): TeamCounts {
  const who = (ids: readonly number[]): People => new Set(held.filter(h => ids.includes(h.achvId)).map(h => h.capid))
  return {
    ground: groundTeams(who(TEAM_IDS.leaders), who(TEAM_IDS.gtms)),
    udf: udfTeams(who(TEAM_IDS.udf)),
    aircrew: aircrews(who(TEAM_IDS.pilots), who(TEAM_IDS.scanners)),
    suas: suasCrews(who(TEAM_IDS.suasPilots), who(TEAM_IDS.suasEither)),
  }
}

const countsOf = <K extends string>(holders: Holders, codes: readonly K[]): Record<K, number> =>
  Object.fromEntries(codes.map(c => [c, holders.byCode.get(c)?.size ?? 0])) as Record<K, number>

export interface FieldOpsCapacity {
  name: string
  shortName: string
  icon: string
  canField: boolean
  canFieldGround: boolean
  canFieldUDF: boolean
  groundTeamsFieldable: number
  udfTeamsFieldable: number
  /** People holding each qualification; one person can be in several. */
  positionCounts: { GTL: number; GTM1: number; GTM2: number; GTM3: number; UDF: number; GBD: number }
  /** Different people: ground team leaders, holders of any GTM level, either, and UDF. */
  people: { leaders: number; members: number; leadersOrMembers: number; udf: number }
  gaps: string[]
  qualifiedMembers: QualifiedMember[]
  color: TeamColor
}

const FIELD_CODES = ['GTL', 'GTM1', 'GTM2', 'GTM3', 'UDF', 'GBD'] as const

/**
 * A ground team is one leader and three other people qualified as members; a
 * UDF team is two people (CAPR 60-3(I) 1-17b(3)). The regulation also lets
 * supervised trainees fill member seats, which this count leaves out.
 */
export function calculateFieldOpsCapacity(dataset: Dataset, members: readonly MemberRow[]): FieldOpsCapacity {
  const req = ES_TEAM_REQUIREMENTS.fieldOps
  const holders = holdersOf(
    dataset,
    members,
    FIELD_CODES.map(code => ({ code, achvId: req.achvIds[code] })),
  )
  const leaders = peopleWith(holders, ['GTL'])
  const gtms = peopleWith(holders, ['GTM1', 'GTM2', 'GTM3'])
  const udf = peopleWith(holders, ['UDF'])
  const either = union(leaders, gtms)

  const groundTeamsFieldable = groundTeams(leaders, gtms)
  const udfTeamsFieldable = udfTeams(udf)
  const canFieldGround = groundTeamsFieldable >= 1
  const canFieldUDF = udfTeamsFieldable >= 1

  const gaps: string[] = []
  if (leaders.size < 1) gaps.push('Need 1 GTL for ground team')
  else if (leaders.size === 1 && canFieldGround) gaps.push('Single GTL (SPOF)')
  // With a leader on hand, that person's own GTM ratings do not fill a second seat.
  const gtmShort = Math.max(
    0,
    GTM_PER_TEAM - gtms.size,
    leaders.size > 0 ? GTM_PER_TEAM + 1 - either.size : 0,
  )
  if (gtmShort > 0) gaps.push(`Need ${gtmShort} more GTM`)
  if (udf.size < UDF_PER_TEAM) gaps.push(`Need ${UDF_PER_TEAM - udf.size} more UDF`)

  let color: TeamColor = 'red'
  if (canFieldGround && canFieldUDF) {
    color = groundTeamsFieldable >= 2 || udfTeamsFieldable >= 2 ? 'green' : 'blue'
  } else if (canFieldGround || canFieldUDF) {
    color = 'blue'
  } else if (either.size > 0 || udf.size > 0) {
    color = 'amber'
  }

  return {
    name: req.name,
    shortName: req.shortName,
    icon: req.icon,
    canField: canFieldGround || canFieldUDF,
    canFieldGround,
    canFieldUDF,
    groundTeamsFieldable,
    udfTeamsFieldable,
    positionCounts: countsOf(holders, FIELD_CODES),
    people: {
      leaders: leaders.size,
      members: gtms.size,
      leadersOrMembers: either.size,
      udf: udf.size,
    },
    gaps,
    qualifiedMembers: holders.qualifiedMembers,
    color,
  }
}

export interface AircrewCapacity {
  name: string
  shortName: string
  icon: string
  /** At least one search crew: a mission pilot and a different scanner or observer. */
  canField: boolean
  teamsFieldable: number
  /** People holding each qualification; one person can be in several. */
  positionCounts: { MP: number; TMP: number; MS: number; MO: number; AP: number; AOBD: number }
  /** Different people; transportPilots hold TMP and not MP. */
  people: { missionPilots: number; transportPilots: number; scanners: number; pilotsOrScanners: number }
  gaps: string[]
  qualifiedMembers: QualifiedMember[]
  color: TeamColor
}

const AIR_CODES = ['MP', 'TMP', 'MS', 'MO', 'AP', 'AOBD'] as const

/**
 * A search crew here is one SAR/DR mission pilot and one other person qualified
 * as scanner or observer. CAPR 60-3(I) sets no fixed minimum and calls pilot,
 * observer and scanner "typical" (1-16), so two is this app's own floor. A
 * transport mission pilot may only fly transport, ferry and high bird sorties
 * and is not counted as a search pilot.
 */
export function calculateAircrewCapacity(dataset: Dataset, members: readonly MemberRow[]): AircrewCapacity {
  const req = ES_TEAM_REQUIREMENTS.aircrew
  const holders = holdersOf(
    dataset,
    members,
    AIR_CODES.map(code => ({ code, achvId: req.achvIds[code] })),
  )
  const pilots = peopleWith(holders, ['MP'])
  const scanners = peopleWith(holders, ['MS', 'MO'])
  const either = union(pilots, scanners)
  const transportPilots = [...peopleWith(holders, ['TMP'])].filter(c => !pilots.has(c)).length

  const teamsFieldable = aircrews(pilots, scanners)
  const canField = teamsFieldable >= 1

  const gaps: string[] = []
  if (pilots.size < 1) {
    gaps.push('Need 1 mission pilot (MP)')
    if (transportPilots > 0) gaps.push('TMP pilots can fly transport, ferry and high bird sorties only')
  } else if (pilots.size === 1) gaps.push('Single pilot (SPOF risk)')
  if (scanners.size < 1) gaps.push('Need 1 scanner (MS/MO)')
  else if (pilots.size > 0 && !canField) gaps.push('Need 1 more person: the only pilot is the only scanner')

  return {
    name: req.name,
    shortName: req.shortName,
    icon: req.icon,
    canField,
    teamsFieldable,
    positionCounts: countsOf(holders, AIR_CODES),
    people: {
      missionPilots: pilots.size,
      transportPilots,
      scanners: scanners.size,
      pilotsOrScanners: either.size,
    },
    gaps,
    qualifiedMembers: holders.qualifiedMembers,
    color: canField ? (teamsFieldable >= 2 ? 'green' : 'blue') : holders.qualifiedMembers.length > 0 ? 'amber' : 'red',
  }
}

export interface SuasCapacity {
  name: string
  shortName: string
  icon: string
  canField: boolean
  teamsFieldable: number
  positionCounts: { UASMP: number; UAST: number }
  /** Different people: mission pilots, and holders of either qualification. */
  people: { pilots: number; pilotsOrTechnicians: number }
  gaps: string[]
  qualifiedMembers: QualifiedMember[]
  color: TeamColor
}

const SUAS_CODES = ['UASMP', 'UAST'] as const

/**
 * An sUAS crew is two people, one of them a qualified pilot (CAPR 70-4 9.1.4).
 * The regulation lets the second be a trainee; this count needs both qualified.
 */
export function calculateSuasCapacity(dataset: Dataset, members: readonly MemberRow[]): SuasCapacity {
  const req = ES_TEAM_REQUIREMENTS.suas
  const holders = holdersOf(
    dataset,
    members,
    SUAS_CODES.map(code => ({ code, achvId: req.achvIds[code] })),
  )
  const pilots = peopleWith(holders, ['UASMP'])
  const either = peopleWith(holders, SUAS_CODES)
  const teamsFieldable = suasCrews(pilots, either)
  const canField = teamsFieldable >= 1

  const gaps: string[] = []
  if (pilots.size < 1) gaps.push('Need 1 UASMP')
  if (either.size < 2) gaps.push('Need a second qualified person (UAST or UASMP)')

  return {
    name: req.name,
    shortName: req.shortName,
    icon: req.icon,
    canField,
    teamsFieldable,
    positionCounts: countsOf(holders, SUAS_CODES),
    people: { pilots: pilots.size, pilotsOrTechnicians: either.size },
    gaps,
    qualifiedMembers: holders.qualifiedMembers,
    color: canField ? 'green' : either.size > 0 ? 'amber' : 'red',
  }
}

export interface MissionBaseCapacity {
  name: string
  shortName: string
  icon: string
  isStaffing: true
  qualifiedCount: number
  /** Positions different people could staff at the same time. */
  positionsCovered: number
  /** Positions someone is qualified for, even if it is the same person. */
  positionsHeld: number
  totalPositionTypes: number
  hasMinimum: boolean
  positionCounts: Record<string, number>
  gaps: string[]
  qualifiedMembers: QualifiedMember[]
  color: TeamColor
}

export function calculateMissionBaseCapacity(
  dataset: Dataset,
  members: readonly MemberRow[],
): MissionBaseCapacity {
  const req = ES_TEAM_REQUIREMENTS.missionBase
  const holders = holdersOf(dataset, members, req.positions)
  const codes = req.positions.map(p => p.code)
  const positionCounts = countsOf(holders, codes)
  const seats = (wanted: readonly string[]): Set<number>[] => wanted.map(c => peopleWith(holders, [c]))
  const positionsCovered = seatsFilled(seats(codes))

  const missing = req.minimumPositions.filter(code => (positionCounts[code] ?? 0) < 1)
  const hasMinimum = seatsFilled(seats(req.minimumPositions)) === req.minimumPositions.length
  const gaps = missing.map(code => `Need ${code}`)
  if (missing.length === 0 && !hasMinimum) {
    gaps.push(`${req.minimumPositions.join(' and ')} rest on one person`)
  }

  return {
    name: req.name,
    shortName: req.shortName,
    icon: req.icon,
    isStaffing: true,
    qualifiedCount: holders.qualifiedMembers.length,
    positionsCovered,
    positionsHeld: codes.filter(c => (positionCounts[c] ?? 0) > 0).length,
    totalPositionTypes: req.positions.length,
    hasMinimum,
    positionCounts,
    gaps,
    qualifiedMembers: holders.qualifiedMembers,
    color:
      positionsCovered >= 6 ? 'green' : positionsCovered >= 4 ? 'blue' : positionsCovered >= 2 ? 'amber' : 'red',
  }
}

export interface CommandCapacity {
  name: string
  shortName: string
  icon: string
  isStaffing: true
  qualifiedCount: number
  /** Positions different people could staff at the same time. */
  positionsCovered: number
  /** Positions someone is qualified for, even if it is the same person. */
  positionsHeld: number
  totalPositionTypes: number
  hasIC: boolean
  /** Different people qualified as a section chief. */
  sectionChiefCount: number
  /** Section chiefs left once one person sits as incident commander. */
  sectionChiefsBesidesIc: number
  positionCounts: Record<string, number>
  gaps: string[]
  qualifiedMembers: QualifiedMember[]
  color: TeamColor
}

const IC_CODES = ['IC1', 'IC2', 'IC3'] as const

export function calculateCommandCapacity(dataset: Dataset, members: readonly MemberRow[]): CommandCapacity {
  const req = ES_TEAM_REQUIREMENTS.command
  const holders = holdersOf(dataset, members, req.positions)
  const codes = req.positions.map(p => p.code)
  const positionCounts = countsOf(holders, codes)
  // One incident commander runs a mission, whatever the level held.
  const seats = [
    peopleWith(holders, IC_CODES),
    ...codes.filter(c => !(IC_CODES as readonly string[]).includes(c)).map(c => peopleWith(holders, [c])),
  ]
  const ics = peopleWith(holders, IC_CODES)
  const chiefs = peopleWith(
    holders,
    req.positions.filter(p => req.sectionChiefAchvIds.includes(p.achvId)).map(p => p.code),
  )
  const hasIC = ics.size > 0
  const sectionChiefsBesidesIc = hasIC
    ? Math.min(chiefs.size, union(chiefs, ics).size - 1)
    : chiefs.size

  const gaps: string[] = []
  if (!hasIC) gaps.push('Need IC')
  if (sectionChiefsBesidesIc < 2) gaps.push('Limited section chiefs')

  return {
    name: req.name,
    shortName: req.shortName,
    icon: req.icon,
    isStaffing: true,
    qualifiedCount: holders.qualifiedMembers.length,
    positionsCovered: seatsFilled(seats),
    positionsHeld: codes.filter(c => (positionCounts[c] ?? 0) > 0).length,
    totalPositionTypes: req.positions.length,
    hasIC,
    sectionChiefCount: chiefs.size,
    sectionChiefsBesidesIc,
    positionCounts,
    gaps,
    qualifiedMembers: holders.qualifiedMembers,
    color:
      hasIC && sectionChiefsBesidesIc >= 3
        ? 'green'
        : hasIC && sectionChiefsBesidesIc >= 1
          ? 'blue'
          : hasIC || chiefs.size > 0
            ? 'amber'
            : 'red',
  }
}

export interface UnitTeams {
  fieldOps: FieldOpsCapacity
  aircrew: AircrewCapacity
  suas: SuasCapacity
  missionBase: MissionBaseCapacity
  command: CommandCapacity
}

/**
 * Only operational qualifications shown in the team sections are counted in
 * the summary; GES and SET are foundational/administrative and tracked
 * separately (v1 ServicesESUnitAnalysisService.html:455-481).
 */
function getDisplayedAchievementIds(): Set<number> {
  const displayed = new Set<number>()
  for (const id of Object.values(ES_TEAM_REQUIREMENTS.fieldOps.achvIds)) displayed.add(id)
  for (const id of Object.values(ES_TEAM_REQUIREMENTS.aircrew.achvIds)) displayed.add(id)
  for (const id of Object.values(ES_TEAM_REQUIREMENTS.suas.achvIds)) displayed.add(id)
  for (const pos of ES_TEAM_REQUIREMENTS.missionBase.positions) displayed.add(pos.achvId)
  for (const pos of ES_TEAM_REQUIREMENTS.command.positions) displayed.add(pos.achvId)
  return displayed
}

export interface ExpiringQual {
  capid: number
  name: string
  rank: string
  qualification: string
  achvId: number
  expiration: Date
  daysUntil: number
  urgency: 'critical' | 'warning' | 'notice'
}

export interface QualificationSummary {
  byStatus: { active: number; training: number; expired: number }
  byFunctionalArea: Record<string, { active: number; training: number; expired: number }>
  expiringWithin90Days: ExpiringQual[]
  missingGES: { capid: number; name: string; rank: string }[]
  healthRatio: number
}

export function calculateQualificationSummary(
  dataset: Dataset,
  members: readonly MemberRow[],
  asOf: Date,
): QualificationSummary {
  const in90Days = new Date(asOf)
  in90Days.setDate(in90Days.getDate() + 90)

  const displayedAchvIds = getDisplayedAchievementIds()

  let activeCount = 0
  let trainingCount = 0
  let expiredCount = 0
  const expiringWithin90Days: ExpiringQual[] = []
  const missingGES: { capid: number; name: string; rank: string }[] = []
  const byFunctionalArea: Record<string, { active: number; training: number; expired: number }> = {}

  for (const m of members) {
    const allQuals = getMemberAllQuals(dataset, m.capid)
    const hasGES = allQuals.some(
      q => q.achvId === ES_DASHBOARD_SPECIAL.GES && q.status.toUpperCase() === 'ACTIVE',
    )
    if (!hasGES) {
      missingGES.push({ capid: m.capid, name: `${m.nameFirst} ${m.nameLast}`, rank: m.rank })
    }

    for (const q of allQuals) {
      if (!displayedAchvIds.has(q.achvId)) continue
      const status = q.status.toUpperCase()
      const achvDef = dataset.esAchievementById.get(q.achvId)
      const functionalArea = achvDef?.functionalArea ?? 'Unknown'
      const bucket = (byFunctionalArea[functionalArea] ??= { active: 0, training: 0, expired: 0 })

      if (status === 'ACTIVE') {
        activeCount++
        bucket.active++
        if (q.expiration !== null && q.expiration >= asOf && q.expiration <= in90Days) {
          const daysUntil = Math.floor((q.expiration.getTime() - asOf.getTime()) / MS_PER_DAY)
          expiringWithin90Days.push({
            capid: m.capid,
            name: `${m.nameFirst} ${m.nameLast}`,
            rank: m.rank,
            qualification: achvDef?.achv ?? String(q.achvId),
            achvId: q.achvId,
            expiration: q.expiration,
            daysUntil,
            urgency: daysUntil <= 30 ? 'critical' : daysUntil <= 60 ? 'warning' : 'notice',
          })
        }
      } else if (status === 'TRAINING') {
        trainingCount++
        bucket.training++
      } else if (status === 'EXPIRED') {
        expiredCount++
        bucket.expired++
      }
    }
  }

  expiringWithin90Days.sort((a, b) => a.daysUntil - b.daysUntil)

  return {
    byStatus: { active: activeCount, training: trainingCount, expired: expiredCount },
    byFunctionalArea,
    expiringWithin90Days,
    missingGES,
    healthRatio:
      activeCount > 0 ? Math.round((activeCount / (activeCount + expiredCount)) * 100) : 0,
  }
}

export interface UnitEvaluator {
  capid: number
  name: string
  rank: string
  canEvaluate: { achvId: number; name: string }[]
}

export interface EvaluatorAvailability {
  available: UnitEvaluator[]
  qualsCovered: number[]
  gaps: string[]
  coverage: number
  evaluatorCount: number
}

/**
 * What the unit's Skills Evaluators can sign off, by the same rule the member
 * profile uses (es.ts checkSkillsEvaluator); coverage compares against the
 * unit's active evaluator-eligible quals (v1 :570-646).
 */
export function calculateEvaluatorAvailability(
  dataset: Dataset,
  members: readonly MemberRow[],
  asOf: Date,
): EvaluatorAvailability {
  const evaluators: UnitEvaluator[] = []
  const qualsCovered = new Set<number>()

  const isEvaluatorEligibleQual = (achvId: number): boolean => {
    if (ES_NO_SKILLS_EVALUATOR_IDS.has(achvId)) return false
    const functionalArea = dataset.esAchievementById.get(achvId)?.functionalArea
    return functionalArea != null && ES_SKILLS_EVALUATOR_ALLOWED_FUNCTIONAL_AREAS.has(functionalArea)
  }

  for (const m of members) {
    const canEvaluate: { achvId: number; name: string }[] = []
    for (const q of getMemberActiveQuals(dataset, m.capid)) {
      const def = dataset.esAchievementById.get(q.achvId)
      if (!checkSkillsEvaluator(dataset, m, q, def?.functionalArea ?? null, asOf)) continue
      canEvaluate.push({ achvId: q.achvId, name: def?.achv ?? String(q.achvId) })
      qualsCovered.add(q.achvId)
    }
    if (canEvaluate.length > 0) {
      evaluators.push({ capid: m.capid, name: `${m.nameFirst} ${m.nameLast}`, rank: m.rank, canEvaluate })
    }
  }

  const activeQuals = new Set<number>()
  for (const m of members) {
    for (const q of getMemberActiveQuals(dataset, m.capid)) {
      if (isEvaluatorEligibleQual(q.achvId)) activeQuals.add(q.achvId)
    }
  }

  const gaps: string[] = []
  for (const achvId of activeQuals) {
    if (!qualsCovered.has(achvId)) {
      gaps.push(dataset.esAchievementById.get(achvId)?.achv ?? String(achvId))
    }
  }

  const coverage = activeQuals.size > 0 ? Math.round((qualsCovered.size / activeQuals.size) * 100) : 0

  return {
    available: evaluators,
    qualsCovered: [...qualsCovered],
    gaps,
    coverage,
    evaluatorCount: evaluators.length,
  }
}

export interface SinglePointOfFailure {
  position: string
  positionName: string
  member: string
  capid: number
  impact: string
  severity: 'high' | 'medium'
}

/**
 * A job only one person can do. Counted in people: a sole pilot holding both MP
 * and TMP is still one pilot, and when the only pilot is also a scanner, a
 * single other scanner is what the crew rests on.
 */
export function identifySinglePointsOfFailure(teams: UnitTeams): SinglePointOfFailure[] {
  const spofs: SinglePointOfFailure[] = []
  const holding = (from: readonly QualifiedMember[], codes: readonly string[]): QualifiedMember[] =>
    from.filter(m => m.positions.some(p => codes.includes(p)))
  const flag = (
    people: readonly QualifiedMember[],
    rest: Pick<SinglePointOfFailure, 'position' | 'positionName' | 'impact' | 'severity'>,
  ): void => {
    const only = people[0]
    if (people.length === 1 && only !== undefined) spofs.push({ ...rest, member: only.name, capid: only.capid })
  }

  flag(holding(teams.fieldOps.qualifiedMembers, ['GTL']), {
    position: 'GTL',
    positionName: 'Ground Team Leader',
    impact: 'Cannot field any ground teams without GTL',
    severity: 'high',
  })

  const pilots = holding(teams.aircrew.qualifiedMembers, ['MP'])
  flag(pilots, {
    position: 'Pilot',
    positionName: 'Mission Pilot',
    impact: 'Cannot field any aircrews without pilot',
    severity: 'high',
  })
  const solePilot = pilots.length === 1 ? pilots[0]?.capid : undefined
  flag(
    holding(teams.aircrew.qualifiedMembers, ['MS', 'MO']).filter(m => m.capid !== solePilot),
    {
      position: 'Scanner',
      positionName: 'Mission Scanner/Observer',
      impact: 'Cannot field any aircrews without scanner',
      severity: 'high',
    },
  )

  flag(holding(teams.command.qualifiedMembers, IC_CODES), {
    position: 'IC',
    positionName: 'Incident Commander',
    impact: 'Limited command flexibility',
    severity: 'medium',
  })

  return spofs
}

export interface PipelineEntry {
  capid: number
  name: string
  rank: string
  qualification: string
  achvId: number
  position: string
}

export interface TrainingPipeline {
  /** v1 never populated this; kept for shape parity. */
  nearQualification: PipelineEntry[]
  activeTraining: PipelineEntry[]
}

export function calculateTrainingPipeline(dataset: Dataset, members: readonly MemberRow[]): TrainingPipeline {
  const activeTraining: PipelineEntry[] = []
  for (const m of members) {
    for (const q of getMemberAllQuals(dataset, m.capid)) {
      if (q.status.toUpperCase() !== 'TRAINING') continue
      activeTraining.push({
        capid: m.capid,
        name: `${m.nameFirst} ${m.nameLast}`,
        rank: m.rank,
        qualification: dataset.esAchievementById.get(q.achvId)?.achv ?? String(q.achvId),
        achvId: q.achvId,
        position: ES_ACHV_TO_POSITION.get(q.achvId) ?? 'Unknown',
      })
    }
  }
  return { nearQualification: [], activeTraining }
}

export interface Recommendation {
  priority: 'critical' | 'high' | 'medium' | 'low'
  area: string
  recommendation: string
  impact: string
}

export function generateRecommendations(
  teams: UnitTeams,
  qualifications: QualificationSummary,
  evaluators: EvaluatorAvailability,
  spofs: readonly SinglePointOfFailure[],
): Recommendation[] {
  const recommendations: Recommendation[] = []

  if (!teams.fieldOps.canField && !teams.aircrew.canField) {
    recommendations.push({
      priority: 'critical',
      area: 'Team Capability',
      recommendation: 'Unit cannot field any operational teams. Prioritize GTL and pilot training.',
      impact: 'Cannot participate in operational missions',
    })
  }

  for (const spof of spofs) {
    if (spof.severity === 'high') {
      recommendations.push({
        priority: 'high',
        area: 'Resilience',
        recommendation: `Train backup ${spof.positionName} - ${spof.member} is single point of failure`,
        impact: spof.impact,
      })
    }
  }

  const criticalExpiring = qualifications.expiringWithin90Days.filter(e => e.urgency === 'critical')
  if (criticalExpiring.length > 0) {
    recommendations.push({
      priority: 'high',
      area: 'Currency',
      recommendation: `${criticalExpiring.length} critical qualification(s) expiring within 30 days`,
      impact: 'May lose team capability if not renewed',
    })
  }

  if (qualifications.missingGES.length > 0) {
    recommendations.push({
      priority: 'medium',
      area: 'Foundation',
      recommendation: `${qualifications.missingGES.length} member(s) without GES - required for all ES activities`,
      impact: 'Cannot participate in ES missions',
    })
  }

  if (evaluators.gaps.length > 0) {
    recommendations.push({
      priority: 'medium',
      area: 'Evaluation',
      recommendation: `No evaluators available for ${evaluators.gaps.length} qualification(s)`,
      impact: 'May need external support for qualification sign-offs',
    })
  }

  if (!teams.suas.canField && teams.fieldOps.canField) {
    recommendations.push({
      priority: 'low',
      area: 'Capability Expansion',
      recommendation: 'Consider sUAS training to add aerial reconnaissance capability',
      impact: 'Expands mission options',
    })
  }

  return recommendations
}

export type ReadinessRating = 'excellent' | 'good' | 'fair' | 'needs-attention'

export interface ReadinessComponents {
  teamScore: number
  qualScore: number
  evaluatorScore: number
  riskScore: number
  pipelineScore: number
  teamScores: { fieldOps: number; aircrew: number; suas: number; missionBase: number; command: number }
}

/**
 * Weighted composite (0.35 team / 0.25 qual health / 0.15 evaluator /
 * 0.15 risk / 0.10 pipeline) with team sub-weights 0.30/0.30/0.10/0.15/0.15
 * and the v1 step functions; bands at 80/65/50
 * (v1 ServicesESUnitAnalysisService.html:831-893). Engineering judgment, not
 * from a CAP publication.
 */
export function calculateReadinessScore(
  teams: UnitTeams,
  qualifications: QualificationSummary,
  evaluators: EvaluatorAvailability,
  spofs: readonly SinglePointOfFailure[],
  pipeline: TrainingPipeline,
): { score: number; rating: ReadinessRating; components: ReadinessComponents } {
  const weights = ES_READINESS_WEIGHTS

  const fieldOpsTeams = teams.fieldOps.groundTeamsFieldable + teams.fieldOps.udfTeamsFieldable
  const teamScores = {
    fieldOps: teams.fieldOps.canField
      ? fieldOpsTeams >= 2
        ? 100
        : 80
      : teams.fieldOps.positionCounts.GTL > 0 || teams.fieldOps.positionCounts.UDF > 0
        ? 40
        : 0,
    aircrew: teams.aircrew.canField
      ? teams.aircrew.teamsFieldable >= 2
        ? 100
        : 80
      : teams.aircrew.people.missionPilots > 0
        ? 40
        : 0,
    suas: teams.suas.canField ? 100 : 0,
    missionBase: (teams.missionBase.positionsCovered / teams.missionBase.totalPositionTypes) * 100,
    command: teams.command.hasIC ? (teams.command.sectionChiefsBesidesIc >= 3 ? 100 : 70) : 30,
  }
  const teamScore =
    teamScores.fieldOps * 0.3 +
    teamScores.aircrew * 0.3 +
    teamScores.suas * 0.1 +
    teamScores.missionBase * 0.15 +
    teamScores.command * 0.15

  const qualScore = qualifications.healthRatio
  const evaluatorScore = evaluators.coverage
  const riskScore = Math.max(0, 100 - spofs.length * 25)
  const pipelineScore =
    pipeline.activeTraining.length > 0 ? Math.min(100, 50 + pipeline.activeTraining.length * 10) : 30

  const overallScore = Math.round(
    teamScore * weights.teamCapability +
      qualScore * weights.qualificationHealth +
      evaluatorScore * weights.evaluatorCoverage +
      riskScore * weights.riskMitigation +
      pipelineScore * weights.pipelineStrength,
  )

  const score = Math.max(0, Math.min(100, overallScore))
  const rating: ReadinessRating =
    score >= ES_READINESS_THRESHOLDS.excellent
      ? 'excellent'
      : score >= ES_READINESS_THRESHOLDS.good
        ? 'good'
        : score >= ES_READINESS_THRESHOLDS.fair
          ? 'fair'
          : 'needs-attention'

  return {
    score,
    rating,
    components: {
      teamScore: Math.round(teamScore),
      qualScore,
      evaluatorScore,
      riskScore,
      pipelineScore,
      teamScores,
    },
  }
}

export function generateQuickSummary(teams: UnitTeams): string {
  const summaryParts: string[] = []

  if (teams.fieldOps.canFieldGround) {
    summaryParts.push(
      `${teams.fieldOps.groundTeamsFieldable} ground team${teams.fieldOps.groundTeamsFieldable !== 1 ? 's' : ''}`,
    )
  }
  if (teams.fieldOps.canFieldUDF) {
    summaryParts.push(
      `${teams.fieldOps.udfTeamsFieldable} UDF team${teams.fieldOps.udfTeamsFieldable !== 1 ? 's' : ''}`,
    )
  }
  if (teams.aircrew.canField) {
    summaryParts.push(
      `${teams.aircrew.teamsFieldable} aircrew${teams.aircrew.teamsFieldable !== 1 ? 's' : ''}`,
    )
  }
  if (teams.suas.canField) {
    summaryParts.push('sUAS team')
  }

  if (summaryParts.length === 0) {
    const partialParts: string[] = []
    const gtmTotal =
      teams.fieldOps.positionCounts.GTM1 +
      teams.fieldOps.positionCounts.GTM2 +
      teams.fieldOps.positionCounts.GTM3
    if (teams.fieldOps.positionCounts.GTL > 0 || gtmTotal > 0) partialParts.push('ground')
    if (teams.fieldOps.positionCounts.UDF > 0) partialParts.push('UDF')
    const pilotTotal = teams.aircrew.positionCounts.MP + teams.aircrew.positionCounts.TMP
    const scannerTotal = teams.aircrew.positionCounts.MS + teams.aircrew.positionCounts.MO
    if (pilotTotal > 0 || scannerTotal > 0) partialParts.push('air')
    if (partialParts.length > 0) return `Partial ${partialParts.join('/')} capability`
    return 'No operational teams available'
  }

  // The same people can be behind more than one of these.
  return `Can field ${summaryParts.join(', ')}${summaryParts.length > 1 ? ', each counted on its own' : ''}`
}

export interface UnitEsAnalysis {
  orgid: number
  memberCount: number
  teams: UnitTeams
  qualifications: QualificationSummary
  evaluators: EvaluatorAvailability
  pipeline: TrainingPipeline
  risks: {
    singlePointsOfFailure: SinglePointOfFailure[]
    criticalGaps: string[]
    recommendations: Recommendation[]
  }
  readinessScore: number
  readinessRating: ReadinessRating
  readinessComponents: ReadinessComponents
  quickSummary: string
}

/**
 * Main entry point. The caller supplies the member CAPID set (self vs
 * subtree); ineligible members (non-ACTIVE, Patron, Cadet Sponsor) are
 * filtered out here as well, so passing a raw roster is safe.
 */
export function analyzeUnit(
  dataset: Dataset,
  orgid: number,
  memberCapids: ReadonlySet<number>,
  asOf: Date,
): UnitEsAnalysis {
  const members: MemberRow[] = []
  for (const capid of memberCapids) {
    const m = dataset.memberByCapid.get(capid)
    if (m !== undefined && isEligibleEsMember(m)) members.push(m)
  }

  const teams: UnitTeams = {
    fieldOps: calculateFieldOpsCapacity(dataset, members),
    aircrew: calculateAircrewCapacity(dataset, members),
    suas: calculateSuasCapacity(dataset, members),
    missionBase: calculateMissionBaseCapacity(dataset, members),
    command: calculateCommandCapacity(dataset, members),
  }

  if (members.length === 0) {
    // v1 returns a zeroed skeleton for empty units (ServicesESUnitAnalysisService.html:943-966).
    return {
      orgid,
      memberCount: 0,
      teams,
      qualifications: {
        byStatus: { active: 0, training: 0, expired: 0 },
        byFunctionalArea: {},
        expiringWithin90Days: [],
        missingGES: [],
        healthRatio: 0,
      },
      evaluators: { available: [], qualsCovered: [], gaps: [], coverage: 0, evaluatorCount: 0 },
      pipeline: { nearQualification: [], activeTraining: [] },
      risks: { singlePointsOfFailure: [], criticalGaps: [], recommendations: [] },
      readinessScore: 0,
      readinessRating: 'needs-attention',
      readinessComponents: {
        teamScore: 0,
        qualScore: 0,
        evaluatorScore: 0,
        riskScore: 0,
        pipelineScore: 0,
        teamScores: { fieldOps: 0, aircrew: 0, suas: 0, missionBase: 0, command: 0 },
      },
      quickSummary: 'No active members',
    }
  }

  const qualifications = calculateQualificationSummary(dataset, members, asOf)
  const evaluators = calculateEvaluatorAvailability(dataset, members, asOf)
  const pipeline = calculateTrainingPipeline(dataset, members)
  const singlePointsOfFailure = identifySinglePointsOfFailure(teams)

  const criticalGaps: string[] = []
  if (!teams.fieldOps.canField) criticalGaps.push('Cannot field ground/UDF team')
  if (!teams.aircrew.canField) criticalGaps.push('Cannot field aircrew')

  const readiness = calculateReadinessScore(teams, qualifications, evaluators, singlePointsOfFailure, pipeline)
  const recommendations = generateRecommendations(teams, qualifications, evaluators, singlePointsOfFailure)

  return {
    orgid,
    memberCount: members.length,
    teams,
    qualifications,
    evaluators,
    pipeline,
    risks: { singlePointsOfFailure, criticalGaps, recommendations },
    readinessScore: readiness.score,
    readinessRating: readiness.rating,
    readinessComponents: readiness.components,
    quickSummary: generateQuickSummary(teams),
  }
}
