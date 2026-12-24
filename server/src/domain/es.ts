/**
 * Emergency Services qualification domain logic, ported from v1
 * ServicesESDataService.html: qualification building, Skills Evaluator
 * derivation, per-achievement task steps, the prerequisite tree, and
 * eligibility checks, corrected against CAPR 60-3(I) and the published SQTRs.
 * Pure functions over the Dataset; time enters only through asOf.
 */
import type { Dataset, MbrAchievementRow, MemberRow } from './dataset.js'
import {
  COMMUNICATIONS_DUTY_POSITIONS,
  ES_ACHIEVEMENT_IDS,
  ES_AGE_REQUIREMENTS,
  ES_ANY_OF_PREREQUISITES,
  ES_DASHBOARD_SPECIAL,
  ES_EXCLUDED_ACHIEVEMENT_IDS,
  ES_EXCLUDED_FUNCTIONAL_AREAS,
  ES_IGNORED_PREREQUISITES,
  ES_NON_EXPIRING_EXCLUSIONS,
  ES_NO_SKILLS_EVALUATOR_IDS,
  ES_PREREQUISITE_SPECIAL_CASES,
  ES_SKILLS_EVALUATOR_ALLOWED_FUNCTIONAL_AREAS,
  type EsAnyOfRule,
} from './constants/index.js'
import { addCalendarMonths, ageOn } from './dates.js'

const MS_PER_DAY = 86_400_000

export type EsQualStatus = 'Active' | 'Training' | 'Expired' | 'Not Approved' | 'Missing'

export interface EsQualification {
  achvId: number
  name: string
  functionalArea: string | null
  status: EsQualStatus
  statusRaw: string | null
  completed: Date | null
  expiration: Date | null
  daysTilExpiration: number | null
  isExpiringSoon: boolean
  isSkillsEvaluator: boolean
  originallyAccomplished: Date | null
  authDate: Date | null
}

function hasActiveAchievement(dataset: Dataset, capid: number, achvId: number): boolean {
  return (dataset.esAchievementsByCapid.get(capid) ?? []).some(
    a => a.achvId === achvId && a.status.toUpperCase() === 'ACTIVE',
  )
}

/**
 * How long a qualification has been held. Renewing one resets Completed, so the
 * original date is the better answer, but for a first qualification that date
 * can be when training began. Training is expected to finish within two years
 * (CAPR 60-3(I) 2-2a), so a gap longer than that is a renewal.
 */
function heldSince(achv: MbrAchievementRow): Date | null {
  const { originallyAccomplished: original, completed } = achv
  if (completed === null) return null
  return original !== null && addCalendarMonths(original, 24) < completed ? original : completed
}

/**
 * Skills Evaluator: an Active qualification held for 1+ year, plus an active
 * SET (124), in an allowed functional area, not on the no-evaluator list
 * (CAPR 60-3(I) 2-2a(1); v1 ServicesESDataService.html:18-80). ICUT (217) also
 * needs a communications duty, and there cadets may evaluate too (CAPR 100-1
 * 5.2.3); cadets evaluate nothing else here.
 */
export function checkSkillsEvaluator(
  dataset: Dataset,
  member: MemberRow,
  achv: MbrAchievementRow,
  functionalArea: string | null,
  asOf: Date,
): boolean {
  if (member.type.toUpperCase() === 'CADET' && achv.achvId !== ES_ACHIEVEMENT_IDS.ICUT) return false
  if (functionalArea === null || !ES_SKILLS_EVALUATOR_ALLOWED_FUNCTIONAL_AREAS.has(functionalArea)) {
    return false
  }
  if (ES_NO_SKILLS_EVALUATOR_IDS.has(achv.achvId)) return false
  if (achv.status.toUpperCase() !== 'ACTIVE') return false
  const since = heldSince(achv)
  if (since === null || addCalendarMonths(since, 12) > asOf) return false

  if (!hasActiveAchievement(dataset, member.capid, ES_ACHIEVEMENT_IDS.SET)) return false

  if (achv.achvId === ES_ACHIEVEMENT_IDS.ICUT) {
    const duties = [
      ...(dataset.dutiesByCapid.get(member.capid) ?? []),
      ...(dataset.cadetDutiesByCapid.get(member.capid) ?? []),
    ]
    const hasCommDuty = duties.some(d => COMMUNICATIONS_DUTY_POSITIONS.has(d.duty.toUpperCase().trim()))
    if (!hasCommDuty) return false
  }
  return true
}

