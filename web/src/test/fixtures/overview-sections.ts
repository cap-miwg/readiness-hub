/*
 * Fixtures for the Unit Overview deep-dive sections (TEST_PLAN.md area D):
 * the ES analysis, recruiting/retention metrics, strength series, attendance,
 * Workspace adoption, vehicles, and a stateful findings scenario for the
 * Respond to Findings modal. Typed against the real contracts so a server
 * shape change breaks these at typecheck. Every identity is fictional
 * (example.org mailboxes, made-up names and CAPIDs).
 *
 * Handlers are installed per file with `server.use(...)`; the shared msw.ts
 * is never edited from here.
 */
import type { RequestHandler } from 'msw'
import type {
  AdoptionResponse,
  ClearedFinding,
  Finding,
  FindingAckRequest,
  FindingsResponse,
  StrengthPoint,
} from '@shared/contracts'
import type { ParticipationMonth, ParticipationResponse } from '@shared/participationContracts'
import type { VehicleRow, VehicleSummary } from '@shared/logisticsContracts'
import type { EsAnalysis, OrgStats } from '../../features/overview/useOverviewData'
import { http, HttpResponse } from '../msw'
import { SQUADRON_ORGID } from '../fixtures'

// ---------------------------------------------------------------------------
// Emergency Services analysis
// ---------------------------------------------------------------------------

type QualifiedMember = EsAnalysis['teams']['fieldOps']['qualifiedMembers'][number]
type PipelineEntry = EsAnalysis['pipeline']['activeTraining'][number]

const doe: QualifiedMember = { capid: 900010, name: 'Doe, Jane', rank: 'Capt', positions: ['GTL', 'GTM3'] }
const roe: QualifiedMember = { capid: 737011, name: 'Roe, Richard', rank: '1st Lt', positions: ['GTM1', 'UDF'] }
const poe: QualifiedMember = { capid: 737012, name: 'Poe, Pat', rank: 'SM', positions: ['GTM3'] }
const moe: QualifiedMember = { capid: 737013, name: 'Moe, Morgan', rank: 'Maj', positions: ['MS', 'MO'] }
const loe: QualifiedMember = { capid: 737014, name: 'Loe, Lee', rank: 'Capt', positions: ['MRO', 'OSC'] }

const trainee = (
  capid: number,
  name: string,
  position: string,
  qualification: string,
  achvId: number,
): PipelineEntry => ({ capid, name, rank: 'SM', qualification, achvId, position })

/**
 * A fair-rated squadron with every verdict the section renders: one single
 * point of failure (GTL), one qualification expiring inside 90 days, two
 * expired records, WATCH gaps on three teams, and a training pipeline spread
 * over six positions so the section's four-position cap engages.
 */
