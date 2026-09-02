import { useMemo, useRef, useState } from 'react'
import type { StrengthPoint } from '@shared/contracts'
import { formatMonthKey } from '../../components/dates'

/*
 * Membership strength over time for the Recruiting and Retention section.
 * A self-contained, full-width, responsive line chart: it replaces the tiny
 * Sparkline here (Participation still uses that untouched) so the actual
 * month-by-month values are legible, hoverable, and keyboard-reachable.
 *
 * Palette is tokens only, set inline as CSS vars to match the ui.tsx Sparkline
 * (ink line, hairline baseline, Symbol Blue focus dot); scripts/check-brand.sh
 * bans raw Tailwind hues, and these are semantic vars, not hues.
 */

// viewBox space; the SVG scales to its container width via width:100%. The
// aspect ratio is deliberately short (640x120) so the chart reads as a compact
// band in its two-column slot rather than a tall panel.
const VIEW_W = 640
const VIEW_H = 120
const GUT_L = 44 // left gutter for the y-range labels
const GUT_R = 14
const GUT_T = 12
const GUT_B = 22 // bottom band for month labels
const PLOT_W = VIEW_W - GUT_L - GUT_R
const PLOT_H = VIEW_H - GUT_T - GUT_B

// A period is a month window (last N), or 0 for the full served series.
type Period = number

// Fixed month windows offered, smallest first; "All" (0) is appended only when
// the served series runs longer than the widest fixed window shown.
const FIXED_WINDOWS = [6, 12, 24] as const
const DEFAULT_PERIOD = 12

const signed = (v: number) => `${v > 0 ? '+' : ''}${v}`

