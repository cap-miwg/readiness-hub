/*
 * Member-area fixtures (TEST_PLAN.md area E): one senior and one cadet, each
 * as both a roster row and a full profile, plus MSW handlers for the profile
 * endpoint and its three lazy detail endpoints. Typed against the real
 * contracts so a server-side shape change breaks these at typecheck.
 *
 * Every identity here is fictional (example.org mailboxes, made-up names and
 * 9001xx CAPIDs, a GLR-MI-999 unit that does not exist). Never seed real
 * member data into fixtures (CLAUDE.md section 5).
 *
 * Deliberate design points the tests lean on:
 * - The senior's Level 1 is `completed` WITH `totalReq > 0`, the regression
 *   case where the profile used to print "4 of 4 required tasks" beside the
 *   completion mark; Level 2 Part 1 is `in-progress` so the fraction shows.
 * - Neither profile carries `restricted` (no DOB, no parent email): these are
 *   viewer-shaped payloads. The senior's `age` is an adult; the cadet's is a
 *   minor, so only the "Under 18" marker may render, never the number.
 * - Profile dates are full ISO timestamps (the Jsonified form the server
 *   emits); roster-row dates are date-only. Both must render through fmtDate.
 * - The senior row has every EsCell input (counts + expiring + SET); the cadet
 *   row has only counts, with `expired: 1`, and a `nextReqSummary`.
 *
 * Install per file: `beforeEach(() => server.use(...handlers))`.
 */
import type {
  CadetNextReqSummaryItem,
  CadetRow,
  MemberAchievementDetailResponse,
  MemberEsTreeResponse,
  MemberLevelDetailResponse,
  MemberProfileResponse,
  SeniorLevelId,
  SeniorRow,
} from '@shared/contracts'
import type {
  CadetDetailJson,
  EsQualJson,
  LevelsProgressJson,
  SeniorDetailJson,
  SeniorPromotionJson,
} from '../../features/members/shared'
import { LEVEL_META } from '../../features/members/shared'
import { SQUADRON_ORGID } from '../fixtures'
import { http, HttpResponse } from '../msw'

export const SENIOR_CAPID = 900101
export const CADET_CAPID = 900202
export const UNIT_LABEL = 'GLR-MI-999'

// --- Senior: Capt Avery Testerson --------------------------------------------

/**
 * Level 1 complete (with logged tasks), Level 2 Part 1 three of eight tasks in,
 * everything after never started.
 */
export const seniorLevels: LevelsProgressJson = {
  L1: {
    percent: 100,
    status: 'completed',
    approvalStatus: 'approved',
    date: '2019-06-15T04:00:00.000Z',
    pathId: 1,
    totalReq: 4,
    totalComp: 4,
    legacy: false,
  },
  L2P1: {
    percent: 38,
    status: 'in-progress',
    approvalStatus: null,
    date: null,
    pathId: 2,
    totalReq: 8,
    totalComp: 3,
    legacy: false,
  },
  L2P2: {
    percent: 0,
    status: 'not-started',
    approvalStatus: null,
    date: null,
    pathId: 3,
    totalReq: 0,
    totalComp: 0,
    legacy: false,
  },
  L3: {
    percent: 0,
    status: 'not-started',
    approvalStatus: null,
    date: null,
    pathId: 4,
    totalReq: 0,
    totalComp: 0,
    legacy: false,
  },
  L4: {
    percent: 0,
    status: 'not-started',
    approvalStatus: null,
    date: null,
    pathId: 5,
    totalReq: 0,
    totalComp: 0,
    legacy: false,
  },
  L5: {
    percent: 0,
    status: 'not-started',
    approvalStatus: null,
    date: null,
    pathId: 6,
    totalReq: 0,
    totalComp: 0,
    legacy: false,
  },
}

export const seniorPromotion: SeniorPromotionJson = {
  currentRank: 'Capt',
  nextRank: 'Maj',
  rankDate: '2024-02-20T05:00:00.000Z',
  tigMonthsCurrent: 30,
  tigMonthsRequired: 48,
  eligibleDate: '2028-02-20T05:00:00.000Z',
  isTigMet: false,
  levelRequired: 'Level 3',
  levelCurrent: 'Level 1',
  isLevelMet: false,
  dutyReq: null,
  isDutyMet: true,
  dutyStatusString: '',
  currentDutyMonths: 0,
  membershipMonthsRequired: null,
  membershipMonthsCurrent: 60,
  isMembershipMet: true,
  isEligible: false,
}

