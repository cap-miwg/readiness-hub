/**
 * Senior member Education & Training domain logic, ported from v1:
 * - levels, tracks, duties, awards: ServicesDataService.html
 * - promotion eligibility: Index.html getPromotionDetails (:666-729), against
 *   the corrected PROMOTION_RULES (constants/promotionRules.ts).
 * Pure functions over the in-memory Dataset; time enters only through asOf.
 */
import type {
  Dataset,
  MemberRow,
  OrganizationRow,
  PlMemberTaskCreditRow,
  PlPathRow,
} from './dataset.js'
import {
  LEVELS,
  LEVEL2_TASK_TRACKS,
  LEVEL2_TRACK_CHOICES,
  LEVEL_DISPLAY_MAP,
  PROMOTION_RULES,
  normalizeRank,
  type LevelId,
  type PromotionRule,
} from './constants/index.js'
import { addCalendarMonths, ageOn, wholeMonthsBetween } from './dates.js'
import { isSameTrack, missingTrackFor, trackHasDuties, tracksForDuty } from './dutyTrack.js'
import { classifyMemberType } from './orgStats.js'

/**
 * Level id -> PL_Paths PathID, by PathName substring match with fallback
 * (v1 ServicesDataService.html:3-15). L2P2 falls back to the first path whose
 * name merely contains "Level 2" when no "Level 2 Part 2" path exists.
 */
export function deriveLevelPathMap(paths: readonly PlPathRow[]): Map<LevelId, number> {
  const findId = (namePart: string): number | undefined =>
    paths.find(p => p.pathName.includes(namePart))?.pathId
  const map = new Map<LevelId, number>()
  for (const def of LEVELS) {
    const matchId = findId(def.pathMatch)
    if (matchId !== undefined) {
      map.set(def.id, matchId)
      continue
    }
    if (def.fallbackMatch !== undefined) {
      const fallbackId = findId(def.fallbackMatch)
      if (fallbackId !== undefined) map.set(def.id, fallbackId)
    }
  }
  return map
}

/**
 * Which Level 2 track the member chose: the most recently completed
 * track-choice task (StatusID 8), ties broken by higher credit id
 * (v1 ServicesDataService.html:17-33).
 */
export function determineLevel2Track(taskCredits: readonly PlMemberTaskCreditRow[]): string | null {
  const choices = taskCredits
    .filter(c => LEVEL2_TRACK_CHOICES.has(c.taskId) && c.statusId === 8)
    .map(c => ({
      track: LEVEL2_TRACK_CHOICES.get(c.taskId) ?? '',
      completed: c.completed,
      id: c.memberTaskCreditId,
    }))
  if (choices.length === 0) return null
  choices.sort((a, b) => {
    const aTime = a.completed !== null ? a.completed.getTime() : 0
    const bTime = b.completed !== null ? b.completed.getTime() : 0
    if (aTime !== bTime) return bTime - aTime
    return b.id - a.id
  })
  return choices[0]?.track ?? null
}

export type LevelStatus = 'not-started' | 'in-progress' | 'ready' | 'pending' | 'completed'
export type LevelApproval = 'approved' | 'pending' | 'disapproved' | 'ready' | null

export interface LevelProgress {
  /**
   * Null for an unfinished Level II part when the member's path is not on
   * record: the four paths ask for different modules, so any figure would be a
   * guess (CAPR 40-1 7.1). totalReq and totalComp are 0 in that case.
   */
  percent: number | null
  status: LevelStatus
  approvalStatus: LevelApproval
  date: Date | null
  pathId: number | null
  totalReq: number
  totalComp: number
  legacy: boolean
  /** Level II only: CADET, MILITARY, NEW or PROFESSIONAL; null when not on record. */
  path?: string | null
}

export type LevelsProgress = Record<LevelId, LevelProgress>

/** One PL task inside a level's requirement group, with the member's credit. */
export interface LevelTaskDetail {
  taskId: number
  taskName: string
  description: string | null
  completed: boolean
}

/**
 * One PL requirement group of a level: its required-task count, the member's
 * completed count (capped at required, so per-group counts sum to the level's
 * totalComp/totalReq), and the tasks that make it up.
 */
