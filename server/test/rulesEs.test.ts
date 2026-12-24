import { describe, expect, it } from 'vitest'
import type { DatasetInput, MbrAchievementRow } from '../src/domain/dataset.js'
import { assessEsPrerequisites, buildEsPrerequisiteTree, buildEsQualifications, getEsAchievementTasks } from '../src/domain/es.js'
import { analyzeUnit, seatsFilled } from '../src/domain/esUnit.js'
import { ASOF, cadet, dataset, daysAgo, person, qual, yearsAgo } from './rulesFixtures.js'

const [A, B, C, D] = [900101, 900102, 900103, 900104] as const
const ES = 'OPS-Emergency_Services'
const NAMES: Record<number, string> = {
  44: 'VFR Pilot', 53: 'GES', 55: 'MS', 56: 'TMP', 57: 'MP', 61: 'IC3', 63: 'OSC', 64: 'PSC', 65: 'LSC', 66: 'FASC',
  67: 'AOBD', 68: 'GBD', 69: 'GTL', 70: 'GTM3', 71: 'UDF', 75: 'CUL', 76: 'MRO', 80: 'MSA', 81: 'MO', 124: 'SET',
  125: 'IC2', 126: 'GTM2', 127: 'GTM1', 128: 'IC1', 176: 'IS100', 180: 'IS700', 189: 'WAO', 217: 'ICUT', 246: 'Basic Medical',
  247: 'Military Waiver', 251: 'DAARTU', 252: 'DAARTO', 257: 'UASMP', 258: 'UAST', 279: 'CELO',
}

function catalog(i: DatasetInput): void {
  i.achievements = Object.entries(NAMES).map(([id, achv]) => ({
    achvId: Number(id), achv, functionalArea: Number(id) === 217 ? 'Communications' : ES,
  }))
}

/** A unit of seniors from a roster of { capid: [qualification ids] }. */
function unit(roster: Record<number, number[]>, more: (i: DatasetInput) => void = () => {}) {
  const ds = dataset(i => {
    catalog(i)
    i.members = Object.keys(roster).map(c => person(Number(c)))
    i.mbrAchievements = Object.entries(roster).flatMap(([c, ids]) => ids.map(id => qual(Number(c), id)))
    more(i)
  })
  return analyzeUnit(ds, 1000, new Set(Object.keys(roster).map(Number)), ASOF)
}

describe('teams are counted in people (CAPR 60-3(I) 1-17b(3))', () => {
  it('one person holding GTL and every GTM level is not a ground team', () => {
    const { fieldOps } = unit({ [A]: [69, 70, 126, 127] }).teams
    expect(fieldOps.canFieldGround).toBe(false)
    expect(fieldOps.positionCounts).toMatchObject({ GTL: 1, GTM1: 1, GTM2: 1, GTM3: 1 })
    expect(fieldOps.people).toEqual({ leaders: 1, members: 1, leadersOrMembers: 1, udf: 0 })
    expect(fieldOps.gaps).toContain('Need 3 more GTM')
  })

  it('the leader is not also one of the three members', () => {
    const three = { [A]: [69, 70], [B]: [70], [C]: [70, 126] }
    expect(unit(three).teams.fieldOps).toMatchObject({ groundTeamsFieldable: 0, gaps: expect.arrayContaining(['Need 1 more GTM']) })
    expect(unit({ ...three, [D]: [70] }).teams.fieldOps.groundTeamsFieldable).toBe(1)
  })

  it('a second leader can fill a member seat, and two teams need eight people', () => {
    expect(unit({ [A]: [69, 70], [B]: [69, 70], [C]: [70], [D]: [70] }).teams.fieldOps.groundTeamsFieldable).toBe(1)
    const eight = Object.fromEntries(Array.from({ length: 8 }, (_, n) => [900110 + n, n < 2 ? [69, 70] : [70]]))
    expect(unit(eight).teams.fieldOps.groundTeamsFieldable).toBe(2)
  })

  it('counts a person once even with two active rows for one qualification', () => {
    const { fieldOps } = unit({ [A]: [71, 71] }).teams
    expect(fieldOps).toMatchObject({ canFieldUDF: false, udfTeamsFieldable: 0 })
  })
})

describe('aircrew and sUAS', () => {
  it('one person with every rating is not a crew, and TMP is not a search pilot (1-16)', () => {
    expect(unit({ [A]: [55, 56, 57] }).teams.aircrew).toMatchObject({ canField: false, teamsFieldable: 0 })
    const transport = unit({ [A]: [56], [B]: [55] }).teams.aircrew
    expect(transport.canField).toBe(false)
    expect(transport.people).toEqual({ missionPilots: 0, transportPilots: 1, scanners: 1, pilotsOrScanners: 1 })
    expect(transport.gaps).toContain('Need 1 mission pilot (MP)')
    expect(unit({ [A]: [55, 56, 57], [B]: [55] }).teams.aircrew.teamsFieldable).toBe(1)
  })

  it('sUAS takes two people, one a pilot; the second may be another pilot (CAPR 70-4 9.1.4)', () => {
    expect(unit({ [A]: [257, 258] }).teams.suas.canField).toBe(false)
    expect(unit({ [A]: [258], [B]: [258] }).teams.suas.canField).toBe(false)
    expect(unit({ [A]: [257], [B]: [258] }).teams.suas.teamsFieldable).toBe(1)
    expect(unit({ [A]: [257], [B]: [257] }).teams.suas.teamsFieldable).toBe(1)
  })
})

