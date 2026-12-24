/**
 * Corrections to the mechanically extracted v1 constants.
 *
 * v1-constants.json stays exactly what v1 shipped, so the two can always be
 * compared. Everything the 23 December 2026 audits found wrong or out of date
 * is corrected here, one entry at a time, each with its source. The typed
 * constant modules apply these on top of the extraction. The plain-English
 * version of these rules is docs/rules/RULES.md.
 *
 * "Extract" below means the CAPWATCH extract of 29 August 2026: evidence from
 * how eServices actually records credit, never from a publication.
 */

// --- Cadet promotions ---

/** Requirement keys v1 did not have. */
export const ADDED_REQUIREMENT_KEYS = ['cadetWelcomeCourse', 'cadetProtection'] as const

interface RequirementChange {
  add?: readonly string[]
  remove?: readonly string[]
}

/** CadetAchvID -> changes to the extracted requirement list. */
export const CADET_REQUIREMENT_CHANGES: Readonly<Record<number, RequirementChange>> = {
  // The Cadet Welcome Course is its own requirement, not part of the leadership test (CAPR 60-1 5.5.1).
  1: { add: ['cadetWelcomeCourse'] },
  // Achievements 10 and 11 each have a Journey of Flight test (CAPVA 60-100, May 2025; CAPR 60-1 5.3.2).
  12: { add: ['aerospaceTest'] },
  13: { add: ['aerospaceTest'] },
  // Eaker has a speech and an essay and no leadership exam (CAPR 60-1 Table 5.1, 5.4.3).
  20: { remove: ['leadershipTest'] },
  // Spaatz is four exams with unit and wing approval (CAPR 60-1 5.8.1, 5.8.5). eServices lists no
  // oath, uniform or expectations task on its path, and no approved Spaatz cadet in the extract has one.
  21: { remove: ['leadershipExpectations', 'uniformWear', 'activeParticipation', 'cadetOath'] },
}

/** Labels: the test is the CPFT and the standard is the Healthy Fitness Zone (CAPR 60-1 5.4.5). */
export const CADET_LABEL_CHANGES = {
  physicalFitness: {
    early: 'Physical Fitness (CPFT attempted within 180 days)',
    standard: 'Physical Fitness (HFZ attained within 180 days)',
  },
  cadetWelcomeCourse: 'Cadet Welcome Course',
  cadetProtection: 'Cadet Protection training (required from age 18)',
  // ROTC, service academies and approved programs also count (CAPR 60-1 5.5.3).
  cls: 'Leadership Academy (COS, RCLS or approved equivalent)',
} as const

/** Task 325 moves out of the Achievement 1 leadership test (CAPR 60-1 5.5.1). */
export const CADET_WELCOME_COURSE_TASK = 325
export const LEADERSHIP_MODULE_TASK_CHANGES: Readonly<Record<number, readonly number[]>> = {
  1: [326],
}

/**
 * CadetAchvID -> the Learn to Lead chapter test task. Either the Cadet
 * Interactive module or the chapter test satisfies Achievements 1 to 11
 * (CAPR 60-1 5.4.1). Pairs are the eServices path groups. Chapter tests taken
 * since 2022 appear only as these tasks, never in the old LeadLab columns.
 */
export const LEADERSHIP_CHAPTER_TEST_TASKS: ReadonlyMap<number, number> = new Map([
  [1, 327], [2, 332], [3, 343], [5, 351], [6, 356], [7, 361], [8, 366], [9, 371],
  [11, 383], [12, 403], [13, 409],
])

/**
 * Journey of Flight Test 2 is Achievement 10 and Test 3 is Achievement 11
 * (CAPVA 60-100). Every approval since June 2025 in the extract has that pairing.
 */
export const AEROSPACE_MODULE_TASK_CHANGES: Readonly<Record<number, readonly number[]>> = {
  12: [395],
  13: [396],
}

/**
 * Aerospace tests in program order. eServices accepts any one test from the
 * family for each achievement, so a cadet who took them out of order before the
 * May 2025 chart is still whole: enough different tests done counts.
 */
export const AEROSPACE_FAMILIES: readonly { achievements: readonly number[]; tasks: readonly number[] }[] = [
  { achievements: [2, 3, 5, 6, 7, 8, 9], tasks: [334, 335, 336, 337, 338, 339, 375] },
  { achievements: [11, 12, 13, 17, 18, 19], tasks: [394, 395, 396, 397, 398, 399] },
]