export interface LevelGroupDetail {
  groupId: number
  groupName: string
  required: number
  completedCount: number
  tasks: LevelTaskDetail[]
}

/**
 * Per-level requirement-group breakdown. Emitted only when requested; it is
 * never persisted in computed_member (the lazy level endpoint recomputes it
 * from the raw PL tables, so the stored blob stays small).
 */
export type LevelsDetail = Record<LevelId, LevelGroupDetail[]>

/**
 * Per-level completion: required-task counting per PL group (StatusID 8 task
 * credits against PL_TaskGroupAssignments, capped at each group's
 * NumberOfRequiredTasks), path credit status (8 approved / 26 pending /
 * 27 disapproved), and legacy SeniorLevel awards
 * (v1 ServicesDataService.html:35-122).
 *
 * Level II has four alternative paths (CAPR 40-1 7.1, Attachment 4). Only the
 * groups on the member's own path are counted. eServices credits the other
 * groups by itself the day the member picks a path, so counting them would show
 * progress nobody made.
 *
 * With options.detail, also returns the per-group/per-task breakdown for every
 * level. The summary return shape is unchanged for existing callers; detail is
 * an additive optional field.
 */
export function calculateLevelsProgress(
  dataset: Dataset,
  capid: number,
  levelPathMap: ReadonlyMap<LevelId, number>,
  options?: { detail?: boolean },
): { progress: LevelsProgress; currentLevel: number; detail?: LevelsDetail } {
  const taskCredits = dataset.taskCreditsByCapid.get(capid) ?? []
  const pathCredits = dataset.pathCreditsByCapid.get(capid) ?? []
  const legacyLevels = dataset.seniorLevelsByCapid.get(capid) ?? []

  const wantDetail = options?.detail === true
  const detail = wantDetail ? ({} as LevelsDetail) : undefined
  const completedTaskIds = wantDetail
    ? new Set(taskCredits.filter(c => c.statusId === 8).map(c => c.taskId))
    : null

  const level2Path = determineLevel2Track(taskCredits)
  const onPath = (taskId: number): boolean => {
    const paths = LEVEL2_TASK_TRACKS.get(taskId) ?? ['ALL']
    return level2Path === null || paths.includes('ALL') || paths.includes(level2Path)
  }

  const progress = {} as LevelsProgress
  for (const def of LEVELS) {
    const isLevel2 = def.baseLevel === 2
    const pathId = levelPathMap.get(def.id) ?? null
    let totalReq = 0
    let totalComp = 0
    const groupDetails: LevelGroupDetail[] = []
    if (pathId !== null) {
      for (const group of dataset.plGroupsByPathId.get(pathId) ?? []) {
        const groupTaskIds = dataset.plTaskIdsByGroupId.get(group.groupId)
        const onPathCount =
          isLevel2 && groupTaskIds !== undefined
            ? [...groupTaskIds].filter(onPath).length
            : Number.POSITIVE_INFINITY
        const req = Math.min(group.numberOfRequiredTasks, onPathCount)
        // Zero-requirement groups are extra credit (v1 ServicesDataService.html:49) or another path's.
        if (req === 0) continue
        totalReq += req
        const comp =
          groupTaskIds === undefined
            ? 0
            : taskCredits.filter(c => c.statusId === 8 && groupTaskIds.has(c.taskId)).length
        totalComp += Math.min(comp, req)
        if (wantDetail && completedTaskIds !== null) {
          const tasks: LevelTaskDetail[] = []
          if (groupTaskIds !== undefined) {
            for (const taskId of groupTaskIds) {
              if (isLevel2 && !onPath(taskId) && !completedTaskIds.has(taskId)) continue
              const t = dataset.plTasksById.get(taskId)
              tasks.push({
                taskId,
                taskName: t?.taskName ?? `Task ${taskId}`,
                description: t?.description ?? null,
                completed: completedTaskIds.has(taskId),
              })
            }
          }
          groupDetails.push({
            groupId: group.groupId,
            groupName: group.groupName,
            required: req,
            completedCount: Math.min(comp, req),
            tasks,
          })
        }
      }
    }
    if (detail !== undefined) detail[def.id] = groupDetails

    let percent: number | null = totalReq > 0 ? Math.round((totalComp / totalReq) * 100) : 0
    const legacyEntry =
      def.legacyKey !== undefined ? legacyLevels.find(sl => sl.lvl === def.legacyKey) : undefined
    const creditsForPath = pathId !== null ? pathCredits.filter(pc => pc.pathId === pathId) : []
    const approvedCredit = creditsForPath.find(pc => pc.statusId === 8)
    const pendingCredit = creditsForPath.find(pc => pc.statusId === 26)
    const disapprovedCredit = creditsForPath.find(pc => pc.statusId === 27)

    let status: LevelStatus = 'not-started'
    let approvalStatus: LevelApproval = null
    let date: Date | null = null

    if (legacyEntry !== undefined || approvedCredit !== undefined) {
      status = 'completed'
      approvalStatus = 'approved'
      date = legacyEntry !== undefined ? legacyEntry.completed : (approvedCredit?.completed ?? null)
      percent = 100
    } else if (isLevel2 && level2Path === null) {
      status = pendingCredit !== undefined ? 'pending' : totalComp > 0 ? 'in-progress' : 'not-started'
      approvalStatus = pendingCredit !== undefined ? 'pending' : null
      percent = null
      totalReq = 0
      totalComp = 0
    } else if (percent >= 100) {
      if (pendingCredit !== undefined || disapprovedCredit !== undefined) {
        status = 'pending'
        approvalStatus = pendingCredit !== undefined ? 'pending' : 'disapproved'
        date = (pendingCredit ?? disapprovedCredit)?.completed ?? null
      } else {
        status = 'ready'
        approvalStatus = 'ready'
      }
    } else if (percent > 0) {
      status = 'in-progress'
    }

    progress[def.id] = {
      percent,
      status,
      approvalStatus,
      date,
      pathId,
      totalReq,
      totalComp,
      legacy: legacyEntry !== undefined,
      ...(isLevel2 ? { path: level2Path } : {}),
    }
  }

  // A legacy LV2 award satisfies both halves of the split Level 2 (v1 ServicesDataService.html:98-106).
  const legacyLevel2 = legacyLevels.find(sl => sl.lvl === 'LV2')
  if (legacyLevel2 !== undefined) {
    for (const id of ['L2P1', 'L2P2'] as const) {
      const p = progress[id]
      if (p.status !== 'completed') {
        progress[id] = {
          ...p,
          status: 'completed',
          approvalStatus: 'approved',
          percent: 100,
          date: legacyLevel2.completed,
          legacy: true,
        }
      }
    }
  }

  // Current level is the highest complete base level; level 2 requires both
  // parts (v1 ServicesDataService.html:108-119).
  const baseComplete: Record<number, boolean> = {
    1: progress.L1.status === 'completed',
    2: progress.L2P1.status === 'completed' && progress.L2P2.status === 'completed',
    3: progress.L3.status === 'completed',
    4: progress.L4.status === 'completed',
    5: progress.L5.status === 'completed',
  }
  let currentLevel = 0
  for (let lvl = 5; lvl >= 1; lvl--) {
    if (baseComplete[lvl] === true) {
      currentLevel = lvl
      break
    }
  }

  return wantDetail ? { progress, currentLevel, detail } : { progress, currentLevel }
}

