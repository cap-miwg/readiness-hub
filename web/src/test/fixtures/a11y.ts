/*
 * Area H fixtures: the page-level API responses the accessibility sweep
 * (src/test/a11y.pages.test.tsx) renders every page against, plus the MSW
 * handlers that serve them. Self-contained by design (TEST_PLAN.md ground
 * rule 1): it reuses only the shell-level fixtures in ../fixtures.ts and never
 * imports another area's fixture module, so parallel writers cannot collide.
 *
 * Every identity here is fictional (example.org mailboxes, made-up names and
 * CAPIDs); no DOB is served anywhere. The data is shaped to reach every branch
 * the sweep needs to see: a past-due membership, an expired ES qualification,
 * a cross-unit duty, a single point of failure, a cleared finding, a vacant
 * org-chart position, a down vehicle, a sideloaded adoption report, one
 * failed ingest run. Dates are chosen against the sweep's fixed clock,
 * A11Y_NOW_ISO, so "past due" and "within 30 days" are deterministic.
 */
import { http, HttpResponse, type RequestHandler } from 'msw'
import type {
  AdminAnnouncementsResponse,
  AdminSettingsResponse,
  AdoptionResponse,
  AuditResponse,
  CadetRow,
  CadetsResponse,
  FindingsResponse,
  IngestRunSummary,
  MeResponse,
  MemberAchievementDetailResponse,
  MemberEsTreeResponse,
  MemberLevelDetailResponse,
  MemberProfileResponse,
  OrgChartResponse,
  OverviewResponse,
  SeniorLevelId,
  SeniorRow,
  SeniorsResponse,
  StrengthPoint,
  UsageResponse,
} from '@shared/contracts'
import type { LogisticsResponse } from '@shared/logisticsContracts'
import type { ParticipationResponse } from '@shared/participationContracts'
import type { ReportResult, ReportsListResponse } from '@shared/reportContracts'
import { findings as sharedFindings, me as sharedMe, SQUADRON_ORGID, WING_ORGID } from '../fixtures'

/** The sweep's fixed clock (TEST_PLAN.md ground rule 5). */
export const A11Y_NOW_ISO = '2026-09-02T15:00:00Z'

/**
 * The production shell: same admin as the shared `me`, signed in through
 * Google. The shared fixture is dev-auth, which renders Layout's dev-mode
 * banner; the sweep checks that banner in its own test rather than on every
 * page.
 */
export const meGoogle: MeResponse = { ...sharedMe, authMode: 'google' }

// --- Derived payload aliases (indexed off the contracts, never re-declared) ---

type EsAnalysis = OverviewResponse['es']
type OrgStats = NonNullable<OverviewResponse['orgStats']>
type MetricExplanation = NonNullable<OrgStats['metrics']['recruiting']>['explanation']
type LevelsProgress = NonNullable<SeniorRow['levelProgress']>
type LevelProgress = LevelsProgress[SeniorLevelId]
type SeniorPromotion = NonNullable<SeniorRow['promotion']>
type SeniorDetail = NonNullable<MemberProfileResponse['detail']['senior']>
type CadetDetail = NonNullable<MemberProfileResponse['detail']['cadet']>
type EsQual = MemberProfileResponse['detail']['esAll'][number]
type OrgChartNode = NonNullable<OrgChartResponse['orgchart']>

const SQUADRON_NAME = 'MONROE COMPOSITE SQUADRON'
const WING_NAME = 'MICHIGAN WING HQ'

// --- Members (three seniors, three cadets; the same people everywhere) ---

export const SENIOR_CAPID = 900010 // Capt Doe, Jane (SET-rated, cross-unit duty, SPOF holder)
const SENIOR2_CAPID = 737011 // 2d Lt Roe, Richard (promotable, expired qual, missing track)
const SENIOR3_CAPID = 737012 // SM Poe, Pat (membership past due)
export const CADET_CAPID = 737020 // C/SSgt Adams, Casey (READY, honor credit)
const CADET2_CAPID = 737021 // C/Amn Baker, Devon (time pending)
const CADET3_CAPID = 737022 // C/TSgt Chen, Riley (HFZ lapsed, expired qual, cross-unit duty)

// --- Emergency Services analysis ---

