import {
  Children,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type HTMLAttributes,
  type ButtonHTMLAttributes,
  type AnchorHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { Link, type LinkProps } from 'react-router-dom'
import clsx from 'clsx'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  Inbox,
  Info,
  Search,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react'

/*
 * Quiet Authority UI kit (docs/design/V2-DESIGN-PLAN.md sections 1 and 3;
 * docs/design/mockups/quiet-authority/direction.md). Hairlines over boxes,
 * quiet Rajdhani numerals, and color only as a labeled verdict:
 * scarlet = act now, AF Yellow (bordered diamond) = watch,
 * Symbol Blue = identity / interactive / planned work. Success is silence.
 * Components consume the semantic tokens only; scripts/check-brand.sh bans
 * raw Tailwind hues here.
 */

// ---------------------------------------------------------------------------
// Verdict grammar
// ---------------------------------------------------------------------------

/**
 * v1 tone vocabulary, kept so existing call sites compile; each tone now maps
 * onto the verdict grammar (red = action, amber = watch, blue/indigo =
 * identity, green = quiet neutral because success is silence, slate = muted).
 */
export type Tone = 'blue' | 'indigo' | 'green' | 'amber' | 'red' | 'slate'

export type VerdictKind = 'action' | 'watch' | 'plan' | 'neutral' | 'notRecorded'

/** Screen-reader prefixes: color never appears without words. */
const VERDICT_SR: Record<VerdictKind, string> = {
  action: 'Alert:',
  watch: 'Warning:',
  plan: 'Planned:',
  neutral: '',
  notRecorded: 'Not recorded:',
}

/**
 * The bare mark glyphs. WATCH is the grafted bordered diamond (yellow fill,
 * 1px ink border) so yellow never whispers on white; NOT RECORDED is the
 * dashed neutral circle (a unit that does not log something is never painted
 * red for it). Glyphs are aria-hidden; callers pair them with a visible word.
 */
export function VerdictGlyph({ kind, className }: { kind: VerdictKind; className?: string }) {
  const base = 'inline-block shrink-0'
  switch (kind) {
    case 'action':
      return <span aria-hidden className={clsx(base, 'h-2 w-2 rounded-full bg-scarlet', className)} />
    case 'watch':
      return <span aria-hidden className={clsx(base, 'h-2 w-2 rotate-45 border border-ink bg-afyellow', className)} />
    case 'plan':
      return <span aria-hidden className={clsx(base, 'h-2 w-2 bg-symbol', className)} />
    case 'notRecorded':
      return <span aria-hidden className={clsx(base, 'h-2.5 w-2.5 rounded-full border border-dashed border-muted', className)} />
    case 'neutral':
      return <span aria-hidden className={clsx(base, 'h-2 w-2 rounded-full bg-muted', className)} />
  }
}

export interface VerdictMarkProps {
  kind: VerdictKind
  /** The visible word beside the mark; required so color never stands alone. */
  label: ReactNode
  className?: string
}

/** Mark + word, the only way chromatic verdicts appear in the product. */
export function VerdictMark({ kind, label, className }: VerdictMarkProps) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 text-ink', className)}>
      <VerdictGlyph kind={kind} />
      {VERDICT_SR[kind] !== '' && <span className="sr-only">{VERDICT_SR[kind]} </span>}
      <span className="min-w-0">{label}</span>
    </span>
  )
}

/** Tone -> verdict restyle for the legacy Badge API. */
const badgeTone: Record<Tone, { wrap: string; glyph: VerdictKind | null; sr: string }> = {
  blue: { wrap: 'bg-symbol-20 text-symbol', glyph: null, sr: '' },
  indigo: { wrap: 'bg-symbol-20 text-symbol', glyph: null, sr: '' },
  green: { wrap: 'border border-hairline text-ink', glyph: null, sr: '' },
  amber: { wrap: 'border border-hairline text-ink', glyph: 'watch', sr: 'Warning: ' },
  red: { wrap: 'border border-hairline text-ink', glyph: 'action', sr: 'Alert: ' },
  slate: { wrap: 'border border-hairline text-ink2', glyph: null, sr: '' },
}

export interface BadgeProps {
  tone?: Tone
  className?: string
  title?: string
  children: ReactNode
}

export function Badge({ tone = 'slate', className, title, children }: BadgeProps) {
  const t = badgeTone[tone]
  return (
    <span
      title={title}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-display text-[12px] font-semibold uppercase tracking-[0.07em]',
        t.wrap,
        className,
      )}
    >
      {t.glyph !== null && <VerdictGlyph kind={t.glyph} />}
      {t.sr !== '' && <span className="sr-only">{t.sr}</span>}
      {children}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Figures and sparklines
// ---------------------------------------------------------------------------

/**
 * A small info affordance beside a label. Click (or focus + Enter) opens a
 * plain-language tooltip explaining what a number means or how a term is
 * defined. Click-toggle (not hover-only) so it also works on touch, and the
 * content resets the uppercase/tracked kicker styling to readable prose.
 */
// Tooltip is rendered in a portal to the document body (not as a child of the
// trigger) so it can never be clipped by an `overflow-hidden` ancestor: the
// masthead panel, collapsible sections, and modals all clip their overflow to
// keep rounded corners clean, which would otherwise cut off a popover that
// spills past the container edge. Positioned `fixed` from the trigger's rect
// and clamped to the viewport so it also stays fully on screen near an edge.
const INFODOT_TIP_W = 240

