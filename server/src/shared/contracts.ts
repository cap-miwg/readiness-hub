/**
 * Shared API contracts between server and web. The server is the source of
 * truth; web imports these types via the @shared alias. Keep this file free of
 * server-only imports: types, enums, and plain constants only.
 */

import type {
  ComputedEsSummary,
  ComputedMemberDetail,
  ComputedPromotion,
  Jsonified,
} from '../domain/computedTypes.js'
import type { PromotionState } from '../domain/cadet.js'
import type { LevelApproval, LevelStatus, LevelsProgress, PromotionDetails } from '../domain/senior.js'
import type { SinglePointOfFailure, UnitEsAnalysis } from '../domain/esUnit.js'
import type { UnitOrgStatsMetrics } from '../domain/orgStats.js'

export type Role = 'viewer' | 'admin'

export interface MeResponse {
  email: string
  name: string
  role: Role
  authMode: 'dev' | 'google'
  /** Existing admin/ingest guards, exposed so the UI can explain unavailable actions. */
  ingestAllowed?: boolean
  /**
   * The viewer's home unit ORGID, resolved by parsing the email local part as
   * an integer CAPID and looking up computed_member.orgid. A Workspace
   * convention (CAPID@domain mailboxes), documented as such; absent when the
   * local part is not a CAPID or no computed member matches.
   */
  homeOrgid?: number
  /** For admins: notes nobody has handled yet. */
  openNotes?: number
}

export interface MetaResponse {
  /** Changes atomically on ingest, adoption sideload and recompute. */
  dataRevision?: string | null
  /** IANA timezone in which ingestSchedule runs. */
  ingestTimezone?: string
  appVersion: string
  /** Deployment-configurable display name; defaults to "Readiness Hub". */
  appName: string
  /** Last successful ingest, ISO timestamp, null before first ingest. */
  lastIngestAt: string | null
  /** CAPWATCH DownLoadDate of the current dataset (extract generation time). */
  downloadDate: string | null
  memberCount: number
  orgCount: number
  /**
   * CAPWATCH_FETCH_CRON verbatim when a scheduled fetch is configured, else
   * null. Feeds the Home "About the data" panel's next-expected fact
   * (V2-DESIGN-PLAN.md section 5); the client humanizes the cron.
   */
  ingestSchedule: string | null
  /**
   * Outcome of the LATEST CAPWATCH ingest_runs row (fetch, upload, cli,
   * demo), excluding adoption-only sideloads, for the as-of ladder: a failed run must surface even
   * while lastIngestAt still points at the last success. 'failed' covers
   * failed and aborted runs; null before the first run or while one is
   * still running.
   */
  lastRunStatus: 'succeeded' | 'failed' | null
  /**
   * Hours after which the dataset counts as stale for the as-of ladder.
   * app_settings 'ingest.stale_hours' (admin-settable, 6..168), default 26
   * (the daily fetch plus slack).
   */
  staleAfterHours: number
}

/**
 * One node of the anchor-subtree org tree served by /api/orgs. Units listed in
 * app_settings 'org.excluded_units' are dropped from the tree (their children,
 * if any, reparent to the nearest kept ancestor); their members remain in every
 * member-scoped endpoint (v1 parity: picker-only exclusion). A synthetic
 * 'Unassigned' node (orgid -1) appears under the anchor only when computed
 * members exist with orgid -1.
 */
export interface OrgTreeNode {
  orgid: number
  name: string
  unit: string
  /** Wing code (e.g. MI) for the MI-104 charter chip; '' on pseudo-nodes. */
  wing?: string
  /** Where it meets. */
  city?: string | null
  type: string
  scope: string
  /** ACTIVE include-list members whose home org is this node (self scope). */
  memberCount: number
  children: OrgTreeNode[]
}

export interface OrgsResponse {
  anchorOrgid: number
  tree: OrgTreeNode
}

