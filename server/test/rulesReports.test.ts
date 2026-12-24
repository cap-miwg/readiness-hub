import { describe, expect, it } from 'vitest'
import {
  generateAerospaceEducationReport,
  generateCadetProtectionReport,
  generateCommanderTermsReport,
  generateEncampmentReport,
  generateNearPromotionReport,
  generateOFlightReport,
  generatePromotionRequirementsReport,
  generateQCUAReport,
  generateQUAReport,
  generateTlcComplianceReport,
} from '../src/reports/generators.js'
import { buildTrainingIndex, getCadetProtectionStatus } from '../src/reports/helpers.js'
import { REPORTS_BY_ID } from '../src/reports/catalog.js'
import {
  emptyReportData,
  type JsonOrgStatsMetrics,
  type OrgInfo,
  type ReportData,
  type ReportMember,
} from '../src/reports/types.js'
import { ASOF, daysAgo, yearsAgo } from './rulesFixtures.js'

type Row = Record<string, unknown>
const BASIC = 'Cadet Protection - Basic Course'
const ADVANCED = 'Cadet Protection - Advanced Course'

function member(capid: number, over: Partial<ReportMember> = {}): ReportMember {
  return {
    capid, orgid: 200, nameLast: 'Test', nameFirst: `M${capid}`, fullName: `Capt Test, M${capid}`, rank: 'Capt',
    memberType: 'SENIOR', joined: yearsAgo(5), expiration: null, rankDate: yearsAgo(2), dobYear: 1986,
    ageAsofCompute: 40, isSeniorScope: true, isCadetScope: false, currentLevel: null, promotableOn: null,
    tigEligibleOn: null, nextAchvId: null, nextAchvPublicNumber: null, tigCompleteOn: null, hfzValidUntil: null,
    lastPromotionOn: null, phase: null, honorCredit: null, esExpiringCount: 0, ...over,
  }
}
const cadet = (capid: number, over: Partial<ReportMember> = {}): ReportMember =>
  member(capid, {
    memberType: 'CADET', rank: 'C/Amn', isSeniorScope: false, isCadetScope: true, ageAsofCompute: 15,
    joined: yearsAgo(2), nextAchvId: 2, ...over,
  })

const org = (orgid: number, type: string, unit = '205', nextLevel: number | null = 100): [number, OrgInfo] => [
  orgid, { orgid, region: 'GLR', wing: 'MI', unit, nextLevel, name: `Unit ${unit}`, type, scope: 'UNIT' },
]
const data = (over: Partial<ReportData>): ReportData =>
  emptyReportData({ asOf: ASOF, orgid: 200, orgs: new Map([org(200, 'COMPOSITE')]), ...over })
const people = (n: number, make: (capid: number, i: number) => ReportMember, from = 900300): ReportMember[] =>
  Array.from({ length: n }, (_, i) => make(from + i, i))

describe('Cadet Protection (CAPR 60-2 3.2, 3.3)', () => {
  const status = (rows: [string, Date][], over: Partial<ReportMember> = {}, needsAdvanced = false) =>
    getCadetProtectionStatus(
      member(900401, over),
      buildTrainingIndex(rows.map(([typeCrs, completed]) => ({ capid: 900401, typeCrs, completed }))),
      needsAdvanced,
      ASOF,
    )

  it('a later Advanced renews Basic once Basic is on record (3.2.4)', () => {
    const cp = status([[BASIC, yearsAgo(3)], [ADVANCED, daysAgo(100)]])
    expect(cp.basic).toMatchObject({ status: 'current', renewedBy: 'advanced' })
    expect(cp.isCompliant).toBe(true)
    // Basic is the prerequisite for Advanced (3.3), so Advanced alone does not stand in for it.
    expect(status([[ADVANCED, daysAgo(100)]]).basic.status).toBe('missing')
    // A newer Basic keeps its own date.
    expect(status([[BASIC, daysAgo(10)], [ADVANCED, daysAgo(100)]]).basic).toMatchObject({ lastCompleted: daysAgo(10), renewedBy: 'basic' })
  })

  it('Basic does not stand in for a duty that needs Advanced (3.3.1)', () => {
    expect(status([[BASIC, daysAgo(10)]], {}, true)).toMatchObject({ isCompliant: false, advanced: { status: 'missing' } })
  })

  it('new adults have 60 days, shown as due by (3.2.3)', () => {
    const fresh = status([], { joined: daysAgo(10) })
    expect(fresh.basic).toMatchObject({ status: 'due-by', daysRemaining: 50 })
    expect(fresh.isCompliant).toBe(true)
    expect(status([], { joined: daysAgo(60) }).basic.status).toBe('due-by')
    expect(status([], { joined: daysAgo(61) })).toMatchObject({ isCompliant: false, basic: { status: 'missing' } })
    // No grace for a cadet who turned 18.
    expect(status([], { joined: daysAgo(10), isSeniorScope: false, isCadetScope: true, ageAsofCompute: 18 }).basic.status).toBe('missing')
  })

  it('lists the due date in the report, after what is already overdue', () => {
    const rows = generateCadetProtectionReport(data({ members: [member(900402, { joined: daysAgo(10) }), member(900403)] })).rows
    expect(rows.map(r => r['status'])).toEqual(['Missing', 'Due By'])
  })
})

