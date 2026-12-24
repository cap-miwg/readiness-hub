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

/** Legacy table contracts opt into the detailed view; card tests use the default route. */
function renderSeniors(search = `orgid=${SQUADRON_ORGID}`, view: 'roster' | 'cards' = 'roster') {
  return renderWithProviders(
    <main>
      <Seniors />
      <LocationProbe />
    </main>,
    { route: `/seniors?${search}${view === 'roster' ? '&view=roster&filters=1' : ''}` },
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
    expect(screen.getByTestId('roster-result-count')).toHaveTextContent(`${seniorRows.length} members in this view`)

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
    expect(screen.getByTestId('roster-result-count')).toHaveTextContent('2 members in this view')
    expect(chip).toHaveAccessibleName('Level 3: 2 complete, 2 incomplete. Filtering complete.')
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
    expect(screen.getByTestId('roster-result-count')).toHaveTextContent(`${seniorRows.length} members in this view`)
  })

  it('a second click on the same chip switches from complete to incomplete in one URL update', async () => {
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

  it('"Reset all" clears every active filter in one URL update', async () => {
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

  it('keeps all six E&T filters in the program overview with a visible mode caption', async () => {
    renderSeniors()
    await rosterLoaded()
    const overview = screen.getByRole('region', { name: 'Program overview' })
    expect(within(overview).getAllByRole('button')).toHaveLength(6)
    expect(within(overview).getByTestId('senior-level-chip-caption')).toBeVisible()
  })

  it('defaults to progress cards, opens a member record, and preserves scope when switching to the detailed roster', async () => {
    const { user } = renderSeniors(`orgid=${SQUADRON_ORGID}`, 'cards')
    const card = await screen.findByTestId(`brief-card-${seniorVance.capid}`)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Progress cards' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByTestId(/^brief-card-/)).toHaveLength(seniorRows.length)
    const openRecord = within(card).getByRole('button', { name: `Open record for ${seniorVance.fullName}` })
    openRecord.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog', { name: 'Capt Vance, Rhea' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(openRecord).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Detailed roster' }))
    await rosterLoaded()
    expect(urlParams().get('orgid')).toBe(String(SQUADRON_ORGID))
    expect(urlParams().get('view')).toBe('roster')
    expect(screen.queryByTestId(`brief-card-${seniorVance.capid}`)).not.toBeInTheDocument()
  })

  it('switches follow-up views across the whole scope and clears stale search and facets atomically', async () => {
    const { user } = renderSeniors(`orgid=${SQUADRON_ORGID}&rank=Capt&q=Vance&promotable=1`)
    await rosterLoaded()
    expect(screen.getByTestId('seniors-tile-total')).toHaveTextContent(String(seniorRows.length))
    const renewals = screen.getByRole('button', { name: /^ES renewals\s*1$/ })
    await user.click(renewals)
    expect(urlParams().get('focus')).toBe('renewals')
    for (const key of ['rank', 'q', 'promotable']) expect(urlParams().has(key)).toBe(false)
    await screen.findByTestId(`senior-row-${seniorOkafor.capid}`)
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
    expect(renewals).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('seniors-tile-promotable')).toHaveTextContent(`Promotable${seniorRows.filter(row => row.promotable).length}`)
    await user.click(screen.getByTestId('seniors-tile-promotable'))
    expect(urlParams().has('focus')).toBe(false)
    expect(urlParams().get('promotable')).toBe('1')
    await rosterLoaded()
    expect(screen.queryByTestId(`senior-row-${seniorOkafor.capid}`)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^All members\s*4$/ }))
    await screen.findByTestId(`senior-row-${seniorOkafor.capid}`)
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(seniorRows.length + 1)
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
    await screen.findByTestId(`brief-card-${seniorVance.capid}`)
    await expectNoA11yViolations(container, { pageLevel: true })
  })
})