// --- Shared scope conventions ---
//
// Every org-scoped endpoint takes an integer orgid (path param) plus a
// `descendants` boolean query param (default false; accepts true/1). The
// member scope resolves through org_closure joined to computed_member.orgid;
// UNASSIGNED (-1) members belong to the anchor's descendants scope only, and
// orgid -1 itself addresses the Unassigned pseudo-node. Date fields in
// responses are ISO yyyy-mm-dd strings; timestamps are full ISO strings.
// Org-scoped endpoints return 404 with a message before the first ingest.

/** organizations row summary used across org-scoped responses. */
export interface OrgSummary {
  orgid: number
  name: string
  unit: string
  /** "REGION-WING-UNIT" with the unit zero-stripped then 3-padded (v1 buildUnitName). */
  unitLabel: string
  wing: string
  region: string
  type: string
}

/**
 * Unit Overview view mode, ported from v1 AppUnitOverview.html:1826-1846:
 * operational (Mode A) for non-HQ unit types; command-only (Mode B) when the
 * org type contains GROUP/WING/REGION/NATIONAL and descendants is false;
 * aggregate (Mode C) for a command HQ with descendants on.
 */
export type OverviewViewMode = 'operational' | 'command-only' | 'aggregate'

/** One subordinate operational unit in the Mode C comparison table. */
export interface UnitComparisonRow {
  orgid: number
  name: string
  unitLabel: string
  memberCount: number
  seniorCount: number
  cadetCount: number
  readinessScore: number
  readinessRating: string
  quickSummary: string
  sustainabilityScore: number | null
  sustainabilityRating: string | null
  retentionRate: number | null
  recruitingMonthlyAverage: number | null
  growthStatus: string | null
}

/** One point of the strength series (org_statistics TOTAL counts). */
export interface StrengthPoint {
  /** Month key, yyyy-mm. */
  month: string
  /** Combined (senior + cadet) TOTAL for that month across the scope. */
  total: number
  /** Senior TOTAL for that month (FIFTY YEAR and LIFE count as seniors). */
  senior: number
  /** Cadet TOTAL for that month. */
  cadet: number
}

/**
 * A single point of failure as served: `member` (the full name) is present
 * ONLY when the resolved scope is a single operational unit's own view (no
 * descendants, org type not a command HQ). That self view IS the drill-down;
 * every wider scope gets the position facts without the name (D9).
 */
export type ServedSinglePointOfFailure = Omit<Jsonified<SinglePointOfFailure>, 'member'> & {
  member?: string
}

/**
 * The ES analysis jsonb as served by /overview and /es. Above a single
 * operational unit's self scope (descendants=true, or a command HQ org type)
 * the server strips member names before serialization: SPOF entries lose
 * `member` entirely, and the other name-carrying lists (evaluators.available,
 * teams.*.qualifiedMembers, qualifications.expiringWithin90Days and
 * missingGES, pipeline entries, and the SPOF recommendation sentence) serve
 * '' in their name field. Counts and positions survive at every scope.
 */
export type ServedEsAnalysis = Omit<Jsonified<UnitEsAnalysis>, 'risks'> & {
  risks: Omit<Jsonified<UnitEsAnalysis>['risks'], 'singlePointsOfFailure'> & {
    singlePointsOfFailure: ServedSinglePointOfFailure[]
  }
}

export interface OverviewResponse {
  orgid: number
  descendants: boolean
  /** computed_org granularity served: 'subtree' when descendants, else 'self'. */
  scope: 'self' | 'subtree'
  org: OrgSummary
  viewMode: OverviewViewMode
  totals: {
    members: number
    seniors: number
    cadets: number
    /** Real orgs in scope after unit exclusions (the "Units in Scope" tile). */
    unitsInScope: number
  }
  /** Name fields stripped above self operational scope; see ServedEsAnalysis. */
  es: ServedEsAnalysis
  orgStats: Jsonified<UnitOrgStatsMetrics> | null
  /**
   * Mode C only (null otherwise): descendants' self rows, HQ unit types and
   * excluded units dropped (v1 AppUnitOverview.html:1852-1866).
   */
  comparison: UnitComparisonRow[] | null
  /**
   * Masthead meeting line for the requested org itself (never aggregated),
   * from the OrgMeetings ingest: "Meets Thursdays 18:30, Riverside Armory".
   * Null when the unit records no meeting in eServices (render nothing, per
   * the NOT RECORDED convention).
   */
  meetingLine?: string | null
  /**
   * Combined membership now minus 12 months ago for the scope, from the
   * computed org_stats monthly series; null with under 12 months of history.
   * Renders as the delta under the Members figure.
   */
  strengthDelta12mo?: number | null
  /** Up to 24 monthly points, oldest first, for the strength chart. */
  strengthSeries?: StrengthPoint[]
}

