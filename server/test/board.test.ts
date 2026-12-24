import { describe, expect, it, vi } from 'vitest'
vi.hoisted(() => { process.env['SESSION_SECRET'] ??= 'test-only-not-a-secret-0123456789abcdef0123456789' })
import { boardMember } from '../src/api/board.js'
import { addMonths, promotionToday, tidyGrade } from '../src/api/record.js'

type Row = Parameters<typeof boardMember>[0]
const NOW = new Date(2026, 11, 23)
const qual = (name: string, status: string, expiration: string | null) => ({ name, status, expiration, achvId: 1, isSkillsEvaluator: false })
const row = (over: Partial<Row>): Row => ({
  capid: 900001, orgid: 1, name_last: 'Sample', name_first: 'Robin', rank: 'C/2dLt', expiration: new Date(2027, 5, 30), age_asof_compute: 16,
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
  it('has no waiting period for the first step or for Spaatz (CAPR 60-1 5.6.2)', () => {
    for (const next of [1, 21]) expect(cadetWith([], { next_achv_id: next, tig_complete_on: new Date(2027, 5, 1) })).toMatchObject({ timeOn: null, timeMet: true })
  })
  it('treats a Spaatz cadet as finished', () => { expect(cadetWith([['spaatzEssay', false]], { next_achv_id: null })).toMatchObject({ step: 21, todo: [] }) })
})

describe('what needs renewing', () => {
  const due = (over: Partial<Row>, cp?: { basic: string | null; advanced: string | null }) => boardMember(row({ is_cadet_scope: false, is_senior_scope: true, age_asof_compute: 40, ...over }), null, cp, '2026-08-27', NOW).due
  const current = { basic: '2026-05-01', advanced: null }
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
