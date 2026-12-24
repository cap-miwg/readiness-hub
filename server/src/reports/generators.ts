/**
 * The report generators: the 20 from v1, ported server-side, and those added
 * since. Each is a pure function (data: ReportData) => ReportResult so tests can
 * drive them with in-memory rowsets. v1 sources are the generate* functions in
 * Index.html; line citations mark the constraints that came from there. The
 * rules behind them are in docs/rules/RULES.md.
 */

import { safetyToday } from '../domain/safety.js'
import {
  AEROSPACE_DIMENSIONS_MODULES,
  CADET_MIN_TEST_SCORE,
  CADET_PHASES,
  ES_ACHIEVEMENT_IDS,
  LEVELS,
  LEVEL_ORDER,
  MODERATED_LOOKUP,
  LEVEL2_TASK_TRACKS,
  PROMOTION_RULES,
  QUA_CAPTAIN_OR_HIGHER_RANKS,
  QUA_OPERATIONAL_ES_ACHIEVEMENT_IDS,
  QUA_UNIT_CATEGORIES,
  QUA_YEAGER_AWARD_NAME,
  normalizeRank,
  type LevelId,
} from '../domain/constants/index.js'
import { currentPhaseOf, phaseFromAchievement } from '../domain/cadet.js'
import { addCalendarMonths, birthdayAt, wholeMonthsBetween } from '../domain/dates.js'
import { missingTrackFor } from '../domain/dutyTrack.js'
import { calculateRetentionLoad, type MonthlyEntry } from '../domain/orgStats.js'
import { UNASSIGNED_ORGID } from '../ingest/orgTree.js'
import type { RequirementKey } from '../domain/constants/index.js'
import { AGE_MILESTONE_WINDOW_DAYS, daysUntil } from '../domain/timeSensitive.js'
import type { ReportColumn, ReportResult } from '../shared/reportContracts.js'
import {
  buildTrainingIndex,
  daysSince,
  getCadetProtectionStatus,
  getTlcStatus,
  isAdvancedCpDuty,
  isModeratedTaskForLevel,
  isoDate,
  memberName,
  promotionDetailsNow,
  requiresTlc,
  reviveDate,
  unitDisplayName,
  unitInfoOf,
  type CpStatus,
} from './helpers.js'
import type {
  ActivitySlice,
  CommanderSlice,
  DutySlice,
  JsonOrgStatsMetrics,
  LogisticsAssetSlice,
  OrgInfo,
  ReportData,
  ReportMember,
} from './types.js'

type Row = Record<string, unknown>

function col(key: string, header: string): ReportColumn {
  return { key, header }
}

/**
 * Reports are open to every signed-in member, so what identifies a birthday or
 * reaches a person directly is for administrators only. Checked once, here, on
 * the way out, so a new report cannot forget it.
 */
export const ADMIN_ONLY_FIELDS: ReadonlySet<string> = new Set(['age', 'currentAge', 'dob', 'dobYear', 'milestoneDate', 'email', 'phone', 'parentEmail'])

/** The value without those fields, however deeply they are nested. */
function scrub<T>(value: T): T {
  if (Array.isArray(value)) return value.map(scrub) as T
  if (value === null || typeof value !== 'object' || value instanceof Date) return value
  return Object.fromEntries(Object.entries(value).filter(([k]) => !ADMIN_ONLY_FIELDS.has(k)).map(([k, v]) => [k, scrub(v)])) as T
}

function finish(
  data: ReportData,
  allColumns: ReportColumn[],
  allRows: Row[],
  memberCount: number,
  meta?: Record<string, unknown>,
): ReportResult {
  const open = data.role === 'admin'
  const columns = open ? allColumns : allColumns.filter(c => !ADMIN_ONLY_FIELDS.has(c.key))
  const rows = open ? allRows : scrub(allRows)
  const result: ReportResult = {
    columns,
    rows,
    generatedAt: data.asOf.toISOString(),
    scope: {
      orgid: data.orgid,
      descendants: data.descendants,
      orgName: unitDisplayName(data.orgs, data.orgid),
      memberCount,
    },
  }
  if (meta !== undefined) result.meta = open ? meta : scrub(meta)
  return result
}

const seniorsOf = (data: ReportData): ReportMember[] => data.members.filter(m => m.isSeniorScope)
const cadetsOf = (data: ReportData): ReportMember[] => data.members.filter(m => m.isCadetScope)
const bothOf = (data: ReportData): ReportMember[] =>
  data.members.filter(m => m.isSeniorScope || m.isCadetScope)

/**
 * Whether a share reaches a published percentage. Whole numbers only: rounding
 * first would let 44.5 percent pass a 45 percent rule.
 */
const reaches = (count: number, total: number, percent: number): boolean =>
  total > 0 && count * 100 >= percent * total

/** For display: one decimal, cut rather than rounded so it never reads as met when it is not. */
const shareOf = (count: number, total: number): number =>
  total > 0 ? Math.floor((count * 1000) / total) / 10 : 0

function groupByCapid<T extends { capid: number }>(rows: readonly T[]): Map<number, T[]> {
  const m = new Map<number, T[]>()
  for (const r of rows) {
    const arr = m.get(r.capid)
    if (arr) arr.push(r)
    else m.set(r.capid, [r])
  }
  return m
}

/** v1 Index.html:1732 next-rank ordering for the promotion reports. */
const NEXT_RANK_ORDER = [
  'CMSgt',
  'SMSgt',
  'MSgt',
  'TSgt',
  'SSgt',
  'Col',
  'Lt Col',
  'Maj',
  'Capt',
  '1st Lt',
  '2d Lt',
  'SFO',
  'TFO',
  'FO',
]

// --- 1. Most Needed Training (v1 Index.html:1493-1606) ---

export function generateMostNeededTraining(data: ReportData): ReportResult {
  const columns = [
    col('taskName', 'Module'),
    col('level', 'Level'),
    col('groupName', 'Group'),
    col('neededByCount', 'Needed By'),
    col('workingOnLevel', 'Working On Level'),
    col('percentageOfLevel', '% of Level'),
    col('percentageOfUnit', '% of Unit'),
  ]
  const pool = seniorsOf(data)
  const cfg = data.plConfig
  if (pool.length === 0 || cfg === null) return finish(data, columns, [], pool.length)

  const workingLevelOf = (m: ReportMember): LevelId | null => {
    for (const levelId of LEVEL_ORDER) {
      const lp = m.levelProgress?.[levelId]
      if (lp !== undefined && lp.status !== 'completed') return levelId
    }
    return null
  }

  const membersWorkingOnLevel = new Map<LevelId, number>()
  const workingLevelByCapid = new Map<number, LevelId | null>()
  for (const m of pool) workingLevelByCapid.set(m.capid, workingLevelOf(m))
  for (const levelId of LEVEL_ORDER) {
    membersWorkingOnLevel.set(
      levelId,
      pool.filter(m => workingLevelByCapid.get(m.capid) === levelId).length,
    )
  }

  interface NeedEntry {
    taskId: number
    taskName: string
    description: string | null
    level: LevelId
    groupName: string
    neededBy: { capid: number; name: string; rank: string }[]
  }
  const taskNeed = new Map<string, NeedEntry>()

  for (const levelId of LEVEL_ORDER) {
    const pathId = cfg.levelPathMap.get(levelId)
    if (pathId === undefined) continue
    const moderated = MODERATED_LOOKUP.get(levelId)
    if (moderated === undefined || moderated.size === 0) continue
    const groups = (cfg.groupsByPathId.get(pathId) ?? []).filter(g => g.numberOfRequiredTasks > 0)
    for (const group of groups) {
      for (const taskId of cfg.taskIdsByGroupId.get(group.groupId) ?? []) {
        const taskDef = cfg.tasksById.get(taskId)
        if (taskDef === undefined || !isModeratedTaskForLevel(levelId, taskDef.taskName)) continue
        const key = `${levelId}|${taskId}`
        let entry = taskNeed.get(key)
        if (entry === undefined) {
          entry = {
            taskId,
            taskName: taskDef.taskName,
            description: taskDef.description,
            level: levelId,
            groupName: group.groupName,
            neededBy: [],
          }
          taskNeed.set(key, entry)
        }
        for (const m of pool) {
          if (workingLevelByCapid.get(m.capid) !== levelId) continue
          // Level 2 honors track-specific applicability (v1 :1561-1566).
          if (levelId === 'L2P1' || levelId === 'L2P2') {
            const memberTrack = m.level2Track ?? null
            const appliesTo = LEVEL2_TASK_TRACKS.get(taskId) ?? ['ALL']
            // With no path on record, only the modules every path has are sure.
            if (!appliesTo.includes('ALL') && (memberTrack === null || !appliesTo.includes(memberTrack)))
              continue
          }
          const isDone = cfg.completedCapidsByTaskId.get(taskId)?.has(m.capid) === true
          if (!isDone) {
            entry.neededBy.push({ capid: m.capid, name: memberName(m), rank: m.rank })
          }
        }
      }
    }
  }

  const rows: Row[] = [...taskNeed.values()]
    .map(item => {
      const workingOnLevel = membersWorkingOnLevel.get(item.level) ?? 0
      const neededByCount = item.neededBy.length
      return {
        taskId: item.taskId,
        taskName: item.taskName,
        description: item.description,
        level: item.level,
        groupName: item.groupName,
        neededBy: item.neededBy,
        neededByCount,
        workingOnLevel,
        percentageOfLevel:
          workingOnLevel > 0 ? Math.round((neededByCount / workingOnLevel) * 100) : 0,
        percentageOfUnit: pool.length > 0 ? Math.round((neededByCount / pool.length) * 100) : 0,
      }
    })
    .filter(item => item.neededByCount > 0)
    .sort((a, b) => {
      if (b.neededByCount !== a.neededByCount) return b.neededByCount - a.neededByCount
      if (b.percentageOfUnit !== a.percentageOfUnit) return b.percentageOfUnit - a.percentageOfUnit
      return a.taskName.localeCompare(b.taskName)
    })

  return finish(data, columns, rows, pool.length)
}

// --- 2. Track/Duty Discrepancies (v1 Index.html:1608-1648) ---

export function generateDiscrepanciesReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Member'),
    col('rank', 'Grade'),
    col('unit', 'Unit'),
    col('issueCount', 'Issues'),
    col('issuesText', 'Suggested Tracks'),
  ]
  const pool = seniorsOf(data)
  const rows: Row[] = []
  for (const m of pool) {
    const enrolled = (m.seniorTracks ?? []).map(t => t.name)
    const issues: { duty: string; requiredTrack: string }[] = []
    for (const duty of m.seniorDuties ?? []) {
      const suggested = missingTrackFor(duty.name, enrolled, m.seniorCurrentLevelNum ?? 0)
      if (suggested !== null) issues.push({ duty: duty.name, requiredTrack: suggested })
    }
    if (issues.length > 0) {
      rows.push({
        capid: m.capid,
        memberName: memberName(m),
        rank: m.rank,
        unit: unitDisplayName(data.orgs, m.orgid),
        issues,
        issueCount: issues.length,
        issuesText: issues.map(i => `${i.duty}: ${i.requiredTrack}`).join('; '),
      })
    }
  }
  rows.sort((a, b) => (b['issueCount'] as number) - (a['issueCount'] as number))
  return finish(data, columns, rows, pool.length)
}

// --- 3. Levels Needing Approval (v1 Index.html:1650-1688) ---

export function generateApprovalNeededReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Member'),
    col('rank', 'Grade'),
    col('unit', 'Unit'),
    col('levelLabel', 'Level'),
    col('levelName', 'Level Name'),
    col('status', 'Status'),
    col('percent', '% Complete'),
  ]
  const pool = seniorsOf(data)
  const rows: Row[] = []
  for (const m of pool) {
    for (const lvl of LEVELS) {
      const status = m.levelProgress?.[lvl.id]
      if (status === undefined) continue
      if (status.status === 'ready' || status.status === 'pending') {
        const statusLabel =
          status.status === 'pending'
            ? status.approvalStatus === 'disapproved'
              ? 'Submitted - Needs Update'
              : 'Submitted - Pending'
            : 'Ready to Submit'
        rows.push({
          capid: m.capid,
          memberName: memberName(m),
          rank: m.rank,
          unit: unitDisplayName(data.orgs, m.orgid),
          levelId: lvl.id,
          levelLabel: lvl.label,
          levelName: lvl.name,
          status: statusLabel,
          percent: status.percent,
        })
      }
    }
  }
  rows.sort((a, b) => {
    const ln = (a['memberName'] as string).localeCompare(b['memberName'] as string)
    if (ln !== 0) return ln
    return (a['levelId'] as string).localeCompare(b['levelId'] as string)
  })
  return finish(data, columns, rows, pool.length)
}

// --- 4. Promotion Eligibility (v1 Index.html:1690-1739) ---

export function generatePromotionEligibilityReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Member'),
    col('rank', 'Grade'),
    col('unit', 'Unit'),
    col('nextRank', 'Next Grade'),
    col('tigDisplay', 'Time in Grade'),
    col('levelDisplay', 'E&T Level'),
    col('dutyStatus', 'Duty Requirement'),
    col('eligibleDate', 'TIG Met On'),
  ]
  const pool = seniorsOf(data)
  const rows: Row[] = []
  for (const m of pool) {
    // Corrected PROMOTION_RULES at request-time now; Lt Col has no rule row
    // (Colonel is a special appointment, CAPR 35-5 section 3.2), matching
    // v1's explicit Lt Col exclusion (Index.html:1704-1706).
    const promo = promotionDetailsNow(m, data.asOf)
    if (promo === null) continue
    if (!promo.isEligible) continue
    rows.push({
      capid: m.capid,
      memberName: memberName(m),
      rank: m.rank,
      unit: unitDisplayName(data.orgs, m.orgid),
      nextRank: promo.nextRank,
      tigMonths: promo.tigMonthsCurrent,
      tigRequired: promo.tigMonthsRequired,
      tigDisplay: `${promo.tigMonthsCurrent}m (${promo.tigMonthsRequired}m req)`,
      levelCurrent: promo.levelCurrent,
      levelRequired: promo.levelRequired,
      levelDisplay: `${promo.levelCurrent} (${promo.levelRequired} req)`,
      dutyStatus: promo.dutyStatusString !== '' ? promo.dutyStatusString : 'N/A',
      eligibleDate: isoDate(promo.eligibleDate),
      notes: promo.notes,
    })
  }
  rows.sort((a, b) => {
    const ai = NEXT_RANK_ORDER.indexOf(a['nextRank'] as string)
    const bi = NEXT_RANK_ORDER.indexOf(b['nextRank'] as string)
    if (ai !== bi) return ai - bi
    return (a['memberName'] as string).localeCompare(b['memberName'] as string)
  })
  return finish(data, columns, rows, pool.length, {
    notes: [
      'Officer grades also need age 21, a high school diploma or equivalent, and the commander\'s recommendation (CAPR 35-5 2.1.1). Those are not in CAPWATCH.',
    ],
  })
}

