/**
 * Cadet Programs domain module, ported from v1 createCadetDataService
 * (ServicesCadetDataService.html) plus UtilsCadetHelpers.html and
 * UtilsDateHelpers.html, corrected against CAPR 60-1 (18 Aug 2025) and
 * CAPVA 60-100 (May 2025). Pure functions over the indexed Dataset; every
 * time-dependent computation takes an explicit asOf.
 *
 * READY means the cadet has done everything a cadet controls and time in grade
 * is met. What leaders confirm at the promotion review (oath, participation,
 * expectations, uniform, feedback) is reported beside it in
 * leaderConfirmations and never changes the verdict.
 */

import type { CadetHfzRow, CadetRankRow, Dataset, MemberRow } from './dataset.js'
import {
  ACHIEVEMENT_AEROSPACE_MODULE_TASKS,
  ACHIEVEMENT_LEADERSHIP_MODULE_TASKS,
  CADET_ACHIEVEMENT_NAMES,
  CADET_ACHIEVEMENT_PATH_IDS,
  CADET_ACHIEVEMENT_PIONEERS,
  CADET_ACHIEVEMENT_REQUIREMENTS,
  CADET_ACTIVE_PARTICIPATION_TASKS,
  CADET_CHARACTER_FORUM_TASKS,
  CADET_DEFAULT_REQUIREMENTS,
  CADET_DRILL_TASKS,
  CADET_LEADERSHIP_EXPECTATIONS_TASKS,
  CADET_MAX_ACHIEVEMENT_ID,
  CADET_MILESTONE_ACHIEVEMENTS,
  CADET_MIN_TEST_SCORE,
  CADET_OATH_TASKS,
  CADET_PHASE_LEADERSHIP_FEEDBACK_TASKS,
  CADET_PHASES,
  CADET_PUBLIC_ACHIEVEMENT_NUMBERS,
  CADET_REQUIREMENT_LABELS,
  CADET_SDA_PRESENTATION_TASKS,
  CADET_SDA_SERVICE_TASKS,
  CADET_SDA_WRITING_TASKS,
  CADET_TIME_IN_GRADE_DAYS,
  CADET_UNIFORM_TASKS,
  HFZ_CREDIT_WINDOW_DAYS,
  MILESTONE_EXAM_TASKS,
  type RequirementKey,
} from './constants/cadetConstants.js'
import {
  ACCELERATED_TIME_IN_GRADE_DAYS,
  ACCELERATED_WAIVER_TASK,
  AEROSPACE_FAMILIES,
  CADET_WELCOME_COURSE_TASK,
  DRILL_EDITION_DATE,
  DRILL_PASS_MARKS,
  LEADERSHIP_CHAPTER_TEST_TASKS,
  NO_WAIT_ACHIEVEMENTS,
  SDA_WRITING_ORDER,
  SDA_WRITING_TYPES,
  honorCreditParts,
  type HonorCreditPart,
} from './constants/ruleOverrides.js'
import {
  CADET_PROTECTION_CONFIG,
  basicCreditOf,
  buildTrainingIndex,
  trainingValidUntil,
} from './cadetProtection.js'
import { addCalendarDays as addDays, ageOn, calendarDaysBetween } from './dates.js'

/** Calendar days since a date; never negative. */
function daysSince(date: Date, asOf: Date): number {
  return Math.max(0, calendarDaysBetween(date, asOf))
}

function fmtDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** v1 parseInt(score) || 0 (ServicesCadetDataService.html:369, :404, :415). */
function scoreOrZero(score: string | null): number {
  return score === null ? 0 : parseInt(score, 10) || 0
}

// --- Helpers over the dataset ---

function makeTaskCheck(dataset: Dataset, capid: number): (taskId: number | undefined) => boolean {
  // PL task credit counts only at StatusID 8, complete
  // (ServicesCadetDataService.html:224-228)
  return taskId =>
    taskId !== undefined && (dataset.completedCapidsByTaskId.get(taskId)?.has(capid) ?? false)
}

export function getCurrentCadetRank(dataset: Dataset, capid: number): CadetRankRow | null {
  const ranks = dataset.cadetRanksByCapid.get(capid)
  if (!ranks || ranks.length === 0) return null
  let best: CadetRankRow | null = null
  for (const r of ranks) {
    if (best === null || (r.rankDate?.getTime() ?? -Infinity) > (best.rankDate?.getTime() ?? -Infinity)) {
      best = r
    }
  }
  return best
}

export function getApprovedAchievements(dataset: Dataset, capid: number): number[] {
  return (dataset.cadetAchvAprsByCapid.get(capid) ?? [])
    .filter(a => a.status === 'APR')
    .map(a => a.cadetAchvId)
    .sort((a, b) => a - b)
}

/**
 * Approval date of one achievement: the APR row's DateCreated, then DateMod
 * (v1 prefers DateCreated: ComponentsCadetComponents.html:384-390,
 * ServicesCadetDataService.html:64-69). When both are the null sentinel,
 * fall back to CadetAchvFullReport.AprDate matched by achievement name.
 */
export function resolveApprovalDate(
  dataset: Dataset,
  capid: number,
  achievementId: number,
): Date | null {
  const apr = (dataset.cadetAchvAprsByCapid.get(capid) ?? []).find(
    a => a.cadetAchvId === achievementId && a.status === 'APR',
  )
  if (apr?.dateCreated) return apr.dateCreated
  if (apr?.dateMod) return apr.dateMod
  const name = CADET_ACHIEVEMENT_NAMES.get(achievementId)?.toLowerCase()
  if (name) {
    const full = (dataset.cadetAchvFullByCapid.get(capid) ?? []).find(
      r => r.achvName.trim().toLowerCase() === name,
    )
    if (full?.aprDate) return full.aprDate
  }
  return null
}

// --- Time in grade ---

export interface TimeInGrade {
  days: number
  weeks: number
  isEligible: boolean
  /** Effective date + requiredDays; null without an effective date. */
  eligibleOn: Date | null
  /** The date time in grade runs from. */
  since: Date | null
  /** 56, 28 with an accelerated promotion waiver, or 0 where no wait applies. */
  requiredDays: number
}

/**
 * ServicesCadetDataService.html:71-88. requiredDays comes from
 * requiredTimeInGradeDays; with 0 the cadet is eligible at once, even before
 * any grade is on record.
 */
export function getTimeInGrade(
  effectiveDate: Date | null,
  asOf: Date,
  requiredDays: number = CADET_TIME_IN_GRADE_DAYS,
): TimeInGrade {
  if (!effectiveDate) {
    return { days: 0, weeks: 0, isEligible: requiredDays === 0, eligibleOn: null, since: null, requiredDays }
  }
  const days = daysSince(effectiveDate, asOf)
  const eligibleOn = addDays(effectiveDate, requiredDays)
  return {
    days,
    weeks: Math.floor(days / 7),
    // Eligibility keys on the same boundary the read layer re-derives from the
    // stored tigEligibleOn (timeSensitive.deriveCadetState: asOf >= eligibleOn).
    // v1 used Math.ceil(daysSince) >= 56, which could flip eligible a few
    // hours earlier on a partial day 56; documented sub-day deviation.
    isEligible: requiredDays === 0 || asOf.getTime() >= eligibleOn.getTime(),
    eligibleOn,
    since: effectiveDate,
    requiredDays,
  }
}

