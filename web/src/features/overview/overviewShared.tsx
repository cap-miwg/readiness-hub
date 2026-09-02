import type { ReactNode } from 'react'
import clsx from 'clsx'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { Figure } from '../../components/ui'
import { fmtDate as fmtMemberDate } from '../members/shared'

/*
 * Shared Unit Overview grammar (docs/design/mockups/quiet-authority/
 * unit-overview.html + direction.md section 3): hairline-separated figures
 * strips, hairline fact ledger rows, the score lead with its methodology
 * behind a disclosure, and the NOT RECORDED neutral state. These are layout
 * idioms, not new components; everything chromatic still goes through
 * VerdictMark.
 */

// --- Band words (scores never outrank words) ---

/** Shared 80/65/50 band vocabulary (esUnit.ts / orgStats.ts ratings). */
export type BandRating = 'excellent' | 'good' | 'fair' | 'needs-attention'

export const bandWord: Record<BandRating, string> = {
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  'needs-attention': 'Needs attention',
}

// --- Figures strip ---

export interface StripFigure {
  label: ReactNode
  value: ReactNode
  outOf?: ReactNode
  info?: ReactNode
  band?: ReactNode
  delta?: ReactNode
  /** 0-100 value; renders a thin meter under the figure so the weakest
      component is eyeballable without reading every number. */
  meter?: number
  testid?: string
}

/**
 * Hairline-separated figures (mockup .figures): no boxes, the vertical rule
 * is the container. Two-up on phones, all-up from md.
 */
export function FiguresStrip({
  figures,
  size = 'md',
  className,
}: {
  figures: readonly StripFigure[]
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const cols =
    figures.length >= 5
      ? 'md:grid-cols-5'
      : figures.length === 4
        ? 'md:grid-cols-4'
        : figures.length === 3
          ? 'md:grid-cols-3'
          : 'md:grid-cols-2'
  return (
    <div className={clsx('grid grid-cols-2 gap-y-5', cols, className)}>
      {figures.map((f, i) => (
        <div
          key={i}
          className={clsx(
            'border-l border-hairline px-5',
            i % 2 === 0 && 'max-md:border-l-0 max-md:pl-0',
            i === 0 && 'md:border-l-0 md:pl-0',
          )}
          {...(f.testid !== undefined ? { 'data-testid': f.testid } : {})}
        >
          <Figure
            value={f.value}
            label={f.label}
            size={size}
            {...(f.outOf !== undefined ? { outOf: f.outOf } : {})}
            {...(f.info !== undefined ? { info: f.info } : {})}
            {...(f.band !== undefined ? { band: f.band } : {})}
            {...(f.delta !== undefined ? { delta: f.delta } : {})}
          />
          {f.meter !== undefined && <ScoreMeter value={f.meter} className="mt-2.5" />}
        </div>
      ))}
    </div>
  )
}

// --- Magnitude visuals (glanceable anchors, not verdicts) ---
//
// These encode size/share so a scanning eye lands on the weakest bar or the
// biggest slice before it reads a single number. Fill hue stays identity
// (Symbol Blue) or a real verdict tone (scarlet for an expired/at-rest state);
// never a green/red "good/bad" gradient.

/** A thin 0-100 meter. Silver track, Symbol-Blue (or scarlet) fill. */
export function ScoreMeter({
  value,
  max = 100,
  tone = 'symbol',
  className,
}: {
  value: number
  max?: number
  tone?: 'symbol' | 'scarlet'
  className?: string
}) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div
      className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-gray20', className)}
      role="img"
      aria-label={`${Math.round((pct / 100) * max)} of ${max}`}
    >
      <div
        className={clsx('h-full rounded-full', tone === 'scarlet' ? 'bg-scarlet' : 'bg-symbol')}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export interface ProportionSegment {
  value: number
  tone: 'symbol' | 'symbolSoft' | 'mutedDeep' | 'muted' | 'scarlet' | 'watch'
  /** For the accessible label only; the visible legend is rendered by the caller. */
  label?: string
}

/*
 * A four-step magnitude ramp: two Symbol-Blue identity steps for the
 * operational categories (seniors/cadets, active/in-training) then two neutral
 * steps for the categories that are not operational strength. Scarlet and
 * AF-Yellow stay verdicts, never magnitude.
 *
 * `symbolSoft` cannot be spelled as an opacity modifier on `bg-symbol`.
 * Tailwind only applies those to a colour declared in the `<alpha-value>`
 * channel form, and `--cap-symbol-blue` is a bare hex (tailwind.config.js), so
 * `bg-symbol` carrying a 55 percent suffix compiled to no CSS whatsoever: the
 * slice rendered fully transparent and the largest category on the bar (605 of
 * 1262 wing members) read as empty track, with a blank hole for its LegendDot.
 * It is mixed explicitly instead, still from two brand tokens and still Symbol
 * Blue.
 *
 * Resolved fills, and the smallest perceptual gap each one has to any slice
 * that can sit beside it or to the gray20 track behind it (CIEDE2000 / WCAG,
 * computed from the token hexes in index.css, not eyeballed):
 *   symbol     #001871  navy         track dE 79.6 (13.1:1); vs symbolSoft 29.3
 *   symbolSoft #6674AA  60% navy     track dE 38.1 ( 3.8:1); worst neighbour
 *                                    mutedDeep dE 20.9, muted dE 24.0,
 *                                    scarlet dE 38.4
 *   mutedDeep  #454B54  slate        track dE 52.9 ( 7.5:1); vs muted dE 34.9
 *   muted      #9EA2A2  silver       track dE 19.0 ( 2.2:1)
 * 60/40 is the mix that maximises that worst-case gap; every step now clears
 * dE 19, so no slice can be mistaken for the empty track again. (For scale:
 * the two token tints that look like plausible soft-blues, --cap-symbol-blue-20
 * and --edge, sit at dE 10.2 and 12.5 from the track and would repeat the bug.)
 */
const SEG_FILL: Record<ProportionSegment['tone'], string> = {
  symbol: 'bg-symbol',
  symbolSoft: 'bg-[color:color-mix(in_srgb,var(--cap-symbol-blue)_60%,var(--paper))]',
  mutedDeep: 'bg-ink2',
  muted: 'bg-muted',
  scarlet: 'bg-scarlet',
  watch: 'bg-afyellow',
}

/** A single stacked bar showing how a total splits (seniors/cadets, active/
 *  training/expired). Hairline-thin gap between slices via a paper border. */
export function ProportionBar({
  segments,
  className,
  height = 'h-2.5',
}: {
  segments: readonly ProportionSegment[]
  className?: string
  height?: string
}) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0)
  const aria = segments
    .filter(s => s.value > 0 && s.label)
    .map(s => `${s.value} ${s.label}`)
    .join(', ')
  return (
    <div
      className={clsx('flex w-full overflow-hidden rounded-full bg-gray20', height, className)}
      role="img"
      aria-label={aria || undefined}
    >
      {total > 0 &&
        segments.map((s, i) =>
          s.value > 0 ? (
            <div
              key={i}
              className={clsx(SEG_FILL[s.tone], i > 0 && 'border-l border-paper')}
              style={{ width: `${(s.value / total) * 100}%` }}
            />
          ) : null,
        )}
    </div>
  )
}

