/*
 * Area F1 fixtures: the Unit Overview payloads that pages/Home.tsx (My Unit)
 * and pages/UnitOverview.tsx read, plus the announcement variants Home's
 * safety test needs. Typed against the shared contracts so a server shape
 * change fails typecheck, not a render. Every identity is fictional.
 *
 * Scope: squadron 490 (fixtures.ts SQUADRON_ORGID), operational self view.
 * The rosters are built around the fixed test clock 2026-09-02: one senior
 * membership lapsed on 2026-08-15 (past due), one cadet expires 2026-09-20
 * (within 30 days), one senior has a level awaiting approval.
 *
 * Install per file with `beforeEach(() => server.use(...pagesHomeHandlers))`;
 * the shared server resets after every test (setup.ts).
 */
import type { RequestHandler } from 'msw'
import type {
  AnnouncementsResponse,
  CadetRow,
  CadetsResponse,
  OverviewResponse,
  SeniorRow,
  SeniorsResponse,
  StrengthPoint,
} from '@shared/contracts'
import type { ParticipationResponse } from '@shared/participationContracts'
import type { LogisticsResponse } from '@shared/logisticsContracts'
import { http, HttpResponse } from '../msw'
import { SQUADRON_ORGID } from '../fixtures'

export const UNIT_NAME = 'MONROE COMPOSITE SQUADRON'
export const MEETING_LINE = 'Meets Thursdays 18:30, Monroe Armory'

type ServedEs = OverviewResponse['es']
type ServedOrgStats = NonNullable<OverviewResponse['orgStats']>

const explanation = { label: 'Metric', shortDesc: 'Short.', fullDesc: 'Full description.' }

/** Twelve monthly readings, 2025-09 to 2026-08, 26 -> 29 members. */
export const strengthSeries: StrengthPoint[] = [
  26, 26, 27, 27, 27, 28, 28, 28, 29, 29, 29, 29,
].map((total, i) => {
  const monthIndex = 8 + i // Sep 2025 is index 8 of 2025
  const year = 2025 + Math.floor(monthIndex / 12)
  const month = (monthIndex % 12) + 1
  const senior = 12
  return {
    month: `${year}-${String(month).padStart(2, '0')}`,
    total,
    senior,
    cadet: total - senior,
  }
})

export const esAnalysis: ServedEs = {
  orgid: SQUADRON_ORGID,
  memberCount: 29,
  teams: {
    fieldOps: {
      name: 'Field Operations',
      shortName: 'Field Ops',
      icon: 'Users',
      canField: true,
      canFieldGround: true,
      canFieldUDF: false,
      groundTeamsFieldable: 1,
      udfTeamsFieldable: 0,
      positionCounts: { GTL: 1, GTM1: 2, GTM2: 1, GTM3: 2, UDF: 1, GBD: 0 },
      gaps: ['Need 1 UDF'],
      qualifiedMembers: [],
      color: 'green',
    },
    aircrew: {
      name: 'Air Operations',
      shortName: 'Aircrew',
      icon: 'Plane',
      canField: false,
      teamsFieldable: 0,
      positionCounts: { MP: 0, TMP: 0, MS: 1, MO: 0, AP: 0, AOBD: 0 },
      gaps: ['Need 1 pilot'],
      qualifiedMembers: [],
      color: 'red',
    },
    suas: {
      name: 'sUAS Operations',
      shortName: 'sUAS',
      icon: 'Camera',
      canField: false,
      teamsFieldable: 0,
      positionCounts: { UASMP: 0, UAST: 0 },
      gaps: [],
      qualifiedMembers: [],
      color: 'red',
    },
    missionBase: {
      name: 'Mission Base',
      shortName: 'Mission Base',
      icon: 'Radio',
      isStaffing: true,
      qualifiedCount: 2,
      positionsCovered: 2,
      totalPositionTypes: 6,
      hasMinimum: false,
      positionCounts: { MSA: 1, MRO: 1 },
      gaps: [],
      qualifiedMembers: [],
      color: 'amber',
    },
    command: {
      name: 'Command Staff',
      shortName: 'Command',
      icon: 'Shield',
      isStaffing: true,
      qualifiedCount: 1,
      positionsCovered: 1,
      totalPositionTypes: 5,
      hasIC: false,
      sectionChiefCount: 0,
      positionCounts: { IC3: 0, PSC: 1 },
      gaps: ['Need IC'],
      qualifiedMembers: [],
      color: 'amber',
    },
  },
  qualifications: {
    byStatus: { active: 14, training: 3, expired: 1 },
    byFunctionalArea: {},
    expiringWithin90Days: [],
    missingGES: [],
    healthRatio: 0.78,
  },
  evaluators: { available: [], qualsCovered: [], gaps: [], coverage: 40, evaluatorCount: 2 },
  pipeline: { nearQualification: [], activeTraining: [] },
  risks: { singlePointsOfFailure: [], criticalGaps: [], recommendations: [] },
  readinessScore: 62,
  readinessRating: 'fair',
  readinessComponents: {
    teamScore: 55,
    qualScore: 78,
    evaluatorScore: 40,
    riskScore: 100,
    pipelineScore: 30,
    teamScores: { fieldOps: 70, aircrew: 20, suas: 0, missionBase: 50, command: 40 },
  },
  quickSummary: 'Can field one ground team; no aircrew or sUAS capability.',
}

