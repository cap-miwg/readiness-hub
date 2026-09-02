/*
 * Core API fixtures, typed against the real contracts so a server-side shape
 * change breaks the tests at typecheck rather than at runtime. Every identity
 * here is fictional (example.org mailboxes, made-up names and CAPIDs); never
 * seed real member data into fixtures.
 *
 * Ownership rule for parallel writers: this file holds only the shell-level
 * fixtures every page needs (session, meta, org tree, Home's three feeds).
 * Area-specific fixtures (rosters, overview, reports, member profile, ...) go
 * in NEW files under web/src/test/fixtures/<area>.ts so two writers never
 * edit the same fixture module.
 */
import type {
  AnnouncementsResponse,
  FindingsResponse,
  MeResponse,
  MetaResponse,
  MyProgressResponse,
  OrgsResponse,
} from '@shared/contracts'

export const WING_ORGID = 223
export const SQUADRON_ORGID = 490

/** An admin on a name mailbox. */
export const me: MeResponse = {
  email: 'admin@example.org',
  name: 'Ada Admin',
  role: 'admin',
  authMode: 'dev',
  homeOrgid: SQUADRON_ORGID,
}

/**
 * A viewer on a CAPID mailbox: numeric display name AND numeric local part,
 * the case Home's greeting must not read back as "Good morning, 900010."
 */
export const meMember: MeResponse = {
  email: '900010@example.org',
  name: '900010',
  role: 'viewer',
  authMode: 'dev',
  homeOrgid: SQUADRON_ORGID,
}

export const meta: MetaResponse = {
  appVersion: 'test',
  appName: 'Readiness Hub',
  lastIngestAt: '2026-08-30T19:19:00.000Z',
  downloadDate: '2026-08-28T03:24:00.000Z',
  memberCount: 1232,
  orgCount: 41,
  ingestSchedule: '0 4 * * *',
  lastRunStatus: 'succeeded',
  staleAfterHours: 26,
}

/** Same meta, but the data-age chip carries a verdict (failed last run). */
export const metaFailedRun: MetaResponse = { ...meta, lastRunStatus: 'failed' }

export const orgs: OrgsResponse = {
  anchorOrgid: WING_ORGID,
  tree: {
    orgid: WING_ORGID,
    name: 'MICHIGAN WING HQ',
    unit: '001',
    wing: 'MI',
    type: 'WING',
    scope: 'wing',
    memberCount: 22,
    children: [
      {
        orgid: SQUADRON_ORGID,
        name: 'MONROE COMPOSITE SQUADRON',
        unit: '104',
        wing: 'MI',
        type: 'SQUADRON',
        scope: 'unit',
        memberCount: 29,
        children: [],
      },
    ],
  },
}

/** A matched senior a third of the way to the next grade (Home My Progress). */
export const myProgress: MyProgressResponse = {
  matched: true,
  member: {
    capid: 900010,
    fullName: 'Capt Doe, Jane',
    rank: 'Capt',
    orgid: SQUADRON_ORGID,
    unitLabel: 'GLR-MI-104',
    scope: 'senior',
  },
  nextAction:
    'Complete Level 3 of the Education and Training program; time in grade is met in 549 days.',
  figures: [
    { label: 'Time in grade', value: '30 of 48 months' },
    { label: 'Level 3', value: '7 of 12 tasks' },
    { label: 'Specialty track', value: 'Technician' },
  ],
  checklist: [
    { label: 'Time in grade for Major', done: false, detail: '30 of 48 months' },
    { label: 'Level 3 complete', done: false, detail: '7 of 12 tasks' },
    { label: 'Specialty track technician rating', done: true, detail: null },
  ],
  expiringQuals: [],
}

/** No member record matched the sign-in address (shared or admin mailbox). */
export const myProgressUnmatched: MyProgressResponse = {
  matched: false,
  figures: [],
}

export const announcements: AnnouncementsResponse = { announcements: [] }

export const findings: FindingsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  findings: [
    {
      id: 'es-quals-expired',
      category: 'action',
      text: '1 Emergency Services qualification expired in the last 60 days: 1 CAP Drivers License.',
      href: `/reports?orgid=${SQUADRON_ORGID}&report=es-expirations`,
      actionLabel: 'Review expirations',
      rank: 1,
    },
    {
      id: 'memberships-expiring-30',
      category: 'watch',
      text: '2 memberships expire within 30 days.',
      href: `/unit?orgid=${SQUADRON_ORGID}&section=personnel`,
      actionLabel: 'Open renewal list',
      rank: 2,
    },
  ],
  clearedFindings: [],
}

export const findingsEmpty: FindingsResponse = {
  orgid: SQUADRON_ORGID,
  descendants: false,
  findings: [],
  clearedFindings: [],
}