describe('TLC: two per cadet and composite squadron or flight (CAPR 60-1 2.3.2.5)', () => {
  it('exempts senior squadrons, groups, wings and regions', () => {
    const types = ['COMPOSITE', 'CADET', 'SENIOR', 'GROUP', 'WING', 'REGION', 'FLIGHT', 'FLIGHT']
    const orgs = new Map(types.map((t, i) => org(300 + i, t, String(300 + i))))
    const rows = generateTlcComplianceReport(
      data({
        descendants: true, orgs,
        members: [...types.map((_, i) => member(900410 + i, { orgid: 300 + i })), cadet(900420, { orgid: 306 })],
      }),
    ).rows as Row[]
    const by = new Map(rows.map(r => [r['orgid'], r['compliance']]))
    expect(types.map((_, i) => by.get(300 + i))).toEqual([
      'Needs TLC', 'Needs TLC', 'Exempt', 'Exempt', 'Exempt', 'Exempt', 'Needs TLC', 'Exempt',
    ])
  })
})

describe('encampment and orientation flights', () => {
  it('counts equivalent credit and ignores an undated row (CAPR 60-1 9.6)', () => {
    const rows = generateEncampmentReport(
      data({
        members: people(3, c => cadet(c)),
        encampmentCredits: new Set([900300]),
        cadetActivities: [
          { capid: 900301, type: 'ENCAMP', location: null, completed: null },
          { capid: 900302, type: 'ENCAMP', location: 'A', completed: yearsAgo(1) },
        ],
      }),
    ).rows as Row[]
    expect(new Map(rows.map(r => [r['capid'], r['hasEncampment']]))).toEqual(new Map([[900301, false], [900300, true], [900302, true]]))
  })

  it('counts glider flights and closes at 18 (CAPR 70-1 6.4.2)', () => {
    const flight = (capid: number, syllabus: string) => ({ capid, syllabus, fltDate: yearsAgo(1) })
    const rows = generateOFlightReport(
      data({
        members: [cadet(900300), cadet(900301), cadet(900302, { ageAsofCompute: 18 })],
        oflights: [flight(900300, '1'), flight(900300, '2'), flight(900300, '50'), flight(900300, '6'), flight(900300, '99')],
      }),
    ).rows as Row[]
    // Never flown and still able to comes first; closed comes last.
    expect(rows.map(r => r['capid'])).toEqual([900301, 900300, 900302])
    expect(rows[1]).toMatchObject({ gliderFlights: 3, gliderSyllabiDone: 2, totalPoweredFlights: 1, backSeatRides: 1, hasAnyFlight: true, eligibility: 'Open' })
    expect(rows[2]).toMatchObject({ eligibility: 'Closed at 18', isClosed: true })
  })
})

describe('cadet report details', () => {
  it('aerospace honor credits come from the honor credit rule, not aerospace alone', () => {
    const result = generateAerospaceEducationReport(
      data({
        members: [cadet(900300, { nextAchvId: 5, honorCreditAchievementIds: [1, 3] })],
        // Both aerospace halves of Achievement 2, without the leadership work.
        aeTaskCompletions: [{ capid: 900300, taskId: 334, completed: yearsAgo(1) }],
        cadetAchvAe: [{ capid: 900300, cadetAchvId: 2, aeScore: '90', aeDateP: yearsAgo(1) }],
      }),
    )
    const row = result.rows[0] as Row
    expect(row).toMatchObject({ module1: 'Both', totalHonorCredits: 2, phase: 'Phase II' })
    expect((row['modules'] as Row[]).map(m => m['honorCredit'])).toEqual([false, true, false, false, false, false, false])
    expect(REPORTS_BY_ID.get('aerospace-education')?.needs).toContain('memberCadetDetail')
  })

  it('phases follow the step being worked, and Spaatz is an award', () => {
    const rows = generatePromotionRequirementsReport(
      data({ members: [cadet(900300, { nextAchvId: 5 }), cadet(900301, { nextAchvId: 21 })] }),
    ).rows as Row[]
    expect(rows.map(r => [r['currentPhase'], r['nextPhase']])).toEqual([['Phase II', 'Phase II'], ['Phase IV', 'Spaatz Award']])
  })
})

