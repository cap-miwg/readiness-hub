import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Building2, ChevronRight, ListChecks } from 'lucide-react'
import type {
  CadetsResponse,
  FindingsResponse,
  OverviewResponse,
  SeniorsResponse,
} from '@shared/contracts'
import type { UseQueryResult } from '@tanstack/react-query'
import type { ParticipationResponse } from '@shared/participationContracts'
import type { LogisticsResponse } from '@shared/logisticsContracts'
import {
  Banner,
  Button,
  EmptyState,
  FindingRow,
  FindingsList,
  LinkButton,
  Panel,
  PanelHeader,
  Spinner,
  VerdictMark,
} from '../components/ui'
import { ExpandCollapseAll, Section, sectionDomId } from '../components/Section'
import type { ApiError } from '../api/client'
import { useOrgScope } from '../lib/urlState'
import { AdoptionSection, aggregateAdoption } from '../features/overview/AdoptionSection'
import { AggregateStatsHeader, ComparisonTable } from '../features/overview/ComparisonTable'
import { EsReadinessSection, esStatus } from '../features/overview/EsReadinessSection'
import { LogisticsSection, logisticsStatus } from '../features/overview/LogisticsSection'
import { ParticipationSection, participationStatus } from '../features/overview/ParticipationSection'
import { RecruitingSection, recruitingStatus } from '../features/overview/RecruitingSection'
import { ratingLabel } from '../features/overview/esShared'
import { bandWord, FiguresStrip, plural, type BandRating } from '../features/overview/overviewShared'
import {
  awaitingApprovalCount,
  cadetProgramRollup,
  CadetProgramBody,
  expirationBuckets,
  expiringSoonCount,
  PdBody,
  PersonnelBody,
} from '../features/overview/rosterSections'
import {
  adoptionPath,
  cadetsPath,
  findingsPath,
  logisticsPath,
  overviewPath,
  participationPath,
  seniorsPath,
  useAdoption,
  useCadetsOverview,
  useEffectiveScope,
  useFindings,
  useLogistics,
  useOverview,
  useParticipation,
  useSeniorsOverview,
} from '../features/overview/useOverviewData'
import { RespondFindingsModal } from '../features/overview/RespondFindingsModal'

/*
 * Unit Overview in the Quiet Authority grammar (V2-DESIGN-PLAN.md section 6;
 * docs/design/mockups/quiet-authority/unit-overview.html): calm masthead,
 * verdict sentence, figures strip, the ranked Needs Attention queue, then
 * collapsible sections whose collapsed headers are themselves a complete
 * brief. A healthy unit reads as a colorless page.
 */

const SECTION_PAGE = 'unit'

// --- Masthead ---

function verdictSentence(findings: FindingsResponse): {
  lead: string
  linkText: string | null
  tail: string
} {
  const n = findings.findings.length
  if (n === 0) {
    return { lead: 'Broadly healthy.', linkText: null, tail: ' Everything reads clean.' }
  }
  // With action findings the queue link IS the sentence; a "Needs attention"
  // lead would say "attention" twice in six words.
  const anyAction = findings.findings.some(f => f.category === 'action')
  return {
    lead: anyAction ? '' : 'Broadly healthy.',
    linkText: `${n} ${plural(n, 'finding needs', 'findings need')} attention`,
    tail: '; everything else reads clean.',
  }
}