export const esAnalysis: EsAnalysis = {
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
      gaps: ['Need 1 GTL'],
      qualifiedMembers: [doe, roe, poe],
      color: 'green',
    },
    aircrew: {
      name: 'Air Operations',
      shortName: 'Aircrew',
      icon: 'Plane',
      canField: false,
      teamsFieldable: 0,
      positionCounts: { MP: 0, TMP: 1, MS: 1, MO: 1, AP: 0, AOBD: 0 },
      gaps: ['Need 1 pilot'],
      qualifiedMembers: [moe],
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
      qualifiedMembers: [{ ...doe, positions: ['UASMP'] }],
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
      positionCounts: { MRO: 2, MSA: 1, CUL: 1, FASC: 0, LSC: 0, PSC: 0, GBD: 0, AOBD: 0 },
      gaps: [],
      qualifiedMembers: [loe],
      color: 'blue',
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
      sectionChiefCount: 1,
      positionCounts: { IC3: 0, IC2: 0, IC1: 0, OSC: 1, PSC: 0 },
      gaps: ['Need IC'],
      qualifiedMembers: [{ ...loe, positions: ['OSC'] }],
      color: 'amber',
    },
  },
  qualifications: {
    byStatus: { active: 12, training: 3, expired: 2 },
    byFunctionalArea: {
      'Ground Operations': { active: 8, training: 2, expired: 1 },
      'Air Operations': { active: 3, training: 1, expired: 1 },
      'Mission Base': { active: 1, training: 0, expired: 0 },
    },
    expiringWithin90Days: [
      {
        capid: 737012,
        name: 'Poe, Pat',
        rank: 'SM',
        qualification: 'GTM3',
        achvId: 55,
        expiration: '2026-10-15',
        daysUntil: 43,
        urgency: 'warning',
      },
    ],
    missingGES: [{ capid: 737015, name: 'Noe, Nat', rank: 'SM' }],
    healthRatio: 0.86,
  },
  evaluators: {
    available: [{ capid: 900010, name: 'Doe, Jane', rank: 'Capt', canEvaluate: [{ achvId: 55, name: 'GTM3' }] }],
    qualsCovered: [55],
    gaps: ['GTL', 'UDF'],
    coverage: 40,
    evaluatorCount: 1,
  },
  pipeline: {
    nearQualification: [],
    // Ranked by the section: GTM3 3, GTL 2, MRO 2, UDF 2, then MP 1 and MS 1
    // fall behind the four-position cap as "+2 more".
    activeTraining: [
      trainee(737020, 'Ash, Avery', 'GTM3', 'GTM3 - Ground Team Member 3', 55),
      trainee(737021, 'Birch, Blake', 'GTM3', 'GTM3 - Ground Team Member 3', 55),
      trainee(737022, 'Cedar, Casey', 'GTM3', 'GTM3 - Ground Team Member 3', 55),
      trainee(737023, 'Dale, Drew', 'GTL', 'GTL - Ground Team Leader', 56),
      trainee(737024, 'Elm, Eli', 'GTL', 'GTL - Ground Team Leader', 56),
      trainee(737025, 'Fir, Frankie', 'MRO', 'MRO - Mission Radio Operator', 61),
      trainee(737026, 'Glen, Gray', 'MRO', 'MRO - Mission Radio Operator', 61),
      trainee(737027, 'Hazel, Harper', 'UDF', 'UDF - Urban Direction Finding', 57),
      trainee(737028, 'Ivy, Indigo', 'UDF', 'UDF - Urban Direction Finding', 57),
      trainee(737029, 'Juniper, Jules', 'MP', 'MP - Mission Pilot', 70),
      trainee(737030, 'Kai, Kim', 'MS', 'MS - Mission Scanner', 71),
    ],
  },
  risks: {
    singlePointsOfFailure: [
      {
        position: 'GTL',
        positionName: 'Ground Team Leader',
        member: 'Doe, Jane',
        capid: 900010,
        impact: 'Ground team capability depends on one member',
        severity: 'high',
      },
    ],
    criticalGaps: [],
    recommendations: [
      {
        priority: 'critical',
        area: 'Field Operations',
        recommendation: 'Train a second Ground Team Leader',
        impact: 'Removes the GTL single point of failure',
      },
    ],
  },
  readinessScore: 61,
  readinessRating: 'fair',
  readinessComponents: {
    teamScore: 58,
    qualScore: 86,
    evaluatorScore: 40,
    riskScore: 75,
    pipelineScore: 100,
    teamScores: { fieldOps: 80, aircrew: 20, suas: 70, missionBase: 40, command: 30 },
  },
  quickSummary: 'Can field one ground team and one UDF team; no aircrew or incident commander.',
}

/** The same unit with nothing to act on: no SPOF, nothing expiring or expired. */
export const esAnalysisQuiet: EsAnalysis = {
  ...esAnalysis,
  qualifications: {
    ...esAnalysis.qualifications,
    byStatus: { active: 14, training: 3, expired: 0 },
    expiringWithin90Days: [],
  },
  risks: { ...esAnalysis.risks, singlePointsOfFailure: [], recommendations: [] },
  readinessComponents: { ...esAnalysis.readinessComponents, riskScore: 100 },
}

