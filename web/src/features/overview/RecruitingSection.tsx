import clsx from 'clsx'
import { Target } from 'lucide-react'
import type { StrengthPoint } from '@shared/contracts'
import { EmptyState, VerdictMark } from '../../components/ui'
import type { OrgStats } from './useOverviewData'
import { StrengthChart } from './StrengthChart'
import {
  bandWord,
  DeltaTag,
  FiguresStrip,
  LegendDot,
  MetricStat,
  plural,
  ProportionBar,
  ScoreLead,
  ScoreMeter,
  type BandRating,
} from './overviewShared'

/*
 * Recruiting and Retention as a quiet ledger (unit-overview.html mockup,
 * "Recruiting and Retention" section): score lead with the band word and the
 * methodology behind a disclosure, a small component-figures strip, hairline
 * fact rows, the 12-month strength sparkline, and the member breakdown as
 * plain tabular text. No meters, no tinted tiles; the number is the display.
 */

export interface RecruitingAlert {
  kind: 'watch'
  label: string
}

/** Collapsed-header inputs: one score, one band word, the alert list. */
export function recruitingStatus(orgStats: OrgStats | null): {
  score: number | null
  band: string | null
  alerts: RecruitingAlert[]
} {
  const sustainability = orgStats?.metrics.sustainability ?? null
  const growth = orgStats?.metrics.growth ?? null
  const alerts: RecruitingAlert[] = []
  if (sustainability !== null && sustainability.rating === 'needs-attention') {
    alerts.push({ kind: 'watch', label: 'Sustainability needs attention' })
  }
  if (growth !== null && growth.status === 'declining') {
    alerts.push({ kind: 'watch', label: 'Membership declining' })
  }
  return {
    score: sustainability?.overallScore ?? null,
    band: sustainability !== null ? bandWord[sustainability.rating as BandRating] : null,
    alerts,
  }
}