function Masthead({
  overview,
  findings,
}: {
  overview: OverviewResponse
  findings: FindingsResponse | undefined
}) {
  const kicker = [
    overview.org.unitLabel,
    overview.org.type,
    overview.meetingLine ?? null,
    overview.descendants ? 'Including sub-units' : null,
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ')

  const sustainability = overview.orgStats?.metrics.sustainability ?? null
  const verdict = findings !== undefined ? verdictSentence(findings) : null

  return (
    <section aria-label="Unit masthead" data-testid="overview-masthead">
      <p className="kicker tnum text-ink2">{kicker}</p>
      <h1 className="mt-1.5 font-display text-[32px] font-semibold leading-tight tracking-tight text-ink">
        {overview.org.name}
      </h1>
      {/* Findings live in the Needs Attention box below; the masthead only
          affirms a clean unit and never restates the count (avoids saying
          "findings" three times on one screen). */}
      {verdict !== null && verdict.linkText === null && (
        <p className="mt-2 max-w-[58ch] text-[19px] leading-normal text-ink" data-testid="overview-verdict">
          {verdict.lead}
          {verdict.tail}
        </p>
      )}

      <FiguresStrip
        size="lg"
        className="mt-8"
        figures={[
          {
            label: 'Members',
            value: overview.totals.members.toLocaleString(),
            testid: 'overview-stat-total-members',
            info: 'Current assigned strength of this unit. The caption shows the change over the last 12 months.',
            ...(typeof overview.strengthDelta12mo === 'number' && overview.strengthDelta12mo !== 0
              ? {
                  delta: `${overview.strengthDelta12mo > 0 ? '+' : ''}${overview.strengthDelta12mo} / 12 mo`,
                }
              : {}),
          },
          {
            label: 'Sustainability',
            value: sustainability?.overallScore ?? '--',
            outOf: 100,
            testid: 'overview-stat-sustainability',
            info: 'A 0 to 100 composite of membership strength, retention, leadership coverage, and participation. 80+ Excellent, 65+ Good, 50+ Fair.',
            ...(sustainability !== null
              ? { delta: bandWord[sustainability.rating as BandRating] }
              : {}),
          },
          {
            label: 'ES readiness',
            value: overview.es.readinessScore,
            outOf: 100,
            testid: 'overview-stat-es-readiness',
            info: 'A 0 to 100 measure of emergency-services qualification depth and currency across the roles this unit needs.',
            delta: ratingLabel[overview.es.readinessRating],
          },
          {
            label: 'Open findings',
            // The figure summarises the queue below, so the numeral is the way
            // into it rather than a dead restatement of it.
            value:
              findings !== undefined ? (
                <a
                  href="#queue"
                  className="rounded-sm transition-colors hover:text-symbol focus-visible:text-symbol"
                >
                  {findings.findings.length}
                  <span className="sr-only"> open findings, jump to the Needs attention list</span>
                </a>
              ) : (
                '--'
              ),
            testid: 'overview-stat-open-findings',
            info: 'How many items are in the Needs Attention list below. Zero means nothing needs action right now.',
            ...(findings !== undefined ? { delta: 'Jump to the list' } : {}),
          },
        ]}
      />
    </section>
  )
}

// --- Needs Attention queue ---

function NeedsAttention({
  findingsQ,
  orgid,
  descendants,
  unitName,
}: {
  findingsQ: UseQueryResult<FindingsResponse, ApiError>
  orgid: number
  descendants: boolean
  unitName: string
}) {
  const [respondOpen, setRespondOpen] = useState(false)
  const data = findingsQ.data
  // The single Respond control shows whenever there is something to act on OR a
  // handled history to review/restore; a truly empty, never-touched scope hides
  // it. It is the only entry point into the clear/annotate flow now.
  const showRespond = data !== undefined && (data.findings.length > 0 || data.clearedFindings.length > 0)

  return (
    <section className="scroll-mt-24" id="queue" aria-labelledby="lbl-queue" data-testid="findings-queue">
      {/* The queue is a peer of the collapsible sections below it, so it wears
          the same titled header strip rather than a bare kicker. */}
      <PanelHeader
        as="h2"
        id="lbl-queue"
        title="Needs attention"
        className="rounded-t-xl"
        actions={
          <>
            <span className="text-xs text-ink2">Ranked by severity</span>
            {showRespond && (
              <Button
                variant="primary"
                size="sm"
                data-testid="respond-findings-open"
                onClick={() => setRespondOpen(true)}
              >
                <ListChecks className="h-3.5 w-3.5" aria-hidden />
                Manage findings
              </Button>
            )}
          </>
        }
      />
      <div className="px-5 pb-6 pt-5">
        {findingsQ.error !== null && (
          <Banner kind="warn">
            The findings queue could not be loaded from {findingsPath(orgid, descendants)}:{' '}
            {findingsQ.error.message}
          </Banner>
        )}
        {findingsQ.isPending && (
          <div className="border-t border-hairline py-4">
            <Spinner label="Ranking findings..." />
          </div>
        )}
        {data !== undefined && (
          <>
            <FindingsList empty="Nothing needs your attention. The unit is healthy.">
              {data.findings.map(f => (
                <FindingRow
                  key={f.id}
                  category={f.category}
                  index={f.rank}
                  action={
                    <LinkButton variant="outline" size="sm" to={f.href}>
                      {f.actionLabel}
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </LinkButton>
                  }
                >
                  {f.text}
                </FindingRow>
              ))}
            </FindingsList>
            <RespondFindingsModal
              open={respondOpen}
              onClose={() => setRespondOpen(false)}
              unitName={unitName}
              findings={data.findings}
              cleared={data.clearedFindings}
              orgid={orgid}
              descendants={descendants}
            />
          </>
        )}
      </div>
    </section>
  )
}

// --- Section status slots (budget: one score, one word, one alert count) ---

function NoAlerts() {
  return <span className="text-muted">No alerts</span>
}

// --- Page body ---

function OverviewBody({
  overview,
  findingsQ,
  participationQ,
  logisticsQ,
  cadetsQ,
  seniorsQ,
  deepLinkSection,
}: {
  overview: OverviewResponse
  findingsQ: UseQueryResult<FindingsResponse, ApiError>
  participationQ: UseQueryResult<ParticipationResponse, ApiError>
  logisticsQ: UseQueryResult<LogisticsResponse, ApiError>
  cadetsQ: UseQueryResult<CadetsResponse, ApiError>
  seniorsQ: UseQueryResult<SeniorsResponse, ApiError>
  deepLinkSection: string | null
}) {
  const { setDescendants } = useOrgScope()
  const adoptionQ = useAdoption(overview.orgid, overview.descendants)

  const recruiting = recruitingStatus(overview.orgStats)
  const es = esStatus(overview.es)
  const esWorst = es.alerts.some(a => a.kind === 'action') ? 'action' : 'watch'
  const pStatus = participationStatus(participationQ.data)
  const lStatus = logisticsStatus(logisticsQ.data)
  const adoption = adoptionQ.data ?? null
  const adoptionRate = adoption !== null ? aggregateAdoption(adoption.units).adoptionRate : null

  const nowMs = Date.now()
  const cadetRollup = cadetsQ.data !== undefined ? cadetProgramRollup(cadetsQ.data.rows, nowMs) : null
  const pdAwaiting = seniorsQ.data !== undefined ? awaitingApprovalCount(seniorsQ.data.rows) : null
  const buckets =
    cadetsQ.data !== undefined && seniorsQ.data !== undefined
      ? expirationBuckets(
          [
            ...cadetsQ.data.rows.map(r => r.expiration),
            ...seniorsQ.data.rows.map(r => r.expiration),
          ],
          nowMs,
        )
      : null

  const recruitingTitle =
    overview.viewMode === 'aggregate'
      ? 'Aggregate Recruiting and Retention'
      : overview.viewMode === 'command-only'
        ? 'HQ Staff: Recruiting and Retention'
        : 'Recruiting and Retention'

  const sectionIds = [
    'recruiting',
    'es',
    'cadet-program',
    'pd',
    'personnel',
    'participation',
    'logistics',
    ...(adoption !== null ? ['workspace'] : []),
  ]

  // ?section=<id> deep links (e.g. the ES findings' &section=es) expand the
  // target Section via forceOpen and bring it into view on arrival.
  useEffect(() => {
    if (deepLinkSection === null) return
    document
      .getElementById(sectionDomId(SECTION_PAGE, deepLinkSection))
      ?.scrollIntoView({ block: 'start' })
  }, [deepLinkSection])

  return (
    <div className="space-y-4">
      <Panel className="overflow-hidden border-t-2 border-t-symbol">
        <Masthead overview={overview} findings={findingsQ.data} />
      </Panel>

      {overview.viewMode === 'command-only' && (
        <Banner
          kind="info"
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => setDescendants(true)}
              data-testid="enable-subunits-button"
            >
              Include Sub-Units
            </Button>
          }
        >
          This is a command headquarters with few members of its own. Include sub-units to see
          aggregate data for everything under it.
        </Banner>
      )}

      <Panel padded={false}>
        <NeedsAttention
          findingsQ={findingsQ}
          orgid={overview.orgid}
          descendants={overview.descendants}
          unitName={overview.org.name}
        />
      </Panel>

      {overview.viewMode === 'aggregate' && overview.comparison !== null && (
        <Panel as="section" className="space-y-5">
          <AggregateStatsHeader
            comparison={overview.comparison}
            totalMembers={overview.totals.members}
          />
          <ComparisonTable comparison={overview.comparison} />
        </Panel>
      )}

      <div className="flex justify-end pt-2">
        <ExpandCollapseAll page={SECTION_PAGE} ids={sectionIds} />
      </div>

      <Section
        page={SECTION_PAGE}
        id="recruiting"
        title={recruitingTitle}
        defaultOpen={recruiting.alerts.length > 0}
        forceOpen={deepLinkSection === 'recruiting'}
        status={
          <>
            {recruiting.score !== null && <span className="font-semibold">{recruiting.score}</span>}
            {recruiting.band !== null && <span>{recruiting.band}</span>}
            {recruiting.alerts.length > 0 ? (
              <VerdictMark
                kind="watch"
                label={`${recruiting.alerts.length} ${plural(recruiting.alerts.length, 'alert')}`}
              />
            ) : (
              <NoAlerts />
            )}
          </>
        }
      >
        <RecruitingSection
          orgStats={overview.orgStats}
          strengthSeries={overview.strengthSeries}
          strengthDelta12mo={overview.strengthDelta12mo}
          emptyDiagnostic={`OverviewResponse.orgStats is null for orgid ${overview.orgid} (scope ${overview.scope})`}
        />
      </Section>

      <Section
        page={SECTION_PAGE}
        id="es"
        title="Operations and Emergency Services"
        forceOpen={deepLinkSection === 'es'}
        status={
          <>
            <span className="font-semibold">{es.score}</span>
            <span>{es.band}</span>
            {es.alerts.length > 0 ? (
              <VerdictMark
                kind={esWorst}
                label={`${es.alerts.length} ${plural(es.alerts.length, 'alert')}`}
              />
            ) : (
              <NoAlerts />
            )}
          </>
        }
      >
        <EsReadinessSection
          es={overview.es}
          vehicles={logisticsQ.data?.vehicles}
          vehicleSummary={logisticsQ.data?.vehicleSummary}
        />
      </Section>

      <Section
        page={SECTION_PAGE}
        id="cadet-program"
        title="Cadet Program"
        forceOpen={deepLinkSection === 'cadet-program'}
        status={
          cadetRollup === null ? undefined : cadetRollup.total === 0 ? (
            <VerdictMark kind="notRecorded" label={<span className="text-ink2">No cadets</span>} />
          ) : (
            <>
              <span className="font-semibold">{cadetRollup.ready}</span>
              <span>ready</span>
              {cadetRollup.hfzExpired > 0 ? (
                <VerdictMark kind="watch" label={`${cadetRollup.hfzExpired} blocked`} />
              ) : (
                <NoAlerts />
              )}
            </>
          )
        }
      >
        {cadetsQ.isPending && <Spinner label="Loading the cadet roster..." />}
        {cadetsQ.error !== null && (
          <Banner kind="warn">
            The cadet roster could not be loaded from{' '}
            {cadetsPath(overview.orgid, overview.descendants)}: {cadetsQ.error.message}
          </Banner>
        )}
        {cadetsQ.data !== undefined && cadetRollup !== null && (
          <CadetProgramBody
            cadets={cadetsQ.data}
            rollup={cadetRollup}
            orgid={overview.orgid}
            descendants={overview.descendants}
          />
        )}
      </Section>

      <Section
        page={SECTION_PAGE}
        id="pd"
        title="Professional Development"
        forceOpen={deepLinkSection === 'pd'}
        status={
          pdAwaiting === null ? undefined : pdAwaiting > 0 ? (
            <VerdictMark kind="plan" label={`${pdAwaiting} awaiting approval`} />
          ) : (
            <NoAlerts />
          )
        }
      >
        {seniorsQ.isPending && <Spinner label="Loading the senior roster..." />}
        {seniorsQ.error !== null && (
          <Banner kind="warn">
            The senior roster could not be loaded from{' '}
            {seniorsPath(overview.orgid, overview.descendants)}: {seniorsQ.error.message}
          </Banner>
        )}
        {seniorsQ.data !== undefined && pdAwaiting !== null && (
          <PdBody
            seniors={seniorsQ.data}
            awaiting={pdAwaiting}
            orgid={overview.orgid}
            descendants={overview.descendants}
          />
        )}
      </Section>

      <Section
        page={SECTION_PAGE}
        id="personnel"
        title="Personnel and Expirations"
        forceOpen={deepLinkSection === 'personnel'}
        status={
          // Expiring-soon is already the queue's WATCH item; the header leads
          // with the past-due ACTION count, which nothing else surfaces.
          buckets === null ? undefined : buckets.pastDue > 0 ? (
            <>
              <span className="font-semibold">{buckets.pastDue}</span>
              <span>past due</span>
              <VerdictMark kind="action" label="Action" />
            </>
          ) : (
            <>
              <span className="font-semibold">{expiringSoonCount(buckets)}</span>
              <span>expiring soon</span>
              <NoAlerts />
            </>
          )
        }
      >
        {(cadetsQ.isPending || seniorsQ.isPending) && (
          <Spinner label="Loading membership expirations..." />
        )}
        {cadetsQ.error !== null && (
          <Banner kind="warn">
            The cadet roster could not be loaded from{' '}
            {cadetsPath(overview.orgid, overview.descendants)}: {cadetsQ.error.message}
          </Banner>
        )}
        {seniorsQ.error !== null && (
          <Banner kind="warn">
            The senior roster could not be loaded from{' '}
            {seniorsPath(overview.orgid, overview.descendants)}: {seniorsQ.error.message}
          </Banner>
        )}
        {buckets !== null && (
          <PersonnelBody
            buckets={buckets}
            orgid={overview.orgid}
            descendants={overview.descendants}
          />
        )}
      </Section>

      <Section
        page={SECTION_PAGE}
        id="participation"
        title="Participation"
        forceOpen={deepLinkSection === 'participation'}
        status={
          pStatus === null ? undefined : !pStatus.recorded ? (
            <VerdictMark kind="notRecorded" label={<span className="text-ink2">Not recorded</span>} />
          ) : (
            <>
              {pStatus.score !== null && <span className="font-semibold">{pStatus.score}</span>}
              {pStatus.word !== null && <span>{pStatus.word}</span>}
              {pStatus.quietCount > 0 ? (
                <VerdictMark kind="watch" label={`${pStatus.quietCount} quiet`} />
              ) : (
                <NoAlerts />
              )}
            </>
          )
        }
      >
        {participationQ.isPending && <Spinner label="Loading attendance..." />}
        {participationQ.error !== null && (
          <Banner kind="warn">
            Attendance data could not be loaded from{' '}
            {participationPath(overview.orgid, overview.descendants)}:{' '}
            {participationQ.error.message}
          </Banner>
        )}
        {participationQ.data !== undefined && (
          <ParticipationSection participation={participationQ.data} />
        )}
      </Section>

      <Section
        page={SECTION_PAGE}
        id="logistics"
        title="Logistics"
        forceOpen={deepLinkSection === 'logistics'}
        status={
          lStatus === null ? undefined : !lStatus.recorded ? (
            <VerdictMark kind="notRecorded" label={<span className="text-ink2">Not recorded</span>} />
          ) : (
            <>
              {lStatus.score !== null && <span className="font-semibold">{lStatus.score}</span>}
              {lStatus.downCount > 0 ? (
                <VerdictMark
                  kind="action"
                  label={`${lStatus.downCount} down`}
                />
              ) : (
                <NoAlerts />
              )}
            </>
          )
        }
      >
        {logisticsQ.isPending && <Spinner label="Loading logistics..." />}
        {logisticsQ.error !== null && (
          <Banner kind="warn">
            Logistics data could not be loaded from{' '}
            {logisticsPath(overview.orgid, overview.descendants)}: {logisticsQ.error.message}
          </Banner>
        )}
        {logisticsQ.data !== undefined && <LogisticsSection logistics={logisticsQ.data} />}
      </Section>

      {adoption !== null && (
        <Section
          page={SECTION_PAGE}
          id="workspace"
          title="Workspace Adoption"
          forceOpen={deepLinkSection === 'workspace'}
          status={
            <>
              {adoptionRate !== null && <span className="font-semibold">{adoptionRate}%</span>}
              <span className="text-muted">Informational</span>
            </>
          }
        >
          <AdoptionSection adoption={adoption} />
        </Section>
      )}
      {adoptionQ.error !== null && (
        <Banner kind="warn" className="mt-4">
          Google adoption data could not be loaded from{' '}
          {adoptionPath(overview.orgid, overview.descendants)}: {adoptionQ.error.message}
        </Banner>
      )}
    </div>
  )
}