export const vehicles: VehicleRow[] = [
  {
    capId: 'V-1001',
    make: 'Ford',
    year: '2018',
    type: 'VAN',
    roadable: true,
    odometer: 84210,
    lastUsedOn: '2026-07',
    lastMaintOn: '2026-05-12',
    miles90: 640,
  },
  {
    capId: 'V-1002',
    make: 'Chevrolet',
    year: '2015',
    type: 'SEDAN',
    roadable: false,
    odometer: 120500,
    lastUsedOn: '2026-03',
    lastMaintOn: '2026-01-20',
    miles90: 0,
  },
]

export const vehicleSummary: VehicleSummary = { total: 2, roadable: 1, downCount: 1, unusedIn60d: 1 }

// ---------------------------------------------------------------------------
// Recruiting and retention (ORGStatistics metrics)
// ---------------------------------------------------------------------------

const explain = (label: string) => ({
  label,
  shortDesc: `${label} in short`,
  fullDesc: `${label} in full`,
})

/**
 * A growing squadron with patrons and cadet sponsors on the roster, so the
 * membership caption has to distinguish operational members (seniors and
 * cadets) from the roster total. Retention is the weakest component, so the
 * focus-area callout names it.
 */
export const orgStats: OrgStats = {
  monthlyData: [],
  metrics: {
    recruiting: {
      totalInPeriod: 24,
      monthlyAverage: 2,
      trend: 'increasing',
      trendPercent: 12,
      explanation: explain('Recruiting rate'),
    },
    retention: {
      renewalsInPeriod: 30,
      estimatedAttrition: 6,
      annualizedAttritionRate: 15,
      retentionRate: 85,
      healthIndicator: 'healthy',
      explanation: explain('Retention rate'),
      attritionExplanation: explain('Attrition rate'),
    },
    growth: {
      netChangeInPeriod: 3,
      totalRecruited: 24,
      replacementNeeded: 21,
      growthContribution: 3,
      growthRatio: 1.14,
      status: 'growing',
      explanation: explain('Net change'),
    },
    seasonality: { patterns: [], peakMonths: [], lowMonths: [] },
    volatility: {
      standardDeviation: 1.2,
      coefficientOfVariation: 3,
      maxMonthlySwing: 3,
      stabilityRating: 'stable',
      explanation: explain('Stability'),
    },
    sustainability: {
      overallScore: 72,
      components: { recruiting: 70, retention: 58, growth: 80, stability: 90 },
      rating: 'good',
      summary: 'Good overall; retention is the weakest input.',
      focusArea: { name: 'retention', score: 58, label: 'Retention' },
      explanation: explain('Sustainability'),
    },
  },
  summary: {
    currentTotal: 37,
    yearAgoTotal: 34,
    dataPointCount: 12,
    memberBreakdown: { senior: 20, cadet: 17, cadetSponsor: 2, patron: 3, combined: 37, all: 42 },
  },
}

/** Same metrics, but every member on the roster is a senior or a cadet. */
export const orgStatsAllOperational: OrgStats = {
  ...orgStats,
  summary: {
    ...orgStats.summary,
    memberBreakdown: { senior: 20, cadet: 17, cadetSponsor: 0, patron: 0, combined: 37, all: 37 },
  },
}

/** Twelve monthly readings, Sep 2025 to Aug 2026, climbing 34 -> 37. */
export const strengthSeries: StrengthPoint[] = [
  { month: '2025-09', total: 34, senior: 19, cadet: 15 },
  { month: '2025-10', total: 34, senior: 19, cadet: 15 },
  { month: '2025-11', total: 35, senior: 19, cadet: 16 },
  { month: '2025-12', total: 35, senior: 20, cadet: 15 },
  { month: '2026-01', total: 36, senior: 20, cadet: 16 },
  { month: '2026-02', total: 36, senior: 20, cadet: 16 },
  { month: '2026-03', total: 35, senior: 19, cadet: 16 },
  { month: '2026-04', total: 36, senior: 20, cadet: 16 },
  { month: '2026-05', total: 37, senior: 20, cadet: 17 },
  { month: '2026-06', total: 37, senior: 20, cadet: 17 },
  { month: '2026-07', total: 37, senior: 20, cadet: 17 },
  { month: '2026-08', total: 37, senior: 20, cadet: 17 },
]

