/*
 * Area F2 fixtures: the senior and cadet roster responses the Seniors and
 * Cadets pages render, plus MSW handlers that apply the pages' filter params
 * the way the server does (enough of the SeniorsQuery / CadetsQuery semantics
 * documented in @shared/contracts for "filtering narrows the rows" to be a
 * real request round trip rather than a static swap).
 *
 * Everyone here is fictional (made-up names, 9001xx / 9002xx CAPIDs); never
 * seed real member data. Rows carry no date of birth or age, and the profile
 * stub serves `age: null`: the page tests assert that neither ever renders.
 *
 * Install per file: `beforeEach(() => server.use(...handlers))`.
 */
import { http, HttpResponse, type RequestHandler } from 'msw'
import type {
  CadetRow,
  CadetsResponse,
  MemberProfileResponse,
  RankCategory,
  SeniorLevelId,
  SeniorRow,
  SeniorsResponse,
} from '@shared/contracts'
import { SQUADRON_ORGID, WING_ORGID } from '../fixtures'

// --- Types derived from the contracts (server stays the source of truth) ----

type LevelsProgressJson = NonNullable<SeniorRow['levelProgress']>
type LevelProgressJson = LevelsProgressJson[SeniorLevelId]
type SeniorPromotionJson = NonNullable<SeniorRow['promotion']>

export const LEVEL_IDS: readonly SeniorLevelId[] = ['L1', 'L2P1', 'L2P2', 'L3', 'L4', 'L5']

function isLevelId(v: string): v is SeniorLevelId {
  return (LEVEL_IDS as readonly string[]).includes(v)
}

// --- E&T level progress builders ------------------------------------------

const NOT_STARTED: LevelProgressJson = {
  percent: 0,
  status: 'not-started',
  approvalStatus: null,
  date: null,
  pathId: null,
  totalReq: 0,
  totalComp: 0,
  legacy: false,
}

function completed(date: string, totalReq = 8): LevelProgressJson {
  return {
    ...NOT_STARTED,
    percent: 100,
    status: 'completed',
    approvalStatus: 'approved',
    date,
    totalReq,
    totalComp: totalReq,
  }
}

function inProgress(totalComp: number, totalReq: number): LevelProgressJson {
  return {
    ...NOT_STARTED,
    percent: Math.round((100 * totalComp) / totalReq),
    status: 'in-progress',
    totalReq,
    totalComp,
  }
}

function levelsProgress(overrides: Partial<Record<SeniorLevelId, LevelProgressJson>>): LevelsProgressJson {
  return {
    L1: NOT_STARTED,
    L2P1: NOT_STARTED,
    L2P2: NOT_STARTED,
    L3: NOT_STARTED,
    L4: NOT_STARTED,
    L5: NOT_STARTED,
    ...overrides,
  }
}

const NO_ES: SeniorRow['esCounts'] = { active: 0, training: 0, expired: 0, missing: 0, notApproved: 0 }

// --- Seniors --------------------------------------------------------------

/**
 * The row that carries every roster mark at once: L1-L3 complete with L4 in
 * progress, a Master-rated track, a command billet, two EXPIRED ES quals, and
 * the skills-evaluator (SET) rating. Promotable now.
 */
export const seniorVance: SeniorRow = {
  capid: 900101,
  orgid: SQUADRON_ORGID,
  fullName: 'Rhea Vance',
  nameLast: 'Vance',
  nameFirst: 'Rhea',
  rank: 'Capt',
  memberType: 'SENIOR',
  joined: '2018-04-12',
  expiration: '2027-04-30',
  rankDate: '2023-01-15',
  currentLevel: 'Level 3',
  levelProgress: levelsProgress({
    L1: completed('2018-09-01', 6),
    L2P1: completed('2019-06-15', 5),
    L2P2: completed('2020-02-20', 5),
    L3: completed('2022-11-30', 10),
    L4: inProgress(5, 12),
  }),
  duties: [
    {
      duty: 'DEPUTY COMMANDER FOR SENIORS',
      asst: false,
      heldAtOrgid: SQUADRON_ORGID,
      functArea: 'CC',
      lvl: null,
      source: 'senior',
    },
  ],
  tracks: [{ track: 'CADET PROGRAMS', trackLevel: 'MASTER' }],
  promotion: null,
  promotable: true,
  promotableOn: '2026-01-15',
  tigEligibleOn: '2026-01-15',
  esCounts: { active: 3, training: 1, expired: 2, missing: 0, notApproved: 0 },
  esExpiringCount: 0,
  setRated: true,
}