export interface EsQualOptions {
  forDashboard?: boolean
  forCadet?: boolean
}

/**
 * A member's displayable ES qualifications
 * (v1 ServicesESDataService.html:83-308): excluded ids/areas dropped; expired
 * quals age off dashboards after 180 days and profiles after 730; Active quals
 * within 90 days of expiration flag isExpiringSoon; senior dashboards hide SET
 * always, Counterdrug when expired, GES/OPSEC when Active, and synthesize
 * Missing rows for absent GES/OPSEC; duplicates by name resolve
 * Training > Active > Not Approved > Expired, ties to the most recent
 * Completed.
 */
export function buildEsQualifications(
  dataset: Dataset,
  member: MemberRow,
  options: EsQualOptions,
  asOf: Date,
): EsQualification[] {
  const forDashboard = options.forDashboard ?? false
  const forCadet = options.forCadet ?? false
  const memberAchievements = dataset.esAchievementsByCapid.get(member.capid) ?? []

  const qualifications: EsQualification[] = []
  for (const achv of memberAchievements) {
    const achvDef = dataset.esAchievementById.get(achv.achvId)
    if (achvDef === undefined) continue
    const functionalArea = achvDef.functionalArea

    if (
      ES_EXCLUDED_ACHIEVEMENT_IDS.has(achv.achvId) ||
      (functionalArea !== null && ES_EXCLUDED_FUNCTIONAL_AREAS.has(functionalArea))
    ) {
      continue
    }

    const statusUpper = achv.status.toUpperCase()
    let status: EsQualStatus
    if (statusUpper === 'ACTIVE') status = 'Active'
    else if (statusUpper === 'TRAINING') status = 'Training'
    else if (statusUpper === 'EXPIRED') status = 'Expired'
    else status = 'Not Approved'

    let daysTilExpiration: number | null = null
    let isExpiringSoon = false

    // Expiration handling and dashboard filtering apply to senior views and
    // full profiles, not the cadet dashboard (v1 ServicesESDataService.html:135).
    if (!forCadet || !forDashboard) {
      if (achv.expiration !== null) {
        daysTilExpiration = Math.floor((achv.expiration.getTime() - asOf.getTime()) / MS_PER_DAY)
        if (status === 'Active' && daysTilExpiration <= 90 && daysTilExpiration >= 0) {
          isExpiringSoon = true
        }
        if (status === 'Expired') {
          const daysSinceExpiration = Math.abs(daysTilExpiration)
          if (forDashboard && daysSinceExpiration > 180) continue
          if (!forDashboard && daysSinceExpiration > 730) continue
        }
      }
      if (
        achv.expiration === null &&
        achv.achvId !== ES_DASHBOARD_SPECIAL.GES &&
        ES_NON_EXPIRING_EXCLUSIONS.has(achv.achvId)
      ) {
        continue
      }
      if (forDashboard && !forCadet) {
        if (achv.achvId === ES_DASHBOARD_SPECIAL.SE_TRAINING) continue
        if (achv.achvId === ES_DASHBOARD_SPECIAL.CD_COUNTERDRUG && status === 'Expired') continue
        if (
          (achv.achvId === ES_DASHBOARD_SPECIAL.GES || achv.achvId === ES_DASHBOARD_SPECIAL.OPSEC) &&
          status === 'Active'
        ) {
          continue
        }
      }
    }

    const isSkillsEvaluator = checkSkillsEvaluator(dataset, member, achv, functionalArea, asOf)

    qualifications.push({
      achvId: achv.achvId,
      name: achvDef.achv,
      functionalArea,
      status,
      statusRaw: achv.status,
      completed: achv.completed,
      expiration: achv.expiration,
      daysTilExpiration,
      isExpiringSoon,
      isSkillsEvaluator,
      originallyAccomplished: achv.originallyAccomplished,
      authDate: achv.authDate,
    })
  }

  let unique: EsQualification[]
  if (!forCadet || !forDashboard) {
    const priority: Record<EsQualStatus, number> = {
      Training: 1,
      Active: 2,
      'Not Approved': 3,
      Expired: 4,
      Missing: 999,
    }
    const byName = new Map<string, EsQualification>()
    for (const qual of qualifications) {
      const existing = byName.get(qual.name)
      if (existing === undefined) {
        byName.set(qual.name, qual)
        continue
      }
      const existingPriority = priority[existing.status]
      const currentPriority = priority[qual.status]
      if (currentPriority < existingPriority) {
        byName.set(qual.name, qual)
      } else if (currentPriority === existingPriority) {
        const existingTime = existing.completed?.getTime() ?? 0
        const currentTime = qual.completed?.getTime() ?? 0
        if (currentTime > existingTime) byName.set(qual.name, qual)
      }
    }
    unique = [...byName.values()]
  } else {
    unique = qualifications
  }

  if (forDashboard && !forCadet) {
    for (const specialId of [ES_DASHBOARD_SPECIAL.GES, ES_DASHBOARD_SPECIAL.OPSEC]) {
      if (memberAchievements.some(a => a.achvId === specialId)) continue
      const def = dataset.esAchievementById.get(specialId)
      if (def === undefined) continue
      unique.push({
        achvId: specialId,
        name: def.achv,
        functionalArea: def.functionalArea,
        status: 'Missing',
        statusRaw: null,
        completed: null,
        expiration: null,
        daysTilExpiration: null,
        isExpiringSoon: false,
        isSkillsEvaluator: false,
        originallyAccomplished: null,
        authDate: null,
      })
    }
  }

  const statusOrder: Record<EsQualStatus, number> = {
    Active: 1,
    Training: 2,
    Expired: 3,
    Missing: 4,
    'Not Approved': 5,
  }
  unique.sort((a, b) => {
    const statusDiff = statusOrder[a.status] - statusOrder[b.status]
    if (statusDiff !== 0) return statusDiff
    return a.name.localeCompare(b.name)
  })
  return unique
}