// --- 5. Near Promotion (v1 Index.html:1741-1942) ---

export function generateNearPromotionReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Member'),
    col('rank', 'Grade'),
    col('unit', 'Unit'),
    col('nextRank', 'Next Grade'),
    col('category', 'Category'),
    col('blockingFactors', 'Blocking Factors'),
    col('tigStatus', 'TIG Status'),
    col('levelCurrent', 'E&T Status'),
    col('dutyStatus', 'Duty Status'),
    col('eligibleDate', 'TIG Met On'),
  ]
  const pool = seniorsOf(data)
  // v1 thresholds (Index.html:1751-1753).
  const NEAR_TIG_THRESHOLD = 6
  const MAX_TASKS_REMAINING = 5
  const rows: Row[] = []

  for (const m of pool) {
    const promo = promotionDetailsNow(m, data.asOf)
    if (promo === null) continue
    if (promo.isEligible) continue

    const rules = PROMOTION_RULES[normalizeRank(m.rank)]
    const tigMonthsRemaining = promo.tigMonthsRequired - promo.tigMonthsCurrent
    const isNearTIG = tigMonthsRemaining > 0 && tigMonthsRemaining <= NEAR_TIG_THRESHOLD

    // Remaining-task count from stored level totals. v1 seeded this counter at
    // 5 (Index.html:1778); ported as a plain count of incomplete required tasks.
    // Null when it cannot be known: a Level II part whose path is not on record.
    let pathUnknown = false
    let tasksRemaining = 0
    if (!promo.isLevelMet && rules !== undefined) {
      const remainingForLevel = (levelId: LevelId): number => {
        const lp = m.levelProgress?.[levelId]
        if (lp === undefined || lp.status === 'completed') return 0
        if (lp.percent === null) pathUnknown = true
        return Math.max(0, lp.totalReq - lp.totalComp)
      }
      if (rules.requiredParts !== undefined && rules.requiredParts.length > 0) {
        for (const part of rules.requiredParts) tasksRemaining += remainingForLevel(part as LevelId)
      } else if (rules.level > 0) {
        const currentLevel = m.seniorCurrentLevelNum ?? 0
        for (let lvl = 1; lvl <= rules.level; lvl++) {
          if (lvl <= currentLevel) continue
          for (const def of LEVELS) {
            if (def.baseLevel === lvl) tasksRemaining += remainingForLevel(def.id)
          }
          break
        }
      }
    }
    const isNearLevel = !promo.isLevelMet && !pathUnknown && tasksRemaining <= MAX_TASKS_REMAINING

    let category = ''
    const blockingFactors: string[] = []
    let priority = 0
    if (!promo.isTigMet) {
      category = isNearTIG ? 'TIG Pending (Near)' : 'TIG Pending'
      blockingFactors.push(`${tigMonthsRemaining}m until TIG`)
      priority = isNearTIG ? 1 : 4
    }
    if (!promo.isLevelMet) {
      if (isNearLevel) {
        category = category !== '' ? `${category} + Training` : 'Training Pending (Near)'
        blockingFactors.push(
          tasksRemaining > 0
            ? `${tasksRemaining} task${tasksRemaining !== 1 ? 's' : ''} remaining`
            : 'Awaiting level approval',
        )
        if (priority === 0 || priority > 2) priority = 2
      } else {
        category = category !== '' ? `${category} + Training` : 'Training Pending'
        blockingFactors.push(
          pathUnknown ? 'Level II path not on record' : `${tasksRemaining} tasks remaining`,
        )
        if (priority === 0 || priority > 5) priority = 5
      }
    }
    if (promo.dutyReq !== null && !promo.isDutyMet) {
      category = category !== '' ? `${category} + Duty` : 'Duty Assignment Needed'
      blockingFactors.push(`Needs ${promo.dutyReq}`)
      if (priority === 0 || priority > 3) priority = 3
    }
    // CAPR 35-5 fig 2 note: SM -> 2d Lt six-month membership minimum (v2
    // correction, not in v1's report).
    if (!promo.isMembershipMet && promo.membershipMonthsRequired !== null) {
      const monthsLeft = promo.membershipMonthsRequired - promo.membershipMonthsCurrent
      category = category !== '' ? `${category} + Membership` : 'Membership Time Pending'
      blockingFactors.push(`${monthsLeft}m until membership req`)
      if (priority === 0 || priority > 4) priority = 4
    }

    if (
      isNearTIG ||
      isNearLevel ||
      (blockingFactors.length > 0 && blockingFactors.length <= 2)
    ) {
      rows.push({
        capid: m.capid,
        memberName: memberName(m),
        rank: m.rank,
        unit: unitDisplayName(data.orgs, m.orgid),
        nextRank: promo.nextRank,
        category,
        blockingFactors: blockingFactors.join(', '),
        priority,
        tigStatus: promo.isTigMet
          ? 'Met'
          : `${tigMonthsRemaining}m remaining (${promo.tigMonthsCurrent}/${promo.tigMonthsRequired})`,
        levelCurrent: promo.levelCurrent,
        levelRequired: promo.levelRequired,
        tasksRemaining: pathUnknown ? null : tasksRemaining,
        dutyStatus: promo.dutyStatusString !== '' ? promo.dutyStatusString : 'N/A',
        eligibleDate: isoDate(promo.eligibleDate),
      })
    }
  }

  rows.sort((a, b) => {
    if ((a['priority'] as number) !== (b['priority'] as number))
      return (a['priority'] as number) - (b['priority'] as number)
    const ai = NEXT_RANK_ORDER.indexOf(a['nextRank'] as string)
    const bi = NEXT_RANK_ORDER.indexOf(b['nextRank'] as string)
    if (ai !== bi) return ai - bi
    return (a['memberName'] as string).localeCompare(b['memberName'] as string)
  })
  return finish(data, columns, rows, pool.length)
}

// --- 6. Cadets, No Promotion in 120 Days (v1 Index.html:1945-1984) ---

export function generateCadetNoPromotionReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Cadet'),
    col('unit', 'Unit'),
    col('rank', 'Grade'),
    col('lastPromotion', 'Last Promotion'),
    col('daysSince', 'Days Since'),
  ]
  const pool = cadetsOf(data)
  const threshold = 120
  const rows: Row[] = []
  for (const m of pool) {
    // Deliberate change kept ONLY in this report:
    // computed_member.last_promotion_on is the achievement's approval-based
    // effective date (domain/cadet.ts lastPromotionDate), the date cadet TIG
    // actually runs from; v1 read CadetRank RankDate directly. The
    // recent-promotions report keys on CadetRank.RankDate for v1 parity.
    if (m.lastPromotionOn === null) continue
    const days = daysSince(m.lastPromotionOn, data.asOf)
    if (days !== null && days > threshold) {
      rows.push({
        capid: m.capid,
        memberName: memberName(m),
        unit: unitDisplayName(data.orgs, m.orgid),
        rank: m.rank,
        lastPromotion: isoDate(m.lastPromotionOn),
        daysSince: days,
      })
    }
  }
  rows.sort((a, b) => (b['daysSince'] as number) - (a['daysSince'] as number))
  return finish(data, columns, rows, pool.length)
}

// --- 7. Membership Expiring Soon (v1 Index.html:1987-2022) ---

/** CAPWATCH open-ended expirations use year 9998/9999 sentinels (v1 :2002). */
function isRealExpiration(expiration: Date | null): expiration is Date {
  return expiration !== null && expiration.getFullYear() < 9998
}

function expirationUrgency(days: number): string {
  if (days < 0) return 'expired'
  return days <= 30 ? 'critical' : days <= 60 ? 'warning' : 'caution'
}

/** Already-expired lookback: the memberships-expired finding links here. */
const LAPSE_EXPIRED_LOOKBACK_DAYS = 365

export function generateMembershipLapseReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Member'),
    col('unit', 'Unit'),
    col('memberType', 'Type'),
    col('rank', 'Grade'),
    col('expiration', 'Expires'),
    col('daysUntil', 'Days Left'),
    col('urgency', 'Urgency'),
  ]
  const pool = bothOf(data)
  const rows: Row[] = []
  for (const m of pool) {
    if (!isRealExpiration(m.expiration)) continue
    const days = daysUntil(m.expiration, data.asOf)
    // Includes memberships that already expired (up to a year back) while the
    // member remains on the ACTIVE roster: the memberships-expired finding
    // deep-links to this report, so those rows must appear, urgency
    // 'expired', sorted first (negative daysUntil sorts ahead naturally).
    if (days !== null && days >= -LAPSE_EXPIRED_LOOKBACK_DAYS && days <= 90) {
      rows.push({
        capid: m.capid,
        memberName: memberName(m),
        unit: unitDisplayName(data.orgs, m.orgid),
        memberType: m.memberType,
        rank: m.rank !== '' ? m.rank : 'N/A',
        expiration: isoDate(m.expiration),
        daysUntil: days,
        urgency: expirationUrgency(days),
      })
    }
  }
  rows.sort((a, b) => (a['daysUntil'] as number) - (b['daysUntil'] as number))
  return finish(data, columns, rows, pool.length)
}

// --- Specialty ratings within reach (docs/rules/TRACKS.md) ---

const RATING_WORDS = { NONE: 'Enrolled', TECHNICIAN: 'Technician', SENIOR: 'Senior', MASTER: 'Master' } as const
export function generateTrackRatingsReport(data: ReportData): ReportResult {
  const columns = [col('memberName', 'Member'), col('unit', 'Unit'), col('rank', 'Grade'), col('track', 'Specialty'), col('now', 'Now'), col('next', 'Next'), col('status', 'Status'), col('exam', 'Exam Passed'), col('progress', 'On Record'), col('left', 'Still to Show')]
  const pool = data.members.filter(m => m.isSeniorScope)
  const byId = new Map(pool.map(m => [m.capid, m]))
  // Everyone with the exam behind them: ready first, then the ones missing something eServices would show.
  const rows: Row[] = data.trackRatings.filter(t => t.next.exam === true && byId.has(t.capid)).map(t => {
    const m = byId.get(t.capid)!, c = t.next.checks
    return {
      capid: m.capid, memberName: memberName(m), unit: unitDisplayName(data.orgs, m.orgid), rank: m.rank !== '' ? m.rank : 'N/A', track: t.track, now: RATING_WORDS[t.rating], next: RATING_WORDS[t.next.to],
      status: t.next.ready ? 'Ready to ask' : 'Exam passed', ready: t.next.ready, exam: c.find(x => x.kind === 'exam')?.on ?? '', progress: `${c.filter(x => x.done).length} of ${c.length}`,
      left: c.filter(x => !x.done).map(x => (x.kind === 'months' ? `${x.text} (${x.have} on record)` : x.text)).join('; '),
    }
  })
  rows.sort((a, b) => Number(b['ready']) - Number(a['ready']) || (a['memberName'] as string).localeCompare(b['memberName'] as string) || (a['track'] as string).localeCompare(b['track'] as string))
  return finish(data, columns, rows, pool.length, { notes: ['“Ready to ask” means the exam is passed and everything else eServices keeps for the rating is done. A mentor still confirms the hands-on work.', 'Time in a job counts only positions held now, so members with earlier service may be further along than this shows.'] })
}

// --- Safety education (CAPR 160-1 5.2.1.1) ---

const SAFETY_WORDS = { done: 'Done this month', due: 'Due this month', lapsed: 'Not recorded', never: 'Not recorded' } as const
export function generateSafetyEducationReport(data: ReportData): ReportResult {
  const columns = [col('memberName', 'Member'), col('unit', 'Unit'), col('memberType', 'Type'), col('rank', 'Grade'), col('status', 'Status'), col('lastCompleted', 'Last Recorded'), col('goodThrough', 'Good Through')]
  const pool = bothOf(data)
  const known = data.safety
  if (known === null) return finish(data, columns, [], pool.length, { empty: 'The safety file isn’t loaded yet. It comes with the full CAPWATCH download.' })
  const rows: Row[] = pool.map(m => {
    const last = isoDate(known.get(m.capid) ?? null)
    const s = safetyToday(last, isoDate(data.asOf)!)
    return { capid: m.capid, memberName: memberName(m), unit: unitDisplayName(data.orgs, m.orgid), memberType: m.memberType, rank: m.rank !== '' ? m.rank : 'N/A', status: SAFETY_WORDS[s.kind], kind: s.kind, lastCompleted: last ?? '', goodThrough: s.until ?? '' }
  })
  const order = { never: 0, lapsed: 0, due: 1, done: 2 } as const
  rows.sort((a, b) => order[a['kind'] as keyof typeof order] - order[b['kind'] as keyof typeof order] || (a['memberName'] as string).localeCompare(b['memberName'] as string))
  return finish(data, columns, rows, pool.length, { notes: ['Every member needs safety education at least once each calendar month (CAPR 160-1 5.2.1.1). Some briefings are entered weeks later, so “Not recorded” doesn’t mean the member missed it.'] })
}

// --- 8. Cadet Protection Training (v1 Index.html:2024-2107) ---

function advancedDutyRequired(
  m: ReportMember,
  dutiesByCapid: ReadonlyMap<number, DutySlice[]>,
  orgs: ReadonlyMap<number, OrgInfo>,
): boolean {
  if (!m.isSeniorScope) return false
  return (dutiesByCapid.get(m.capid) ?? []).some(
    d => d.source === 'senior' && isAdvancedCpDuty(d.duty, d.heldAtOrgid, orgs),
  )
}