/** Active, expiring soon, and held as a skills evaluator. */
export const seniorQualGtm3: EsQualJson = {
  achvId: 55,
  name: 'GTM3 - Ground Team Member 3',
  functionalArea: 'Ground Team',
  status: 'Active',
  statusRaw: 'ACTIVE',
  completed: '2024-05-04T04:00:00.000Z',
  expiration: '2026-10-01T04:00:00.000Z',
  daysTilExpiration: 29,
  isExpiringSoon: true,
  isSkillsEvaluator: true,
  originallyAccomplished: '2018-05-04T04:00:00.000Z',
  authDate: '2024-05-04T04:00:00.000Z',
}

export const seniorQualUdfExpired: EsQualJson = {
  achvId: 61,
  name: 'UDF - Urban Direction Finding Team',
  functionalArea: 'Ground Team',
  status: 'Expired',
  statusRaw: 'EXPIRED',
  completed: '2022-01-09T05:00:00.000Z',
  expiration: '2025-01-09T05:00:00.000Z',
  daysTilExpiration: -600,
  isExpiringSoon: false,
  isSkillsEvaluator: false,
  originallyAccomplished: null,
  authDate: null,
}

export const seniorDetail: SeniorDetailJson = {
  capid: SENIOR_CAPID,
  nameFirst: 'Avery',
  nameLast: 'Testerson',
  rank: 'Capt',
  orgid: SQUADRON_ORGID,
  memberUnitName: UNIT_LABEL,
  duties: [
    {
      name: 'INFORMATION TECHNOLOGIES OFFICER',
      isAsst: false,
      date: '2023-01-10T05:00:00.000Z',
      orgString: UNIT_LABEL,
      displayName: 'Information Technologies Officer',
      hasTrack: true,
      warningMsg: '',
    },
  ],
  tracks: [
    {
      name: 'INFORMATION TECHNOLOGY',
      level: 'TECHNICIAN',
      date: '2022-11-02T05:00:00.000Z',
      hasDuty: true,
      warningMsg: '',
    },
  ],
  seniorAwards: [],
  levelsProgress: seniorLevels,
  level2Track: 'Information Technology',
  currentLevel: 1,
  rankDate: '2024-02-20T05:00:00.000Z',
  promotion: seniorPromotion,
}

const seniorQuals: EsQualJson[] = [seniorQualGtm3, seniorQualUdfExpired]

export const seniorProfile: MemberProfileResponse = {
  capid: SENIOR_CAPID,
  orgid: SQUADRON_ORGID,
  fullName: 'Capt Testerson, Avery',
  nameLast: 'Testerson',
  nameFirst: 'Avery',
  rank: 'Capt',
  memberType: 'SENIOR',
  joined: '2021-03-14T04:00:00.000Z',
  expiration: '2027-03-31T04:00:00.000Z',
  rankDate: '2024-02-20T05:00:00.000Z',
  age: 43,
  isSeniorScope: true,
  isCadetScope: false,
  currentLevel: 'Level 1',
  phase: null,
  promotion: { kind: 'senior', details: seniorPromotion },
  promotable: false,
  cadetState: null,
  esSummary: {
    counts: { active: 3, training: 1, expired: 1, missing: 0, notApproved: 0 },
    qualifications: seniorQuals,
  },
  esExpiringCount: 1,
  detail: {
    senior: seniorDetail,
    cadet: null,
    esDashboard: seniorQuals,
    esAll: seniorQuals,
  },
  email: 'avery.testerson@example.org',
  doNotContact: false,
}