/** The milestone that opens each phase; Phase I opens on joining. */
const PHASE_OPENED_BY: Readonly<Record<number, number>> = { 2: 4, 3: 10, 4: 14 }

/**
 * Whether an accelerated promotion waiver on record covers the phase the
 * achievement is in. JROTC credit is counted per phase (CAPR 60-1 5.6.2.3.1),
 * while ROTC and academy credit lasts (5.6.2.3.2); eServices keeps one dated
 * credit that does not say which it is. One given in this phase counts. One
 * from an earlier phase is reported and left for a leader to confirm.
 */
function acceleratedWaiver(
  dataset: Dataset,
  capid: number,
  achievementId: number,
): 'current' | 'earlier' | null {
  const credits = (dataset.taskCreditsByCapid.get(capid) ?? []).filter(
    c => c.taskId === ACCELERATED_WAIVER_TASK && c.statusId === 8,
  )
  if (credits.length === 0) return null
  const openedBy = PHASE_OPENED_BY[phaseFromAchievement(achievementId)]
  if (openedBy === undefined) return 'current'
  const phaseStart = resolveApprovalDate(dataset, capid, openedBy)
  return phaseStart !== null && credits.some(c => c.completed !== null && c.completed >= phaseStart)
    ? 'current'
    : 'earlier'
}

/** Days of time in grade an achievement needs (CAPR 60-1 5.6.2): 56, 28 or 0. */
export function requiredTimeInGradeDays(
  dataset: Dataset,
  capid: number,
  achievementId: number,
): number {
  if (NO_WAIT_ACHIEVEMENTS.includes(achievementId)) return 0
  return acceleratedWaiver(dataset, capid, achievementId) === 'current'
    ? ACCELERATED_TIME_IN_GRADE_DAYS
    : CADET_TIME_IN_GRADE_DAYS
}

export interface CadetStanding {
  /** Highest approved CadetAchvID; 0 when none. */
  currentAchievement: number
  /** Null once Spaatz is approved. */
  nextAchievement: number | null
  timeInGrade: TimeInGrade
}

/**
 * Where a cadet stands today: the achievement held, the one being worked, and
 * time in grade toward it with the right wait. Time runs from the current
 * achievement's APPROVAL date, not the rank date: consecutive achievements can
 * share a grade (CadetAchvID 8 and 9 are both C/CMSgt, so Billy Mitchell time
 * runs from Achievement 8's approval). The rank date, then the join date, are
 * fallbacks (ServicesCadetDataService.html:868-879).
 */
export function cadetStandingOf(dataset: Dataset, capid: number, asOf: Date): CadetStanding {
  const approved = getApprovedAchievements(dataset, capid)
  const currentAchievement = approved.length > 0 ? Math.max(...approved) : 0
  const next = currentAchievement + 1
  const nextAchievement = next <= CADET_MAX_ACHIEVEMENT_ID ? next : null
  const approvedOn =
    currentAchievement > 0 ? resolveApprovalDate(dataset, capid, currentAchievement) : null
  const since =
    approvedOn ??
    getCurrentCadetRank(dataset, capid)?.rankDate ??
    (currentAchievement === 0 ? (dataset.memberByCapid.get(capid)?.joined ?? null) : null)
  const requiredDays =
    nextAchievement !== null
      ? requiredTimeInGradeDays(dataset, capid, nextAchievement)
      : CADET_TIME_IN_GRADE_DAYS
  return { currentAchievement, nextAchievement, timeInGrade: getTimeInGrade(since, asOf, requiredDays) }
}

// --- HFZ ---

export type HfzState = 'PASSED' | 'ATTEMPTED' | 'EXPIRED' | 'NOT_ATTEMPTED'

export interface HfzStatus {
  status: HfzState
  message: string
  date: Date | null
  /** DateTaken + 180 days for the record that satisfied the window; else null. */
  validUntil: Date | null
}

/** Extensions and medical categories are not in the CAPWATCH fitness file (CAPR 60-1 5.4.5.5, 5.4.5.6). */
const HFZ_EXCEPTION_NOTE = 'unless extended or medically exempt'

/**
 * ServicesCadetDataService.html:90-194. Achievements 1-3 need ANY CPFT attempt
 * within 180 days of asOf; achievement 4 (Wright Brothers) through Eaker need
 * the Healthy Fitness Zone within 180 days (CAPR 60-1 5.4.5.3, 5.4.5.4).
 * Spaatz uses the Air Force Academy test instead: callers skip it (5.8.5.2).
 */
export function checkHfzStatus(
  dataset: Dataset,
  capid: number,
  achievementId: number,
  asOf: Date,
): HfzStatus {
  const requiresPassing = achievementId >= 4
  const records = (dataset.cadetHfzByCapid.get(capid) ?? [])
    .filter((h): h is CadetHfzRow & { dateTaken: Date } => h.dateTaken !== null)
    .sort((a, b) => b.dateTaken.getTime() - a.dateTaken.getTime())
  if (records.length === 0) {
    return { status: 'NOT_ATTEMPTED', message: 'No fitness test on record', date: null, validUntil: null }
  }

  // "Within 180 days" includes the 180th day, all of it.
  const inWindow = (h: { dateTaken: Date }) => calendarDaysBetween(h.dateTaken, asOf) <= HFZ_CREDIT_WINDOW_DAYS
  const valid = requiresPassing
    ? records.find(h => h.isPassed && inWindow(h))
    : records.find(inWindow)
  if (valid) {
    return {
      status: valid.isPassed ? 'PASSED' : 'ATTEMPTED',
      message: `${valid.isPassed ? 'HFZ attained' : 'CPFT attempted'} on ${fmtDate(valid.dateTaken)}`,
      date: valid.dateTaken,
      validUntil: addDays(valid.dateTaken, HFZ_CREDIT_WINDOW_DAYS),
    }
  }

  const lastPassing = records.find(h => h.isPassed)
  const last = lastPassing ?? records[0]
  if (!last) {
    return { status: 'NOT_ATTEMPTED', message: 'No fitness test on record', date: null, validUntil: null }
  }
  const ago = calendarDaysBetween(last.dateTaken, asOf)
  return {
    status: 'EXPIRED',
    message: `${lastPassing ? 'HFZ last attained' : 'CPFT last attempted'} ${fmtDate(last.dateTaken)}, ${ago} days ago, ${HFZ_EXCEPTION_NOTE}`,
    date: last.dateTaken,
    validUntil: null,
  }
}

// --- Activities ---

