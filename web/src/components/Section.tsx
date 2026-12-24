import { useEffect, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'
import { ExpandCollapseAllControl } from './ui'

/*
 * Collapsible disclosure sections (V2-DESIGN-PLAN.md section 6): hairline-
 * opened, status-bearing headers under a hard budget (one score, one state
 * word, one alert count), so the collapsed page is itself a complete brief.
 * A real button carries aria-expanded/aria-controls (not native details, so
 * the status slot stays interactive-safe and state is programmable). Open
 * state persists per user in localStorage keyed by page+section; children
 * lazy-mount on first open.
 */

const STORAGE_PREFIX = 'rh.section.'

export function sectionStorageKey(page: string, id: string): string {
  return `${STORAGE_PREFIX}${page}.${id}`
}

function readStored(page: string, id: string): boolean | null {
  try {
    const v = window.localStorage.getItem(sectionStorageKey(page, id))
    if (v === '1') return true
    if (v === '0') return false
    return null
  } catch {
    return null
  }
}

function writeStored(page: string, id: string, open: boolean): void {
  try {
    window.localStorage.setItem(sectionStorageKey(page, id), open ? '1' : '0')
  } catch {
    // Storage unavailable (private mode, quota): state stays session-local.
  }
}

/** In-page pub/sub so ExpandCollapseAll reaches mounted Sections directly. */
type SectionListener = (page: string, ids: readonly string[] | null, open: boolean) => void
const listeners = new Set<SectionListener>()

function broadcast(page: string, ids: readonly string[] | null, open: boolean): void {
  for (const fn of listeners) fn(page, ids, open)
}

/** Open a duty area from the navigator, even if the same deep link was just collapsed. */
export function revealSection(page: string, id: string): void {
  broadcast(page, [id], true)
  window.requestAnimationFrame(() => {
    const section = document.getElementById(sectionDomId(page, id))
    section?.querySelector<HTMLButtonElement>('button[aria-controls]')?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  })
}

export interface SectionProps {
  /** Persistence namespace, one per page (e.g. "unit-overview"). */
  page: string
  /** Stable section id within the page (e.g. "es"). */
  id: string
  title: ReactNode
  /**
   * Collapsed-header status slot, right-aligned. Budget: one score, one
   * state word, one alert count (VerdictMark), nothing more.
   */
  status?: ReactNode
  defaultOpen?: boolean
  /**
   * Deep-link expansion (?section=<id>): true opens the section regardless
   * of its persisted state, without writing that state back (transient).
   */
  forceOpen?: boolean
  className?: string
  children: ReactNode
}

/** The DOM id on a Section's root, the scrollIntoView target for deep links. */
export function sectionDomId(page: string, id: string): string {
  return `sect-${page}-${id}`
}

export function Section({
  page,
  id,
  title,
  status,
  defaultOpen = false,
  forceOpen = false,
  className,
  children,
}: SectionProps) {
  const [open, setOpen] = useState(() => forceOpen || (readStored(page, id) ?? defaultOpen))
  const [everOpened, setEverOpened] = useState(open)
  const [flash, setFlash] = useState(false)
  const bodyId = `section-${page}-${id}`

  // Arriving here from a finding (?section=<id>) opens the section and pulses
  // its background once so the eye lands on what the link was pointing at.
  useEffect(() => {
    if (!forceOpen) return
    setOpen(true)
    setEverOpened(true)
    setFlash(true)
    const t = window.setTimeout(() => setFlash(false), 1600)
    return () => window.clearTimeout(t)
  }, [forceOpen])

  useEffect(() => {
    const fn: SectionListener = (p, ids, next) => {
      if (p !== page) return
      if (ids !== null && !ids.includes(id)) return
      setOpen(next)
      if (next) setEverOpened(true)
    }
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  }, [page, id])

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) setEverOpened(true)
    writeStored(page, id, next)
  }

  return (
    <section
      id={sectionDomId(page, id)}
      className={clsx(
        'scroll-mt-24 overflow-hidden rounded-lg border border-edge bg-paper shadow-panel',
        flash && 'rh-flash',
        className,
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={bodyId}
        className={clsx(
          // Wrapping header. On a phone the title and the status strip together
          // want more than the 316px content box (Participation: 16 chevron +
          // 112 title + 208 status + gaps = 360), and with a nowrap row the
          // strip simply ran off the end: it measured right 397.1 at a 390
          // viewport and the section's own `overflow-hidden` ate the tail, so
          // "No alerts" rendered as "No ale" without ever showing as page
          // scroll. Wrapping is inert above `sm`, where the row always fits.
          'flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-t-lg bg-paper px-5 py-4 text-left transition-colors hover:bg-sunken',
          open && 'border-b border-headerBorder',
        )}
      >
        <ChevronRight
          aria-hidden
          className={clsx('h-4 w-4 shrink-0 text-symbol transition-transform', open && 'rotate-90')}
        />
        {/* `flex-1` (basis 0, grow) so the title's own width never decides the
            line break: at a phone width its intrinsic 290px would push it off
            the chevron's row, leaving the chevron stranded alone. Sized from
            zero it always sits beside the chevron and then grows into whatever
            is left, which on a wide header is the same left-aligned text in the
            same place. No `min-w-0`: the min-content floor is what keeps the
            title inside its box instead of spilling under the status. */}
        <span className="flex flex-1 items-center gap-2.5 font-display text-lg font-semibold text-ink">
          {title}
        </span>
        {status !== undefined && (
          // Below `sm` the strip takes a row of its own (`basis-full`) and is
          // right-aligned under the title, which is deterministic: no status,
          // however long, can be clipped. It keeps its single-row position and
          // metrics from `sm` up. `shrink-0` is gone and the strip may wrap
          // internally so that a squeeze breaks it between its parts (score,
          // state word, alert count) instead of mid-word. `ml-auto` now has no
          // free space left to absorb (the title grew into it) and `justify-end`
          // is what right-aligns the strip on its own row; it stays as the
          // fallback statement of intent if the title's `flex-1` ever goes.
          <span className="tnum ml-auto flex flex-wrap items-center justify-end gap-2 text-sm text-ink max-sm:basis-full">
            {status}
          </span>
        )}
      </button>
      <div id={bodyId} hidden={!open} className="px-5 pb-6 pt-5">
        {everOpened ? children : null}
      </div>
    </section>
  )
}

export interface ExpandCollapseAllProps {
  page: string
  /** The section ids on the page, in any order. */
  ids: readonly string[]
  className?: string
}

/**
 * Opens or closes every listed Section at once, wearing the shared kit control
 * (ui.tsx ExpandCollapseAllControl) so this page's affordance and the ones on
 * Reports and the Org Chart are literally the same thing.
 */
export function ExpandCollapseAll({ page, ids, className }: ExpandCollapseAllProps) {
  const setAll = (open: boolean) => {
    for (const id of ids) writeStored(page, id, open)
    broadcast(page, ids, open)
  }
  return (
    <ExpandCollapseAllControl
      onExpandAll={() => setAll(true)}
      onCollapseAll={() => setAll(false)}
      className={className}
    />
  )
}