interface InfoDotTipPos {
  left: number
  top?: number
  bottom?: number
}

/**
 * Exactly ONE InfoDot tooltip is open at a time, tracked here the way `modalStack`
 * below tracks open modals. Outside-dismissal used to be `mousedown`-only, and
 * keyboard activation (focus, then Enter) fires `click` with no `mousedown`, so
 * opening a second tooltip from the keyboard left the first one open: two
 * tooltips, both aria-expanded, and one Escape press each to clear them, because
 * the Escape handler below deliberately consumes the event for a single layer.
 * The slot holder is evicted by whoever opens next, whatever opened it.
 */
let openInfoDot: (() => void) | null = null

export function InfoDot({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<InfoDotTipPos | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const tipRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    // Claim the single-open slot and close whichever tooltip held it.
    const release = () => setOpen(false)
    const previous = openInfoDot
    openInfoDot = release
    if (previous) previous()
    const place = () => {
      const b = btnRef.current?.getBoundingClientRect()
      if (!b) return
      const margin = 8
      let left = b.left
      if (left + INFODOT_TIP_W + margin > window.innerWidth) {
        left = window.innerWidth - INFODOT_TIP_W - margin
      }
      if (left < margin) left = margin
      // Open below by default; flip above when there is little room beneath.
      const spaceBelow = window.innerHeight - b.bottom
      if (spaceBelow < 180) {
        setPos({ left, bottom: window.innerHeight - b.top + 6 })
      } else {
        setPos({ left, top: b.bottom + 6 })
      }
    }
    place()
    // Is the trigger still painted? Its rect can sit inside the viewport and
    // yet be clipped away by a scrolling ancestor (a modal body), so ask the
    // browser what is actually on top at the glyph's centre. The tooltip is
    // always offset 6px clear of the trigger, so it can never be its own hit.
    const triggerVisible = () => {
      const btn = btnRef.current
      if (!btn) return false
      const b = btn.getBoundingClientRect()
      if (b.bottom <= 0 || b.top >= window.innerHeight) return false
      if (b.right <= 0 || b.left >= window.innerWidth) return false
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
      return hit !== null && btn.contains(hit)
    }
    // Scroll REPOSITIONS rather than dismisses: InfoDot is now used inside
    // Modal, whose body is a scroll container, so closing on any capture-phase
    // scroll made a long tooltip impossible to read there. Only when the
    // trigger itself has scrolled out of sight is there nothing left to anchor
    // to, and then the tooltip goes with it.
    const follow = () => {
      if (!triggerVisible()) {
        setOpen(false)
        return
      }
      place()
    }
    const outside = (t: EventTarget | null) =>
      t instanceof Node && !btnRef.current?.contains(t) && !tipRef.current?.contains(t)
    const onDown = (e: MouseEvent) => {
      if (outside(e.target)) setOpen(false)
    }
    // The keyboard counterpart to `onDown`: a pointer user dismisses by pressing
    // somewhere else, a keyboard user dismisses by moving focus somewhere else.
    // Without this the tooltip outlived its own trigger's focus, which is how a
    // second one could be opened on top of it.
    const onFocusIn = (e: FocusEvent) => {
      if (outside(e.target)) setOpen(false)
    }
    // Escape belongs to the top-most transient layer. Modal listens for it on
    // `document` too, and its stopPropagation() cannot stop a sibling listener
    // bound to the same node, so one Escape would close the tooltip AND the
    // modal under it. Consuming the event on the CAPTURE phase (before it can
    // reach any bubble-phase handler) keeps the layers in order: the first
    // Escape closes the tooltip, a second closes the modal.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, true)
    return () => {
      if (openInfoDot === release) openInfoDot = null
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', follow)
      window.removeEventListener('scroll', follow, true)
    }
  }, [open])

  return (
    <span className="relative inline-flex align-middle">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-label={`About ${label}`}
        // The 44px tap target is an invisible pseudo-element centered on the
        // glyph, so the icon keeps its exact place in the label line.
        className="relative inline-flex items-center text-muted transition-colors after:absolute after:left-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:text-symbol focus-visible:text-symbol"
      >
        <Info className="h-4 w-4" aria-hidden />
      </button>
      {open && pos &&
        createPortal(
          <span
            ref={tipRef}
            role="tooltip"
            style={{ position: 'fixed', left: pos.left, top: pos.top, bottom: pos.bottom, width: INFODOT_TIP_W }}
            className="z-[200] rounded-lg border border-edge bg-paper p-3 text-sm font-normal normal-case leading-normal tracking-normal text-ink2 shadow-raised"
          >
            {children}
          </span>,
          document.body,
        )}
    </span>
  )
}