interface EncampmentCheck {
  completed: boolean
  dates: Date[]
  locations: (string | null)[]
}

/** ServicesCadetDataService.html:196-205. */
function checkEncampment(dataset: Dataset, capid: number): EncampmentCheck {
  const dates: Date[] = []
  const locations: (string | null)[] = []
  for (const a of dataset.cadetActivitiesByCapid.get(capid) ?? []) {
    if (a.type === 'ENCAMP' && a.completed) {
      dates.push(a.completed)
      locations.push(a.location)
    }
  }
  return { completed: dates.length > 0, dates, locations }
}

const CLS_ACTIVITY_TYPES: ReadonlySet<string> = new Set(['RCLS', 'COS', 'COS STAFF'])

/** Whole days until time in grade is met; 0 once it is. */
function daysLeft(tig: TimeInGrade, asOf: Date): number {
  if (tig.isEligible) return 0
  if (tig.eligibleOn === null) return tig.requiredDays
  return calendarDaysBetween(asOf, tig.eligibleOn)
}

/** ServicesCadetDataService.html:207-218: RCLS / COS / COS* activity credit. */
function checkCls(dataset: Dataset, capid: number): boolean {
  return (dataset.cadetActivitiesByCapid.get(capid) ?? []).some(a => {
    const type = a.type.toUpperCase()
    return (CLS_ACTIVITY_TYPES.has(type) || type.startsWith('COS')) && a.completed !== null
  })
}

// --- Phase / naming helpers (UtilsCadetHelpers.html) ---

/** UtilsCadetHelpers.html:2-11. 0 when no achievement or no phase match. */
export function phaseFromAchievement(achievementId: number): number {
  if (!achievementId) return 0
  for (const [phaseId, phase] of CADET_PHASES) {
    if (phase.achievements.includes(achievementId) || phase.milestoneAchv === achievementId) {
      return phaseId
    }
  }
  return 0
}

/**
 * The phase a cadet is in, 1 to 4: the phase of the achievement being worked.
 * A milestone award completes its phase (CAPR 60-1 5.1), so a cadet holding
 * Wright Brothers is in Phase II. Spaatz is an award after Phase IV, not a
 * fifth phase (5.1, 1.10).
 */
export function currentPhaseOf(nextAchievement: number | null): number {
  return nextAchievement === null ? 4 : Math.min(4, phaseFromAchievement(nextAchievement) || 1)
}

export function isMilestoneAchievement(achievementId: number): boolean {
  return CADET_MILESTONE_ACHIEVEMENTS.includes(achievementId)
}

/** UtilsCadetHelpers.html:18-29: base name plus pioneer name in parentheses. */
export function achievementDisplayName(achievementId: number): string {
  const base = CADET_ACHIEVEMENT_NAMES.get(achievementId) ?? `Achievement ${achievementId}`
  const pioneer = CADET_ACHIEVEMENT_PIONEERS.get(achievementId)
  return pioneer ? `${base} (${pioneer})` : base
}

/**
 * The number CAP gives an achievement, 1 to 16. Milestone awards have a name
 * and no number, so they return null: never fall back to the raw CadetAchvID,
 * which would show Billy Mitchell as "Achievement 10". Code that needs to order
 * or compare steps must use the CadetAchvID.
 */
export function publicAchievementNumber(achievementId: number): number | null {
  return CADET_PUBLIC_ACHIEVEMENT_NUMBERS.get(achievementId) ?? null
}

// --- Achievement requirement evaluation ---

/**
 * Who settles a requirement. 'cadet' requirements and 'time' decide READY;
 * 'leader' requirements are confirmed at the promotion review.
 */
export type RequirementOwner = 'cadet' | 'leader' | 'time'

export interface RequirementStatus {
  key: RequirementKey
  label: string
  completed: boolean
  value: string | null
  owner: RequirementOwner
}

export type LeaderConfirmationKey =
  | 'cadetOath'
  | 'activeParticipation'
  | 'leadershipExpectations'
  | 'uniformWear'
  | 'leadershipFeedback'
  | 'fitnessActivity'
  | 'spaatzApproval'

/** One thing a leader confirms at the promotion review. Never gates READY. */
export interface LeaderConfirmation {
  key: LeaderConfirmationKey
  label: string
  /** True or false as eServices has it; null when eServices keeps no record of it. */
  recorded: boolean | null
}

export interface AchievementRequirementsResult {
  achievementId: number
  requirements: RequirementStatus[]
  completed: RequirementStatus[]
  /** What the cadet can still do comes first. */
  pending: RequirementStatus[]
  /** Share of every listed requirement, leader items and time in grade included. */
  completionPercent: number
  leaderConfirmations: LeaderConfirmation[]
}

/** Confirmed by leaders at the review (CAPR 60-1 5.2.3, 5.7, 5.7.1). */
const LEADER_KEYS: ReadonlySet<RequirementKey> = new Set([
  'cadetOath',
  'activeParticipation',
  'leadershipExpectations',
  'uniformWear',
  'leadershipFeedback',
])

function ownerOf(key: RequirementKey): RequirementOwner {
  return key === 'timeInGrade' ? 'time' : LEADER_KEYS.has(key) ? 'leader' : 'cadet'
}

const LEADER_LABELS: Readonly<Record<LeaderConfirmationKey, string>> = {
  cadetOath: 'Cadet Oath from memory',
  activeParticipation: 'Active participation in unit meetings',
  leadershipExpectations: 'Meets the leadership expectations for the grade',
  uniformWear: 'Wears the uniform properly',
  leadershipFeedback: 'Leadership feedback for this phase (CAPF 60-90 series)',
  fitnessActivity: 'One 45-minute fitness activity since the last promotion',
  spaatzApproval: 'Unit and wing commander approval to test (CAPF 60-87)',
}

function leaderConfirmationsOf(
  achievementId: number,
  requirements: readonly RequirementStatus[],
): LeaderConfirmation[] {
  const item = (key: LeaderConfirmationKey, recorded: boolean | null): LeaderConfirmation => ({
    key,
    label: LEADER_LABELS[key],
    recorded,
  })
  // Spaatz: unit and wing approval, nothing recorded task by task (CAPR 60-1 5.8.1).
  if (achievementId === 21) return [item('spaatzApproval', null)]
  const out = requirements
    .filter(r => r.owner === 'leader')
    .map(r => item(r.key as LeaderConfirmationKey, r.completed))
  // Achievement 2 through Eaker; eServices has no task for it (CAPR 60-1 5.4.5.3, 5.4.5.4).
  if (achievementId >= 2) out.push(item('fitnessActivity', null))
  return out
}

const ACHIEVEMENT_SCOPED_LABELS: Partial<Record<RequirementKey, string>> = {
  activeParticipation: 'Active Participation',
  cadetOath: 'Cadet Oath',
  leadershipExpectations: 'Leadership Expectations',
  uniformWear: 'Uniform',
}

