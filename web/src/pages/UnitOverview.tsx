import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Building2 } from 'lucide-react'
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
  Panel,
  Spinner,
  VerdictMark,
} from '../components/ui'
import { Section, sectionDomId } from '../components/Section'
import type { ApiError } from '../api/client'
import { AdoptionSection, aggregateAdoption } from '../features/overview/AdoptionSection'
import { AggregateStatsHeader, ComparisonTable } from '../features/overview/ComparisonTable'
import { EsReadinessSection, esStatus } from '../features/overview/EsReadinessSection'
import { LogisticsSection, logisticsStatus } from '../features/overview/LogisticsSection'
import { ParticipationSection, participationStatus } from '../features/overview/ParticipationSection'
import { RecruitingSection, recruitingStatus } from '../features/overview/RecruitingSection'
import { plural } from '../features/overview/overviewShared'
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
  overviewPath,
  useAdoption,
  useCadetsOverview,
  useEffectiveScope,
  useFindings,
  useLogistics,
  useOverview,
  useParticipation,
  useSeniorsOverview,
} from '../features/overview/useOverviewData'
import { NeedsAttention } from '../features/overview/NeedsAttention'
import { UnitMasthead, UnitIndicators } from '../features/overview/UnitBrief'
import { ReadinessNavigator } from '../features/overview/ReadinessNavigator'
import { QueryFailure, QueryStatus } from '../features/overview/QueryFailure'

/*
 * Unit Overview in the Quiet Authority grammar (V2-DESIGN-PLAN.md section 6;
 * docs/design/mockups/quiet-authority/unit-overview.html): calm masthead,
 * compact identity and scope, ranked Needs Attention queue, quiet indicators, then
 * collapsible sections whose collapsed headers are themselves a complete
 * brief. A healthy unit reads as a colorless page.
 */

const SECTION_PAGE = 'unit'

// --- Section status slots (budget: one score, one word, one alert count) ---

function NoAlerts() {
  return <span className="text-ink2">No alerts</span>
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
      <div className="pb-2">
        <UnitMasthead overview={overview} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_248px]">
        <Panel padded={false}>
          <NeedsAttention findingsQ={findingsQ} orgid={overview.orgid} descendants={overview.descendants} unitName={overview.org.name} />
        </Panel>
        <Panel>
          <h2 className="kicker mb-5 text-ink2">Readiness snapshot</h2>
          <UnitIndicators overview={overview} />
        </Panel>
      </div>

      {overview.viewMode === 'aggregate' && overview.comparison !== null && (
        <Panel as="section" className="space-y-5">
          <AggregateStatsHeader
            comparison={overview.comparison}
            totalMembers={overview.totals.members}
          />
          <ComparisonTable comparison={overview.comparison} />
        </Panel>
      )}

      <ReadinessNavigator page={SECTION_PAGE} ids={sectionIds} />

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
          cadetsQ.isError || cadetsQ.isPending ? <QueryStatus query={cadetsQ} /> : cadetRollup === null ? undefined : cadetRollup.total === 0 ? (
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
        {cadetsQ.error !== null && <QueryFailure query={cadetsQ} label="Cadet roster" />}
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
          seniorsQ.isError || seniorsQ.isPending ? <QueryStatus query={seniorsQ} /> : pdAwaiting === null ? undefined : pdAwaiting > 0 ? (
            <VerdictMark kind="plan" label={`${pdAwaiting} awaiting approval`} />
          ) : (
            <NoAlerts />
          )
        }
      >
        {seniorsQ.isPending && <Spinner label="Loading the senior roster..." />}
        {seniorsQ.error !== null && <QueryFailure query={seniorsQ} label="Senior roster" />}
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
          cadetsQ.isError || seniorsQ.isError ? <span className="text-ink2">Unavailable</span> :
          cadetsQ.isPending || seniorsQ.isPending ? <span className="text-ink2">Checking…</span> : buckets === null ? undefined : buckets.pastDue > 0 ? (
            <>
              <span className="font-semibold">{buckets.pastDue}</span>
              <span>past due</span>
              <VerdictMark kind="action" label="Action" />
            </>
          ) : (
            <>
              <span className="font-semibold">{expiringSoonCount(buckets)}</span>
              <span>expiring soon</span>
              <span className="text-ink2">No expired memberships</span>
            </>
          )
        }
      >
        {(cadetsQ.isPending || seniorsQ.isPending) && (
          <Spinner label="Loading membership expirations..." />
        )}
        {cadetsQ.error !== null && <QueryFailure query={cadetsQ} label="Cadet roster" />}
        {seniorsQ.error !== null && <QueryFailure query={seniorsQ} label="Senior roster" />}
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
          participationQ.isError || participationQ.isPending ? <QueryStatus query={participationQ} /> : pStatus === null ? undefined : !pStatus.recorded ? (
            <VerdictMark kind="notRecorded" label={<span className="text-ink2">Not recorded</span>} />
          ) : participationQ.data?.last90.meetings === 0 ? (
            <VerdictMark kind="notRecorded" label="No recent records" />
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
        {participationQ.error !== null && <QueryFailure query={participationQ} label="Attendance" />}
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
          logisticsQ.isError || logisticsQ.isPending ? <QueryStatus query={logisticsQ} /> : lStatus === null ? undefined : !lStatus.recorded ? (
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
        {logisticsQ.error !== null && <QueryFailure query={logisticsQ} label="Logistics" />}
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
      {adoptionQ.error !== null && <QueryFailure query={adoptionQ} label="Workspace adoption" />}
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
