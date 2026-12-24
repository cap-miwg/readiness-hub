import { describe, expect, it } from 'vitest'
import {
  checkHonorCredit,
  currentPhaseOf,
  getAchievementRequirements,
  processCadet,
  publicAchievementNumber,
  requiredTimeInGradeDays,
  type ProcessedCadet,
} from '../src/domain/cadet.js'
import { deriveCadetState, ageMilestoneWithin } from '../src/domain/timeSensitive.js'
import { addCalendarDays, ageOn, addCalendarMonths, calendarDaysBetween, wholeMonthsBetween } from '../src/domain/dates.js'
import type { DatasetInput, MemberRow } from '../src/domain/dataset.js'
import {
  ACHIEVEMENT_AEROSPACE_MODULE_TASKS,
  ACHIEVEMENT_LEADERSHIP_MODULE_TASKS,
  CADET_CHARACTER_FORUM_TASKS,
  CADET_DRILL_TASKS,
  CADET_SDA_PRESENTATION_TASKS,
  CADET_SDA_SERVICE_TASKS,
  MILESTONE_EXAM_TASKS as EXAM,
} from '../src/domain/constants/cadetConstants.js'
import { ASOF, achvRow, cadet, dataset, daysAgo, task, yearsAgo } from './rulesFixtures.js'

// config.ts validates env at import time; satisfy it before loading compute.
process.env.SESSION_SECRET ??= 'vitest-only-session-secret-0123456789'
const { buildCadetStateFacts } = await import('../src/domain/compute.js')

const C = 900001

/**
 * A cadet with everything up to `held` approved, the last one `sinceDays` ago,
 * and whatever tasks are listed toward the next step. Fitness is current.
 */
function standing(
  held: number,
  tasks: readonly number[],
  opts: { sinceDays?: number; member?: Partial<MemberRow>; more?: (i: DatasetInput) => void } = {},
): ProcessedCadet {
  const m = cadet(C, opts.member)
  const ds = dataset(i => {
    i.members = [m]
    for (let id = 1; id <= held; id++) {
      const on = daysAgo((opts.sinceDays ?? 100) + (held - id) * 70)
      i.cadetAchvAprs.push({ capid: C, cadetAchvId: id, status: 'APR', awardNo: null, dateMod: on, dateCreated: on })
    }
    i.cadetHfz.push({
      hfzId: 1, capid: C, dateTaken: daysAgo(20), orgid: null, isPassed: true, pacerRun: null, pacerRunPassed: null,
      mileRun: null, mileRunPassed: null, curlUp: null, curlUpPassed: null, pushUp: null, pushUpPassed: null,
      sitAndReach: null, sitAndReachPassed: null,
    })
    for (const t of tasks) i.plMemberTaskCredit.push(task(C, t))
    opts.more?.(i)
  })
  return processCadet(ds, m, ASOF)
}

const req = (c: ProcessedCadet, key: string) => c.nextRequirements?.requirements.find(r => r.key === key)
const stateLater = (c: ProcessedCadet, asOf: Date = ASOF) => deriveCadetState(buildCadetStateFacts(c), asOf)
const lead = (id: number) => ACHIEVEMENT_LEADERSHIP_MODULE_TASKS.get(id)![0]!
const aero = (id: number) => ACHIEVEMENT_AEROSPACE_MODULE_TASKS.get(id)![0]!

describe('READY: what the cadet controls plus time in grade', () => {
  const ach2 = [331, 334, 333, 340]

  it('does not wait for what leaders confirm, and reports it beside the verdict', () => {
    const c = standing(1, ach2)
    expect(c.promotion.state).toBe('READY')
    expect(c.nextRequirements?.leaderConfirmations.map(l => [l.key, l.recorded])).toEqual([
      ['leadershipExpectations', false],
      ['uniformWear', false],
      ['activeParticipation', false],
      ['cadetOath', false],
      ['fitnessActivity', null], // eServices has no task for it (CAPR 60-1 5.4.5.3)
    ])
    expect(req(c, 'cadetOath')?.owner).toBe('leader')
    expect(req(c, 'leadershipTest')?.owner).toBe('cadet')
  })

  it('leadership feedback at a milestone is a confirmation, not a gate', () => {
    const c = standing(3, [EXAM.wrightBrothersLeadershipExam, 348])
    expect(c.promotion.state).toBe('READY')
    expect(c.nextRequirements?.leaderConfirmations.some(l => l.key === 'leadershipFeedback' && l.recorded === false)).toBe(true)
  })

  it('lists what the cadet can still do ahead of leader items', () => {
    const c = standing(1, [331, 334, 333])
    expect(c.nextRequirements?.pending[0]?.key).toBe('characterDevelopment')
  })
})