// ---------------------------------------------------------------------------
// Participation (attendance module)
// ---------------------------------------------------------------------------

const month = (m: string, meetings: number, rate: number | null, guests: number): ParticipationMonth => ({
  month: m,
  meetings,
  avgAttendanceRate: rate,
  guests,
})

/** Twelve months, oldest first; two mid-year months with no attendee rows. */
const ratedMonthly: ParticipationMonth[] = [
  month('2025-09', 4, 0.75, 1),
  month('2025-10', 4, 0.78, 0),
  month('2025-11', 3, 0.8, 2),
  month('2025-12', 2, null, 0),
  month('2026-01', 4, 0.79, 1),
  month('2026-02', 4, 0.81, 0),
  month('2026-03', 4, 0.84, 1),
  month('2026-04', 3, null, 0),
  month('2026-05', 4, 0.86, 2),
  month('2026-06', 4, 0.85, 1),
  month('2026-07', 4, 0.87, 1),
  month('2026-08', 4, 0.88, 1),
]

/** A unit that logs attendance and met eight times in the last 90 days. */
export const participation: ParticipationResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  recorded: true,
  monthly: ratedMonthly,
  last90: { meetings: 8, avgRate: 0.82, guests: 5 },
  quietMembers: {
    count: 3,
    members: [
      { capid: 737031, fullName: 'Lane, Lou', lastPresentOn: '2026-06-04' },
      { capid: 737032, fullName: 'Mead, Max', lastPresentOn: '2026-05-21' },
      { capid: 737033, fullName: 'Nash, Nico', lastPresentOn: null },
    ],
  },
}

/**
 * Rated months on record but nothing logged in the last 90 days: the trend
 * line would be stale, so the section must say so instead of drawing it.
 */
export const participationNoRecent: ParticipationResponse = {
  ...participation,
  last90: { meetings: 0, avgRate: null, guests: 0 },
  quietMembers: { count: 0, members: [] },
}

export const participationNotRecorded: ParticipationResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  recorded: false,
  monthly: ratedMonthly.map(m => ({ ...m, meetings: 0, avgAttendanceRate: null, guests: 0 })),
  last90: { meetings: 0, avgRate: null, guests: 0 },
  quietMembers: { count: 0 },
}

// ---------------------------------------------------------------------------
// Workspace adoption sideload
// ---------------------------------------------------------------------------

/**
 * Three units (so the per-unit table renders), one of them with no
 * collection date; two accounts, one that has never signed in.
 */
export const adoption: AdoptionResponse = {
  orgid: SQUADRON_ORGID,
  descendants: true,
  unitKey: 'MI-104',
  units: [
    {
      unit: 'MI-104',
      rosterCount: 40,
      totalAccounts: 36,
      activeUsers: 28,
      recentLogin: 30,
      gmailActive: 26,
      driveActive: 12,
      adoptionRate: '70%',
      collectionDate: '2026-08-15',
    },
    {
      unit: 'MI-205',
      rosterCount: 25,
      totalAccounts: 20,
      activeUsers: 10,
      recentLogin: 12,
      gmailActive: 9,
      driveActive: 4,
      adoptionRate: '40%',
      collectionDate: null,
    },
    {
      unit: 'MI-311',
      rosterCount: 30,
      totalAccounts: 30,
      activeUsers: 27,
      recentLogin: 28,
      gmailActive: 25,
      driveActive: 20,
      adoptionRate: null,
      collectionDate: '2026-08-14',
    },
  ],
  users: [
    {
      unit: 'MI-104',
      email: 'jdoe@example.org',
      fullName: 'Doe, Jane',
      isActiveUser: true,
      hasRecentLogin: true,
      lastLoginDate: '2026-08-20',
      hasGmailActivity: true,
      hasDriveActivity: false,
      collectionDate: '2026-08-15',
    },
    {
      unit: 'MI-104',
      email: 'rroe@example.org',
      fullName: 'Roe, Richard',
      isActiveUser: false,
      hasRecentLogin: false,
      lastLoginDate: null,
      hasGmailActivity: false,
      hasDriveActivity: null,
      collectionDate: '2026-08-15',
    },
  ],
}