/**
 * An NCO holding an assistant duty AT THE WING (cross-unit), with one ES
 * qualification expiring soon and a next-promotion date in the future.
 */
export const seniorOkafor: SeniorRow = {
  capid: 900102,
  orgid: SQUADRON_ORGID,
  fullName: 'Idris Okafor',
  nameLast: 'Okafor',
  nameFirst: 'Idris',
  rank: 'SMSgt',
  memberType: 'SENIOR',
  joined: '2016-10-03',
  expiration: '2027-10-31',
  rankDate: '2025-03-01',
  currentLevel: 'Level 2',
  levelProgress: levelsProgress({
    L1: completed('2017-02-11', 6),
    L2P1: completed('2018-08-04', 5),
    L2P2: completed('2019-12-19', 5),
    L3: inProgress(3, 10),
  }),
  duties: [
    {
      duty: 'INFORMATION TECHNOLOGIES OFFICER',
      asst: true,
      heldAtOrgid: WING_ORGID,
      functArea: 'IT',
      lvl: null,
      source: 'senior',
    },
  ],
  tracks: [{ track: 'INFORMATION TECHNOLOGY', trackLevel: 'TECHNICIAN' }],
  promotion: {
    currentRank: 'SMSgt',
    nextRank: 'CMSgt',
    rankDate: '2025-03-01',
    tigMonthsCurrent: 18,
    tigMonthsRequired: 24,
    eligibleDate: '2027-03-01',
    isTigMet: false,
    levelRequired: 'Level 3',
    levelCurrent: 'Level 2',
    isLevelMet: false,
    dutyReq: 'NCO Advisor',
    isDutyMet: false,
    dutyStatusString: 'Needs an NCO duty',
    currentDutyMonths: 0,
    membershipMonthsRequired: null,
    membershipMonthsCurrent: 118,
    isMembershipMet: true,
    isEligible: false,
  } satisfies SeniorPromotionJson,
  promotable: false,
  promotableOn: '2027-03-01',
  tigEligibleOn: '2027-03-01',
  esCounts: { active: 1, training: 0, expired: 0, missing: 0, notApproved: 0 },
  esExpiringCount: 1,
  setRated: false,
}

/** A brand-new officer: no duties, no tracks, no ES record (the quiet row). */
export const seniorLindqvist: SeniorRow = {
  capid: 900103,
  orgid: SQUADRON_ORGID,
  fullName: 'Mara Lindqvist',
  nameLast: 'Lindqvist',
  nameFirst: 'Mara',
  rank: '2d Lt',
  memberType: 'SENIOR',
  joined: '2025-11-02',
  expiration: '2026-11-30',
  rankDate: '2026-05-01',
  currentLevel: 'Level 1',
  levelProgress: levelsProgress({
    L1: completed('2026-02-14', 6),
    L2P1: inProgress(2, 6),
  }),
  duties: [],
  tracks: [],
  promotion: null,
  promotable: false,
  promotableOn: null,
  tigEligibleOn: null,
  esCounts: NO_ES,
  esExpiringCount: 0,
  setRated: false,
}