export interface EsAnalysisResponse {
  orgid: number
  descendants: boolean
  scope: 'self' | 'subtree'
  /** Name fields stripped above self operational scope; see ServedEsAnalysis. */
  es: ServedEsAnalysis
}

// --- Needs Attention findings (V2-DESIGN-PLAN.md section 6, module 1) ---

/**
 * ACTION = scarlet verdict (actionable now), WATCH = bordered yellow diamond
 * (approaching problem), PLAN = Symbol Blue chip (scheduled work).
 */
export type FindingCategory = 'action' | 'watch' | 'plan'

/**
 * One ranked queue row: one sentence, one deep link. Text carries counts,
 * never member names (D9); the SPOF finding names the position at rest.
 */
export interface Finding {
  /** Stable slug per finding kind, e.g. 'es-quals-expired', 'spof-gtl'. */
  id: string
  category: FindingCategory
  /** One plain-English sentence. */
  text: string
  /** App-relative deep link carrying orgid (and descendants) params. */
  href: string
  /** Short verb phrase for the action link, e.g. "Review expirations". */
  actionLabel: string
  /** 1-based position in the ranked queue (action > watch > plan). */
  rank: number
}

/**
 * A finding a member has cleared or annotated from the Needs Attention queue:
 * the finding itself plus who cleared it, why, and when. Dashboard-only and
 * attributed; never a source of record. `href`/`actionLabel` may be empty for
 * a cleared row whose live condition has since resolved (reconstructed from
 * the ack snapshot), and `rank` carries no meaning for a cleared row.
 */
export interface ClearedFinding extends Finding {
  ack: {
    /** Display name of the member who cleared or annotated the finding. */
    actorName: string
    /** Staff-entered free-text reason. Plain text; never rendered as HTML. */
    reason: string
    /** ISO timestamp the clear was recorded. */
    createdAt: string
  }
}

/**
 * GET /api/orgs/:orgid/findings?descendants=. `findings` is the un-cleared,
 * severity-ranked queue capped at 5 ([] for a healthy scope; the calm empty
 * state renders client-side). `clearedFindings` are the ones a member has
 * cleared or annotated for this exact scope, surfaced below the list.
 */
export interface FindingsResponse {
  /** All currently open findings, before the top-five display cap. */
  openFindingCount?: number
  orgid: number
  descendants: boolean
  findings: Finding[]
  clearedFindings: ClearedFinding[]
}

/**
 * POST /api/orgs/:orgid/findings/:findingId/ack body. Any signed-in member may
 * clear a finding; the reason is staff free text (stored/shown as plain text).
 */
export interface FindingAckRequest {
  descendants: boolean
  category: FindingCategory
  text: string
  reason: string
}

/** POST /api/orgs/:orgid/findings/:findingId/unack body (restore a clear). */
export interface FindingUnackRequest {
  descendants: boolean
}

export interface FindingAckResponse {
  ok: true
}

// --- My Progress (D11, Home platform page) ---

export type MyProgressScope = 'senior' | 'cadet' | 'other'

export interface MyProgressFigure {
  label: string
  /** Display-ready value ("148", "2 of 5", "Met", "Not recorded"). */
  value: string
  caption?: string
}

export interface MyProgressChecklistItem {
  label: string
  done: boolean
  /** Progress or evidence detail ("8 of 12 months"); null when none. */
  detail: string | null
}

export interface MyProgressExpiringQual {
  qualification: string
  /** ISO yyyy-mm-dd. */
  expiration: string | null
  daysUntil: number | null
}