describe('time in grade (CAPR 60-1 5.6.2)', () => {
  it('Achievement 1 has no wait, live and re-derived from stored facts', () => {
    const c = standing(0, [325, 326, 328, 329], { member: { joined: daysAgo(3) } })
    expect(c.timeInGrade.requiredDays).toBe(0)
    expect(c.promotion.state).toBe('READY')
    expect(buildCadetStateFacts(c).noWait).toBe(true)
    expect(stateLater(c)).toBe('READY')
  })

  it('Spaatz has no wait after Eaker, and only the four exams gate it (5.8.1, 5.8.5)', () => {
    const exams = [EXAM.spaatzLeadershipExam, EXAM.spaatzJOFExam, EXAM.spaatzEssay, EXAM.spaatzCFA]
    const c = standing(20, exams, { sinceDays: 1 })
    expect(c.nextAchievement).toBe(21)
    expect(c.promotion.state).toBe('READY')
    expect(stateLater(c)).toBe('READY')
    expect(c.nextRequirements?.requirements.filter(r => r.owner === 'leader')).toEqual([])
    expect(c.nextRequirements?.leaderConfirmations).toEqual([expect.objectContaining({ key: 'spaatzApproval', recorded: null })])
    expect(standing(20, exams.slice(0, 3), { sinceDays: 1 }).promotion.state).not.toBe('READY')
  })

  it('every other step waits 56 days', () => {
    expect(standing(1, [331, 334, 333, 340], { sinceDays: 55 }).promotion).toEqual({ state: 'TIME_PENDING', message: '1 days until eligible' })
    expect(standing(1, [331, 334, 333, 340], { sinceDays: 56 }).promotion.state).toBe('READY')
  })

  it('an accelerated waiver makes it 28 days, in the phase it was given for (5.6.2.3)', () => {
    const waiver = (days: number) => (i: DatasetInput) => i.plMemberTaskCredit.push(task(C, 324, daysAgo(days)))
    const c = standing(1, [331, 334, 333, 340], { sinceDays: 30, more: waiver(60) })
    expect(c.timeInGrade.requiredDays).toBe(28)
    expect(c.promotion.state).toBe('READY')
    expect(stateLater(c)).toBe('READY')
    // Phase II began when Wright Brothers was approved 30 days ago; a waiver from Phase I does not carry over.
    const phase2 = [350, 336, 352, 353]
    const earlier = standing(4, phase2, { sinceDays: 30, more: waiver(200) })
    expect(earlier.promotion.state).toBe('TIME_PENDING')
    expect(req(earlier, 'timeInGrade')?.value).toContain('from an earlier phase is on record')
    expect(standing(4, phase2, { sinceDays: 30, more: waiver(10) }).promotion.state).toBe('READY')
  })

  it('settles the wait for the achievement asked about', () => {
    const ds = dataset(i => { i.members = [cadet(C)] })
    expect([1, 2, 21].map(id => requiredTimeInGradeDays(ds, C, id))).toEqual([0, 56, 0])
  })
})

describe('fitness credit window (CAPR 60-1 5.4.5.4)', () => {
  it('counts all of the 180th day and none of the 181st, whatever the hour', () => {
    const taken = new Date(2026, 5, 26)
    expect(calendarDaysBetween(taken, new Date(2026, 11, 23, 23, 30))).toBe(180)
    expect(calendarDaysBetween(taken, new Date(2026, 11, 24, 0, 5))).toBe(181)
    const day = (x: Date) => `${x.getMonth() + 1}/${x.getDate()}`
    // 180 days for fitness and 56 for time in grade, both across the November clock change.
    expect([day(addCalendarDays(taken, 180)), day(addCalendarDays(new Date(2026, 9, 1), 56))]).toEqual(['12/23', '11/26'])
    // Across a daylight saving change, and from a UTC-midnight date.
    expect(calendarDaysBetween(new Date(Date.UTC(2026, 9, 25)), new Date(2026, 10, 8, 12))).toBe(14)
  })
})

