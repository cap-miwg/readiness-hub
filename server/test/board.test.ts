import { describe, expect, it, vi } from 'vitest'
vi.hoisted(() => { process.env['SESSION_SECRET'] ??= 'test-only-not-a-secret-0123456789abcdef0123456789' })
import { boardMember, levelsMissing } from '../src/api/board.js'
import { addMonths, promotionToday, tidyGrade } from '../src/api/record.js'
import { protectionToday } from '../src/domain/cadetProtection.js'
import { calculateAircrewCapacity, calculateFieldOpsCapacity, calculateSuasCapacity, teamCounts, TEAM_ACHV_IDS } from '../src/domain/esUnit.js'
import type { Dataset, MemberRow } from '../src/domain/dataset.js'

type Row = Parameters<typeof boardMember>[0]
const NOW = new Date(2026, 11, 23)
const qual = (name: string, status: string, expiration: string | null) => ({ name, status, expiration, achvId: 1, isSkillsEvaluator: false })
const row = (over: Partial<Row>): Row => ({
  capid: 900001, orgid: 1, name_last: 'Sample', name_first: 'Robin', rank: 'C/2dLt', joined: new Date(2020, 0, 1), expiration: new Date(2027, 5, 30), dob: new Date(2010, 2, 3),
  is_senior_scope: false, is_cadet_scope: true, level_progress: null, promotion: null, next_achv_id: 11, tig_complete_on: new Date(2026, 5, 1), hfz_valid_until: new Date(2027, 1, 1), last_promotion_on: null,
  es_summary: { counts: {}, qualifications: [] }, detail: { senior: null, cadet: { nextRequirements: { requirements: [] } }, esAll: [], esDashboard: [] }, ...over,
} as unknown as Row)
const cadetWith = (reqs: [string, boolean][], over: Partial<Row> = {}) => boardMember(row({ detail: { senior: null, cadet: { nextRequirements: { requirements: reqs.map(([key, completed]) => ({ key, completed })) } }, esAll: [], esDashboard: [] } as never, ...over }), null, undefined, '2026-08-27', NOW).cadet!

describe('board row for a cadet', () => {
  it('separates what the cadet does from what leaders confirm', () => {
    const c = cadetWith([['leadershipTest', false], ['cadetOath', false], ['uniformWear', true], ['timeInGrade', false]])
    expect(c).toMatchObject({ todo: ['leadershipTest'], review: ['cadetOath'], done: 1, total: 3, timeMet: true })
  })
  it('reopens fitness when the 180-day credit has run out since the last load', () => {
    expect(cadetWith([['physicalFitness', true]], { hfz_valid_until: new Date(2026, 8, 22) }).todo).toEqual(['physicalFitness'])
    expect(cadetWith([['physicalFitness', true]]).todo).toEqual([])
  })
  it('reopens fitness the same way for Achievements 1 to 3, where an attempt counts', () => {
    expect(cadetWith([['physicalFitness', true]], { next_achv_id: 2, hfz_valid_until: new Date(2026, 8, 22) }).todo).toEqual(['physicalFitness'])
  })
  it('asks for Cadet Protection from the 18th birthday, even if it came after the last load (CAPR 60-2 3.2.3)', () => {
    const at = (dob: Date) => cadetWith([['leadershipTest', true]], { dob }).todo
    expect(at(new Date(2008, 11, 24))).toEqual([])
    expect(at(new Date(2008, 11, 23))).toEqual(['cadetProtection'])
  })
  it('has no waiting period for the first step or for Spaatz (CAPR 60-1 5.6.2)', () => {
    for (const next of [1, 21]) expect(cadetWith([], { next_achv_id: next, tig_complete_on: new Date(2027, 5, 1) })).toMatchObject({ timeOn: null, timeMet: true })
  })
  it('treats a Spaatz cadet as finished', () => { expect(cadetWith([['spaatzEssay', false]], { next_achv_id: null })).toMatchObject({ step: 21, todo: [] }) })
})

