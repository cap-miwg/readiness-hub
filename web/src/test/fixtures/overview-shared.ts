/*
 * Area C fixtures: the overview shared building blocks (overviewShared.tsx,
 * StrengthChart.tsx, esShared.ts). Typed against the served contracts so a
 * server-side shape change breaks these at typecheck. Every identity is
 * fictional (made-up names and six-digit CAPIDs outside any real range).
 *
 * Nothing in this area calls the API, so `handlers` is empty; it is exported
 * to keep the per-area fixture shape uniform (TEST_PLAN.md ground rule 1).
 */
import type { RequestHandler } from 'msw'
import type { StrengthPoint } from '@shared/contracts'
import type { EsAnalysis } from '../../features/overview/useOverviewData'

export const handlers: RequestHandler[] = []

// --- Strength series -----------------------------------------------------------

/** 'yyyy-mm' for a 0-based month offset from a start year/month. */
function monthKey(startYear: number, startMonth1: number, offset: number): string {
  const idx = startMonth1 - 1 + offset
  const y = startYear + Math.floor(idx / 12)
  const m = (idx % 12) + 1
  return `${y}-${String(m).padStart(2, '0')}`
}

function seriesFrom(startYear: number, startMonth1: number, totals: readonly number[]): StrengthPoint[] {
  return totals.map((total, i) => {
    const senior = Math.round(total * 0.66)
    return { month: monthKey(startYear, startMonth1, i), total, senior, cadet: total - senior }
  })
}

/**
 * 24 monthly readings, Aug 2024 to Jul 2026, oldest first. Chosen so each
 * window the chart offers has a DIFFERENT endpoint delta:
 *   24 mo: 100 -> 121 (+21)   12 mo: 110 -> 121 (+11)   6 mo: 118 -> 121 (+3)
 * so a caption computed from the wrong window is caught by value.
 */
export const strengthSeries24: StrengthPoint[] = seriesFrom(2024, 8, [
  100, 101, 103, 102, 104, 105, 106, 105, 107, 108, 109, 109, // Aug 2024 .. Jul 2025
  110, 112, 111, 113, 115, 116, 118, 117, 119, 120, 120, 121, // Aug 2025 .. Jul 2026
])

/** Exactly 12 readings, Aug 2025 to Jul 2026: 11 elapsed months between endpoints. */
export const strengthSeries12: StrengthPoint[] = strengthSeries24.slice(-12)

/** 25 readings (Jul 2024 .. Jul 2026): longer than the widest fixed window, so "All" appears. */
export const strengthSeries25: StrengthPoint[] = [...seriesFrom(2024, 7, [99]), ...strengthSeries24]

/** 8 readings: supports only the 6-month window, so the chips are "6 mo" and "All". */
export const strengthSeries8: StrengthPoint[] = strengthSeries24.slice(-8)

/** 5 readings: shorter than every fixed window, so no period chips render at all. */
export const strengthSeries5: StrengthPoint[] = strengthSeries24.slice(-5)

/** Six readings moving by one to three members: the y-domain must NOT let this fill the plot. */
export const strengthSeriesSmallBand: StrengthPoint[] = seriesFrom(2026, 2, [21, 22, 23, 22, 21, 23])

/** Six readings with a wide swing, where the 15 percent padding (not the floor) governs. */
export const strengthSeriesWideBand: StrengthPoint[] = seriesFrom(2026, 2, [100, 110, 125, 140, 155, 160])

/** Six tiny readings whose padded floor would go negative: the domain floors at 0. */
export const strengthSeriesNearZero: StrengthPoint[] = seriesFrom(2026, 2, [1, 2, 3, 2, 3, 2])

// --- ES analysis ------------------------------------------------------------------

/**
 * One squadron's ES analysis at self scope. Shaped to exercise esShared.ts:
 * - "Doe, Jane" (100001) is qualified in BOTH field ops and sUAS and is the only
 *   evaluator, so mergeRoster must fold her into one row.
 * - "Roe, Rick" (100002) is in field ops AND mission base with different positions.
 * - Aircrew, mission base and command each carry a WATCH gap sentence.
 */