describe('command staff and single points of failure', () => {
  it('one person holding three section chief ratings is one chief', () => {
    const { command } = unit({ [A]: [61, 63, 64, 65] }).teams
    expect(command).toMatchObject({ sectionChiefCount: 1, sectionChiefsBesidesIc: 0, positionsCovered: 1, positionsHeld: 4 })
    expect(unit({ [A]: [61, 63], [B]: [64], [C]: [65], [D]: [66] }).teams.command).toMatchObject({ sectionChiefCount: 4, sectionChiefsBesidesIc: 3, color: 'green' })
  })

  it('flags a sole pilot who holds both MP and TMP', () => {
    const risks = unit({ [A]: [56, 57], [B]: [55], [C]: [55] }).risks.singlePointsOfFailure
    expect(risks.map(r => [r.position, r.capid])).toEqual([['Pilot', A]])
  })

  it('flags the only scanner left once the sole pilot is flying', () => {
    const risks = unit({ [A]: [55, 57], [B]: [55] }).risks.singlePointsOfFailure
    expect(risks.map(r => [r.position, r.capid])).toEqual([['Pilot', A], ['Scanner', B]])
  })

  it('seats different people', () => {
    expect(seatsFilled([new Set([1]), new Set([1]), new Set([1, 2])])).toBe(2)
    expect(seatsFilled([new Set([1, 2]), new Set([1])])).toBe(2)
    expect(seatsFilled([])).toBe(0)
  })

  it('mission base minimum needs two people', () => {
    expect(unit({ [A]: [76, 80] }).teams.missionBase).toMatchObject({ hasMinimum: false, gaps: ['MSA and MRO rest on one person'] })
    expect(unit({ [A]: [76, 80], [B]: [80] }).teams.missionBase.hasMinimum).toBe(true)
  })

  it('counts everyone without GES, cadets included, as members', () => {
    const text = unit({ [A]: [55] }).risks.recommendations.find(r => r.area === 'Foundation')?.recommendation
    expect(text).toMatch(/^1 member\(s\) without GES/)
  })
})

