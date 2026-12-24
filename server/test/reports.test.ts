import { describe, expect, it } from 'vitest'
import { listReportMeta, REPORTS_BY_ID, REPORT_DEFINITIONS } from '../src/reports/catalog.js'
import {
  ADMIN_ONLY_FIELDS,
  generateApproachingAgeMilestoneReport,
  generateLogisticsReport,
  generateMembershipLapseReport,
  generateNearPromotionReport,
  generatePromotionEligibilityReport,
  generateRecentPromotionsReport,
  generateSafetyEducationReport,
  generateTrackRatingsReport,
  generateTlcComplianceReport,
} from '../src/reports/generators.js'
import { emptyReportData, type JsonLevelsProgress, type ReportData, type ReportMember } from '../src/reports/types.js'
import type { LevelId } from '../src/domain/constants/index.js'
import { ageMilestoneQuarter } from '../src/domain/timeSensitive.js'

const ASOF = new Date(2026, 7, 29)

const EXPECTED_IDS = [
  'training',
  'discrepancies',
  'approval',
  'promotion',
  'near-promotion',
  'cadet-no-promotion',
  'membership-lapse',
  'cadet-protection',
  'tlc-compliance',
  'aerospace-education',
  'encampment-status',
  'oflight-status',
  'recent-promotions',
  'promotion-requirements',
  'approaching-age-milestone',
  'qcua',
  'qua',
  'commander-terms',
  'recruiting-trends',
  'retention-analysis',
  'participation-summary',
  'quiet-members',
  'cac-representatives',
  'finding-acks',
  'logistics-property',
  'safety-education',
  'track-ratings',
]

describe('report catalog', () => {
  it('carries all 20 v1 reports plus the ones added since, with unique ids', () => {
    const metas = listReportMeta()
    expect(metas).toHaveLength(27)
    const ids = metas.map(m => m.id)
    expect(new Set(ids).size).toBe(27)
    expect(ids.slice().sort()).toEqual(EXPECTED_IDS.slice().sort())
    for (const id of EXPECTED_IDS) expect(REPORTS_BY_ID.has(id)).toBe(true)
  })

  it('every definition has complete display metadata and a generator', () => {
    for (const def of REPORT_DEFINITIONS) {
      expect(def.meta.title.length).toBeGreaterThan(0)
      expect(def.meta.description.length).toBeGreaterThan(0)
      expect(def.meta.icon.length).toBeGreaterThan(0)
      expect(def.meta.accent.length).toBeGreaterThan(0)
      expect(def.meta.tags.length).toBeGreaterThan(0)
      expect(typeof def.generate).toBe('function')
      // House style: no em/en dashes anywhere in served metadata.
      expect(def.meta.title).not.toMatch(/[\u2013\u2014]/)
      expect(def.meta.description).not.toMatch(/[\u2013\u2014]/)
    }
  })
})

function levelProgress(completed: LevelId[]): JsonLevelsProgress {
  const ids: LevelId[] = ['L1', 'L2P1', 'L2P2', 'L3', 'L4', 'L5']
  const out = {} as JsonLevelsProgress
  for (const id of ids) {
    out[id] = {
      percent: completed.includes(id) ? 100 : 0,
      status: completed.includes(id) ? 'completed' : 'not-started',
      approvalStatus: completed.includes(id) ? 'approved' : null,
      date: null,
      pathId: null,
      totalReq: 4,
      totalComp: completed.includes(id) ? 4 : 0,
      legacy: false,
    }
  }
  return out
}

function member(capid: number, over: Partial<ReportMember> = {}): ReportMember {
  return {
    capid,
    orgid: 200,
    nameLast: 'Member',
    nameFirst: `M${capid}`,
    fullName: `Capt Member, M${capid}`,
    rank: 'Capt',
    memberType: 'SENIOR',
    joined: new Date(2015, 0, 1),
    expiration: new Date(2027, 0, 1),
    rankDate: new Date(2020, 0, 1),
    dobYear: 1985,
    ageAsofCompute: 41,
    isSeniorScope: true,
    isCadetScope: false,
    currentLevel: 'Level 4',
    promotableOn: null,
    tigEligibleOn: null,
    nextAchvId: null,
    nextAchvPublicNumber: null,
    tigCompleteOn: null,
    hfzValidUntil: null,
    lastPromotionOn: null,
    phase: null,
    honorCredit: null,
    esExpiringCount: 0,
    ...over,
  }
}