// ---------------------------------------------------------------------------
// Findings: a stateful scenario for the Respond to Findings modal
// ---------------------------------------------------------------------------

export const ACK_ACTOR = 'Ada Admin'
export const ACK_CREATED_AT = '2026-09-01T14:05:00.000Z'

export const expiredFinding: Finding = {
  id: 'es-quals-expired',
  category: 'action',
  text: '2 Emergency Services qualifications expired in the last 60 days.',
  href: `/reports?orgid=${SQUADRON_ORGID}&report=es-expirations`,
  actionLabel: 'Review expirations',
  rank: 1,
}

export const expiringFinding: Finding = {
  id: 'memberships-expiring-30',
  category: 'watch',
  text: '2 memberships expire within 30 days.',
  href: `/unit?orgid=${SQUADRON_ORGID}&section=personnel`,
  actionLabel: 'Open renewal list',
  rank: 2,
}

export const openFindings: Finding[] = [expiredFinding, expiringFinding]

export const handledFinding: ClearedFinding = {
  id: 'spof-gtl',
  category: 'action',
  text: 'Ground Team Leader is a single point of failure.',
  href: `/unit?orgid=${SQUADRON_ORGID}&section=es`,
  actionLabel: 'View position',
  rank: 3,
  ack: {
    actorName: 'Capt Doe, Jane',
    reason: 'Backup GTL in training',
    createdAt: '2026-08-30T19:19:00.000Z',
  },
}

export const findingsForModal: FindingsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  findings: openFindings,
  clearedFindings: [handledFinding],
}

export interface RecordedPost {
  /** Request path, e.g. '/api/orgs/490/findings/es-quals-expired/ack'. */
  path: string
  body: unknown
}

export interface FindingsScenario {
  handlers: RequestHandler[]
  /** Every POST the modal made, oldest first. */
  requests: RecordedPost[]
  /** Live queue state; ack moves a finding down, unack moves it back. */
  state: FindingsResponse
}

/**
 * GET findings + POST ack/unack over one mutable queue, so the modal's
 * "ack, invalidate, refetch" loop really moves a row from open to handled.
 * Each call clones the seed, so tests never share state.
 */
export function findingsScenario(seed: FindingsResponse = findingsForModal): FindingsScenario {
  const state = JSON.parse(JSON.stringify(seed)) as FindingsResponse
  const requests: RecordedPost[] = []
  const handlers: RequestHandler[] = [
    http.get('/api/orgs/:orgid/findings', () => HttpResponse.json(state)),
    http.post('/api/orgs/:orgid/findings/:id/ack', async ({ request, params }) => {
      const body = (await request.json()) as FindingAckRequest
      requests.push({ path: new URL(request.url).pathname, body })
      const id = String(params['id'])
      const idx = state.findings.findIndex(f => f.id === id)
      const found = idx === -1 ? undefined : state.findings[idx]
      if (found !== undefined) {
        state.findings.splice(idx, 1)
        state.clearedFindings.push({
          ...found,
          ack: { actorName: ACK_ACTOR, reason: body.reason, createdAt: ACK_CREATED_AT },
        })
      }
      return HttpResponse.json({ ok: true })
    }),
    http.post('/api/orgs/:orgid/findings/:id/unack', async ({ request, params }) => {
      requests.push({ path: new URL(request.url).pathname, body: await request.json() })
      const id = String(params['id'])
      const idx = state.clearedFindings.findIndex(f => f.id === id)
      const found = idx === -1 ? undefined : state.clearedFindings[idx]
      if (found !== undefined) {
        state.clearedFindings.splice(idx, 1)
        const { ack: _ack, ...finding } = found
        state.findings.push(finding)
      }
      return HttpResponse.json({ ok: true })
    }),
  ]
  return { handlers, requests, state }
}

/** An ack endpoint that rejects with a server message, for the inline error. */
export function ackFailing(message = 'Reason is required') {
  return http.post('/api/orgs/:orgid/findings/:id/ack', () =>
    HttpResponse.json({ error: message }, { status: 500 }),
  )
}
