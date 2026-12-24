import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import type { Meta } from '../api/client'
import { formatExtractDateTime, formatExtractDay, formatStampDateTime } from './dates'
import { ingestScheduleLabel } from './ingestSchedule'
import { VerdictGlyph } from './ui'

/*
 * The data-age chip (V2-DESIGN-PLAN.md D10), a three-step ladder so red is
 * never the default:
 *   neutral - muted dot, "As of Aug 28" in ink2. Provenance, not alarm.
 *   aging   - the ingest is older than the server's staleness threshold:
 *             AF Yellow WATCH glyph plus the visible word "aging".
 *   failed  - the last ingest run failed: scarlet, "Ingest failed".
 * Age is measured from lastIngestAt (when the pipeline last ran), never from
 * downloadDate: CAPWATCH generates extracts on its own clock, and an extract
 * a day older than the ingest that loaded it is normal, not a stall.
 * Every date here comes from components/dates.ts, which is what makes the
 * three popover rows agree: the extract date renders on the UTC calendar so
 * the day shown matches the day the extract carries, the run facts render on
 * the viewer's clock, and both use the one month-first voice. This chip used
 * to carry its own stamp formatter, so "Extract date" printed a day-first
 * en-GB date one row above a month-first "Last ingest".
 */

/** Fallback threshold until the server serves staleAfterHours (26h = one daily cycle plus slack). */
export const DEFAULT_STALE_AFTER_HOURS = 26

/**
 * The meta facts the ladder reads, structurally typed so the chip works
 * against MetaResponse both with and without the run-status fields.
 */
export interface ChipMeta {
  downloadDate: string | null
  lastIngestAt: string | null
  lastRunStatus?: 'succeeded' | 'failed' | null
  staleAfterHours?: number
}

export type ChipState = 'neutral' | 'aging' | 'failed'

/** The D10 ladder: failed > aging > neutral. Pure; exported for tests. */
export function chipStateOf(meta: ChipMeta, nowMs: number): ChipState {
  if (meta.lastRunStatus === 'failed') return 'failed'
  if (meta.lastIngestAt !== null) {
    const ingested = new Date(meta.lastIngestAt).getTime()
    if (!Number.isNaN(ingested)) {
      const hours = (nowMs - ingested) / 3_600_000
      if (hours > (meta.staleAfterHours ?? DEFAULT_STALE_AFTER_HOURS)) return 'aging'
    }
  }
  return 'neutral'
}

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-hairline py-2 text-[13px] last:border-b-0">
      <span className="shrink-0 text-ink">{label}</span>
      <span className="tnum text-right text-ink">{value}</span>
    </div>
  )
}

export interface AsOfChipProps {
  meta: Meta | undefined
  pending: boolean
  nowMs: number
  /** Dot-only trigger for the below-lg bar; the popover stays identical. */
  compact?: boolean
  className?: string
}

export default function AsOfChip({ meta, pending, nowMs, compact = false, className }: AsOfChipProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const [popoverRight, setPopoverRight] = useState(0)

  useLayoutEffect(() => {
    if (!open) return
    const position = () => {
      const root = rootRef.current
      if (!root) return
      const edge = root.getBoundingClientRect().right
      const width = Math.min(320, window.innerWidth - 32)
      // Prefer the trigger's right edge, but keep both edges inside the viewport.
      const target = Math.min(window.innerWidth - 16, Math.max(edge, width + 16))
      setPopoverRight(edge - target)
    }
    position()
    window.addEventListener('resize', position)
    return () => window.removeEventListener('resize', position)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && e.target instanceof Node && !rootRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (pending || meta === undefined) return null

  const chipMeta: ChipMeta = meta
  const state = chipStateOf(chipMeta, nowMs)
  const staleAfterHours = chipMeta.staleAfterHours ?? DEFAULT_STALE_AFTER_HOURS

  const asOf = meta.downloadDate !== null
    ? `As of ${formatExtractDay(meta.downloadDate)}`
    : meta.lastIngestAt ? 'Extract date unknown' : 'No data yet'
  const label = state === 'failed' ? 'Ingest failed' : state === 'aging' ? `${asOf} · aging` : asOf
  const sr =
    state === 'failed'
      ? 'Alert: the last data ingest failed. '
      : state === 'aging'
        ? 'Warning: data may be stale. '
        : ''

  const glyph =
    state === 'failed' ? (
      <VerdictGlyph kind="action" />
    ) : state === 'aging' ? (
      <VerdictGlyph kind="watch" />
    ) : (
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-muted" />
    )

  const popover = open && (
    <div
      role="dialog"
      aria-label="About the data"
      style={{ right: popoverRight }}
      className="absolute right-0 top-[calc(100%+8px)] z-50 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-hairline bg-paper p-4 shadow-lg"
    >
      <p className="kicker text-ink">About the data</p>
      <div className="mt-2">
        <FactRow
          label="Extract date"
          value={meta.downloadDate ? formatExtractDateTime(meta.downloadDate) : meta.lastIngestAt ? 'Not supplied in this extract' : 'No extract ingested yet'}
        />
        <FactRow
          label="Last ingest"
          value={meta.lastIngestAt ? formatStampDateTime(meta.lastIngestAt) : 'Never'}
        />
        <FactRow
          label="Ingest schedule"
          value={ingestScheduleLabel(meta)}
        />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink2">
        Figures reflect the CAPWATCH extract above (dated in UTC); new data appears after a successful
        ingest. An ingest older than {staleAfterHours} hours is marked aging because the
        pipeline has likely stalled; scarlet appears only when the last ingest run failed. Records
        are corrected in eServices and appear here with the next extract.
      </p>
    </div>
  )

  if (compact) {
    return (
      <div ref={rootRef} className={clsx('relative', className)}>
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={`About the data. ${sr}${label}`}
          data-testid="as-of-chip-compact"
          className="flex h-11 w-11 items-center justify-center"
        >
          {glyph}
        </button>
        {popover}
      </div>
    )
  }

  return (
    <div ref={rootRef} className={clsx('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="as-of-chip"
        className={clsx(
          // max-lg keeps the desktop bar chip at its quiet 26px while the same
          // control clears the 44px touch floor wherever it renders below lg
          // (the mobile nav drawer).
          'tnum flex items-center gap-2 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs max-lg:min-h-11',
          state === 'failed'
            ? 'border-scarlet text-scarlet'
            : state === 'aging'
              ? 'border-hairline text-ink hover:border-muted'
              : 'border-hairline text-ink2 hover:border-muted',
        )}
      >
        {glyph}
        {sr !== '' && <span className="sr-only">{sr}</span>}
        {label}
      </button>
      {popover}
    </div>
  )
}