export const orgStats: ServedOrgStats = {
  monthlyData: [],
  metrics: {
    recruiting: {
      totalInPeriod: 8,
      monthlyAverage: 0.7,
      trend: 'stable',
      trendPercent: 0,
      explanation,
    },
    retention: {
      renewalsInPeriod: 20,
      estimatedAttrition: 3,
      annualizedAttritionRate: 12,
      retentionRate: 87,
      healthIndicator: 'healthy',
      explanation,
      attritionExplanation: explanation,
    },
    growth: {
      netChangeInPeriod: 3,
      totalRecruited: 8,
      replacementNeeded: 5,
      growthContribution: 3,
      growthRatio: 1.6,
      status: 'growing',
      explanation,
    },
    seasonality: null,
    volatility: {
      standardDeviation: 1.2,
      coefficientOfVariation: 4,
      maxMonthlySwing: 3,
      stabilityRating: 'stable',
      explanation,
    },
    sustainability: {
      overallScore: 72,
      components: { recruiting: 60, retention: 87, growth: 70, stability: 80 },
      rating: 'good',
      summary: 'Good.',
      focusArea: { name: 'recruiting', score: 60, label: 'Recruiting' },
      explanation,
    },
  },
  summary: {
    currentTotal: 29,
    yearAgoTotal: 26,
    dataPointCount: 12,
    memberBreakdown: { senior: 12, cadet: 17, cadetSponsor: 0, patron: 0, combined: 29, all: 29 },
  },
}

/** A healthy operational squadron, self scope: no recruiting alerts, no SPOFs. */
export const overview: OverviewResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  scope: 'self',
  org: {
    orgid: SQUADRON_ORGID,
    name: UNIT_NAME,
    unit: '104',
    unitLabel: 'GLR-MI-104',
    wing: 'MI',
    region: 'GLR',
    type: 'SQUADRON',
  },
  viewMode: 'operational',
  totals: { members: 29, seniors: 12, cadets: 17, unitsInScope: 1 },
  es: esAnalysis,
  orgStats,
  comparison: null,
  meetingLine: MEETING_LINE,
  strengthDelta12mo: 3,
  strengthSeries,
}

/** The NOT RECORDED neutral answers: sections render one quiet line each. */
export const participationNotRecorded: ParticipationResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  recorded: false,
  monthly: [],
  last90: { meetings: 0, avgRate: null, guests: 0 },
  quietMembers: { count: 0 },
}

export const logisticsNotRecorded: LogisticsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  recorded: false,
  vehicles: [],
  vehicleSummary: { total: 0, roadable: 0, downCount: 0, unusedIn60d: 0 },
  equipment: [],
  equipmentSummary: { total: 0, byStatus: [], issuedCount: 0 },
  property: [],
}

// --- Rosters ---

type LevelsProgress = NonNullable<SeniorRow['levelProgress']>
type LevelProgress = LevelsProgress[keyof LevelsProgress]

const notStarted: LevelProgress = {
  percent: 0,
  status: 'not-started',
  approvalStatus: null,
  date: null,
  pathId: null,
  totalReq: 0,
  totalComp: 0,
  legacy: false,
}

const levelOneDone: LevelProgress = {
  percent: 100,
  status: 'completed',
  approvalStatus: 'approved',
  date: '2022-03-01',
  pathId: 1,
  totalReq: 10,
  totalComp: 10,
  legacy: false,
}

/** Level 2 Part 1 finished and waiting on eServices approval (status 26). */
const levelTwoPending: LevelProgress = {
  percent: 100,
  status: 'pending',
  approvalStatus: 'pending',
  date: null,
  pathId: 2,
  totalReq: 8,
  totalComp: 8,
  legacy: false,
}

const levels = (overrides: Partial<LevelsProgress>): LevelsProgress => ({
  L1: levelOneDone,
  L2P1: notStarted,
  L2P2: notStarted,
  L3: notStarted,
  L4: notStarted,
  L5: notStarted,
  ...overrides,
})

const noEs = { active: 0, training: 0, expired: 0, missing: 0, notApproved: 0 }

function senior(overrides: Partial<SeniorRow> & Pick<SeniorRow, 'capid' | 'fullName' | 'nameLast' | 'nameFirst'>): SeniorRow {
  return {
    orgid: SQUADRON_ORGID,
    rank: 'Capt',
    memberType: 'SENIOR',
    joined: '2019-05-01',
    expiration: '2027-05-01',
    rankDate: '2023-01-15',
    currentLevel: 'Level 1',
    levelProgress: levels({}),
    duties: [],
    tracks: [],
    promotion: null,
    promotable: false,
    promotableOn: null,
    tigEligibleOn: null,
    esCounts: noEs,
    esExpiringCount: 0,
    setRated: false,
    ...overrides,
  }
}