function fixtureData(over: Partial<ReportData> = {}): ReportData {
  const orgs = new Map([
    [
      100,
      {
        orgid: 100,
        region: 'GLR',
        wing: 'MI',
        unit: '001',
        nextLevel: null,
        name: 'Michigan Wing',
        type: 'WING',
        scope: 'WING',
      },
    ],
    [
      200,
      {
        orgid: 200,
        region: 'GLR',
        wing: 'MI',
        unit: '205',
        nextLevel: 100,
        name: 'Test Composite Squadron',
        type: 'COMPOSITE SQUADRON',
        scope: 'UNIT',
      },
    ],
  ])
  return emptyReportData({
    asOf: ASOF,
    orgid: 200,
    descendants: false,
    scopeOrgids: new Set([200]),
    orgs,
    ...over,
  })
}

describe('promotion eligibility and near promotion (request-time now)', () => {
  const eligible = member(1, {
    // Capt -> Maj: 48 months TIG (CAPR 35-5 fig 2), Level 4; rank date
    // 2020-01-01 gives ~80 months at the fixed asOf.
    levelProgress: levelProgress(['L1', 'L2P1', 'L2P2', 'L3', 'L4']),
    seniorCurrentLevelNum: 4,
    seniorDuties: [],
    seniorTracks: [],
  })
  const tigShort = member(2, {
    // Same rule, rank date 2024-06-01: TIG unmet at asOf, everything else met.
    rankDate: new Date(2024, 5, 1),
    levelProgress: levelProgress(['L1', 'L2P1', 'L2P2', 'L3', 'L4']),
    seniorCurrentLevelNum: 4,
    seniorDuties: [],
    seniorTracks: [],
  })
  const data = fixtureData({ members: [eligible, tigShort] })

  it('lists only the member whose corrected-rule TIG has elapsed at asOf', () => {
    const result = generatePromotionEligibilityReport(data)
    expect(result.rows).toHaveLength(1)
    const row = result.rows[0] as Record<string, unknown>
    expect(row['capid']).toBe(1)
    expect(row['nextRank']).toBe('Maj')
    expect(row['tigRequired']).toBe(48)
    expect(result.scope).toEqual({
      orgid: 200,
      descendants: false,
      orgName: 'GLR-MI-205',
      memberCount: 2,
    })
    expect(result.generatedAt).toBe(ASOF.toISOString())
  })

  it('puts the TIG-short member on the near-promotion report instead', () => {
    const result = generateNearPromotionReport(data)
    const capids = result.rows.map(r => (r as Record<string, unknown>)['capid'])
    expect(capids).toContain(2)
    expect(capids).not.toContain(1)
    const row = result.rows.find(r => (r as Record<string, unknown>)['capid'] === 2) as Record<
      string,
      unknown
    >
    expect(row['category']).toBe('TIG Pending')
    expect(row['tigStatus']).toContain('remaining')
  })
})

describe('membership expiring soon', () => {
  it('windows on request-time now and skips open-ended expirations', () => {
    const expiring = member(10, { expiration: new Date(2026, 8, 20) })
    const farOut = member(11, { expiration: new Date(2027, 5, 1) })
    const lifeSentinel = member(12, { expiration: new Date(9999, 11, 31), memberType: 'LIFE' })
    const data = fixtureData({ members: [expiring, farOut, lifeSentinel] })
    const result = generateMembershipLapseReport(data)
    expect(result.rows).toHaveLength(1)
    const row = result.rows[0] as Record<string, unknown>
    expect(row['capid']).toBe(10)
    expect(row['daysUntil']).toBe(22)
    expect(row['urgency']).toBe('critical')
  })

  it('includes already-expired memberships (a year back), urgency expired, first', () => {
    // The memberships-expired finding deep-links here: a member whose
    // membership lapsed while still on the ACTIVE roster must appear.
    const lapsed = member(20, { expiration: new Date(2026, 6, 15) }) // 45 days past
    const expiring = member(21, { expiration: new Date(2026, 8, 20) })
    const ancient = member(22, { expiration: new Date(2024, 0, 1) }) // beyond the lookback
    const data = fixtureData({ members: [expiring, lapsed, ancient] })
    const result = generateMembershipLapseReport(data)
    expect(result.rows).toHaveLength(2)
    const first = result.rows[0] as Record<string, unknown>
    expect(first['capid']).toBe(20)
    expect(first['daysUntil']).toBe(-45)
    expect(first['urgency']).toBe('expired')
    const second = result.rows[1] as Record<string, unknown>
    expect(second['capid']).toBe(21)
    expect(second['urgency']).toBe('critical')
  })
})

