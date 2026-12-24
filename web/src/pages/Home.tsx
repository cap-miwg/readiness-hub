import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ingestScheduleLabel } from '../components/ingestSchedule'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import type { MyProgressMember, MyProgressResponse } from '@shared/contracts'
import { ApiError, APP_NAME_FALLBACK, useMe, useMeta } from '../api/client'
import { BUILD_VERSION } from '../components/Layout'
import {
  Banner,
  Figure,
  LinkButton,
  Panel,
  PanelHeader,
  ProgressBar,
  Spinner,
  VerdictMark,
} from '../components/ui'
import { CHANGELOG_URL, WHATS_NEW } from '../features/home/changelog'
import {
  bandWordOf,
  dateTimeShort,
  dayMonthShort,
  firstNameOf,
  fractionOf,
  fullDateLong,
  greetingFor,
  longDate,
  nextActionLead,
} from '../features/home/format'
import { useAnnouncements, useMyProgress, useUnitFindings } from '../features/home/useHomeData'
import { overviewPath, useEffectiveScope, useOverview } from '../features/overview/useOverviewData'
import { summarizeFindings } from '../features/overview/findingsSummary'
import { orgScopeSearch } from '../lib/urlState'

/*
 * Home, the platform page (V2-DESIGN-PLAN.md section 5; mockups/quiet-
 * authority/home.html): the mirror before the telescope. Greeting, My
 * Progress (D11), My Unit with a one-line verdict, announcements beside
 * build-time release notes, the three-fact data panel, version and GitHub
 * in the footer. Nothing here replicates Unit Overview; the My Unit card
 * states a verdict and leaves.
 */

const REPO_URL = 'https://github.com/cap-miwg/readiness-hub'

const linkClass = 'font-medium text-symbol hover:underline'

/**
 * A titled section of the page: the kit's one panel-header treatment on a
 * landmark <section>, with an optional action on the right. Every block on
 * Home wears it, so peer sections read as peers; the bare `kicker` stays a
 * sub-label inside a panel.
 */
function HomeSection({
  id,
  label,
  link,
  testid,
  children,
}: {
  id: string
  label: string
  link?: ReactNode
  testid?: string
  children: ReactNode
}) {
  const labelId = `home-${id}-label`
  return (
    <Panel as="section" padded={false} aria-labelledby={labelId} data-testid={testid}>
      <PanelHeader
        as="h2"
        id={labelId}
        title={label}
        actions={link}
        className="rounded-t-xl sm:px-6"
      />
      <div className="p-5 sm:p-6">{children}</div>
    </Panel>
  )
}

/** The quiet numeral strip: single column on phones, hairline-divided row up. */
function FigureStrip({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 grid gap-y-6 sm:grid-cols-3 sm:divide-x sm:divide-hairline">
      {children}
    </div>
  )
}

const figureCell = 'min-w-0 sm:px-6 sm:first:pl-0'

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-hairline py-2.5 text-sm last:border-b-0">
      <span className="shrink-0 text-ink">{label}</span>
      <span className="tnum text-right text-ink">{value}</span>
    </div>
  )
}

/**
 * The kit's one bar, used as a quiet echo: length is the magnitude, never hue.
 *
 * It is decorative here in the strict sense. The aggregate bar restates the
 * "N of M requirements met" line directly above it, and a row bar restates that
 * row's own detail ("30 of 48 months"), so every figure a bar draws is already
 * in text beside it. The kit's ProgressBar takes no accessible name, so left in
 * the accessibility tree each one would announce as a bare unnamed percentage
 * after the sentence that already said it; hiding the subtree drops the
 * duplicate rather than the fact.
 */
function QuietBar({
  value,
  max,
  className,
}: {
  value: number
  max: number
  className?: string
}) {
  return <ProgressBar value={value} max={max} decorative className={className} />
}

