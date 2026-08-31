import { useState, type ReactNode } from 'react'
import type { VehicleRow, VehicleSummary } from '@shared/logisticsContracts'
import { Button, InfoDot, VerdictMark, type VerdictKind } from '../../components/ui'
import type { EsAnalysis } from './useOverviewData'
import { ratingLabel } from './esShared'
import {
  FactLedger,
  FactRow,
  FiguresStrip,
  LegendDot,
  ProportionBar,
  ScoreLead,
  plural,
} from './overviewShared'
import { EsDeepDiveModal } from './EsDeepDiveModal'

/*
 * Emergency Services in the Quiet Authority grammar (unit-overview.html
 * mockup, "Emergency Services" section; Mission Brief's concrete content
 * spec grafted per the plan): the capability sentence always leads and
 * always outranks the score; teams are hairline ledger rows with named
 * deficits as WATCH marks; SPOF renders as ACTION (the findings queue's
 * category) and names the position at rest (D9), the member name lives in
 * the deep dive.
 */

export interface EsAlert {
  kind: VerdictKind
  label: string
}

/** Collapsed-header inputs: one score, one band word, the alert list. */
export function esStatus(es: EsAnalysis): { score: number; band: string; alerts: EsAlert[] } {
  const alerts: EsAlert[] = []
  if (es.qualifications.byStatus.expired > 0) {
    alerts.push({
      kind: 'action',
      label: `${es.qualifications.byStatus.expired} expired ${plural(es.qualifications.byStatus.expired, 'qualification')}`,
    })
  }
  // ACTION, matching the findings queue's SPOF category (api/findings.ts).
  for (const spof of es.risks.singlePointsOfFailure) {
    alerts.push({ kind: 'action', label: `${spof.positionName} single point of failure` })
  }
  return { score: es.readinessScore, band: ratingLabel[es.readinessRating], alerts }
}

function GapMarks({ gaps }: { gaps: readonly string[] }) {
  if (gaps.length === 0) return null
  return (
    <>
      {gaps.slice(0, 2).map(gap => (
        <VerdictMark key={gap} kind="watch" label={gap} />
      ))}
      {gaps.length > 2 && <span className="text-ink2">+{gaps.length - 2} more</span>}
    </>
  )
}

function TeamRow({
  name,
  gaps,
  children,
}: {
  name: string
  gaps: readonly string[]
  children: ReactNode
}) {
  return (
    <FactRow label={name} testid={`es-team-${name.toLowerCase().replace(/\s+/g, '-')}`}>
      {children}
      <GapMarks gaps={gaps} />
    </FactRow>
  )
}

/**
 * Assigned vehicles as Operations asset context. The van/other split is
 * derived client-side from the free-text VehicleRow.type; roadable and down
 * counts come from the server-computed vehicleSummary. Aircraft are not in
 * CAPWATCH, so we never fabricate them.
 */
function AssignedVehicles({
  vehicles,
  summary,
}: {
  vehicles: readonly VehicleRow[]
  summary: VehicleSummary
}) {
  if (summary.total === 0) return null
  const vans = vehicles.filter(v => (v.type ?? '').toUpperCase().includes('VAN')).length
  const others = Math.max(0, vehicles.length - vans)
  const split = [
    vans > 0 ? `${vans} ${plural(vans, 'van')}` : null,
    others > 0 ? `${others} other` : null,
  ]
    .filter((p): p is string => p !== null)
    .join(', ')
  return (
    <div>
      <p className="kicker text-ink">Assigned vehicles</p>
      <FactLedger className="mt-1">
        <FactRow label={`${summary.total} ${plural(summary.total, 'vehicle')}`} testid="es-vehicles">
          {split !== '' && <span className="text-ink2">{split}</span>}
          <span>{summary.roadable} roadable</span>
          {summary.downCount > 0 ? (
            <VerdictMark kind="action" label={`${summary.downCount} down`} />
          ) : null}
        </FactRow>
      </FactLedger>
      <p className="mt-1 text-xs text-ink2">
        Aircraft are managed in eServices (ORMS), not the CAPWATCH extract.
      </p>
    </div>
  )
}