export const esAnalysis: EsAnalysis = {
  orgid: 490,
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
      positionCounts: { GTL: 1, GTM1: 2, GTM2: 1, GTM3: 0, UDF: 2, GBD: 0 },
      gaps: [],
      qualifiedMembers: [
        { capid: 100001, name: 'Doe, Jane', rank: 'Capt', positions: ['GTL', 'GTM1'] },
        { capid: 100002, name: 'Roe, Rick', rank: '1st Lt', positions: ['UDF'] },
      ],
      color: 'green',
    },
    aircrew: {
      name: 'Aircrew',
      shortName: 'Aircrew',
      icon: 'Plane',
      canField: false,
      teamsFieldable: 0,
      positionCounts: { MP: 0, TMP: 0, MS: 1, MO: 0, AP: 0, AOBD: 0 },
      gaps: ['Need 1 pilot'],
      qualifiedMembers: [{ capid: 100003, name: 'Poe, Sam', rank: 'Maj', positions: ['MS'] }],
      color: 'red',
    },
    suas: {
      name: 'sUAS',
      shortName: 'sUAS',
      icon: 'Camera',
      canField: true,
      teamsFieldable: 1,
      positionCounts: { UASMP: 1, UAST: 1 },
      gaps: [],
      qualifiedMembers: [{ capid: 100001, name: 'Doe, Jane', rank: 'Capt', positions: ['UASMP'] }],
      color: 'green',
    },
    missionBase: {
      name: 'Mission Base',
      shortName: 'Mission Base',
      icon: 'Radio',
      isStaffing: true,
      qualifiedCount: 2,
      positionsCovered: 2,
      totalPositionTypes: 8,
      hasMinimum: false,
      positionCounts: { MSA: 1, MRO: 1 },
      gaps: ['Need MSO'],
      qualifiedMembers: [
        { capid: 100002, name: 'Roe, Rick', rank: '1st Lt', positions: ['MSA'] },
        { capid: 100004, name: 'Loe, Ann', rank: 'SM', positions: ['MRO'] },
      ],
      color: 'amber',
    },
    command: {
      name: 'Command',
      shortName: 'Command',
      icon: 'Shield',
      isStaffing: true,
      qualifiedCount: 0,
      positionsCovered: 0,
      totalPositionTypes: 5,
      hasIC: false,
      sectionChiefCount: 0,
      positionCounts: {},
      gaps: ['Need IC'],
      qualifiedMembers: [],
      color: 'red',
    },
  },
  qualifications: {
    byStatus: { active: 12, training: 4, expired: 2 },
    byFunctionalArea: {
      'Ground Operations': { active: 8, training: 3, expired: 1 },
      'Air Operations': { active: 4, training: 1, expired: 1 },
    },
    expiringWithin90Days: [
      {
        capid: 100003,
        name: 'Poe, Sam',
        rank: 'Maj',
        qualification: 'MS',
        achvId: 55,
        expiration: '2026-10-15T00:00:00.000Z',
        daysUntil: 43,
        urgency: 'warning',
      },
    ],
    missingGES: [],
    healthRatio: 0.857,
  },
  evaluators: {
    available: [
      {
        capid: 100001,
        name: 'Doe, Jane',
        rank: 'Capt',
        canEvaluate: [
          { achvId: 60, name: 'gtm3' },
          { achvId: 61, name: 'UDF' },
        ],
      },
    ],
    qualsCovered: [60, 61],
    gaps: [],
    coverage: 0.5,
    evaluatorCount: 1,
  },
  pipeline: {
    nearQualification: [],
    activeTraining: [
      { capid: 100004, name: 'Loe, Ann', rank: 'SM', qualification: 'GTM3', achvId: 60, position: 'GTM3' },
    ],
  },
  risks: {
    singlePointsOfFailure: [
      {
        position: 'GTL',
        positionName: 'Ground Team Leader',
        member: 'Doe, Jane',
        capid: 100001,
        impact: 'No ground team can field without this member.',
        severity: 'high',
      },
    ],
    criticalGaps: ['No Incident Commander'],
    recommendations: [],
  },
  readinessScore: 62,
  readinessRating: 'fair',
  readinessComponents: {
    teamScore: 55.4,
    qualScore: 85.7,
    evaluatorScore: 50,
    riskScore: 75,
    pipelineScore: 60,
    teamScores: { fieldOps: 70, aircrew: 20, suas: 80, missionBase: 40, command: 0 },
  },
  quickSummary: 'Fair readiness: one fieldable ground team, no incident commander.',
}