const PHASE_FEEDBACK_LABELS: Record<number, string> = {
  1: 'Phase I Leadership Feedback',
  2: 'Phase II Leadership Feedback',
  3: 'Phase III Leadership Feedback',
  4: 'Phase IV Leadership Feedback',
}

/** ServicesCadetDataService.html:233-263. */
function requirementLabel(key: RequirementKey, achievementId: number): string {
  if (key === 'physicalFitness') {
    return achievementId <= 3
      ? CADET_REQUIREMENT_LABELS.physicalFitness.early
      : CADET_REQUIREMENT_LABELS.physicalFitness.standard
  }
  const scoped = ACHIEVEMENT_SCOPED_LABELS[key]
  if (scoped) {
    const base = CADET_ACHIEVEMENT_NAMES.get(achievementId) ?? `Achievement ${achievementId}`
    return `${base} - ${scoped}`
  }
  if (key === 'leadershipFeedback') {
    return (
      PHASE_FEEDBACK_LABELS[phaseFromAchievement(achievementId)] ??
      CADET_REQUIREMENT_LABELS.leadershipFeedback
    )
  }
  const label = CADET_REQUIREMENT_LABELS[key]
  return typeof label === 'string' ? label : key
}

interface ModuleCompletion {
  completed: boolean
  doneCount: number
  total: number
}

function moduleCompletion(
  moduleTasks: readonly number[] | undefined,
  isTaskCompleted: (taskId: number | undefined) => boolean,
): ModuleCompletion {
  if (!moduleTasks || moduleTasks.length === 0) return { completed: false, doneCount: 0, total: 0 }
  let done = 0
  for (const t of moduleTasks) if (isTaskCompleted(t)) done++
  return { completed: done === moduleTasks.length, doneCount: done, total: moduleTasks.length }
}

function passFail(req: RequirementStatus, done: boolean): void {
  req.completed = done
  req.value = done ? 'Passed' : 'Not passed'
}

/**
 * Per-achievement requirement evaluation, ported from
 * ServicesCadetDataService.html:220-689. Joins CADET_ACHIEVEMENT_REQUIREMENTS
 * to the PL task maps and to CadetAchv column evidence.
 */