const esSquadron: EsAnalysis = {
  orgid: SQUADRON_ORGID,
  memberCount: 29,
  teams: {
    fieldOps: {
      name: 'Field Operations',
      shortName: 'Field Ops',
      icon: 'Users',
      canField: true,
      canFieldGround: true,
      canFieldUDF: true,
      groundTeamsFieldable: 1,
      udfTeamsFieldable: 1,
      positionCounts: { GTL: 1, GTM1: 2, GTM2: 1, GTM3: 3, UDF: 2, GBD: 0 },
      gaps: ['Need GBD'],
      qualifiedMembers: [
        { capid: SENIOR_CAPID, name: 'Doe, Jane', rank: 'Capt', positions: ['GTL', 'GTM3', 'UDF'] },
        { capid: SENIOR3_CAPID, name: 'Poe, Pat', rank: 'SM', positions: ['GTM3'] },
        { capid: CADET_CAPID, name: 'Adams, Casey', rank: 'C/SSgt', positions: ['GTM3', 'UDF'] },
      ],
      color: 'green',
    },
    aircrew: {
      name: 'Air Operations',
      shortName: 'Aircrew',
      icon: 'Plane',
      canField: false,
      teamsFieldable: 0,
      positionCounts: { MP: 0, TMP: 0, MS: 1, MO: 1, AP: 0, AOBD: 0 },
      gaps: ['Need 1 pilot'],
      qualifiedMembers: [{ capid: SENIOR2_CAPID, name: 'Roe, Richard', rank: '2d Lt', positions: ['MS', 'MO'] }],
      color: 'red',
    },
    suas: {
      name: 'sUAS Operations',
      shortName: 'sUAS',
      icon: 'Camera',
      canField: true,
      teamsFieldable: 1,
      positionCounts: { UASMP: 1, UAST: 1 },
      gaps: [],
      qualifiedMembers: [{ capid: SENIOR_CAPID, name: 'Doe, Jane', rank: 'Capt', positions: ['UASMP', 'UAST'] }],
      color: 'green',
    },
    missionBase: {
      name: 'Mission Base',
      shortName: 'Mission Base',
      icon: 'Radio',
      isStaffing: true,
      qualifiedCount: 3,
      positionsCovered: 3,
      totalPositionTypes: 8,
      hasMinimum: true,
      positionCounts: { MSO: 1, MRO: 1, CUL: 1, LSC: 0, PSC: 0, FASC: 0, GBD: 0, AOBD: 0 },
      gaps: ['Need PSC'],
      qualifiedMembers: [
        { capid: SENIOR_CAPID, name: 'Doe, Jane', rank: 'Capt', positions: ['MSO'] },
        { capid: SENIOR2_CAPID, name: 'Roe, Richard', rank: '2d Lt', positions: ['MRO', 'CUL'] },
      ],
      color: 'amber',
    },
    command: {
      name: 'Command Staff',
      shortName: 'Command',
      icon: 'Shield',
      isStaffing: true,
      qualifiedCount: 1,
      positionsCovered: 1,
      totalPositionTypes: 4,
      hasIC: false,
      sectionChiefCount: 1,
      positionCounts: { IC3: 0, IC2: 0, IC1: 0, OSC: 1 },
      gaps: ['Need IC'],
      qualifiedMembers: [{ capid: SENIOR_CAPID, name: 'Doe, Jane', rank: 'Capt', positions: ['OSC'] }],
      color: 'amber',
    },
  },
  qualifications: {
    byStatus: { active: 14, training: 5, expired: 1 },
    byFunctionalArea: {
      'Ground Ops': { active: 8, training: 3, expired: 1 },
      'Air Ops': { active: 2, training: 0, expired: 0 },
      'Mission Base': { active: 4, training: 2, expired: 0 },
    },
    expiringWithin90Days: [
      {
        capid: SENIOR_CAPID,
        name: 'Doe, Jane',
        rank: 'Capt',
        qualification: 'GTM3 - Ground Team Member 3',
        achvId: 57,
        expiration: '2026-09-20',
        daysUntil: 18,
        urgency: 'critical',
      },
      {
        capid: SENIOR3_CAPID,
        name: 'Poe, Pat',
        rank: 'SM',
        qualification: 'GTM3 - Ground Team Member 3',
        achvId: 57,
        expiration: '2026-10-25',
        daysUntil: 53,
        urgency: 'warning',
      },
    ],
    missingGES: [{ capid: CADET2_CAPID, name: 'Baker, Devon', rank: 'C/Amn' }],
    healthRatio: 0.7,
  },
  evaluators: {
    available: [
      { capid: SENIOR_CAPID, name: 'Doe, Jane', rank: 'Capt', canEvaluate: [{ achvId: 55, name: 'GTL' }] },
    ],
    qualsCovered: [55],
    gaps: ['UDF', 'MS'],
    coverage: 40,
    evaluatorCount: 1,
  },
  pipeline: {
    nearQualification: [],
    activeTraining: [
      {
        capid: SENIOR3_CAPID,
        name: 'Poe, Pat',
        rank: 'SM',
        qualification: 'GTM2 - Ground Team Member 2',
        achvId: 56,
        position: 'GTM2',
      },
      {
        capid: CADET3_CAPID,
        name: 'Chen, Riley',
        rank: 'C/TSgt',
        qualification: 'GTM3 - Ground Team Member 3',
        achvId: 57,
        position: 'GTM3',
      },
      {
        capid: SENIOR2_CAPID,
        name: 'Roe, Richard',
        rank: '2d Lt',
        qualification: 'MP - Mission Pilot',
        achvId: 80,
        position: 'MP',
      },
    ],
  },
  risks: {
    singlePointsOfFailure: [
      {
        position: 'GTL',
        positionName: 'Ground Team Leader',
        member: 'Capt Doe, Jane',
        capid: SENIOR_CAPID,
        impact: 'The ground team cannot field without this one member',
        severity: 'high',
      },
    ],
    criticalGaps: ['No Incident Commander'],
    recommendations: [
      {
        priority: 'critical',
        area: 'Command',
        recommendation: 'Qualify an Incident Commander',
        impact: 'Enables independent mission operations',
      },
      {
        priority: 'medium',
        area: 'Aircrew',
        recommendation: 'Recruit or train a Mission Pilot',
        impact: 'Restores aircrew capability',
      },
    ],
  },
  readinessScore: 66,
  readinessRating: 'good',
  readinessComponents: {
    teamScore: 62,
    qualScore: 70,
    evaluatorScore: 40,
    riskScore: 75,
    pipelineScore: 80,
    teamScores: { fieldOps: 80, aircrew: 20, suas: 100, missionBase: 45, command: 30 },
  },
  quickSummary: 'Can field one ground team and one UDF team; no aircrew and no Incident Commander.',
}

/** The wing view: the server strips member names above single-unit scope (D9). */
const esWing: EsAnalysis = {
  ...esSquadron,
  orgid: WING_ORGID,
  memberCount: 1232,
  teams: {
    fieldOps: { ...esSquadron.teams.fieldOps, qualifiedMembers: [], groundTeamsFieldable: 6, udfTeamsFieldable: 4 },
    aircrew: { ...esSquadron.teams.aircrew, qualifiedMembers: [], canField: true, teamsFieldable: 2, gaps: [] },
    suas: { ...esSquadron.teams.suas, qualifiedMembers: [] },
    missionBase: { ...esSquadron.teams.missionBase, qualifiedMembers: [], qualifiedCount: 22 },
    command: { ...esSquadron.teams.command, qualifiedMembers: [], hasIC: true, qualifiedCount: 5, gaps: [] },
  },
  qualifications: {
    ...esSquadron.qualifications,
    expiringWithin90Days: esSquadron.qualifications.expiringWithin90Days.map(q => ({ ...q, name: '' })),
    missingGES: esSquadron.qualifications.missingGES.map(m => ({ ...m, name: '' })),
  },
  evaluators: {
    ...esSquadron.evaluators,
    available: esSquadron.evaluators.available.map(e => ({ ...e, name: '' })),
  },
  pipeline: {
    nearQualification: [],
    activeTraining: esSquadron.pipeline.activeTraining.map(t => ({ ...t, name: '' })),
  },
  risks: {
    ...esSquadron.risks,
    singlePointsOfFailure: [
      {
        position: 'AOBD',
        positionName: 'Air Operations Branch Director',
        capid: 0,
        impact: 'Air operations depend on one qualified member',
        severity: 'medium',
      },
    ],
  },
  readinessScore: 74,
  quickSummary: 'Can field six ground teams and two aircrews; Incident Commander available.',
}

// --- Recruiting and retention ---

function explanation(label: string): MetricExplanation {
  return {
    label,
    shortDesc: `${label}, in one line.`,
    fullDesc: `${label}, explained in full for the methodology disclosure.`,
  }
}

const orgStats: OrgStats = {
  monthlyData: [],
  metrics: {
    recruiting: {
      totalInPeriod: 14,
      monthlyAverage: 1.2,
      trend: 'increasing',
      trendPercent: 8,
      explanation: explanation('Recruiting rate'),
    },
    retention: {
      renewalsInPeriod: 22,
      estimatedAttrition: 3,
      annualizedAttritionRate: 12,
      retentionRate: 88,
      healthIndicator: 'healthy',
      explanation: explanation('Retention rate'),
      attritionExplanation: explanation('Attrition rate'),
    },
    growth: {
      netChangeInPeriod: 3,
      totalRecruited: 14,
      replacementNeeded: 11,
      growthContribution: 3,
      growthRatio: 1.27,
      status: 'growing',
      explanation: explanation('Net growth'),
    },
    seasonality: null,
    volatility: {
      standardDeviation: 1.4,
      coefficientOfVariation: 5,
      maxMonthlySwing: 3,
      stabilityRating: 'stable',
      explanation: explanation('Roster stability'),
    },
    sustainability: {
      overallScore: 72,
      components: { recruiting: 68, retention: 88, growth: 60, stability: 75 },
      rating: 'good',
      summary: 'Healthy retention carries a modest recruiting pace.',
      focusArea: { name: 'growth', score: 60, label: 'Growth' },
      explanation: explanation('Sustainability'),
    },
  },
  summary: {
    currentTotal: 29,
    yearAgoTotal: 26,
    dataPointCount: 24,
    memberBreakdown: { senior: 14, cadet: 13, cadetSponsor: 1, patron: 1, combined: 27, all: 29 },
  },
}