/** A Senior-rated ES officer through L4, working L5; many active ES quals. */
export const seniorBrightwater: SeniorRow = {
  capid: 900104,
  orgid: SQUADRON_ORGID,
  fullName: 'Cole Brightwater',
  nameLast: 'Brightwater',
  nameFirst: 'Cole',
  rank: 'Maj',
  memberType: 'SENIOR',
  joined: '2012-06-20',
  expiration: '2027-06-30',
  rankDate: '2024-08-10',
  currentLevel: 'Level 4',
  levelProgress: levelsProgress({
    L1: completed('2012-12-01', 6),
    L2P1: completed('2013-10-10', 5),
    L2P2: completed('2014-07-07', 5),
    L3: completed('2017-03-03', 10),
    L4: completed('2021-09-09', 12),
    L5: inProgress(4, 9),
  }),
  duties: [
    {
      duty: 'EMERGENCY SERVICES OFFICER',
      asst: false,
      heldAtOrgid: SQUADRON_ORGID,
      functArea: 'ES',
      lvl: null,
      source: 'senior',
    },
  ],
  tracks: [{ track: 'EMERGENCY SERVICES', trackLevel: 'SENIOR' }],
  promotion: {
    currentRank: 'Maj',
    nextRank: 'Lt Col',
    rankDate: '2024-08-10',
    tigMonthsCurrent: 24,
    tigMonthsRequired: 48,
    eligibleDate: '2028-08-10',
    isTigMet: false,
    levelRequired: 'Level 5',
    levelCurrent: 'Level 4',
    isLevelMet: false,
    dutyReq: null,
    isDutyMet: true,
    dutyStatusString: 'No duty requirement',
    currentDutyMonths: 30,
    membershipMonthsRequired: null,
    membershipMonthsCurrent: 170,
    isMembershipMet: true,
    isEligible: false,
  } satisfies SeniorPromotionJson,
  promotable: false,
  promotableOn: '2028-08-10',
  tigEligibleOn: '2028-08-10',
  esCounts: { active: 6, training: 2, expired: 0, missing: 0, notApproved: 0 },
  esExpiringCount: 0,
  setRated: false,
}

export const seniorRows: readonly SeniorRow[] = [seniorVance, seniorOkafor, seniorLindqvist, seniorBrightwater]

// --- Cadets ---------------------------------------------------------------

/**
 * READY for promotion, two honor credits, one EXPIRED ES qual, a leadership
 * billet in the home unit, every next-achievement requirement complete.
 */
export const cadetAchebe: CadetRow = {
  capid: 900201,
  orgid: SQUADRON_ORGID,
  fullName: 'Tomas Achebe',
  nameLast: 'Achebe',
  nameFirst: 'Tomas',
  rank: 'C/SSgt',
  memberType: 'CADET',
  joined: '2024-09-10',
  expiration: '2027-09-30',
  phase: '2',
  state: 'READY',
  stateMessage: 'Eligible for promotion',
  nextAchvId: 5,
  nextAchvPublicNumber: 5,
  tigCompleteOn: '2026-08-01',
  hfzValidUntil: '2027-01-31',
  lastPromotionOn: '2026-06-01',
  daysSincePromotion: 93,
  honorCredit: true,
  honorCreditCount: 2,
  duties: [{ duty: 'CADET FLIGHT SERGEANT', asst: false, heldAtOrgid: SQUADRON_ORGID }],
  esCounts: { active: 1, training: 1, expired: 1, missing: 0, notApproved: 0 },
  nextReqSummary: [
    { key: 'leadership', category: 'leadership', completed: true },
    { key: 'aerospace', category: 'aerospace', completed: true },
    { key: 'fitness', category: 'fitness', completed: true },
    { key: 'character', category: 'character', completed: true },
  ],
}

