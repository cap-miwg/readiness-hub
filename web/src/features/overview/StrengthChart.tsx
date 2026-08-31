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

// viewBox space; the SVG scales to its container width via width:100%.
const VIEW_W = 640
const VIEW_H = 180
const GUT_L = 44 // left gutter for the y-range labels
const GUT_R = 14
const GUT_T = 16
const GUT_B = 26 // bottom band for month labels
const PLOT_W = VIEW_W - GUT_L - GUT_R
const PLOT_H = VIEW_H - GUT_T - GUT_B

type Period = 6 | 12

export function StrengthChart({
  series,
  delta,
}: {
  series: readonly StrengthPoint[]
  /** 12-month membership delta, rendered as a caption when known. */
  delta?: number | null
}) {
  const [period, setPeriod] = useState<Period>(12)
  const [hover, setHover] = useState<number | null>(null)
  const overlayRef = useRef<SVGRectElement>(null)

  const data = useMemo<StrengthPoint[]>(
    () => (period === 6 ? series.slice(-6) : series.slice(-12)),
    [series, period],
  )

  const n = data.length
  const totals = data.map(p => p.total)
  const min = totals.length > 0 ? Math.min(...totals) : 0
  const max = totals.length > 0 ? Math.max(...totals) : 0
  const span = max - min

  const x = (i: number) => (n === 1 ? GUT_L + PLOT_W / 2 : GUT_L + (i * PLOT_W) / (n - 1))
  const y = (v: number) =>
    span === 0 ? GUT_T + PLOT_H / 2 : GUT_T + PLOT_H - ((v - min) * PLOT_H) / span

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
  const caption =
    first !== undefined && last !== undefined
      ? `${first.total} to ${last.total}${typeof delta === 'number' ? ` (${delta > 0 ? '+' : ''}${delta})` : ''}`
      : ''
  const ariaLabel =
    first !== undefined && last !== undefined
      ? `Total strength over ${n} months: ${first.total} in ${formatMonthKey(first.month)} to ${last.total} in ${formatMonthKey(last.month)}.`
      : 'Total strength over time'

  return (
    <div data-testid="recruiting-chart">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="kicker text-ink">Total strength</div>
        {series.length > 6 && (
          <div className="inline-flex rounded-md border border-hairline p-0.5" role="group" aria-label="Chart period">
            {([6, 12] as const).map(p => (
              <button
                key={p}
                type="button"
                data-testid={`recruiting-period-${p}`}
                aria-pressed={period === p}
                onClick={() => {
                  setPeriod(p)
                  setHover(null)
                }}
                className={
                  period === p
                    ? 'rounded px-2.5 py-1 font-display text-xs font-semibold text-paper' +
                      ' bg-symbol'
                    : 'rounded px-2.5 py-1 font-display text-xs font-medium text-ink2 hover:text-ink'
                }
              >
                {p} mo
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
          {/* y-range labels and top/bottom guide hairlines */}
          <line x1={GUT_L} y1={GUT_T} x2={VIEW_W - GUT_R} y2={GUT_T} stroke="var(--hairline)" strokeWidth={1} />
          <line
            x1={GUT_L}
            y1={GUT_T + PLOT_H}
            x2={VIEW_W - GUT_R}
            y2={GUT_T + PLOT_H}
            stroke="var(--hairline)"
            strokeWidth={1}
          />
          <text x={GUT_L - 6} y={GUT_T + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
            {max}
          </text>
          {span > 0 && (
            <text x={GUT_L - 6} y={GUT_T + PLOT_H + 4} textAnchor="end" fontSize={11} fill="var(--ink-2)">
              {min}
            </text>
          )}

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
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-edge bg-paper px-2 py-1 text-center shadow-panel"
            style={{ left: `${(x(hover) / VIEW_W) * 100}%` }}
          >
            <div className="tnum font-display text-sm font-semibold text-ink">{hovered.total}</div>
            <div className="text-[11px] text-ink2">{formatMonthKey(hovered.month)}</div>
          </div>
        )}
      </div>

      {caption !== '' && (
        <div className="tnum mt-1 text-sm text-ink2">
          {caption} <span className="text-ink">over {n} months</span>
        </div>
      )}
    </div>
  )
}