/** Matched My Progress body: sentence, figures, watch marks, checklist. */
function ProgressCard({ progress }: { progress: MyProgressResponse }) {
  const figures = progress.figures.slice(0, 3)
  const watchQuals = (progress.expiringQuals ?? []).filter(
    q => q.daysUntil !== null && q.daysUntil <= 90,
  )
  const checklist = progress.checklist ?? []
  const met = checklist.filter(item => item.done).length
  return (
    <div>
      {/* The lead sentence keeps a readable measure but sits LEFT with the
          figure strip filling the RIGHT at lg, so a wide panel does not strand
          an empty right half (the app's sentence-left / score-right idiom). */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-x-10">
        {progress.nextAction !== undefined && (
          <p className="max-w-[62ch] text-[16px] leading-relaxed text-ink" data-testid="home-progress-next-action">
            {nextActionLead(progress.nextAction)}
          </p>
        )}
        {figures.length > 0 && (
          <FigureStrip>
            {figures.map(f => (
              <Figure
                key={f.label}
                className={figureCell}
                value={f.value}
                label={f.label}
                delta={f.caption}
              />
            ))}
          </FigureStrip>
        )}
      </div>
      {watchQuals.length > 0 && (
        <div className="mt-6">
          <p className="kicker text-ink">Expiring qualifications</p>
          <ul className="mt-2 space-y-1.5">
            {watchQuals.map(q => (
              <li key={q.qualification}>
                <VerdictMark
                  kind="watch"
                  label={
                    <span className="tnum text-sm">
                      {q.qualification}, expires{' '}
                      {q.expiration !== null ? dayMonthShort(q.expiration) : 'within 90 days'}
                    </span>
                  }
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      {checklist.length > 0 && (
        <div className="mt-8">
          <div className="flex items-baseline justify-between gap-3">
            <p className="kicker text-ink">Requirement checklist</p>
            <p
              className="tnum shrink-0 text-[13px] font-semibold text-ink"
              data-testid="home-progress-checklist-met"
            >
              {met} of {checklist.length} requirements met
            </p>
          </div>
          <QuietBar value={met} max={checklist.length} className="mt-2" />
          <ul className="mt-1.5 sm:grid sm:grid-cols-2 sm:gap-x-10">
            {checklist.map((item, i) => {
              // Only a pending row earns a bar: a met one already carries a
              // check, and a full bar beside it would say the same thing twice.
              const fraction = item.done ? null : fractionOf(item.detail)
              return (
                <li
                  key={`${i}-${item.label}`}
                  // The rule divides rows, so it hangs off the TOP of a row and
                  // the first row goes without: at sm the list is two columns,
                  // where "the last item" is only the right-hand cell, so a
                  // bottom rule left the final left-hand cell with a hairline
                  // under it and its neighbour with none. The first row is
                  // always the first one or two items whatever the count is.
                  className="flex items-start gap-3 border-t border-hairline py-2.5 text-sm first:border-t-0 sm:[&:nth-child(2)]:border-t-0"
                >
                  <span className="flex w-4 shrink-0 justify-center pt-0.5" aria-hidden>
                    {item.done ? (
                      <Check className="h-4 w-4 text-symbol" />
                    ) : (
                      <span className="mt-1 h-2.5 w-2.5 rounded-full border border-muted" />
                    )}
                  </span>
                  <span className="sr-only">{item.done ? 'Done:' : 'Pending:'} </span>
                  <div className="min-w-0 flex-1 text-ink">
                    {item.label}
                    {fraction !== null && (
                      <QuietBar
                        value={fraction.current}
                        max={fraction.required}
                        className="mt-1.5 max-w-[18rem]"
                      />
                    )}
                  </div>
                  <span
                    className={`tnum shrink-0 whitespace-nowrap text-[13px] ${item.done ? 'text-ink2' : 'text-ink'}`}
                  >
                    {item.detail ?? (item.done ? 'Done' : 'Pending')}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

/**
 * Graceful non-match (D11): a quiet hint, never a guess. One line, because a
 * signed-in admin or shared mailbox sees this every visit and My Unit, not an
 * explanation, is what that visit is for.
 */
function UnmatchedHint() {
  return (
    <p className="max-w-[80ch] text-sm text-ink2" data-testid="home-progress-unmatched">
      Your sign-in address could not be matched to a member record; addresses match when they are a
      CAPID mailbox or the primary email on exactly one record.
    </p>
  )
}

export default function Home() {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const refreshData = async () => {
    setRefreshing(true)
    try { await queryClient.invalidateQueries() }
    finally { setRefreshing(false) }
  }
  const retryButton = (label: string, retry: () => unknown, pending: boolean) => (
    <button type="button" onClick={() => { void retry() }} disabled={pending}
      className="mt-2 min-h-11 rounded-md border border-hairline px-3 text-sm font-semibold text-symbol disabled:opacity-50">
      {pending ? (label.includes('Refresh') ? 'Refreshing…' : 'Retrying…') : label}
    </button>
  )
  const meQ = useMe()
  const metaQ = useMeta()
  const progressQ = useMyProgress()
  const announcementsQ = useAnnouncements()
  const { orgid: scopeOrgid, resolving, orgsError } = useEffectiveScope()

  const me = meQ.data
  const meta = metaQ.data
  const progress = progressQ.data
  const member: MyProgressMember | undefined =
    progress?.matched === true ? progress.member : undefined

  // My Unit scope: the member's own unit when matched, else the URL scope
  // (self scope either way; the figures describe one unit, not a subtree).
  // A matched member homed on the Unassigned pseudo-node (-1) has no real
  // unit to describe, so that case falls back to the URL scope too.
  const memberOrgid = member !== undefined && member.orgid >= 0 ? member.orgid : null
  const unitOrgid = memberOrgid ?? (progressQ.isPending ? null : scopeOrgid)
  const overviewQ = useOverview(unitOrgid, false)
  const findingsQ = useUnitFindings(unitOrgid)
  const overview = overviewQ.data

  const now = new Date()
  const first = me !== undefined ? firstNameOf(me.name, me.email, member?.fullName) : ''
  const greeting = `${greetingFor(now.getHours())}${first !== '' ? `, ${first}` : ''}.`
  // The extract date already lives in the About the data panel and the
  // top-bar chip; the greeting kicker is just the day.
  const kickerLine = longDate(now)

  const loadError = (memberOrgid === null ? orgsError : null) ?? overviewQ.error ?? null
  const noDataset = loadError instanceof ApiError && loadError.status === 404
  const unitPending =
    progressQ.isPending || resolving || (unitOrgid !== null && overviewQ.isPending)
  const unitSearch =
    unitOrgid !== null ? orgScopeSearch({ orgid: unitOrgid, descendants: false }) : ''

  const findings = findingsQ.data?.findings
  const findingSummary = findingsQ.data ? summarizeFindings(findingsQ.data) : null
  const announcements = announcementsQ.data?.announcements ?? []

  const sustainability = overview?.orgStats?.metrics.sustainability ?? null

  const appName = meta?.appName || APP_NAME_FALLBACK
  const nextExpected =
    metaQ.isPending || meta === undefined
      ? '...'
      : ingestScheduleLabel(meta)

  // Nothing personal to lead with (an unmatched address, typically a shared or
  // admin mailbox, or a record that failed to load): My Unit takes the prime
  // slot and the hint drops below it rather than holding the top of the page.
  const unitLeads = !progressQ.isPending && (progress === undefined || !progress.matched)

  const progressSection = (
    <HomeSection
      id="progress"
      label="My progress"
      testid="home-progress"
      link={
        member !== undefined ? (
          <LinkButton
            to={{
              pathname: member.scope === 'cadet' ? '/cadets' : '/seniors',
              search: orgScopeSearch({ orgid: member.orgid, descendants: false }),
            }}
            data-testid="home-progress-full-record"
          >
            Full record
          </LinkButton>
        ) : undefined
      }
    >
      {progressQ.isPending ? (
        <Spinner label="Loading your record..." />
      ) : progressQ.error ? (
        <div role="status" className="max-w-[62ch] text-sm text-ink2">
          <p>My Progress could not load ({progressQ.error.message}).</p>
          {retryButton('Retry My Progress', () => progressQ.refetch(), progressQ.isFetching)}
        </div>
      ) : progress !== undefined && progress.matched && member !== undefined ? (
        <ProgressCard progress={progress} />
      ) : (
        <UnmatchedHint />
      )}
    </HomeSection>
  )

  const unitSection = (
    <HomeSection
      id="unit"
      label="My unit"
      testid="home-unit"
      link={
        unitOrgid !== null ? (
          <LinkButton to={{ pathname: '/unit', search: unitSearch }} data-testid="home-hero-unit">
            Open Unit Overview
          </LinkButton>
        ) : undefined
      }
    >
      {unitPending ? (
        <Spinner label="Loading unit figures..." />
      ) : overview !== undefined ? (
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
            <h3 className="font-display text-[22px] font-semibold leading-tight text-ink">
              {overview.org.name}
            </h3>
            <span className="tnum text-[13px] text-ink2">
              {overview.org.unitLabel} · {overview.org.type}
            </span>
          </div>
          {overview.meetingLine != null && overview.meetingLine !== '' && (
            <p className="mt-1.5 text-sm text-ink" data-testid="home-unit-meeting">
              {overview.meetingLine}
            </p>
          )}
          {findingsQ.isError ? (
            <div role="status" className="mt-2 text-sm text-ink2">
              <p>Findings could not be checked. Unit readiness is unconfirmed.</p>
              {retryButton('Retry findings', () => findingsQ.refetch(), findingsQ.isFetching)}
            </div>
          ) : findingsQ.isPending && unitOrgid !== null ? (
            <p role="status" className="mt-2 text-sm text-ink2">Checking findings…</p>
          ) : findings !== undefined && (
            <p className="mt-2 max-w-[62ch] text-[15px] text-ink" data-testid="home-unit-verdict">
              {findings.length === 0 ? findingSummary?.headline : (
                <Link to={{ pathname: '/unit', search: unitSearch }} className={linkClass} data-testid="home-unit-findings">
                  {findingSummary?.headline}
                </Link>
              )}
              {findingSummary?.detail && <span className="mt-1 block text-sm text-ink2">{findingSummary.detail}</span>}
            </p>
          )}
          <FigureStrip>
            <Figure
              className={figureCell}
              value={overview.totals.members.toLocaleString()}
              label="Members"
            />
            <Figure
              className={figureCell}
              value={sustainability !== null ? String(sustainability.overallScore) : '--'}
              outOf={sustainability !== null ? 100 : undefined}
              band={bandWordOf(sustainability?.rating)}
              label="Sustainability"
              info="A planning indicator, not a CAP compliance rating: recruiting 25%, retention 35%, growth 25%, stability 15%. 80+ Excellent, 65+ Good, 50+ Fair."
            />
            <Figure
              className={figureCell}
              value={String(overview.es.readinessScore)}
              outOf={100}
              band={bandWordOf(overview.es.readinessRating)}
              label="ES readiness"
              info="A 0 to 100 measure of emergency-services qualification depth and currency across the roles this unit needs."
            />
          </FigureStrip>
        </div>
      ) : null}
    </HomeSection>
  )

  return (
    <div className="space-y-4">
      <section aria-label="Greeting" data-testid="home-greeting" className="pb-3">
        <p className="kicker tnum text-ink2">{kickerLine}</p>
        <h1 className="rh-page-title mt-2">
          {greeting}
        </h1>
        <p className="mt-2 text-base text-ink2">Your next steps and your unit’s current picture.</p>
      </section>

      {loadError !== null && (
        <Banner kind={noDataset ? 'warn' : 'error'} action={retryButton('Retry unit data', refreshData, refreshing)}>
          {noDataset
            ? `No dashboard data yet: ${loadError.message}. An admin can run the first CAPWATCH ingest from the Admin page.`
            : `Could not load unit stats${unitOrgid !== null ? ` from ${overviewPath(unitOrgid, false)}` : ' (unit list unavailable)'}: ${loadError.message}`}
        </Banner>
      )}

      {unitLeads ? (
        <>
          {unitSection}
          {progressSection}
        </>
      ) : (
        <>
          {progressSection}
          {unitSection}
        </>
      )}

      <div className="grid items-start gap-4 md:grid-cols-2">
        <HomeSection id="announcements" label="Announcements" testid="home-announcements">
          {announcementsQ.isPending ? null : announcementsQ.error ? (
            <div role="status" className="text-sm text-ink2">
              <p>Announcements are unavailable right now.</p>
              {retryButton('Retry announcements', () => announcementsQ.refetch(), announcementsQ.isFetching)}
            </div>
          ) : announcements.length === 0 ? (
            <p className="text-sm text-ink2">No announcements.</p>
          ) : (
            <ul>
              {announcements.map(a => (
                <li key={a.id} className="border-b border-hairline py-3 first:pt-0 last:border-b-0">
                  <p className="kicker text-ink2">
                    <span className="tnum">{dayMonthShort(a.createdAt)}</span> ·{' '}
                    <span className="normal-case">{a.authorEmail}</span>
                  </p>
                  <p className="mt-1 text-[15px] font-medium text-ink">{a.title}</p>
                  <p className="mt-0.5 max-w-[52ch] whitespace-pre-line text-sm text-ink">
                    {a.body}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </HomeSection>

        <HomeSection id="whats-new" label="What’s new" testid="home-whats-new">
          {WHATS_NEW.length === 0 ? (
            <p className="text-sm text-ink2">No release notes yet.</p>
          ) : (
            <ul>
              {WHATS_NEW.map((e, i) => (
                <li key={i} className="border-b border-hairline py-3 first:pt-0 last:border-b-0">
                  <p className="kicker text-ink2">
                    <span className="tnum">{e.version}</span>
                    {e.area !== '' && <> · {e.area}</>}
                  </p>
                  <p className="mt-1 max-w-[52ch] text-sm text-ink">{e.text}</p>
                </li>
              ))}
            </ul>
          )}
          <a
            href={CHANGELOG_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-3.5 inline-block text-[13px] ${linkClass}`}
          >
            Full changelog
          </a>
        </HomeSection>
      </div>

      <HomeSection id="data" label="About the data" testid="home-about-data"
        link={retryButton(refreshing ? 'Refreshing…' : 'Refresh data', refreshData, refreshing)}>
        {metaQ.isError && <p role="status" className="mb-3 text-sm text-ink2">Data status is unavailable. Refresh to check again.</p>}
        <div className="sm:grid sm:grid-cols-2 sm:gap-x-10">
          <FactRow
            label="Current extract"
            value={
              metaQ.isPending
                ? '...'
                : meta?.downloadDate
                  ? fullDateLong(meta.downloadDate)
                  : meta?.lastIngestAt ? 'Extract date not supplied' : meta ? 'No extract ingested yet' : 'Unavailable'
            }
          />
          <FactRow
            label="Ingested"
            value={
              metaQ.isPending ? '...' : meta?.lastIngestAt ? dateTimeShort(meta.lastIngestAt) : 'Never'
            }
          />
          <FactRow label="Ingest schedule" value={nextExpected} />
        </div>
        <p className="mt-4 max-w-[68ch] text-sm text-ink2">
          The Hub is read only. Records are corrected in eServices and appear here with the next
          extract.
        </p>
      </HomeSection>

      <footer className="mt-2 flex flex-wrap items-baseline justify-between gap-4 px-1 pt-2 text-xs text-ink2">
        <span className="tnum" data-testid="home-version">
          {appName} v{meta?.appVersion ?? BUILD_VERSION}
        </span>
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
          View source on GitHub
        </a>
      </footer>
    </div>
  )
}