describe('academic requirements', () => {
  it('Cadet Welcome Course is separate from the leadership test (5.5.1)', () => {
    const c = standing(0, [327, 328, 329])
    expect(req(c, 'leadershipTest')?.completed).toBe(true)
    expect(req(c, 'cadetWelcomeCourse')?.completed).toBe(false)
    expect(c.promotion.state).not.toBe('READY')
  })

  it('either the interactive module or the chapter test passes leadership (5.4.1)', () => {
    for (const t of [331, 332]) {
      expect(standing(1, [t, 334, 333, 340]).promotion.state, `task ${t}`).toBe('READY')
    }
  })

  it('Achievements 10 and 11 need their Journey of Flight test (CAPVA 60-100)', () => {
    const work = (id: number) => [lead(id), CADET_SDA_SERVICE_TASKS.get(id)!, CADET_SDA_PRESENTATION_TASKS.get(id)!, CADET_CHARACTER_FORUM_TASKS.get(id)!]
    for (const [id, test, papers] of [[12, 395, [384, 385]], [13, 396, [384, 385, 386]]] as const) {
      const without = standing(id - 1, [...work(id), ...papers])
      expect(req(without, 'aerospaceTest')?.completed, `achievement ${id}`).toBe(false)
      expect(without.promotion.state).not.toBe('READY')
      expect(standing(id - 1, [...work(id), ...papers, test]).promotion.state).toBe('READY')
    }
  })

  it('aerospace taken out of order still counts, one test per achievement', () => {
    // Achievement 4 is the third with an aerospace test: modules 1, 2 and 7 are three tests.
    expect(req(standing(4, [334, 335, 375]), 'aerospaceTest')?.completed).toBe(true)
    expect(req(standing(4, [334, 335]), 'aerospaceTest')?.completed).toBe(false)
  })

  it('each staff duty paper needs its own document type (5.4.4.2)', () => {
    expect(req(standing(10, [384]), 'sdaWriting')?.completed).toBe(true)
    const c = standing(11, [384])
    expect(req(c, 'sdaWriting')).toMatchObject({ completed: false, value: '1 of 2 different papers on record' })
    expect(req(standing(11, [384, 390]), 'sdaWriting')?.completed).toBe(true)
    // An old record names its paper; the same type twice is still one.
    const legacy = (name: string) => (i: DatasetInput) =>
      i.cadetAchv.push(achvRow(C, 11, { technicalWritingAssignment: name, technicalWritingAssignmentDate: yearsAgo(6) }))
    expect(req(standing(11, [384], { more: legacy('Resume') }), 'sdaWriting')?.completed).toBe(false)
    expect(req(standing(11, [384], { more: legacy('Budget') }), 'sdaWriting')?.completed).toBe(true)
  })

  it('Eaker has no leadership test (Table 5.1, 5.4.3)', () => {
    const c = standing(19, [EXAM.eakerSpeech, EXAM.eakerEssay, EXAM.cls])
    expect(req(c, 'leadershipTest')).toBeUndefined()
    expect(c.promotion.state).toBe('READY')
  })

  it('drill needs the pass mark for that test (CAPP 60-34)', () => {
    const drill = (id: number, score: string, on: Date) => (i: DatasetInput) =>
      i.cadetAchv.push(achvRow(C, id, { drillDate: on, drillScore: score }))
    const done = (held: number, score: string, on = daysAgo(10)) =>
      req(standing(held, [], { more: drill(held + 1, score, on) }), 'drillTest')
    expect(done(1, '10')).toMatchObject({ completed: false, value: expect.stringContaining('needs 11') })
    expect(done(1, '11')?.completed).toBe(true)
    expect(done(8, '12')?.completed).toBe(false)
    expect(done(8, '13')?.completed).toBe(true)
    // The earlier Achievement 8 test was out of 10.
    expect(done(8, '7', new Date(2021, 3, 1))?.completed).toBe(true)
    // eServices already credited it: the task wins.
    expect(req(standing(1, [CADET_DRILL_TASKS.get(2)!], { more: drill(2, '1', daysAgo(10)) }), 'drillTest')?.completed).toBe(true)
  })
})

describe('Cadet Protection from age 18 (CAPR 60-2 3.2.3)', () => {
  const work = [331, 334, 333, 340]
  const course = (name: string, on: Date) => (i: DatasetInput) =>
    i.training.push({ capid: C, typeCrs: name, howComplete: null, crsId: null, completed: on })

  it('blocks READY at 18 without current training, and is not asked at 17', () => {
    const seventeen = standing(1, work, { member: { dob: daysAgo(18 * 365) } })
    expect(req(seventeen, 'cadetProtection')).toBeUndefined()
    expect(seventeen.promotion.state).toBe('READY')
    const adult = { member: { dob: yearsAgo(18) } }
    expect(standing(1, work, adult).promotion.state).not.toBe('READY')
    expect(standing(1, work, { ...adult, more: course('Cadet Protection - Cadet Course', daysAgo(400)) }).promotion.state).not.toBe('READY')
  })

  it('counts it while current, and drops out of READY once it lapses', () => {
    const c = standing(1, work, { member: { dob: yearsAgo(19) }, more: course('Cadet Protection - Cadet Course', daysAgo(300)) })
    expect(c.promotion.state).toBe('READY')
    const hfzStillGood = new Date(ASOF.getFullYear(), ASOF.getMonth(), ASOF.getDate() + 65)
    expect(stateLater(c, hfzStillGood)).toBe('READY')
    expect(stateLater(c, new Date(ASOF.getFullYear(), ASOF.getMonth(), ASOF.getDate() + 67))).not.toBe('READY')
  })
})

