import type { CadetsResponse, SeniorLevelId, SeniorsResponse } from '@shared/contracts'
import { LinkButton, VerdictMark } from '../../components/ui'
import {
  EvidenceGroup,
  MethodDisclosure,
  SectionIntro,
  FactLedger,
  FactRow,
  FiguresStrip,
  fmtDate,
  NotRecordedBody,
  plural,
} from './overviewShared'

/*
 * The three roster-fed Unit Overview sections (mockup unit-overview.html:
 * Cadet Program, Professional Development, Personnel and Expirations), built
 * client-side from the same /cadets and /seniors payloads the dashboards
 * consume. Collapsed headers keep the hard budget: one number, one word, one
 * alert mark. All derivations are pure and exported for tests.
 */

function scopeSearch(orgid: number, descendants: boolean): string {
  return `?orgid=${orgid}${descendants ? '&descendants=1' : ''}`
}

const DAY_MS = 86_400_000

/** ISO yyyy-mm-dd to UTC-midnight epoch ms; null when absent or unparseable. */
function dayMs(iso: string | null): number | null {
  if (iso === null) return null
  const t = Date.parse(`${iso}T00:00:00Z`)
  return Number.isNaN(t) ? null : t
}

// --- Cadet Program ---

export interface CadetProgramRollup {
  /** Cadets in scope; zero means the section has nothing to say. */
  total: number
  /** state READY: fully ready, awaiting a promotion board. */
  ready: number
  /** state TIME_PENDING: requirements done, time in grade still running. */
  tigPending: number
  /** Nearest future TIG completion date among TIME_PENDING cadets (ISO). */
  tigNearest: string | null
  /** Cadets whose Healthy Fitness Zone credit has lapsed (blocked). */
  hfzExpired: number
  /** Everyone still working requirements (nearly ready / in progress / not started). */
  inProgress: number
}

export function cadetProgramRollup(
  rows: CadetsResponse['rows'],
  nowMs: number,
): CadetProgramRollup {
  let ready = 0
  let tigPending = 0
  let tigNearest: string | null = null
  let hfzExpired = 0
  let inProgress = 0
  for (const row of rows) {
    if (row.state === 'READY') ready++
    else if (row.state === 'TIME_PENDING') {
      tigPending++
      const tigIso = row.tigCompleteOn
      const tig = dayMs(tigIso)
      // Nearest upcoming date only; today counts (UTC midnight vs. now).
      if (
        tigIso !== null &&
        tig !== null &&
        tig >= nowMs - DAY_MS &&
        (tigNearest === null || tigIso < tigNearest)
      ) {
        tigNearest = tigIso
      }
    } else if (row.state === 'NEARLY_READY' || row.state === 'IN_PROGRESS' || row.state === 'NOT_STARTED') {
      inProgress++
    }
    const hfz = dayMs(row.hfzValidUntil)
    if (hfz !== null && hfz < nowMs) hfzExpired++
  }
  return { total: rows.length, ready, tigPending, tigNearest, hfzExpired, inProgress }
}