/** Waiting only on time in grade (TIG completes after the fixed clock). */
export const cadetDelacroix: CadetRow = {
  capid: 900202,
  orgid: SQUADRON_ORGID,
  fullName: 'Wren Delacroix',
  nameLast: 'Delacroix',
  nameFirst: 'Wren',
  rank: 'C/A1C',
  memberType: 'CADET',
  joined: '2026-01-20',
  expiration: '2027-01-31',
  phase: '1',
  state: 'TIME_PENDING',
  stateMessage: 'Time in grade completes 2026-11-15',
  nextAchvId: 3,
  nextAchvPublicNumber: 3,
  tigCompleteOn: '2026-11-15',
  hfzValidUntil: null,
  lastPromotionOn: '2026-08-01',
  daysSincePromotion: 32,
  honorCredit: false,
  honorCreditCount: 0,
  duties: [],
  esCounts: NO_ES,
  nextReqSummary: [
    { key: 'leadership', category: 'leadership', completed: true },
    { key: 'aerospace', category: 'aerospace', completed: true },
    { key: 'fitness', category: 'fitness', completed: true },
  ],
}

/**
 * In progress toward Achievement 7 with an HFZ credit that LAPSED before the
 * fixed clock (the HFZ blocker), a cross-unit billet at the wing, 3 of 5
 * requirements done.
 */
export const cadetFerreira: CadetRow = {
  capid: 900203,
  orgid: SQUADRON_ORGID,
  fullName: 'Lucan Ferreira',
  nameLast: 'Ferreira',
  nameFirst: 'Lucan',
  rank: 'C/TSgt',
  memberType: 'CADET',
  joined: '2023-03-05',
  expiration: '2027-03-31',
  phase: '2',
  state: 'IN_PROGRESS',
  stateMessage: 'Working on Achievement 7',
  nextAchvId: 7,
  nextAchvPublicNumber: 7,
  tigCompleteOn: '2026-07-01',
  hfzValidUntil: '2026-05-01',
  lastPromotionOn: '2026-05-01',
  daysSincePromotion: 124,
  honorCredit: false,
  honorCreditCount: 0,
  duties: [{ duty: 'CADET ELEMENT LEADER', asst: false, heldAtOrgid: WING_ORGID }],
  esCounts: { active: 2, training: 0, expired: 0, missing: 0, notApproved: 0 },
  nextReqSummary: [
    { key: 'leadership', category: 'leadership', completed: true },
    { key: 'aerospace', category: 'aerospace', completed: true },
    { key: 'fitness', category: 'fitness', completed: false },
    { key: 'character', category: 'character', completed: true },
    { key: 'sda', category: 'sda', completed: false },
  ],
}

/** A new cadet with no promotion yet: no TIG date, no duration, 1 of 4 done. */
export const cadetHaddad: CadetRow = {
  capid: 900204,
  orgid: SQUADRON_ORGID,
  fullName: 'Noor Haddad',
  nameLast: 'Haddad',
  nameFirst: 'Noor',
  rank: 'C/Amn',
  memberType: 'CADET',
  joined: '2026-06-14',
  expiration: '2027-06-30',
  phase: '1',
  state: 'IN_PROGRESS',
  stateMessage: 'Working on Achievement 2',
  nextAchvId: 2,
  nextAchvPublicNumber: 2,
  tigCompleteOn: null,
  hfzValidUntil: null,
  lastPromotionOn: null,
  daysSincePromotion: null,
  honorCredit: false,
  honorCreditCount: 0,
  duties: [],
  esCounts: NO_ES,
  nextReqSummary: [
    { key: 'leadership', category: 'leadership', completed: true },
    { key: 'aerospace', category: 'aerospace', completed: false },
    { key: 'fitness', category: 'fitness', completed: false },
    { key: 'character', category: 'character', completed: false },
  ],
}

export const cadetRows: readonly CadetRow[] = [cadetAchebe, cadetDelacroix, cadetFerreira, cadetHaddad]

// --- Server-side filter semantics (SeniorsQuery / CadetsQuery) --------------

/** Repeated keys (?duty=A&duty=B) or comma-separated, as the contract allows. */
function listParam(params: URLSearchParams, key: string): Set<string> {
  return new Set(
    params
      .getAll(key)
      .flatMap(v => v.split(','))
      .map(v => v.trim().toUpperCase())
      .filter(v => v !== ''),
  )
}