export interface MyProgressMember {
  capid: number
  fullName: string
  rank: string
  orgid: number
  /** "GLR-MI-104" style label; null for the Unassigned pseudo-org. */
  unitLabel: string | null
  scope: MyProgressScope
}

/**
 * GET /api/me/progress. Identity resolution per D11: the session email's
 * local part as an integer CAPID, else a unique MbrContact PRIMARY EMAIL
 * match; zero or ambiguous matches return matched: false and nothing else
 * (the card degrades gracefully, never guesses). Copy is plain English: no
 * bare acronyms without expansion on first use.
 */
export interface MyProgressResponse {
  matched: boolean
  member?: MyProgressMember
  /** One or two plain-English sentences naming the next concrete step. */
  nextAction?: string
  /** Up to three personal figures for the quiet numeral strip. */
  figures: MyProgressFigure[]
  /** Requirement checklist toward the next promotion or achievement. */
  checklist?: MyProgressChecklistItem[]
  /** Active Emergency Services qualifications expiring within 90 days. */
  expiringQuals?: MyProgressExpiringQual[]
}

// --- Announcements (admin-authored, V2-DESIGN-PLAN.md section 5) ---

/**
 * body is stored and served as PLAIN TEXT: the web renders it as text with
 * line breaks only, never as HTML or Markdown.
 */
export interface Announcement {
  id: number
  /** ISO timestamp. */
  createdAt: string
  authorEmail: string
  title: string
  body: string
  /** ISO yyyy-mm-dd display window; null = unbounded on that side. */
  startsAt: string | null
  endsAt: string | null
  archived: boolean
}

/** GET /api/announcements: active window only, newest first, limit 10. */
export interface AnnouncementsResponse {
  announcements: Omit<Announcement, 'authorEmail'>[]
}

/** GET /api/admin/announcements: everything incl. archived and scheduled. */
export interface AdminAnnouncementsResponse {
  announcements: Announcement[]
}

/**
 * POST /api/admin/announcements body. title <= 120 chars, body <= 2000 chars
 * of plain text, dates ISO yyyy-mm-dd with endsAt >= startsAt when both set.
 */
export interface AnnouncementInput {
  title: string
  body: string
  startsAt?: string | null
  endsAt?: string | null
}

/** PUT /api/admin/announcements/:id body (full replace + archive toggle). */
export interface AnnouncementUpdateInput extends AnnouncementInput {
  archived?: boolean
}

/** POST/PUT reply. DELETE replies { ok: true }. */
export interface AnnouncementMutationResponse {
  announcement: Announcement
}

// --- Senior dashboard ---

export type SeniorLevelId = 'L1' | 'L2P1' | 'L2P2' | 'L3' | 'L4' | 'L5'

/** Rank category sets ported from v1 Index.html:1204-1207. */
export type RankCategory = 'OFFICER' | 'NCO' | 'FLIGHT' | 'SM'

export type DutyAsstFilter = 'primary' | 'assistant'

/**
 * Query params for GET /api/orgs/:orgid/seniors. List params are
 * comma-separated. Matching semantics port v1 Index.html:1192-1279:
 * rank/rankCategory compare against normalizeRank output; track and duty match
 * case-insensitive substrings; trackLevel and functArea match exactly;
 * trackLevel NONE matches members with no tracks (only when no track filter is
 * set); track + trackLevel together must match on the same track (AND).
 * levelComplete/levelIncomplete take a SeniorLevelId and test
 * levelProgress[level].status === 'completed'. promotable=true keeps rows
 * where promotableOn has arrived (request-time isPromotableNow).
 */
export interface SeniorsQuery {
  descendants?: string
  rankCategory?: string
  rank?: string
  trackLevel?: string
  track?: string
  functArea?: string
  duty?: string
  dutyAsst?: DutyAsstFilter
  levelComplete?: SeniorLevelId
  levelIncomplete?: SeniorLevelId
  promotable?: string
}

export interface SeniorDutyItem {
  duty: string
  asst: boolean
  heldAtOrgid: number
  functArea: string | null
  lvl: string | null
  source: 'senior' | 'cadet'
}