export function CadetProgramBody({
  cadets,
  rollup,
  orgid,
  descendants,
}: {
  cadets: CadetsResponse
  rollup: CadetProgramRollup
  orgid: number
  descendants: boolean
}) {
  // A command headquarters with no cadets gets one neutral line, not four
  // "None" rows over a 0/0/0/0 phase strip.
  if (rollup.total === 0) {
    return (
      <div data-testid="cadet-program-section">
        <NotRecordedBody>No cadets in this scope.</NotRecordedBody>
      </div>
    )
  }
  const phases = cadets.tiles.phases
  const recordedPhases = ['1', '2', '3', '4'].map(p => ({ label: `Phase ${p}`, value: phases[p] ?? 0 }))
  const phaseUnknown = Math.max(0, rollup.total - recordedPhases.reduce((sum, phase) => sum + phase.value, 0))
  const lead = rollup.ready > 0
    ? `${rollup.ready} ${plural(rollup.ready, 'cadet is', 'cadets are')} ready for a promotion review`
    : rollup.hfzExpired > 0
      ? 'Review fitness credit before the next promotion cycle'
      : 'Plan the next step for each cadet'
  return (
    <div className="space-y-7" data-testid="cadet-program-section">
      <SectionIntro
        title={lead}
        action={
          <LinkButton variant="outline" size="sm" to={`/cadets${scopeSearch(orgid, descendants)}`}
            data-testid="cadet-program-open-dashboard">Open Cadet Dashboard</LinkButton>
        }
      >
        Start with members ready to advance, then review time in grade and unfinished requirements.
      </SectionIntro>
      <div className="grid gap-7 lg:grid-cols-[1.2fr_1fr]">
        <EvidenceGroup title="Promotion planning">
          <FactLedger>
            <FactRow label="Ready for promotion">{rollup.ready > 0 ? `${rollup.ready} awaiting a board` : 'None'}</FactRow>
            <FactRow label="Time in grade pending">
              {rollup.tigPending > 0 ? <>{rollup.tigPending}{rollup.tigNearest !== null &&
                <span className="text-ink2">nearest {fmtDate(rollup.tigNearest)}</span>}</> : 'None'}
            </FactRow>
            <FactRow label="Healthy Fitness Zone lapsed">
              {rollup.hfzExpired > 0 ? <VerdictMark kind="watch" label={`${rollup.hfzExpired} blocked`} /> : 'None'}
            </FactRow>
            <FactRow label="Working requirements">{`${rollup.inProgress} in progress`}</FactRow>
          </FactLedger>
        </EvidenceGroup>
        <EvidenceGroup title="Phase distribution" description={`${rollup.total} cadets in this scope`}>
          <FiguresStrip size="sm" figures={[...recordedPhases, ...(phaseUnknown > 0 ? [{label: 'Phase not recorded', value: phaseUnknown, testid: 'cadet-phase-unknown'}] : [])]} />
        </EvidenceGroup>
      </div>
      <MethodDisclosure label="About promotion planning">
        <p>Readiness reflects recorded requirements and time in grade. Confirm the member record and complete promotion approvals in eServices.</p>
      </MethodDisclosure>
    </div>
  )
}

// --- Professional Development ---

/** Seniors with any Education and Training level pending approval (path credit status 26). */
export function awaitingApprovalCount(rows: SeniorsResponse['rows']): number {
  let n = 0
  for (const row of rows) {
    const lp = row.levelProgress
    if (lp !== null && Object.values(lp).some(level => level.status === 'pending')) n++
  }
  return n
}

/** Compact codes for the level progression strip (full names are on the dashboard). */
const LEVEL_SHORT: Record<SeniorLevelId, string> = {
  L1: 'L1',
  L2P1: 'L2 P1',
  L2P2: 'L2 P2',
  L3: 'L3',
  L4: 'L4',
  L5: 'L5',
}

export function PdBody({
  seniors,
  awaiting,
  orgid,
  descendants,
}: {
  seniors: SeniorsResponse
  awaiting: number
  orgid: number
  descendants: boolean
}) {
  if (seniors.rows.length === 0) {
    return <div data-testid="pd-section"><NotRecordedBody>No senior members in this scope.</NotRecordedBody></div>
  }
  return (
    <div className="space-y-7" data-testid="pd-section">
      <SectionIntro
        title={awaiting > 0 ? `${awaiting} ${plural(awaiting, 'senior member awaits', 'senior members await')} level approval` : 'Build the next level of experience'}
        action={<LinkButton variant="outline" size="sm" to={`/seniors${scopeSearch(orgid, descendants)}`}
          data-testid="pd-open-dashboard">Open Senior Dashboard</LinkButton>}
      >Review completed work awaiting approval, then use individual checklists to plan the next training opportunity.</SectionIntro>
      <EvidenceGroup title="Approval follow-up">
        <FactLedger>
          <FactRow label="Awaiting approval">
            {awaiting > 0 ? <VerdictMark kind="plan" label={`${awaiting} ${plural(awaiting, 'senior member has', 'senior members have')} a level awaiting approval in eServices`} /> : 'No pending level approvals recorded'}
          </FactRow>
        </FactLedger>
      </EvidenceGroup>
      <EvidenceGroup title="Level progression" description="Completed / members tracked at each level">
        <div className="grid grid-cols-3 gap-x-5 gap-y-5 sm:grid-cols-6">
          {seniors.levelChips.map(chip => (
            <div key={chip.level} data-testid={`pd-level-${chip.level}`} className="border-l border-hairline pl-3 first:border-l-0 first:pl-0">
              <div className="tnum font-display text-[28px] font-semibold leading-none text-ink">{chip.complete}
                <span className="ml-1 text-base font-medium text-ink2">/{chip.complete + chip.incomplete}</span>
              </div>
              <div className="kicker mt-2 text-ink2">{LEVEL_SHORT[chip.level]}</div>
            </div>
          ))}
        </div>
      </EvidenceGroup>
      <MethodDisclosure label="About level progression">
        <p>The approval count is senior members with at least one pending level, so a member is counted once even when more than one level awaits approval.</p>
      </MethodDisclosure>
    </div>
  )
}

