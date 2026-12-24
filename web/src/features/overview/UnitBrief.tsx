import type { OverviewResponse } from '@shared/contracts'
import { useOrgScope } from '../../lib/urlState'
import { ratingLabel } from './esShared'
import { bandWord, FiguresStrip, type BandRating } from './overviewShared'

export function UnitMasthead({ overview }: { overview: OverviewResponse }) {
  const { setDescendants } = useOrgScope()
  const selfLabel = /WING|GROUP|REGION|NATIONAL/i.test(overview.org.type) ? 'HQ staff' : 'This unit only'
  return (
    <section aria-label="Unit masthead" data-testid="overview-masthead">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="kicker tnum text-ink2">{overview.org.unitLabel} · {overview.org.type}</p>
          <h1 className="mt-1 rh-page-title">
            {overview.org.name}
          </h1>
        </div>
        {overview.viewMode !== 'operational' && (
          <div role="group" aria-label="Unit scope" className="flex flex-wrap gap-1 rounded-md border border-hairline p-1">
            {[false, true].map(include => (
              <button key={String(include)} type="button" aria-pressed={overview.descendants === include}
                data-testid={include ? 'enable-subunits-button' : undefined}
                onClick={() => setDescendants(include)}
                className={`min-h-11 rounded px-2 text-sm font-semibold ${overview.descendants === include ? 'bg-symbol text-paper' : 'text-symbol hover:bg-gray20'}`}>
                {include ? 'Include sub-units' : selfLabel}
              </button>
            ))}
          </div>
        )}
      </div>
      {overview.meetingLine && (
        <details className="mt-1 text-sm text-ink2">
          <summary className="w-fit cursor-pointer py-3 font-medium text-symbol">Meeting and office information</summary>
          <p className="max-w-[72ch] pb-2">{overview.meetingLine}</p>
        </details>
      )}
    </section>
  )
}

export function UnitIndicators({ overview }: { overview: OverviewResponse }) {
  const sustainability = overview.orgStats?.metrics.sustainability ?? null
  return (
    <section aria-label="Readiness indicators" data-testid="overview-indicators">
      <FiguresStrip
        size="sm"
        className="rh-unit-indicators py-1"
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
            info: 'A planning indicator, not a CAP compliance rating: recruiting 25%, retention 35%, growth 25%, stability 15%. 80+ Excellent, 65+ Good, 50+ Fair.',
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
        ]}
      />
    </section>
  )
}