export function generateCadetProtectionReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Member'),
    col('unit', 'Unit'),
    col('memberType', 'Type'),
    col('rank', 'Grade'),
    col('course', 'Course'),
    col('requirement', 'Requirement'),
    col('status', 'Status'),
    col('lastCompleted', 'Last Completed'),
    col('expiration', 'Expires'),
    col('daysText', 'Time Remaining'),
  ]
  const pool = bothOf(data)
  const training = buildTrainingIndex(data.training)
  const dutiesByCapid = groupByCapid(data.duties)
  const statusLabelMap: Record<string, string> = {
    'due-soon': 'Due Soon',
    'due-by': 'Due By',
    overdue: 'Overdue',
    missing: 'Missing',
  }
  const severityMap: Record<string, number> = { missing: 3, overdue: 3, 'due-soon': 2, 'due-by': 1 }
  const rows: Row[] = []

  const pushRow = (
    m: ReportMember,
    cp: CpStatus,
    course: CpStatus['basic'],
    statusKey: string,
    requirement: string,
    daysTextOverride: string | null,
    daysSortOverride: number | null,
  ): void => {
    const daysSort =
      daysSortOverride !== null
        ? daysSortOverride
        : course.daysRemaining !== null
          ? course.daysRemaining
          : statusKey === 'missing'
            ? -9999
            : 9999
    rows.push({
      capid: m.capid,
      memberName: memberName(m),
      unit: unitDisplayName(data.orgs, m.orgid),
      memberType: m.memberType,
      rank: m.rank !== '' ? m.rank : 'N/A',
      course: course.renewedBy === 'advanced' && course.id === 'basic'
        ? `${course.label} (renewed by Advanced)`
        : course.label,
      requirement,
      status: statusLabelMap[statusKey] ?? 'Due Soon',
      lastCompleted: course.lastCompleted !== null ? isoDate(course.lastCompleted) : 'Not completed',
      expiration: course.expirationDate !== null ? isoDate(course.expirationDate) : 'N/A',
      daysText: daysTextOverride ?? course.daysText,
      statusKey,
      daysSort,
      age: cp.age,
    })
  }

  for (const m of pool) {
    const cp = getCadetProtectionStatus(m, training, advancedDutyRequired(m, dutiesByCapid, data.orgs), data.asOf)
    const flagged = cp.requiredCourses.filter(c =>
      ['overdue', 'missing', 'due-soon', 'due-by'].includes(c.status),
    )
    for (const course of flagged) pushRow(m, cp, course, course.status, 'Required', null, null)
    if (flagged.length === 0 && cp.basicEligibleUnstarted) {
      // v1 computed days-until-18 from exact DOB here (Index.html:2087-2097);
      // the DOB is admin-gated in v2, so the report uses v1's no-DOB fallback.
      pushRow(m, cp, cp.basic, 'due-soon', 'Eligible', 'By age 18', 9999)
    }
  }

  rows.sort((a, b) => {
    const sev =
      (severityMap[b['statusKey'] as string] ?? 0) - (severityMap[a['statusKey'] as string] ?? 0)
    if (sev !== 0) return sev
    return (a['daysSort'] as number) - (b['daysSort'] as number)
  })
  return finish(data, columns, rows, pool.length)
}

// --- 9. TLC Compliance (v1 Index.html:2109-2244) ---

export function generateTlcComplianceReport(data: ReportData): ReportResult {
  const pool = seniorsOf(data)
  const training = buildTrainingIndex(data.training)
  const dutiesByCapid = groupByCapid(data.duties)
  // Two members with a current TLC in every cadet and composite squadron or
  // flight (CAPR 60-1 2.3.2.5); every other unit is exempt.
  const requiredCount = 2
  const unitsWithCadets = new Set(cadetsOf(data).map(m => m.orgid))

  if (data.descendants) {
    const columns = [
      col('unit', 'Unit'),
      col('compliance', 'Compliance'),
      col('qualified', 'Qualified'),
      col('required', 'Required'),
      col('current', 'Current'),
      col('dueSoon', 'Due Soon'),
      col('expired', 'Expired'),
      col('missing', 'Missing'),
      col('totalMembers', 'Seniors'),
    ]
    interface Bucket {
      orgid: number
      unit: string
      unitNum: string
      unitType: string
      totalMembers: number
      current: number
      dueSoon: number
      expired: number
      missing: number
    }
    const unitMap = new Map<number, Bucket>()
    for (const m of pool) {
      let bucket = unitMap.get(m.orgid)
      if (bucket === undefined) {
        const info = unitInfoOf(data.orgs, m.orgid)
        bucket = {
          orgid: m.orgid,
          unit: unitDisplayName(data.orgs, m.orgid),
          unitNum: info.unitNum,
          unitType: info.unitType,
          totalMembers: 0,
          current: 0,
          dueSoon: 0,
          expired: 0,
          missing: 0,
        }
        unitMap.set(m.orgid, bucket)
      }
      bucket.totalMembers += 1
      const tlc = getTlcStatus(m.capid, training, data.asOf)
      const key = tlc !== null ? tlc.status : 'missing'
      if (key === 'current') bucket.current += 1
      else if (key === 'due-soon') bucket.dueSoon += 1
      else if (key === 'expired') bucket.expired += 1
      else bucket.missing += 1
    }
    const order: Record<string, number> = { 'non-compliant': 0, exempt: 1, compliant: 2 }
    const rows: Row[] = [...unitMap.values()]
      .map(b => {
        const qualified = b.current + b.dueSoon
        const isExempt = !requiresTlc(b, unitsWithCadets.has(b.orgid))
        const isCompliant = isExempt ? true : qualified >= requiredCount
        return {
          orgid: b.orgid,
          unit: b.unit,
          qualified,
          required: isExempt ? 0 : requiredCount,
          compliance: isExempt ? 'Exempt' : isCompliant ? 'Compliant' : 'Needs TLC',
          complianceStatus: isExempt ? 'exempt' : isCompliant ? 'compliant' : 'non-compliant',
          current: b.current,
          dueSoon: b.dueSoon,
          expired: b.expired,
          missing: b.missing,
          totalMembers: b.totalMembers,
        }
      })
      .sort((a, b) => {
        if (a.complianceStatus !== b.complianceStatus) {
          return (order[a.complianceStatus] ?? 0) - (order[b.complianceStatus] ?? 0)
        }
        if (b.qualified !== a.qualified) return b.qualified - a.qualified
        return a.unit.localeCompare(b.unit)
      })
    return finish(data, columns, rows, pool.length, {
      view: 'unit-summary',
      required: requiredCount,
    })
  }

  const columns = [
    col('memberName', 'Member'),
    col('rank', 'Grade'),
    col('dutySummary', 'Duties'),
    col('course', 'Course'),
    col('status', 'Status'),
    col('completed', 'Completed'),
    col('expiration', 'Expires'),
    col('daysText', 'Time Remaining'),
  ]
  const statusOrder: Record<string, number> = { missing: 0, expired: 1, 'due-soon': 2, current: 3 }
  const statusLabelMap: Record<string, string> = {
    current: 'Current',
    'due-soon': 'Due Soon',
    expired: 'Expired',
    missing: 'Missing',
  }
  const rows: Row[] = pool
    .map(m => {
      const tlc = getTlcStatus(m.capid, training, data.asOf)
      const statusKey = tlc !== null ? tlc.status : 'missing'
      const dutyNames = (dutiesByCapid.get(m.capid) ?? [])
        .filter(d => d.source === 'senior')
        .map(d => `${d.duty}${d.asst ? ' (A)' : ''}`)
      const shortList = dutyNames.slice(0, 2)
      const dutySummary =
        dutyNames.length === 0
          ? 'None'
          : dutyNames.length > 2
            ? `${shortList.join(', ')} +${dutyNames.length - 2} more`
            : shortList.join(', ')
      return {
        capid: m.capid,
        memberName: memberName(m),
        unit: unitDisplayName(data.orgs, m.orgid),
        rank: m.rank !== '' ? m.rank : 'N/A',
        dutySummary,
        dutyFull: dutyNames.length > 0 ? dutyNames.join(', ') : 'None',
        course: tlc !== null ? tlc.course : 'None',
        status: statusLabelMap[statusKey] ?? 'Missing',
        statusKey,
        completed: tlc !== null ? isoDate(tlc.completed) : 'N/A',
        expiration: tlc !== null ? isoDate(tlc.expirationDate) : 'N/A',
        daysText: tlc !== null ? tlc.daysText : 'N/A',
        isQualified: tlc !== null && tlc.status !== 'expired',
      }
    })
    .sort((a, b) => {
      const delta = (statusOrder[a.statusKey] ?? 0) - (statusOrder[b.statusKey] ?? 0)
      if (delta !== 0) return delta
      return a.memberName.localeCompare(b.memberName)
    })
  const scopeIsExempt = !requiresTlc(
    unitInfoOf(data.orgs, data.orgid),
    unitsWithCadets.has(data.orgid),
  )
  return finish(data, columns, rows, pool.length, {
    view: 'individual',
    required: scopeIsExempt ? 0 : requiredCount,
    isExempt: scopeIsExempt,
  })
}

// --- 10. Aerospace Education Completion (v1 Index.html:2247-2338) ---

export function generateAerospaceEducationReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Cadet'),
    col('unit', 'Unit'),
    col('rank', 'Grade'),
    col('phase', 'Phase'),
    ...AEROSPACE_DIMENSIONS_MODULES.map(m => col(`module${m.moduleNum}`, `Module ${m.moduleNum}`)),
    col('totalHonorCredits', 'Honor Credits'),
  ]
  const pool = cadetsOf(data)
  const achvByCapid = groupByCapid(data.cadetAchvAe)
  const aeTasksByCapid = groupByCapid(data.aeTaskCompletions)
  const rows: Row[] = []

  for (const m of pool) {
    const honorCredits = new Set(m.honorCreditAchievementIds ?? [])
    const achievements = achvByCapid.get(m.capid) ?? []
    const taskRows = aeTasksByCapid.get(m.capid) ?? []
    const row: Row = {
      capid: m.capid,
      memberName: memberName(m),
      unit: unitDisplayName(data.orgs, m.orgid),
      rank: m.rank !== '' ? m.rank : 'N/A',
      phase: cadetPhaseLabel(m.nextAchvId),
    }
    const modules: Row[] = []
    for (const module of AEROSPACE_DIMENSIONS_MODULES) {
      // v1 read interactive dates/scores from MbrTasks AdditionalOptions
      // (Index.html:2290-2314); that column is not mirrored (ingest/tables.ts
      // allowlist), so interactive completion is the StatusID 8 task credit
      // and test evidence is the CadetAchv AEScore/AEDateP fallback v1 used.
      const taskRow = taskRows.find(t => t.taskId === module.taskId)
      const interactiveCompleted = taskRow !== undefined
      const interactiveDate = taskRow?.completed ?? null
      const achvRecord = achievements.find(a => a.cadetAchvId === module.achievementId)
      const testScore =
        achvRecord?.aeScore !== null && achvRecord?.aeScore !== undefined
          ? Number.parseInt(achvRecord.aeScore, 10) || 0
          : 0
      const testDate = achvRecord?.aeDateP ?? null
      const testCompleted = testScore >= CADET_MIN_TEST_SCORE && testDate !== null
      // Honor credit takes the leadership work too, so both aerospace halves
      // alone do not earn it (CAPR 60-1 5.4.1.4).
      const honorCredit = honorCredits.has(module.achievementId)
      row[`module${module.moduleNum}`] =
        interactiveCompleted && testCompleted
          ? 'Both'
          : testCompleted
            ? 'Test'
            : interactiveCompleted
              ? 'Interactive'
              : ''
      modules.push({
        moduleNum: module.moduleNum,
        achievementName: module.title,
        interactiveCompleted,
        interactiveDate: isoDate(interactiveDate),
        testCompleted,
        testScore,
        testDate: isoDate(testDate),
        honorCredit,
      })
    }
    row['modules'] = modules
    row['totalHonorCredits'] = honorCredits.size
    rows.push(row)
  }

  rows.sort((a, b) => (a['memberName'] as string).localeCompare(b['memberName'] as string))
  return finish(data, columns, rows, pool.length)
}

// --- 11. Encampment Completion Status (v1 Index.html:2341-2381) ---

function completedEncampments(
  activities: readonly ActivitySlice[] | undefined,
): (ActivitySlice & { completed: Date })[] {
  return (activities ?? []).filter(
    (a): a is ActivitySlice & { completed: Date } =>
      a.type.toUpperCase().trim() === 'ENCAMP' && a.completed !== null,
  )
}

export function generateEncampmentReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Cadet'),
    col('unit', 'Unit'),
    col('rank', 'Grade'),
    col('encampmentStatus', 'Status'),
    col('completionDate', 'Completed'),
    col('count', 'Encampments'),
  ]
  const pool = cadetsOf(data)
  const activitiesByCapid = groupByCapid(data.cadetActivities)
  const rows: Row[] = pool.map(m => {
    // The same rule as the Mitchell requirement (domain/cadet.ts): a dated
    // encampment, or the credit eServices gives for an equivalent program.
    const encampments = completedEncampments(activitiesByCapid.get(m.capid)).sort(
      (a, b) => a.completed.getTime() - b.completed.getTime(),
    )
    const first = encampments[0]
    const hasCredit = encampments.length > 0 || data.encampmentCredits.has(m.capid)
    return {
      capid: m.capid,
      memberName: memberName(m),
      unit: unitDisplayName(data.orgs, m.orgid),
      rank: m.rank !== '' ? m.rank : 'N/A',
      encampmentStatus:
        encampments.length > 0 ? 'Completed' : hasCredit ? 'Completed (credit on record)' : 'Not Completed',
      completionDate: first !== undefined ? isoDate(first.completed) : 'N/A',
      hasEncampment: hasCredit,
      encampments: encampments.map(e => ({
        type: e.type,
        location: e.location ?? 'N/A',
        completed: isoDate(e.completed) ?? 'N/A',
      })),
      count: encampments.length,
    }
  })
  rows.sort((a, b) => {
    if (a['hasEncampment'] !== b['hasEncampment']) return (a['hasEncampment'] as boolean) ? 1 : -1
    return (a['memberName'] as string).localeCompare(b['memberName'] as string)
  })
  return finish(data, columns, rows, pool.length)
}