export interface EsPrereqNode {
  achvId: number
  name: string
  functionalArea: string | null
  prerequisites: EsPrereqNode[]
  /** Set when the node repeats an ancestor (cycle guard). */
  note?: string
  /**
   * Set when this is one of several alternatives: siblings with the same number
   * are joined by "or", and any one of them is enough.
   */
  anyOf?: number
}

const PREREQUISITE_APPROVAL = 'commander approval for prerequisites'

/** The step holding "Commander Approval for Prerequisites"; null when the SQTR has none. */
function prerequisiteApprovalStep(dataset: Dataset, achvId: number): number | null {
  const steps = (dataset.achvStepTasksByAchvId.get(achvId) ?? [])
    .filter(l => dataset.esTaskById.get(l.taskId)?.taskName.toLowerCase().includes(PREREQUISITE_APPROVAL))
    .map(l => l.stepId)
  return steps.length > 0 ? Math.min(...steps) : null
}

/**
 * The qualifications needed before training starts. AchvStepAchv also lists the
 * courses that come later, such as IS-100 and ICUT: prerequisites are the rows
 * up to the commander's approval of them (CAPR 60-3(I) 2-3a to c).
 */
function prerequisiteIds(dataset: Dataset, achvId: number): number[] {
  const approval = prerequisiteApprovalStep(dataset, achvId)
  const ignored = ES_IGNORED_PREREQUISITES.get(achvId) ?? []
  const ids = (dataset.achvStepAchvByAchvId.get(achvId) ?? [])
    .filter(l => (approval === null || l.stepId <= approval) && !ignored.includes(l.origAchvId))
    .map(l => l.origAchvId)
  return [...new Set(ids)]
}

function collectTransitivePrereqIds(node: EsPrereqNode): Set<number> {
  const ids = new Set<number>()
  for (const prereq of node.prerequisites) {
    ids.add(prereq.achvId)
    for (const id of collectTransitivePrereqIds(prereq)) ids.add(id)
  }
  return ids
}

