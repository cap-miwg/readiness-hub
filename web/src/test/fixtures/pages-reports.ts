/*
 * Fixtures and MSW handlers for the Reports page, the ReportViewer, and the
 * Org Chart page (TEST_PLAN.md area F, Reports/OrgChart writer). Typed against
 * the shared contracts so a server-side shape change fails at typecheck.
 * Every identity is fictional (made-up names and CAPIDs in the 100000/200000
 * ranges); never seed real member data here.
 *
 * Install per file:
 *   beforeEach(() => server.use(...pagesReportsHandlers))
 * and override a single endpoint per test with a later server.use(...).
 */
import { http, HttpResponse } from 'msw'
import type { OrgChartResponse } from '@shared/contracts'
import type { ReportMeta, ReportResult, ReportsListResponse } from '@shared/reportContracts'
import { SQUADRON_ORGID, WING_ORGID } from '../fixtures'

// --- Report catalog -----------------------------------------------------------
//
// Six reports chosen so the catalog partition (features/reports/format.ts
// REPORT_CATEGORIES) exercises: two reports in one group, the first-match rule
// (membership-lapse carries 'compliance' too but lands in Membership &
// recruiting), the residual Readiness group, and the "Other reports" fallback
// for a report whose tags match no group. Eight distinct tags in total, so the
// Category FilterMenu stays below its searchable threshold (> 8 options).

export const reportTraining: ReportMeta = {
  id: 'training',
  title: 'Most Needed Training',
  description: 'Moderated ET modules only: what VU instructors should teach next',
  icon: 'GraduationCap',
  accent: 'blue',
  tags: ['senior', 'education & training', 'readiness'],
}

export const reportDiscrepancies: ReportMeta = {
  id: 'discrepancies',
  title: 'Track/Duty Discrepancies',
  description: 'Find members with duty assignments but missing required specialty tracks',
  icon: 'AlertTriangle',
  accent: 'amber',
  tags: ['senior', 'duty assignment', 'compliance'],
}

export const reportPromotion: ReportMeta = {
  id: 'promotion',
  title: 'Promotion Eligibility',
  description:
    'Senior members eligible for promotion based on TIG, education level, and duty requirements',
  icon: 'TrendingUp',
  accent: 'blue',
  tags: ['senior', 'readiness'],
}

export const reportCadetNoPromotion: ReportMeta = {
  id: 'cadet-no-promotion',
  title: 'Cadets - No Promotion in 120 Days',
  description: 'Cadets who have not been promoted in the last 120 days',
  icon: 'AlertCircle',
  accent: 'amber',
  tags: ['cadet', 'achievements', 'readiness'],
}

export const reportMembershipLapse: ReportMeta = {
  id: 'membership-lapse',
  title: 'Membership Expiring Soon',
  description: 'All members (seniors and cadets) whose membership will lapse in 90 days or less',
  icon: 'Clock',
  accent: 'amber',
  tags: ['cadet', 'senior', 'membership', 'compliance'],
}

/** Tags that match no REPORT_CATEGORIES group: lands under "Other reports". */
export const reportRosterExport: ReportMeta = {
  id: 'roster-export',
  title: 'Roster Export',
  description: 'Every member in scope with grade, unit, and expiration',
  icon: 'List',
  accent: 'slate',
  tags: ['senior', 'cadet'],
}

export const reportCatalog: ReportMeta[] = [
  reportTraining,
  reportDiscrepancies,
  reportPromotion,
  reportCadetNoPromotion,
  reportMembershipLapse,
  reportRosterExport,
]

export const reportsList: ReportsListResponse = { reports: reportCatalog }

// --- Report results -----------------------------------------------------------

/** generatedAt day; export filenames end in this (exportCsv.ts / exportPdf.ts). */
export const REPORT_GENERATED_AT = '2026-09-02T15:00:00.000Z'
export const REPORT_GENERATED_DAY = '2026-09-02'
export const REPORT_EXTRACT_DATE = '2026-08-28T03:24:00.000Z'

const squadronScope: ReportResult['scope'] = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  orgName: 'Monroe Composite Squadron',
  memberCount: 29,
}

export const promotionResult: ReportResult = {
  columns: [
    { key: 'name', header: 'Member' },
    { key: 'rank', header: 'Grade' },
    { key: 'eligible', header: 'Eligible' },
  ],
  rows: [
    { name: 'Capt Doe, Jane', rank: 'Capt', eligible: true },
    { name: '1st Lt Roe, Richard', rank: '1st Lt', eligible: false },
  ],
  generatedAt: REPORT_GENERATED_AT,
  extractDate: REPORT_EXTRACT_DATE,
  scope: squadronScope,
  meta: { eligible: 1, considered: 2 },
}

export const trainingResult: ReportResult = {
  columns: [
    { key: 'module', header: 'Module' },
    { key: 'needed', header: 'Members needing it' },
  ],
  rows: [
    { module: 'Introduction to Safety', needed: 4 },
    { module: 'Officer Basic Course', needed: 3 },
  ],
  generatedAt: REPORT_GENERATED_AT,
  extractDate: REPORT_EXTRACT_DATE,
  scope: squadronScope,
}

/** Generated fine, zero rows: the viewer's EmptyState branch. */
export const emptyResult: ReportResult = {
  columns: [{ key: 'name', header: 'Member' }],
  rows: [],
  generatedAt: REPORT_GENERATED_AT,
  extractDate: null,
  scope: squadronScope,
}