// --- 12. Orientation Flights Status (v1 Index.html:2384-2462) ---

/** Powered orientation flight syllabi and their titles (CAPP 60-40, Attachment 2). */
const POWERED_SYLLABI = [
  { num: 6, name: 'Ground Handling, Preflight, Takeoff and Landing' },
  { num: 7, name: 'Normal Flight Maneuvers' },
  { num: 8, name: 'Advanced Flight Maneuvers' },
  { num: 9, name: 'Use of Instruments in Flight' },
  { num: 10, name: 'Weather' },
] as const

/** A front-seat flight flown without reimbursement (CAPP 60-40 1.7). */
const UNREIMBURSED = 75
/** Back seat. Current CAPP 60-40 does not list this code; older sources and the extract use it. */
const BACK_SEAT = 99
/** CAP orientation flights end on the 18th birthday (CAPR 70-1 6.4.2; CAPR 60-1 8.3.1.1). */
const OFLIGHT_AGE_LIMIT = 18

export function generateOFlightReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Cadet'),
    col('unit', 'Unit'),
    col('joinDate', 'Joined'),
    col('age', 'Age'),
    col('eligibility', 'CAP Flights'),
    ...POWERED_SYLLABI.map(s => col(`syllabus${s.num}`, `Syl ${s.num}`)),
    col('totalPoweredFlights', 'Powered Flights'),
    col('backSeatRides', 'Back Seat'),
    col('completedSyllabi', 'Powered Syllabi Done'),
  ]
  const pool = cadetsOf(data)
  const flightsByCapid = groupByCapid(data.oflights)
  const rows: Row[] = pool.map(m => {
    const flights = (flightsByCapid.get(m.capid) ?? []).map(f => ({
      code: f.syllabus !== null ? Number.parseInt(f.syllabus, 10) : Number.NaN,
      date: f.fltDate,
    }))
    const countOf = (codes: readonly number[]): number =>
      flights.filter(f => codes.includes(f.code)).length
    const isClosed = m.ageAsofCompute !== null && m.ageAsofCompute >= OFLIGHT_AGE_LIMIT
    const row: Row = {
      capid: m.capid,
      memberName: memberName(m),
      unit: unitDisplayName(data.orgs, m.orgid),
      joinDate: isoDate(m.joined) ?? 'N/A',
      age: m.ageAsofCompute ?? 'N/A',
      eligibility: isClosed ? 'Closed at 18' : 'Open',
      isClosed,
    }
    for (const syllabus of POWERED_SYLLABI) {
      const matches = flights.filter(f => f.code === syllabus.num)
      const latest = matches
        .flatMap(f => (f.date !== null ? [f.date] : []))
        .sort((a, b) => b.getTime() - a.getTime())[0]
      row[`syllabus${syllabus.num}`] = matches.length > 0 ? (isoDate(latest) ?? 'Yes') : ''
    }
    const powered = POWERED_SYLLABI.map(s => s.num as number)
    row['totalPoweredFlights'] = countOf(powered)
    row['unreimbursedFlights'] = countOf([UNREIMBURSED])
    row['backSeatRides'] = countOf([BACK_SEAT])
    row['completedSyllabi'] = powered.filter(n => countOf([n]) > 0).length
    // Any row is a flight, whatever its code.
    row['hasAnyFlight'] = flights.length > 0
    return row
  })
  // Cadets who can still fly and never have come first.
  const rankOf = (r: Row): number => (r['isClosed'] === true ? 2 : r['hasAnyFlight'] === true ? 1 : 0)
  rows.sort(
    (a, b) =>
      rankOf(a) - rankOf(b) ||
      (a['memberName'] as string).localeCompare(b['memberName'] as string),
  )
  return finish(data, columns, rows, pool.length, {
    notes: [
      'CAP orientation flights end on the 18th birthday (CAPR 70-1 6.4.2). Military flights are still allowed.',
      'Back seat is syllabus code 99, which the current CAPP 60-40 does not list.',
    ],
  })
}

// --- 13. Cadets, Recent Promotions (v1 Index.html:2465-2506) ---

export function generateRecentPromotionsReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Cadet'),
    col('unit', 'Unit'),
    col('previousRank', 'From'),
    col('rank', 'To'),
    col('promotionDate', 'Promoted'),
    col('daysSincePromotion', 'Days Ago'),
    col('timeframe', 'Window'),
  ]
  const pool = cadetsOf(data)
  const ranksByCapid = groupByCapid(data.cadetRanks)
  const windowDays = 60
  const rows: Row[] = []
  for (const m of pool) {
    // v1 keyed strictly on the most recent CadetRank.RankDate for both the
    // window and the Promoted column (Index.html:2478-2488); the From/To
    // grades come from the same rank history. The approval-date basis
    // (last_promotion_on) is used only by the cadet-no-promotion report,
    // where it is a commented deliberate change.
    const history = (ranksByCapid.get(m.capid) ?? [])
      .slice()
      .sort((a, b) => (b.rankDate?.getTime() ?? 0) - (a.rankDate?.getTime() ?? 0))
    const latest = history[0]
    if (latest === undefined || latest.rankDate === null) continue
    const days = daysSince(latest.rankDate, data.asOf)
    if (days === null || days < 0 || days > windowDays) continue
    rows.push({
      capid: m.capid,
      memberName: memberName(m),
      unit: unitDisplayName(data.orgs, m.orgid),
      rank: m.rank,
      previousRank: history[1]?.rank ?? 'N/A',
      promotionDate: isoDate(latest.rankDate),
      daysSincePromotion: days,
      timeframe: days <= 30 ? '30-day' : '60-day',
    })
  }
  rows.sort((a, b) => (a['daysSincePromotion'] as number) - (b['daysSincePromotion'] as number))
  return finish(data, columns, rows, pool.length)
}

// --- 14. Cadet Promotion Requirements (v1 Index.html:2509-2722) ---

/** v1 Index.html:2518-2524 requirement group memberships. */
const REQUIREMENT_GROUPS: Record<string, readonly RequirementKey[]> = {
  leadership: [
    'leadershipTest',
    'cadetWelcomeCourse',
    'wrightBrothersLeadershipExam',
    'mitchellLeadershipExam',
    'earhartLeadershipExam',
    'spaatzLeadershipExam',
  ],
  aerospace: ['aerospaceTest', 'mitchellAerospaceExam', 'spaatzJOFExam'],
  fitness: ['physicalFitness', 'spaatzCFA'],
  character: [
    'characterDevelopment',
    'cadetOath',
    'leadershipExpectations',
    'leadershipFeedback',
    'uniformWear',
  ],
  activity: [
    'activeParticipation',
    'cadetProtection',
    'cadetWingmanCourse',
    'encampment',
    'cls',
    'achievement8Speech',
    'achievement8Essay',
    'eakerSpeech',
    'eakerEssay',
    'spaatzEssay',
    'drillTest',
    'sdaService',
    'sdaPresentation',
    'sdaWriting',
  ],
}

/** "Phase II" for the phase a cadet is working in (domain/cadet.ts currentPhaseOf). */
function cadetPhaseLabel(nextAchvId: number | null): string {
  const phaseId = currentPhaseOf(nextAchvId)
  const phaseName = CADET_PHASES.get(phaseId)?.name ?? `Phase ${phaseId}`
  return phaseName.split('(')[0]?.trim() ?? phaseName
}

export function generatePromotionRequirementsReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Cadet'),
    col('unit', 'Unit'),
    col('rank', 'Grade'),
    col('currentAchievement', 'Current Achievement'),
    col('nextAchievement', 'Next Achievement'),
    col('nextPhase', 'Phase of Next Step'),
    col('leadership', 'Leadership'),
    col('aerospace', 'Aerospace'),
    col('fitness', 'Fitness'),
    col('character', 'Character'),
    col('activity', 'Activity'),
    col('progress', 'Progress'),
  ]
  const pool = cadetsOf(data)
  const rows: Row[] = pool.map(m => {
    const requirements = m.cadetRequirements ?? []
    const byKey = new Map(requirements.map(r => [r.key, r] as const))
    const summarize = (keys: readonly RequirementKey[]): boolean | null => {
      const applicable = keys.filter(k => byKey.has(k))
      if (applicable.length === 0) return null
      return applicable.every(k => byKey.get(k)?.completed === true)
    }
    const nextAchvId = m.nextAchvId
    let progress = 'N/A'
    let percentComplete = 0
    if (nextAchvId === null) {
      progress = 'Complete'
      percentComplete = 100
    } else if (requirements.length > 0) {
      const completedCount = requirements.filter(r => r.completed).length
      progress = `${completedCount}/${requirements.length}`
      percentComplete = Math.round((completedCount / requirements.length) * 100)
    }
    const detailLines = requirements.map(r =>
      r.value !== null && r.value !== ''
        ? `${r.label}: ${r.value}`
        : `${r.label}: ${r.completed ? 'Completed' : 'Not completed'}`,
    )
    return {
      capid: m.capid,
      memberName: memberName(m),
      unit: unitDisplayName(data.orgs, m.orgid),
      rank: m.rank !== '' ? m.rank : 'N/A',
      currentAchievement: m.currentAchievementName ?? 'Not Started',
      currentPhase: cadetPhaseLabel(nextAchvId),
      nextAchievement:
        nextAchvId !== null ? (m.nextAchievementName ?? `Achievement ${nextAchvId}`) : 'Completed All',
      // Spaatz is an award after Phase IV, not a phase (CAPR 60-1 5.1).
      nextPhase:
        nextAchvId === null
          ? 'Complete'
          : phaseFromAchievement(nextAchvId) > 4
            ? 'Spaatz Award'
            : cadetPhaseLabel(nextAchvId),
      leadership: summarize(REQUIREMENT_GROUPS['leadership'] ?? []),
      aerospace: summarize(REQUIREMENT_GROUPS['aerospace'] ?? []),
      fitness: summarize(REQUIREMENT_GROUPS['fitness'] ?? []),
      character: summarize(REQUIREMENT_GROUPS['character'] ?? []),
      activity: summarize(REQUIREMENT_GROUPS['activity'] ?? []),
      requirementsDetails: requirements,
      requirementsDetailText:
        detailLines.length > 0
          ? detailLines.join('\n')
          : nextAchvId !== null
            ? 'Requirement details unavailable'
            : 'All achievements complete',
      progress,
      percentComplete,
    }
  })
  rows.sort((a, b) => (a['memberName'] as string).localeCompare(b['memberName'] as string))
  return finish(data, columns, rows, pool.length)
}

// --- 15. Cadets Approaching Age 18 or 21 (v1 Index.html:2725-2803) ---

export function generateApproachingAgeMilestoneReport(data: ReportData): ReportResult {
  const isAdmin = data.role === 'admin'
  const columns = [
    col('memberName', 'Cadet'),
    col('unit', 'Unit'),
    col('rank', 'Grade'),
    col('milestoneLabel', 'Milestone'),
    col('currentAge', 'Age'),
    col('significance', 'Significance'),
    // The exact day is for administrators. Everyone else gets the quarter, and
    // the list only changes with the quarter, so watching it reveals no birthday.
    ...(isAdmin
      ? [col('dob', 'DOB'), col('milestoneDate', 'Milestone Date'), col('daysUntil', 'Days Until')]
      : [col('quarter', 'When')]),
  ]
  const pool = cadetsOf(data)
  const rows: Row[] = []
  for (const m of pool) {
    // Set by the loader from the real birthday (timeSensitive.ageMilestoneWithin).
    const milestone = (isAdmin ? m.ageMilestone : m.ageMilestoneQuarter?.age) ?? null
    if (milestone === null) continue
    const row: Row = {
      capid: m.capid,
      memberName: memberName(m),
      unit: unitDisplayName(data.orgs, m.orgid),
      rank: m.rank !== '' ? m.rank : 'N/A',
      milestone,
      milestoneLabel: `Age ${milestone}`,
      currentAge: m.ageAsofCompute,
      // CAPR 39-2 2.1, 3.2.4.4; CAPR 60-2 3.2.3.
      significance:
        milestone === 18
          ? 'May become a senior member. Cadet Protection training is due before the birthday.'
          : 'Cadet membership ends. Transfer to senior membership before the birthday.',
    }
    if (!isAdmin) row['quarter'] = m.ageMilestoneQuarter?.label ?? ''
    if (isAdmin && m.dob !== null && m.dob !== undefined) {
      const milestoneDate = birthdayAt(m.dob, milestone)
      row['dob'] = isoDate(m.dob)
      row['milestoneDate'] = isoDate(milestoneDate)
      row['daysUntil'] = daysUntil(milestoneDate, data.asOf)
    }
    rows.push(row)
  }
  rows.sort((a, b) => {
    if ((a['milestone'] as number) !== (b['milestone'] as number))
      return (a['milestone'] as number) - (b['milestone'] as number)
    return (a['memberName'] as string).localeCompare(b['memberName'] as string)
  })
  return finish(data, columns, rows, pool.length, isAdmin ? { windowDays: AGE_MILESTONE_WINDOW_DAYS } : undefined)
}

// --- 16. QCUA (v1 Index.html:2808-3158; thresholds also AppReports.html:1715-1721) ---

interface UnitCriterion {
  name: string
  description: string
  count: number | null
  total: number | null
  percent: number | null
  threshold: number | null
  /** Null when CAPWATCH cannot settle it: no data, or part of it to confirm by hand. */
  met: boolean | null
  trackable: boolean
  /** What a commander has to confirm by hand. */
  confirm?: string
}

function pctCell(c: UnitCriterion): string {
  if (!c.trackable) return 'Manual'
  const detail =
    c.percent !== null && c.total !== null
      ? `${c.percent}% (${c.count}/${c.total})`
      : `${c.count ?? 0}`
  if (c.met === null) return c.confirm !== undefined ? `Confirm: ${detail} on record` : 'No data'
  return `${c.met ? 'Met' : 'Not met'}: ${detail}`
}

/** QCUA 2027 criteria (31 Aug 2026 to 31 Aug 2027). */
const QCUA = {
  needed: 6,
  minCadets: 10,
  minCurrentTlc: 2,
  /** Achievement 1 within 8 weeks of joining. */
  onboardingDays: 56,
} as const