/**
 * Prerequisite tree from AchvStepAchv, recursive with cycle detection, and
 * with direct prerequisites pruned when they already appear transitively
 * through another prerequisite (v1 ServicesESDataService.html:311-387). Rows
 * that are alternatives carry an anyOf number and are never pruned.
 */
export function buildEsPrerequisiteTree(
  dataset: Dataset,
  achvId: number,
  ancestry: readonly number[] = [],
): EsPrereqNode | null {
  const achvDef = dataset.esAchievementById.get(achvId)
  if (achvDef === undefined) return null

  if (ancestry.includes(achvId)) {
    return {
      achvId,
      name: achvDef.achv,
      functionalArea: achvDef.functionalArea,
      prerequisites: [],
      note: 'Already shown above',
    }
  }

  const newAncestry = [...ancestry, achvId]
  const rules = ES_ANY_OF_PREREQUISITES.get(achvId) ?? []
  const prereqs = prerequisiteIds(dataset, achvId)
    .map(id => {
      const node = buildEsPrerequisiteTree(dataset, id, newAncestry)
      const group = rules.findIndex(r => r.anyOf.includes(id))
      return node !== null && group >= 0 ? { ...node, anyOf: group } : node
    })
    .filter((n): n is EsPrereqNode => n !== null)

  const filteredPrereqs = prereqs.filter(prereq => {
    if (prereq.anyOf !== undefined) return true
    for (const other of prereqs) {
      if (other.achvId === prereq.achvId) continue
      if (collectTransitivePrereqIds(other).has(prereq.achvId)) return false
    }
    return true
  })

  return {
    achvId,
    name: achvDef.achv,
    functionalArea: achvDef.functionalArea,
    prerequisites: filteredPrereqs,
  }
}

/**
 * Senior "Level 1" for GES purposes: a legacy SeniorLevel LV1 with a real
 * Completed date, or an approved PL path credit on a path whose name contains
 * "Level 1" (v1 ServicesESDataService.html:560-583).
 */
function hasSeniorLevel1(dataset: Dataset, capid: number): boolean {
  const legacy = (dataset.seniorLevelsByCapid.get(capid) ?? []).some(
    sl => sl.lvl === 'LV1' && sl.completed !== null,
  )
  if (legacy) return true
  const level1Path = dataset.plPaths.find(p => p.pathName.includes('Level 1'))
  if (level1Path === undefined) return false
  return (dataset.pathCreditsByCapid.get(capid) ?? []).some(
    pc => pc.pathId === level1Path.pathId && pc.statusId === 8,
  )
}

/** A task counts when completed in PL credit (StatusID 8) or Active in ES MbrTasks. */
function hasCompletedTask(dataset: Dataset, capid: number, taskId: number): boolean {
  const plDone = (dataset.taskCreditsByCapid.get(capid) ?? []).some(
    tc => tc.taskId === taskId && tc.statusId === 8,
  )
  if (plDone) return true
  return (dataset.esTasksByCapid.get(capid) ?? []).some(
    t => t.taskId === taskId && (t.status ?? '').toUpperCase() === 'ACTIVE',
  )
}

export interface EsSpecialPrereqCheck {
  eligible: boolean
  missing: string[]
  satisfiedPrereqs: string[]
}

/**
 * Age gates plus the GES and UASMP special cases (v1
 * ServicesESDataService.html:500-672). No route calls this today: the member
 * screens use assessEsPrerequisites, which reads no date of birth.
 */