function strengthSeries(startYear: number, startMonth: number, totals: readonly number[]): StrengthPoint[] {
  return totals.map((total, i) => {
    const m = startMonth - 1 + i
    const year = startYear + Math.floor(m / 12)
    const month = (m % 12) + 1
    const cadet = Math.round(total * 0.45)
    return { month: `${year}-${String(month).padStart(2, '0')}`, total, senior: total - cadet, cadet }
  })
}

const squadronSeries = strengthSeries(2024, 9, [
  24, 24, 25, 25, 26, 26, 26, 27, 26, 26, 27, 26, 26, 27, 27, 28, 28, 28, 29, 29, 28, 29, 29, 29,
])

// --- Unit Overview ---

export const overviewSquadron: OverviewResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  scope: 'self',
  org: {
    orgid: SQUADRON_ORGID,
    name: SQUADRON_NAME,
    unit: '104',
    unitLabel: 'GLR-MI-104',
    wing: 'MI',
    region: 'GLR',
    type: 'SQUADRON',
  },
  viewMode: 'operational',
  totals: { members: 29, seniors: 14, cadets: 13, unitsInScope: 1 },
  es: esSquadron,
  orgStats,
  comparison: null,
  meetingLine: 'Meets Thursdays 18:30, Monroe Armory',
  strengthDelta12mo: 3,
  strengthSeries: squadronSeries,
}

export const overviewWingAggregate: OverviewResponse = {
  orgid: WING_ORGID,
  descendants: true,
  scope: 'subtree',
  org: {
    orgid: WING_ORGID,
    name: WING_NAME,
    unit: '001',
    unitLabel: 'GLR-MI-001',
    wing: 'MI',
    region: 'GLR',
    type: 'WING',
  },
  viewMode: 'aggregate',
  totals: { members: 1232, seniors: 700, cadets: 532, unitsInScope: 41 },
  es: esWing,
  orgStats: {
    ...orgStats,
    summary: {
      currentTotal: 1232,
      yearAgoTotal: 1244,
      dataPointCount: 24,
      memberBreakdown: { senior: 700, cadet: 532, cadetSponsor: 40, patron: 18, combined: 1232, all: 1290 },
    },
  },
  comparison: [
    {
      orgid: SQUADRON_ORGID,
      name: SQUADRON_NAME,
      unitLabel: 'GLR-MI-104',
      memberCount: 29,
      seniorCount: 14,
      cadetCount: 13,
      readinessScore: 66,
      readinessRating: 'good',
      quickSummary: 'Can field one ground team; no aircrew.',
      sustainabilityScore: 72,
      sustainabilityRating: 'good',
      retentionRate: 88,
      recruitingMonthlyAverage: 1.2,
      growthStatus: 'growing',
    },
    {
      orgid: 491,
      name: 'ANN ARBOR COMPOSITE SQUADRON',
      unitLabel: 'GLR-MI-205',
      memberCount: 41,
      seniorCount: 18,
      cadetCount: 23,
      readinessScore: 48,
      readinessRating: 'needs-attention',
      quickSummary: 'Cannot field a ground team; aircrew available.',
      sustainabilityScore: 58,
      sustainabilityRating: 'fair',
      retentionRate: 79,
      recruitingMonthlyAverage: 2.1,
      growthStatus: 'declining',
    },
    {
      orgid: 492,
      name: 'GRAND RAPIDS CADET SQUADRON',
      unitLabel: 'GLR-MI-310',
      memberCount: 22,
      seniorCount: 6,
      cadetCount: 16,
      readinessScore: 55,
      readinessRating: 'fair',
      quickSummary: 'Can field one UDF team.',
      sustainabilityScore: null,
      sustainabilityRating: null,
      retentionRate: null,
      recruitingMonthlyAverage: null,
      growthStatus: null,
    },
  ],
  meetingLine: null,
  strengthDelta12mo: -12,
  strengthSeries: strengthSeries(2024, 9, [
    1260, 1258, 1255, 1250, 1248, 1245, 1244, 1246, 1250, 1247, 1244, 1244, 1240, 1238, 1236, 1235,
    1238, 1240, 1236, 1234, 1233, 1232, 1233, 1232,
  ]),
}

/** The shared queue plus one cleared finding, so the Manage findings modal shows its Handled list. */
export const findingsWithCleared: FindingsResponse = {
  ...sharedFindings,
  clearedFindings: [
    {
      id: 'spof-gtl',
      category: 'action',
      text: 'Ground Team Leader is held by exactly one qualified member.',
      href: `/unit?orgid=${SQUADRON_ORGID}&section=es`,
      actionLabel: 'View position',
      rank: 0,
      ack: {
        actorName: 'Maj Roe, Richard',
        reason: 'Second GTL is in training, expected October.',
        createdAt: '2026-08-30T14:05:00.000Z',
      },
    },
  ],
}

export const participation: ParticipationResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  recorded: true,
  monthly: [
    '2025-09',
    '2025-10',
    '2025-11',
    '2025-12',
    '2026-01',
    '2026-02',
    '2026-03',
    '2026-04',
    '2026-05',
    '2026-06',
    '2026-07',
    '2026-08',
  ].map((month, i) => ({
    month,
    meetings: i === 3 ? 2 : 4,
    avgAttendanceRate: 0.68 + (i % 5) * 0.04,
    guests: i % 3,
  })),
  last90: { meetings: 11, avgRate: 0.78, guests: 3 },
  quietMembers: {
    count: 2,
    members: [
      { capid: SENIOR3_CAPID, fullName: 'SM Poe, Pat', lastPresentOn: '2026-05-14' },
      { capid: CADET2_CAPID, fullName: 'C/Amn Baker, Devon', lastPresentOn: null },
    ],
  },
}

export const logistics: LogisticsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  recorded: true,
  vehicles: [
    {
      capId: '12345',
      make: 'Ford',
      year: '2014',
      type: 'VAN',
      roadable: false,
      odometer: 98000,
      lastUsedOn: '2026-06',
      lastMaintOn: '2026-05-20',
      miles90: 0,
    },
    {
      capId: '12346',
      make: 'Chevrolet',
      year: '2019',
      type: 'VAN',
      roadable: true,
      odometer: 41000,
      lastUsedOn: '2026-08',
      lastMaintOn: '2026-07-11',
      miles90: 420,
    },
  ],
  vehicleSummary: { total: 2, roadable: 1, downCount: 1, unusedIn60d: 1 },
  equipment: [
    {
      assetCode: 'E-1001',
      noun: 'Radio, handheld',
      make: 'Motorola',
      model: 'XPR 7550',
      inService: '2019',
      status: 'In Service',
      issuedOn: '2024-02-01',
    },
  ],
  equipmentSummary: {
    total: 37,
    byStatus: [
      { status: 'In Service', count: 30 },
      { status: 'Unserviceable', count: 5 },
      { status: '', count: 2 },
    ],
    issuedCount: 18,
  },
  property: [{ propCode: 'P-01', propType: 'Armory (shared)', city: 'Monroe', state: 'MI' }],
}