export interface SeniorTrackItem {
  track: string
  /** NONE | TECHNICIAN | SENIOR | MASTER. */
  trackLevel: string
}

export interface EsCounts {
  active: number
  training: number
  expired: number
  missing: number
  notApproved: number
}

export interface SeniorRow {
  capid: number
  orgid: number
  fullName: string
  nameLast: string
  nameFirst: string
  rank: string
  memberType: string
  joined: string | null
  expiration: string | null
  rankDate: string | null
  currentLevel: string | null
  levelProgress: Jsonified<LevelsProgress> | null
  duties: SeniorDutyItem[]
  tracks: SeniorTrackItem[]
  promotion: Jsonified<PromotionDetails> | null
  /** Request-time isPromotableNow(promotableOn, now). */
  promotable: boolean
  promotableOn: string | null
  tigEligibleOn: string | null
  esCounts: EsCounts
  esExpiringCount: number
  /**
   * Request-time: the member holds at least one ES qualification flagged as a
   * skills evaluator (SET rating). Derived from the stored es_summary quals, so
   * no recompute is needed; renders a single Symbol-Blue star on the roster.
   */
  setRated: boolean
}

export interface LevelChip {
  level: SeniorLevelId
  complete: number
  incomplete: number
}

/**
 * Tiles (promotableCount, levelChips) are computed over the filtered rows,
 * matching v1's unitStats-over-displayData behavior (Index.html:1308-1324);
 * total is the pre-filter scope count.
 */
export interface SeniorsResponse {
  orgid: number
  descendants: boolean
  total: number
  promotableCount: number
  levelChips: LevelChip[]
  rows: SeniorRow[]
}

// --- Cadet dashboard ---

/**
 * Query params for GET /api/orgs/:orgid/cadets. List params comma-separated.
 * state filters the request-time PromotionState; rank matches the current
 * cadet rank exactly (case-insensitive); duty matches cadet duty names as
 * case-insensitive substrings (v1 AppCadetDashboard.html:95-112); phase
 * matches the phase column ('1'..'4').
 */
export interface CadetsQuery {
  descendants?: string
  state?: string
  rank?: string
  duty?: string
  phase?: string
}

export interface CadetDutyItem {
  duty: string
  asst: boolean
  heldAtOrgid: number
}

/**
 * One slim next-achievement requirement for the roster progress bar: enough to
 * draw a segmented bar grouped by category, without the full label/value the
 * profile checklist carries. `category` is a cadet requirement group id
 * (leadership | aerospace | fitness | character | sda | other). Derived at
 * request time from the same detail.cadet.nextRequirements the profile uses.
 */
export interface CadetNextReqSummaryItem {
  key: string
  category: string
  completed: boolean
}

export interface CadetRow {
  capid: number
  orgid: number
  fullName: string
  nameLast: string
  nameFirst: string
  rank: string
  memberType: string
  joined: string | null
  expiration: string | null
  phase: string | null
  /** Request-time deriveCadetState(cadetStateFacts, now). */
  state: PromotionState
  /** Promotion message frozen at compute (display fallback). */
  stateMessage: string | null
  nextAchvId: number | null
  nextAchvPublicNumber: number | null
  tigCompleteOn: string | null
  hfzValidUntil: string | null
  lastPromotionOn: string | null
  /** Request-time days since lastPromotionOn; null without a promotion date. */
  daysSincePromotion: number | null
  honorCredit: boolean
  /** Honor credits earned across approved achievements (detail payload count). */
  honorCreditCount: number
  duties: CadetDutyItem[]
  esCounts: EsCounts
  /**
   * Slim per-requirement progress toward the next achievement for the roster
   * bar; null past Spaatz or when no next-achievement requirements exist.
   * Derived at request time from detail.cadet.nextRequirements (no recompute).
   */
  nextReqSummary: CadetNextReqSummaryItem[] | null
}