export interface SeniorDutyBase {
  name: string
  isAsst: boolean
  date: Date | null
  orgString: string
  displayName: string
}

export interface SeniorDuty extends SeniorDutyBase {
  hasTrack: boolean
  warningMsg: string
}

export interface SeniorTrackBase {
  name: string
  level: string
  date: Date | null
}

export interface SeniorTrack extends SeniorTrackBase {
  hasDuty: boolean
  warningMsg: string
}

export interface SeniorAwardInfo {
  award: string
  awardNo: string | null
  completed: Date | null
}

export function buildDuties(dataset: Dataset, capid: number): SeniorDutyBase[] {
  return (dataset.dutiesByCapid.get(capid) ?? []).map(d => {
    const org = dataset.orgByOrgid.get(d.orgid)
    // Duty org strings are unpadded in v1 (ServicesDataService.html:266), unlike buildUnitName.
    const orgString = org !== undefined ? `${org.region}-${org.wing}-${org.unit}` : 'Unknown'
    return {
      name: d.duty,
      isAsst: d.asst,
      date: d.dateMod,
      orgString,
      displayName: `${d.duty}${d.asst ? ' (A)' : ''}`,
    }
  })
}

export function buildTracks(dataset: Dataset, capid: number): SeniorTrackBase[] {
  return (dataset.specTracksByCapid.get(capid) ?? []).map(t => ({
    name: t.track,
    level: t.trackLevel,
    date: t.dateMod,
  }))
}

