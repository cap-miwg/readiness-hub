import { Activity, RefreshCw } from 'lucide-react'
import { Banner, Button, Card, EmptyState, Figure, Sparkline, Spinner } from '../../components/ui'
import { useUsage } from './adminApi'

/*
 * The success-metric baseline panel (V2-DESIGN-PLAN.md section 10): the admin
 * usage rollup ships in 2.0 so the v1-vs-v2 comparison starts at cutover.
 * Targets to revisit after 60 days: 150+ distinct 60-day actives (v1 lifetime
 * baseline: 148), 20+ units viewed weekly.
 */

export default function UsagePanel() {
  const usageQ = useUsage()
  const usage = usageQ.data

  return (
    <div className="space-y-6" data-testid="usage-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-ink2">
          Signed-in activity over the last 7, 30, and 60 days. Logs are retained for 90 days.
        </p>
        <Button variant="secondary" data-testid="usage-refresh" onClick={() => void usageQ.refetch()}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
        </Button>
      </div>

      {usageQ.isPending && (
        <div className="flex justify-center py-10">
          <Spinner label="Loading usage..." />
        </div>
      )}
      {usageQ.error && (
        <Banner kind="error">
          Could not load usage ({usageQ.error.status || 'network'}): {usageQ.error.message}
        </Banner>
      )}

      {usage &&
        (usage.requests30d === 0 && usage.distinctUsers60d === 0 ? (
          <EmptyState
            icon={Activity}
            title="No usage recorded yet"
            message="The access log fills as signed-in members use the app; the baseline starts at cutover."
            diagnostic="GET /api/admin/usage returned 0 requests in 30 days and 0 distinct users in 60 days"
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-6 gap-y-5 rounded-lg border border-hairline bg-paper p-5 xl:grid-cols-4">
              <Figure
                size="sm"
                value={<span data-testid="usage-active-7d">{usage.distinctUsers7d}</span>}
                label="Active users, 7 days"
              />
              <Figure size="sm" value={usage.distinctUsers30d} label="Active users, 30 days" />
              <Figure
                size="sm"
                value={usage.distinctUsers60d}
                label="Active users, 60 days"
                delta="target 150+ at day 60"
              />
              <Figure
                size="sm"
                value={usage.unitsViewed7d}
                label="Units viewed, 7 days"
                delta="target 20+ weekly"
              />
            </div>

            <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-2">
            <Card className="min-w-0" titleAs="h3" title="Daily active users, last 30 days">
              <div className="mt-3 overflow-hidden [&_svg]:h-auto [&_svg]:w-full">
                <Sparkline
                  data={usage.dailyUsers.map(p => p.users)}
                  width={480}
                  height={56}
                  label={`Daily distinct users over the last 30 days, most recent day ${
                    usage.dailyUsers[usage.dailyUsers.length - 1]?.users ?? 0
                  }`}
                />
              </div>
              <p className="tnum mt-2 text-xs text-ink2">
                {usage.requests30d.toLocaleString()} API requests in the last 30 days.
              </p>
            </Card>

            <Card className="min-w-0" titleAs="h3" title="Top routes, last 30 days">
              {usage.topRoutes30d.length === 0 ? (
                <p className="mt-2 text-sm text-ink2">No requests recorded in the window.</p>
              ) : (
                <ol className="mt-2 list-none border-t border-hairline">
                  {usage.topRoutes30d.map(r => (
                    <li
                      key={r.route}
                      className="flex items-baseline justify-between gap-4 border-b border-hairline py-2 text-sm"
                    >
                      <span className="min-w-0 truncate font-mono text-xs text-ink">{r.route}</span>
                      <span className="tnum shrink-0 text-ink">{r.hits.toLocaleString()}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
            </div>

            <p className="rounded-lg border border-hairline p-4 text-xs leading-relaxed text-ink2">
              Reference targets: 150+ distinct 60-day
              actives, 20+ units viewed weekly, My Progress reached by 30% of sessions, p75 page
              render under 1s on the wing dataset.
            </p>
          </>
        ))}
    </div>
  )
}