export function checkSpecialPrerequisites(
  dataset: Dataset,
  achvId: number,
  member: MemberRow,
  asOf: Date,
): EsSpecialPrereqCheck {
  const capid = member.capid
  const isCadet = member.type.toUpperCase() === 'CADET'
  const missing: string[] = []
  const satisfiedPrereqs: string[] = []

  const requiredAge = ES_AGE_REQUIREMENTS.get(achvId)
  if (requiredAge !== undefined) {
    const memberAge = member.dob !== null ? ageOn(member.dob, asOf) : null
    if (memberAge === null) {
      missing.push('Date of birth required for age verification')
    } else if (memberAge < requiredAge) {
      missing.push(`Age eligibility: ${requiredAge} years (member is ${memberAge} years old)`)
    } else {
      satisfiedPrereqs.push(`Age requirement: ${requiredAge}+ years`)
    }
  }

  const specialCase = ES_PREREQUISITE_SPECIAL_CASES.get(achvId)
  if (specialCase === undefined) {
    return { eligible: missing.length === 0, missing, satisfiedPrereqs }
  }

  for (const prereq of specialCase.specialPrereqs) {
    switch (prereq.type) {
      case 'OR': {
        const hasAny = prereq.options.some(id => hasActiveAchievement(dataset, capid, id))
        if (!hasAny) {
          const optionNames = prereq.options.map(
            id => dataset.esAchievementById.get(id)?.achv ?? String(id),
          )
          missing.push(`One of: ${optionNames.join(' OR ')}`)
        } else {
          satisfiedPrereqs.push('OR requirement')
        }
        break
      }
      case 'CONDITIONAL_MEMBER_TYPE': {
        // GES: senior members need E&T Level 1 (SeniorLevel/PL credit, not
        // MbrAchievements); cadets need an active Achievement 1 (Curry, 95).
        const hasRequired = isCadet
          ? hasActiveAchievement(dataset, capid, prereq.cadetAchvId)
          : hasSeniorLevel1(dataset, capid)
        if (!hasRequired) missing.push(isCadet ? 'Achievement 1 (Curry)' : 'Level 1')
        else satisfiedPrereqs.push(isCadet ? 'Achievement 1' : 'Level 1')
        break
      }
      case 'TASK': {
        const hasTask = hasCompletedTask(dataset, capid, prereq.taskId)
        const taskName = dataset.esTaskById.get(prereq.taskId)?.taskName ?? `Task ${prereq.taskId}`
        if (!hasTask) missing.push(taskName)
        else satisfiedPrereqs.push(taskName)
        break
      }
    }
  }

  return { eligible: missing.length === 0, missing, satisfiedPrereqs }
}

export interface EsEligibilityResult {
  eligible: boolean
  reasons: string[]
  prereqTree: EsPrereqNode | null
}

/**
 * Full eligibility: special prerequisites first, then the same direct
 * prerequisites assessEsPrerequisites checks.
 */
export function checkEsQualificationEligibility(
  dataset: Dataset,
  achvId: number,
  member: MemberRow,
  asOf: Date,
): EsEligibilityResult {
  const specialCheck = checkSpecialPrerequisites(dataset, achvId, member, asOf)
  if (!specialCheck.eligible) {
    return { eligible: false, reasons: specialCheck.missing, prereqTree: null }
  }
  const isCadet = member.type.toUpperCase() === 'CADET'
  const { eligible, reasons } = assessEsPrerequisites(dataset, achvId, member.capid, isCadet)
  return { eligible, reasons, prereqTree: buildEsPrerequisiteTree(dataset, achvId) }
}

export interface EsAchievementStepTask {
  taskId: number
  taskName: string
  functionalArea: string | null
  completed: boolean
  completedDate: Date | null
  expiration: Date | null
  status: string | null
}

export interface EsAchievementStep {
  stepId: number
  stepName: string
  tasks: EsAchievementStepTask[]
}

/** Standard ES qualification step names (v1 ServicesESDataService.html:394-405). */
const ES_STEP_NAMES: ReadonlyMap<number, string> = new Map([
  [1, 'Prerequisites'],
  [2, 'Commander Approval for Prerequisites'],
  [3, 'Familiarization and Preparatory Training'],
  [4, 'Commander Approval for F&P Training'],
  [5, 'Advanced Training'],
  [6, 'Additional Requirements'],
  [7, 'Exercise Participation'],
  [8, 'Continuing Education'],
  [9, 'Final Approval'],
  [10, 'Recertification'],
])

/**
 * Some SQTRs spread their prerequisites over two steps, which moves every later
 * step down by one. The approval step shows by how much.
 */
