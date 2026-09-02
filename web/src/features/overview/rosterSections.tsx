import type { CadetsResponse, SeniorLevelId, SeniorsResponse } from '@shared/contracts'
import { LinkButton, VerdictMark } from '../../components/ui'
import {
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
  return (
    <div className="space-y-6" data-testid="cadet-program-section">
      <div className="lg:grid lg:grid-cols-2 lg:gap-8">
        <FactLedger>
          <FactRow label="Ready for promotion">
            {rollup.ready > 0 ? `${rollup.ready} awaiting a board` : 'None'}
          </FactRow>
          <FactRow label="Time in grade pending">
            {rollup.tigPending > 0 ? (
              <>
                {rollup.tigPending}
                {rollup.tigNearest !== null && (
                  <span className="text-ink2">nearest {fmtDate(rollup.tigNearest)}</span>
                )}
              </>
            ) : (
              'None'
            )}
          </FactRow>
          <FactRow label="Healthy Fitness Zone lapsed">
            {rollup.hfzExpired > 0 ? (
              <VerdictMark
                kind="watch"
                label={`${rollup.hfzExpired} blocked`}
              />
            ) : (
              'None'
            )}
          </FactRow>
          <FactRow label="Working requirements">
            {`${rollup.inProgress} in progress`}
          </FactRow>
        </FactLedger>
        <div className="mt-6 lg:mt-0">
          <p className="kicker text-ink">Phase distribution</p>
          <FiguresStrip
            size="sm"
            className="mt-1"
            figures={['1', '2', '3', '4'].map(p => ({
              label: `Phase ${p}`,
              value: phases[p] ?? 0,
            }))}
          />
        </div>
      </div>
      <LinkButton
        variant="outline"
        size="sm"
        to={`/cadets${scopeSearch(orgid, descendants)}`}
        className="w-fit"
        data-testid="cadet-program-open-dashboard"
      >
        Open Cadet Dashboard
      </LinkButton>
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
  return (
    <div className="space-y-6" data-testid="pd-section">
      <div>
        <p className="kicker text-ink">Level progression</p>
        <div className="mt-2 grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-6">
          {seniors.levelChips.map(chip => (
            <div key={chip.level} data-testid={`pd-level-${chip.level}`}>
              <div className="tnum font-display text-lg font-semibold text-ink">
                {chip.complete}
                <span className="text-sm font-medium text-ink2">
                  /{chip.complete + chip.incomplete}
                </span>
              </div>
              <div className="kicker text-ink">{LEVEL_SHORT[chip.level]}</div>
            </div>
          ))}
        </div>
      </div>
      <FactLedger>
        <FactRow label="Awaiting approval">
          {awaiting > 0 ? (
            <VerdictMark
              kind="plan"
              label={`${awaiting} completed ${plural(awaiting, 'level awaits', 'levels await')} approval in eServices`}
            />
          ) : (
            'None'
          )}
        </FactRow>
      </FactLedger>
      <LinkButton
        variant="outline"
        size="sm"
        to={`/seniors${scopeSearch(orgid, descendants)}`}
        className="w-fit"
        data-testid="pd-open-dashboard"
      >
        Open Senior Dashboard
      </LinkButton>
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
    <div className="space-y-6" data-testid="personnel-section">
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
      <p className="max-w-[62ch] text-xs text-ink2">
        Membership expirations across the senior and cadet rosters in this scope. Renewals are
        processed in eServices and appear here with the next extract.
      </p>
      <LinkButton
        variant="outline"
        size="sm"
        to={`/reports?report=membership-lapse&orgid=${orgid}${descendants ? '&descendants=1' : ''}`}
        className="w-fit"
        data-testid="personnel-open-renewal-report"
      >
        Open renewal report
      </LinkButton>
    </div>
  )
}