export function EsReadinessSection({
  es,
  vehicles,
  vehicleSummary,
}: {
  es: EsAnalysis
  vehicles?: readonly VehicleRow[]
  vehicleSummary?: VehicleSummary
}) {
  const [deepDiveOpen, setDeepDiveOpen] = useState(false)
  const q = es.qualifications
  const expiring = q.expiringWithin90Days
  const spofs = es.risks.singlePointsOfFailure
  const c = es.readinessComponents
  const gtm =
    es.teams.fieldOps.positionCounts.GTM1 +
    es.teams.fieldOps.positionCounts.GTM2 +
    es.teams.fieldOps.positionCounts.GTM3

  const pipelineByPosition = new Map<string, number>()
  for (const t of es.pipeline.activeTraining) {
    pipelineByPosition.set(t.position, (pipelineByPosition.get(t.position) ?? 0) + 1)
  }
  const pipelineRanked = [...pipelineByPosition.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )

  return (
    <div className="space-y-6" data-testid="es-readiness-section">
      {/* The capability sentence leads; the big score sits to its right at lg,
          so the width carries them side by side instead of stacked left. */}
      <div className="lg:grid lg:grid-cols-[1fr_auto] lg:gap-8">
        <p className="max-w-[56ch] text-[19px] font-medium leading-normal text-ink">
          {es.quickSummary}
        </p>

        <ScoreLead
          className="mt-4 lg:mt-0 lg:justify-end"
          score={es.readinessScore}
          outOf={100}
          band={ratingLabel[es.readinessRating]}
          method="Weighted composite of the five component scores below, each already on a 0 to 100 scale: teams 35, qualification health 25, evaluators 15, resilience 15, pipeline 10. Bands: 80 and above excellent, 65 good, 50 fair. Weights and bands are engineering judgment carried over from v1, not a CAP publication."
          testid="es-readiness-score"
        />
      </div>

      {/* Each component is already 0 to 100; the /100 and the weight in each
          InfoDot make clear they are inputs to the composite, not additive. */}
      <FiguresStrip
        size="sm"
        figures={[
          {
            label: 'Teams',
            value: Math.round(c.teamScore),
            outOf: 100,
            meter: Math.round(c.teamScore),
            info: 'Weighted capability of the five ES teams (field ops, aircrew, sUAS, mission base, command). Worth 35 of the 100 overall readiness points, the largest single input.',
          },
          {
            label: 'Quals',
            value: Math.round(c.qualScore),
            outOf: 100,
            meter: Math.round(c.qualScore),
            info: 'Share of operational qualification records that are active rather than expired. Worth 25 of the 100 overall readiness points.',
          },
          {
            label: 'Evaluators',
            value: Math.round(c.evaluatorScore),
            outOf: 100,
            meter: Math.round(c.evaluatorScore),
            info: "Percent of the unit's active qualifications that at least one potential evaluator can sign off. Worth 15 of the 100 overall readiness points.",
          },
          {
            label: 'Resilience',
            value: Math.round(c.riskScore),
            outOf: 100,
            meter: Math.round(c.riskScore),
            info: '100 minus 25 for each single point of failure (a position held by exactly one qualified member). Higher is better. Worth 15 of the 100 overall readiness points.',
          },
          {
            label: 'Pipeline',
            value: Math.round(c.pipelineScore),
            outOf: 100,
            meter: Math.round(c.pipelineScore),
            info: 'Credit for members training toward ES qualifications: 30 with none, then 50 plus 10 per trainee, capped at 100. Worth 10 of the 100 overall readiness points.',
          },
        ]}
      />

      <div>
        <p className="kicker text-ink">Team capability</p>
        <FactLedger className="mt-1" columns={2}>
          <TeamRow name={es.teams.fieldOps.name} gaps={es.teams.fieldOps.gaps}>
            {`${es.teams.fieldOps.groundTeamsFieldable} ground, ${es.teams.fieldOps.udfTeamsFieldable} UDF ${plural(es.teams.fieldOps.udfTeamsFieldable, 'team')} fieldable (${es.teams.fieldOps.positionCounts.GTL} GTL, ${gtm} GTM, ${es.teams.fieldOps.positionCounts.UDF} UDF)`}
          </TeamRow>
          <TeamRow name={es.teams.aircrew.name} gaps={es.teams.aircrew.gaps}>
            {`${es.teams.aircrew.teamsFieldable} ${plural(es.teams.aircrew.teamsFieldable, 'aircrew')} fieldable`}
          </TeamRow>
          <TeamRow name={es.teams.suas.name} gaps={es.teams.suas.gaps}>
            {`${es.teams.suas.teamsFieldable} ${plural(es.teams.suas.teamsFieldable, 'team')} fieldable`}
          </TeamRow>
          <TeamRow name={es.teams.missionBase.name} gaps={es.teams.missionBase.gaps}>
            {`${es.teams.missionBase.qualifiedCount} qualified, ${es.teams.missionBase.positionsCovered} of ${es.teams.missionBase.totalPositionTypes} position types covered`}
          </TeamRow>
          <TeamRow name={es.teams.command.name} gaps={es.teams.command.gaps}>
            {`${es.teams.command.qualifiedCount} qualified, ${es.teams.command.positionsCovered} of ${es.teams.command.totalPositionTypes} position types covered`}
          </TeamRow>
        </FactLedger>
      </div>

      {/* Qualification health as one glanceable bar: active vs in-training vs
          expired. Expired carries the scarlet verdict tone (the ACTION state
          the findings queue tracks); the rest stay identity-blue. */}
      <div>
        <p className="kicker inline-flex items-center gap-1.5 text-ink">
          Qualification health
          <InfoDot label="Qualification health">
            Counts qualification records, not members: one per member per team position, so a member
            holding three quals adds three. Operational team positions only; GES and SET are
            foundational and excluded.
          </InfoDot>
        </p>
        <ProportionBar
          className="mt-2"
          segments={[
            { value: q.byStatus.active, tone: 'symbol', label: 'active' },
            { value: q.byStatus.training, tone: 'symbolSoft', label: 'in training' },
            { value: q.byStatus.expired, tone: 'scarlet', label: 'expired' },
          ]}
        />
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <LegendDot tone="symbol">{q.byStatus.active} active</LegendDot>
          <LegendDot tone="symbolSoft">{q.byStatus.training} in training</LegendDot>
          {q.byStatus.expired > 0 ? (
            <LegendDot tone="scarlet">{q.byStatus.expired} expired</LegendDot>
          ) : (
            <LegendDot tone="muted">0 expired</LegendDot>
          )}
        </div>
      </div>

      {vehicles !== undefined && vehicleSummary !== undefined && (
        <AssignedVehicles vehicles={vehicles} summary={vehicleSummary} />
      )}

      <FactLedger columns={2}>
        <FactRow label="Expiring within 90 days">
          {expiring.length > 0 ? (
            <VerdictMark
              kind="watch"
              label={`${expiring.length} ${plural(expiring.length, 'qualification')}`}
            />
          ) : (
            'None'
          )}
        </FactRow>
        <FactRow label="General Emergency Services">
          {q.missingGES.length > 0
            ? `${q.missingGES.length} ${plural(q.missingGES.length, 'member')} not yet GES qualified`
            : 'All members GES qualified'}
        </FactRow>
        <FactRow label="Evaluator coverage">
          {`${es.evaluators.evaluatorCount} potential ${plural(es.evaluators.evaluatorCount, 'evaluator')}, ${es.evaluators.coverage}% of qualifications covered`}
        </FactRow>
        {spofs.length > 0 && (
          <FactRow label={plural(spofs.length, 'Single point of failure', 'Single points of failure')} testid="es-alerts">
            {/* Position at rest (D9); the member name is one click deeper.
                ACTION mark, matching the findings queue's SPOF category. */}
            {spofs.map(spof => (
              <VerdictMark key={`${spof.position}-${spof.capid}`} kind="action" label={spof.positionName} />
            ))}
          </FactRow>
        )}
        <FactRow
          label={
            <span className="inline-flex items-center gap-1.5">
              Training pipeline
              <InfoDot label="Training pipeline">
                A raw count of in-training qualification records. It does not model saturation:
                adding a trainee to an already-filled position raises this the same as filling an
                empty one, so too many trainees for one position is never flagged.
              </InfoDot>
            </span>
          }
        >
          {es.pipeline.activeTraining.length > 0 ? (
            <>
              {`${es.pipeline.activeTraining.length} ${plural(es.pipeline.activeTraining.length, 'member')} actively training`}
              {pipelineRanked.length > 0 && (
                <span className="text-ink2">
                  (
                  {pipelineRanked
                    .slice(0, 4)
                    .map(([pos, n]) => `${pos} ${n}`)
                    .join(', ')}
                  {pipelineRanked.length > 4 ? `, +${pipelineRanked.length - 4} more` : ''})
                </span>
              )}
            </>
          ) : (
            'No members in training'
          )}
        </FactRow>
      </FactLedger>

      {/* Estimate only: SET qual + 1yr holding; actual evaluator keying lives
          in eServices (v1 ServicesESUnitAnalysisService.html:570-646). */}
      <p className="text-xs text-ink2">
        Evaluator counts are estimates from SET plus one year holding a qualification; verify
        evaluator status in eServices.
      </p>

      <Button
        variant="outline"
        size="sm"
        onClick={() => setDeepDiveOpen(true)}
        data-testid="es-deep-dive-button"
        className="w-fit"
      >
        Open the ES deep dive
      </Button>

      <EsDeepDiveModal es={es} open={deepDiveOpen} onClose={() => setDeepDiveOpen(false)} />
    </div>
  )
}