/** Staff duty analysis papers: one per achievement, no type repeated (CAPR 60-1 5.4.4.2). */
export const SDA_WRITING_ORDER: readonly number[] = [11, 12, 13, 15, 16, 17, 18, 19]
export const SDA_WRITING_TYPES: Readonly<Record<string, number>> = {
  RESUME: 384,
  'BACKGROUND PAPER': 385,
  'ADVOCACY PAPER': 386,
  'OPERATIONS PLAN': 387,
  BUDGET: 388,
  'MEDIA PACKAGE': 389,
  'AFTER ACTION REVIEW': 390,
  'PERSONAL LEADERSHIP PLAN': 391,
}

export interface DrillPassMark {
  pass: number
  outOf: number
  /** Pass mark on the edition in use before September 2024, where the test was scored differently. */
  earlierPass?: number
}

/**
 * Drill test pass marks, raw score (CAPP 60-34, Sep 2024). The two earlier
 * marks are the lowest scores on approved records in the extract; those tests
 * were scored out of a different total.
 */
export const DRILL_PASS_MARKS: ReadonlyMap<number, DrillPassMark> = new Map<number, DrillPassMark>([
  [1, { pass: 11, outOf: 15 }],
  [2, { pass: 11, outOf: 15 }],
  [3, { pass: 9, outOf: 12, earlierPass: 8 }],
  [4, { pass: 16, outOf: 20 }],
  [5, { pass: 4, outOf: 5 }],
  [6, { pass: 16, outOf: 21 }],
  [7, { pass: 4, outOf: 5 }],
  [8, { pass: 16, outOf: 20 }],
  [9, { pass: 13, outOf: 17, earlierPass: 7 }],
])
export const DRILL_EDITION_DATE = new Date(Date.UTC(2024, 8, 1))

/** Achievement 1 and the Spaatz Award have no wait (CAPR 60-1 5.6.2.1, 5.6.2.2). */
export const NO_WAIT_ACHIEVEMENTS: readonly number[] = [1, 21]
/** JROTC, ROTC and service academy cadets: 28 days, waiver task 324 (CAPR 60-1 5.6.2.3). */
export const ACCELERATED_WAIVER_TASK = 324
export const ACCELERATED_TIME_IN_GRADE_DAYS = 28

export type HonorCreditPart = 'leadershipModule' | 'leadershipTest' | 'aerospaceModule' | 'aerospaceTest'
/**
 * What honor credit takes in each part of the program: every written test and
 * every interactive module the achievement has (CAPR 60-1 5.4.1.4). Learn to
 * Lead volume 4 and Journey of Flight have no interactive version (5.4.1.2),
 * and Phase IV has no honor credit.
 */
export function honorCreditParts(achievementId: number): readonly HonorCreditPart[] | null {
  if (achievementId === 1) return ['leadershipModule', 'leadershipTest']
  if (achievementId <= 9) return ['leadershipModule', 'leadershipTest', 'aerospaceModule', 'aerospaceTest']
  if (achievementId <= 13) return ['leadershipModule', 'leadershipTest', 'aerospaceTest']
  return null
}

// --- Emergency Services ---

/** Ops Quals has a "Skills Evaluator: UASMP" task (1484), so UASMP can have evaluators. */
export const ES_EVALUATOR_ALLOWED_AFTER_ALL: readonly number[] = [257]

/** No age task or published minimum exists for Planning Section Chief (Ops Quals SQTR; MBS, Apr 2005). */
export const ES_AGE_REQUIREMENTS_DROPPED: readonly number[] = [64]

/** The GES exam is the CAPT 116 questionnaire, task 130, not the retired ICS 100 part, task 131. */
export const ES_TASK_CORRECTIONS: Readonly<Record<number, number>> = { 131: 130 }
/** GES also needs OPSEC training (CAPR 60-3(I) 2-3e). */
export const ES_GES_EXTRA_ACHIEVEMENTS: readonly number[] = [169]

export interface EsAnyOfRule {
  /** Any one of these satisfies the prerequisite. */
  anyOf: readonly number[]
  /** False when the publication says the qualification "need not be current". */
  mustBeCurrent: boolean
  /**
   * PSC only: having held one of these at some time is also needed, depending
   * on which option the member uses. It need not be current.
   */
  alsoOnceHeld?: Readonly<Record<number, readonly number[]>>
  basis: 'published' | 'inferred'
  source: string
}

/**
 * CAPWATCH lists either/or prerequisites as separate rows with no marker, which
 * reads as "all of them". AchvID -> the rows that are alternatives.
 */
