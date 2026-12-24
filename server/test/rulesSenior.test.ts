import { describe, expect, it } from 'vitest'
import type { DatasetInput } from '../src/domain/dataset.js'
import { calculateLevelsProgress, deriveLevelPathMap, isSeniorMember, processSenior } from '../src/domain/senior.js'
import { isSameTrack, missingTrackFor, trackForDuty, trackHasDuties } from '../src/domain/dutyTrack.js'
import { aggregateByMonth, calculateRetentionLoad } from '../src/domain/orgStats.js'
import { ASOF, dataset, person, task, yearsAgo } from './rulesFixtures.js'

const S = 900201

describe('duty titles and specialty tracks', () => {
  it('matches CAPWATCH and CAPP 30-1 spellings', () => {
    expect(isSameTrack('RECRUITING AND RETENTION OFFICER', 'Recruiting & Retention')).toBe(true)
    expect(isSameTrack('INFORMATION TECHNOLOGY OFFICER', 'INFORMATION TECHNOLOGY')).toBe(true)
    expect(isSameTrack('AEROSPACE', 'Aerospace Education')).toBe(true)
    expect(isSameTrack('CADET PROGRAMS', 'PLANS AND PROGRAMS')).toBe(false)
    const titles: [string, string][] = [
      ['Recruiting Officer', 'RECRUITING AND RETENTION'], ['Recruiting & Retention Officer', 'RECRUITING AND RETENTION'],
      ['Director of Recruiting', 'RECRUITING AND RETENTION'], ['Wing Director of Retention', 'RECRUITING AND RETENTION'],
      ['Group Retention Officer', 'RECRUITING AND RETENTION'], ['Information Technologies Officer', 'INFORMATION TECHNOLOGY'],
      ['Information Technology Officer', 'INFORMATION TECHNOLOGY'], ['Director of IT', 'INFORMATION TECHNOLOGY'],
      ['External Aerospace Education Officer', 'AEROSPACE'], ['Cadet Fitness Education Officer', 'CADET PROGRAMS'],
      ['Squadron Leadership Officer', 'CADET PROGRAMS'], ['Disaster Relief Officer', 'EMERGENCY SERVICES'],
      ['Aircraft Maintenance Officer', 'LOGISTICS'], ['Communications Officer ', 'COMMUNICATIONS'],
      ['Standardization/Evaluation Officer', 'STANDARDS AND EVALUATIONS'], ['Safety NCO', 'SAFETY'],
      ['Senior Enlisted Leader', 'COMMAND'],
    ]
    for (const [duty, track] of titles) expect(trackForDuty(duty), duty).toBe(track)
    expect(trackForDuty('Deputy Commander')).toBeNull()
  })

  const levels = (n: number) => (i: DatasetInput) => {
    for (let l = 1; l <= n; l++) i.seniorLevel.push({ capid: S, lvl: `LV${l}`, completed: yearsAgo(1) })
  }
  const member = (duty: string, track: string | null, level = 0) => {
    const m = person(S)
    const ds = dataset(i => {
      i.members = [m]
      i.dutyPositions = [{ capid: S, duty, functArea: null, lvl: null, asst: false, dateMod: null, orgid: 1000 }]
      if (track !== null) i.specTrack = [{ capid: S, track, trackLevel: 'NONE', howComplete: null, completed: null, dateMod: null }]
      levels(level)(i)
    })
    return processSenior(ds, m, ASOF)
  }

  it('a recruiting officer enrolled in the track is not told a duty is missing', () => {
    const r = member('Recruiting Officer', 'RECRUITING AND RETENTION OFFICER')
    expect(r.tracks[0]).toMatchObject({ hasDuty: true, warningMsg: '' })
    expect(r.duties[0]).toMatchObject({ hasTrack: true, warningMsg: '' })
  })

  it('never asks for a duty where no duty uses the track', () => {
    expect(trackHasDuties('ORGANIZATIONAL EXCELLENCE')).toBe(false)
    expect(member('Safety Officer', 'ORGANIZATIONAL EXCELLENCE').tracks[0]?.hasDuty).toBe(true)
  })

  it('suggests the Command track only from Level III (CAPP 40-35)', () => {
    expect(missingTrackFor('Commander', [], 2)).toBeNull()
    expect(missingTrackFor('Commander', [], 3)).toBe('COMMAND')
    expect(member('Commander', null, 2).duties[0]?.hasTrack).toBe(true)
    expect(member('Commander', null, 3).duties[0]?.warningMsg).toBe('Suggested track: COMMAND')
  })
})