const NCO_RANKS = new Set(['SSGT', 'TSGT', 'MSGT', 'SMSGT', 'CMSGT'])
const FLIGHT_RANKS = new Set(['FO', 'TFO', 'SFO'])

function rankCategoryOf(rank: string): RankCategory {
  const u = rank.toUpperCase().replace(/\s+/g, '')
  if (u === 'SM') return 'SM'
  if (NCO_RANKS.has(u)) return 'NCO'
  if (FLIGHT_RANKS.has(u)) return 'FLIGHT'
  return 'OFFICER'
}

function isLevelComplete(row: SeniorRow, id: string): boolean {
  return isLevelId(id) && row.levelProgress?.[id]?.status === 'completed'
}

function anySubstring(haystack: string, needles: Set<string>): boolean {
  const h = haystack.toUpperCase()
  return [...needles].some(n => h.includes(n))
}

export function filterSeniors(rows: readonly SeniorRow[], params: URLSearchParams): SeniorRow[] {
  const rankCategories = listParam(params, 'rankCategory')
  const ranks = listParam(params, 'rank')
  const trackLevels = listParam(params, 'trackLevel')
  const tracks = listParam(params, 'track')
  const functAreas = listParam(params, 'functArea')
  const duties = listParam(params, 'duty')
  const dutyAsst = params.get('dutyAsst')
  const levelComplete = params.get('levelComplete')
  const levelIncomplete = params.get('levelIncomplete')
  const promotable = params.get('promotable') === 'true'

  return rows.filter(r => {
    if (rankCategories.size > 0 && !rankCategories.has(rankCategoryOf(r.rank))) return false
    if (ranks.size > 0 && !ranks.has(r.rank.toUpperCase())) return false
    if (tracks.size > 0 && !r.tracks.some(t => anySubstring(t.track, tracks))) return false
    if (trackLevels.size > 0) {
      // NONE matches members with no tracks, only when no track filter is set;
      // track + trackLevel together must match on the same track (AND).
      const matchesNone = trackLevels.has('NONE') && tracks.size === 0 && r.tracks.length === 0
      const matchesLevel = r.tracks.some(
        t =>
          trackLevels.has(t.trackLevel.toUpperCase()) &&
          (tracks.size === 0 || anySubstring(t.track, tracks)),
      )
      if (!matchesNone && !matchesLevel) return false
    }
    if (
      functAreas.size > 0 &&
      !r.duties.some(d => d.functArea !== null && functAreas.has(d.functArea.toUpperCase()))
    ) {
      return false
    }
    if (duties.size > 0 && !r.duties.some(d => anySubstring(d.duty, duties))) return false
    if (dutyAsst === 'primary' && !r.duties.some(d => !d.asst)) return false
    if (dutyAsst === 'assistant' && !r.duties.some(d => d.asst)) return false
    if (levelComplete !== null && !isLevelComplete(r, levelComplete)) return false
    if (levelIncomplete !== null && isLevelComplete(r, levelIncomplete)) return false
    if (promotable && !r.promotable) return false
    return true
  })
}

export function filterCadets(rows: readonly CadetRow[], params: URLSearchParams): CadetRow[] {
  const states = listParam(params, 'state')
  const ranks = listParam(params, 'rank')
  const duties = listParam(params, 'duty')
  const phases = listParam(params, 'phase')
  return rows.filter(r => {
    if (states.size > 0 && !states.has(r.state)) return false
    if (ranks.size > 0 && !ranks.has(r.rank.toUpperCase())) return false
    if (duties.size > 0 && !r.duties.some(d => anySubstring(d.duty, duties))) return false
    if (phases.size > 0 && (r.phase === null || !phases.has(r.phase))) return false
    return true
  })
}

// --- Response builders ----------------------------------------------------

/**
 * Tiles (promotableCount, levelChips) over the FILTERED rows; total is the
 * pre-filter scope count, mirroring the contract comment on SeniorsResponse.
 */