export const seniorRow: SeniorRow = {
  capid: SENIOR_CAPID,
  orgid: SQUADRON_ORGID,
  fullName: 'Capt Testerson, Avery',
  nameLast: 'Testerson',
  nameFirst: 'Avery',
  rank: 'Capt',
  memberType: 'SENIOR',
  joined: '2021-03-14',
  expiration: '2027-03-31',
  rankDate: '2024-02-20',
  currentLevel: 'Level 1',
  levelProgress: seniorLevels,
  duties: [
    {
      duty: 'INFORMATION TECHNOLOGIES OFFICER',
      asst: false,
      heldAtOrgid: SQUADRON_ORGID,
      functArea: 'IT',
      lvl: null,
      source: 'senior',
    },
  ],
  tracks: [{ track: 'INFORMATION TECHNOLOGY', trackLevel: 'TECHNICIAN' }],
  promotion: seniorPromotion,
  promotable: false,
  promotableOn: null,
  tigEligibleOn: '2028-02-20',
  esCounts: { active: 3, training: 1, expired: 1, missing: 0, notApproved: 0 },
  esExpiringCount: 1,
  setRated: true,
}

// --- Cadet: C/TSgt Riley Sample ----------------------------------------------

/**
 * Eight next-achievement requirements, four complete, spanning five of the
 * six requirement categories (no SDA at this achievement).
 */
export const cadetRequirements: NonNullable<CadetDetailJson['nextRequirements']>['requirements'] = [
  { key: 'leadershipTest', label: 'Leadership Test', completed: true, value: 'Passed' },
  { key: 'drillTest', label: 'Drill Test', completed: false, value: null },
  { key: 'aerospaceTest', label: 'Aerospace Test', completed: true, value: 'Passed' },
  { key: 'physicalFitness', label: 'Physical Fitness (HFZ)', completed: true, value: 'Current' },
  { key: 'characterDevelopment', label: 'Character Development', completed: false, value: null },
  { key: 'activeParticipation', label: 'Active Participation', completed: true, value: null },
  { key: 'cadetOath', label: 'Cadet Oath', completed: false, value: null },
  { key: 'timeInGrade', label: 'Time in Grade', completed: false, value: '4w 5d of 8w' },
]

/** The roster's slim echo of cadetRequirements: same keys, same completion. */
export const cadetNextReqSummary: CadetNextReqSummaryItem[] = [
  { key: 'leadershipTest', category: 'leadership', completed: true },
  { key: 'drillTest', category: 'leadership', completed: false },
  { key: 'aerospaceTest', category: 'aerospace', completed: true },
  { key: 'physicalFitness', category: 'fitness', completed: true },
  { key: 'characterDevelopment', category: 'character', completed: false },
  { key: 'activeParticipation', category: 'character', completed: true },
  { key: 'cadetOath', category: 'character', completed: false },
  { key: 'timeInGrade', category: 'other', completed: false },
]

export const cadetQualGes: EsQualJson = {
  achvId: 53,
  name: 'GES - General Emergency Services',
  functionalArea: null,
  status: 'Active',
  statusRaw: 'ACTIVE',
  completed: '2025-02-11T05:00:00.000Z',
  expiration: null,
  daysTilExpiration: null,
  isExpiringSoon: false,
  isSkillsEvaluator: false,
  originallyAccomplished: null,
  authDate: '2025-02-11T05:00:00.000Z',
}

export const cadetQualGtm3Expired: EsQualJson = {
  achvId: 55,
  name: 'GTM3 - Ground Team Member 3',
  functionalArea: 'Ground Team',
  status: 'Expired',
  statusRaw: 'EXPIRED',
  completed: '2024-03-05T05:00:00.000Z',
  expiration: '2026-03-05T05:00:00.000Z',
  daysTilExpiration: -181,
  isExpiringSoon: false,
  isSkillsEvaluator: false,
  originallyAccomplished: null,
  authDate: null,
}

const cadetQuals: EsQualJson[] = [cadetQualGes, cadetQualGtm3Expired]