/**
 * Header tiles over the filtered rows (v1 AppCadetDashboard.html:123-137):
 * close = TIME_PENDING + NEARLY_READY; ninetyPlusDays = 90+ days since last
 * promotion; honorCredits = total credits, not cadet count. v1's CP Compliant
 * tile is not served: compute stores no Cadet Protection training facts in the
 * cadet detail payload, so it is not derivable here (dropped, documented).
 */
export interface CadetsResponse {
  orgid: number
  descendants: boolean
  total: number
  tiles: {
    ready: number
    close: number
    ninetyPlusDays: number
    honorCredits: number
    /** Counts keyed by phase '1'..'4'. */
    phases: Record<string, number>
  }
  rows: CadetRow[]
}

// --- Member profile ---

/**
 * GET /api/members/:capid. PII gate (docs/ARCHITECTURE.md, AuthN/AuthZ):
 * restricted is present only for role admin; viewers never receive DOB or
 * parent/guardian contact and get the computed age instead.
 */
export interface MemberProfileResponse {
  capid: number
  orgid: number
  fullName: string
  nameLast: string
  nameFirst: string
  rank: string
  memberType: string
  joined: string | null
  expiration: string | null
  rankDate: string | null
  /** Year-granularity age at request time; null without DOB data. */
  age: number | null
  isSeniorScope: boolean
  isCadetScope: boolean
  currentLevel: string | null
  phase: string | null
  promotion: ComputedPromotion | null
  /** Request-time isPromotableNow(promotableOn, now). */
  promotable: boolean
  /** Request-time cadet state; null for non-cadets. */
  cadetState: PromotionState | null
  esSummary: ComputedEsSummary
  esExpiringCount: number
  detail: ComputedMemberDetail
  /** Primary email from MbrContact (type EMAIL, priority PRIMARY). */
  email: string | null
  /** DoNotContact flag on that primary email contact. */
  doNotContact: boolean
  /**
   * Admin-only block. parentEmail is MbrContact type CADET PARENT EMAIL,
   * priority PRIMARY, suppressed when identical to the member email
   * (v1 ModalCadetProfile.html:147-158).
   */
  restricted?: {
    dob: string | null
    parentEmail: string | null
  }
}

// --- Member level detail (lazy per-level task breakdown) ---

/** One PL task in a level requirement group, with the member's credit. */
export interface LevelTaskDetailItem {
  taskId: number
  taskName: string
  description: string | null
  completed: boolean
}

/** One requirement group of a level: required, the member's completed count
 *  (capped at required), and the tasks that make it up. */
export interface LevelGroupDetailItem {
  groupName: string
  required: number
  completedCount: number
  tasks: LevelTaskDetailItem[]
}

/**
 * GET /api/members/:capid/level/:levelId. The per-group/per-task breakdown for
 * one member and one E&T level, recomputed on demand from the raw PL tables
 * (never persisted in computed_member). status/approvalStatus/percent and the
 * totals mirror the summary already on the roster row; groups add the detail.
 */
export interface MemberLevelDetailResponse {
  capid: number
  levelId: SeniorLevelId
  /** Level display name, e.g. "Level 3". */
  name: string
  status: LevelStatus
  approvalStatus: LevelApproval
  /** Null for an unfinished Level II part when the member's path is not on record. */
  percent: number | null
  totalComp: number
  totalReq: number
  /** ISO yyyy-mm-dd completion date; null when not completed. */
  date: string | null
  /** True when the level was granted by a legacy SeniorLevel award. */
  legacy: boolean
  groups: LevelGroupDetailItem[]
}

// --- Member ES skill tree (lazy per-qualification prerequisites + tasks) ---

/**
 * One node of the ES prerequisite tree, held-annotated for the member. `held`
 * is achievement-based (the member holds this qualification), with E&T Level 1
 * and cadet Achievement 1 resolved through the E&T / Cadet programs. `note` is
 * set on a cycle-guard placeholder ("Already shown above"). Recursive.
 */
export interface EsPrereqNodeDto {
  achvId: number
  name: string
  functionalArea: string | null
  held: boolean
  note?: string
  prerequisites: EsPrereqNodeDto[]
}