export function seniorsResponse(
  params: URLSearchParams = new URLSearchParams(),
  rows: readonly SeniorRow[] = seniorRows,
  orgid = SQUADRON_ORGID,
): SeniorsResponse {
  const filtered = filterSeniors(rows, params)
  return {
    orgid,
    descendants: params.get('descendants') === '1',
    total: rows.length,
    promotableCount: filtered.filter(r => r.promotable).length,
    levelChips: LEVEL_IDS.map(level => {
      const complete = filtered.filter(r => isLevelComplete(r, level)).length
      return { level, complete, incomplete: filtered.length - complete }
    }),
    rows: filtered,
  }
}

export function cadetsResponse(
  params: URLSearchParams = new URLSearchParams(),
  rows: readonly CadetRow[] = cadetRows,
  orgid = SQUADRON_ORGID,
): CadetsResponse {
  const filtered = filterCadets(rows, params)
  const phases: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0 }
  for (const r of filtered) {
    if (r.phase !== null) phases[r.phase] = (phases[r.phase] ?? 0) + 1
  }
  return {
    orgid,
    descendants: params.get('descendants') === '1',
    total: rows.length,
    tiles: {
      ready: filtered.filter(r => r.state === 'READY').length,
      close: filtered.filter(r => r.state === 'TIME_PENDING' || r.state === 'NEARLY_READY').length,
      ninetyPlusDays: filtered.filter(r => r.daysSincePromotion !== null && r.daysSincePromotion >= 90)
        .length,
      honorCredits: filtered.reduce((n, r) => n + r.honorCreditCount, 0),
      phases,
    },
    rows: filtered,
  }
}

/**
 * The slimmest valid profile for a roster row, so opening a member from the
 * roster resolves (the dialog takes the member's name as its title) without
 * this module owning the profile body: `detail.senior` / `detail.cadet` are
 * null and the qualification lists are empty. The full profile fixture and
 * its section-level tests belong to the members area. `age` is null on
 * purpose: nothing birthdate-derived ever leaves these fixtures.
 */
export function profileStubFor(row: SeniorRow | CadetRow): MemberProfileResponse {
  const isSenior = 'setRated' in row
  return {
    capid: row.capid,
    orgid: row.orgid,
    fullName: row.fullName,
    nameLast: row.nameLast,
    nameFirst: row.nameFirst,
    rank: row.rank,
    memberType: row.memberType,
    joined: row.joined,
    expiration: row.expiration,
    rankDate: isSenior ? row.rankDate : row.lastPromotionOn,
    age: null,
    isSeniorScope: isSenior,
    isCadetScope: !isSenior,
    currentLevel: isSenior ? row.currentLevel : null,
    phase: isSenior ? null : row.phase,
    promotion: null,
    promotable: isSenior ? row.promotable : row.state === 'READY',
    cadetState: isSenior ? null : row.state,
    esSummary: { counts: { ...row.esCounts }, qualifications: [] },
    esExpiringCount: isSenior ? row.esExpiringCount : 0,
    detail: { senior: null, cadet: null, esDashboard: [], esAll: [] },
    email: null,
    doNotContact: false,
  }
}

// --- MSW handlers ---------------------------------------------------------

export const handlers: RequestHandler[] = [
  http.get('/api/orgs/:orgid/seniors', ({ request, params }) => {
    const url = new URL(request.url)
    return HttpResponse.json(seniorsResponse(url.searchParams, seniorRows, Number(params['orgid'])))
  }),
  http.get('/api/orgs/:orgid/cadets', ({ request, params }) => {
    const url = new URL(request.url)
    return HttpResponse.json(cadetsResponse(url.searchParams, cadetRows, Number(params['orgid'])))
  }),
  http.get('/api/members/:capid', ({ params }) => {
    const capid = Number(params['capid'])
    const row = seniorRows.find(r => r.capid === capid) ?? cadetRows.find(r => r.capid === capid)
    if (row === undefined) {
      return HttpResponse.json({ error: `No roster fixture for member ${capid}` }, { status: 404 })
    }
    return HttpResponse.json(profileStubFor(row))
  }),
]