describe('either/or prerequisites', () => {
  /** Links as CAPWATCH has them, with the commander's approval at `approval`. */
  const assess = (achvId: number, links: [number, number][], held: Partial<MbrAchievementRow>[], approval = 3) => {
    const ds = dataset(i => {
      catalog(i)
      i.members = [person(A)]
      i.tasks = [{ taskId: 1, taskName: 'X - Commander Approval for Prerequisites', functionalArea: ES }]
      i.achvStepTasks = [{ achvStepTaskId: 1, achvId, stepId: approval, taskId: 1 }]
      i.achvStepAchv = links.map(([stepId, origAchvId], n) => ({ achvStepTaskId: n, achvId, stepId, origAchvId }))
      i.mbrAchievements = held.map(h => qual(A, h.achvId!, h))
    })
    return assessEsPrerequisites(ds, achvId, A, false)
  }
  const EXPIRED = { status: 'EXPIRED' }

  it('training courses after the approval step are not prerequisites (2-3a to c)', () => {
    const ms = assess(55, [[1, 53], [5, 176], [5, 180]], [{ achvId: 53 }], 2)
    expect(ms).toMatchObject({ eligible: true, reasons: [] })
    expect(ms.prerequisites.map(p => p.name)).toEqual(['GES'])
  })

  it('AOBD takes a pilot or an observer, current or not', () => {
    const links: [number, number][] = [[1, 53], [2, 57], [2, 81], [4, 176]]
    expect(assess(67, links, [{ achvId: 53 }, { achvId: 81 }]).eligible).toBe(true)
    expect(assess(67, links, [{ achvId: 53 }, { achvId: 57, ...EXPIRED }]).eligible).toBe(true)
    const none = assess(67, links, [{ achvId: 53 }, { achvId: 57, status: 'TRAINING' }])
    expect(none).toMatchObject({ eligible: false, reasons: ['MP or MO (need not be current)'] })
    expect(none.prerequisites.filter(p => p.anyOf === 0).map(p => p.name)).toEqual(['MP', 'MO'])
  })

  it('PSC takes a current AOBD with past ground experience, or a current GBD with past scanner', () => {
    const links: [number, number][] = [[1, 67], [1, 68]]
    expect(assess(64, links, [{ achvId: 68 }, { achvId: 55, ...EXPIRED }], 2).eligible).toBe(true)
    expect(assess(64, links, [{ achvId: 67 }, { achvId: 71, ...EXPIRED }], 2).eligible).toBe(true)
    expect(assess(64, links, [{ achvId: 68 }], 2).reasons).toEqual(['Once qualified as MS (need not be current)'])
    expect(assess(64, links, [{ achvId: 68, ...EXPIRED }, { achvId: 55 }], 2).eligible).toBe(false)
  })

  it('LSC, DAART and Wing Alert Officer take any one', () => {
    expect(assess(65, [[1, 53], [2, 75], [2, 80]], [{ achvId: 53 }, { achvId: 80 }]).eligible).toBe(true)
    expect(assess(65, [[1, 53], [2, 75], [2, 80]], [{ achvId: 53 }, { achvId: 80, ...EXPIRED }]).eligible).toBe(false)
    expect(assess(251, [[1, 53], [2, 70], [2, 71], [2, 76], [2, 80]], [{ achvId: 53 }, { achvId: 76 }]).eligible).toBe(true)
    expect(assess(252, [[1, 53], [2, 55], [2, 70], [2, 71]], [{ achvId: 53 }, { achvId: 55 }]).eligible).toBe(true)
    const wao = assess(189, [[1, 61], [1, 125], [1, 128]], [{ achvId: 61 }], 99)
    expect(wao.eligible).toBe(true)
    expect(wao.alternatives[0]).toMatchObject({ basis: 'inferred', satisfied: true })
  })

  it('names only the furthest missing prerequisite', () => {
    const ds = dataset(i => {
      catalog(i)
      i.members = [person(A)]
      i.achvStepAchv = [[81, 53], [81, 55], [55, 53]].map(([achvId, origAchvId], n) => ({ achvStepTaskId: n, achvId: achvId!, stepId: 1, origAchvId: origAchvId! }))
    })
    expect(assessEsPrerequisites(ds, 81, A, false).reasons).toEqual(['MS'])
  })

  it('does not ask a VFR Pilot for two medicals (CAPR 70-1 para 4)', () => {
    const ds = dataset(i => {
      catalog(i)
      i.achvStepAchv = [246, 247].map((origAchvId, n) => ({ achvStepTaskId: n, achvId: 44, stepId: 3, origAchvId }))
    })
    expect(buildEsPrerequisiteTree(ds, 44)?.prerequisites).toEqual([])
  })

  it('names steps correctly when prerequisites take two of them', () => {
    const ds = dataset(i => {
      catalog(i)
      i.tasks = [{ taskId: 1, taskName: 'AOBD - Commander Approval for Prerequisites', functionalArea: ES }, { taskId: 2, taskName: 'Complete Task', functionalArea: ES }]
      i.achvStepTasks = [[2, 2], [3, 1], [4, 2]].map(([stepId, taskId], n) => ({ achvStepTaskId: n, achvId: 67, stepId: stepId!, taskId: taskId! }))
    })
    expect(getEsAchievementTasks(ds, 67, A).map(s => s.stepName)).toEqual([
      'Prerequisites', 'Commander Approval for Prerequisites', 'Familiarization and Preparatory Training',
    ])
  })
})

describe('Skills Evaluators', () => {
  const evaluates = (achvId: number, over: Partial<MbrAchievementRow>, asCadet = false, duty?: string) => {
    const m = asCadet ? cadet(A) : person(A)
    const ds = dataset(i => {
      catalog(i)
      i.members = [m]
      i.mbrAchievements = [qual(A, 124), qual(A, achvId, over)]
      if (duty !== undefined) i.cadetDutyPositions = [{ capid: A, duty, functArea: null, lvl: null, asst: false, dateMod: null, orgid: 1000 }]
    })
    return buildEsQualifications(ds, m, { forCadet: asCadet, forDashboard: true }, ASOF).find(q => q.achvId === achvId)?.isSkillsEvaluator
  }

  it('a renewal does not restart the year (60-3(I) 2-2a(1))', () => {
    expect(evaluates(69, { completed: daysAgo(30), originallyAccomplished: yearsAgo(6) })).toBe(true)
    // Training began 14 months ago and finished last month: that is not a year qualified.
    expect(evaluates(69, { completed: daysAgo(30), originallyAccomplished: daysAgo(425) })).toBe(false)
  })

  it('UASMP can have evaluators', () => {
    expect(evaluates(257, {})).toBe(true)
  })

  it('a cadet with a communications duty may evaluate ICUT and nothing else (CAPR 100-1 5.2.3)', () => {
    expect(evaluates(217, {}, true, 'Cadet Communications Officer')).toBe(true)
    expect(evaluates(217, {}, true)).toBe(false)
    expect(evaluates(70, {}, true, 'Cadet Communications Officer')).toBe(false)
  })
})