describe('Level II paths (CAPR 40-1 7.1)', () => {
  /** Cut-down Level 2 Part 1: one shared group, one per path split, and the path choice. */
  const catalog = (i: DatasetInput) => {
    i.plPaths = [{ pathId: 7, pathName: 'Level 2 Part 1' }]
    const groups: [number, string, number[]][] = [
      [1, 'All', [18, 42]], [2, 'Customs and Courtesies', [19, 21]], [3, 'Advanced Grade', [51]],
      [4, 'Cadet Protection', [52]], [5, 'Path to Progression', [190, 268, 269, 270]],
    ]
    let n = 1
    for (const [groupId, groupName, tasks] of groups) {
      i.plGroups.push({ groupId, pathId: 7, groupName, numberOfRequiredTasks: groupId === 1 ? 2 : 1, awardsExtraCredit: false })
      for (const taskId of tasks) {
        i.plTaskGroupAssignments.push({ taskGroupAssignmentId: n++, taskId, groupId })
        i.plTasks.push({ taskId, taskName: `Task ${taskId}`, description: null })
      }
    }
  }
  const level = (tasks: number[], more: (i: DatasetInput) => void = () => {}) => {
    const ds = dataset(i => {
      i.members = [person(S)]
      catalog(i)
      i.plMemberTaskCredit = tasks.map(t => task(S, t))
      more(i)
    })
    const { progress, detail } = calculateLevelsProgress(ds, S, deriveLevelPathMap(ds.plPaths), { detail: true })
    return { p: progress.L2P1, groups: detail!.L2P1 }
  }

  it('counts only the groups on the member\'s path, not the ones eServices credits by itself', () => {
    // NEW path: 51 and 52 belong to other paths and arrive credited with the choice.
    const { p, groups } = level([269, 51, 52])
    expect(p).toMatchObject({ path: 'NEW', totalReq: 4, totalComp: 1, percent: 25, status: 'in-progress' })
    expect(groups.map(g => g.groupName)).toEqual(['All', 'Customs and Courtesies', 'Path to Progression'])
    expect(groups[1]?.tasks.map(t => t.taskId)).toEqual([21])
    expect(level([269, 18, 42, 21]).p).toMatchObject({ percent: 100, status: 'ready' })
    expect(level([268, 18, 42, 19, 51]).p).toMatchObject({ path: 'MILITARY', percent: 100 })
  })

  it('gives no percentage when the path is not on record', () => {
    expect(level([18, 42]).p).toMatchObject({ path: null, percent: null, totalReq: 0, totalComp: 0, status: 'in-progress' })
    expect(level([]).p).toMatchObject({ percent: null, status: 'not-started' })
    expect(level([], i => i.seniorLevel.push({ capid: S, lvl: 'LV2', completed: yearsAgo(3) })).p).toMatchObject({ percent: 100, status: 'completed' })
  })
})

describe('senior promotions (CAPR 35-5)', () => {
  const promo = (over: Parameters<typeof person>[1]) => {
    const m = person(S, over)
    return processSenior(dataset(i => { i.members = [m] }), m, ASOF).promotion
  }

  it('uses calendar months, so the date shown and the verdict agree', () => {
    const day = (y: number, m: number, d: number) => new Date(y, m, d)
    expect(promo({ rank: '2d Lt', rankDate: day(2025, 5, 23) })).toMatchObject({ tigMonthsCurrent: 18, isTigMet: true, eligibleDate: ASOF })
    expect(promo({ rank: '2d Lt', rankDate: day(2025, 5, 24) })).toMatchObject({ tigMonthsCurrent: 17, isTigMet: false })
  })

  it('under 21 the first grade is Flight Officer (7.4.1.1)', () => {
    expect(promo({ rank: 'SM', dob: yearsAgo(20) })?.nextRank).toBe('FO')
    expect(promo({ rank: 'SM', dob: yearsAgo(21) })?.nextRank).toBe('2d Lt')
  })

  it('says what the record cannot show', () => {
    expect(promo({ rank: '2d Lt' })?.notes.join(' ')).toMatch(/age 21.*technical flight officer/)
    expect(promo({ rank: 'MSgt' })?.notes).toEqual(['By selection: one NCO Advisor per group, wing or region.'])
    expect(promo({ rank: 'SSgt' })?.notes).toEqual([])
  })

  it('fifty-year members are senior members (CAPR 39-2 3.1, 3.3)', () => {
    expect(['SENIOR', 'LIFE', 'FIFTY YEAR', 'Fifty Year'].every(isSeniorMember)).toBe(true)
    expect(['CADET', 'PATRON', 'AEM'].some(isSeniorMember)).toBe(false)
  })
})

describe('retention', () => {
  it('is null with nothing to estimate from, never an invented figure', () => {
    const months = aggregateByMonth([0, 1, 2].map(n => ({
      orgid: 1, region: '', wing: '', unit: '', mbrType: 'SENIOR', cntType: 'TOTAL', quantity: 12, cntDate: new Date(2026, n, 1),
    })))
    expect(calculateRetentionLoad(months, 'senior', 12)).toMatchObject({ retentionRate: null, healthIndicator: 'unknown' })
  })
})