export const adoptionSquadron: AdoptionResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  unitKey: 'MI-104',
  units: [
    {
      unit: 'MI-104',
      rosterCount: 29,
      totalAccounts: 24,
      activeUsers: 18,
      recentLogin: 16,
      gmailActive: 15,
      driveActive: 9,
      adoptionRate: '62%',
      collectionDate: '2026-08-25',
    },
  ],
  users: [
    {
      unit: 'MI-104',
      email: 'jane.doe@example.org',
      fullName: 'Jane Doe',
      isActiveUser: true,
      hasRecentLogin: true,
      lastLoginDate: '2026-08-24',
      hasGmailActivity: true,
      hasDriveActivity: false,
      collectionDate: '2026-08-25',
    },
    {
      unit: 'MI-104',
      email: 'pat.poe@example.org',
      fullName: 'Pat Poe',
      isActiveUser: false,
      hasRecentLogin: false,
      lastLoginDate: null,
      hasGmailActivity: false,
      hasDriveActivity: null,
      collectionDate: '2026-08-25',
    },
  ],
}

export const adoptionWing: AdoptionResponse = {
  orgid: WING_ORGID,
  descendants: true,
  unitKey: 'MI-001',
  units: [
    ...adoptionSquadron.units,
    {
      unit: 'MI-205',
      rosterCount: 41,
      totalAccounts: 38,
      activeUsers: 20,
      recentLogin: 19,
      gmailActive: 17,
      driveActive: 12,
      adoptionRate: null,
      collectionDate: '2026-08-25',
    },
  ],
  users: [],
}

// --- Rosters ---

function level(
  status: LevelProgress['status'],
  percent: number,
  totalReq: number,
  totalComp: number,
  date: string | null,
): LevelProgress {
  return {
    percent,
    status,
    approvalStatus: status === 'completed' ? 'approved' : status === 'pending' ? 'pending' : null,
    date,
    pathId: 1,
    totalReq,
    totalComp,
    legacy: false,
  }
}

const notStarted = level('not-started', 0, 0, 0, null)

const seniorLevels: LevelsProgress = {
  L1: level('completed', 100, 5, 5, '2019-03-02'),
  L2P1: level('completed', 100, 8, 8, '2020-06-14'),
  L2P2: level('completed', 100, 6, 6, '2021-09-30'),
  L3: level('in-progress', 58, 12, 7, null),
  L4: notStarted,
  L5: notStarted,
}

const seniorPromotion: SeniorPromotion = {
  currentRank: 'Capt',
  nextRank: 'Maj',
  rankDate: '2024-03-02',
  tigMonthsCurrent: 30,
  tigMonthsRequired: 48,
  eligibleDate: '2028-03-02',
  isTigMet: false,
  levelRequired: 'Level 3',
  levelCurrent: 'Level 2',
  isLevelMet: false,
  dutyReq: null,
  isDutyMet: true,
  dutyStatusString: 'N/A',
  currentDutyMonths: 30,
  membershipMonthsRequired: null,
  membershipMonthsCurrent: 96,
  isMembershipMet: true,
  isEligible: false,
}

export const seniorRows: SeniorRow[] = [
  {
    capid: SENIOR_CAPID,
    orgid: SQUADRON_ORGID,
    fullName: 'Capt Doe, Jane',
    nameLast: 'Doe',
    nameFirst: 'Jane',
    rank: 'Capt',
    memberType: 'SENIOR',
    joined: '2018-09-01',
    expiration: '2027-03-31',
    rankDate: '2024-03-02',
    currentLevel: 'Level 2',
    levelProgress: seniorLevels,
    duties: [
      {
        duty: 'DEPUTY COMMANDER FOR SENIORS',
        asst: false,
        heldAtOrgid: SQUADRON_ORGID,
        functArea: 'CC',
        lvl: 'SQ',
        source: 'senior',
      },
      {
        duty: 'INFORMATION TECHNOLOGIES OFFICER',
        asst: true,
        heldAtOrgid: WING_ORGID,
        functArea: 'IT',
        lvl: 'WG',
        source: 'senior',
      },
    ],
    tracks: [
      { track: 'INFORMATION TECHNOLOGY', trackLevel: 'SENIOR' },
      { track: 'COMMAND', trackLevel: 'TECHNICIAN' },
    ],
    promotion: seniorPromotion,
    promotable: false,
    promotableOn: '2028-03-02',
    tigEligibleOn: '2028-03-02',
    esCounts: { active: 3, training: 1, expired: 0, missing: 0, notApproved: 0 },
    esExpiringCount: 1,
    setRated: true,
  },
  {
    capid: SENIOR2_CAPID,
    orgid: SQUADRON_ORGID,
    fullName: '2d Lt Roe, Richard',
    nameLast: 'Roe',
    nameFirst: 'Richard',
    rank: '2d Lt',
    memberType: 'SENIOR',
    joined: '2022-11-12',
    expiration: '2026-09-20',
    rankDate: '2025-02-01',
    currentLevel: 'Level 1',
    levelProgress: {
      L1: level('completed', 100, 5, 5, '2023-04-01'),
      L2P1: level('pending', 100, 8, 8, null),
      L2P2: notStarted,
      L3: notStarted,
      L4: notStarted,
      L5: notStarted,
    },
    duties: [
      {
        duty: 'AEROSPACE EDUCATION OFFICER',
        asst: false,
        heldAtOrgid: SQUADRON_ORGID,
        functArea: 'AE',
        lvl: 'SQ',
        source: 'senior',
      },
    ],
    tracks: [],
    promotion: {
      ...seniorPromotion,
      currentRank: '2d Lt',
      nextRank: '1st Lt',
      rankDate: '2025-02-01',
      tigMonthsCurrent: 19,
      tigMonthsRequired: 18,
      eligibleDate: '2026-08-01',
      isTigMet: true,
      levelRequired: 'Level 2',
      levelCurrent: 'Level 2',
      isLevelMet: true,
      isEligible: true,
    },
    promotable: true,
    promotableOn: '2026-08-01',
    tigEligibleOn: '2026-08-01',
    esCounts: { active: 0, training: 0, expired: 1, missing: 0, notApproved: 0 },
    esExpiringCount: 0,
    setRated: false,
  },
  {
    capid: SENIOR3_CAPID,
    orgid: SQUADRON_ORGID,
    fullName: 'SM Poe, Pat',
    nameLast: 'Poe',
    nameFirst: 'Pat',
    rank: 'SM',
    memberType: 'SENIOR',
    joined: '2025-08-15',
    expiration: '2026-08-15',
    rankDate: '2025-08-15',
    currentLevel: null,
    levelProgress: {
      L1: level('in-progress', 40, 5, 2, null),
      L2P1: notStarted,
      L2P2: notStarted,
      L3: notStarted,
      L4: notStarted,
      L5: notStarted,
    },
    duties: [],
    tracks: [{ track: 'LOGISTICS', trackLevel: 'NONE' }],
    promotion: null,
    promotable: false,
    promotableOn: null,
    tigEligibleOn: null,
    esCounts: { active: 1, training: 2, expired: 0, missing: 0, notApproved: 0 },
    esExpiringCount: 1,
    setRated: false,
  },
]