export interface FigureProps {
  /** The numeral, pre-formatted by the caller. */
  value: ReactNode
  /** Kicker label naming the number; renders in ink, never silver (D4). */
  label: ReactNode
  /** Optional denominator rendered small beside the value ("/100"). */
  outOf?: ReactNode
  /** Optional info tooltip content shown from an (i) beside the label. */
  info?: ReactNode
  labelPosition?: 'above' | 'below'
  /** Optional band word beside the numeral ("Good"). */
  band?: ReactNode
  /** Optional delta caption below the numeral ("+3 / 12 mo"). */
  delta?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const figureSize: Record<NonNullable<FigureProps['size']>, string> = {
  sm: 'text-[34px]',
  md: 'text-[40px]',
  lg: 'text-[54px]',
}

const outOfSize: Record<NonNullable<FigureProps['size']>, string> = {
  sm: 'text-[16px]',
  md: 'text-[19px]',
  lg: 'text-[24px]',
}

/** The big quiet numeral: Rajdhani, tabular, hierarchy from size not color. */
export function Figure({
  value,
  label,
  outOf,
  info,
  labelPosition = 'below',
  band,
  delta,
  size = 'md',
  className,
}: FigureProps) {
  const kicker = (
    <div className="flex items-center gap-1.5">
      <span className="kicker text-ink">{label}</span>
      {info !== undefined && <InfoDot label={typeof label === 'string' ? label : 'this figure'}>{info}</InfoDot>}
    </div>
  )
  return (
    <div className={className}>
      {labelPosition === 'above' && <div className="mb-1.5">{kicker}</div>}
      <div className="flex flex-wrap items-baseline gap-x-2">
        <div className={clsx('tnum font-display font-medium leading-none tracking-tight text-ink', figureSize[size])}>
          {value}
        </div>
        {outOf !== undefined && (
          <div className={clsx('tnum font-display font-medium leading-none text-ink2', outOfSize[size])}>
            /{outOf}
          </div>
        )}
        {band !== undefined && (
          <div className="ml-1 font-display text-[16px] font-semibold text-ink">{band}</div>
        )}
      </div>
      {delta !== undefined && <div className="tnum mt-1 text-[13px] text-ink2">{delta}</div>}
      {labelPosition === 'below' && <div className="mt-2">{kicker}</div>}
    </div>
  )
}

export interface SparklineProps {
  data: readonly number[]
  width?: number
  height?: number
  /** Accessible description; omit to mark the graphic decorative. */
  label?: string
  className?: string
}

/**
 * The one data graphic this direction permits: an ink line over a hairline
 * baseline with an endpoint dot. No fills, no color.
 */
export function Sparkline({ data, width = 120, height = 40, label, className }: SparklineProps) {
  const last = data.length > 0 ? data[data.length - 1] : undefined
  if (data.length === 0 || last === undefined) return null
  const pad = 3
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min
  const x = (i: number) =>
    data.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (data.length - 1)
  const y = (v: number) =>
    span === 0 ? height / 2 : height - pad - ((v - min) * (height - pad * 2)) / span
  const points = data.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={label !== undefined ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
      className={className}
    >
      <line x1={0} y1={height - 0.5} x2={width} y2={height - 0.5} stroke="var(--hairline)" strokeWidth={1} />
      {data.length > 1 && (
        <polyline
          points={points}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      <circle cx={x(data.length - 1)} cy={y(last)} r={2.5} fill="var(--ink)" />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Findings (the Needs Attention grammar)
// ---------------------------------------------------------------------------

export type FindingCategory = 'action' | 'watch' | 'plan'

const findingChip: Record<FindingCategory, { word: string; className: string }> = {
  action: { word: 'Action', className: 'text-scarlet' },
  watch: { word: 'Watch', className: 'text-ink' },
  plan: { word: 'Plan', className: 'text-symbol' },
}

/**
 * The category chip (glyph + word) at the head of a finding: fixed-width so a
 * column of findings aligns. Shared by FindingRow and the Respond modal so both
 * carry identical verdict styling. Aria-hidden glyph is paired with a word.
 */
export function FindingChip({ category, className }: { category: FindingCategory; className?: string }) {
  const chip = findingChip[category]
  return (
    <span
      className={clsx(
        'inline-flex w-[5.25rem] shrink-0 items-baseline gap-1.5 font-display text-[13px] font-semibold uppercase tracking-[0.06em]',
        chip.className,
        className,
      )}
    >
      <VerdictGlyph kind={category} />
      <span className="sr-only">{VERDICT_SR[category]} </span>
      {chip.word}
    </span>
  )
}

export interface FindingRowProps {
  category: FindingCategory
  /** Optional rank index rendered before the chip. */
  index?: number
  /** One sentence: one verdict, one cause. */
  children: ReactNode
  /** Right-aligned action link; the caller supplies its own Link or anchor. */
  action?: ReactNode
  /**
   * Full-width block below the row (a row-expander): the caller uses it for an
   * inline reason editor. It wraps onto its own line under the sentence.
   */
  footer?: ReactNode
}

export function FindingRow({ category, index, children, action, footer }: FindingRowProps) {
  return (
    <li className="border-b border-hairline py-3.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2 sm:flex-nowrap">
        {index !== undefined && (
          <span className="tnum w-5 shrink-0 text-right text-xs text-muted" aria-hidden>
            {index}
          </span>
        )}
        <FindingChip category={category} />
        <span className="min-w-0 flex-1 text-base text-ink max-sm:basis-full">{children}</span>
        {/* Below sm the action drops onto its own full-width line: sharing the
            row with the sentence starved the finding text to a word per line. */}
        {action !== undefined && (
          <span className="basis-full shrink-0 whitespace-nowrap text-sm sm:basis-auto sm:ml-auto">
            {action}
          </span>
        )}
      </div>
      {/* Full-width row-expander (the inline reason editor) below the sentence,
          outside the nowrap flex row so it never squeezes the finding text. */}
      {footer !== undefined && <div className="mt-3 sm:pl-[6.5rem]">{footer}</div>}
    </li>
  )
}

export interface FindingsListProps {
  children?: ReactNode
  /** Calm empty state: neutral ink, no color; the absence is the design. */
  empty?: ReactNode
  className?: string
}

export function FindingsList({ children, empty = 'No open findings.', className }: FindingsListProps) {
  if (Children.toArray(children).length === 0) {
    return <p className={clsx('border-t border-hairline py-4 text-base text-ink2', className)}>{empty}</p>
  }
  return <ol className={clsx('list-none border-t border-hairline', className)}>{children}</ol>
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  /** Render as <section> when the block is a labelled landmark. */
  as?: 'div' | 'section'
  padded?: boolean
}

/**
 * The base surface of the redesign: a white panel raised off the canvas with
 * a soft shadow and a rounded edge. Every page block that used to float as a
 * bare hairline-divided section now lives inside one of these, which is what
 * gives the page structure and depth instead of an undifferentiated white
 * field. Card composes on top of it for titled surfaces.
 */
export function Panel({ as = 'div', padded = true, className, children, ...rest }: PanelProps) {
  const Tag = as
  return (
    <Tag
      className={clsx(
        'rounded-lg border border-edge bg-paper shadow-panel',
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  )
}

export interface PanelHeaderProps {
  title: ReactNode
  /** Heading level; pair with `id` when the surface is aria-labelledby it. */
  as?: 'h2' | 'h3' | 'h4'
  id?: string
  actions?: ReactNode
  className?: string
}

/**
 * The one section-header treatment for a panel title: tinted strip, Symbol
 * Blue tick, Rajdhani title. Card and Modal render it, and any surface that
 * cannot use Card (a landmark <section>, a Panel with flush edges) composes it
 * directly so peer sections read as peers. The bare small-caps `kicker` stays
 * what it was: a sub-label INSIDE a panel, never a panel title.
 */
export function PanelHeader({ title, as: Tag = 'h3', id, actions, className }: PanelHeaderProps) {
  return (
    <div
      className={clsx(
        'flex items-center justify-between gap-3 border-b border-headerBorder bg-headerTint px-5 py-4',
        className,
      )}
    >
      <Tag id={id} className="flex items-center gap-2.5 font-display text-lg font-semibold text-ink">

        {title}
      </Tag>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode
  /** Heading level of the title: h3 by default, h2 when the card sits directly under the page h1. */
  titleAs?: PanelHeaderProps['as']
  actions?: ReactNode
  padded?: boolean
}

/** Titled panel surface: same elevation as Panel, with a header strip. */
export function Card({ title, titleAs, actions, padded = true, className, children, ...rest }: CardProps) {
  return (
    <div className={clsx('rounded-lg border border-edge bg-paper shadow-panel', className)} {...rest}>
      {(title !== undefined || actions !== undefined) && (
        <PanelHeader title={title} as={titleAs} actions={actions} className="rounded-t-xl" />
      )}
      <div className={clsx(padded && 'p-5')}>{children}</div>
    </div>
  )
}

export interface StatTileProps {
  label: ReactNode
  value: ReactNode
  icon?: LucideIcon
  /** Accepted for API compatibility; tiles are quiet now, category is never a color. */
  accent?: Tone
  sublabel?: ReactNode
  onClick?: () => void
}

export function StatTile({ label, value, icon: Icon, sublabel, onClick }: StatTileProps) {
  const body = (
    <>
      {Icon && (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-symbol-20 text-symbol">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
      )}
      <div className="min-w-0">
        <div className="kicker truncate text-ink">{label}</div>
        <div className="tnum font-display text-[28px] font-medium leading-tight text-ink">{value}</div>
        {sublabel && <div className="truncate text-xs text-ink2">{sublabel}</div>}
      </div>
    </>
  )
  const base = 'flex w-full items-center gap-3 rounded-xl border border-edge bg-paper p-5 shadow-panel'
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={clsx(base, 'text-left transition-shadow hover:shadow-raised')}
      >
        {body}
      </button>
    )
  }
  return <div className={base}>{body}</div>
}

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2', className)} role="status">
      <span
        aria-hidden
        className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-symbol border-t-transparent"
      />
      {label ? <span className="text-sm text-ink2">{label}</span> : <span className="sr-only">Loading</span>}
    </span>
  )
}

export interface EmptyStateProps {
  icon?: LucideIcon
  title: ReactNode
  message?: ReactNode
  /**
   * Always give operators something concrete to act on: which query ran,
   * which filter excluded everything, how old the data is. v1's first
   * external deployment failed with a blank dashboard and nothing to
   * diagnose it with (03-Repositories/readiness-hub.md, Lunsford, 2026-02).
   */
  diagnostic?: ReactNode
  action?: ReactNode
}

export function EmptyState({ icon: Icon = Inbox, title, message, diagnostic, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-edge bg-paper px-6 py-9 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sunken">
        <Icon className="h-6 w-6 text-ink2" aria-hidden />
      </div>
      <div className="font-display text-base font-semibold text-ink">{title}</div>
      {message && <div className="max-w-md text-sm text-ink2">{message}</div>}
      {diagnostic && (
        <details className="mt-2 max-w-full text-left text-xs text-ink2">
          <summary className="min-h-11 cursor-pointer py-3 text-center font-medium text-symbol">Technical details</summary>
          <div className="max-w-lg break-words rounded-md bg-sunken px-3 py-2 font-mono">{diagnostic}</div>
        </details>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export interface ModalProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** Stable context beneath the title, outside the scrolling evidence. */
  description?: ReactNode
  navigation?: ReactNode
  size?: 'md' | 'lg' | 'xl'
  /** Raise above another open modal (e.g. a detail modal over the profile). */
  elevated?: boolean
}

const modalSize: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Open modals form a LIFO stack so keyboard handling routes to the TOP-MOST
 * modal only. Both a modal and an elevated modal over it attach a document
 * keydown listener; without this gate, one Escape closes both. Tab is gated the
 * same way so the focus trap never fights across two open layers.
 */
const modalStack: symbol[] = []
let modalBodyLocks = 0
let originalBodyOverflow = ''

export function Modal({ open, onClose, title, children, footer, description, navigation, size = 'md', elevated = false }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    if (!open) return
    if (modalBodyLocks++ === 0) {
      originalBodyOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    return () => {
      if (--modalBodyLocks === 0) document.body.style.overflow = originalBodyOverflow
    }
  }, [open])

  // Focus lifecycle, keyed on `open` alone so a re-render (onClose is usually a
  // fresh closure) never re-steals focus or restores it mid-flow: the panel
  // takes focus once on open, and the element that opened the modal gets it
  // back on close, the way UnitSelector already returns focus to its trigger.
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    panelRef.current?.focus()
    return () => {
      if (opener !== null && opener.isConnected) opener.focus()
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const token = Symbol('modal')
    modalStack.push(token)
    const panel = panelRef.current
    const onKey = (e: KeyboardEvent) => {
      // Only the top-most open modal responds to keys.
      if (modalStack[modalStack.length - 1] !== token) return
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const focusables = panel.querySelectorAll<HTMLElement>(FOCUSABLE)
      if (focusables.length === 0) {
        e.preventDefault()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (!first || !last) return
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const idx = modalStack.indexOf(token)
      if (idx !== -1) modalStack.splice(idx, 1)
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className={clsx('fixed inset-0 flex items-center justify-center p-3 sm:p-6', elevated ? 'z-[110]' : 'z-[100]')}>
      <div className="absolute inset-0 bg-ink opacity-[0.55]" aria-hidden onMouseDown={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description !== undefined ? descriptionId : undefined}
        tabIndex={-1}
        className={clsx(
          'relative flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-xl border border-edge bg-paper shadow-raised outline-none sm:max-h-[90dvh]',
          modalSize[size],
        )}
      >
        <div className="shrink-0 border-b border-hairline px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 self-center">
              <h2 id={titleId} className="font-display text-2xl font-semibold leading-tight text-ink">{title}</h2>
              {description !== undefined && <div id={descriptionId} className="mt-1 text-sm text-ink2">{description}</div>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-hairline text-ink2 hover:bg-sunken hover:text-ink">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
        {navigation && <div className="shrink-0 border-b border-hairline bg-paper px-4 sm:px-6">{navigation}</div>}
        <div className="min-h-0 overflow-y-auto overscroll-contain bg-paper px-5 py-5 sm:px-6 sm:py-6">{children}</div>
        {footer && <div className="shrink-0 border-t border-headerBorder bg-headerTint px-5 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Buttons and link-buttons (the one control system)
// ---------------------------------------------------------------------------

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

// No focus-visible reset here: the base-layer Symbol Blue ring (index.css) is
// the product's one keyboard focus indicator and a utility-layer outline-none
// would silently override it on every control in the kit.
const BUTTON_BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-md font-semibold transition-colors disabled:opacity-50'

// Below lg a control is a thumb target before it is a label: the compact size
// keeps its dense desktop metrics but never falls under the 44px touch floor.
// The breakpoint is `max-lg`, matching Layout's header controls and FilterMenu:
// one rule, applied on every layout that ships the hamburger, so a tablet is
// treated as the touch device it is instead of clearing the floor only on
// phones. (`md`/`lg` never carried a floor at any width and still do not; that
// is a kit-wide call, not one to make inside a breakpoint fix.)
const buttonSizeClass: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs max-lg:min-h-11',
  md: 'min-h-11 px-3 py-2 text-sm',
  lg: 'min-h-11 px-4 py-2.5 text-sm',
}

/*
 * One control language for the whole product (owner ask, design revision
 * 2026-08-30). Primary is reserved for true form/submit CTAs. Secondary is the
 * quiet cancel/refresh control. Outline is the clickable nav/action look:
 * white fill, Symbol-Blue border, blue text, a GENTLE tint on hover (never a
 * solid-blue flip). Danger is the destructive outline. Genuine inline text
 * links stay plain 'text-symbol hover:underline' and never route through here.
 */
const buttonVariantClass: Record<ButtonVariant, string> = {
  primary: 'bg-symbol text-paper hover:brightness-90',
  secondary: 'border border-hairline bg-paper font-medium text-ink hover:border-muted',
  outline: 'border border-symbol bg-paper text-symbol hover:bg-symbol-20',
  danger: 'border border-scarlet bg-paper font-medium text-scarlet hover:bg-scarlet-20',
}

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return clsx(BUTTON_BASE, buttonVariantClass[variant], buttonSizeClass[size])
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

/** A real <button>; defaults to type="button" and the primary variant. */
export function Button({ variant = 'primary', size = 'md', type, className, ...rest }: ButtonProps) {
  return (
    <button type={type ?? 'button'} className={clsx(buttonClass(variant, size), className)} {...rest} />
  )
}

export interface LinkButtonProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** react-router destination; renders a <Link>. */
  to?: LinkProps['to']
  /** Plain anchor destination; renders an <a>. */
  href?: string
}

/**
 * A link that wears a button. Renders a react-router <Link> when `to` is given,
 * otherwise a plain <a>. Defaults to the outline variant (the nav/action look).
 */
export function LinkButton({
  variant = 'outline',
  size = 'md',
  to,
  href,
  className,
  children,
  ...rest
}: LinkButtonProps) {
  const cls = clsx(buttonClass(variant, size), className)
  if (to !== undefined) {
    return (
      <Link to={to} className={cls} {...rest}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className={cls} {...rest}>
      {children}
    </a>
  )
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

export interface FilterOption {
  value: string
  label?: string
  count?: number
}

export interface FilterMenuProps {
  label: string
  options: readonly FilterOption[]
  selected: readonly string[]
  onChange: (values: string[]) => void
  searchable?: boolean
}

export function FilterMenu({ label, options, selected, onChange, searchable }: FilterMenuProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const showSearch = searchable ?? options.length > 8

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && e.target instanceof Node && !rootRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Closing on Escape hands focus back to the trigger instead of dropping
      // it on <body> (WCAG 2.4.3), the same return Modal and UnitSelector do.
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(o => (o.label ?? o.value).toLowerCase().includes(q))
  }, [options, query])

  const selectedSet = useMemo(() => new Set(selected), [selected])
  const toggle = (value: string) => {
    if (selectedSet.has(value)) onChange(selected.filter(v => v !== value))
    else onChange([...selected, value])
  }

  // Up/Down walks the options, the movement a menu role promises; Tab still
  // steps through the sheet's search and Done controls as before.
  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]'),
    )
    if (items.length === 0) return
    e.preventDefault()
    const at = items.findIndex(el => el === document.activeElement)
    const next =
      e.key === 'ArrowDown'
        ? (at + 1) % items.length
        : (at <= 0 ? items.length : at) - 1
    items[next]?.focus()
  }

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={clsx(
          // Same touch floor as the kit's compact Button (`max-lg:min-h-11`) and
          // Layout's header controls: on any touch layout this trigger is the
          // only way into the category filter, so it cannot sit at its 36.4px
          // desktop metrics. `max-lg`, not `max-sm`, because the hamburger ships
          // all the way to 1024px; at 640px the account button beside it was
          // 44px while this one measured 36.4px.
          'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors max-lg:min-h-11',
          selected.length > 0
            ? 'border-symbol text-symbol'
            : 'border-hairline bg-paper text-ink hover:border-muted',
        )}
      >
        {label}
        {selected.length > 0 && (
          <span className="tnum rounded bg-symbol px-1.5 text-xs font-semibold text-paper">
            {selected.length}
          </span>
        )}
        <ChevronDown className="h-4 w-4 text-muted" aria-hidden />
      </button>
      {/* Below md the popover becomes a bottom sheet (the thumb-reach
          contract): fixed to the viewport bottom with a Done control. */}
      {open && (
        <div className="absolute left-0 z-50 mt-1 w-64 rounded-lg border border-edge bg-paper p-2 shadow-raised max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:mt-0 max-md:flex max-md:max-h-[80vh] max-md:w-auto max-md:flex-col max-md:overflow-auto max-md:rounded-b-none max-md:rounded-t-lg max-md:border-x-0 max-md:border-b-0 max-md:border-t max-md:p-3 max-md:shadow-xl">
          {showSearch && (
            <div className="relative mb-2">
              <Search className="absolute left-2 top-2 h-4 w-4 text-muted" aria-hidden />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search..."
                aria-label={`Search ${label.toLowerCase()}`}
                className="w-full rounded-md border border-hairline py-1.5 pl-7 pr-2 text-sm focus:border-symbol focus:outline-none"
              />
            </div>
          )}
          <div
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKey}
            className="max-h-64 overflow-y-auto max-md:max-h-none max-md:min-h-0 max-md:flex-1"
          >
            {visible.length === 0 && (
              <div className="px-2 py-3 text-center text-xs text-ink2">No matches</div>
            )}
            {visible.map(opt => {
              const checked = selectedSet.has(opt.value)
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  onClick={() => toggle(opt.value)}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-gray20 max-lg:min-h-11"
                >
                  <span
                    className={clsx(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                      checked ? 'border-symbol bg-symbol' : 'border-muted bg-paper',
                    )}
                  >
                    {checked && <Check className="h-3 w-3 text-paper" aria-hidden />}
                  </span>
                  <span className="flex-1 truncate text-ink">{opt.label ?? opt.value}</span>
                  {opt.count !== undefined && (
                    <span className="tnum text-xs text-ink2">{opt.count}</span>
                  )}
                </button>
              )
            })}
          </div>
          {selected.length > 0 && (
            <div className="mt-1 border-t border-hairline pt-1">
              <button
                type="button"
                onClick={() => onChange([])}
                className="flex w-full items-center rounded px-2 py-1 text-left text-xs font-semibold text-symbol hover:bg-gray20 max-lg:min-h-11"
              >
                Clear selection
              </button>
            </div>
          )}
          <div className="mt-2 shrink-0 border-t border-hairline pt-2 md:hidden">
            <button
              type="button"
              onClick={() => setOpen(false)}
              data-testid="filter-menu-done"
              // Sheet-only control (the wrapper is `md:hidden`), so it exists
              // only on touch layouts and takes the 44px floor unconditionally.
              className="min-h-11 w-full rounded-md bg-symbol px-3 py-2 text-sm font-semibold text-paper hover:brightness-90"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export interface ExpandCollapseAllControlProps {
  onExpandAll: () => void
  onCollapseAll: () => void
  disabled?: boolean
  className?: string
}

/**
 * The one "open or close everything on this page" affordance: a quiet pair of
 * text controls, sentence case, always both actions (no guessing which way a
 * single toggle will go). Every surface with collapsible content consumes this
 * one drawing; components/Section.tsx wires it to its Section pub/sub, other
 * pages pass their own handlers.
 */
export function ExpandCollapseAllControl({
  onExpandAll,
  onCollapseAll,
  disabled = false,
  className,
}: ExpandCollapseAllControlProps) {
  const item = 'font-medium text-symbol hover:underline disabled:opacity-50 disabled:no-underline'
  return (
    <span className={clsx('inline-flex items-center gap-2 text-sm', className)}>
      <button type="button" onClick={onExpandAll} disabled={disabled} className={item}>
        Expand all
      </button>
      <span aria-hidden className="text-muted">
        /
      </span>
      <button type="button" onClick={onCollapseAll} disabled={disabled} className={item}>
        Collapse all
      </button>
    </span>
  )
}

// ---------------------------------------------------------------------------
// Data table
// ---------------------------------------------------------------------------

export interface Column<T> {
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
  /** Present = sortable. null sorts last in either direction. */
  sortValue?: (row: T) => string | number | Date | null
  align?: 'left' | 'right' | 'center'
  /** Numeric column: tabular numerals, right-aligned unless align says otherwise. */
  numeric?: boolean
  headerClassName?: string
  cellClassName?: string
}

export interface SortState {
  key: string
  dir: 'asc' | 'desc'
}

export interface DataTableProps<T> {
  columns: readonly Column<T>[]
  /** Inline evidence can omit the outer panel without losing table scrolling. */
  variant?: 'panel' | 'plain'
  rows: readonly T[]
  rowKey: (row: T) => string | number
  onRowClick?: (row: T) => void
  /**
   * Accessible name for the row's open control when the first cell's own text
   * is not enough ("Open profile for Doe, Jane"). Omit and the name is read
   * from that cell's content.
   */
  rowLabel?: (row: T) => string
  initialSort?: SortState
  /** Scroll container height; the header stays stuck within it. */
  maxHeight?: string
  empty?: ReactNode
  /**
   * Mobile card renderer (the below-768px roster contract): when provided,
   * the table renders only from md up and each row renders as a hairline
   * card below it. Rows keep onRowClick tap-through.
   */
  mobileCard?: (row: T) => ReactNode
}

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' } as const

export function DataTable<T>({
  variant = 'panel',
  columns,
  rows,
  rowKey,
  onRowClick,
  rowLabel,
  initialSort,
  maxHeight,
  empty,
  mobileCard,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState | null>(initialSort ?? null)

  const sorted = useMemo(() => {
    if (!sort) return rows
    const col = columns.find(c => c.key === sort.key)
    const sv = col?.sortValue
    if (!sv) return rows
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = sv(a)
      const vb = sv(b)
      if (va === null && vb === null) return 0
      if (va === null) return 1
      if (vb === null) return -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir
      if (va instanceof Date && vb instanceof Date) return (va.getTime() - vb.getTime()) * dir
      return String(va).localeCompare(String(vb)) * dir
    })
  }, [rows, sort, columns])

  const onHeaderClick = (col: Column<T>) => {
    if (!col.sortValue) return
    setSort(prev =>
      prev?.key === col.key
        ? { key: col.key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key: col.key, dir: 'asc' },
    )
  }

  if (rows.length === 0 && empty !== undefined) return <>{empty}</>

  const colAlign = (col: Column<T>) => alignClass[col.align ?? (col.numeric ? 'right' : 'left')]

  const table = (
    <div
      className={clsx(
        'relative overflow-auto bg-paper',
        variant === 'panel' ? 'rounded-lg border border-edge shadow-panel' : 'border-y border-hairline',
        mobileCard && 'hidden md:block',
      )}
      style={maxHeight ? { maxHeight } : undefined}
    >
      <table className="w-full border-collapse bg-paper text-sm">
        <thead className="sticky top-0 z-10 bg-sunken">
          <tr>
            {columns.map(col => (
              <th
                key={col.key}
                scope="col"
                aria-sort={
                  sort?.key === col.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
                }
                className={clsx(
                  'kicker border-b border-headerBorder px-3 py-2.5 text-ink2',
                  colAlign(col),
                  col.headerClassName,
                )}
              >
                {col.sortValue ? (
                  <button
                    type="button"
                    onClick={() => onHeaderClick(col)}
                    className="inline-flex items-center gap-1 hover:text-ink"
                  >
                    {col.header}
                    {sort?.key === col.key ? (
                      sort.dir === 'asc' ? (
                        <ArrowUp className="h-3 w-3" aria-hidden />
                      ) : (
                        <ArrowDown className="h-3 w-3" aria-hidden />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 text-muted" aria-hidden />
                    )}
                  </button>
                ) : (
                  col.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map(row => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={clsx(
                'border-b border-hairline last:border-b-0',
                onRowClick && 'cursor-pointer hover:bg-sunken focus-within:bg-sunken',
              )}
            >
              {columns.map((col, i) => (
                <td
                  key={col.key}
                  className={clsx(
                    'px-3 py-2 text-ink',
                    col.numeric && 'tnum',
                    colAlign(col),
                    col.cellClassName,
                  )}
                >
                  {/* The row's drill-down is a real button in the first cell, so
                      it is reachable by Tab and fires on Enter/Space, while the
                      table keeps its row/cell semantics for screen readers. */}
                  {onRowClick && i === 0 ? (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation()
                        onRowClick(row)
                      }}
                      aria-label={rowLabel ? rowLabel(row) : undefined}
                      className={clsx('block w-full rounded-sm', colAlign(col))}
                    >
                      {col.render(row)}
                    </button>
                  ) : (
                    col.render(row)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  if (!mobileCard) return table

  return (
    <>
      {table}
      <div className="space-y-2 md:hidden">
        {sorted.map(row =>
          onRowClick ? (
            <button
              key={rowKey(row)}
              type="button"
              onClick={() => onRowClick(row)}
              className="block w-full rounded-lg border border-edge bg-paper p-4 text-left transition-colors hover:bg-sunken"
            >
              {mobileCard(row)}
            </button>
          ) : (
            <div key={rowKey(row)} className="rounded-xl border border-edge bg-paper p-4 shadow-panel">
              {mobileCard(row)}
            </div>
          ),
        )}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Tabs, banners, progress, page header
// ---------------------------------------------------------------------------

export interface TabDef {
  id: string
  label: ReactNode
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: readonly TabDef[]
  active: string
  onChange: (id: string) => void
}) {
  return (
    <div role="tablist" className="flex max-w-full gap-1 overflow-x-auto border-b border-hairline">
      {tabs.map(tab => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === active}
          onClick={() => onChange(tab.id)}
          className={clsx(
            'whitespace-nowrap px-3 py-2 font-display text-sm transition-colors',
            tab.id === active
              ? 'font-semibold text-symbol shadow-[inset_0_-2px_0_var(--cap-symbol-blue)]'
              : 'font-medium text-ink hover:shadow-[inset_0_-2px_0_var(--hairline)]',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

export type BannerKind = 'info' | 'warn' | 'error'

const bannerStyle: Record<BannerKind, { wrap: string; glyph: ReactNode; sr: string }> = {
  info: {
    wrap: 'border-hairline bg-paper',
    glyph: <Info className="h-4 w-4 shrink-0 text-symbol" aria-hidden />,
    sr: '',
  },
  warn: {
    wrap: 'border-hairline bg-afyellow-20',
    glyph: <VerdictGlyph kind="watch" />,
    sr: 'Warning: ',
  },
  error: {
    wrap: 'border-scarlet bg-paper',
    glyph: <XCircle className="h-4 w-4 shrink-0 text-scarlet" aria-hidden />,
    sr: 'Alert: ',
  },
}

export function Banner({
  kind,
  children,
  action,
  className,
}: {
  kind: BannerKind
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  const s = bannerStyle[kind]
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={clsx('flex items-center gap-3 rounded-md border px-3 py-2 text-sm text-ink', s.wrap, className)}
    >
      {s.glyph}
      {s.sr !== '' && <span className="sr-only">{s.sr}</span>}
      <div className="flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

/*
 * Every bar is either named or hidden. A bare role="progressbar" with no
 * accessible name fails WCAG 1.1.1 / 4.1.2 (axe aria-progressbar-name) and
 * announces as an anonymous percentage. Three shapes cover every call site:
 * `label` draws a visible caption and the bar is aria-labelledby it; `name`
 * gives a caption-less bar an accessible name ("Next achievement requirements
 * progress"); `decorative` hides the whole bar when the prose beside it
 * already states the figure ("1 of 3 requirements met", "3 of 8 required
 * tasks"), so a screen reader hears the sentence once instead of the sentence
 * plus a bare "33%".
 */
export function ProgressBar({
  value,
  max = 100,
  label,
  name,
  decorative = false,
  className,
}: {
  value: number
  max?: number
  /** Accepted for API compatibility; the fill is always Symbol Blue on gray. */
  accent?: Tone
  /** Visible caption; renders the figure again as a right-aligned percentage and names the bar. */
  label?: ReactNode
  /** Accessible name for a bar with no visible caption. Ignored when `label` is set. */
  name?: string
  /** The figure is already stated in adjacent text: hide the bar from assistive tech. */
  decorative?: boolean
  className?: string
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  const labelId = useId()
  const hasLabel = Boolean(label)
  return (
    <div className={className} aria-hidden={decorative || undefined}>
      {hasLabel && (
        <div className="mb-1 flex items-center justify-between text-xs text-ink2">
          <span id={labelId}>{label}</span>
          <span className="tnum font-semibold">{Math.round(pct)}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-labelledby={hasLabel ? labelId : undefined}
        aria-label={!hasLabel && !decorative && name !== undefined ? name : undefined}
        className="h-2 w-full overflow-hidden rounded-full bg-gray20"
      >
        <div className="h-full rounded-full bg-symbol" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="rh-page-title">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink2">{subtitle}</p>}
      </div>
      {/* `min-w-0`: without it this wrapper keeps its content's intrinsic width,
          and an actions slot wider than the phone (Admin's 529px tablist) drags
          the whole page into horizontal scroll. Worse, the tablist's own
          `max-w-full` then resolves against 529px, so its `overflow-x-auto`
          never engages and the off-screen tabs are unreachable. With the floor
          at zero the wrapper shrinks to the line (358px at a 390 viewport) and
          the tablist scrolls inside it. */}
      {actions && <div className="flex min-w-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