export function generateQCUAReport(data: ReportData): ReportResult {
  const columns = [
    col('unit', 'Unit'),
    col('totalCadets', 'Cadets'),
    col('awardStatus', 'Status'),
    col('criteriaMet', 'Criteria Met'),
    col('wrightBrothers', 'WB 45%'),
    col('encampment', 'Encamp 50%'),
    col('enrollment', 'Enroll 25+'),
    col('emergencyServices', 'GES 60%'),
    col('onboarding', 'Onboard 70%'),
    col('orientationFlights', 'O-Flight 70%'),
    col('tlcGraduates', 'TLC 3+'),
    col('qprTraining', 'QPR 10%'),
  ]
  const pool = bothOf(data)

  // Award cycle runs 31 Aug to 31 Aug; v1 hardcoded the 2025-2026 cycle
  // (Index.html:2812-2814), v2 derives the current cycle at request time.
  const y = data.asOf.getFullYear()
  const aug31 = new Date(y, 7, 31)
  const cycleStart = data.asOf.getTime() >= aug31.getTime() ? aug31 : new Date(y - 1, 7, 31)
  const cycleEnd = new Date(cycleStart.getFullYear() + 1, 7, 31)

  const activitiesByCapid = groupByCapid(data.cadetActivities)
  const flightsByCapid = groupByCapid(data.oflights)
  const achv1ByCapid = groupByCapid(data.achv1Approvals)
  const training = buildTrainingIndex(data.training)
  // QPR suicide prevention training in the past 12 months.
  const qprSince = addCalendarMonths(data.asOf, -12)
  const qprCapids = new Set(
    data.training
      .filter(t => /^qpr\b/i.test(t.typeCrs.trim()) && t.completed !== null && t.completed >= qprSince)
      .map(t => t.capid),
  )

  const byOrg = new Map<number, { cadets: ReportMember[]; seniors: ReportMember[] }>()
  for (const m of pool) {
    let bucket = byOrg.get(m.orgid)
    if (bucket === undefined) {
      bucket = { cadets: [], seniors: [] }
      byOrg.set(m.orgid, bucket)
    }
    if (m.isCadetScope) bucket.cadets.push(m)
    else bucket.seniors.push(m)
  }

  const rows: Row[] = []
  for (const [orgid, unitData] of byOrg) {
    const { unitNum, unitType } = unitInfoOf(data.orgs, orgid)
    // Eligibility exclusions (v1 :2880-2891): senior units, higher HQ, 000/999.
    const isSeniorUnit = unitType.includes('SENIOR')
    const isHigherHQ =
      unitType.includes('GROUP') ||
      unitType.includes('WING') ||
      unitType.includes('REGION') ||
      unitType.includes('NATIONAL')
    if (isSeniorUnit || isHigherHQ || unitNum === '000' || unitNum === '999' || orgid === -1) continue

    const cadets = unitData.cadets
    const totalCadets = cadets.length
    const totalSeniors = unitData.seniors.length

    const currentAchvOf = (c: ReportMember): number => (c.nextAchvId !== null ? c.nextAchvId - 1 : 21)
    const wbCount = cadets.filter(c => currentAchvOf(c) >= 4).length

    // Equivalent programs count as encampment (CAPR 60-1 9.6).
    const encampCount = cadets.filter(
      c =>
        data.encampmentCredits.has(c.capid) ||
        completedEncampments(activitiesByCapid.get(c.capid)).length > 0,
    ).length

    const gesCount = cadets.filter(c =>
      (c.esAll ?? []).some(q => q.achvId === ES_ACHIEVEMENT_IDS.GES && q.status === 'Active'),
    ).length

    const daysToAchv1 = (c: ReportMember): number | null => {
      const approvedOn = (achv1ByCapid.get(c.capid) ?? [])[0]?.approvedOn ?? null
      return approvedOn === null ? null : daysSince(c.joined, approvedOn)
    }
    // New this cycle, leaving out cadets still inside their first 8 weeks who
    // have time left: they have neither met it nor missed it yet.
    const newCadets = cadets.filter(
      c =>
        c.joined !== null &&
        c.joined >= cycleStart &&
        c.joined <= cycleEnd &&
        (daysToAchv1(c) !== null || (daysSince(c.joined, data.asOf) ?? 0) > QCUA.onboardingDays),
    )
    const onboardCount = newCadets.filter(c => {
      const days = daysToAchv1(c)
      return days !== null && days <= QCUA.onboardingDays
    }).length

    // "First flight credit" is not defined further: any flight on record counts.
    const firstFlightCount = cadets.filter(c => (flightsByCapid.get(c.capid) ?? []).length > 0).length

    const tlcCount = unitData.seniors.filter(s => {
      const tlc = getTlcStatus(s.capid, training, data.asOf)
      return tlc !== null && (tlc.status === 'current' || tlc.status === 'due-soon')
    }).length

    const qprCount = unitData.seniors.filter(s => qprCapids.has(s.capid)).length

    const ineligibleReasons = [
      ...(totalCadets < QCUA.minCadets ? [`< ${QCUA.minCadets} cadets`] : []),
      ...(tlcCount < QCUA.minCurrentTlc ? [`< ${QCUA.minCurrentTlc} current TLC`] : []),
    ]
    const isEligible = ineligibleReasons.length === 0

    const criteria: Record<string, UnitCriterion> = {
      cadetAchievement: {
        name: 'Cadet Achievement',
        description: '45% Wright Brothers Award',
        count: wbCount,
        total: totalCadets,
        percent: shareOf(wbCount, totalCadets),
        threshold: 45,
        met: reaches(wbCount, totalCadets, 45),
        trackable: true,
      },
      encampment: {
        name: 'Encampment',
        description: '50% encampment graduates',
        count: encampCount,
        total: totalCadets,
        percent: shareOf(encampCount, totalCadets),
        threshold: 50,
        met: reaches(encampCount, totalCadets, 50),
        trackable: true,
      },
      enrollment: {
        name: 'Enrollment',
        description: '25+ cadets on roster',
        count: totalCadets,
        total: null,
        percent: null,
        threshold: 25,
        met: totalCadets >= 25,
        trackable: true,
      },
      emergencyServices: {
        name: 'Emergency Services',
        description: '60% GES certified',
        count: gesCount,
        total: totalCadets,
        percent: shareOf(gesCount, totalCadets),
        threshold: 60,
        met: reaches(gesCount, totalCadets, 60),
        trackable: true,
      },
      onboarding: {
        name: 'Onboarding',
        description: '70% new cadets earn Achv 1 in 8 weeks',
        count: onboardCount,
        total: newCadets.length,
        percent: newCadets.length > 0 ? shareOf(onboardCount, newCadets.length) : null,
        threshold: 70,
        met: newCadets.length > 0 ? reaches(onboardCount, newCadets.length, 70) : null,
        trackable: true,
      },
      orientationFlights: {
        name: 'Orientation Flights',
        description: '70% first flight credit',
        count: firstFlightCount,
        total: totalCadets,
        percent: shareOf(firstFlightCount, totalCadets),
        threshold: 70,
        met: reaches(firstFlightCount, totalCadets, 70),
        trackable: true,
      },
      tlcGraduates: {
        name: 'TLC Graduates',
        description: '3+ TLC-qualified seniors',
        count: tlcCount,
        total: totalSeniors,
        percent: null,
        threshold: 3,
        met: tlcCount >= 3,
        trackable: true,
      },
      // New for 2027. Training.txt shows QPR credit, but nothing says it always
      // lands there, so a shortfall is a question for the unit and not a miss.
      qprTraining: {
        name: 'QPR Training',
        description: '10% of seniors completed QPR training in the past 12 months',
        count: qprCount,
        total: totalSeniors,
        percent: shareOf(qprCount, totalSeniors),
        threshold: 10,
        met: reaches(qprCount, totalSeniors, 10) ? true : null,
        trackable: true,
        confirm: 'Count any QPR training not yet in eServices',
      },
      // Not trackable from CAPWATCH downloads (v1 :2980-2983).
      aerospace: {
        name: 'Aerospace',
        description: 'AEX Completion or STEM Kit',
        count: null,
        total: null,
        percent: null,
        threshold: null,
        met: null,
        trackable: false,
      },
      localAction: {
        name: 'Local Action',
        description: '4 community events with 4+ cadets',
        count: null,
        total: null,
        percent: null,
        threshold: null,
        met: null,
        trackable: false,
      },
      stemTeam: {
        name: 'STEM Team',
        description: 'Hosted qualifying STEM activity',
        count: null,
        total: null,
        percent: null,
        threshold: null,
        met: null,
        trackable: false,
      },
    }

    const trackableMet = Object.values(criteria).filter(c => c.trackable && c.met === true).length
    const trackableNotMet = Object.values(criteria).filter(c => c.trackable && c.met === false).length
    const unknown = Object.values(criteria).filter(c => c.met === null).length

    // 6 of the 11 criteria (QCUA 2027); 3 can only be verified by hand.
    let awardStatus: string
    if (!isEligible) awardStatus = `Ineligible (${ineligibleReasons.join(', ')})`
    else if (trackableMet >= QCUA.needed) awardStatus = 'On Track'
    else if (trackableMet + unknown >= QCUA.needed) awardStatus = 'Potentially Eligible'
    else awardStatus = 'Not On Track'

    rows.push({
      orgid,
      unit: unitDisplayName(data.orgs, orgid),
      unitName: data.orgs.get(orgid)?.name ?? '',
      totalCadets,
      totalSeniors,
      isEligible,
      ineligibleReasons,
      awardStatus,
      criteriaMet: trackableMet,
      criteriaNotMet: trackableNotMet,
      criteriaUnknown: unknown,
      wrightBrothers: pctCell(criteria['cadetAchievement'] as UnitCriterion),
      encampment: pctCell(criteria['encampment'] as UnitCriterion),
      enrollment: pctCell(criteria['enrollment'] as UnitCriterion),
      emergencyServices: pctCell(criteria['emergencyServices'] as UnitCriterion),
      onboarding: pctCell(criteria['onboarding'] as UnitCriterion),
      orientationFlights: pctCell(criteria['orientationFlights'] as UnitCriterion),
      tlcGraduates: pctCell(criteria['tlcGraduates'] as UnitCriterion),
      qprTraining: pctCell(criteria['qprTraining'] as UnitCriterion),
      criteria,
    })
  }

  const statusOrder: Record<string, number> = {
    'On Track': 0,
    'Potentially Eligible': 1,
    'Not On Track': 2,
  }
  rows.sort((a, b) => {
    const diff =
      (statusOrder[a['awardStatus'] as string] ?? 99) - (statusOrder[b['awardStatus'] as string] ?? 99)
    if (diff !== 0) return diff
    if ((a['criteriaMet'] as number) !== (b['criteriaMet'] as number))
      return (b['criteriaMet'] as number) - (a['criteriaMet'] as number)
    return (a['unit'] as string).localeCompare(b['unit'] as string)
  })

  return finish(data, columns, rows, pool.length, {
    cycleStart: isoDate(cycleStart),
    cycleEnd: isoDate(cycleEnd),
    criteriaNeeded: QCUA.needed,
    criteriaTotal: 11,
    totalUnits: rows.length,
    eligibleUnits: rows.filter(r => r['isEligible'] === true).length,
    onTrackUnits: rows.filter(r => r['awardStatus'] === 'On Track').length,
    view: data.descendants ? 'multi-unit' : 'single-unit',
  })
}

// --- 17. QUA (v1 Index.html:3165-3768; FY window :3169-3177) ---

/**
 * Groups and senior, composite and cadet squadrons (GLR Supplement 2 to CAPR
 * 39-3, 23.1). The supplement does not name flights; they are listed anyway.
 */
function quaUnitCategory(unitType: string): keyof typeof QUA_UNIT_CATEGORIES | null {
  const type = unitType.toUpperCase()
  if (type.includes('GROUP')) return 'GROUP'
  if (type.includes('WING') || type.includes('REGION') || type.includes('NATIONAL')) return null
  if (type.includes('COMPOSITE')) return 'COMPOSITE_SQUADRON'
  if (type.includes('CADET')) return 'CADET_SQUADRON'
  if (type.includes('SENIOR')) return 'SENIOR_SQUADRON'
  if (type.includes('FLIGHT')) return 'FLIGHT'
  return type.includes('SQUADRON') ? 'SENIOR_SQUADRON' : null
}

/** New members have 30 days before Cadet Protection counts against the award (23.1a). */
const QUA_NEW_MEMBER_DAYS = 30