export const seniors: SeniorsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  total: 3,
  promotableCount: 1,
  levelChips: [
    { level: 'L1', complete: 2, incomplete: 1 },
    { level: 'L2P1', complete: 1, incomplete: 2 },
    { level: 'L2P2', complete: 1, incomplete: 2 },
    { level: 'L3', complete: 0, incomplete: 3 },
    { level: 'L4', complete: 0, incomplete: 3 },
    { level: 'L5', complete: 0, incomplete: 3 },
  ],
  rows: seniorRows,
}

const noEs = { active: 0, training: 0, expired: 0, missing: 0, notApproved: 0 }

export const cadetRows: CadetRow[] = [
  {
    capid: CADET_CAPID,
    orgid: SQUADRON_ORGID,
    fullName: 'C/SSgt Adams, Casey',
    nameLast: 'Adams',
    nameFirst: 'Casey',
    rank: 'C/SSgt',
    memberType: 'CADET',
    joined: '2025-01-10',
    expiration: '2027-01-31',
    phase: '2',
    state: 'READY',
    stateMessage: 'All requirements complete; awaiting the promotion board.',
    nextAchvId: 6,
    nextAchvPublicNumber: 5,
    tigCompleteOn: '2026-08-01',
    hfzValidUntil: '2026-12-01',
    lastPromotionOn: '2026-06-06',
    daysSincePromotion: 88,
    honorCredit: true,
    honorCreditCount: 2,
    duties: [{ duty: 'CADET FLIGHT SERGEANT', asst: false, heldAtOrgid: SQUADRON_ORGID }],
    esCounts: { active: 1, training: 0, expired: 0, missing: 0, notApproved: 0 },
    nextReqSummary: [
      { key: 'leadershipTest', category: 'leadership', completed: true },
      { key: 'drillTest', category: 'leadership', completed: true },
      { key: 'aerospaceTest', category: 'aerospace', completed: true },
      { key: 'physicalFitness', category: 'fitness', completed: true },
      { key: 'characterDevelopment', category: 'character', completed: true },
      { key: 'activeParticipation', category: 'character', completed: true },
    ],
  },
  {
    capid: CADET2_CAPID,
    orgid: SQUADRON_ORGID,
    fullName: 'C/Amn Baker, Devon',
    nameLast: 'Baker',
    nameFirst: 'Devon',
    rank: 'C/Amn',
    memberType: 'CADET',
    joined: '2026-05-02',
    expiration: '2026-10-15',
    phase: '1',
    state: 'TIME_PENDING',
    stateMessage: 'Requirements complete; time in grade runs until 28 Sep.',
    nextAchvId: 2,
    nextAchvPublicNumber: 2,
    tigCompleteOn: '2026-09-28',
    hfzValidUntil: null,
    lastPromotionOn: '2026-08-03',
    daysSincePromotion: 30,
    honorCredit: false,
    honorCreditCount: 0,
    duties: [],
    esCounts: noEs,
    nextReqSummary: [
      { key: 'leadershipTest', category: 'leadership', completed: true },
      { key: 'aerospaceTest', category: 'aerospace', completed: true },
      { key: 'physicalFitness', category: 'fitness', completed: true },
      { key: 'characterDevelopment', category: 'character', completed: true },
      { key: 'timeInGrade', category: 'other', completed: false },
    ],
  },
  {
    capid: CADET3_CAPID,
    orgid: SQUADRON_ORGID,
    fullName: 'C/TSgt Chen, Riley',
    nameLast: 'Chen',
    nameFirst: 'Riley',
    rank: 'C/TSgt',
    memberType: 'CADET',
    joined: '2024-03-19',
    expiration: '2026-11-20',
    phase: '2',
    state: 'IN_PROGRESS',
    stateMessage: 'Working requirements for Achievement 6.',
    nextAchvId: 7,
    nextAchvPublicNumber: 6,
    tigCompleteOn: '2026-07-15',
    hfzValidUntil: '2026-07-30',
    lastPromotionOn: '2026-05-20',
    daysSincePromotion: 105,
    honorCredit: false,
    honorCreditCount: 0,
    duties: [{ duty: 'CADET SAFETY OFFICER', asst: true, heldAtOrgid: WING_ORGID }],
    esCounts: { active: 0, training: 1, expired: 1, missing: 0, notApproved: 0 },
    nextReqSummary: [
      { key: 'leadershipTest', category: 'leadership', completed: true },
      { key: 'aerospaceTest', category: 'aerospace', completed: false },
      { key: 'physicalFitness', category: 'fitness', completed: false },
      { key: 'characterDevelopment', category: 'character', completed: true },
    ],
  },
]

export const cadets: CadetsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  total: 3,
  tiles: {
    ready: 1,
    close: 1,
    ninetyPlusDays: 1,
    honorCredits: 2,
    phases: { '1': 1, '2': 2, '3': 0, '4': 0 },
  },
  rows: cadetRows,
}

// --- Member profiles ---

function esQual(
  achvId: number,
  name: string,
  functionalArea: string,
  status: EsQual['status'],
  expiration: string | null,
  extra: Partial<EsQual> = {},
): EsQual {
  return {
    achvId,
    name,
    functionalArea,
    status,
    statusRaw: status.toUpperCase(),
    completed: '2024-02-10',
    expiration,
    daysTilExpiration: expiration === null ? null : 400,
    isExpiringSoon: false,
    isSkillsEvaluator: false,
    originallyAccomplished: '2021-02-10',
    authDate: '2024-02-12',
    ...extra,
  }
}

const seniorQuals: EsQual[] = [
  esQual(55, 'GTL - Ground Team Leader', 'Ground Ops', 'Active', '2027-02-10', { isSkillsEvaluator: true }),
  esQual(57, 'GTM3 - Ground Team Member 3', 'Ground Ops', 'Active', '2026-09-20', {
    daysTilExpiration: 18,
    isExpiringSoon: true,
  }),
  esQual(64, 'UDF - Urban Direction Finding Team', 'Ground Ops', 'Active', '2027-06-01'),
  esQual(70, 'MSO - Mission Safety Officer', 'Mission Base', 'Training', null),
]