export function getAchievementRequirements(
  dataset: Dataset,
  capid: number,
  achievementId: number,
  timeInGrade: TimeInGrade | null,
  asOf: Date,
): AchievementRequirementsResult {
  const achvData = (dataset.cadetAchvByCapid.get(capid) ?? []).find(
    a => a.cadetAchvId === achievementId,
  )
  const isTaskCompleted = makeTaskCheck(dataset, capid)

  const keys = CADET_ACHIEVEMENT_REQUIREMENTS.get(achievementId) ?? CADET_DEFAULT_REQUIREMENTS
  const reqs = new Map<RequirementKey, RequirementStatus>()
  const addReq = (key: RequirementKey): RequirementStatus => {
    const added: RequirementStatus = {
      key,
      label: requirementLabel(key, achievementId),
      completed: false,
      value: null,
      owner: ownerOf(key),
    }
    reqs.set(key, added)
    return added
  }
  for (const key of keys) addReq(key)
  const req = (key: RequirementKey): RequirementStatus | undefined => reqs.get(key)

  const taskActiveParticipation =
    reqs.has('activeParticipation') &&
    isTaskCompleted(CADET_ACTIVE_PARTICIPATION_TASKS.get(achievementId))
  const taskCadetOath =
    reqs.has('cadetOath') && isTaskCompleted(CADET_OATH_TASKS.get(achievementId))
  const taskDrillTest =
    reqs.has('drillTest') && isTaskCompleted(CADET_DRILL_TASKS.get(achievementId))
  const taskCharacterForum =
    reqs.has('characterDevelopment') &&
    isTaskCompleted(CADET_CHARACTER_FORUM_TASKS.get(achievementId))

  const tigReq = req('timeInGrade')
  if (timeInGrade && tigReq) {
    // The wait depends on the achievement asked about, not on the one the
    // caller had in mind, so it is settled here (CAPR 60-1 5.6.2).
    const requiredDays = requiredTimeInGradeDays(dataset, capid, achievementId)
    const tig = getTimeInGrade(timeInGrade.since, asOf, requiredDays)
    if (requiredDays === 0) {
      tigReq.completed = true
      tigReq.value = 'No time in grade requirement'
    } else {
      tigReq.completed = tig.isEligible
      tigReq.value = tig.isEligible
        ? `${tig.days} days (${tig.weeks} weeks)`
        : `${tig.days} days (need ${daysLeft(tig, asOf)} more days)`
      if (requiredDays === ACCELERATED_TIME_IN_GRADE_DAYS) {
        tigReq.value += `, accelerated: ${ACCELERATED_TIME_IN_GRADE_DAYS} days`
      } else if (!tig.isEligible && acceleratedWaiver(dataset, capid, achievementId) === 'earlier') {
        tigReq.value += '. An accelerated waiver from an earlier phase is on record: confirm whether it still applies'
      }
    }
  }

  // Cadets 18 and over may not promote without current Cadet Protection
  // training (CAPR 60-2 3.2.3).
  const dob = dataset.memberByCapid.get(capid)?.dob ?? null
  if (dob !== null && ageOn(dob, asOf) >= CADET_PROTECTION_CONFIG.cadetRequiredAge) {
    const protection = checkCadetProtection(dataset, capid, asOf)
    const protectionReq = addReq('cadetProtection')
    protectionReq.completed = protection.current
    protectionReq.value =
      protection.validUntil === null
        ? 'Not on record'
        : `${protection.current ? 'Current through' : 'Ran out'} ${fmtDate(protection.validUntil)}`
  }

  const fitnessReq = req('physicalFitness')
  if (fitnessReq) {
    // HFZ is always evaluated from CadetHFZInformation, independent of any
    // CadetAchv record (ServicesCadetDataService.html:305-311)
    const hfzStatus = checkHfzStatus(dataset, capid, achievementId, asOf)
    fitnessReq.completed = hfzStatus.status === 'PASSED' || hfzStatus.status === 'ATTEMPTED'
    fitnessReq.value = hfzStatus.message
  }

  const leadExpectReq = req('leadershipExpectations')
  if (leadExpectReq) {
    const done = isTaskCompleted(CADET_LEADERSHIP_EXPECTATIONS_TASKS.get(achievementId))
    leadExpectReq.completed = done
    leadExpectReq.value = done ? 'Completed' : 'Not completed'
  }

  const uniformReq = req('uniformWear')
  if (uniformReq) {
    const done = isTaskCompleted(CADET_UNIFORM_TASKS.get(achievementId))
    uniformReq.completed = done
    uniformReq.value = done ? 'Completed' : 'Not completed'
  }

  const feedbackReq = req('leadershipFeedback')
  if (feedbackReq) {
    const done = isTaskCompleted(
      CADET_PHASE_LEADERSHIP_FEEDBACK_TASKS.get(phaseFromAchievement(achievementId)),
    )
    feedbackReq.completed = done
    feedbackReq.value = done ? 'Completed' : 'Not completed'
  }

  const welcomeReq = req('cadetWelcomeCourse')
  if (welcomeReq) {
    const done = isTaskCompleted(CADET_WELCOME_COURSE_TASK)
    welcomeReq.completed = done
    welcomeReq.value = done ? 'Completed' : 'Not completed'
  }

  const leadershipReq = req('leadershipTest')
  if (leadershipReq) {
    // Either the Cadet Interactive module or the Learn to Lead chapter test
    // (CAPR 60-1 5.4.1), then the old CadetAchv written test, which eServices
    // stopped filling in 2021. CadetAchvID 15+ has only the chapter test.
    const viaModule = moduleCompletion(
      ACHIEVEMENT_LEADERSHIP_MODULE_TASKS.get(achievementId),
      isTaskCompleted,
    ).completed
    const viaTest = isTaskCompleted(LEADERSHIP_CHAPTER_TEST_TASKS.get(achievementId))
    let completed = viaModule || viaTest
    let value = 'Not started'
    if (viaModule && achievementId < 15) value = 'Completed via Cadet Interactive Module'
    else if (completed) value = 'Completed via Learn to Lead Chapter'
    if (!completed && achvData?.leadLabDateP) {
      const score = scoreOrZero(achvData.leadLabScore)
      completed = score >= CADET_MIN_TEST_SCORE
      value = `${score}% on ${fmtDate(achvData.leadLabDateP)} (Learn to Lead)`
    }
    leadershipReq.completed = completed
    leadershipReq.value = value
  }

  const aerospaceReq = req('aerospaceTest')
  if (aerospaceReq) {
    // The test CAPVA 60-100 assigns to this achievement, or as many different
    // tests from the same book as the achievement's place in it: eServices
    // accepts any of them, and cadets took them in any order before May 2025.
    const isJof = achievementId >= 11
    const viaAssigned = moduleCompletion(
      ACHIEVEMENT_AEROSPACE_MODULE_TASKS.get(achievementId),
      isTaskCompleted,
    ).completed
    const family = AEROSPACE_FAMILIES.find(f => f.achievements.includes(achievementId))
    const needed = family !== undefined ? family.achievements.indexOf(achievementId) + 1 : 0
    const done = family?.tasks.filter(t => isTaskCompleted(t)).length ?? 0
    let completed = viaAssigned || (needed > 0 && done >= needed)
    let value = 'Not started'
    if (viaAssigned) {
      value = isJof ? 'Completed via Journey of Flight Test' : 'Completed via Cadet Interactive Module'
    } else if (completed) {
      value = `Completed: ${done} different tests done, taken out of order`
    }
    if (!completed && achvData?.aeDateP) {
      const score = scoreOrZero(achvData.aeScore)
      completed = score >= CADET_MIN_TEST_SCORE
      value = `${score}% on ${fmtDate(achvData.aeDateP)} (Written Test)`
    }
    aerospaceReq.completed = completed
    aerospaceReq.value = value
  }

  const drillReq = req('drillTest')
  if (drillReq) {
    // The PL task, or an old raw score at or above that test's own pass mark
    // (CAPP 60-34). A score below it is a failed test, not a pass.
    if (achvData?.drillDate) {
      const score = scoreOrZero(achvData.drillScore)
      const mark = DRILL_PASS_MARKS.get(achievementId)
      const pass =
        achvData.drillDate < DRILL_EDITION_DATE ? (mark?.earlierPass ?? mark?.pass) : mark?.pass
      drillReq.completed = taskDrillTest || (pass !== undefined && score >= pass)
      drillReq.value = `Score: ${score} on ${fmtDate(achvData.drillDate)}${drillReq.completed || pass === undefined ? '' : ` (needs ${pass})`}`
    } else {
      drillReq.completed = taskDrillTest
      drillReq.value = taskDrillTest ? 'Completed' : 'Not started'
    }
  }

  // Staff Duty Analysis, three parts, post-Mitchell: CadetAchv date fields
  // first, then PL_MemberTaskCredit (ServicesCadetDataService.html:424-463,
  // :551-568)
  const sdaServiceReq = req('sdaService')
  if (sdaServiceReq) {
    if (achvData?.staffServiceDate) {
      sdaServiceReq.completed = true
      sdaServiceReq.value = `Completed on ${fmtDate(achvData.staffServiceDate)}`
    } else {
      const done = isTaskCompleted(CADET_SDA_SERVICE_TASKS.get(achievementId))
      if (achvData) {
        if (done) {
          sdaServiceReq.completed = true
          sdaServiceReq.value = 'Completed'
        }
      } else {
        sdaServiceReq.completed = done
        sdaServiceReq.value = done ? 'Completed' : 'Not started'
      }
    }
  }

  const sdaPresentationReq = req('sdaPresentation')
  if (sdaPresentationReq) {
    if (achvData?.oralPresentationDate) {
      sdaPresentationReq.completed = true
      sdaPresentationReq.value = `Completed on ${fmtDate(achvData.oralPresentationDate)}`
    } else {
      const done = isTaskCompleted(CADET_SDA_PRESENTATION_TASKS.get(achievementId))
      if (achvData) {
        if (done) {
          sdaPresentationReq.completed = true
          sdaPresentationReq.value = 'Completed'
        }
      } else {
        sdaPresentationReq.completed = done
        sdaPresentationReq.value = done ? 'Completed' : 'Not started'
      }
    }
  }

  const sdaWritingReq = req('sdaWriting')
  if (sdaWritingReq) {
    if (achvData?.technicalWritingAssignmentDate) {
      sdaWritingReq.completed = true
      sdaWritingReq.value = `Completed on ${fmtDate(achvData.technicalWritingAssignmentDate)}`
    } else {
      // One new document type per achievement, none repeated (CAPR 60-1
      // 5.4.4.2). The tasks do not say which achievement they were for, so the
      // cadet needs as many different types as achievements with a paper.
      const types = new Set<number | string>(CADET_SDA_WRITING_TASKS.filter(t => isTaskCompleted(t)))
      for (const a of dataset.cadetAchvByCapid.get(capid) ?? []) {
        if (!a.technicalWritingAssignmentDate) continue
        const name = (a.technicalWritingAssignment ?? '').toUpperCase().trim()
        types.add(SDA_WRITING_TYPES[name] ?? `achievement ${a.cadetAchvId}`)
      }
      const needed = SDA_WRITING_ORDER.indexOf(achievementId) + 1
      const done = needed > 0 && types.size >= needed
      sdaWritingReq.completed = done
      sdaWritingReq.value = done
        ? 'Completed'
        : `${types.size} of ${needed} different papers on record`
    }
  }

  const activeReq = req('activeParticipation')
  if (activeReq) {
    const achvActive = achvData
      ? achvData.activePart === 'True' || achvData.activePart === '1'
      : false
    activeReq.completed = achvActive || taskActiveParticipation
    activeReq.value = activeReq.completed ? 'Yes' : 'No'
  }

  const oathReq = req('cadetOath')
  if (oathReq) {
    const achvOath = achvData ? achvData.cadetOath === 'True' || achvData.cadetOath === '1' : false
    oathReq.completed = achvOath || taskCadetOath
    oathReq.value = oathReq.completed ? 'Recited' : 'Not Recited'
  }

  const charReq = req('characterDevelopment')
  if (charReq) {
    if (achvData?.moralLDateP) {
      charReq.completed = true
      charReq.value = `Completed on ${fmtDate(achvData.moralLDateP)}`
    } else {
      charReq.completed = taskCharacterForum
      charReq.value = taskCharacterForum ? 'Completed' : 'Not completed'
    }
  }

  // Milestone-specific requirements from PL_MemberTaskCredit
  // (ServicesCadetDataService.html:584-683)
  const wingmanReq = req('cadetWingmanCourse')
  if (wingmanReq) {
    // Some wings see it in the achievement's own record and not in the task credit.
    const done = isTaskCompleted(MILESTONE_EXAM_TASKS.cadetWingmanCourse)
    const recorded = achvData?.moralLDateP ?? null
    wingmanReq.completed = done || recorded !== null
    wingmanReq.value = recorded ? `Completed on ${fmtDate(recorded)}` : done ? 'Completed' : 'Not completed'
  }

  const wrightReq = req('wrightBrothersLeadershipExam')
  if (wrightReq) passFail(wrightReq, isTaskCompleted(MILESTONE_EXAM_TASKS.wrightBrothersLeadershipExam))

  const speech8Req = req('achievement8Speech')
  if (speech8Req) passFail(speech8Req, isTaskCompleted(MILESTONE_EXAM_TASKS.achievement8Speech))
  const essay8Req = req('achievement8Essay')
  if (essay8Req) passFail(essay8Req, isTaskCompleted(MILESTONE_EXAM_TASKS.achievement8Essay))

  const mitchellLeadReq = req('mitchellLeadershipExam')
  if (mitchellLeadReq) passFail(mitchellLeadReq, isTaskCompleted(MILESTONE_EXAM_TASKS.mitchellLeadershipExam))
  const mitchellAeroReq = req('mitchellAerospaceExam')
  if (mitchellAeroReq) passFail(mitchellAeroReq, isTaskCompleted(MILESTONE_EXAM_TASKS.mitchellAerospaceExam))

  const encampmentReq = req('encampment')
  if (encampmentReq) {
    // Encampment credit is the PL task OR a completed ENCAMP activity
    // (ServicesCadetDataService.html:611-636)
    const enc = checkEncampment(dataset, capid)
    const done = isTaskCompleted(MILESTONE_EXAM_TASKS.encampment) || enc.completed
    let value = 'Not completed'
    if (done && enc.completed) {
      const date = enc.dates[0]
      const location = enc.locations[0]
      value = date
        ? location
          ? `Completed on ${fmtDate(date)} at ${location}`
          : `Completed on ${fmtDate(date)}`
        : 'Completed'
    } else if (done) {
      value = 'Completed'
    }
    encampmentReq.completed = done
    encampmentReq.value = value
  }

  const earhartReq = req('earhartLeadershipExam')
  if (earhartReq) passFail(earhartReq, isTaskCompleted(MILESTONE_EXAM_TASKS.earhartLeadershipExam))

  const eakerSpeechReq = req('eakerSpeech')
  if (eakerSpeechReq) passFail(eakerSpeechReq, isTaskCompleted(MILESTONE_EXAM_TASKS.eakerSpeech))
  const eakerEssayReq = req('eakerEssay')
  if (eakerEssayReq) passFail(eakerEssayReq, isTaskCompleted(MILESTONE_EXAM_TASKS.eakerEssay))

  const clsReq = req('cls')
  if (clsReq) {
    // CLS credit is the PL task OR a completed RCLS / COS activity
    // (ServicesCadetDataService.html:646-659)
    const done = isTaskCompleted(MILESTONE_EXAM_TASKS.cls) || checkCls(dataset, capid)
    clsReq.completed = done
    clsReq.value = done ? 'Completed' : 'Not completed'
  }

  const spaatzLeadReq = req('spaatzLeadershipExam')
  if (spaatzLeadReq) passFail(spaatzLeadReq, isTaskCompleted(MILESTONE_EXAM_TASKS.spaatzLeadershipExam))
  const spaatzJofReq = req('spaatzJOFExam')
  if (spaatzJofReq) passFail(spaatzJofReq, isTaskCompleted(MILESTONE_EXAM_TASKS.spaatzJOFExam))
  const spaatzEssayReq = req('spaatzEssay')
  if (spaatzEssayReq) passFail(spaatzEssayReq, isTaskCompleted(MILESTONE_EXAM_TASKS.spaatzEssay))
  const spaatzCfaReq = req('spaatzCFA')
  if (spaatzCfaReq) passFail(spaatzCfaReq, isTaskCompleted(MILESTONE_EXAM_TASKS.spaatzCFA))

  const all = [...reqs.values()]
  const completedList = all.filter(r => r.completed)
  const open = all.filter(r => !r.completed)
  const pendingList = [...open.filter(r => r.owner === 'cadet'), ...open.filter(r => r.owner !== 'cadet')]
  return {
    achievementId,
    requirements: all,
    completed: completedList,
    pending: pendingList,
    completionPercent: Math.round((completedList.length / all.length) * 100),
    leaderConfirmations: leaderConfirmationsOf(achievementId, all),
  }
}

