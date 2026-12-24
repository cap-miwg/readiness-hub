import type { StrengthPoint } from '@shared/contracts'
import { VerdictMark } from '../../components/ui'
import type { OrgStats } from './useOverviewData'
import { StrengthChart } from './StrengthChart'
import {
  EvidenceGroup,
  MethodDisclosure,
  NotRecordedBody,
  SectionIntro,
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
        <NotRecordedBody>No historical membership data is available for this scope. Recruiting and retention need monthly membership records before a trend can be assessed.</NotRecordedBody>
        <details className="mt-3 text-xs text-ink2"><summary className="cursor-pointer">Data details</summary><p className="mt-2 break-words">{emptyDiagnostic}</p></details>
      </div>
    )
  }

  const { recruiting, retention, growth, volatility, sustainability } = orgStats.metrics
  const breakdown = orgStats.summary.memberBreakdown
  const series = strengthSeries ?? []

  return (
    <div className="space-y-7" data-testid="recruiting-section">
      <SectionIntro title={growth !== null
        ? growth.status === 'declining' ? 'Understand the change in membership'
          : growth.status === 'growing' ? 'Keep new members moving forward' : 'Build on a stable membership base'
        : 'Review the membership picture'}>
        Compare recruiting, renewals, and roster changes before choosing where to focus.
      </SectionIntro>
      {sustainability !== null && sustainability.focusArea.score < 70 && (
        <p className="border-l-2 border-hairline pl-4 text-sm leading-relaxed text-ink2">
          <span className="font-semibold text-ink">Focus area: {sustainability.focusArea.label}.</span>{' '}
          At {Math.round(sustainability.focusArea.score)} it is the lowest component. Review this area alongside the score weights and your unit's priorities.
        </p>
      )}
      {series.length > 1 && (
        <EvidenceGroup title="Membership over time">
          <StrengthChart series={series} delta={strengthDelta12mo} />
        </EvidenceGroup>
      )}
      <EvidenceGroup title="Recruiting and retention evidence">
      <div className="grid gap-x-8 md:grid-cols-2 xl:grid-cols-3">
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
              ? `new ${plural(recruiting.monthlyAverage, 'member')} per month, available history`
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
      </EvidenceGroup>
      {sustainability !== null && (
        <EvidenceGroup title="Sustainability planning indicator">
          <ScoreLead
            score={sustainability.overallScore}
            outOf={100}
            band={bandWord[sustainability.rating as BandRating]}
            testid="sustainability-score"
          />
          <MethodDisclosure label="How the sustainability score is computed">
            <p>Weighted composite: recruiting 25%, retention 35%, growth 25%, stability 15%. Bands: 80 and above excellent, 65 good, 50 fair. Weights and bands are engineering judgment carried over from v1, not a CAP publication.</p>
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
          </MethodDisclosure>
        </EvidenceGroup>
      )}
      <p className="text-xs text-ink2">
        Computed from {orgStats.summary.dataPointCount}{' '}
        {orgStats.summary.dataPointCount === 1 ? 'month' : 'months'} of extract history.
      </p>
    </div>
  )
}