describe('Quality Cadet Unit Award 2027', () => {
  const tlc = (capid: number) => ({ capid, typeCrs: 'TLC Basic', completed: yearsAgo(1) })
  const report = (over: Partial<ReportData>) => {
    const result = generateQCUAReport(data(over))
    return { row: result.rows[0] as Row, meta: result.meta! }
  }

  it('needs 10 cadets and two members with a current TLC to be eligible', () => {
    const members = [...people(10, c => cadet(c)), member(900350), member(900351)]
    expect(report({ members, training: [tlc(900350)] }).row).toMatchObject({ isEligible: false, awardStatus: 'Ineligible (< 2 current TLC)' })
    expect(report({ members, training: [tlc(900350), tlc(900351)] }).row).toMatchObject({ isEligible: true })
    expect(report({ members: members.slice(1), training: [tlc(900350), tlc(900351)] }).row['awardStatus']).toBe('Ineligible (< 10 cadets)')
  })

  it('has 11 criteria, with QPR met from the record or left to confirm', () => {
    const members = [...people(10, c => cadet(c)), ...people(10, c => member(c), 900350)]
    const none = report({ members })
    expect(none.meta).toMatchObject({ criteriaNeeded: 6, criteriaTotal: 11 })
    expect(Object.keys(none.row['criteria'] as Row)).toHaveLength(11)
    expect(none.row['qprTraining']).toBe('Confirm: 0% (0/10) on record')
    const qpr = (completed: Date) => ({ capid: 900350, typeCrs: 'QPR Suicide Prevention Training', completed })
    expect(report({ members, training: [qpr(daysAgo(300))] }).row['qprTraining']).toBe('Met: 10% (1/10)')
    expect(report({ members, training: [qpr(yearsAgo(2))] }).row['qprTraining']).toMatch(/^Confirm/)
  })

  it('compares unrounded: 44.8 percent is not 45', () => {
    // 13 of 29 is 44.8 percent.
    const members = people(29, (c, i) => cadet(c, { nextAchvId: i < 13 ? 5 : 2 }))
    expect(report({ members }).row['wrightBrothers']).toBe('Not met: 44.8% (13/29)')
  })

  it('leaves out new cadets still inside their first 8 weeks', () => {
    const members = [
      cadet(900300, { joined: new Date(2026, 8, 5) }), // promoted in time
      cadet(900301, { joined: new Date(2026, 8, 5) }), // 8 weeks gone, not promoted
      cadet(900302, { joined: daysAgo(20) }), // still has time
    ]
    const { row } = report({ members, achv1Approvals: [{ capid: 900300, approvedOn: new Date(2026, 9, 10) }] })
    expect((row['criteria'] as Record<string, Row>)['onboarding']).toMatchObject({ count: 1, total: 2 })
  })
})