export default function UnitOverview() {
  const { orgid, descendants, resolving, orgsError } = useEffectiveScope()
  const [searchParams] = useSearchParams()
  const deepLinkSection = searchParams.get('section')
  // Parallel queries: the masthead, queue, and sections stream in together.
  // Cadet and senior rosters load on mount too, so the collapsed Cadet
  // Program / Professional Development / Personnel headers carry real status.
  const overviewQ = useOverview(orgid, descendants)
  const findingsQ = useFindings(orgid, descendants)
  const participationQ = useParticipation(orgid, descendants)
  const logisticsQ = useLogistics(orgid, descendants)
  const cadetsQ = useCadetsOverview(orgid, descendants)
  const seniorsQ = useSeniorsOverview(orgid, descendants)

  return (
    <div>
      {resolving && (
        <div className="flex justify-center py-10">
          <Spinner label="Loading units..." />
        </div>
      )}

      {orgsError && (
        <EmptyState
          icon={Building2}
          title="Unit list unavailable"
          message="The org tree could not be loaded, so no unit can be selected."
          diagnostic={`GET /api/orgs -> ${orgsError.status || 'network'}: ${orgsError.message}`}
        />
      )}

      {orgid !== null && overviewQ.isPending && (
        <div className="flex justify-center py-10">
          <Spinner label="Loading unit overview..." />
        </div>
      )}

      {orgid !== null && overviewQ.error && overviewQ.error.status === 404 && (
        <EmptyState
          icon={Building2}
          title="No data for this unit"
          message="The server has no computed dataset for this unit yet. Run a CAPWATCH ingest from the Admin page, or pick another unit."
          diagnostic={`GET ${overviewPath(orgid, descendants)} -> 404: ${overviewQ.error.message}`}
        />
      )}

      {orgid !== null && overviewQ.error && overviewQ.error.status !== 404 && (
        <div className="space-y-3">
          <Banner kind="error">
            Could not load the unit overview from {overviewPath(orgid, descendants)}:{' '}
            {overviewQ.error.message}
          </Banner>
          <Button variant="secondary" size="lg" onClick={() => void overviewQ.refetch()}>
            Try again
          </Button>
        </div>
      )}

      {overviewQ.data && (
        <OverviewBody
          overview={overviewQ.data}
          findingsQ={findingsQ}
          participationQ={participationQ}
          logisticsQ={logisticsQ}
          cadetsQ={cadetsQ}
          seniorsQ={seniorsQ}
          deepLinkSection={deepLinkSection}
        />
      )}
    </div>
  )
}
