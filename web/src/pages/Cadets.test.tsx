/*
 * Page test: Cadets (src/pages/Cadets.tsx), rendered through the shell's
 * providers against the roster fixtures in test/fixtures/pages-rosters.ts.
 * The MSW handlers apply the page's `state=` filter server-style, so the tile
 * toggles below drive a real request round trip and the rows really narrow.
 *
 * Fixed clock: the page derives `todayIso` from `new Date()` for the blocker
 * engine (HFZ lapsed, TIG still running), so Date is faked at
 * 2026-09-02T15:00Z. Only Date is faked; timers stay real for userEvent, MSW
 * and waitFor.
 *
 * Wrapped in <main> because Layout, not the page, owns that landmark in the
 * app (page-level axe). Row assertions start from `cadet-row-<capid>`, which
 * lives only in the desktop first cell (jsdom also renders the mobile cards).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { server } from '../test/msw'
import { renderWithProviders } from '../test/render'
import { expectNoA11yViolations } from '../test/axe'
import { SQUADRON_ORGID } from '../test/fixtures'
import {
  cadetAchebe,
  cadetDelacroix,
  cadetFerreira,
  cadetHaddad,
  cadetRows,
  handlers as rosterHandlers,
} from '../test/fixtures/pages-rosters'
import Cadets from './Cadets'

const NOW = new Date('2026-09-02T15:00:00Z')
const DATE_OPTS: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }

/** Locale-safe expected rendering of a yyyy-mm-dd fixture date (shared.test.ts pattern). */
function localDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (m === null) throw new Error(`fixture date is not yyyy-mm-dd: ${iso}`)
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString(undefined, DATE_OPTS)
}

/** Mirrors the router's search string so URL-bound filter state can be asserted. */
function LocationProbe() {
  const { search } = useLocation()
  return <span data-testid="location-search">{search}</span>
}

function urlParams(): URLSearchParams {
  return new URLSearchParams(screen.getByTestId('location-search').textContent ?? '')
}

/** Legacy table contracts opt into the detailed view; card tests use the default route. */
function renderCadets(search = `orgid=${SQUADRON_ORGID}`, view: 'roster' | 'cards' = 'roster') {
  return renderWithProviders(
    <main>
      <Cadets />
      <LocationProbe />
    </main>,
    { route: `/cadets?${search}${view === 'roster' ? '&view=roster&filters=1' : ''}` },
  )
}

/** The desktop row's first-cell drill-down control (the DataTable contract). */
function rowButton(capid: number): HTMLElement {
  const btn = screen.getByTestId(`cadet-row-${capid}`).closest('button')
  if (btn === null) throw new Error(`cadet-row-${capid} is not inside a button`)
  return btn
}

function rowOf(capid: number): HTMLElement {
  const tr = screen.getByTestId(`cadet-row-${capid}`).closest('tr')
  if (tr === null) throw new Error(`cadet-row-${capid} is not inside a table row`)
  return tr
}

async function rosterLoaded(): Promise<void> {
  await screen.findByTestId(`cadet-row-${cadetAchebe.capid}`)
}