/** One lapsed membership (2026-08-15, past due at the fixed clock) and one level awaiting approval. */
export const seniorsOverview: SeniorsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  total: 2,
  promotableCount: 0,
  levelChips: [
    { level: 'L1', complete: 2, incomplete: 0 },
    { level: 'L2P1', complete: 0, incomplete: 2 },
    { level: 'L2P2', complete: 0, incomplete: 2 },
    { level: 'L3', complete: 0, incomplete: 2 },
    { level: 'L4', complete: 0, incomplete: 2 },
    { level: 'L5', complete: 0, incomplete: 2 },
  ],
  rows: [
    senior({
      capid: 100201,
      fullName: 'Capt Roe, Eric',
      nameLast: 'Roe',
      nameFirst: 'Eric',
      expiration: '2026-08-15',
      levelProgress: levels({ L2P1: levelTwoPending }),
    }),
    senior({
      capid: 100202,
      fullName: '1st Lt Poe, Ana',
      nameLast: 'Poe',
      nameFirst: 'Ana',
      rank: '1st Lt',
      expiration: '2027-03-01',
    }),
  ],
}

/** Same two seniors, nothing pending and nothing lapsed. */
export const seniorsOverviewQuiet: SeniorsResponse = {
  ...seniorsOverview,
  rows: seniorsOverview.rows.map(r => ({
    ...r,
    expiration: '2027-03-01',
    levelProgress: levels({}),
  })),
}

function cadet(overrides: Partial<CadetRow> & Pick<CadetRow, 'capid' | 'fullName' | 'nameLast' | 'nameFirst' | 'state'>): CadetRow {
  return {
    orgid: SQUADRON_ORGID,
    rank: 'C/Amn',
    memberType: 'CADET',
    joined: '2025-01-10',
    expiration: '2027-01-15',
    phase: '1',
    stateMessage: null,
    nextAchvId: 2,
    nextAchvPublicNumber: 2,
    tigCompleteOn: null,
    hfzValidUntil: '2026-12-01',
    lastPromotionOn: '2026-06-01',
    daysSincePromotion: 93,
    honorCredit: false,
    honorCreditCount: 0,
    duties: [],
    esCounts: noEs,
    nextReqSummary: null,
    ...overrides,
  }
}

/** Two cadets: one ready for a board, one still working requirements and expiring within 30 days. */
export const cadetsOverview: CadetsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  total: 2,
  tiles: { ready: 1, close: 0, ninetyPlusDays: 1, honorCredits: 0, phases: { '1': 2, '2': 0, '3': 0, '4': 0 } },
  rows: [
    cadet({
      capid: 200301,
      fullName: 'C/SSgt Voe, Sam',
      nameLast: 'Voe',
      nameFirst: 'Sam',
      rank: 'C/SSgt',
      state: 'READY',
    }),
    cadet({
      capid: 200302,
      fullName: 'C/Amn Loe, Kim',
      nameLast: 'Loe',
      nameFirst: 'Kim',
      state: 'IN_PROGRESS',
      expiration: '2026-09-20',
      hfzValidUntil: null,
    }),
  ],
}

/** A cadet-less scope (a senior squadron or HQ): the Cadet Program body collapses to one line. */
export const cadetsEmpty: CadetsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  total: 0,
  tiles: { ready: 0, close: 0, ninetyPlusDays: 0, honorCredits: 0, phases: { '1': 0, '2': 0, '3': 0, '4': 0 } },
  rows: [],
}

// --- Announcements ---

/**
 * An announcement carrying markup in both fields. contracts.ts promises the
 * body is plain text; this is what a hostile or careless author could store.
 * Home must print it as text and never execute or render it.
 */
export const announcementsHostile: AnnouncementsResponse = {
  announcements: [
    {
      id: 7,
      createdAt: '2026-08-26T14:00:00.000Z',
      authorEmail: 'admin@example.org',
      title: '<b>Encampment</b> applications open',
      body: 'Line one\n<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>',
      startsAt: null,
      endsAt: null,
      archived: false,
    },
  ],
}

// --- Handlers ---

/** Every org-scoped endpoint Home's My Unit card and Unit Overview fetch. */
export const handlers: RequestHandler[] = [
  http.get('/api/orgs/:orgid/overview', () => HttpResponse.json(overview)),
  http.get('/api/orgs/:orgid/participation', () => HttpResponse.json(participationNotRecorded)),
  http.get('/api/orgs/:orgid/logistics', () => HttpResponse.json(logisticsNotRecorded)),
  http.get('/api/orgs/:orgid/cadets', () => HttpResponse.json(cadetsOverview)),
  http.get('/api/orgs/:orgid/seniors', () => HttpResponse.json(seniorsOverview)),
  // 404 is the "no adoption sideload" signal; useAdoption maps it to null and
  // the Workspace Adoption section stays off the page.
  http.get('/api/orgs/:orgid/adoption', () =>
    HttpResponse.json({ error: 'No adoption data loaded' }, { status: 404 }),
  ),
]