export function generateQUAReport(data: ReportData): ReportResult {
  const columns = [
    col('unit', 'Unit'),
    col('unitCategoryLabel', 'Category'),
    col('totalSeniors', 'Seniors'),
    col('awardStatus', 'Status'),
    col('criteriaMet', 'Criteria Met'),
    col('cadetProtection', 'CP 100%'),
    col('professionalDevelopment', 'PD'),
    col('retention', 'Retention'),
    col('esReadiness', 'ES'),
    col('commandLeadership', 'CMD'),
    col('encampmentSupport', 'Encamp 15%'),
  ]
  const seniors = seniorsOf(data)

  // Great Lakes Region QUA runs on the fiscal year, 1 Oct to 30 Sep, derived
  // at request time (v1 Index.html:3169-3177).
  const y = data.asOf.getFullYear()
  const fyStartYear = data.asOf.getMonth() >= 9 ? y : y - 1
  const fyStart = new Date(fyStartYear, 9, 1)
  const fyEnd = new Date(fyStartYear + 1, 8, 30)

  const training = buildTrainingIndex(data.training)
  const dutiesByCapid = groupByCapid(data.duties)
  const seniorLevelsByCapid = groupByCapid(data.seniorLevels)
  const seniorAwardsByCapid = groupByCapid(data.seniorAwards)
  const activitiesByCapid = groupByCapid(data.cadetActivities)
  const voluCapids = new Set(data.voluInstructors.map(v => v.capid))

  const byOrg = new Map<number, ReportMember[]>()
  for (const s of seniors) {
    const arr = byOrg.get(s.orgid)
    if (arr) arr.push(s)
    else byOrg.set(s.orgid, [s])
  }

  const membersByOrg = new Map<number, ReportMember[]>()
  for (const m of bothOf(data)) {
    const arr = membersByOrg.get(m.orgid)
    if (arr) arr.push(m)
    else membersByOrg.set(m.orgid, [m])
  }

  const inFy = (d: Date | null): boolean => d !== null && d >= fyStart && d <= fyEnd
  const LEVEL_2_TO_5 = ['LV2', 'LV3', 'LV4', 'LV5', 'LEVEL II', 'LEVEL III', 'LEVEL IV', 'LEVEL V']

  const rows: Row[] = []
  for (const [orgid, unitSeniors] of byOrg) {
    const { unitNum, unitType } = unitInfoOf(data.orgs, orgid)
    const unitCategory = quaUnitCategory(unitType)
    if (unitCategory === null || unitNum === '000' || unitNum === '999' || orgid === -1) continue

    const totalSeniors = unitSeniors.length
    const pdThreshold = QUA_UNIT_CATEGORIES[unitCategory].newLevelPercent

    // Required 1, two halves. "All members cadet protection current" is counted
    // here: every senior, and cadets from 18, except members in their first 30
    // days. "All required inspections, financial submission and reports
    // completed on time" is not in CAPWATCH, so a pass still needs confirming.
    const cpStatuses = (membersByOrg.get(orgid) ?? [])
      .filter(m => (daysSince(m.joined, data.asOf) ?? Number.POSITIVE_INFINITY) > QUA_NEW_MEMBER_DAYS)
      .map(m =>
        getCadetProtectionStatus(
          m,
          training,
          advancedDutyRequired(m, dutiesByCapid, data.orgs),
          data.asOf,
        ),
      )
      .filter(cp => cp.requiredCourses.length > 0)
    const cpTotal = cpStatuses.length
    const cpCurrentCount = cpStatuses.filter(cp =>
      cp.requiredCourses.every(c => c.status === 'current' || c.status === 'due-soon'),
    ).length
    const cpPercent = cpTotal > 0 ? shareOf(cpCurrentCount, cpTotal) : 100
    const cpTrainingMet = cpCurrentCount === cpTotal
    const cpMet: boolean | null = cpTrainingMet ? null : false

    // Required 2: new Level II-V completions in the FY (v1 :3293-3337).
    const pdNewLevelCount = unitSeniors.filter(s => {
      const levels = seniorLevelsByCapid.get(s.capid) ?? []
      const newLevel = levels.some(
        sl => LEVEL_2_TO_5.some(l => sl.lvl.toUpperCase().includes(l)) && inFy(sl.completed),
      )
      if (newLevel) return true
      const awards = seniorAwardsByCapid.get(s.capid) ?? []
      return awards.some(
        a => LEVEL_2_TO_5.some(l => a.award.toUpperCase().includes(l)) && inFy(a.completed),
      )
    }).length
    const pdPercent = shareOf(pdNewLevelCount, totalSeniors)
    const pdLevelsMet = reaches(pdNewLevelCount, totalSeniors, pdThreshold)

    // Required 2b: no SM stuck beyond 1 year without promoting (v1 :3339-3364).
    const smViolations = unitSeniors.filter(s => {
      if (normalizeRank(s.rank) !== 'SM') return false
      const days = daysSince(s.joined, data.asOf)
      return days !== null && days > 365
    }).length
    const smPromotionMet = smViolations === 0
    const pdMet = pdLevelsMet && smPromotionMet

    // Required 3: "A net growth of 5% in membership or a minimum of 75% retention
    // rate of senior members". Growth is the whole unit, retention seniors only.
    const metrics = data.orgStats.perUnit.get(orgid) ?? null
    const startTotal = metrics?.summary.yearAgoTotal ?? null
    const netChange =
      metrics !== null && startTotal !== null ? metrics.summary.currentTotal - startTotal : null
    const growthRate =
      netChange !== null && startTotal !== null && startTotal > 0
        ? Math.floor((netChange * 1000) / startTotal) / 10
        : null
    // Estimated: CAPWATCH does not say which members left (orgStats.ts).
    const seniorRetention =
      metrics !== null
        ? calculateRetentionLoad(
            metrics.monthlyData.map(
              (m): MonthlyEntry => ({ ...m, date: reviveDate(m.date) ?? new Date(0) }),
            ),
            'senior',
            12,
          )
        : null
    const retentionRate = seniorRetention?.retentionRate ?? null
    const renewed = seniorRetention?.renewalsInPeriod ?? 0
    const retentionMet: boolean | null =
      growthRate === null && retentionRate === null
        ? null
        : (growthRate ?? 0) >= 5 ||
          reaches(renewed, renewed + (seniorRetention?.estimatedAttrition ?? 0), 75)

    // Mission 4: ES readiness, 50% GES + 25% ICUT + 15% operational (v1 :3403-3460).
    const activeQual = (s: ReportMember, achvId: number): boolean =>
      (s.esAll ?? []).some(q => q.achvId === achvId && q.status === 'Active')
    const gesCount = unitSeniors.filter(s => activeQual(s, ES_ACHIEVEMENT_IDS.GES)).length
    const gesPercent = shareOf(gesCount, totalSeniors)
    const icutCount = unitSeniors.filter(s => activeQual(s, ES_ACHIEVEMENT_IDS.ICUT)).length
    const icutPercent = shareOf(icutCount, totalSeniors)
    const operationalCount = unitSeniors.filter(s =>
      (s.esAll ?? []).some(
        q => QUA_OPERATIONAL_ES_ACHIEVEMENT_IDS.has(q.achvId) && q.status === 'Active',
      ),
    ).length
    const operationalPercent = shareOf(operationalCount, totalSeniors)
    const esReadinessMet =
      reaches(gesCount, totalSeniors, 50) &&
      reaches(icutCount, totalSeniors, 25) &&
      reaches(operationalCount, totalSeniors, 15)

    // Mission 5: 1+ VolU instructor, 25% Yeager, 25% Captain+ (v1 :3462-3524).
    const voluCount = unitSeniors.filter(s => voluCapids.has(s.capid)).length
    const yeagerCount = unitSeniors.filter(s =>
      (seniorAwardsByCapid.get(s.capid) ?? []).some(a =>
        a.award.toUpperCase().includes(QUA_YEAGER_AWARD_NAME),
      ),
    ).length
    const yeagerPercent = shareOf(yeagerCount, totalSeniors)
    const captainPlusCount = unitSeniors.filter(s => {
      const rank = s.rank.toUpperCase().replace(/[^A-Z ]/g, '').trim()
      return (
        QUA_CAPTAIN_OR_HIGHER_RANKS.has(rank) ||
        [...QUA_CAPTAIN_OR_HIGHER_RANKS].some(r => rank.includes(r))
      )
    }).length
    const captainPlusPercent = shareOf(captainPlusCount, totalSeniors)
    const commandLeadershipMet =
      voluCount >= 1 &&
      reaches(yeagerCount, totalSeniors, 25) &&
      reaches(captainPlusCount, totalSeniors, 25)

    // Mission 6: 15% of seniors at encampment during the FY (v1 :3526-3554).
    const encampmentStaffCount = unitSeniors.filter(s =>
      (activitiesByCapid.get(s.capid) ?? []).some(
        a => a.type.toUpperCase().includes('ENCAMP') && inFy(a.completed),
      ),
    ).length
    const encampmentPercent = shareOf(encampmentStaffCount, totalSeniors)
    const encampmentStaffMet = reaches(encampmentStaffCount, totalSeniors, 15)
    // Groups must also support two cadet activities, which CAPWATCH does not show.
    const encampmentMet: boolean | null =
      encampmentStaffMet && unitCategory === 'GROUP' ? null : encampmentStaffMet

    // 7 of 10 criteria; 4 mission criteria are manual-only (v1 :3556-3600).
    const allCriteriaMet = [
      cpMet,
      pdMet,
      retentionMet,
      esReadinessMet,
      commandLeadershipMet,
      encampmentMet,
      null,
      null,
      null,
      null,
    ]
    const criteriaMet = allCriteriaMet.filter(c => c === true).length
    const criteriaUnknown = allCriteriaMet.filter(c => c === null).length
    // Nothing required has failed; what is null still needs confirming.
    const allRequiredMet = [cpMet, pdMet, retentionMet].every(c => c !== false)

    let awardStatus: string
    if (!allRequiredMet) awardStatus = 'Required Criteria Not Met'
    else if (criteriaMet >= 7) awardStatus = 'On Track'
    else if (criteriaMet + criteriaUnknown >= 7) awardStatus = 'Potentially Eligible'
    else awardStatus = 'Not On Track'

    rows.push({
      orgid,
      unit: unitDisplayName(data.orgs, orgid),
      unitName: data.orgs.get(orgid)?.name ?? '',
      unitCategory,
      unitCategoryLabel: QUA_UNIT_CATEGORIES[unitCategory].label,
      totalSeniors,
      pdThreshold,
      awardStatus,
      criteriaMet,
      criteriaUnknown,
      allRequiredMet,
      cadetProtection: cpTrainingMet
        ? `Training met (${cpCurrentCount}/${cpTotal}); confirm inspections and reports`
        : `Not met: ${cpPercent}% (${cpCurrentCount}/${cpTotal})`,
      professionalDevelopment: `${pdMet ? 'Met' : 'Not met'}: ${pdPercent}% new II-V${smViolations > 0 ? `, ${smViolations} SM > 1yr` : ''}`,
      retention:
        retentionMet === null
          ? 'No data'
          : `${retentionMet ? 'Met' : 'Not met'}: growth ${growthRate !== null ? `${growthRate}%` : 'no data'}, senior retention ${retentionRate !== null ? `about ${retentionRate}%` : 'no data'}`,
      esReadiness: `${esReadinessMet ? 'Met' : 'Not met'}: GES ${gesPercent}%, ICUT ${icutPercent}%, Ops ${operationalPercent}%`,
      commandLeadership: `${commandLeadershipMet ? 'Met' : 'Not met'}: VolU ${voluCount}, Yeager ${yeagerPercent}%, Capt+ ${captainPlusPercent}%`,
      encampmentSupport: `${encampmentStaffMet ? (encampmentMet === null ? 'Staff met; confirm two cadet activities' : 'Met') : 'Not met'}: ${encampmentPercent}% (${encampmentStaffCount}/${totalSeniors})`,
      criteria: {
        cadetProtection: {
          met: cpMet,
          trainingMet: cpTrainingMet,
          percent: cpPercent,
          count: cpCurrentCount,
          total: cpTotal,
          threshold: 100,
        },
        professionalDevelopment: {
          met: pdMet,
          percent: pdPercent,
          count: pdNewLevelCount,
          total: totalSeniors,
          threshold: pdThreshold,
          smViolations,
        },
        retention: { met: retentionMet, growth: growthRate, retention: retentionRate },
        esReadiness: {
          met: esReadinessMet,
          ges: { count: gesCount, percent: gesPercent, threshold: 50 },
          icut: { count: icutCount, percent: icutPercent, threshold: 25 },
          operational: { count: operationalCount, percent: operationalPercent, threshold: 15 },
        },
        commandLeadership: {
          met: commandLeadershipMet,
          volu: { count: voluCount, threshold: 1 },
          yeager: { count: yeagerCount, percent: yeagerPercent, threshold: 25 },
          captainPlus: { count: captainPlusCount, percent: captainPlusPercent, threshold: 25 },
        },
        encampmentSupport: {
          met: encampmentMet,
          count: encampmentStaffCount,
          percent: encampmentPercent,
          threshold: 15,
        },
      },
    })
  }

  const statusOrder: Record<string, number> = {
    'On Track': 0,
    'Potentially Eligible': 1,
    'Not On Track': 2,
    'Required Criteria Not Met': 3,
  }
  rows.sort((a, b) => {
    const diff =
      (statusOrder[a['awardStatus'] as string] ?? 99) - (statusOrder[b['awardStatus'] as string] ?? 99)
    if (diff !== 0) return diff
    if ((a['criteriaMet'] as number) !== (b['criteriaMet'] as number))
      return (b['criteriaMet'] as number) - (a['criteriaMet'] as number)
    return (a['unit'] as string).localeCompare(b['unit'] as string)
  })

  return finish(data, columns, rows, seniors.length, {
    fyStart: isoDate(fyStart),
    fyEnd: isoDate(fyEnd),
    fyLabel: `FY${fyStartYear + 1}`,
    totalUnits: rows.length,
    onTrackUnits: rows.filter(r => r['awardStatus'] === 'On Track').length,
    potentialUnits: rows.filter(r => r['awardStatus'] === 'Potentially Eligible').length,
    view: data.descendants ? 'multi-unit' : 'single-unit',
  })
}

// --- Commander terms (CAPR 30-1 Table 1, para 6.2, with ICL 26-12) ---

/** Years in one term. A further term is possible everywhere but region. */
const COMMAND_TERMS = [
  { match: /REGION/, years: 3, label: 'Region', more: 'Up to 90 days of extension' },
  { match: /WING/, years: 3, label: 'Wing', more: 'The region commander may grant one more year' },
  { match: /GROUP/, years: 4, label: 'Group', more: 'Further terms with wing and region approval' },
] as const
const SQUADRON_TERM = {
  years: 4,
  label: 'Squadron or flight',
  more: 'Further terms with wing and region approval',
} as const
/** How far ahead to start planning a change of command. This app's own window. */
const TERM_PLANNING_DAYS = 180

/**
 * When each commander's term ends. Never worded as over a limit: approved
 * further terms are common and CAPWATCH does not show them, and the assignment
 * date it holds may not be when the term began.
 */