/** Filenames the CSV / PDF exports produce for promotionResult (slugified scope + title + day). */
export const PROMOTION_CSV_FILENAME = `monroe-composite-squadron-promotion-eligibility-${REPORT_GENERATED_DAY}.csv`
export const PROMOTION_PDF_FILENAME = `monroe-composite-squadron-promotion-eligibility-${REPORT_GENERATED_DAY}.pdf`

export const reportResults: Record<string, ReportResult> = {
  [reportPromotion.id]: promotionResult,
  [reportTraining.id]: trainingResult,
  [reportRosterExport.id]: emptyResult,
}

// --- Org chart ------------------------------------------------------------------
//
// The squadron tree: a filled commander with a filled deputy, a VACANT deputy
// for seniors (hidden by the page's default Hide Vacant), a grouping node
// (Commander's Staff) holding a staff officer with a synthetic display-only
// assistant entry, and a cadet commander. Node ids follow the v2 compute ids
// the page's command-chain filter keys on (OrgChart.tsx COMMAND_CHAIN_IDS).

export const ORGCHART_ROOT_ID = 'commander'
export const COMMANDER_CAPID = 100001
export const DEPUTY_CAPID = 100002
export const IT_OFFICER_CAPID = 100003
export const CADET_COMMANDER_CAPID = 200001

type OrgChartNode = NonNullable<OrgChartResponse['orgchart']>

export const squadronTree: OrgChartNode = {
  id: ORGCHART_ROOT_ID,
  title: 'Squadron Commander',
  type: 'senior',
  members: [{ capid: COMMANDER_CAPID, display: 'Maj Rivera, Elena', asst: false }],
  vacant: false,
  children: [
    {
      id: 'deputy',
      title: 'Deputy Commander',
      type: 'senior',
      members: [{ capid: DEPUTY_CAPID, display: 'Capt Osei, Kwame', asst: false }],
      vacant: false,
      children: [],
    },
    {
      id: 'cds',
      title: 'Deputy Commander for Seniors',
      type: 'senior',
      members: [],
      vacant: true,
      children: [],
    },
    {
      id: 'staff',
      title: "Commander's Staff",
      type: 'grouping',
      members: [],
      vacant: false,
      children: [
        {
          id: 'it',
          title: 'Information Technology Officer',
          type: 'senior',
          members: [
            { capid: IT_OFFICER_CAPID, display: 'SMSgt Park, Jae', asst: false },
            { capid: null, display: 'Assistant (A)', asst: true },
          ],
          vacant: false,
          children: [],
        },
      ],
    },
    {
      id: 'ccmdr',
      title: 'Cadet Commander',
      type: 'cadet',
      members: [{ capid: CADET_COMMANDER_CAPID, display: 'C/Maj Nguyen, Linh', asst: false }],
      vacant: false,
      children: [],
    },
  ],
}

export const orgChartSquadron: OrgChartResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  scope: 'self',
  orgchart: squadronTree,
}

/** Wing subtree with a per-unit command node (group_cmdr_*), for the chain filter. */
export const orgChartWing: OrgChartResponse = {
  orgid: WING_ORGID,
  descendants: true,
  scope: 'subtree',
  orgchart: {
    id: ORGCHART_ROOT_ID,
    title: 'Wing Commander',
    type: 'senior',
    members: [{ capid: 100010, display: 'Col Adeyemi, Funmi', asst: false }],
    vacant: false,
    children: [
      {
        id: 'group_cmdr_2001',
        title: 'Group 1 Commander',
        type: 'senior',
        members: [{ capid: 100011, display: 'Lt Col Brennan, Sean', asst: false }],
        vacant: false,
        children: [
          {
            id: '2001_deputy',
            title: 'Group 1 Deputy Commander',
            type: 'senior',
            members: [],
            vacant: true,
            children: [],
          },
        ],
      },
      {
        id: 'pao',
        title: 'Public Affairs Officer',
        type: 'senior',
        members: [{ capid: 100012, display: 'Capt Lindqvist, Maja', asst: false }],
        vacant: false,
        children: [],
      },
    ],
  },
}

/** The server found no chart for this scope: the page's EmptyState branch. */
export const orgChartEmpty: OrgChartResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  scope: 'self',
  orgchart: null,
}

export function orgChartFor(orgid: number): OrgChartResponse {
  return orgid === WING_ORGID ? orgChartWing : orgChartSquadron
}

// --- Handlers -----------------------------------------------------------------

/**
 * GET /api/members/:capid answers 404 here. The Org Chart test only proves that
 * a member node opens the SHARED MemberProfileModal for the right CAPID; the
 * modal's own rendering is covered by features/members (area E) with its
 * fixtures/members.ts. A 404 keeps `onUnhandledRequest: 'error'` quiet without
 * this module carrying a second copy of the deep MemberProfileResponse shape.
 */
export function memberProfileNotServed(onRequest?: (capid: number) => void) {
  return http.get('/api/members/:capid', ({ params }) => {
    onRequest?.(Number(params.capid))
    return HttpResponse.json({ error: 'Member not found' }, { status: 404 })
  })
}

export const handlers = [
  http.get('/api/reports', () => HttpResponse.json(reportsList)),
  http.get('/api/reports/:id', ({ params }) => {
    const id = String(params.id)
    const result = reportResults[id]
    if (result === undefined) {
      return HttpResponse.json({ error: `Unknown report ${id}` }, { status: 404 })
    }
    return HttpResponse.json(result)
  }),
  http.get('/api/orgs/:orgid/orgchart', ({ params }) =>
    HttpResponse.json(orgChartFor(Number(params.orgid))),
  ),
  memberProfileNotServed(),
]