export function StrengthChart({
  series,
  delta,
}: {
  series: readonly StrengthPoint[]
  /** Latest month against the same month a year ago; a different span from the
      plotted window, so it is captioned separately and only under "12 mo". */
  delta?: number | null
}) {
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD)
  const [hover, setHover] = useState<number | null>(null)
  const overlayRef = useRef<SVGRectElement>(null)

  // Only offer windows the served data supports: a fixed window shows once the
  // series is at least that long, and "All" appears only when the series runs
  // past the widest fixed window shown (so it never duplicates it).
  const options = useMemo<{ value: Period; label: string; testid: string }[]>(() => {
    const opts = FIXED_WINDOWS.filter(m => series.length >= m).map(m => ({
      value: m as Period,
      label: `${m} mo`,
      testid: `recruiting-period-${m}`,
    }))
    const widest = opts.length > 0 ? (opts[opts.length - 1] as { value: Period }).value : 0
    if (series.length > widest) {
      opts.push({ value: 0, label: 'All', testid: 'recruiting-period-all' })
    }
    return opts
  }, [series.length])

  // Clamp the selection to an available option (default 12, else the widest
  // shown, which is "All" whenever present) so a chip is always highlighted.
  const activePeriod: Period = options.some(o => o.value === period)
    ? period
    : (options.find(o => o.value === DEFAULT_PERIOD)?.value ?? options.at(-1)?.value ?? 0)

  const data = useMemo<StrengthPoint[]>(
    () => (activePeriod === 0 ? series.slice() : series.slice(-activePeriod)),
    [series, activePeriod],
  )

  const n = data.length
  const totals = data.map(p => p.total)
  const min = totals.length > 0 ? Math.min(...totals) : 0
  const max = totals.length > 0 ? Math.max(...totals) : 0

  // Scale honestly: 15% headroom either side of the observed range, and never
  // a band narrower than MIN_BAND members, so a one- or two-member month reads
  // as the small step it is instead of a cliff filling the plot. Floored at 0.
  const MIN_BAND = 10
  const band = Math.max((max - min) * 1.3, MIN_BAND)
  const centre = (min + max) / 2
  const lo = Math.max(0, Math.floor(centre - band / 2))
  const hi = Math.ceil(Math.max(centre + band / 2, lo + band))
  const mid = Math.round((lo + hi) / 2)

  const x = (i: number) => (n === 1 ? GUT_L + PLOT_W / 2 : GUT_L + (i * PLOT_W) / (n - 1))
  const y = (v: number) => GUT_T + PLOT_H - ((v - lo) * PLOT_H) / (hi - lo)

  const linePoints = data.map((p, i) => `${x(i).toFixed(1)},${y(p.total).toFixed(1)}`).join(' ')

  // Month labels: first, middle, last only, so they never collide.
  const labelIdx = n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1]

  const setFromPointer = (clientX: number) => {
    const rect = overlayRef.current?.getBoundingClientRect()
    if (rect === undefined || rect.width === 0 || n === 0) return
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    setHover(Math.round(frac * (n - 1)))
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (n === 0) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const current = hover ?? n - 1
      const next = e.key === 'ArrowLeft' ? Math.max(0, current - 1) : Math.min(n - 1, current + 1)
      setHover(next)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setHover(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setHover(n - 1)
    }
  }

  if (n === 0) return null

  const first = data[0]
  const last = data[n - 1]
  const hovered = hover !== null ? data[hover] : undefined
  // The parenthetical is the change across the window on screen, so it can
  // never disagree with the two endpoints beside it.
  const windowDelta = first !== undefined && last !== undefined ? last.total - first.total : 0
  const caption =
    first !== undefined && last !== undefined
      ? `${first.total} to ${last.total} (${signed(windowDelta)})`
      : ''
  // The served 12-month delta measures the latest month against the same month
  // a year ago, one step further back than the plotted window, so it is a
  // separate figure: named as such, and only shown beside the 12-month view.
  const yearAgoDelta =
    activePeriod === 12 && typeof delta === 'number' && delta !== windowDelta ? delta : null
  // n counts monthly readings, not elapsed months: 12 readings run Aug 2025 to
  // Jul 2026, which is 11 months between the endpoints, so a bare "over 12
  // months" was one out. Naming the closing month makes n mean the window it
  // actually describes (and the one the period chip selects) rather than a
  // duration.
  const spanLabel =
    last !== undefined
      ? `the ${n} ${n === 1 ? 'month' : 'months'} to ${formatMonthKey(last.month)}`
      : `${n} months`
  const ariaLabel =
    first !== undefined && last !== undefined
      ? `Total strength over ${spanLabel}: ${first.total} in ${formatMonthKey(first.month)} to ${last.total} in ${formatMonthKey(last.month)}, a change of ${signed(windowDelta)}.`
      : 'Total strength over time'

  return (
    <div data-testid="recruiting-chart">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="kicker text-ink">Total strength</div>
        {options.length > 1 && (
          <div className="inline-flex rounded-md border border-hairline p-0.5" role="group" aria-label="Chart period">
            {options.map(o => (
              <button
                key={o.testid}
                type="button"
                data-testid={o.testid}
                aria-pressed={activePeriod === o.value}
                onClick={() => {
                  setPeriod(o.value)
                  setHover(null)
                }}
                className={
                  activePeriod === o.value
                    ? 'rounded px-2 py-1 font-display text-xs font-semibold text-paper' +
                      ' bg-symbol'
                    : 'rounded px-2 py-1 font-display text-xs font-medium text-ink2 hover:text-ink'
                }
              >
                {o.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="w-full"
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onFocus={() => setHover(h => (h === null ? n - 1 : h))}
          onBlur={() => setHover(null)}
        >
          {/* y-scale: padded domain bounds plus one dashed midline to read against */}
          <line x1={GUT_L} y1={GUT_T} x2={VIEW_W - GUT_R} y2={GUT_T} stroke="var(--hairline)" strokeWidth={1} />
          <line
            x1={GUT_L}
            y1={GUT_T + PLOT_H}
            x2={VIEW_W - GUT_R}
            y2={GUT_T + PLOT_H}
            stroke="var(--hairline)"
            strokeWidth={1}
          />
          <line
            x1={GUT_L}
            y1={y(mid)}
            x2={VIEW_W - GUT_R}
            y2={y(mid)}
            stroke="var(--hairline)"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
          <text x={GUT_L - 6} y={GUT_T + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            {hi}
          </text>
          <text x={GUT_L - 6} y={y(mid) + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            {mid}
          </text>
          <text x={GUT_L - 6} y={GUT_T + PLOT_H + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            {lo}
          </text>

          {/* the line */}
          {n > 1 && (
            <polyline
              points={linePoints}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* per-point dots */}
          {data.map((p, i) => (
            <circle key={p.month} cx={x(i)} cy={y(p.total)} r={2} fill="var(--ink-2)" />
          ))}

          {/* month labels: first, mid, last */}
          {labelIdx.map(i => {
            const p = data[i]
            if (p === undefined) return null
            const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'
            return (
              <text
                key={`lbl-${p.month}`}
                x={x(i)}
                y={VIEW_H - 8}
                textAnchor={anchor}
                fontSize={11}
                fill="var(--ink-2)"
              >
                {formatMonthKey(p.month)}
              </text>
            )
          })}

          {/* hover guide + emphasized dot */}
          {hovered !== undefined && hover !== null && (
            <>
              <line
                x1={x(hover)}
                y1={GUT_T}
                x2={x(hover)}
                y2={GUT_T + PLOT_H}
                stroke="var(--edge)"
                strokeWidth={1}
              />
              <circle
                cx={x(hover)}
                cy={y(hovered.total)}
                r={4}
                fill="var(--cap-symbol-blue)"
                stroke="var(--paper)"
                strokeWidth={1.5}
              />
            </>
          )}

          {/* transparent capture surface across the plot area */}
          <rect
            ref={overlayRef}
            x={GUT_L}
            y={GUT_T}
            width={PLOT_W}
            height={PLOT_H}
            fill="transparent"
            onPointerMove={e => setFromPointer(e.clientX)}
            onPointerLeave={() => setHover(null)}
          />
        </svg>

        {/* tooltip, positioned by the hovered point's fraction across the viewBox */}
        {hovered !== undefined && hover !== null && (
          <div
            data-testid="recruiting-chart-tooltip"
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-edge bg-paper px-2 py-1 text-center shadow-panel"
            style={{ left: `${(x(hover) / VIEW_W) * 100}%` }}
          >
            <div className="tnum font-display text-sm font-semibold text-ink">
              Total {hovered.total}
            </div>
            <div
              className="tnum mt-0.5 flex justify-center gap-2 text-[11px] text-ink2"
              data-testid="recruiting-chart-tooltip-split"
            >
              <span data-testid="recruiting-chart-tooltip-senior">Seniors {hovered.senior}</span>
              <span data-testid="recruiting-chart-tooltip-cadet">Cadets {hovered.cadet}</span>
            </div>
            <div className="text-[11px] text-ink2">{formatMonthKey(hovered.month)}</div>
          </div>
        )}
      </div>

      {caption !== '' && (
        <div className="tnum mt-1 text-sm text-ink2">
          {caption} <span className="text-ink">over {spanLabel}</span>
          {yearAgoDelta !== null && ` · net ${signed(yearAgoDelta)} against the same month a year ago`}
        </div>
      )}
    </div>
  )
}