describe('recent promotions keyed on CadetRank.RankDate (v1 parity)', () => {
  const cadetBase = {
    memberType: 'CADET',
    rank: 'C/SrA',
    isSeniorScope: false,
    isCadetScope: true,
  } as const

  it('windows and dates rows on the latest rank date, not the approval date', () => {
    // Approval-based last_promotion_on sits outside the 60-day window; the
    // latest CadetRank.RankDate is 19 days before the fixed asOf.
    const cadet = member(10, { ...cadetBase, lastPromotionOn: new Date(2026, 0, 1) })
    const data = fixtureData({
      members: [cadet],
      cadetRanks: [
        { capid: 10, rank: 'C/A1C', rankDate: new Date(2026, 2, 1) },
        { capid: 10, rank: 'C/SrA', rankDate: new Date(2026, 7, 10) },
      ],
    })
    const result = generateRecentPromotionsReport(data)
    expect(result.rows).toHaveLength(1)
    const row = result.rows[0] as Record<string, unknown>
    expect(row['promotionDate']).toBe('2026-08-10')
    expect(row['daysSincePromotion']).toBe(19)
    expect(row['timeframe']).toBe('30-day')
    // From/To still come from the rank history and the member row.
    expect(row['previousRank']).toBe('C/A1C')
    expect(row['rank']).toBe('C/SrA')
  })

  it('excludes a cadet whose latest rank date is outside the window even with a recent approval date', () => {
    const cadet = member(11, { ...cadetBase, lastPromotionOn: new Date(2026, 7, 20) })
    const data = fixtureData({
      members: [cadet],
      cadetRanks: [{ capid: 11, rank: 'C/Amn', rankDate: new Date(2026, 0, 5) }],
    })
    expect(generateRecentPromotionsReport(data).rows).toHaveLength(0)
  })

  it('skips cadets with no rank history rows', () => {
    const cadet = member(12, { ...cadetBase, lastPromotionOn: new Date(2026, 7, 20) })
    expect(generateRecentPromotionsReport(fixtureData({ members: [cadet] })).rows).toHaveLength(0)
  })
})

describe('what every member can see in a report', () => {
  const cadet = member(900007, { orgid: 200, rank: 'C/SrA', memberType: 'CADET', isCadetScope: true, isSeniorScope: false, ageAsofCompute: 17, ageMilestone: 18, ageMilestoneQuarter: { age: 18, label: 'January to March 2027' }, dobYear: 2009, dob: new Date(2009, 0, 9) })
  const build = (role: 'viewer' | 'admin') => REPORT_DEFINITIONS.map(def => {
    const data = fixtureData({ members: [cadet], role })
    data.emails.set(900007, 'robin.sample@example.org')
    data.committees = [{ capid: 900007, committee: 'CAC', chair: '1', orgid: 200 }]
    data.cacDuties = [{ capid: 900007, duty: 'Cadet Advisory Council Rep.', orgid: 200 }]
    return { id: def.meta.id, out: def.generate(data) }
  })
  it('never includes an age, a birthday or an address, in any report', () => {
    for (const { id, out } of build('viewer')) {
      const keys = new Set([...out.columns.map(c => c.key), ...out.rows.flatMap(r => Object.keys(r))])
      for (const k of ADMIN_ONLY_FIELDS) expect([id, k, keys.has(k)]).toEqual([id, k, false])
      expect([id, /@example\.org|2009-01-09/.test(JSON.stringify(out))]).toEqual([id, false])
    }
  })
  it('still gives administrators the fields they need', () => {
    const keys = new Set(build('admin').flatMap(r => r.out.columns.map(c => c.key)))
    expect(['age', 'currentAge', 'email'].every(k => keys.has(k))).toBe(true)
  })
  it('tells a milestone birthday only by its quarter, which holds still until the quarter ends', () => {
    const dob = new Date(2009, 1, 14)
    const seen = (y: number, m: number, d: number) => ageMilestoneQuarter(dob, new Date(y, m, d))
    expect(seen(2026, 5, 30)).toBeNull()
    expect(seen(2026, 6, 1)).toEqual({ age: 18, label: 'January to March 2027' })
    expect(seen(2027, 1, 13)).toEqual(seen(2027, 1, 15))
    expect(seen(2027, 2, 31)).toEqual({ age: 18, label: 'January to March 2027' })
    expect(seen(2027, 3, 1)).toBeNull()
  })
})