/** Cadet Protection currency for one cadet from the training table (CAPR 60-2 3.2.3, 3.2.4). */
export function checkCadetProtection(
  dataset: Dataset,
  capid: number,
  asOf: Date,
): { current: boolean; validUntil: Date | null } {
  const entry = buildTrainingIndex(dataset.trainingByCapid.get(capid) ?? []).get(capid)
  const credit = basicCreditOf(entry)
  if (credit === null) return { current: false, validUntil: null }
  const validUntil = trainingValidUntil(credit.date)
  // Good through the last day.
  return { current: asOf.getTime() < addDays(validUntil, 1).getTime(), validUntil }
}

/** Encampment credit: the PL task, which also carries equivalents, or a dated activity (CAPR 60-1 9.6). */
export function hasEncampmentCredit(dataset: Dataset, capid: number): boolean {
  return (
    makeTaskCheck(dataset, capid)(MILESTONE_EXAM_TASKS.encampment) ||
    checkEncampment(dataset, capid).completed
  )
}

// --- Honor credit ---

/** Null where the achievement has no such part (CAPR 60-1 5.4.1.2, 5.4.1.4). */
export type HonorCreditLegacyDetails = Record<HonorCreditPart, boolean | null>

export interface HonorCreditResult {
  earned: boolean
  /** EarnedDate captured from the ExtraCreditEarned blob, verbatim. */
  earnedDate: string | null
  reason: string | null
  legacyDetails: HonorCreditLegacyDetails | null
}