export function buildSeniorAwards(dataset: Dataset, capid: number): SeniorAwardInfo[] {
  return (dataset.seniorAwardsByCapid.get(capid) ?? [])
    .filter(a => a.completed !== null)
    .map(a => ({ award: a.award, awardNo: a.awardNo, completed: a.completed }))
}

/**
 * Duty and track suggestions (v1 ServicesDataService.html:276-308, matching now
 * in domain/dutyTrack.ts): a duty whose track the member is not enrolled in,
 * and an unrated track with no duty that uses it. Advice, not a requirement
 * (CAPR 40-1 7.1.3). currentLevel keeps the Command track quiet below Level III.
 */
export function applyDutyTrackWarnings(
  duties: readonly SeniorDutyBase[],
  tracks: readonly SeniorTrackBase[],
  currentLevel: number,
): { dutiesWithStatus: SeniorDuty[]; tracksWithStatus: SeniorTrack[] } {
  const enrolled = tracks.map(t => t.name)
  const dutiesWithStatus = duties.map(duty => {
    const suggested = missingTrackFor(duty.name, enrolled, currentLevel)
    return {
      ...duty,
      hasTrack: suggested === null,
      warningMsg: suggested === null ? '' : `Suggested track: ${suggested}`,
    }
  })

  const tracksWithStatus = tracks.map(track => {
    const isNone = track.level === 'NONE'
    let hasDuty = true
    let warningMsg = ''
    // A track no duty leads to, such as Organizational Excellence, is never flagged.
    if (isNone && trackHasDuties(track.name)) {
      hasDuty = duties.some(d => tracksForDuty(d.name).some(t => isSameTrack(t, track.name)))
      if (!hasDuty) warningMsg = 'Enrolled, no rating yet, and no duty that uses this track.'
    }
    return { ...track, hasDuty, warningMsg }
  })

  return { dutiesWithStatus, tracksWithStatus }
}

const padUnit = (val: string): string => val.replace(/^0+/, '').padStart(3, '0')

export function buildUnitName(org: OrganizationRow | undefined): string {
  if (org === undefined) return 'Unknown'
  return `${org.region}-${org.wing}-${padUnit(org.unit !== '' ? org.unit : '000')}`
}

export interface PromotionDetails {
  currentRank: string
  nextRank: string
  rankDate: Date | null
  tigMonthsCurrent: number
  tigMonthsRequired: number
  eligibleDate: Date | null
  isTigMet: boolean
  levelRequired: string
  levelCurrent: string
  isLevelMet: boolean
  dutyReq: string | null
  isDutyMet: boolean
  dutyStatusString: string
  currentDutyMonths: number
  membershipMonthsRequired: number | null
  membershipMonthsCurrent: number
  isMembershipMet: boolean
  /** Everything on record is met. The notes say what the record cannot show. */
  isEligible: boolean
  /** What CAPR 35-5 also asks, or allows, that CAPWATCH does not hold. */
  notes: string[]
}

const OFFICER_GRADES: ReadonlySet<string> = new Set(['2d Lt', '1st Lt', 'Capt', 'Maj', 'Lt Col'])

function promotionNotes(rank: string, next: string): string[] {
  const notes: string[] = []
  if (OFFICER_GRADES.has(next)) {
    // CAPR 35-5 2.1.1.
    notes.push('Also needs age 21, a high school diploma or equivalent, and the commander\'s recommendation.')
  }
  // Fig 2 counts both grades together; NHQ does not record flight officer grades (7.1).
  if (rank === '2D LT') notes.push('Time as a technical flight officer counts toward time in grade.')
  if (rank === '1ST LT') notes.push('Time as a senior flight officer counts toward time in grade.')
  if (rank === 'SM' || rank === '2D LT' || rank === '1ST LT') {
    // CAPR 35-5 sections 3 to 5.
    notes.push('Some members qualify by another route: prior military grade, mission skills, or a professional appointment.')
  }
  // CAPR 35-5 6.3 and fig 9. MSgt and above are held while in the position.
  if (rank === 'TSGT') notes.push('By selection: one Squadron or Flight NCO per squadron or flight.')
  if (rank === 'MSGT') notes.push('By selection: one NCO Advisor per group, wing or region.')
  if (rank === 'SMSGT') notes.push('By selection: one Senior Enlisted Leader per wing or region.')
  return notes
}