function esStepName(
  stepId: number,
  tasks: readonly EsAchievementStepTask[],
  approvalStep: number | null,
): string {
  const standard = ES_STEP_NAMES.get(
    approvalStep === null ? stepId : stepId < approvalStep ? 1 : stepId - (approvalStep - 2),
  )
  if (standard !== undefined) return standard
  const firstTaskName = tasks[0]?.taskName ?? ''
  if (firstTaskName.includes('Commander Approval')) return 'Commander Approval'
  if (firstTaskName.includes('Exercise Participation')) return 'Exercise Participation'
  if (firstTaskName.includes('Continuing Education')) return 'Continuing Education'
  if (firstTaskName.includes('Age Eligibility') || firstTaskName.includes('Age eligibility')) {
    return 'Prerequisites & Age Eligibility'
  }
  return `Step ${stepId}`
}

/**
 * Tasks required for an achievement grouped by step, with the member's
 * completion state (v1 ServicesESDataService.html:434-497; "completed" means
 * the MbrTasks row is ACTIVE).
 */
export function getEsAchievementTasks(
  dataset: Dataset,
  achvId: number,
  capid: number,
): EsAchievementStep[] {
  const links = dataset.achvStepTasksByAchvId.get(achvId) ?? []
  const memberTasks = dataset.esTasksByCapid.get(capid) ?? []

  const steps = new Map<number, EsAchievementStep>()
  for (const link of links) {
    const taskDef = dataset.esTaskById.get(link.taskId)
    if (taskDef === undefined) continue
    let step = steps.get(link.stepId)
    if (step === undefined) {
      step = { stepId: link.stepId, stepName: '', tasks: [] }
      steps.set(link.stepId, step)
    }
    const memberTask = memberTasks.find(mt => mt.taskId === link.taskId)
    step.tasks.push({
      taskId: link.taskId,
      taskName: taskDef.taskName,
      functionalArea: taskDef.functionalArea,
      completed: memberTask !== undefined && (memberTask.status ?? '').toUpperCase() === 'ACTIVE',
      completedDate: memberTask?.completed ?? null,
      expiration: memberTask?.expiration ?? null,
      status: memberTask?.status ?? null,
    })
  }

  const out = [...steps.values()]
  const approvalStep = prerequisiteApprovalStep(dataset, achvId)
  for (const step of out) step.stepName = esStepName(step.stepId, step.tasks, approvalStep)
  return out.sort((a, b) => a.stepId - b.stepId)
}

/** A prerequisite tree node annotated with whether the member holds it. */
export interface EsPrereqNodeStatus {
  achvId: number
  name: string
  functionalArea: string | null
  /**
   * The member holds this qualification (Active), with E&T Level 1 / cadet
   * Achievement 1 resolved through the E&T / Cadet programs rather than ES
   * MbrAchievements (see assessEsPrerequisites).
   */
  held: boolean
  prerequisites: EsPrereqNodeStatus[]
  /** Set when the node repeats an ancestor (cycle guard). */
  note?: string
  /** Index into EsPrereqAssessment.alternatives when any one of a set is enough. */
  anyOf?: number
}

/** One "any of these" prerequisite and how the member stands on it. */
export interface EsAlternativeStatus {
  options: { achvId: number; name: string; held: boolean }[]
  satisfied: boolean
  /** False when having held it once is enough ("need not be current"). */
  mustBeCurrent: boolean
  /** 'inferred' means no publication states it outright: say so on screen. */
  basis: EsAnyOfRule['basis']
  source: string
}

export interface EsPrereqAssessment {
  /** The target achievement's prerequisites, held-annotated and recursive. */
  prerequisites: EsPrereqNodeStatus[]
  /** Every direct prerequisite is met (achievement-based only; no age check). */
  eligible: boolean
  /** The direct prerequisites the member does not yet meet, alternatives as one line. */
  reasons: string[]
  alternatives: EsAlternativeStatus[]
}