/** One training task within an ES achievement step, with the member's state. */
export interface EsTreeTaskDto {
  taskId: number
  taskName: string
  functionalArea: string | null
  completed: boolean
  /** ISO yyyy-mm-dd; null when the member has no completion on record. */
  completedDate: string | null
  expiration: string | null
  /** Raw MbrTasks status (e.g. ACTIVE); null when the member has no row. */
  status: string | null
}

/** One step of an ES achievement (Prerequisites, Advanced Training, ...). */
export interface EsTreeStepDto {
  stepId: number
  stepName: string
  tasks: EsTreeTaskDto[]
}

/**
 * GET /api/members/:capid/es/:achvId/tree. The prerequisite tree and per-step
 * training tasks for one ES qualification, recomputed on demand from the ES
 * reference tables plus this member's rows (loadMemberEsDataset), never
 * persisted. eligible/reasons are achievement-based only: the age-based special
 * prerequisites (es.ts, marked [unverified] against CAPR 60-3) are NOT
 * evaluated, so the client presents eligibility as "verify in eServices".
 */
export interface MemberEsTreeResponse {
  capid: number
  achvId: number
  /** Qualification display name, e.g. "GTL - Ground Team Leader". */
  name: string
  functionalArea: string | null
  /** Direct prerequisites (each recursive), held-annotated for the member. */
  prerequisites: EsPrereqNodeDto[]
  /** Required tasks grouped by step, with the member's completion state. */
  steps: EsTreeStepDto[]
  /** Every direct prerequisite is held (achievement-based; no age gate). */
  eligible: boolean
  /** Names of direct prerequisites not yet held. */
  reasons: string[]
}

// --- Member cadet achievement detail (lazy per-achievement requirements) ---

/** One requirement of a cadet achievement, with the member's completion state. */
export interface CadetRequirementItem {
  key: string
  label: string
  completed: boolean
  /** Human-readable value or evidence, e.g. "85% on 2025-03-01"; null when none. */
  value: string | null
}

/**
 * GET /api/members/:capid/achievement/:achievementId. The requirement checklist
 * for one cadet achievement, recomputed on demand from the member's Cadet
 * Programs rows (loadMemberCadetDataset), never persisted. Mirrors the level
 * detail endpoint: the profile's next-achievement summary already covers the
 * next one; this serves ANY achievement for the phase-timeline drill-down.
 * Time-in-grade reflects the member's current grade (as on the profile).
 */
export interface MemberAchievementDetailResponse {
  capid: number
  achievementId: number
  /** CAP's number for the achievement, 1 to 16; null for a milestone award, which has none. */
  publicNumber: number | null
  /** Display name, e.g. "Achievement 5 (Rickenbacker)" or "Billy Mitchell". */
  name: string
  /** Cadet grade earned by this achievement, e.g. "C/SSgt"; null if unmapped. */
  rank: string | null
  /** True when this achievement is approved on the member's record. */
  approved: boolean
  completed: number
  total: number
  completionPercent: number
  requirements: CadetRequirementItem[]
}

// --- Google adoption sideload ---

export interface AdoptionUnitRow {
  /** Unit key in WING-### form (v1 AppUnitOverview.html:1930-1937). */
  unit: string
  rosterCount: number | null
  totalAccounts: number | null
  activeUsers: number | null
  recentLogin: number | null
  gmailActive: number | null
  driveActive: number | null
  adoptionRate: string | null
  collectionDate: string | null
}

export interface AdoptionUserRow {
  unit: string
  email: string | null
  fullName: string | null
  isActiveUser: boolean | null
  hasRecentLogin: boolean | null
  lastLoginDate: string | null
  hasGmailActivity: boolean | null
  hasDriveActivity: boolean | null
  collectionDate: string | null
}

/**
 * GET /api/orgs/:orgid/adoption. 404 with a message when no adoption data has
 * been sideloaded (the web renders the section only when this succeeds).
 * units covers the scope; users covers the requested org's own unit key.
 */
export interface AdoptionResponse {
  orgid: number
  descendants: boolean
  unitKey: string | null
  units: AdoptionUnitRow[]
  users: AdoptionUserRow[]
}