export function generateCommanderTermsReport(data: ReportData): ReportResult {
  const columns = [
    col('unit', 'Unit'),
    col('unitName', 'Name'),
    col('commander', 'Commander'),
    col('assigned', 'Assigned (CAPWATCH)'),
    col('timeInCommand', 'Time in Command'),
    col('termYears', 'Term'),
    col('termEnds', 'Term Ends'),
    col('status', 'Status'),
  ]
  const byOrg = new Map<number, CommanderSlice[]>()
  for (const c of data.commanders) {
    const list = byOrg.get(c.orgid)
    if (list) list.push(c)
    else byOrg.set(c.orgid, [c])
  }

  const rows: Row[] = []
  for (const [orgid, commanders] of byOrg) {
    const { unitNum, unitType } = unitInfoOf(data.orgs, orgid)
    if (unitNum === '999') continue
    const term = COMMAND_TERMS.find(t => t.match.test(unitType)) ?? SQUADRON_TERM
    for (const c of commanders) {
      const months = c.dateAssigned !== null ? wholeMonthsBetween(c.dateAssigned, data.asOf) : null
      const termEnds =
        c.dateAssigned !== null ? addCalendarMonths(c.dateAssigned, term.years * 12) : null
      const days = daysUntil(termEnds, data.asOf)
      const statusKey =
        days === null
          ? 'no-date'
          : days < 0
            ? 'date-passed'
            : days <= TERM_PLANNING_DAYS
              ? 'ends-soon'
              : 'in-term'
      rows.push({
        orgid,
        capid: c.capid,
        unit: unitDisplayName(data.orgs, orgid),
        unitName: data.orgs.get(orgid)?.name ?? '',
        echelon: term.label,
        commander: `${c.rank} ${c.nameLast}, ${c.nameFirst}`.trim(),
        assigned: isoDate(c.dateAssigned) ?? 'Not recorded',
        monthsInCommand: months,
        timeInCommand:
          months === null ? 'Not known' : `${Math.floor(months / 12)} yr ${months % 12} mo`,
        termYears: `${term.years} years`,
        termEnds: isoDate(termEnds) ?? 'Not known',
        daysUntilTermEnds: days,
        furtherTerm: term.more,
        statusKey,
        status:
          statusKey === 'no-date'
            ? 'No assignment date on record'
            : statusKey === 'date-passed'
              ? 'Term date has passed: confirm the start date or an approved further term'
              : statusKey === 'ends-soon'
                ? `Term ends in ${days} days`
                : 'In term',
      })
    }
  }
  rows.sort(
    (a, b) =>
      ((a['daysUntilTermEnds'] as number | null) ?? Number.POSITIVE_INFINITY) -
        ((b['daysUntilTermEnds'] as number | null) ?? Number.POSITIVE_INFINITY) ||
      (a['unit'] as string).localeCompare(b['unit'] as string),
  )
  return finish(data, columns, rows, rows.length, {
    notes: [
      'Terms: squadron, flight and group 4 years; wing and region 3 years (CAPR 30-1 Table 1).',
      'The assignment date comes from CAPWATCH and may not be the day the term began.',
      'Approved further terms and extensions are not in CAPWATCH.',
    ],
    planningDays: TERM_PLANNING_DAYS,
    endingSoon: rows.filter(r => r['statusKey'] === 'ends-soon').length,
    datePassed: rows.filter(r => r['statusKey'] === 'date-passed').length,
  })
}

// --- 18. Recruiting Trends (v1 Index.html:3773-3883) ---

function unitBreakdownRows(
  data: ReportData,
  pick: (m: JsonOrgStatsMetrics) => Record<string, unknown>,
): Row[] {
  const out: Row[] = []
  for (const [orgid, metrics] of data.orgStats.perUnit) {
    if (metrics === null || orgid === data.orgid) continue
    out.push({ orgid, unitName: unitDisplayName(data.orgs, orgid), ...pick(metrics) })
  }
  return out
}

export function generateRecruitingTrendsReport(data: ReportData): ReportResult {
  const columns = [
    col('month', 'Month'),
    col('newSenior', 'New Seniors'),
    col('newCadet', 'New Cadets'),
    col('rejoinSenior', 'Rejoin Seniors'),
    col('rejoinCadet', 'Rejoin Cadets'),
    col('totalNew', 'Total New'),
    col('totalRejoin', 'Total Rejoin'),
    col('totalRecruited', 'Total Recruited'),
    col('totalMembers', 'Total Members'),
  ]
  const metrics = data.orgStats.scoped
  if (metrics === null || metrics.monthlyData.length === 0) {
    return finish(data, columns, [], data.members.length, {
      error: 'No org statistics data available for the selected unit',
    })
  }

  const rows: Row[] = metrics.monthlyData
    .map(m => ({
      month: m.label,
      date: m.date,
      newSenior: m.senior.new,
      newCadet: m.cadet.new,
      rejoinSenior: m.senior.rejoin,
      rejoinCadet: m.cadet.rejoin,
      totalNew: m.combined.new,
      totalRejoin: m.combined.rejoin,
      totalRecruited: m.combined.new + m.combined.rejoin,
      totalMembers: m.combined.total,
    }))
    .reverse()

  const yoyData: Row[] = []
  if (metrics.monthlyData.length >= 12) {
    for (const m of metrics.monthlyData.slice(-12)) {
      const mDate = reviveDate(m.date)
      if (mDate === null) continue
      const prior = metrics.monthlyData.find(pm => {
        const pmDate = reviveDate(pm.date)
        return (
          pmDate !== null &&
          pmDate.getMonth() === mDate.getMonth() &&
          pmDate.getFullYear() === mDate.getFullYear() - 1
        )
      })
      if (prior !== undefined) {
        const current = m.combined.new + m.combined.rejoin
        const priorTotal = prior.combined.new + prior.combined.rejoin
        yoyData.push({ month: m.label, current, prior: priorTotal, change: current - priorTotal })
      }
    }
  }

  const unitBreakdown = data.descendants
    ? unitBreakdownRows(data, u => ({
        recruitingRate: u.metrics.recruiting?.monthlyAverage ?? null,
        currentTotal: u.summary.currentTotal,
      })).sort(
        (a, b) => ((b['recruitingRate'] as number) ?? 0) - ((a['recruitingRate'] as number) ?? 0),
      )
    : []

  const sum = (f: (r: Row) => number): number => rows.reduce((acc, r) => acc + f(r), 0)
  return finish(data, columns, rows, data.members.length, {
    timeRange: 12,
    totalRecruited: metrics.metrics.recruiting?.totalInPeriod ?? 0,
    monthlyAverage: metrics.metrics.recruiting?.monthlyAverage ?? 0,
    trend: metrics.metrics.recruiting?.trend ?? 'stable',
    trendPercent: metrics.metrics.recruiting?.trendPercent ?? 0,
    seniorTotal: sum(r => (r['newSenior'] as number) + (r['rejoinSenior'] as number)),
    cadetTotal: sum(r => (r['newCadet'] as number) + (r['rejoinCadet'] as number)),
    newTotal: sum(r => r['totalNew'] as number),
    rejoinTotal: sum(r => r['totalRejoin'] as number),
    seasonality: metrics.metrics.seasonality ?? null,
    yoyData,
    unitBreakdown,
    isAggregate: data.descendants,
    dataPoints: metrics.summary.dataPointCount,
  })
}

// --- 19. Retention and Renewal (v1 Index.html:3888-3995) ---

export function generateRetentionAnalysisReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Member'),
    col('rank', 'Grade'),
    col('unit', 'Unit'),
    col('memberType', 'Type'),
    col('expiration', 'Expires'),
    col('daysUntil', 'Days Left'),
    col('urgency', 'Urgency'),
  ]
  const pool = bothOf(data)
  const rows: Row[] = []
  for (const m of pool) {
    if (!isRealExpiration(m.expiration)) continue
    const days = daysUntil(m.expiration, data.asOf)
    if (days !== null && days >= 0 && days <= 90) {
      rows.push({
        capid: m.capid,
        memberName: memberName(m),
        rank: m.rank,
        unit: unitDisplayName(data.orgs, m.orgid),
        memberType: m.isCadetScope ? 'Cadet' : 'Senior',
        expiration: isoDate(m.expiration),
        daysUntil: days,
        urgency: days <= 30 ? 'critical' : days <= 60 ? 'warning' : 'notice',
      })
    }
  }
  rows.sort((a, b) => (a['daysUntil'] as number) - (b['daysUntil'] as number))

  const metrics = data.orgStats.scoped
  const monthlyTrend =
    metrics?.monthlyData
      .map(m => ({ month: m.label, renewals: m.combined.renew, total: m.combined.total }))
      .reverse() ?? []
  const unitBreakdown = data.descendants
    ? unitBreakdownRows(data, u => ({
        retentionRate: u.metrics.retention?.retentionRate ?? null,
        currentTotal: u.summary.currentTotal,
        growthStatus: u.metrics.growth?.status ?? 'unknown',
      })).sort(
        (a, b) => ((b['retentionRate'] as number) ?? 0) - ((a['retentionRate'] as number) ?? 0),
      )
    : []

  return finish(data, columns, rows, pool.length, {
    timeRange: 12,
    retentionRate: metrics?.metrics.retention?.retentionRate ?? null,
    healthIndicator: metrics?.metrics.retention?.healthIndicator ?? 'unknown',
    renewalsInPeriod: metrics?.metrics.retention?.renewalsInPeriod ?? 0,
    estimatedAttrition: metrics?.metrics.retention?.estimatedAttrition ?? 0,
    annualizedAttritionRate: metrics?.metrics.retention?.annualizedAttritionRate ?? null,
    netChange: metrics?.metrics.growth?.netChangeInPeriod ?? 0,
    growthStatus: metrics?.metrics.growth?.status ?? 'unknown',
    currentTotal: metrics?.summary.currentTotal ?? 0,
    memberBreakdown: metrics?.summary.memberBreakdown ?? null,
    monthlyTrend,
    unitBreakdown,
    isAggregate: data.descendants,
    expiringIn30Days: rows.filter(r => (r['daysUntil'] as number) <= 30).length,
    expiringIn60Days: rows.filter(r => (r['daysUntil'] as number) <= 60).length,
    expiringIn90Days: rows.length,
  })
}

// --- 20. CAC Representatives (v1 Index.html:3997-4231) ---

const CAC_POSITION_ORDER: Record<string, number> = {
  ADVISOR: 0,
  CHAIR: 1,
  VICE: 2,
  RECORDER: 3,
  REPRESENTATIVE: 4,
  ALTERNATE: 5,
}

function cacPositionType(text: string, isChairFlag: boolean): string {
  const t = text.toUpperCase()
  if ((isChairFlag || t.includes('CHAIR')) && !t.includes('VICE')) return 'CHAIR'
  if (t.includes('VICE')) return 'VICE'
  if (t.includes('RECORDER') || t.includes('SECRETARY')) return 'RECORDER'
  if (t.includes('ASSISTANT') || t.includes('ALTERNATE')) return 'ALTERNATE'
  return 'REPRESENTATIVE'
}

function cacDutyLevel(dutyText: string): string | null {
  const upper = dutyText.toUpperCase()
  if (upper.includes('NCAC')) return 'National'
  if (upper.includes('RCAC')) return 'Region'
  if (upper.includes('WCAC')) return 'Wing'
  if (upper.includes('GCAC')) return 'Group'
  return null
}

function cacCommitteeLevel(committeeName: string): string | null {
  const upper = committeeName.toUpperCase()
  if (upper.includes('NATIONAL')) return 'National'
  if (upper.includes('REGION')) return 'Region'
  if (upper.includes('WING')) return 'Wing'
  if (upper.includes('GROUP')) return 'Group'
  return null
}

function findAncestorOfType(
  orgs: ReadonlyMap<number, OrgInfo>,
  orgid: number,
  targetType: string,
): OrgInfo | null {
  const visited = new Set<number>()
  let current: number | null = orgid
  while (current !== null && !visited.has(current)) {
    visited.add(current)
    const org = orgs.get(current)
    if (org === undefined) return null
    if (org.type.toUpperCase().includes(targetType)) return org
    current = org.nextLevel !== null && org.nextLevel !== current ? org.nextLevel : null
  }
  return null
}