describe('GLR Quality Unit Award (Supplement 2 to CAPR 39-3, 23.1)', () => {
  const stats = (senior: { total: number; renew: number }[], yearAgo: number | null, now: number): JsonOrgStatsMetrics =>
    ({
      monthlyData: senior.map((m, i) => {
        const b = { total: 0, new: 0, renew: 0, rejoin: 0 }
        return {
          date: new Date(2026, i, 1).toISOString(), label: '', senior: { ...b, ...m }, cadet: b, cadetSponsor: b, patron: b, combined: b, all: b,
        }
      }),
      metrics: { recruiting: null, retention: null, growth: null, seasonality: null, volatility: null, sustainability: null },
      summary: { currentTotal: now, yearAgoTotal: yearAgo, dataPointCount: senior.length, memberBreakdown: null },
    }) as JsonOrgStatsMetrics
  const report = (over: Partial<ReportData>): Row => generateQUAReport(data(over)).rows[0] as Row
  const trained = (capid: number) => ({ capid, typeCrs: BASIC, completed: daysAgo(30) })

  it('includes cadet squadrons', () => {
    expect(report({ orgs: new Map([org(200, 'CADET')]), members: [member(900300)] })['unitCategoryLabel']).toBe('Cadet Squadron')
  })

  it('passes the training half with new members and leaves the reports half to confirm', () => {
    const members = [member(900300), member(900301, { joined: daysAgo(20) }), cadet(900302), cadet(900303, { ageAsofCompute: 18 })]
    const ok = report({ members, training: [trained(900300), trained(900303)] })
    expect(ok['cadetProtection']).toBe('Training met (2/2); confirm inspections and reports')
    expect((ok['criteria'] as Record<string, Row>)['cadetProtection']).toMatchObject({ met: null, trainingMet: true })
    // "All members": a cadet of 18 counts, and a member past 30 days does too.
    expect(report({ members, training: [trained(900300)] })['cadetProtection']).toMatch(/^Not met: 50%/)
    expect(report({ members: [member(900301, { joined: daysAgo(40) })] })['cadetProtection']).toMatch(/^Not met/)
  })

  it('reads retention from seniors only and says no data instead of inventing one', () => {
    const at = (s: JsonOrgStatsMetrics) =>
      report({ members: [member(900300)], orgStats: { scoped: null, perUnit: new Map([[200, s]]) } })
    expect(at(stats([{ total: 10, renew: 0 }, { total: 10, renew: 0 }], null, 10))['retention']).toBe('No data')
    // 6 renewals, 4 lost: 60 percent.
    const low = at(stats([{ total: 10, renew: 3 }, { total: 6, renew: 3 }], 20, 20))
    expect(low['retention']).toBe('Not met: growth 0%, senior retention about 60%')
    expect(at(stats([{ total: 10, renew: 3 }, { total: 6, renew: 3 }], 20, 21))['retention']).toMatch(/^Met: growth 5%/)
  })

  it('a group that meets encampment staffing still has two cadet activities to confirm', () => {
    const staffed = { members: [member(900300)], cadetActivities: [{ capid: 900300, type: 'ENCAMP', location: null, completed: new Date(2026, 9, 5) }] }
    const met = (type: string) => (report({ ...staffed, orgs: new Map([org(200, type)]) })['criteria'] as Record<string, Row>)['encampmentSupport']?.['met']
    expect(met('GROUP')).toBeNull()
    expect(met('COMPOSITE')).toBe(true)
  })
})

describe('commander terms (CAPR 30-1 Table 1)', () => {
  const commander = (orgid: number, dateAssigned: Date | null) => ({
    orgid, capid: 900500 + orgid, rank: 'Maj', nameLast: 'Test', nameFirst: 'C', dateAssigned,
  })
  const result = generateCommanderTermsReport(
    data({
      orgs: new Map([org(1, 'WING', '001'), org(2, 'GROUP', '002'), org(3, 'COMPOSITE', '003'), org(4, 'CADET', '004'), org(5, 'FLIGHT', '005')]),
      commanders: [
        commander(1, new Date(2024, 5, 1)), commander(2, new Date(2023, 1, 1)), commander(3, new Date(2020, 0, 15)),
        commander(4, new Date(2026, 0, 1)), commander(5, null),
      ],
    }),
  )
  const by = new Map((result.rows as Row[]).map(r => [r['orgid'], r]))

  it('wing is 3 years and everything below it 4', () => {
    expect(by.get(1)).toMatchObject({ termEnds: '2027-06-01', statusKey: 'ends-soon', termYears: '3 years' })
    expect(by.get(2)).toMatchObject({ termEnds: '2027-02-01', statusKey: 'ends-soon', termYears: '4 years' })
    expect(by.get(4)).toMatchObject({ termEnds: '2030-01-01', statusKey: 'in-term' })
    expect(by.get(5)).toMatchObject({ termEnds: 'Not known', statusKey: 'no-date' })
  })

  it('a passed date is a question, never an accusation', () => {
    expect(by.get(3)?.['status']).toBe('Term date has passed: confirm the start date or an approved further term')
    const words = JSON.stringify(result).toLowerCase()
    expect(words).not.toMatch(/over limit|overdue|expired/)
    expect(result.meta?.['notes']).toContain('The assignment date comes from CAPWATCH and may not be the day the term began.')
    expect((result.rows as Row[]).map(r => r['orgid'])).toEqual([3, 2, 1, 4, 5])
  })
})

describe('near promotion', () => {
  it('says the Level II path is unknown instead of a task count', () => {
    const lp = (status: string, percent: number | null) => ({ percent, status, approvalStatus: null, date: null, pathId: 7, totalReq: 0, totalComp: 0, legacy: false })
    const m = member(900300, {
      rank: '2d Lt', rankDate: yearsAgo(3), seniorCurrentLevelNum: 1, seniorDuties: [], seniorTracks: [],
      levelProgress: { L1: lp('completed', 100), L2P1: lp('in-progress', null), L2P2: lp('not-started', null), L3: lp('not-started', 0), L4: lp('not-started', 0), L5: lp('not-started', 0) } as never,
    })
    expect(generateNearPromotionReport(data({ members: [m] })).rows[0]).toMatchObject({ tasksRemaining: null, blockingFactors: 'Level II path not on record' })
  })
})