export const ES_ANY_OF_PREREQUISITES: ReadonlyMap<number, readonly EsAnyOfRule[]> = new Map([
  [67, [{ anyOf: [57, 81], mustBeCurrent: false, basis: 'published', source: 'Mission Base Staff Task Guide, AOBD SQTR (Apr 2005)' }]],
  [68, [{ anyOf: [69, 71], mustBeCurrent: false, basis: 'published', source: 'Ops Quals GBD worksheet (2017)' }]],
  [64, [{
    anyOf: [67, 68],
    mustBeCurrent: true,
    alsoOnceHeld: { 67: [70, 126, 127, 69, 71], 68: [55] },
    basis: 'published',
    source: 'Mission Base Staff Task Guide, PSC SQTR (Apr 2005)',
  }]],
  [65, [{ anyOf: [75, 80], mustBeCurrent: true, basis: 'published', source: 'Wisconsin Wing prerequisite sheet (2020)' }]],
  [251, [{ anyOf: [70, 71, 76, 80], mustBeCurrent: true, basis: 'published', source: 'NESA DAART fact sheet (Apr 2020)' }]],
  [252, [{ anyOf: [55, 70, 71], mustBeCurrent: true, basis: 'published', source: 'NESA DAART fact sheet (Apr 2020)' }]],
  [189, [{ anyOf: [61, 125, 128], mustBeCurrent: true, basis: 'inferred', source: 'Reading of the catalog: any incident commander level' }]],
  [279, [{ anyOf: [57, 81], mustBeCurrent: true, basis: 'inferred', source: 'Reading of the catalog, by analogy with AOBD' }]],
] as [number, readonly EsAnyOfRule[]][])

/**
 * Catalog rows that are not prerequisites a member record can show. VFR Pilot
 * takes an FAA medical or BasicMed (CAPR 70-1 para 4), and CAPWATCH lists two
 * of the possible medicals as if both were needed.
 */
export const ES_IGNORED_PREREQUISITES: ReadonlyMap<number, readonly number[]> = new Map([[44, [246, 247]]])

// --- Senior members ---

/** Diversity modules left the program (CAPR 40-1 ICL 26-07, 11 May 2026). */
export const LEVEL2_TASKS_REMOVED: readonly number[] = [37]

/**
 * Duty titles v1 did not map, from CAPP 30-1 (8 Oct 2026) and the titles
 * CAPWATCH uses. Where two tracks fit the duty, either one counts.
 */
export const DUTY_TRACK_ADDITIONS: Readonly<Record<string, readonly string[]>> = {
  'DIRECTOR OF RECRUITING': ['RECRUITING AND RETENTION'],
  'DIRECTOR OF RETENTION': ['RECRUITING AND RETENTION'],
  'INFORMATION TECHNOLOGY OFFICER': ['INFORMATION TECHNOLOGY'],
  'DIRECTOR OF IT': ['INFORMATION TECHNOLOGY'],
  'WEB SECURITY ADMINISTRATOR': ['INFORMATION TECHNOLOGY'],
  'INTERNAL AEROSPACE EDUCATION OFFICER': ['AEROSPACE'],
  'EXTERNAL AEROSPACE EDUCATION OFFICER': ['AEROSPACE'],
  'CADET PROGRAMS OFFICER': ['CADET PROGRAMS'],
  'CADET PROGRAMS DEVELOPMENT OFFICER': ['CADET PROGRAMS'],
  'CADET FITNESS EDUCATION OFFICER': ['CADET PROGRAMS'],
  'CADET EDUCATION LEADERSHIP OFFICER': ['CADET PROGRAMS'],
  'DISASTER RELIEF OFFICER': ['EMERGENCY SERVICES'],
  'COUNTERDRUG OFFICER': ['OPERATIONS', 'EMERGENCY SERVICES'],
  'AIRCRAFT MAINTENANCE OFFICER': ['LOGISTICS'],
  'COMMUNICATIONS TRAINING OFFICER': ['COMMUNICATIONS'],
  'PLANS AND PROGRAMS OFFICER': ['PLANS AND PROGRAMS'],
  'SENIOR ENLISTED LEADER': ['COMMAND'],
  // Tracks still on members' records from before these duties moved.
  'DRUG DEMAND REDUCTION OFFICER': ['CADET PROGRAMS', 'DRUG DEMAND REDUCTION'],
  'TRANSPORTATION OFFICER': ['LOGISTICS', 'TRANSPORTATION'],
}

/** Command track enrollment needs Level III first (CAPP 40-35, 29 Jun 2026). */
export const COMMAND_TRACK_MIN_LEVEL = 3