describe('honor credit by phase (CAPR 60-1 5.4.1.4)', () => {
  const credit = (id: number, tasks: number[]) =>
    checkHonorCredit(dataset(i => { i.members = [cadet(C)]; i.plMemberTaskCredit = tasks.map(t => task(C, t)) }), C, id)

  it('Achievement 1 takes the module and the chapter test, with no aerospace', () => {
    expect(credit(1, [326])).toMatchObject({ earned: false, legacyDetails: { aerospaceModule: null } })
    expect(credit(1, [326, 327]).earned).toBe(true)
  })

  it('Phase III takes module, chapter test and Journey of Flight', () => {
    expect(credit(11, [382, 383]).earned).toBe(false)
    expect(credit(11, [382, 383, 394])).toMatchObject({ earned: true, legacyDetails: { aerospaceModule: null } })
  })

  it('Phase II still needs both aerospace halves', () => {
    expect(credit(5, [350, 351, 336]).earned).toBe(false)
  })

  it('is not available in Phase IV', () => {
    expect(credit(15, [416])).toMatchObject({ earned: false, reason: 'Not available in Phase IV' })
  })
})

describe('names, numbers and phases', () => {
  it('milestones have no number', () => {
    expect([4, 10, 14, 20, 21].map(publicAchievementNumber)).toEqual([null, null, null, null, null])
    expect([5, 12, 19].map(publicAchievementNumber)).toEqual([4, 10, 16])
  })

  it('the phase is the one being worked, 1 to 4 (5.1)', () => {
    expect(standing(4, []).phase).toBe(2) // a C/SSgt is in Phase II
    expect([1, 4, 5, 10, 11, 15, 20, 21, null].map(currentPhaseOf)).toEqual([1, 1, 2, 2, 3, 4, 4, 4, 4])
  })

  it('fitness credit is not tracked toward Spaatz (5.8.5.2)', () => {
    expect(standing(20, []).hfz).toBeNull()
    expect(standing(20, []).hfzValidUntil).toBeNull()
  })

  it('a lapsed fitness test mentions extensions and medical categories (5.4.5.5)', () => {
    const c = standing(4, [])
    const ds = dataset(i => {
      i.members = [cadet(C)]
      i.cadetHfz.push({ ...({} as never), hfzId: 1, capid: C, dateTaken: daysAgo(200), orgid: null, isPassed: true } as never)
    })
    const fit = getAchievementRequirements(ds, C, 5, c.timeInGrade, ASOF).requirements.find(r => r.key === 'physicalFitness')
    expect(fit).toMatchObject({ completed: false, value: expect.stringContaining('unless extended or medically exempt') })
  })
})

describe('calendar arithmetic', () => {
  it('counts whole months and clamps month ends', () => {
    expect(addCalendarMonths(new Date(2026, 7, 31), 6)).toEqual(new Date(2027, 1, 28))
    expect(wholeMonthsBetween(new Date(2026, 5, 23), ASOF)).toBe(6)
    expect(wholeMonthsBetween(new Date(2026, 5, 24), ASOF)).toBe(5)
    expect(wholeMonthsBetween(new Date(Date.UTC(2026, 0, 31)), new Date(Date.UTC(2026, 1, 28)))).toBe(1)
  })

  it('reads age from the birthday', () => {
    expect(ageOn(new Date(2008, 11, 23), ASOF)).toBe(18)
    expect(ageOn(new Date(2008, 11, 24), ASOF)).toBe(17)
  })

  it('flags an 18th or 21st birthday in the next 180 days across the new year', () => {
    expect(ageMilestoneWithin(new Date(2009, 0, 10), ASOF)).toBe(18) // the case a birth year missed
    expect(ageMilestoneWithin(new Date(2006, 2, 1), ASOF)).toBe(21)
    expect(ageMilestoneWithin(new Date(2009, 10, 1), ASOF)).toBeNull() // 17 today, 18 next November
    expect(ageMilestoneWithin(new Date(2008, 10, 1), ASOF)).toBeNull() // already 18
    expect(ageMilestoneWithin(null, ASOF)).toBeNull()
  })
})
