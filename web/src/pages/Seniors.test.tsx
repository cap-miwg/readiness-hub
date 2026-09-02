/*
 * Page test: Seniors (src/pages/Seniors.tsx), rendered through the shell's
 * providers against the roster fixtures in test/fixtures/pages-rosters.ts.
 * Those MSW handlers apply the page's filter params the way the server does,
 * so every "filtering narrows the rows" step below is a real request round
 * trip (URL param -> refetch -> fewer rows), not a static fixture swap.
 *
 * The page renders inside <main> here because Layout, not the page, owns that
 * landmark in the app; page-level axe would otherwise report the missing shell
 * rather than a defect in the page.
 *
 * jsdom renders the DataTable's mobile cards alongside the table (no layout,
 * so `md:hidden` never applies). Row assertions therefore start from the
 * `senior-row-<capid>` testid, which lives only in the desktop first cell.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { server } from '../test/msw'
import { renderWithProviders } from '../test/render'
import { expectNoA11yViolations } from '../test/axe'
import { SQUADRON_ORGID } from '../test/fixtures'
import {
  handlers as rosterHandlers,
  seniorBrightwater,
  seniorLindqvist,
  seniorOkafor,
  seniorRows,
  seniorVance,
} from '../test/fixtures/pages-rosters'
import Seniors from './Seniors'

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

function renderSeniors(search = `orgid=${SQUADRON_ORGID}`) {
  return renderWithProviders(
    <main>
      <Seniors />
      <LocationProbe />
    </main>,
    { route: `/seniors?${search}` },
  )
}

/** The desktop row's first-cell drill-down control (the DataTable contract). */
function rowButton(capid: number): HTMLElement {
  const btn = screen.getByTestId(`senior-row-${capid}`).closest('button')
  if (btn === null) throw new Error(`senior-row-${capid} is not inside a button`)
  return btn
}

function rowOf(capid: number): HTMLElement {
  const tr = screen.getByTestId(`senior-row-${capid}`).closest('tr')
  if (tr === null) throw new Error(`senior-row-${capid} is not inside a table row`)
  return tr
}

async function rosterLoaded(): Promise<void> {
  await screen.findByTestId(`senior-row-${seniorVance.capid}`)
}