/** Under 21 the first grade is Flight Officer, on the same terms as 2d Lt (CAPR 35-5 7.4.1.1, fig 10). */
function rulesFor(normRank: string, age: number | null): PromotionRule | undefined {
  const rules = PROMOTION_RULES[normRank]
  return normRank === 'SM' && rules !== undefined && age !== null && age < 21
    ? { ...rules, next: 'FO' }
    : rules
}

/** NCO position gates (CAPR 35-5 fig 9), matched on CAPWATCH duty titles. */
function dutyTitleMatches(dutyReq: string, duty: string): boolean {
  switch (dutyReq) {
    // CAPP 30-1 (Oct 2026) also calls it "Squadron NCO Advisor"; one per squadron or flight.
    case 'Squadron/Flight NCO':
      return /\b(SQUADRON|FLIGHT|UNIT) NCO\b/.test(duty) && !duty.includes('CADET')
    // One per group, wing or region.
    case 'NCO Advisor':
      return /\bNCO ADVISOR\b|\bGROUP NCO\b/.test(duty) && !/\b(SQUADRON|FLIGHT|UNIT)\b/.test(duty)
    case 'Senior Enlisted Leader':
      return duty.includes('SENIOR ENLISTED LEADER') || duty.includes('COMMAND NCO')
    default:
      return false
  }
}

export function getPromotionDetails(
  member: MemberRow,
  duties: readonly SeniorDutyBase[],
  levelsProgress: LevelsProgress,
  currentLevel: number,
  asOf: Date,
  /** For callers holding an age and no date of birth. */
  knownAge: number | null = null,
): PromotionDetails | null {
  const normRank = normalizeRank(member.rank)
  const rules = rulesFor(normRank, member.dob !== null ? ageOn(member.dob, asOf) : knownAge)
  if (rules === undefined) return null

  const rankDate = member.rankDate
  // Missing RankDate counts as zero TIG (v1 produced NaN and never showed TIG met).
  const tigMonthsCurrent = rankDate !== null ? wholeMonthsBetween(rankDate, asOf) : 0
  const eligibleDate = rankDate !== null ? addCalendarMonths(rankDate, rules.tigMonths) : null

  let isDutyMet = true
  let dutyStatusString = ''
  let currentDutyMonths = 0
  const dutyReq = rules.dutyReq
  if (dutyReq !== undefined) {
    isDutyMet = false
    const matching = duties.filter(d => dutyTitleMatches(dutyReq, d.name.toUpperCase()))
    if (matching.length > 0) {
      let maxMonths = 0
      for (const d of matching) {
        if (d.date === null) continue
        const months = wholeMonthsBetween(d.date, asOf)
        if (months > maxMonths) maxMonths = months
      }
      currentDutyMonths = maxMonths
      // Holding the position is the gate; its tenure is served afterward (CAPR 35-5 6.3, fig 9).
      isDutyMet = true
      dutyStatusString = `Holds the position (${maxMonths} months)`
    } else {
      dutyStatusString = `Missing Assignment: ${dutyReq}`
    }
  }

  let levelRequired = rules.level !== 0 ? `Level ${rules.level}` : ''
  let levelCurrent = currentLevel !== 0 ? `Level ${currentLevel}` : 'Not Started'
  let isLevelMet = rules.level !== 0 ? currentLevel >= rules.level : true

  const requiredParts = rules.requiredParts
  if (requiredParts !== undefined && requiredParts.length > 0) {
    levelRequired = requiredParts
      .map(p => LEVEL_DISPLAY_MAP.get(p as LevelId)?.name ?? p)
      .join(' + ')
    isLevelMet = requiredParts.every(p => levelsProgress[p as LevelId]?.status === 'completed')
    levelCurrent = requiredParts
      .map(p => {
        const st = levelsProgress[p as LevelId]
        const short = LEVEL_DISPLAY_MAP.get(p as LevelId)?.label ?? p
        if (st?.status === 'completed') return `${short}: Done`
        if (st?.status === 'ready') return `${short}: Ready to submit`
        if (st?.status === 'pending') return `${short}: Pending`
        return `${short}: Incomplete`
      })
      .join(' | ')
  }

  // CAPR 35-5 fig 2: SM -> 2d Lt additionally requires 6 months as a member,
  // counted from Member.Joined (v1 had no membership minimum).
  const membershipMonthsRequired = rules.minMembershipMonths ?? null
  const membershipMonthsCurrent = member.joined !== null ? wholeMonthsBetween(member.joined, asOf) : 0
  const isMembershipMet =
    membershipMonthsRequired === null || membershipMonthsCurrent >= membershipMonthsRequired

  const isTigMet = tigMonthsCurrent >= rules.tigMonths
  const isEligible =
    isTigMet && isLevelMet && (dutyReq === undefined || isDutyMet) && isMembershipMet

  return {
    currentRank: member.rank,
    nextRank: rules.next,
    rankDate,
    tigMonthsCurrent,
    tigMonthsRequired: rules.tigMonths,
    eligibleDate,
    isTigMet,
    levelRequired,
    levelCurrent,
    isLevelMet,
    dutyReq: dutyReq ?? null,
    isDutyMet,
    dutyStatusString,
    currentDutyMonths,
    membershipMonthsRequired,
    membershipMonthsCurrent,
    isMembershipMet,
    isEligible,
    notes: promotionNotes(normRank, rules.next),
  }
}