describe('what needs renewing', () => {
  const day = (iso: string | null) => (iso === null ? null : new Date(`${iso}T00:00:00`))
  const due = (over: Partial<Row>, cp?: { basic: string | null; advanced: string | null }) =>
    boardMember(row({ is_cadet_scope: false, is_senior_scope: true, dob: new Date(1986, 2, 3), ...over }), null, cp && { basic: day(cp.basic), advanced: day(cp.advanced), tlc: null }, '2026-08-27', NOW).due
  const current = { basic: '2026-05-01', advanced: null }
  it('gives a new adult 60 days before calling the first course missing (CAPR 60-2 3.2.3)', () => {
    expect(due({ joined: new Date(2026, 11, 1) })).toMatchObject([{ key: 'cadet-protection', state: 'soon', until: '2027-01-30' }])
    // The 60 days ended after these records were pulled, so it may have been done since.
    expect(due({ joined: new Date(2026, 8, 1) })).toMatchObject([{ key: 'cadet-protection', state: 'check', until: '2026-10-31' }])
    expect(due({ joined: new Date(2026, 3, 1) })).toMatchObject([{ key: 'cadet-protection', state: 'missing' }])
  })
  it('says check, not overdue, when something came due after the records were pulled', () => {
    expect(due({ expiration: new Date(2026, 10, 30) }, current)).toMatchObject([{ key: 'membership', state: 'check' }])
    expect(due({ expiration: new Date(2026, 6, 31) }, current)).toMatchObject([{ key: 'membership', state: 'overdue' }])
  })
  it('lets a newer Advanced course renew Basic, but only once Basic is on record (CAPR 60-2 3.2.4)', () => {
    expect(due({}, { basic: '2023-01-01', advanced: '2026-04-02' })).toEqual([])
    expect(due({}, { basic: '2023-01-01', advanced: '2022-01-01' })).toMatchObject([{ key: 'cadet-protection', state: 'overdue' }])
    expect(due({})).toMatchObject([{ key: 'cadet-protection', state: 'missing' }])
  })
  it('does not ask a cadet under 18 for Cadet Protection', () => { expect(boardMember(row({}), null, undefined, '2026-08-27', NOW).due).toEqual([]) })
  it('ignores the 1900 date CAPWATCH uses for “never expires”', () => {
    const q = qual('GES - General Emergency Services', 'Active', '1900-01-31T05:00:00.000Z')
    const m = boardMember(row({ es_summary: { counts: {}, qualifications: [q] } as never, detail: { senior: null, cadet: null, esAll: [q], esDashboard: [] } as never }), null, undefined, '2026-08-27', NOW)
    expect([m.due, m.es.held]).toEqual([[], ['GES']])
  })
})

describe('promotion, evaluated today', () => {
  const level = (done: string[]) => Object.fromEntries(['L1', 'L2P1', 'L2P2', 'L3', 'L4', 'L5'].map(id => [id, { status: done.includes(id) ? 'completed' : 'incomplete' }])) as never
  it('names every level still to finish, not only the last one', () => {
    expect(levelsMissing('Level 4', level(['L1', 'L2P1', 'L2P2']))).toEqual(['Level 3', 'Level 4'])
    expect(levelsMissing('Level 2', level(['L1', 'L2P1']))).toEqual(['Level 2 Part 2'])
    expect(levelsMissing('Level 2', level(['L1']))).toEqual(['Level 2'])
    expect(levelsMissing('Level 1 + Level 2 Part 1', level([]))).toEqual(['Level 1', 'Level 2 Part 1'])
    expect(levelsMissing('Level 1 + Level 2 Part 1', level(['L1']))).toEqual(['Level 2 Part 1'])
  })
  const sm = { kind: 'senior', details: { nextRank: 'FO', levelRequired: 'Level 1 + Level 2 Part 1', levelCurrent: 'L1: Done | L2P1: Done', isLevelMet: true, tigMonthsRequired: 0, tigMonthsCurrent: 0, eligibleDate: null, isTigMet: true, rankDate: null, dutyReq: null, isDutyMet: true, membershipMonthsRequired: 6, membershipMonthsCurrent: 3, isMembershipMet: false, notes: [] } } as never
  it('counts months as a member from the join date, not from the last load', () => {
    expect(promotionToday(sm, NOW, { joined: new Date(2026, 5, 23), age: 19 })).toMatchObject({ eligible: true, nextGrade: 'FO' })
    expect(promotionToday(sm, NOW, { joined: new Date(2026, 5, 24), age: 19 })).toMatchObject({ eligible: false })
  })
  it('moves the first grade from Flight Officer to 2d Lt at 21 (CAPR 35-5 7.4.1.1)', () => {
    expect(promotionToday(sm, NOW, { joined: new Date(2025, 0, 1), age: 21 })?.nextGrade).toBe('2d Lt')
  })
})