describe('Seniors page', () => {
  beforeEach(() => {
    server.use(...rosterHandlers)
  })

  it('renders one desktop row per member in scope with name, unit charter, rank and CAPID', async () => {
    renderSeniors()
    await rosterLoaded()

    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(seniorRows.length + 1) // + header
    for (const r of seniorRows) {
      const tr = rowOf(r.capid)
      expect(tr).toHaveTextContent(`${r.nameLast}, ${r.nameFirst}`)
      expect(tr).toHaveTextContent(`${r.rank} · #${r.capid}`)
      expect(tr).toHaveTextContent('MI-104')
    }

    expect(screen.getByTestId('seniors-tile-total')).toHaveTextContent(String(seniorRows.length))
    expect(screen.getByTestId('seniors-tile-showing')).toHaveTextContent('All in scope')

    // Promotion column: a calendar date in the viewer's locale, never raw ISO.
    const okafor = rowOf(seniorOkafor.capid)
    expect(okafor).toHaveTextContent('Next: CMSgt')
    expect(okafor).toHaveTextContent(`Eligible ${localDate('2027-03-01')}`)
    expect(table.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/)
    expect(rowOf(seniorVance.capid)).toHaveTextContent('Promotable')
  })

  it('exposes a real button in each first cell that opens the member profile on click, Enter and Space', async () => {
    const { user } = renderSeniors()
    await rosterLoaded()
    const btn = rowButton(seniorVance.capid)
    expect(btn).toHaveAccessibleName(/Vance, Rhea/)
    expect(screen.queryByTestId('member-profile-modal')).not.toBeInTheDocument()

    await user.click(btn)
    expect(screen.getByTestId('member-profile-modal')).toBeInTheDocument()
    expect(await screen.findByRole('dialog', { name: 'Capt Vance, Rhea' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Keyboard path: the control takes focus and activates on Enter...
    btn.focus()
    expect(btn).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog', { name: 'Capt Vance, Rhea' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(btn).toHaveFocus() // Modal returns focus to its opener

    // ...and on Space.
    await user.keyboard(' ')
    expect(await screen.findByRole('dialog', { name: 'Capt Vance, Rhea' })).toBeInTheDocument()
  })

  it('draws the ES column with the shared EsCell: expired quals as a labelled count, expiring as a watch mark, none as a quiet dash', async () => {
    renderSeniors()
    await rosterLoaded()

    const vanceEs = screen.getByTestId(`senior-es-strip-${seniorVance.capid}`)
    expect(within(vanceEs).getByText('2 expired')).toBeInTheDocument()
    expect(vanceEs).toHaveTextContent('Alert: 2 expired')
    expect(vanceEs).toHaveTextContent('3 active, 1 in training')

    const okaforEs = screen.getByTestId(`senior-es-strip-${seniorOkafor.capid}`)
    expect(okaforEs).toHaveTextContent('Warning: 1 expiring')
    expect(okaforEs).not.toHaveTextContent('expired')

    // All-zero counts and no SET rating: the quiet empty form, no strip at all.
    expect(screen.queryByTestId(`senior-es-strip-${seniorLindqvist.capid}`)).not.toBeInTheDocument()
    expect(rowOf(seniorLindqvist.capid).textContent).not.toMatch(/expired|expiring/)
  })

  it('marks a skills evaluator with the ShieldCheck glyph and sr text, never the Star', async () => {
    renderSeniors()
    await rosterLoaded()

    const set = screen.getByTestId(`senior-set-${seniorVance.capid}`)
    expect(set.querySelector('svg.lucide-shield-check')).not.toBeNull()
    expect(set.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(set).toHaveTextContent('Skills evaluator (SET)')
    expect(screen.getByTestId(`senior-es-strip-${seniorVance.capid}`).querySelector('svg.lucide-star')).toBeNull()

    // Unrated members carry no evaluator mark at all.
    expect(screen.queryByTestId(`senior-set-${seniorOkafor.capid}`)).not.toBeInTheDocument()
  })

  it('spells out a cross-unit duty with the CrossUnitTag naming the other unit, not an unlabeled dot', async () => {
    renderSeniors()
    await rosterLoaded()

    const okafor = rowOf(seniorOkafor.capid)
    expect(okafor).toHaveTextContent('INFORMATION TECHNOLOGIES OFFICER (A)')
    const tag = within(okafor).getByText('cross-unit')
    expect(tag).toHaveAttribute('title', 'Cross-unit at MICHIGAN WING HQ')

    // A duty held in the home unit gets no tag.
    expect(within(rowOf(seniorVance.capid)).queryByText('cross-unit')).not.toBeInTheDocument()
  })

  it('level chips carry a visible caption naming the filter mode: the first click filters complete and narrows the rows', async () => {
    const { user } = renderSeniors()
    await rosterLoaded()

    const caption = screen.getByTestId('senior-level-chip-caption')
    expect(caption).not.toHaveClass('sr-only')
    expect(caption).toHaveTextContent('Click to filter complete · again for incomplete')

    const chip = screen.getByTestId('senior-level-chip-L3')
    expect(chip).toHaveAttribute('aria-pressed', 'false')

    // First click: complete. Only members with L3 completed remain.
    await user.click(chip)
    expect(caption).toHaveTextContent('Filtering L3 complete · click for incomplete')
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(chip).toHaveAccessibleName(/Filtering complete\.$/)
    expect(urlParams().get('levelComplete')).toBe('L3')
    expect(urlParams().get('levelIncomplete')).toBeNull()
    await waitFor(() =>
      expect(screen.queryByTestId(`senior-row-${seniorOkafor.capid}`)).not.toBeInTheDocument(),
    )
    expect(screen.getByTestId(`senior-row-${seniorVance.capid}`)).toBeInTheDocument()
    expect(screen.getByTestId(`senior-row-${seniorBrightwater.capid}`)).toBeInTheDocument()
    expect(screen.queryByTestId(`senior-row-${seniorLindqvist.capid}`)).not.toBeInTheDocument()
    expect(screen.getByTestId('seniors-tile-showing')).toHaveTextContent('Matching filters')
  })

  it('names the incomplete mode in the caption when it arrives in the URL, and one click clears it', async () => {
    const { user } = renderSeniors(`orgid=${SQUADRON_ORGID}&levelIncomplete=L3`)
    await screen.findByTestId(`senior-row-${seniorOkafor.capid}`)

    const caption = screen.getByTestId('senior-level-chip-caption')
    const chip = screen.getByTestId('senior-level-chip-L3')
    expect(caption).toHaveTextContent('Filtering L3 incomplete · click to clear')
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(chip).toHaveAccessibleName(/Filtering incomplete\.$/)
    expect(screen.getByTestId(`senior-row-${seniorLindqvist.capid}`)).toBeInTheDocument()
    expect(screen.queryByTestId(`senior-row-${seniorVance.capid}`)).not.toBeInTheDocument()
    expect(screen.queryByTestId(`senior-row-${seniorBrightwater.capid}`)).not.toBeInTheDocument()

    // Clear: a single param change, so everyone is back.
    await user.click(chip)
    expect(caption).toHaveTextContent('Click to filter complete · again for incomplete')
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    expect(urlParams().has('levelComplete')).toBe(false)
    expect(urlParams().has('levelIncomplete')).toBe(false)
    await waitFor(() => expect(screen.getByTestId(`senior-row-${seniorVance.capid}`)).toBeInTheDocument())
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(seniorRows.length + 1)
    expect(screen.getByTestId('seniors-tile-showing')).toHaveTextContent('All in scope')
  })

  /*
   * KNOWN BUG (source, not test): the complete -> incomplete step of the chip
   * cycle. Seniors.tsx `cycleLevelFilter` calls `setLevelComplete(null)` and
   * then `setLevelIncomplete(id)`, two separate `setSearchParams(prev => ...)`
   * updates in one handler. React Router 6's functional `setSearchParams`
   * hands `prev` the params from the LAST RENDER (react-router-dom 6.30.6,
   * useSearchParams: `nextInit(searchParams)`), not the pending navigation,
   * so the second call re-adds `levelComplete`. The URL ends up
   * `?levelComplete=L3&levelIncomplete=L3`, the caption stays on "complete",
   * the two filters contradict and the roster empties, and every further
   * click takes the same branch, so the chip is stuck. Fix: compose both
   * changes into ONE setSearchParams call (a single two-key setter). This
   * test asserts the intended behaviour; `it.fails` turns red when it is
   * fixed, which is the cue to drop the marker.
   */
  it.fails('KNOWN BUG: a second click on the same chip should switch from complete to incomplete (two stacked setSearchParams calls clobber each other)', async () => {
    const { user } = renderSeniors()
    await rosterLoaded()
    const caption = screen.getByTestId('senior-level-chip-caption')
    const chip = screen.getByTestId('senior-level-chip-L3')

    await user.click(chip)
    expect(urlParams().get('levelComplete')).toBe('L3')
    await waitFor(() =>
      expect(screen.queryByTestId(`senior-row-${seniorOkafor.capid}`)).not.toBeInTheDocument(),
    )

    await user.click(chip)
    expect(urlParams().get('levelComplete')).toBeNull()
    expect(urlParams().get('levelIncomplete')).toBe('L3')
    expect(caption).toHaveTextContent('Filtering L3 incomplete · click to clear')
    await waitFor(() => expect(screen.getByTestId(`senior-row-${seniorOkafor.capid}`)).toBeInTheDocument())
  })

  /*
   * KNOWN BUG (source, not test), same mechanism: `resetFilters` issues ten
   * functional setSearchParams updates in a row, each computed from the
   * render-time params, so only the LAST one (promotable) survives and every
   * other active filter stays in the URL. Reproduced: from
   * `?rank=Capt&promotable=1`, "Reset all (2)" leaves `?rank=Capt`. Fix: one
   * setSearchParams call that deletes every filter key.
   */
  it.fails('KNOWN BUG: "Reset all" should clear every active filter, not only the last one set', async () => {
    const { user } = renderSeniors(`orgid=${SQUADRON_ORGID}&rank=Capt&promotable=1`)
    await rosterLoaded()
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Reset all (2)' }))
    expect(urlParams().has('promotable')).toBe(false)
    expect(urlParams().has('rank')).toBe(false)
    expect(screen.queryByTestId('senior-filter-reset')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(seniorRows.length + 1),
    )
  })

  it('gives the E&T chips cell both phone columns, returning to one from md up', async () => {
    renderSeniors()
    const cell = await screen.findByTestId('senior-level-chips')
    expect(cell.className).toMatch(/\bcol-span-2\b/)
    expect(cell.className).toMatch(/\bmd:col-span-1\b/)
    expect(within(cell).getByTestId('senior-level-chip-caption')).toBeInTheDocument()
  })

  it('renders the common filters inline and the rare facets behind "More filters" with an active-count badge', async () => {
    const { user } = renderSeniors()
    await rosterLoaded()

    for (const id of ['filter-rank-category', 'filter-rank', 'filter-track', 'filter-duty']) {
      expect(screen.getByTestId(id)).toBeInTheDocument()
    }
    const rare = ['filter-track-level', 'filter-funct-area', 'filter-duty-asst']
    for (const id of rare) expect(screen.queryByTestId(id)).not.toBeInTheDocument()

    const more = screen.getByTestId('senior-more-filters')
    expect(more).toHaveTextContent(/^More filters$/) // no badge while nothing rare is set
    expect(more).toHaveAttribute('aria-expanded', 'false')

    await user.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    for (const id of rare) expect(screen.getByTestId(id)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Track Level/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Functional Area/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Assignment Type/ })).toBeInTheDocument()

    // Set a rare facet: the badge counts it and the roster narrows to the Master-rated member.
    await user.click(screen.getByRole('button', { name: /Track Level/ }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'MASTER' }))
    expect(urlParams().getAll('trackLevel')).toEqual(['MASTER'])
    expect(more).toHaveTextContent(/^More filters\s*1$/)
    await waitFor(() =>
      expect(screen.queryByTestId(`senior-row-${seniorOkafor.capid}`)).not.toBeInTheDocument(),
    )
    expect(screen.getByTestId(`senior-row-${seniorVance.capid}`)).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)

    // While a rare facet is set the disclosure refuses to collapse, so a hidden
    // filter can never shape the roster silently.
    await user.keyboard('{Escape}') // close the Track Level menu
    await user.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('filter-track-level')).toBeInTheDocument()
  })

  it('keeps the disclosure open with its badge when a rare facet arrives in the URL', async () => {
    renderSeniors(`orgid=${SQUADRON_ORGID}&trackLevel=MASTER`)
    await rosterLoaded()

    const more = screen.getByTestId('senior-more-filters')
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(more).toHaveTextContent(/^More filters\s*1$/)
    expect(screen.getByTestId('filter-track-level')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Track Level/ })).toHaveTextContent('1')
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
    expect(screen.queryByTestId(`senior-row-${seniorOkafor.capid}`)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reset all (1)' })).toBeInTheDocument()
  })

  it('has no accessibility violations at rest (page level)', async () => {
    const { container } = renderWithProviders(
      <main>
        <Seniors />
      </main>,
      { route: `/seniors?orgid=${SQUADRON_ORGID}` },
    )
    await rosterLoaded()
    await expectNoA11yViolations(container, { pageLevel: true })
  })
})