const seniorDetail: SeniorDetail = {
  capid: SENIOR_CAPID,
  nameFirst: 'Jane',
  nameLast: 'Doe',
  rank: 'Capt',
  orgid: SQUADRON_ORGID,
  memberUnitName: SQUADRON_NAME,
  duties: [
    {
      name: 'DEPUTY COMMANDER FOR SENIORS',
      isAsst: false,
      date: '2024-06-01',
      orgString: SQUADRON_NAME,
      displayName: 'Deputy Commander for Seniors',
      hasTrack: true,
      warningMsg: '',
    },
    {
      name: 'INFORMATION TECHNOLOGIES OFFICER',
      isAsst: true,
      date: '2023-01-15',
      orgString: WING_NAME,
      displayName: 'Information Technologies Officer (A)',
      hasTrack: true,
      warningMsg: '',
    },
    {
      name: 'AEROSPACE EDUCATION OFFICER',
      isAsst: true,
      date: '2026-01-15',
      orgString: SQUADRON_NAME,
      displayName: 'Aerospace Education Officer (A)',
      hasTrack: false,
      warningMsg: 'No Aerospace Education specialty track on record.',
    },
  ],
  tracks: [
    { name: 'INFORMATION TECHNOLOGY', level: 'SENIOR', date: '2022-05-10', hasDuty: true, warningMsg: '' },
    { name: 'COMMAND', level: 'TECHNICIAN', date: '2024-08-01', hasDuty: true, warningMsg: '' },
    {
      name: 'HISTORIAN',
      level: 'TECHNICIAN',
      date: '2020-03-03',
      hasDuty: false,
      warningMsg: 'No matching duty assignment',
    },
  ],
  seniorAwards: [{ award: 'Grover Loening', awardNo: '12345', completed: '2023-11-01' }],
  levelsProgress: seniorLevels,
  level2Track: 'Officer',
  currentLevel: 2,
  rankDate: '2024-03-02',
  promotion: seniorPromotion,
}

export const seniorProfile: MemberProfileResponse = {
  capid: SENIOR_CAPID,
  orgid: SQUADRON_ORGID,
  fullName: 'Capt Doe, Jane',
  nameLast: 'Doe',
  nameFirst: 'Jane',
  rank: 'Capt',
  memberType: 'SENIOR',
  joined: '2018-09-01',
  expiration: '2027-03-31',
  rankDate: '2024-03-02',
  age: 41,
  isSeniorScope: true,
  isCadetScope: false,
  currentLevel: 'Level 2',
  phase: null,
  promotion: { kind: 'senior', details: seniorPromotion },
  promotable: false,
  cadetState: null,
  esSummary: {
    counts: { active: 3, training: 1, expired: 0, missing: 0, notApproved: 0 },
    qualifications: seniorQuals,
  },
  esExpiringCount: 1,
  detail: { senior: seniorDetail, cadet: null, esDashboard: seniorQuals, esAll: seniorQuals },
  email: 'jane.doe@example.org',
  doNotContact: false,
}

const cadetQuals: EsQual[] = [
  esQual(53, 'GES - General Emergency Services', 'General', 'Active', null),
  esQual(57, 'GTM3 - Ground Team Member 3', 'Ground Ops', 'Active', '2027-05-01'),
]

const cadetRequirements: NonNullable<CadetDetail['nextRequirements']>['requirements'] = [
  { key: 'timeInGrade', label: 'Time in Grade', completed: true, value: '88 days (56 required)' },
  { key: 'leadershipTest', label: 'Leadership Test', completed: true, value: '92% on Jun 20, 2026' },
  { key: 'drillTest', label: 'Drill Test', completed: true, value: 'Passed' },
  { key: 'aerospaceTest', label: 'Aerospace Test', completed: true, value: '85% on Jul 2, 2026' },
  { key: 'physicalFitness', label: 'Physical Fitness (HFZ)', completed: true, value: 'HFZ passed Jun 4, 2026' },
  { key: 'characterDevelopment', label: 'Character Development', completed: true, value: 'Attended' },
  { key: 'activeParticipation', label: 'Active Participation', completed: true, value: null },
]

const cadetDetail: CadetDetail = {
  capid: CADET_CAPID,
  nameFirst: 'Casey',
  nameLast: 'Adams',
  orgid: SQUADRON_ORGID,
  unitName: SQUADRON_NAME,
  rank: 'C/SSgt',
  rankDate: '2026-06-06',
  cadetDuties: [{ duty: 'CADET FLIGHT SERGEANT', date: '2026-06-10', orgName: SQUADRON_NAME }],
  approvedAchievements: [1, 2, 3, 4, 5],
  currentAchievement: 5,
  currentAchievementName: 'Achievement 4 (Rickenbacker)',
  publicAchievementNumber: 4,
  nextAchievement: 6,
  nextAchievementName: 'Achievement 5',
  phase: 2,
  timeInGrade: { days: 88, weeks: 12, isEligible: true, eligibleOn: '2026-08-01' },
  tigCompleteOn: '2026-08-01',
  lastPromotionDate: '2026-06-06',
  hfz: {
    status: 'PASSED',
    message: 'Healthy Fitness Zone credit is current.',
    date: '2026-06-04',
    validUntil: '2026-12-01',
  },
  hfzValidUntil: '2026-12-01',
  promotion: { state: 'READY', message: 'All requirements complete; awaiting the promotion board.' },
  nextRequirements: {
    achievementId: 6,
    requirements: cadetRequirements,
    completed: cadetRequirements,
    pending: [],
    completionPercent: 100,
  },
  milestoneAwards: [{ award: 'Wright Brothers Award', awardNo: '98765', completed: '2026-01-15' }],
  honorCreditAchievements: [
    { achievementId: 2, earnedDate: '2025-06-01' },
    { achievementId: 3, earnedDate: '2025-09-12' },
  ],
  nextHonorCreditStatus: {
    earned: false,
    earnedDate: null,
    reason: 'Aerospace test below 80 percent',
    legacyDetails: { leadershipModule: true, aerospaceModule: true, leadershipTest: true, aerospaceTest: false },
  },
}

export const cadetProfile: MemberProfileResponse = {
  capid: CADET_CAPID,
  orgid: SQUADRON_ORGID,
  fullName: 'C/SSgt Adams, Casey',
  nameLast: 'Adams',
  nameFirst: 'Casey',
  rank: 'C/SSgt',
  memberType: 'CADET',
  joined: '2025-01-10',
  expiration: '2027-01-31',
  rankDate: '2026-06-06',
  age: 16,
  isSeniorScope: false,
  isCadetScope: true,
  currentLevel: null,
  phase: '2',
  promotion: { kind: 'cadet', readiness: cadetDetail.promotion },
  promotable: true,
  cadetState: 'READY',
  esSummary: {
    counts: { active: 1, training: 0, expired: 0, missing: 0, notApproved: 0 },
    qualifications: cadetQuals,
  },
  esExpiringCount: 0,
  detail: { senior: null, cadet: cadetDetail, esDashboard: cadetQuals, esAll: cadetQuals },
  email: null,
  doNotContact: false,
}