describe('approaching age 18/21 DOB gating', () => {
  const cadet = member(20, {
    memberType: 'CADET',
    rank: 'C/SrA',
    isSeniorScope: false,
    isCadetScope: true,
    dobYear: 2008,
    ageAsofCompute: 17,
    ageMilestone: 18,
    ageMilestoneQuarter: { age: 18, label: 'October to December 2026' },
    dob: new Date(2008, 10, 15),
  })

  it('omits the DOB column and values for viewers', () => {
    const data = fixtureData({ members: [{ ...cadet, ageMilestone: null, ageMilestoneQuarter: { age: 18, label: 'January to March 2027' } }], role: 'viewer' })
    const result = generateApproachingAgeMilestoneReport(data)
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0]).toMatchObject({ milestoneLabel: 'Age 18', quarter: 'January to March 2027' })
    expect(result.rows[0]).not.toHaveProperty('currentAge')
    expect(result.columns.map(c => c.key)).not.toContain('dob')
    expect(result.columns.map(c => c.key)).not.toContain('milestoneDate')
    const row = result.rows[0] as Record<string, unknown>
    expect(row['milestone']).toBe(18)
    expect(row).not.toHaveProperty('currentAge')
    expect(row).not.toHaveProperty('dob')
    expect(row).not.toHaveProperty('milestoneDate')
    expect(row).not.toHaveProperty('daysUntil')
  })

  it('adds the DOB column and exact dates for admins', () => {
    const data = fixtureData({ members: [cadet], role: 'admin' })
    const result = generateApproachingAgeMilestoneReport(data)
    expect(result.columns.map(c => c.key)).toContain('dob')
    const row = result.rows[0] as Record<string, unknown>
    expect(row['dob']).toBe('2008-11-15')
    expect(row['milestoneDate']).toBe('2026-11-15')
    // 29 August to 15 November, across the clock change.
    expect(row['daysUntil']).toBe(78)
  })
})

describe('TLC compliance views', () => {
  const seniorCurrent = member(30, {
    orgid: 200,
  })
  const seniorMissing = member(31, { orgid: 200 })
  const training = [
    // TLC Basic completed 2024-01-10 expires 2027-01-10 (36-month renewal),
    // inside the 365-day due-soon warning window at the fixed asOf.
    { capid: 30, typeCrs: 'Training Leaders of Cadets - Basic Course', completed: new Date(2024, 0, 10) },
  ]

  it('produces individual rows for a single unit', () => {
    const data = fixtureData({ members: [seniorCurrent, seniorMissing], training })
    const result = generateTlcComplianceReport(data)
    expect(result.meta?.['view']).toBe('individual')
    expect(result.rows).toHaveLength(2)
    const byCapid = new Map(result.rows.map(r => [r['capid'], r]))
    expect((byCapid.get(30) as Record<string, unknown>)['status']).toBe('Due Soon')
    expect((byCapid.get(31) as Record<string, unknown>)['status']).toBe('Missing')
  })

  it('produces a unit summary when descendants are included', () => {
    const data = fixtureData({
      members: [seniorCurrent, seniorMissing],
      training,
      descendants: true,
      orgid: 100,
      scopeOrgids: new Set([100, 200]),
    })
    const result = generateTlcComplianceReport(data)
    expect(result.meta?.['view']).toBe('unit-summary')
    expect(result.rows).toHaveLength(1)
    const row = result.rows[0] as Record<string, unknown>
    expect(row['unit']).toBe('GLR-MI-205')
    expect(row['qualified']).toBe(1)
    expect(row['compliance']).toBe('Needs TLC')
  })
})