export const cadetDetail: CadetDetailJson = {
  capid: CADET_CAPID,
  nameFirst: 'Riley',
  nameLast: 'Sample',
  orgid: SQUADRON_ORGID,
  unitName: UNIT_LABEL,
  rank: 'C/TSgt',
  rankDate: '2026-06-02T04:00:00.000Z',
  cadetDuties: [{ duty: 'Flight Sergeant', date: '2026-06-09T04:00:00.000Z', orgName: UNIT_LABEL }],
  approvedAchievements: [1, 2, 3, 4, 5],
  currentAchievement: 5,
  currentAchievementName: 'Achievement 4 (Rickenbacker)',
  publicAchievementNumber: 4,
  nextAchievement: 6,
  nextAchievementName: 'Achievement 5',
  phase: 2,
  timeInGrade: { days: 33, weeks: 4, isEligible: false, eligibleOn: '2026-07-28T04:00:00.000Z' },
  tigCompleteOn: '2026-07-28T04:00:00.000Z',
  lastPromotionDate: '2026-06-02T04:00:00.000Z',
  hfz: {
    status: 'PASSED',
    message: 'HFZ passed within the 180-day window',
    date: '2026-05-12T04:00:00.000Z',
    validUntil: '2026-11-08T05:00:00.000Z',
  },
  hfzValidUntil: '2026-11-08T05:00:00.000Z',
  promotion: { state: 'IN_PROGRESS', message: 'Working on requirements for the next achievement' },
  nextRequirements: {
    achievementId: 6,
    requirements: cadetRequirements,
    completed: cadetRequirements.filter(r => r.completed),
    pending: cadetRequirements.filter(r => !r.completed),
    completionPercent: 50,
  },
  milestoneAwards: [{ award: 'Wright Brothers Award', awardNo: '20887', completed: '2026-01-20T05:00:00.000Z' }],
  honorCreditAchievements: [{ achievementId: 2, earnedDate: '2025-09-03' }],
  nextHonorCreditStatus: {
    earned: false,
    earnedDate: null,
    reason: 'Modules incomplete',
    legacyDetails: {
      leadershipModule: true,
      aerospaceModule: false,
      leadershipTest: true,
      aerospaceTest: false,
    },
  },
}

export const cadetProfile: MemberProfileResponse = {
  capid: CADET_CAPID,
  orgid: SQUADRON_ORGID,
  fullName: 'C/TSgt Sample, Riley',
  nameLast: 'Sample',
  nameFirst: 'Riley',
  rank: 'C/TSgt',
  memberType: 'CADET',
  joined: '2024-08-20T04:00:00.000Z',
  expiration: '2027-08-31T04:00:00.000Z',
  rankDate: '2026-06-02T04:00:00.000Z',
  age: 16,
  isSeniorScope: false,
  isCadetScope: true,
  currentLevel: null,
  phase: '2',
  promotion: { kind: 'cadet', readiness: cadetDetail.promotion },
  promotable: false,
  cadetState: 'IN_PROGRESS',
  esSummary: {
    counts: { active: 1, training: 0, expired: 1, missing: 0, notApproved: 0 },
    qualifications: cadetQuals,
  },
  esExpiringCount: 0,
  detail: {
    senior: null,
    cadet: cadetDetail,
    esDashboard: cadetQuals,
    esAll: cadetQuals,
  },
  email: 'riley.sample@example.org',
  doNotContact: false,
}

export const cadetRow: CadetRow = {
  capid: CADET_CAPID,
  orgid: SQUADRON_ORGID,
  fullName: 'C/TSgt Sample, Riley',
  nameLast: 'Sample',
  nameFirst: 'Riley',
  rank: 'C/TSgt',
  memberType: 'CADET',
  joined: '2024-08-20',
  expiration: '2027-08-31',
  phase: '2',
  state: 'IN_PROGRESS',
  stateMessage: 'Working on requirements for the next achievement',
  nextAchvId: 6,
  nextAchvPublicNumber: 5,
  tigCompleteOn: '2026-07-28',
  hfzValidUntil: '2026-11-08',
  lastPromotionOn: '2026-06-02',
  daysSincePromotion: 92,
  honorCredit: true,
  honorCreditCount: 1,
  duties: [{ duty: 'Flight Sergeant', asst: false, heldAtOrgid: SQUADRON_ORGID }],
  esCounts: { active: 1, training: 0, expired: 1, missing: 0, notApproved: 0 },
  nextReqSummary: cadetNextReqSummary,
}