// --- Feedback ---

export type FeedbackCategory = 'bug' | 'feature' | 'question' | 'other'

/**
 * POST /api/feedback. title <= 200 chars, body <= 5000 chars. Rate limited
 * 5/hour per user and 30/hour globally (429 when exceeded).
 */
export interface FeedbackRequest {
  category: FeedbackCategory
  title: string
  body: string
}

export interface FeedbackResponse {
  ok: true
  id: number
}

export interface FeedbackNote {
  id: number
  at: string
  name: string
  email: string
  category: string
  title: string
  body: string
  handledAt: string | null
  handledBy: string | null
  /** Its copy in the private GitHub repository. */
  issueUrl: string | null
  /** The note without names and numbers: what GitHub gets. */
  shared: { title: string; body: string }
}

/** GET /api/admin/feedback: every open note and the latest 100 handled ones, newest first. */
export interface AdminFeedbackResponse {
  feedback: FeedbackNote[]
  /** Null when no repository is set. `problem` says why copies aren't getting through. */
  github: { repo: string | null; problem: string | null } | null
}

// --- Admin ---

export interface IngestFileStat {
  file: string
  table: string
  rows: number
  droppedColumns: string[]
  rejects: number
  /** Rows removed by a registry rowFilter (e.g. non-EMAIL MbrContact types). */
  droppedRows?: number
}

/** One ingest_runs row (GET /api/admin/runs, latest 50). */
export interface IngestRunSummary {
  id: number
  startedAt: string
  finishedAt: string | null
  status: 'running' | 'succeeded' | 'failed' | 'aborted'
  source: 'upload' | 'fetch' | 'cli' | 'demo'
  downloadDate: string | null
  fileStats: { files: IngestFileStat[]; skippedEntries: string[] } | null
  error: string | null
  forced: boolean
}

/** Result of POST /api/admin/ingest and /api/admin/ingest/fetch. */
export interface IngestResponse {
  ok: boolean
  runId: number | null
  anchorOrgid: number | null
  downloadDate: string | null
  fileStats: IngestFileStat[]
  skippedEntries: string[]
  error: string | null
}

export interface AuditEntry {
  id: number
  at: string
  actorEmail: string
  action: string
  detail: Record<string, unknown>
}

export interface AuditResponse {
  entries: AuditEntry[]
}

/**
 * GET/PUT /api/admin/settings: only these three keys are writable. Changes to
 * memberTypes and excludedUnits take full effect at the next ingest compute;
 * the org tree and picker exclusion applies immediately. staleHours feeds
 * MetaResponse.staleAfterHours (the as-of ladder), validated 6..168.
 */
export interface AdminSettingsResponse {
  excludedUnits: string[]
  memberTypes: string[]
  staleHours: number
}

export interface AdminSettingsUpdate {
  excludedUnits?: string[]
  memberTypes?: string[]
  staleHours?: number
}

// --- Admin usage panel (V2-DESIGN-PLAN.md section 10 success metrics) ---

export interface UsageDailyPoint {
  /** ISO yyyy-mm-dd, bucketed on the database session's calendar day. */
  day: string
  /** Distinct authenticated users seen that day. */
  users: number
}

export interface UsageRouteCount {
  /** Normalized route pattern: query strings stripped, ids collapsed. */
  route: string
  hits: number
}

/**
 * GET /api/admin/usage: the access_log rollup behind the success-metric
 * baseline (150+ distinct 60-day actives, 20+ units viewed weekly). The
 * access_log retention window is 90 days, so every figure here fits inside it.
 */
export interface UsageResponse {
  distinctUsers7d: number
  distinctUsers30d: number
  distinctUsers60d: number
  requests30d: number
  /** Distinct org_param values requested in the last 7 days. */
  unitsViewed7d: number
  /** Exactly 30 points, oldest first, zero-filled days included. */
  dailyUsers: UsageDailyPoint[]
  /** Top 8 normalized routes by hits over the last 30 days. */
  topRoutes30d: UsageRouteCount[]
}