// --- Personnel and Expirations ---

export interface ExpirationBuckets {
  /** Already expired: the date has passed and the member is still on the roster. */
  pastDue: number
  /** Expires today through 30 days out. */
  in30: number
  /** Expires 31 through 60 days out. */
  in60: number
  /** Expires 61 through 90 days out. */
  in90: number
}

/** Past-due plus 30/60/90-day membership-expiration buckets over ISO dates. */
export function expirationBuckets(
  expirations: readonly (string | null)[],
  nowMs: number,
): ExpirationBuckets {
  const buckets: ExpirationBuckets = { pastDue: 0, in30: 0, in60: 0, in90: 0 }
  for (const iso of expirations) {
    const t = dayMs(iso)
    if (t === null) continue
    // UTC-midnight date against local now, so a date expiring today lands in
    // (-1, 0] and ceils to 0: today is still "within 30 days", not past due.
    const days = Math.ceil((t - nowMs) / DAY_MS)
    if (days < 0) buckets.pastDue++
    else if (days <= 30) buckets.in30++
    else if (days <= 60) buckets.in60++
    else if (days <= 90) buckets.in90++
  }
  return buckets
}

/** The header count: memberships expiring within 60 days across both rosters. */
export function expiringSoonCount(buckets: ExpirationBuckets): number {
  return buckets.in30 + buckets.in60
}

export function PersonnelBody({
  buckets,
  orgid,
  descendants,
}: {
  buckets: ExpirationBuckets
  orgid: number
  descendants: boolean
}) {
  return (
    <div className="space-y-7" data-testid="personnel-section">
      <SectionIntro
        title={buckets.pastDue > 0 ? `${buckets.pastDue} ${plural(buckets.pastDue, 'membership needs', 'memberships need')} renewal follow-up`
          : buckets.in30 > 0 ? `${buckets.in30} ${plural(buckets.in30, 'membership expires', 'memberships expire')} in the next 30 days`
          : 'Plan renewals before memberships lapse'}
        action={<LinkButton variant="outline" size="sm"
          to={`/reports?report=membership-lapse&orgid=${orgid}${descendants ? '&descendants=1' : ''}`}
          data-testid="personnel-open-renewal-report">Open renewal report</LinkButton>}
      >Contact members using the renewal list. Changes made in eServices appear with the next extract.</SectionIntro>
      <EvidenceGroup title="Renewal timeline" description="Each membership appears in one date window.">
      <FiguresStrip
        size="sm"
        figures={[
          {
            label: 'Past due',
            value: buckets.pastDue,
            testid: 'personnel-expired',
            info: 'Memberships whose expiration date has already passed while the member is still carried on the roster. These need a renewal now, not a reminder later.',
            ...(buckets.pastDue > 0
              ? { delta: <VerdictMark kind="action" label="Expired" /> }
              : {}),
          },
          { label: 'Within 30 days', value: buckets.in30, testid: 'personnel-expiring-30' },
          { label: '31 to 60 days', value: buckets.in60, testid: 'personnel-expiring-60' },
          { label: '61 to 90 days', value: buckets.in90, testid: 'personnel-expiring-90' },
        ]}
      />
      </EvidenceGroup>
      <MethodDisclosure label="About renewal dates">
      <p>
        Membership expirations across the senior and cadet rosters in this scope. Renewals are
        processed in eServices and appear here with the next extract.
      </p>
      <p>Members without a recorded expiration date are excluded from these counts.</p>
      </MethodDisclosure>

    </div>
  )
}