/** ServicesCadetDataService.html:703-708: regex over the JSON-ish blob. */
function parseExtraCredit(raw: string | null): { earned: boolean; earnedDate: string | null } {
  const text = raw ?? ''
  return {
    earned: /CreditEarned\s*:\s*true/i.test(text),
    earnedDate: /EarnedDate\s*:\s*([0-9-]+)/i.exec(text)?.[1] ?? null,
  }
}

/** v1 honor-credit test-score check has no || 0 (ServicesCadetDataService.html:748-753). */
function scoreOrNaN(score: string | null): number {
  return score === null ? NaN : parseInt(score, 10)
}

/**
 * Honor credit for one achievement (ServicesCadetDataService.html:691-768).
 * Primary source is PL_MemberPathCredit.ExtraCreditEarned on the achievement's
 * path with StatusID 8. Only when no path credit rows exist for that path is it
 * worked out: every interactive module and written test the achievement has,
 * which differs by phase, and never in Phase IV (CAPR 60-1 5.4.1.4).
 */
export function checkHonorCredit(
  dataset: Dataset,
  capid: number,
  achievementId: number,
): HonorCreditResult {
  if (isMilestoneAchievement(achievementId)) {
    return { earned: false, earnedDate: null, reason: 'N/A - Milestone Award', legacyDetails: null }
  }
  const pathId = CADET_ACHIEVEMENT_PATH_IDS.get(achievementId)
  if (pathId === undefined) {
    return { earned: false, earnedDate: null, reason: 'N/A - No Path Mapping', legacyDetails: null }
  }

  const pathCredits = (dataset.pathCreditsByCapid.get(capid) ?? []).filter(
    mp => mp.pathId === pathId && mp.statusId === 8,
  )
  const earnedCredits = pathCredits.map(mp => parseExtraCredit(mp.extraCreditEarned)).filter(ec => ec.earned)
  if (earnedCredits.length > 0) {
    const dated = earnedCredits.find(ec => ec.earnedDate !== null) ?? earnedCredits[0]
    return { earned: true, earnedDate: dated?.earnedDate ?? null, reason: null, legacyDetails: null }
  }
  if (pathCredits.length > 0) {
    return { earned: false, earnedDate: null, reason: 'Extra credit not earned', legacyDetails: null }
  }

  const achvData = (dataset.cadetAchvByCapid.get(capid) ?? []).find(
    a => a.cadetAchvId === achievementId,
  )
  const isTaskCompleted = makeTaskCheck(dataset, capid)
  const parts = honorCreditParts(achievementId)
  if (parts === null) {
    return { earned: false, earnedDate: null, reason: 'Not available in Phase IV', legacyDetails: null }
  }
  const allDone = (tasks: readonly number[] | undefined): boolean =>
    tasks !== undefined && tasks.every(t => isTaskCompleted(t))
  const aerospaceTasks = ACHIEVEMENT_AEROSPACE_MODULE_TASKS.get(achievementId)
  const evidence: Record<HonorCreditPart, boolean> = {
    leadershipModule: allDone(ACHIEVEMENT_LEADERSHIP_MODULE_TASKS.get(achievementId)),
    leadershipTest:
      isTaskCompleted(LEADERSHIP_CHAPTER_TEST_TASKS.get(achievementId)) ||
      (!!achvData?.leadLabDateP && scoreOrNaN(achvData.leadLabScore) >= CADET_MIN_TEST_SCORE),
    aerospaceModule: allDone(aerospaceTasks),
    // Journey of Flight tasks are the written test itself.
    aerospaceTest:
      (achievementId >= 11 && allDone(aerospaceTasks)) ||
      (!!achvData?.aeDateP && scoreOrNaN(achvData.aeScore) >= CADET_MIN_TEST_SCORE),
  }
  const part = (key: HonorCreditPart): boolean | null => (parts.includes(key) ? evidence[key] : null)
  return {
    earned: parts.every(p => evidence[p]),
    earnedDate: null,
    reason: null,
    legacyDetails: {
      leadershipModule: part('leadershipModule'),
      aerospaceModule: part('aerospaceModule'),
      leadershipTest: part('leadershipTest'),
      aerospaceTest: part('aerospaceTest'),
    },
  }
}

// --- Promotion readiness ---

export type PromotionState =
  | 'SPAATZ_COMPLETE'
  | 'READY'
  | 'TIME_PENDING'
  | 'NEARLY_READY'
  | 'IN_PROGRESS'
  | 'NOT_STARTED'

export interface PromotionReadiness {
  state: PromotionState
  message: string
}

export interface ReadinessTally {
  /** Requirements the cadet controls: these and time in grade decide READY. */
  controllableDone: number
  controllableTotal: number
  /** Of the leadership, fitness and aerospace groups, how many are done. */
  hardDone: number
}

/** The one count behind both the live verdict and the facts stored for later. */
export function tallyRequirements(requirements: readonly RequirementStatus[]): ReadinessTally {
  const byKey = new Map(requirements.map(r => [r.key, r] as const))
  const done = (key: RequirementKey): boolean => byKey.get(key)?.completed === true
  const controllable = requirements.filter(r => r.owner === 'cadet')
  return {
    controllableDone: controllable.filter(r => r.completed).length,
    controllableTotal: controllable.length,
    // NEARLY_READY is this app's own marker, not CAP's: 2 of the 3 groups
    // (ServicesCadetDataService.html:791-805). Eaker's leadership work is its
    // speech and essay.
    hardDone: [
      done('leadershipTest') ||
        done('wrightBrothersLeadershipExam') ||
        done('mitchellLeadershipExam') ||
        done('earhartLeadershipExam') ||
        (done('eakerSpeech') && done('eakerEssay')) ||
        done('spaatzLeadershipExam'),
      done('physicalFitness') || done('spaatzCFA'),
      done('aerospaceTest') || done('mitchellAerospaceExam') || done('spaatzJOFExam'),
    ].filter(Boolean).length,
  }
}

/** Six-state machine ported from ServicesCadetDataService.html:770-810. */
export function calculatePromotionReadiness(
  dataset: Dataset,
  capid: number,
  currentAchievement: number,
  timeInGrade: TimeInGrade,
  asOf: Date,
): PromotionReadiness {
  const next = currentAchievement + 1
  if (next > CADET_MAX_ACHIEVEMENT_ID) {
    return { state: 'SPAATZ_COMPLETE', message: 'Spaatz Award achieved!' }
  }

  const { requirements } = getAchievementRequirements(dataset, capid, next, timeInGrade, asOf)
  // The wait for this step, so Achievement 1 and Spaatz have none (CAPR 60-1 5.6.2).
  const tig = getTimeInGrade(timeInGrade.since, asOf, requiredTimeInGradeDays(dataset, capid, next))
  const tally = tallyRequirements(requirements)
  const reqsReady = tally.controllableDone === tally.controllableTotal

  if (tig.isEligible && reqsReady) {
    return { state: 'READY', message: 'Ready for a promotion review' }
  }
  if (reqsReady) {
    return { state: 'TIME_PENDING', message: `${daysLeft(tig, asOf)} days until eligible` }
  }
  if (tally.hardDone >= 2) return { state: 'NEARLY_READY', message: 'Nearly ready' }
  if (tally.controllableDone > 0) return { state: 'IN_PROGRESS', message: 'In progress' }
  return { state: 'NOT_STARTED', message: 'Not started' }
}