// --- Lazy detail endpoints ---------------------------------------------------

const profilesByCapid = new Map<number, MemberProfileResponse>([
  [SENIOR_CAPID, seniorProfile],
  [CADET_CAPID, cadetProfile],
])

const LEVEL_IDS: readonly SeniorLevelId[] = LEVEL_META.map(m => m.id)

function isLevelId(v: string): v is SeniorLevelId {
  return (LEVEL_IDS as readonly string[]).includes(v)
}

/** Level detail that agrees with the summary already on the senior's row. */
export function levelDetailFor(capid: number, levelId: SeniorLevelId): MemberLevelDetailResponse {
  const p = seniorLevels[levelId]
  const meta = LEVEL_META.find(m => m.id === levelId)
  return {
    capid,
    levelId,
    name: meta?.name ?? levelId,
    status: p.status,
    approvalStatus: p.approvalStatus,
    percent: p.percent,
    totalComp: p.totalComp,
    totalReq: p.totalReq,
    date: p.date,
    legacy: p.legacy,
    groups:
      p.totalReq > 0
        ? [
            {
              groupName: 'Core tasks',
              required: p.totalReq,
              completedCount: p.totalComp,
              tasks: Array.from({ length: p.totalReq }, (_, i) => ({
                taskId: 1000 + i,
                taskName: `Task ${i + 1}`,
                description: null,
                completed: i < p.totalComp,
              })),
            },
          ]
        : [],
  }
}

export function esTreeFor(capid: number, achvId: number): MemberEsTreeResponse {
  const qual = [...seniorQuals, ...cadetQuals].find(q => q.achvId === achvId)
  return {
    capid,
    achvId,
    name: qual?.name ?? `Qualification ${achvId}`,
    functionalArea: qual?.functionalArea ?? null,
    prerequisites: [
      {
        achvId: 53,
        name: 'GES - General Emergency Services',
        functionalArea: null,
        held: true,
        prerequisites: [],
      },
    ],
    steps: [
      {
        stepId: 1,
        stepName: 'Prerequisites',
        tasks: [
          {
            taskId: 5001,
            taskName: 'Complete GES',
            functionalArea: null,
            completed: true,
            completedDate: '2024-01-15',
            expiration: null,
            status: 'ACTIVE',
          },
        ],
      },
    ],
    eligible: true,
    reasons: [],
  }
}

export function achievementDetailFor(capid: number, achievementId: number): MemberAchievementDetailResponse {
  const isNext = achievementId === cadetDetail.nextAchievement
  const reqs = isNext ? cadetRequirements : cadetRequirements.map(r => ({ ...r, completed: true }))
  const done = reqs.filter(r => r.completed).length
  return {
    capid,
    achievementId,
    publicNumber: achievementId,
    name: `Achievement ${achievementId}`,
    rank: 'C/TSgt',
    approved: !isNext,
    completed: done,
    total: reqs.length,
    completionPercent: Math.round((done / reqs.length) * 100),
    requirements: reqs,
  }
}

/**
 * Install per file with `beforeEach(() => server.use(...handlers))`. Unknown
 * CAPIDs answer 404 so a test can drive the profile's error banner.
 */
export const handlers = [
  http.get('/api/members/:capid', ({ params }) => {
    const m = profilesByCapid.get(Number(params['capid']))
    return m !== undefined
      ? HttpResponse.json(m)
      : HttpResponse.json({ error: 'Member not found' }, { status: 404 })
  }),
  http.get('/api/members/:capid/level/:levelId', ({ params }) => {
    const levelId = String(params['levelId'])
    if (!isLevelId(levelId)) return HttpResponse.json({ error: 'Unknown level' }, { status: 404 })
    return HttpResponse.json(levelDetailFor(Number(params['capid']), levelId))
  }),
  http.get('/api/members/:capid/es/:achvId/tree', ({ params }) =>
    HttpResponse.json(esTreeFor(Number(params['capid']), Number(params['achvId']))),
  ),
  http.get('/api/members/:capid/achievement/:achievementId', ({ params }) =>
    HttpResponse.json(achievementDetailFor(Number(params['capid']), Number(params['achievementId']))),
  ),
]