describe('Cadets page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    server.use(...rosterHandlers)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders one desktop row per cadet with phase strip, promotion state, blocker and next-achievement bar', async () => {
    renderCadets()
    await rosterLoaded()

    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(cadetRows.length + 1) // + header
    for (const r of cadetRows) {
      const tr = rowOf(r.capid)
      expect(tr).toHaveTextContent(`${r.nameLast}, ${r.nameFirst}`)
      expect(tr).toHaveTextContent(`${r.rank} · #${r.capid}`)
      expect(within(tr).getByTestId(`cadet-phasestrip-${r.capid}`)).toBeInTheDocument()
      expect(within(tr).getByTestId(`cadet-nextbar-${r.capid}`)).toBeInTheDocument()
    }

    // Status speaks the verdict grammar; the time-gated state is plain text with a calendar date.
    expect(rowOf(cadetAchebe.capid)).toHaveTextContent('Planned: Ready')
    expect(rowOf(cadetDelacroix.capid)).toHaveTextContent(`TIG until ${localDate('2026-11-15')}`)
    expect(rowOf(cadetHaddad.capid)).toHaveTextContent('In progress')

    // Blocker: the lapsed HFZ credit is the one watch mark; the rest are neutral text.
    const ferreira = rowOf(cadetFerreira.capid)
    expect(within(ferreira).getByText('HFZ')).toBeInTheDocument()
    expect(ferreira).toHaveTextContent('Warning: HFZ')
    expect(rowOf(cadetAchebe.capid)).toHaveTextContent('Next: Achv 5')
    expect(rowOf(cadetDelacroix.capid)).toHaveTextContent(`TIG ${localDate('2026-11-15')}`)

    expect(table.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/) // no raw ISO dates
    expect(screen.getByTestId('cadets-tile-total')).toHaveTextContent(String(cadetRows.length))
  })

  it('exposes a real button in each first cell that opens the member profile on click, Enter and Space', async () => {
    const { user } = renderCadets()
    await rosterLoaded()
    const btn = rowButton(cadetAchebe.capid)
    expect(btn).toHaveAccessibleName(/Achebe, Tomas/)
    expect(screen.queryByTestId('member-profile-modal')).not.toBeInTheDocument()

    await user.click(btn)
    expect(screen.getByTestId('member-profile-modal')).toBeInTheDocument()
    expect(await screen.findByRole('dialog', { name: 'C/SSgt Achebe, Tomas' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    btn.focus()
    expect(btn).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog', { name: 'C/SSgt Achebe, Tomas' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(btn).toHaveFocus() // Modal returns focus to its opener

    await user.keyboard(' ')
    expect(await screen.findByRole('dialog', { name: 'C/SSgt Achebe, Tomas' })).toBeInTheDocument()
  })

  it('draws the ES column with the shared EsCell: a cadet with an expired qualification shows the expired verdict', async () => {
    renderCadets()
    await rosterLoaded()

    const es = screen.getByTestId(`cadet-es-strip-${cadetAchebe.capid}`)
    expect(within(es).getByText('1 expired')).toBeInTheDocument()
    expect(es).toHaveTextContent('Alert: 1 expired')
    expect(es).toHaveTextContent('1 active, 1 in training')
    // The cadet roster has no expiring window or SET rating to draw.
    expect(es.textContent).not.toMatch(/expiring|Skills evaluator/)
    expect(es.querySelector('svg')).toBeNull()

    expect(screen.getByTestId(`cadet-es-strip-${cadetFerreira.capid}`)).toHaveTextContent(
      '2 active, 0 in training',
    )
    // All-zero counts: the quiet dash, no strip.
    expect(screen.queryByTestId(`cadet-es-strip-${cadetHaddad.capid}`)).not.toBeInTheDocument()
  })

  it('marks honor credits with the Star glyph and sr text, never the evaluator shield', async () => {
    renderCadets()
    await rosterLoaded()

    const achebe = rowOf(cadetAchebe.capid)
    const honor = within(achebe).getByTitle('2 honor credits earned')
    expect(honor.querySelector('svg.lucide-star')).not.toBeNull()
    expect(honor.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(within(honor).getByText('2')).toBeInTheDocument()
    expect(honor).toHaveTextContent(/honor credits/)
    expect(achebe.querySelector('svg.lucide-shield-check')).toBeNull()

    expect(within(rowOf(cadetHaddad.capid)).queryByTitle(/honor credit/)).not.toBeInTheDocument()
  })

  it('renders the compact proportional CadetNextBar: one leaf segment per requirement, N/M text, no category grouping', async () => {
    renderCadets()
    await rosterLoaded()

    const bar = screen.getByTestId(`cadet-nextbar-${cadetFerreira.capid}`)
    const img = within(bar).getByRole('img', { name: '3 of 5 next-achievement requirements complete' })
    const segments = Array.from(img.children)
    expect(segments).toHaveLength(5)
    // Flat run: every child is a segment, none is a category group wrapper.
    expect(segments.every(seg => seg.children.length === 0)).toBe(true)
    expect(segments.filter(seg => /\bbg-symbol\b/.test(seg.className))).toHaveLength(3)
    expect(bar).toHaveTextContent('3/5')

    expect(screen.getByTestId(`cadet-nextbar-${cadetHaddad.capid}`)).toHaveTextContent('1/4')
    expect(screen.getByTestId(`cadet-nextbar-${cadetAchebe.capid}`)).toHaveTextContent('4/4')
  })

  it('keeps the roster phase strip non-interactive: the row has exactly one control, its first-cell button', async () => {
    renderCadets()
    await rosterLoaded()

    const strip = screen.getByTestId(`cadet-phasestrip-${cadetAchebe.capid}`)
    expect(within(strip).queryAllByRole('button')).toHaveLength(0)
    expect(strip).toHaveTextContent('Currently in Phase II (Leadership)')

    const buttons = within(rowOf(cadetAchebe.capid)).getAllByRole('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]).toBe(rowButton(cadetAchebe.capid))
  })

  it('keeps the TIG-eligible date on one line with the days-in-grade aside demoted beneath it', async () => {
    renderCadets()
    await rosterLoaded()

    const tr = rowOf(cadetAchebe.capid)
    const date = within(tr).getByText(localDate('2026-08-01'))
    expect(date.className).toMatch(/\bwhitespace-nowrap\b/)
    expect(date.className).toMatch(/\btext-ink\b/)

    const aside = within(tr).getByTitle('Days since last promotion')
    expect(aside).toHaveTextContent('(93d in grade)')
    expect(aside.className).toMatch(/\bwhitespace-nowrap\b/)
    expect(aside.parentElement).toBe(date.parentElement)
    expect(aside.parentElement?.className).toMatch(/\btext-xs\b/)
    expect(aside.parentElement?.className).toMatch(/\btext-ink2\b/)

    // No promotion date: no aside at all.
    expect(within(rowOf(cadetHaddad.capid)).queryByTitle('Days since last promotion')).not.toBeInTheDocument()
  })

  it('makes Ready, HFZ follow-up and Time in grade exclusive work views with whole-scope counts', async () => {
    const { user } = renderCadets()
    await rosterLoaded()
    const ready = screen.getByTestId('cadets-tile-ready')
    const tig = screen.getByTestId('cadets-tile-tig')
    const hfz = screen.getByTestId('cadets-tile-hfz')
    for (const button of [ready, tig, hfz]) {
      expect(button.tagName).toBe('BUTTON')
      expect(within(button).getByText('1')).toBeInTheDocument()
      expect(button).toHaveAttribute('aria-pressed', 'false')
    }
    await user.click(ready)
    expect(urlParams().getAll('state')).toEqual(['READY'])
    expect(ready).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(screen.queryByTestId(`cadet-row-${cadetDelacroix.capid}`)).not.toBeInTheDocument())
    expect(screen.getByTestId(`cadet-row-${cadetAchebe.capid}`)).toBeInTheDocument()
    for (const button of [ready, tig, hfz]) expect(within(button).getByText('1')).toBeInTheDocument()
    expect(screen.getByTestId('cadets-tile-total')).toHaveTextContent(String(cadetRows.length))
    for (const phase of ['1', '2']) {
      expect(within(screen.getByTestId(`cadet-phase-chip-${phase}`)).getByText('2')).toBeInTheDocument()
    }

    await user.click(hfz)
    expect(urlParams().get('focus')).toBe('hfz')
    expect(urlParams().has('state')).toBe(false)
    await screen.findByTestId(`cadet-row-${cadetFerreira.capid}`)
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
    expect(hfz).toHaveAttribute('aria-pressed', 'true')
    expect(ready).toHaveAttribute('aria-pressed', 'false')

    await user.click(tig)
    expect(urlParams().getAll('state')).toEqual(['TIME_PENDING'])
    expect(urlParams().has('focus')).toBe(false)
    await screen.findByTestId(`cadet-row-${cadetDelacroix.capid}`)
    expect(screen.queryByTestId(`cadet-row-${cadetFerreira.capid}`)).not.toBeInTheDocument()
    expect(tig).toHaveAttribute('aria-pressed', 'true')
    expect(hfz).toHaveAttribute('aria-pressed', 'false')
    await user.click(tig)
    expect(urlParams().has('state')).toBe(false)
    expect(tig).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(cadetRows.length + 1))
  })

  it('clears search and phase facets when opening HFZ follow-up without narrowing its scope count', async () => {
    const { user } = renderCadets(`orgid=${SQUADRON_ORGID}&state=READY&phase=2&q=Achebe`)
    await rosterLoaded()
    const hfz = screen.getByTestId('cadets-tile-hfz')
    expect(within(hfz).getByText('1')).toBeInTheDocument()
    await user.click(hfz)
    expect(urlParams().get('focus')).toBe('hfz')
    for (const key of ['q', 'state', 'phase']) expect(urlParams().has(key)).toBe(false)
    expect(urlParams().get('orgid')).toBe(String(SQUADRON_ORGID))
    await screen.findByTestId(`cadet-row-${cadetFerreira.capid}`)
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
    await user.click(hfz)
    expect(urlParams().has('focus')).toBe(false)
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(cadetRows.length + 1))
  })

  it('defaults to progress cards with member drill-down and can switch to the detailed roster', async () => {
    const { user } = renderCadets(`orgid=${SQUADRON_ORGID}`, 'cards')
    const card = await screen.findByTestId(`brief-card-${cadetAchebe.capid}`)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Progress cards' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByTestId(/^brief-card-/)).toHaveLength(cadetRows.length)
    const openRecord = within(card).getByRole('button', { name: `Open record for ${cadetAchebe.fullName}` })
    openRecord.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog', { name: 'C/SSgt Achebe, Tomas' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(openRecord).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Detailed roster' }))
    await rosterLoaded()
    expect(urlParams().get('view')).toBe('roster')
    expect(screen.queryByTestId(`brief-card-${cadetAchebe.capid}`)).not.toBeInTheDocument()
  })

  it('"Reset all" clears every active filter in one URL update', async () => {
    const { user } = renderCadets(`orgid=${SQUADRON_ORGID}&state=READY&phase=2`)
    await rosterLoaded()
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Reset all (2)' }))
    expect(urlParams().has('phase')).toBe(false)
    expect(urlParams().has('state')).toBe(false)
    expect(screen.queryByTestId('cadet-filter-reset')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(cadetRows.length + 1),
    )
  })

  it('never renders a date of birth or an age anywhere on the roster', async () => {
    renderCadets()
    await rosterLoaded()
    expect(document.body.textContent).not.toMatch(/date of birth|\bDOB\b|\bage\b|years old|\bborn\b/i)
    // Hover text is part of what a user reads too.
    for (const el of Array.from(document.body.querySelectorAll('[title]'))) {
      expect(el.getAttribute('title')).not.toMatch(/date of birth|\bDOB\b|\bage\b|years old|\bborn\b/i)
    }
  })

  it('has no accessibility violations at rest (page level)', async () => {
    const { container } = renderWithProviders(
      <main>
        <Cadets />
      </main>,
      { route: `/cadets?orgid=${SQUADRON_ORGID}` },
    )
    await screen.findByTestId(`brief-card-${cadetAchebe.capid}`)
    await expectNoA11yViolations(container, { pageLevel: true })
  })
})