export function RecruitingSection({
  orgStats,
  strengthSeries,
  strengthDelta12mo,
  emptyDiagnostic,
}: {
  orgStats: OrgStats | null
  strengthSeries: StrengthPoint[] | undefined
  strengthDelta12mo: number | null | undefined
  emptyDiagnostic: string
}) {
  if (orgStats === null) {
    return (
      <div data-testid="recruiting-section">
        <EmptyState
          title="No historical membership data"
          message="ORGStatistics has no monthly counts for this scope, so recruiting and retention cannot be analyzed."
          diagnostic={emptyDiagnostic}
        />
      </div>
    )
  }

  const { recruiting, retention, growth, volatility, sustainability } = orgStats.metrics
  const breakdown = orgStats.summary.memberBreakdown
  const series = strengthSeries ?? []

  return (
    <div className="space-y-6" data-testid="recruiting-section">
      {sustainability !== null && (
        <>
          <ScoreLead
            score={sustainability.overallScore}
            band={bandWord[sustainability.rating as BandRating]}
            method="Weighted composite: recruiting 25%, retention 35%, growth 25%, stability 15%. Bands: 80 and above excellent, 65 good, 50 fair. Weights and bands are engineering judgment carried over from v1, not a CAP publication."
            testid="sustainability-score"
          />
          <FiguresStrip
            size="sm"
            figures={[
              {
                label: 'Recruiting',
                value: Math.round(sustainability.components.recruiting),
                outOf: 100,
                meter: Math.round(sustainability.components.recruiting),
                info: 'How briskly the unit adds members, scored against a healthy monthly intake. Worth 25 of the 100 overall sustainability points. 0 to 100.',
                testid: 'rr-metric-recruiting-rate',
              },
              {
                label: 'Retention',
                value: Math.round(sustainability.components.retention),
                outOf: 100,
                meter: Math.round(sustainability.components.retention),
                info: 'Share of memberships that renew rather than lapse. The heaviest input, worth 35 of the 100 overall sustainability points. 0 to 100.',
                testid: 'rr-metric-retention-rate',
              },
              {
                label: 'Growth',
                value: Math.round(sustainability.components.growth),
                outOf: 100,
                meter: Math.round(sustainability.components.growth),
                info: 'Net change in roster size over the period, scored so flat is middling and sustained gain is high. Worth 25 of the 100 overall sustainability points. 0 to 100.',
                testid: 'rr-metric-net-growth',
              },
              {
                label: 'Stability',
                value: Math.round(sustainability.components.stability),
                outOf: 100,
                meter: Math.round(sustainability.components.stability),
                info: 'How steady the roster is month to month; less churn scores higher. Worth 15 of the 100 overall sustainability points. 0 to 100.',
                testid: 'rr-metric-stability',
              },
            ]}
          />
        </>
      )}

      <div className={clsx('lg:items-start', series.length > 1 && 'lg:grid lg:grid-cols-2 lg:gap-8')}>
      <div>
        <MetricStat
          label="Recruiting rate"
          value={recruiting !== null ? `${recruiting.monthlyAverage}/mo` : '--'}
          delta={
            recruiting !== null && recruiting.trendPercent !== 0 ? (
              <DeltaTag value={recruiting.trendPercent} suffix="% vs prior" />
            ) : undefined
          }
          caption={
            recruiting !== null
              ? `new ${plural(recruiting.monthlyAverage, 'member')} per month, 12-month average`
              : 'Insufficient data'
          }
          testid="rr-fact-recruiting"
        />
        <MetricStat
          label="Retention rate"
          value={retention !== null && retention.retentionRate !== null ? `${retention.retentionRate}%` : '--'}
          caption={
            retention !== null && retention.retentionRate !== null
              ? 'of memberships renewed'
              : 'Insufficient data'
          }
          viz={
            retention !== null && retention.retentionRate !== null ? (
              <ScoreMeter value={retention.retentionRate} />
            ) : undefined
          }
          testid="rr-fact-retention"
        />
        <MetricStat
          label="Net growth"
          value={growth !== null ? `${growth.netChangeInPeriod > 0 ? '+' : ''}${growth.netChangeInPeriod}` : '--'}
          delta={
            growth !== null && growth.status === 'declining' ? (
              <VerdictMark kind="watch" label="Declining" />
            ) : undefined
          }
          caption={growth !== null ? `${plural(Math.abs(growth.netChangeInPeriod), 'member')} over the period` : 'Insufficient data'}
          testid="rr-fact-growth"
        />
        <MetricStat
          label="Roster stability"
          value={volatility !== null ? `${volatility.coefficientOfVariation}%` : '--'}
          caption={volatility !== null ? 'month-to-month variation' : 'Needs 6 or more months of data'}
          testid="rr-fact-stability"
        />
        {breakdown !== null &&
          (() => {
            // Operational total = senior + cadet; FIFTY YEAR and LIFE count as
            // seniors (server/src/domain/orgStats.ts MEMBER_TYPE_MAP). Sponsors
            // and patrons are affiliations shown for completeness.
            const segs = [
              { value: breakdown.senior, tone: 'symbol' as const, label: plural(breakdown.senior, 'senior') },
              { value: breakdown.cadet, tone: 'symbolSoft' as const, label: plural(breakdown.cadet, 'cadet') },
              { value: breakdown.cadetSponsor, tone: 'mutedDeep' as const, label: plural(breakdown.cadetSponsor, 'cadet sponsor') },
              { value: breakdown.patron, tone: 'muted' as const, label: plural(breakdown.patron, 'patron') },
            ].filter(s => s.value > 0)
            const total = segs.reduce((s, x) => s + x.value, 0)
            const operational = breakdown.senior + breakdown.cadet
            return (
              <MetricStat
                label="Membership"
                value={total}
                caption={
                  total > operational
                    ? `on the roster, ${operational} of them operational (seniors and cadets)`
                    : 'on the roster, all operational (seniors and cadets)'
                }
                viz={<ProportionBar segments={segs} />}
                legend={segs.map(s => (
                  <LegendDot key={s.label} tone={s.tone}>
                    {s.value} {s.label}
                  </LegendDot>
                ))}
                testid="rr-fact-membership"
              />
            )
          })()}
      </div>

        {series.length > 1 && (
          <div className="mt-6 lg:mt-0">
            <StrengthChart series={series} delta={strengthDelta12mo} />
          </div>
        )}
      </div>

      {sustainability !== null && sustainability.focusArea.score < 70 && (
        <div className="flex items-start gap-3 rounded-lg border border-hairline bg-sunken px-4 py-3 text-[13px] text-ink2">
          <Target className="mt-0.5 h-4 w-4 shrink-0 text-symbol" aria-hidden />
          <p>
            <span className="font-semibold text-ink">Focus area: {sustainability.focusArea.label}.</span>{' '}
            At {Math.round(sustainability.focusArea.score)} it is the lowest component; improving it
            moves the overall score the most.
          </p>
        </div>
      )}

      <p className="text-xs text-ink2">
        Computed from {orgStats.summary.dataPointCount}{' '}
        {orgStats.summary.dataPointCount === 1 ? 'month' : 'months'} of extract history.
      </p>
    </div>
  )
}
