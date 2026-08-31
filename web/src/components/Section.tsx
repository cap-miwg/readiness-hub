import { useEffect, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'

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
        'scroll-mt-24 overflow-hidden rounded-xl border border-edge bg-paper shadow-panel',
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
          'flex w-full items-center gap-3 rounded-t-xl bg-headerTint px-5 py-4 text-left transition-colors hover:bg-sunken',
          open && 'border-b border-headerBorder',
        )}
      >
        <ChevronRight
          aria-hidden
          className={clsx('h-4 w-4 shrink-0 text-symbol transition-transform', open && 'rotate-90')}
        />
        <span className="flex items-center gap-2.5 font-display text-lg font-semibold text-ink">
          <span aria-hidden className="h-4 w-[3px] shrink-0 rounded-full bg-symbol" />
          {title}
        </span>
        {status !== undefined && (
          <span className="tnum ml-auto flex shrink-0 items-center gap-2 text-sm text-ink">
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

/** Quiet text controls that open or close every listed Section at once. */
export function ExpandCollapseAll({ page, ids, className }: ExpandCollapseAllProps) {
  const setAll = (open: boolean) => {
    for (const id of ids) writeStored(page, id, open)
    broadcast(page, ids, open)
  }
  return (
    <span className={clsx('inline-flex items-center gap-2 text-sm', className)}>
      <button type="button" onClick={() => setAll(true)} className="font-medium text-symbol hover:underline">
        Expand all
      </button>
      <span aria-hidden className="text-muted">
        /
      </span>
      <button type="button" onClick={() => setAll(false)} className="font-medium text-symbol hover:underline">
        Collapse all
      </button>
    </span>
  )
}