/** A small legend swatch matching a ProportionSegment tone. */
export function LegendDot({ tone, children }: { tone: ProportionSegment['tone']; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ink2">
      <span className={clsx('h-3 w-3 shrink-0 rounded-full', SEG_FILL[tone])} aria-hidden />
      {children}
    </span>
  )
}

/** A signed direction tag (arrow + value). Direction is carried by the glyph,
 *  not by red/green: up is Symbol Blue, flat/down is quiet ink. */
export function DeltaTag({
  value,
  suffix = '',
  className,
}: {
  value: number
  suffix?: string
  className?: string
}) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus
  return (
    <span
      className={clsx(
        'tnum inline-flex items-center gap-1 text-[13px] font-medium',
        value > 0 ? 'text-symbol' : 'text-ink2',
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {value > 0 ? '+' : ''}
      {value}
      {suffix}
    </span>
  )
}

/**
 * A recruiting-column stat: kicker label, a prominent value with a plain
 * caption, an optional trailing delta, and an optional visual (meter or
 * proportion bar) beneath. Replaces the label-left/value-right fact rows that
 * read as a wall of text with no anchor.
 */
export function MetricStat({
  label,
  value,
  delta,
  caption,
  viz,
  legend,
  testid,
}: {
  label: ReactNode
  value: ReactNode
  delta?: ReactNode
  caption?: ReactNode
  viz?: ReactNode
  legend?: ReactNode
  testid?: string
}) {
  return (
    <div
      className="border-b border-hairline py-3.5 last:border-b-0"
      {...(testid !== undefined ? { 'data-testid': testid } : {})}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="kicker text-ink">{label}</span>
        {delta}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
        <span className="tnum font-display text-[22px] font-medium leading-none text-ink">{value}</span>
        {caption !== undefined && <span className="text-[13px] text-ink2">{caption}</span>}
      </div>
      {viz !== undefined && <div className="mt-2.5">{viz}</div>}
      {legend !== undefined && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{legend}</div>}
    </div>
  )
}

// --- Fact ledger ---

export interface FactRowProps {
  label: ReactNode
  children: ReactNode
  testid?: string
}

/** One hairline ledger row: label left, value right, tabular numerals. */
export function FactRow({ label, children, testid }: FactRowProps) {
  return (
    <div
      className="flex items-baseline justify-between gap-6 border-b border-hairline py-2.5 text-sm last:border-b-0"
      {...(testid !== undefined ? { 'data-testid': testid } : {})}
    >
      <span className="shrink-0 text-ink">{label}</span>
      <span className="tnum flex flex-wrap items-baseline justify-end gap-x-2 gap-y-1 text-right text-ink">
        {children}
      </span>
    </div>
  )
}

/**
 * A fact ledger. Single column by default; `columns={2}` flows the FactRow
 * children into two columns from the sm breakpoint up, so dense ledgers use
 * the width instead of packing left and leaving a right gutter.
 */
export function FactLedger({
  children,
  className,
  columns = 1,
}: {
  children: ReactNode
  className?: string
  columns?: 1 | 2
}) {
  return (
    <div
      className={clsx(
        // A single-column ledger keeps a reading-comfortable cap; a 2-column
        // ledger fills the panel width instead of stranding the right half.
        columns === 2 ? 'sm:grid sm:grid-cols-2 sm:gap-x-10 lg:gap-x-14' : 'max-w-[820px]',
        className,
      )}
    >
      {children}
    </div>
  )
}

// --- Score lead ---

export interface ScoreLeadProps {
  score: ReactNode
  band?: ReactNode
  /** Optional denominator rendered small beside the score ("/100"). */
  outOf?: ReactNode
  /** Methodology text; lives behind "How this is computed", never on the canvas. */
  method?: ReactNode
  testid?: string
  className?: string
}

/**
 * The one display numeral an expanded section may carry, with its band word
 * and the methodology disclosure beside it.
 */
export function ScoreLead({ score, band, outOf, method, testid, className }: ScoreLeadProps) {
  return (
    <div className={clsx('flex flex-wrap items-baseline gap-x-4 gap-y-1', className)}>
      <span className="flex items-baseline gap-x-1.5">
        <span
          className="tnum font-display text-[54px] font-medium leading-none tracking-tight text-ink"
          {...(testid !== undefined ? { 'data-testid': testid } : {})}
        >
          {score}
        </span>
        {outOf !== undefined && (
          <span className="tnum font-display text-[24px] font-medium leading-none text-ink2">
            /{outOf}
          </span>
        )}
      </span>
      {band !== undefined && (
        <span className="font-display text-[15px] font-semibold text-ink">{band}</span>
      )}
      {method !== undefined && (
        <details className="text-[13px]">
          <summary className="cursor-pointer list-none text-symbol hover:underline [&::-webkit-details-marker]:hidden">
            How this is computed
          </summary>
          <p className="mt-1.5 max-w-[62ch] text-ink2">{method}</p>
        </details>
      )}
    </div>
  )
}

// --- NOT RECORDED neutral state ---

/**
 * A unit that does not log something in eServices is never painted red for
 * it: dashed hairline, neutral ink, an explanation instead of a verdict.
 */
export function NotRecordedBody({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-[62ch] rounded-md border border-dashed border-hairline px-4 py-3.5 text-sm text-ink2">
      {children}
    </div>
  )
}

// --- Small formatters ---

export function fmtRate(rate: number | null): string {
  return rate === null ? '--' : `${Math.round(rate * 100)}%`
}

/**
 * One date voice across the app. This used to be a second implementation that
 * hardcoded 'en-GB' and parsed `${iso}T00:00:00`, so the same field rendered
 * two ways on adjacent screens ("nearest 15 Sept 2026" on Unit Overview vs
 * "Sep 15, 2026" on the Cadets roster for tigCompleteOn) and a full timestamp
 * fell through to the raw string verbatim, because "2026-05-14T04:00:00.000Z"
 * + "T00:00:00" is not a parseable date. It now delegates to the member
 * surfaces' formatter, which reads the calendar components out of either shape
 * so no timezone can slip the day. Only the empty placeholder stays local: the
 * overview ledger says "--" (fmtRate above, formatMonthKey in components/
 * dates.ts), the member surfaces say "-".
 */
export function fmtDate(iso: string | null | undefined): string {
  if (iso === null || iso === undefined) return '--'
  return fmtMemberDate(iso)
}

export function plural(n: number, singular: string, pluralForm?: string): string {
  return n === 1 ? singular : (pluralForm ?? `${singular}s`)
}