describe('Cadet Protection, one answer for every page', () => {
  it('needs Basic on record before Advanced counts, and counts the old CPPT course', () => {
    const d = new Date(2026, 3, 2)
    expect(protectionToday({ basic: null, advanced: d, tlc: null }, null, true)).toEqual({ kind: 'none' })
    expect(protectionToday({ basic: new Date(2024, 0, 1), advanced: d, tlc: null }, null, true)).toMatchObject({ kind: 'credit', renewedBy: 'advanced' })
  })
})

describe('mission teams', () => {
  it('counts the same teams from today’s holders as the full analysis does', () => {
    // Every mix of three people over the seats: 200 small invented squadrons.
    for (let n = 0; n < 200; n++) {
      const held = Array.from({ length: 14 }, (_, i) => ({ capid: 900000 + ((i * 7 + n * 3) % 9), achvId: TEAM_ACHV_IDS[(i * 5 + n) % TEAM_ACHV_IDS.length]! }))
      const by = new Map<number, { achvId: number; status: string }[]>()
      for (const h of held) by.set(h.capid, [...(by.get(h.capid) ?? []), { achvId: h.achvId, status: 'ACTIVE' }])
      const ds = { esAchievementsByCapid: by, esAchievementById: new Map() } as unknown as Dataset
      const members = [...by.keys()].map(capid => ({ capid, nameFirst: '', nameLast: '', rank: '' })) as unknown as MemberRow[]
      const field = calculateFieldOpsCapacity(ds, members)
      expect(teamCounts(held)).toEqual({ ground: field.groundTeamsFieldable, udf: field.udfTeamsFieldable, aircrew: calculateAircrewCapacity(ds, members).teamsFieldable, suas: calculateSuasCapacity(ds, members).teamsFieldable })
    }
  })
})

describe('privacy', () => {
  it('sends no age, birth date or contact for anyone', () => {
    const keys = Object.keys(boardMember(row({}), null, undefined, null, NOW))
    expect(keys.sort()).toEqual(['cadet', 'capid', 'due', 'duty', 'es', 'first', 'grade', 'kind', 'last', 'orgid'])
  })
})

describe('dates and grades', () => {
  it('adds a year without drifting, and clamps month ends', () => { expect([addMonths('2026-04-02', 12), addMonths('2024-02-29', 12), addMonths('2026-01-31', 1)]).toEqual(['2027-04-02', '2025-02-28', '2026-02-28']) })
  it('writes cadet officer grades with the space CAPWATCH leaves out', () => { expect(['C/2dLt', 'C/LtCol', 'CADET', 'SMSgt'].map(tidyGrade)).toEqual(['C/2d Lt', 'C/Lt Col', 'Cadet', 'SMSgt']) })
  it('has no promotion ladder past the last one', () => { expect(promotionToday(null, NOW)).toBeNull() })
})