// --- Per-cadet processing ---

export interface CadetDutySummary {
  duty: string
  date: Date | null
  orgName: string
}

export interface MilestoneAward {
  award: string
  awardNo: string | null
  completed: Date
}

export interface HonorCreditEarned {
  achievementId: number
  earnedDate: string | null
}

export interface ProcessedCadet {
  capid: number
  nameFirst: string
  nameLast: string
  orgid: number
  unitName: string
  rank: string | null
  rankDate: Date | null
  cadetDuties: CadetDutySummary[]
  approvedAchievements: number[]
  /** Highest approved CadetAchvID; 0 when none approved. */
  currentAchievement: number
  currentAchievementName: string | null
  publicAchievementNumber: number | null
  nextAchievement: number | null
  nextAchievementName: string | null
  /** Phase being worked, 1 to 4 (currentPhaseOf). */
  phase: number
  timeInGrade: TimeInGrade
  /** Stored date the read layer re-derives TIG state from at any asOf. */
  tigCompleteOn: Date | null
  /** Approval-date based; feeds the 90+/120-day promotion tiles and reports. */
  lastPromotionDate: Date | null
  /** Fitness status against the next achievement's rule; null from Spaatz on. */
  hfz: HfzStatus | null
  /** Stored date the read layer re-derives HFZ currency from at any asOf. */
  hfzValidUntil: Date | null
  /** Last day of current Cadet Protection training; null when none is on record. */
  protectionValidUntil: Date | null
  promotion: PromotionReadiness
  nextRequirements: AchievementRequirementsResult | null
  milestoneAwards: MilestoneAward[]
  honorCreditAchievements: HonorCreditEarned[]
  nextHonorCreditStatus: HonorCreditResult | null
}

/** GLR-MI-205 formatting, unit zero-stripped then left-padded to 3 (ServicesCadetDataService.html:894-903). */
function orgUnitName(dataset: Dataset, orgid: number): string {
  const org = dataset.orgByOrgid.get(orgid)
  if (!org) return 'Unknown'
  const unit = org.unit ? org.unit.replace(/^0+/, '').padStart(3, '0') : '000'
  return `${org.region}-${org.wing}-${unit}`
}

export function processCadet(dataset: Dataset, member: MemberRow, asOf: Date): ProcessedCadet {
  const capid = member.capid
  const currentRank = getCurrentCadetRank(dataset, capid)
  const approved = getApprovedAchievements(dataset, capid)
  const { currentAchievement, nextAchievement, timeInGrade } = cadetStandingOf(dataset, capid, asOf)

  const promotion = calculatePromotionReadiness(dataset, capid, currentAchievement, timeInGrade, asOf)
  const nextRequirements =
    nextAchievement !== null
      ? getAchievementRequirements(dataset, capid, nextAchievement, timeInGrade, asOf)
      : null
  // Spaatz takes the Air Force Academy fitness test, not the HFZ (CAPR 60-1 5.8.5.2).
  const hfz =
    nextAchievement !== null && nextAchievement < CADET_MAX_ACHIEVEMENT_ID
      ? checkHfzStatus(dataset, capid, nextAchievement, asOf)
      : null

  const milestoneAwards: MilestoneAward[] = []
  for (const a of dataset.cadetAwardsByCapid.get(capid) ?? []) {
    if (a.completed) milestoneAwards.push({ award: a.award, awardNo: a.awardNo, completed: a.completed })
  }

  const honorCreditAchievements: HonorCreditEarned[] = []
  for (const achievementId of approved) {
    const credit = checkHonorCredit(dataset, capid, achievementId)
    if (credit.earned) honorCreditAchievements.push({ achievementId, earnedDate: credit.earnedDate })
  }
  const nextHonorCreditStatus =
    nextAchievement !== null ? checkHonorCredit(dataset, capid, nextAchievement) : null

  const cadetDuties: CadetDutySummary[] = (dataset.cadetDutiesByCapid.get(capid) ?? [])
    .filter(d => d.duty !== '' && !d.duty.toUpperCase().includes('#REF'))
    .map(d => ({ duty: d.duty, date: d.dateMod, orgName: orgUnitName(dataset, d.orgid) }))

  return {
    capid,
    nameFirst: member.nameFirst,
    nameLast: member.nameLast,
    orgid: member.orgid,
    unitName: orgUnitName(dataset, member.orgid),
    rank: currentRank?.rank ?? null,
    rankDate: currentRank?.rankDate ?? null,
    cadetDuties,
    approvedAchievements: approved,
    currentAchievement,
    currentAchievementName: currentAchievement > 0 ? achievementDisplayName(currentAchievement) : null,
    publicAchievementNumber: publicAchievementNumber(currentAchievement),
    nextAchievement,
    nextAchievementName: nextAchievement !== null ? achievementDisplayName(nextAchievement) : null,
    phase: currentPhaseOf(nextAchievement),
    timeInGrade,
    tigCompleteOn: timeInGrade.eligibleOn,
    // A cadet still on Achievement 1 has a rank date at most, never a join date.
    lastPromotionDate:
      currentAchievement === 0 ? (currentRank?.rankDate ?? null) : timeInGrade.since,
    hfz,
    hfzValidUntil: hfz?.validUntil ?? null,
    protectionValidUntil: checkCadetProtection(dataset, capid, asOf).validUntil,
    promotion,
    nextRequirements,
    milestoneAwards,
    honorCreditAchievements,
    nextHonorCreditStatus,
  }
}

/**
 * All ACTIVE cadets in the given orgids (ServicesCadetDataService.html:850-939
 * scopes to Type CADET, MbrStatus ACTIVE).
 */
export function processCadets(
  dataset: Dataset,
  orgids: readonly number[],
  asOf: Date,
): ProcessedCadet[] {
  const out: ProcessedCadet[] = []
  const seen = new Set<number>()
  for (const orgid of orgids) {
    if (seen.has(orgid)) continue
    seen.add(orgid)
    for (const m of dataset.membersByOrgid.get(orgid) ?? []) {
      if (m.type.toUpperCase() !== 'CADET') continue
      if (m.mbrStatus.toUpperCase() !== 'ACTIVE') continue
      out.push(processCadet(dataset, m, asOf))
    }
  }
  return out
}