describe('generateLogisticsReport: the Logistics and Property inventory', () => {
  const orgs = new Map([
    [
      205,
      {
        orgid: 205,
        region: 'GLR',
        wing: 'MI',
        unit: '205',
        nextLevel: null,
        name: 'Alpha',
        type: 'SQUADRON',
        scope: '',
      },
    ],
  ])

  it('renders one row per asset with unit, category, and status, vehicles first', () => {
    const data = emptyReportData({
      orgid: 205,
      orgs,
      logistics: [
        { orgid: 205, kind: 'equipment', assetId: 'E-2', label: 'Radio', detail: 'Motorola XPR', status: 'Serviceable' },
        { orgid: 205, kind: 'vehicle', assetId: 'V-1', label: 'Van', detail: '2019', status: 'Roadable' },
        { orgid: 205, kind: 'property', assetId: 'P-3', label: 'Building', detail: '', status: 'Lansing, MI' },
      ],
    })
    const result = generateLogisticsReport(data)
    expect(result.columns.map(c => c.key)).toEqual([
      'unit',
      'category',
      'assetId',
      'name',
      'detail',
      'status',
    ])
    expect(result.rows).toHaveLength(3)
    // Vehicles sort ahead of equipment, equipment ahead of property.
    expect(result.rows.map(r => r['category'])).toEqual(['Vehicle', 'Equipment', 'Property'])
    const veh = result.rows[0]
    expect(veh?.['unit']).toBe('GLR-MI-205')
    expect(veh?.['assetId']).toBe('V-1')
    expect(veh?.['name']).toBe('Van')
    expect(veh?.['detail']).toBe('2019')
    expect(veh?.['status']).toBe('Roadable')
    expect(result.meta?.['vehicleCount']).toBe(1)
    expect(result.meta?.['equipmentCount']).toBe(1)
    expect(result.meta?.['propertyCount']).toBe(1)
  })
})

describe('safety education report', () => {
  const people = [member(60), member(61, { isSeniorScope: false, isCadetScope: true, memberType: 'CADET' }), member(62), member(63)]
  it('puts the people to ask first, and never says they missed it', () => {
    const safety = new Map([[60, new Date(2026, 7, 3)], [61, new Date(2026, 6, 30)], [62, new Date(2026, 5, 30)]])
    const r = generateSafetyEducationReport(emptyReportData({ asOf: ASOF, members: people, safety }))
    expect(r.rows.map(x => [x['capid'], x['status'], x['goodThrough']])).toEqual([
      [62, 'Not recorded', ''], [63, 'Not recorded', ''], [61, 'Due this month', '2026-08-31'], [60, 'Done this month', '2026-09-30'],
    ])
  })
  it('says so when the file isn’t loaded, instead of calling everyone late', () => {
    const r = generateSafetyEducationReport(emptyReportData({ asOf: ASOF, members: people }))
    expect(r.rows).toEqual([])
    expect(r.meta?.['empty']).toContain('isn’t loaded')
  })
})

describe('ratings within reach report', () => {
  const next = (over: Partial<ReportData['trackRatings'][number]['next']>) => ({ to: 'SENIOR' as const, todo: [], know: [], exam: true, ready: false, checks: [
    { text: 'Pass the exam', kind: 'exam' as const, done: true, on: '2026-02-01' }, { text: 'Serve 12 months', kind: 'months' as const, done: false, on: null, have: 4, need: 12 }], ...over })
  it('lists passed exams only, the ready ones first, with what is left', () => {
    const r = generateTrackRatingsReport(emptyReportData({ asOf: ASOF, members: [member(70), member(71), member(72)], trackRatings: [
      { capid: 70, track: 'Logistics', rating: 'TECHNICIAN', next: next({}) },
      { capid: 71, track: 'Safety', rating: 'TECHNICIAN', next: next({ ready: true, checks: [{ text: 'Pass the exam', kind: 'exam', done: true, on: '2026-03-01' }] }) },
      { capid: 72, track: 'Finance', rating: 'TECHNICIAN', next: next({ exam: false }) },
      { capid: 999, track: 'Finance', rating: 'TECHNICIAN', next: next({}) },
    ] }))
    expect(r.rows.map(x => [x['capid'], x['status'], x['left']])).toEqual([[71, 'Ready to ask', ''], [70, 'Exam passed', 'Serve 12 months (4 on record)']])
  })
})