export interface ProcessedSenior {
  capid: number
  nameFirst: string
  nameLast: string
  rank: string
  orgid: number
  memberUnitName: string
  duties: SeniorDuty[]
  tracks: SeniorTrack[]
  seniorAwards: SeniorAwardInfo[]
  levelsProgress: LevelsProgress
  level2Track: string | null
  currentLevel: number
  rankDate: Date | null
  promotion: PromotionDetails | null
}

export function processSenior(
  dataset: Dataset,
  member: MemberRow,
  asOf: Date,
  levelPathMap?: ReadonlyMap<LevelId, number>,
): ProcessedSenior {
  const pathMap = levelPathMap ?? deriveLevelPathMap(dataset.plPaths)
  const dutyBases = buildDuties(dataset, member.capid)
  const trackBases = buildTracks(dataset, member.capid)
  const { progress, currentLevel } = calculateLevelsProgress(dataset, member.capid, pathMap)
  const { dutiesWithStatus, tracksWithStatus } = applyDutyTrackWarnings(
    dutyBases,
    trackBases,
    currentLevel,
  )
  const level2Track = determineLevel2Track(dataset.taskCreditsByCapid.get(member.capid) ?? [])
  const seniorAwards = buildSeniorAwards(dataset, member.capid)
  const promotion = getPromotionDetails(member, dutiesWithStatus, progress, currentLevel, asOf)
  return {
    capid: member.capid,
    nameFirst: member.nameFirst,
    nameLast: member.nameLast,
    rank: member.rank,
    orgid: member.orgid,
    memberUnitName: buildUnitName(dataset.orgByOrgid.get(member.orgid)),
    duties: dutiesWithStatus,
    tracks: tracksWithStatus,
    seniorAwards,
    levelsProgress: progress,
    level2Track,
    currentLevel,
    rankDate: member.rankDate,
    promotion,
  }
}

/**
 * Senior members with ACTIVE status. Fifty-year and life members are senior
 * members with full rights (CAPR 39-2 3.1, 3.3), which v1 left out.
 */
export function isSeniorMember(type: string): boolean {
  return classifyMemberType(type) === 'senior'
}

export function processSeniors(dataset: Dataset, orgids: ReadonlySet<number>, asOf: Date): ProcessedSenior[] {
  const pathMap = deriveLevelPathMap(dataset.plPaths)
  return dataset.members
    .filter(m => isSeniorMember(m.type) && m.mbrStatus.toUpperCase() === 'ACTIVE' && orgids.has(m.orgid))
    .map(m => processSenior(dataset, m, asOf, pathMap))
}