/**
 * Achievement-based prerequisite assessment for the member profile skill tree.
 * Annotates buildEsPrerequisiteTree with whether the member holds each node,
 * and derives a hedged eligibility from the DIRECT prerequisites only.
 *
 * Alternatives count as one prerequisite (ES_ANY_OF_PREREQUISITES), and some
 * are satisfied by a qualification that has since expired.
 *
 * It deliberately does NOT evaluate ages (ES_AGE_REQUIREMENTS): no age pass or
 * fail is asserted here and no date of birth is read. E&T Level 1 (96) and
 * cadet Achievement 1 / Curry (95) are honored through the E&T / Cadet
 * programs (SeniorLevel or an approved PL "Level 1" path credit, or an Active
 * Curry for cadets) rather than being reported missing from ES records.
 */
export function assessEsPrerequisites(
  dataset: Dataset,
  achvId: number,
  capid: number,
  isCadet: boolean,
): EsPrereqAssessment {
  const tree = buildEsPrerequisiteTree(dataset, achvId)
  if (tree === null) return { prerequisites: [], eligible: true, reasons: [], alternatives: [] }

  const level1Held = isCadet
    ? hasActiveAchievement(dataset, capid, 95)
    : hasSeniorLevel1(dataset, capid)
  const isHeld = (id: number): boolean =>
    id === 95 || id === 96 ? level1Held : hasActiveAchievement(dataset, capid, id)
  /** Qualified now or once. A trainee's row carries dates too, so status decides. */
  const onceHeld = (id: number): boolean =>
    (dataset.esAchievementsByCapid.get(capid) ?? []).some(
      a => a.achvId === id && ['ACTIVE', 'EXPIRED'].includes(a.status.toUpperCase()),
    )
  const nameOf = (id: number): string => dataset.esAchievementById.get(id)?.achv.trim() ?? `ES ${id}`

  const annotate = (node: EsPrereqNode): EsPrereqNodeStatus => ({
    achvId: node.achvId,
    name: node.name,
    functionalArea: node.functionalArea,
    held: isHeld(node.achvId),
    prerequisites: node.prerequisites.map(annotate),
    ...(node.note !== undefined ? { note: node.note } : {}),
    ...(node.anyOf !== undefined ? { anyOf: node.anyOf } : {}),
  })

  const rules = ES_ANY_OF_PREREQUISITES.get(achvId) ?? []
  const missing = prerequisiteIds(dataset, achvId).filter(
    id =>
      id !== achvId &&
      dataset.esAchievementById.has(id) &&
      !rules.some(r => r.anyOf.includes(id)) &&
      !isHeld(id),
  )
  // Name only the furthest ones: Mission Scanner missing already says GES is.
  const reasons = missing
    .filter(
      id =>
        !missing.some(other => {
          const node = other === id ? null : buildEsPrerequisiteTree(dataset, other)
          return node !== null && collectTransitivePrereqIds(node).has(id)
        }),
    )
    .map(nameOf)

  const alternatives = rules.map((rule): EsAlternativeStatus => {
    const counts = (id: number): boolean => (rule.mustBeCurrent ? isHeld(id) : onceHeld(id))
    const alsoHeld = (id: number): boolean => rule.alsoOnceHeld?.[id]?.some(onceHeld) ?? true
    const held = rule.anyOf.filter(counts)
    const satisfied = held.some(alsoHeld)
    if (held.length === 0) {
      const names = rule.anyOf.map(nameOf).join(' or ')
      reasons.push(rule.mustBeCurrent ? names : `${names} (need not be current)`)
    } else if (!satisfied) {
      const also = [...new Set(held.flatMap(id => rule.alsoOnceHeld?.[id] ?? []))]
      reasons.push(`Once qualified as ${also.map(nameOf).join(' or ')} (need not be current)`)
    }
    return {
      options: rule.anyOf.map(id => ({ achvId: id, name: nameOf(id), held: counts(id) })),
      satisfied,
      mustBeCurrent: rule.mustBeCurrent,
      basis: rule.basis,
      source: rule.source,
    }
  })

  return {
    prerequisites: tree.prerequisites.map(annotate),
    eligible: reasons.length === 0,
    reasons,
    alternatives,
  }
}