export function generateCACRepresentativesReport(data: ReportData): ReportResult {
  const columns = [
    col('memberName', 'Member'),
    col('rank', 'Grade'),
    col('positionLabel', 'Position'),
    col('cacLevel', 'CAC Level'),
    col('cacOrgName', 'CAC Body'),
    col('unit', 'Home Unit'),
    col('email', 'Email'),
  ]
  const scopeOrg = data.orgs.get(data.orgid)
  const scopeType = (scopeOrg?.type ?? '').toUpperCase()
  const isWingLevel = scopeType.includes('WING')
  const isGroupLevel = scopeType.includes('GROUP')
  const scopeLevel = isWingLevel ? 'WING' : isGroupLevel ? 'GROUP' : 'SQUADRON'
  const scopeLevelName = isWingLevel ? 'Wing' : isGroupLevel ? 'Group' : 'Squadron'

  const membersByCapid = new Map<number, ReportMember>()
  for (const m of data.members) membersByCapid.set(m.capid, m)
  for (const m of data.extraMembers) if (!membersByCapid.has(m.capid)) membersByCapid.set(m.capid, m)

  const cacOrgDisplayName = (cacLevel: string, memberOrgid: number): string => {
    if (cacLevel === 'National' || cacLevel === 'Region') return cacLevel
    if (cacLevel === 'Wing') {
      const wing = findAncestorOfType(data.orgs, memberOrgid, 'WING')
      return wing !== null ? unitDisplayName(data.orgs, wing.orgid) : 'Wing'
    }
    if (cacLevel === 'Group') {
      const group = findAncestorOfType(data.orgs, memberOrgid, 'GROUP')
      return group !== null ? unitDisplayName(data.orgs, group.orgid) : 'Group'
    }
    return unitDisplayName(data.orgs, memberOrgid)
  }

  interface CacRecord extends Row {
    capid: number
    memberName: string
    cacLevel: string
    positionType: string
    sortOrder: number
    cacOrgName: string
  }

  const buildRecord = (capid: number, positionType: string, cacLevel: string): CacRecord | null => {
    const member = membersByCapid.get(capid)
    if (member === undefined) return null
    // Seniors on CAC serve as advisors regardless of the recorded position
    // (v1 Index.html:4080-4084; CAPR 60-1 CAC composition).
    const isSenior = member.isSeniorScope
    const finalType = isSenior ? 'ADVISOR' : positionType
    const finalLabel = isSenior
      ? 'Advisor'
      : positionType.charAt(0) + positionType.slice(1).toLowerCase()
    return {
      capid: member.capid,
      memberName: memberName(member),
      rank: member.rank !== '' ? member.rank : 'N/A',
      isSeniorAdvisor: isSenior,
      unit: unitDisplayName(data.orgs, member.orgid),
      positionType: finalType,
      positionLabel: finalLabel,
      cacLevel,
      cacOrgName: cacOrgDisplayName(cacLevel, member.orgid),
      email: data.emails.get(member.capid) ?? '',
      sortOrder: CAC_POSITION_ORDER[finalType] ?? 99,
    }
  }

  const isChair = (chair: string | null): boolean => {
    const c = (chair ?? '').trim().toUpperCase()
    return c === '1' || c === 'TRUE'
  }

  // Section 1: the scope's own council (v1 :4101-4151).
  const scopeReps: CacRecord[] = []
  const scopeDutyPrefix = isWingLevel ? 'WCAC' : isGroupLevel ? 'GCAC' : null
  for (const d of data.cacDuties) {
    const dutyUpper = d.duty.toUpperCase()
    if (dutyUpper.includes('#REF')) continue
    if (scopeDutyPrefix !== null && !dutyUpper.includes(scopeDutyPrefix)) continue
    const record = buildRecord(d.capid, cacPositionType(dutyUpper, false), cacDutyLevel(dutyUpper) ?? scopeLevelName)
    if (
      record !== null &&
      !scopeReps.some(
        r =>
          r.capid === record.capid &&
          r.cacLevel === record.cacLevel &&
          r.positionType === record.positionType,
      )
    ) {
      scopeReps.push(record)
    }
  }
  for (const c of data.committees) {
    const committeeName = c.committee.toUpperCase()
    if (!committeeName.includes('CADET ADVISORY COUNCIL')) continue
    if (isWingLevel && !(committeeName.includes('WING') || !committeeName.includes('GROUP'))) continue
    if (isGroupLevel && !(committeeName.includes('GROUP') || !committeeName.includes('WING'))) continue
    const record = buildRecord(
      c.capid,
      cacPositionType(c.committee, isChair(c.chair)),
      cacCommitteeLevel(c.committee) ?? scopeLevelName,
    )
    if (
      record !== null &&
      !scopeReps.some(
        r =>
          r.capid === record.capid &&
          r.cacLevel === record.cacLevel &&
          r.positionType === record.positionType,
      )
    ) {
      scopeReps.push(record)
    }
  }
  scopeReps.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
    return a.memberName.localeCompare(b.memberName)
  })

  // Section 2: every CAC assignment in scope (v1 :4153-4197).
  const allRepsMap = new Map<string, CacRecord>()
  for (const d of data.cacDuties) {
    const dutyUpper = d.duty.toUpperCase()
    if (dutyUpper.includes('#REF')) continue
    const record = buildRecord(d.capid, cacPositionType(dutyUpper, false), cacDutyLevel(dutyUpper) ?? scopeLevelName)
    if (record !== null) {
      const key = `${record.capid}-${record.cacLevel}-${record.positionType}`
      if (!allRepsMap.has(key)) allRepsMap.set(key, record)
    }
  }
  for (const c of data.committees) {
    if (!c.committee.toUpperCase().includes('CADET ADVISORY COUNCIL')) continue
    const record = buildRecord(
      c.capid,
      cacPositionType(c.committee, isChair(c.chair)),
      cacCommitteeLevel(c.committee) ?? scopeLevelName,
    )
    if (record !== null) {
      const key = `${record.capid}-${record.cacLevel}-${record.positionType}`
      if (!allRepsMap.has(key)) allRepsMap.set(key, record)
    }
  }

  const levelOrder: Record<string, number> = { National: 1, Region: 2, Wing: 3, Group: 4, Squadron: 5 }
  const allReps = [...allRepsMap.values()].sort((a, b) => {
    const la = levelOrder[a.cacLevel] ?? 99
    const lb = levelOrder[b.cacLevel] ?? 99
    if (la !== lb) return la - lb
    if (a.cacOrgName !== b.cacOrgName) return a.cacOrgName.localeCompare(b.cacOrgName)
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
    return a.memberName.localeCompare(b.memberName)
  })

  const groupedReps: { key: string; cacLevel: string; cacOrgName: string; members: CacRecord[] }[] = []
  for (const rep of allReps) {
    const key = `${rep.cacLevel}-${rep.cacOrgName}`
    const last = groupedReps[groupedReps.length - 1]
    if (last === undefined || last.key !== key) {
      groupedReps.push({ key, cacLevel: rep.cacLevel, cacOrgName: rep.cacOrgName, members: [rep] })
    } else {
      last.members.push(rep)
    }
  }

  return finish(data, columns, allReps, data.members.length, {
    scopeLevel,
    scopeLabel: isWingLevel
      ? 'Wing Cadet Advisory Council'
      : isGroupLevel
        ? 'Group Cadet Advisory Council'
        : 'Squadron CAC Representatives',
    scopeOrgName:
      scopeOrg !== undefined
        ? `${unitDisplayName(data.orgs, data.orgid)} ${scopeOrg.name}`.trim()
        : 'Unknown Unit',
    scopeReps,
    groupedReps,
    totalScopeReps: scopeReps.length,
    totalAllReps: allReps.length,
  })
}

// --- 21. Participation Summary (v2 attendance module, D7) ---

/** Integer percent from present/rows; null when there are no attendee rows. */
function percentOf(present: number, rows: number): number | null {
  if (rows <= 0) return null
  return Math.round((present / rows) * 100)
}

/**
 * Per unit in scope: meetings logged in the trailing 90 days, average
 * attendance rate (Present rows / attendee rows), guest count, and quiet
 * members. Units with no attendance log in 12 months render the neutral
 * "Not recorded" state (never a red verdict); their figure cells are null.
 * Guests are counts only; guest identities are never ingested.
 */
export function generateParticipationSummaryReport(data: ReportData): ReportResult {
  const columns = [
    col('unit', 'Unit'),
    col('status', 'Attendance Log'),
    col('meetings', 'Meetings (90d)'),
    col('avgRate', 'Avg Attendance % (90d)'),
    col('guests', 'Guests (90d)'),
    col('quiet', 'Quiet Members (60d)'),
  ]
  const byOrgid = new Map(data.participation.units.map(u => [u.orgid, u]))
  const scopeUnits = [...data.scopeOrgids].filter(id => id !== UNASSIGNED_ORGID)
  interface SummaryRow extends Row {
    unit: string
    recorded: boolean
    avgRate: number | null
  }
  const rows: SummaryRow[] = scopeUnits.map(orgid => {
    const u = byOrgid.get(orgid)
    const unit = unitDisplayName(data.orgs, orgid)
    if (u === undefined) {
      return {
        orgid,
        unit,
        recorded: false,
        status: 'Not recorded',
        meetings: null,
        avgRate: null,
        guests: null,
        quiet: null,
      }
    }
    return {
      orgid,
      unit,
      recorded: true,
      status: 'Recorded',
      meetings: u.meetings90,
      avgRate: percentOf(u.presentRows90, u.attendeeRows90),
      guests: u.guests90,
      quiet: u.quietCount,
    }
  })
  // Worklist order: recorded units worst attendance first, not-recorded last.
  rows.sort((a, b) => {
    if (a.recorded !== b.recorded) return a.recorded ? -1 : 1
    if (a.recorded) {
      const ra = a.avgRate ?? Number.POSITIVE_INFINITY
      const rb = b.avgRate ?? Number.POSITIVE_INFINITY
      if (ra !== rb) return ra - rb
    }
    return a.unit.localeCompare(b.unit)
  })
  const recorded = data.participation.units
  return finish(data, columns, rows, data.members.length, {
    unitsInScope: scopeUnits.length,
    unitsRecorded: recorded.length,
    meetings90: recorded.reduce((sum, u) => sum + u.meetings90, 0),
    guests90: recorded.reduce((sum, u) => sum + u.guests90, 0),
    quietTotal: recorded.reduce((sum, u) => sum + u.quietCount, 0),
  })
}

// --- 22. Quiet Members (v2 attendance module, D7/D9) ---

/**
 * ACTIVE members with zero Present=true rows in the trailing 60 days, in
 * units that log attendance. Names appear only when the resolved scope is a
 * single unit (the loader only populates the named slice there, per D9);
 * any wider scope gets per-unit counts instead.
 */
export function generateQuietMembersReport(data: ReportData): ReportResult {
  const named = data.participation.quietMembers
  if (named !== null) {
    const columns = [
      col('name', 'Member'),
      col('unit', 'Unit'),
      col('lastPresent', 'Last Present'),
      col('rate90', '90-Day Attendance %'),
    ]
    const rows: Row[] = [...named]
      .sort((a, b) => {
        // Never-present first, then oldest last-present date first.
        const ta = a.lastPresentOn?.getTime() ?? Number.NEGATIVE_INFINITY
        const tb = b.lastPresentOn?.getTime() ?? Number.NEGATIVE_INFINITY
        if (ta !== tb) return ta - tb
        return a.fullName.localeCompare(b.fullName)
      })
      .map(r => ({
        capid: r.capid,
        name: r.fullName,
        unit: unitDisplayName(data.orgs, r.orgid),
        lastPresent: isoDate(r.lastPresentOn),
        rate90: percentOf(r.present90, r.rows90),
      }))
    return finish(data, columns, rows, data.members.length, {
      view: 'members',
      quietTotal: rows.length,
    })
  }

  // Scope wider than one unit: counts per unit only, never names (D9).
  const columns = [
    col('unit', 'Unit'),
    col('status', 'Attendance Log'),
    col('quiet', 'Quiet Members (60d)'),
  ]
  const byOrgid = new Map(data.participation.units.map(u => [u.orgid, u]))
  const scopeUnits = [...data.scopeOrgids].filter(id => id !== UNASSIGNED_ORGID)
  interface UnitRow extends Row {
    unit: string
    recorded: boolean
    quiet: number | null
  }
  const rows: UnitRow[] = scopeUnits.map(orgid => {
    const u = byOrgid.get(orgid)
    return {
      orgid,
      unit: unitDisplayName(data.orgs, orgid),
      recorded: u !== undefined,
      status: u !== undefined ? 'Recorded' : 'Not recorded',
      quiet: u !== undefined ? u.quietCount : null,
    }
  })
  rows.sort((a, b) => {
    if (a.recorded !== b.recorded) return a.recorded ? -1 : 1
    const qa = a.quiet ?? -1
    const qb = b.quiet ?? -1
    if (qa !== qb) return qb - qa
    return a.unit.localeCompare(b.unit)
  })
  return finish(data, columns, rows, data.members.length, {
    view: 'unit-summary',
    quietTotal: data.participation.units.reduce((sum, u) => sum + u.quietCount, 0),
  })
}

// --- 23. Cleared Findings Log (V2 dashboard, finding_acks) ---

/** Verdict category as a display word; unknown values pass through capitalized. */
function findingCategoryLabel(category: string): string {
  const c = category.trim().toLowerCase()
  if (c === 'action') return 'Action'
  if (c === 'watch') return 'Watch'
  if (c === 'plan') return 'Plan'
  return c === '' ? '' : c.charAt(0).toUpperCase() + c.slice(1)
}

/**
 * Who cleared or annotated a Needs Attention finding, when, and why, across the
 * unit hierarchy. Rows come from the finding_acks slice (active clears only);
 * the finding text is the snapshot taken at clear time, so the log still reads
 * after the live condition has resolved. Scope reflects whether the finding was
 * cleared from a self view or a subtree (aggregate) view. Reason is staff free
 * text carried through as plain text.
 */
export function generateFindingAcksReport(data: ReportData): ReportResult {
  const columns = [
    col('unit', 'Unit'),
    col('category', 'Category'),
    col('finding', 'Finding'),
    col('clearedBy', 'Cleared by'),
    col('reason', 'Reason'),
    col('when', 'When'),
    col('scope', 'Scope'),
  ]
  const rows: Row[] = [...data.findingAcks]
    .sort((a, b) => {
      const ta = a.createdAt?.getTime() ?? 0
      const tb = b.createdAt?.getTime() ?? 0
      if (ta !== tb) return tb - ta
      return unitDisplayName(data.orgs, a.orgid).localeCompare(unitDisplayName(data.orgs, b.orgid))
    })
    .map(a => ({
      orgid: a.orgid,
      unit: unitDisplayName(data.orgs, a.orgid),
      category: findingCategoryLabel(a.category),
      finding: a.findingText,
      clearedBy: a.actorName,
      reason: a.reason,
      when: isoDate(a.createdAt),
      scope: a.descendants ? 'Sub-units' : 'Self',
    }))
  return finish(data, columns, rows, data.findingAcks.length, { clearedTotal: rows.length })
}

// --- Logistics and Property (V2 module: read-only ORMS view, api/logistics.ts) ---

const LOGISTICS_KIND_LABEL: Record<LogisticsAssetSlice['kind'], string> = {
  vehicle: 'Vehicle',
  equipment: 'Equipment',
  property: 'Property',
}
const LOGISTICS_KIND_ORDER: Record<LogisticsAssetSlice['kind'], number> = {
  vehicle: 0,
  equipment: 1,
  property: 2,
}

export function generateLogisticsReport(data: ReportData): ReportResult {
  const columns = [
    col('unit', 'Unit'),
    col('category', 'Category'),
    col('assetId', 'Asset'),
    col('name', 'Type / Name'),
    col('detail', 'Detail'),
    col('status', 'Status'),
  ]
  const rows: Row[] = [...data.logistics]
    .sort((a, b) => {
      const ko = LOGISTICS_KIND_ORDER[a.kind] - LOGISTICS_KIND_ORDER[b.kind]
      if (ko !== 0) return ko
      const un = unitDisplayName(data.orgs, a.orgid).localeCompare(unitDisplayName(data.orgs, b.orgid))
      if (un !== 0) return un
      return a.assetId.localeCompare(b.assetId, undefined, { numeric: true })
    })
    .map(a => ({
      orgid: a.orgid,
      unit: unitDisplayName(data.orgs, a.orgid),
      category: LOGISTICS_KIND_LABEL[a.kind],
      assetId: a.assetId,
      name: a.label,
      detail: a.detail,
      status: a.status,
    }))
  return finish(data, columns, rows, data.logistics.length, {
    vehicleCount: data.logistics.filter(a => a.kind === 'vehicle').length,
    equipmentCount: data.logistics.filter(a => a.kind === 'equipment').length,
    propertyCount: data.logistics.filter(a => a.kind === 'property').length,
  })
}