export const seniorLevelDetail: MemberLevelDetailResponse = {
  capid: SENIOR_CAPID,
  levelId: 'L3',
  name: 'Level 3',
  status: 'in-progress',
  approvalStatus: null,
  percent: 58,
  totalComp: 7,
  totalReq: 12,
  date: null,
  legacy: false,
  groups: [
    {
      groupName: 'Education',
      required: 4,
      completedCount: 3,
      tasks: [
        { taskId: 1, taskName: 'Officership Course', description: null, completed: true },
        { taskId: 2, taskName: 'Staff Officer Course', description: 'Complete in AXIS.', completed: true },
        { taskId: 3, taskName: 'Senior rating in a specialty track', description: null, completed: true },
        { taskId: 4, taskName: 'Region Staff College', description: null, completed: false },
      ],
    },
    {
      groupName: 'Service',
      required: 2,
      completedCount: 1,
      tasks: [
        { taskId: 5, taskName: '12 months in a duty assignment', description: null, completed: true },
        { taskId: 6, taskName: 'Serve on a wing or region staff', description: null, completed: false },
      ],
    },
  ],
}

export const cadetAchievementDetail: MemberAchievementDetailResponse = {
  capid: CADET_CAPID,
  achievementId: 6,
  publicNumber: 5,
  name: 'Achievement 5',
  rank: 'C/TSgt',
  approved: false,
  completed: 7,
  total: 7,
  completionPercent: 100,
  requirements: cadetRequirements,
}

export const seniorEsTree: MemberEsTreeResponse = {
  capid: SENIOR_CAPID,
  achvId: 55,
  name: 'GTL - Ground Team Leader',
  functionalArea: 'Ground Ops',
  prerequisites: [
    {
      achvId: 57,
      name: 'GTM3 - Ground Team Member 3',
      functionalArea: 'Ground Ops',
      held: true,
      prerequisites: [
        { achvId: 53, name: 'GES - General Emergency Services', functionalArea: null, held: true, prerequisites: [] },
      ],
    },
  ],
  steps: [
    {
      stepId: 1,
      stepName: 'Prerequisites',
      tasks: [
        {
          taskId: 100,
          taskName: 'GTM3 qualification',
          functionalArea: 'Ground Ops',
          completed: true,
          completedDate: '2024-01-15',
          expiration: null,
          status: 'ACTIVE',
        },
      ],
    },
    {
      stepId: 2,
      stepName: 'Advanced Training',
      tasks: [
        {
          taskId: 101,
          taskName: 'Ground Team Leader task guide',
          functionalArea: 'Ground Ops',
          completed: true,
          completedDate: '2024-02-01',
          expiration: null,
          status: 'ACTIVE',
        },
        {
          taskId: 102,
          taskName: 'Lead a training sortie',
          functionalArea: 'Ground Ops',
          completed: false,
          completedDate: null,
          expiration: null,
          status: null,
        },
      ],
    },
  ],
  eligible: true,
  reasons: [],
}

// --- Org chart ---

const orgchartRoot: OrgChartNode = {
  id: 'commander',
  title: 'Commander',
  type: 'senior',
  members: [{ capid: SENIOR2_CAPID, display: '2d Lt Roe, Richard', asst: false }],
  vacant: false,
  children: [
    {
      id: 'deputy',
      title: 'Deputy Commander for Seniors',
      type: 'senior',
      members: [{ capid: SENIOR_CAPID, display: 'Capt Doe, Jane', asst: false }],
      vacant: false,
      children: [
        {
          id: 'it',
          title: 'Information Technologies Officer',
          type: 'senior',
          members: [],
          vacant: true,
          children: [],
        },
      ],
    },
    { id: 'cdc', title: 'Deputy Commander for Cadets', type: 'senior', members: [], vacant: true, children: [] },
    {
      id: 'staff',
      title: "Commander's Staff",
      type: 'grouping',
      members: [],
      vacant: false,
      children: [
        {
          id: 'aeo',
          title: 'Aerospace Education Officer',
          type: 'senior',
          members: [{ capid: SENIOR2_CAPID, display: '2d Lt Roe, Richard', asst: false }],
          vacant: false,
          children: [],
        },
        {
          id: 'lg',
          title: 'Logistics Officer',
          type: 'senior',
          members: [{ capid: SENIOR3_CAPID, display: 'SM Poe, Pat (A)', asst: true }],
          vacant: false,
          children: [],
        },
      ],
    },
    {
      id: 'ccmdr',
      title: 'Cadet Commander',
      type: 'cadet',
      members: [{ capid: CADET_CAPID, display: 'C/SSgt Adams, Casey', asst: false }],
      vacant: false,
      children: [
        {
          id: 'c_first',
          title: 'Cadet First Sergeant',
          type: 'cadet',
          members: [{ capid: null, display: 'Position not staffed', asst: false }],
          vacant: false,
          children: [],
        },
      ],
    },
  ],
}

export const orgchart: OrgChartResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  scope: 'self',
  orgchart: orgchartRoot,
}

// --- Reports ---

export const REPORT_ID = 'es-expirations'

export const reportsList: ReportsListResponse = {
  reports: [
    {
      id: REPORT_ID,
      title: 'ES Qualification Expirations',
      description: 'Emergency Services qualifications expiring within 90 days.',
      icon: 'CalendarCheck',
      accent: 'red',
      tags: ['readiness', 'emergency services'],
    },
    {
      id: 'membership-lapse',
      title: 'Membership Renewals Due',
      description: 'Members whose CAP membership expires within 90 days or has lapsed.',
      icon: 'Clock',
      accent: 'amber',
      tags: ['membership', 'retention'],
    },
    {
      id: 'promotion',
      title: 'Cadet Promotion Eligibility',
      description: 'Cadets ready for a promotion board, with the blocking requirement for the rest.',
      icon: 'TrendingUp',
      accent: 'blue',
      tags: ['achievements'],
    },
    {
      id: 'level-progress',
      title: 'Education and Training Progress',
      description: 'Every senior member by Education and Training level, with tasks remaining.',
      icon: 'GraduationCap',
      accent: 'blue',
      tags: ['education & training'],
    },
  ],
}

export const reportResult: ReportResult = {
  columns: [
    { key: 'member', header: 'Member' },
    { key: 'qualification', header: 'Qualification' },
    { key: 'expiration', header: 'Expires' },
    { key: 'daysUntil', header: 'Days' },
  ],
  rows: [
    { member: 'Capt Doe, Jane', qualification: 'GTM3 - Ground Team Member 3', expiration: '2026-09-20', daysUntil: 18 },
    { member: 'SM Poe, Pat', qualification: 'GTM3 - Ground Team Member 3', expiration: '2026-10-25', daysUntil: 53 },
  ],
  generatedAt: '2026-09-02T15:00:00.000Z',
  extractDate: '2026-08-28T03:24:00.000Z',
  scope: { orgid: SQUADRON_ORGID, descendants: false, orgName: 'GLR-MI-104', memberCount: 29 },
  meta: { expiring: 2, window: '90 days' },
}

// --- Admin ---

export const ingestRuns: IngestRunSummary[] = [
  {
    id: 41,
    startedAt: '2026-08-30T19:10:00.000Z',
    finishedAt: '2026-08-30T19:19:00.000Z',
    status: 'succeeded',
    source: 'fetch',
    downloadDate: '2026-08-28T03:24:00.000Z',
    fileStats: {
      files: [
        { file: 'Member.txt', table: 'member', rows: 1232, droppedColumns: [], rejects: 0 },
        {
          file: 'MbrContact.txt',
          table: 'mbr_contact',
          rows: 3011,
          droppedColumns: ['Modified'],
          rejects: 2,
          droppedRows: 40,
        },
      ],
      skippedEntries: ['README.txt'],
    },
    error: null,
    forced: false,
  },
  {
    id: 40,
    startedAt: '2026-08-29T02:00:00.000Z',
    finishedAt: '2026-08-29T02:00:40.000Z',
    status: 'failed',
    source: 'upload',
    downloadDate: null,
    fileStats: null,
    error: 'Zip is missing Member.txt',
    forced: true,
  },
]

export const audit: AuditResponse = {
  entries: [
    {
      id: 1,
      at: '2026-08-30T19:19:00.000Z',
      actorEmail: 'admin@example.org',
      action: 'ingest.fetch',
      detail: { runId: 41 },
    },
    {
      id: 2,
      at: '2026-08-29T13:02:00.000Z',
      actorEmail: 'admin@example.org',
      action: 'settings.update',
      detail: {},
    },
  ],
}

export const adminSettings: AdminSettingsResponse = {
  excludedUnits: ['999'],
  memberTypes: ['SENIOR', 'CADET', 'LIFE'],
  staleHours: 26,
}

export const usage: UsageResponse = {
  distinctUsers7d: 12,
  distinctUsers30d: 41,
  distinctUsers60d: 58,
  requests30d: 2140,
  unitsViewed7d: 9,
  dailyUsers: Array.from({ length: 30 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 7, 4 + i))
    return { day: day.toISOString().slice(0, 10), users: 3 + ((i * 7) % 11) }
  }),
  topRoutes30d: [
    { route: '/api/orgs/:orgid/overview', hits: 640 },
    { route: '/api/me', hits: 410 },
    { route: '/api/orgs/:orgid/findings', hits: 388 },
  ],
}

export const adminAnnouncements: AdminAnnouncementsResponse = {
  announcements: [
    {
      id: 1,
      createdAt: '2026-08-29T12:00:00.000Z',
      authorEmail: 'admin@example.org',
      title: 'Wing conference registration is open',
      body: 'Register by 30 September.\nSee the wing calendar for the schedule.',
      startsAt: '2026-08-29',
      endsAt: '2026-09-30',
      archived: false,
    },
    {
      id: 2,
      createdAt: '2026-06-01T09:30:00.000Z',
      authorEmail: 'admin@example.org',
      title: 'Encampment packing list posted',
      body: 'The packing list is on the cadet programs page.',
      startsAt: null,
      endsAt: '2026-07-15',
      archived: true,
    },
  ],
}

// --- Login (dev picker) ---

export const devUsers = {
  users: [
    { email: 'admin@example.org', name: 'Ada Admin', role: 'admin' },
    { email: '900010@example.org', name: '900010', role: 'viewer' },
  ],
}

// --- Handlers ---

/**
 * Install with `server.use(...a11yHandlers)` (setup.ts resets after each
 * test). Org-scoped endpoints branch on the orgid so the wing aggregate view
 * and the squadron self view are both reachable from one handler set. The
 * findings handler here overrides the shared one so the Manage findings modal
 * has a Handled list to render.
 */
export const a11yHandlers: RequestHandler[] = [
  http.get('/api/me', () => HttpResponse.json(meGoogle)),
  http.get('/api/orgs/:orgid/overview', ({ params }) =>
    HttpResponse.json(Number(params['orgid']) === WING_ORGID ? overviewWingAggregate : overviewSquadron),
  ),
  http.get('/api/orgs/:orgid/findings', ({ params }) =>
    HttpResponse.json({
      ...findingsWithCleared,
      orgid: Number(params['orgid']),
    }),
  ),
  http.get('/api/orgs/:orgid/participation', ({ params }) =>
    HttpResponse.json({ ...participation, orgid: Number(params['orgid']) }),
  ),
  http.get('/api/orgs/:orgid/logistics', ({ params }) =>
    HttpResponse.json({ ...logistics, orgid: Number(params['orgid']) }),
  ),
  http.get('/api/orgs/:orgid/adoption', ({ params }) =>
    HttpResponse.json(Number(params['orgid']) === WING_ORGID ? adoptionWing : adoptionSquadron),
  ),
  http.get('/api/orgs/:orgid/cadets', ({ params }) =>
    HttpResponse.json({ ...cadets, orgid: Number(params['orgid']) }),
  ),
  http.get('/api/orgs/:orgid/seniors', ({ params }) =>
    HttpResponse.json({ ...seniors, orgid: Number(params['orgid']) }),
  ),
  http.get('/api/orgs/:orgid/orgchart', ({ params }) =>
    HttpResponse.json({ ...orgchart, orgid: Number(params['orgid']) }),
  ),
  http.get('/api/members/:capid', ({ params }) =>
    Number(params['capid']) === CADET_CAPID
      ? HttpResponse.json(cadetProfile)
      : HttpResponse.json({ ...seniorProfile, capid: Number(params['capid']) }),
  ),
  http.get('/api/members/:capid/level/:levelId', ({ params }) =>
    HttpResponse.json({ ...seniorLevelDetail, levelId: params['levelId'] }),
  ),
  http.get('/api/members/:capid/achievement/:achievementId', ({ params }) =>
    HttpResponse.json({ ...cadetAchievementDetail, achievementId: Number(params['achievementId']) }),
  ),
  http.get('/api/members/:capid/es/:achvId/tree', ({ params }) =>
    HttpResponse.json({ ...seniorEsTree, achvId: Number(params['achvId']) }),
  ),
  http.get('/api/reports', () => HttpResponse.json(reportsList)),
  http.get('/api/reports/:id', () => HttpResponse.json(reportResult)),
  http.get('/api/admin/runs', () => HttpResponse.json({ runs: ingestRuns })),
  http.get('/api/admin/audit', () => HttpResponse.json(audit)),
  http.get('/api/admin/settings', () => HttpResponse.json(adminSettings)),
  http.get('/api/admin/usage', () => HttpResponse.json(usage)),
  http.get('/api/admin/announcements', () => HttpResponse.json(adminAnnouncements)),
]

/** Login page states: /api/me must answer 401 or Login redirects to "/". */
export const loginGoogleHandlers: RequestHandler[] = [
  http.get('/api/me', () => HttpResponse.json({ error: 'unauthorized' }, { status: 401 })),
  http.get('/auth/dev/users', () => HttpResponse.json({ error: 'not found' }, { status: 404 })),
]

export const loginDevHandlers: RequestHandler[] = [
  http.get('/api/me', () => HttpResponse.json({ error: 'unauthorized' }, { status: 401 })),
  http.get('/auth/dev/users', () => HttpResponse.json(devUsers)),
]

/** The per-area module shape TEST_PLAN.md ground rule 1 asks for. */
export const handlers: RequestHandler[] = a11yHandlers
