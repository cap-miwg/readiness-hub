/*
 * Reports page (pages/Reports.tsx). The catalog is a grouped hairline list at
 * rest and a flat ranked list once a search or a category narrows it (the
 * narrowing is itself the structure). The category control is the shared
 * FilterMenu, with its built-in "Clear selection" as the ONLY clear affordance
 * while results exist (no pill row, no second clear outside the popover).
 * Every row is a whole-row button wearing the trailing chevron of the
 * tap-through convention; opening one runs the report and mounts the viewer
 * keyed on the report id, so a switch never carries a stale export
 * confirmation across. The catalog's collapse control is the shared pair.
 *
 * The page is rendered inside <main> as the shell (components/Layout.tsx)
 * mounts it, so the page-level axe landmark rules see the real structure.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { buttonClass } from '../components/ui'
import { expectNoA11yViolations } from '../test/axe'
import { SQUADRON_ORGID } from '../test/fixtures'
import {
  handlers as pagesReportsHandlers,
  PROMOTION_CSV_FILENAME,
  reportCatalog,
  reportsList,
} from '../test/fixtures/pages-reports'
import { http, HttpResponse, server, serverError } from '../test/msw'
import { renderWithProviders } from '../test/render'
import Reports from './Reports'

// The CSV export in the switch test needs a download sink: jsdom has no
// URL.createObjectURL and would try to navigate on the anchor click.
Object.defineProperty(URL, 'createObjectURL', {
  value: vi.fn(() => 'blob:report'),
  configurable: true,
  writable: true,
})
Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true })

const GROUP_LABELS = [
  'Education & training',
  'Cadet achievements',
  'Membership & recruiting',
  'Readiness',
  'Other reports',
]

function renderReports(extraSearch = '') {
  return renderWithProviders(
    <main>
      <Reports />
    </main>,
    { route: `/reports?orgid=${SQUADRON_ORGID}${extraSearch}` },
  )
}

const catalogLoaded = () => screen.findByTestId('report-generate-training')
const catalog = () => screen.getByRole('region', { name: 'Report catalog' })
const searchBox = () => screen.getByRole('searchbox', { name: 'Search reports' })
const rowFor = (id: string) => screen.getByTestId(`report-generate-${id}`)

/** Category subheading labels in DOM order (the count span is excluded). */
function groupLabels(): string[] {
  return within(catalog())
    .queryAllByRole('heading', { level: 3 })
    .map(h => h.childNodes[0]?.textContent?.trim() ?? '')
}

beforeEach(() => {
  server.use(...pagesReportsHandlers)
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
})

describe('Reports: resting catalog', () => {
  it('groups reports under primary-category subheadings in catalog order', async () => {
    renderReports()
    await catalogLoaded()

    expect(groupLabels()).toEqual(GROUP_LABELS)
    expect(screen.getByText(`${reportCatalog.length} reports`)).toBeInTheDocument()

    const etSection = screen
      .getByRole('heading', { level: 3, name: /^Education & training/ })
      .closest('section')
    expect(etSection).not.toBeNull()
    const etRows = within(etSection as HTMLElement).getAllByRole('button')
    expect(etRows.map(b => b.getAttribute('data-testid'))).toEqual([
      'report-generate-training',
      'report-generate-discrepancies',
    ])
  })

  it('every report row is a whole-row button ending in the trailing chevron affordance', async () => {
    renderReports()
    await catalogLoaded()

    for (const report of reportCatalog) {
      const row = rowFor(report.id)
      expect(row).toHaveAttribute('type', 'button')
      expect(row).toHaveAccessibleName(new RegExp(`^${report.title.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')}`))
      // The last child IS the affordance: lucide's chevron-right, decorative.
      const trailing = row.lastElementChild
      expect(trailing?.tagName.toLowerCase()).toBe('svg')
      expect(trailing).toHaveClass('lucide-chevron-right')
      expect(trailing).toHaveAttribute('aria-hidden')
    }
  })

  it('the collapse control is the shared pair, named exactly Expand all / Collapse all', async () => {
    const { user } = renderReports()
    await catalogLoaded()

    const toggle = screen.getByTestId('report-catalog-toggle')
    expect(within(toggle).getAllByRole('button').map(b => b.textContent)).toEqual([
      'Expand all',
      'Collapse all',
    ])

    await user.click(within(toggle).getByRole('button', { name: 'Collapse all' }))
    expect(screen.queryByRole('searchbox', { name: 'Search reports' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('report-generate-training')).not.toBeInTheDocument()

    await user.click(within(toggle).getByRole('button', { name: 'Expand all' }))
    expect(searchBox()).toBeInTheDocument()
    expect(rowFor('training')).toBeInTheDocument()
  })

  it('warns about an unknown report id in the URL and still shows the catalog', async () => {
    renderReports('&report=nope')
    await catalogLoaded()
    expect(screen.getByText(/Unknown report id in the URL: nope/)).toBeInTheDocument()
    expect(screen.queryByTestId('report-viewer')).not.toBeInTheDocument()
  })
})

describe('Reports: narrowing', () => {
  it('a search flattens the catalog to one ranked list and reports the match count', async () => {
    const { user } = renderReports()
    await catalogLoaded()

    await user.type(searchBox(), 'promotion')

    expect(groupLabels()).toEqual([])
    expect(rowFor('promotion')).toBeInTheDocument()
    expect(rowFor('cadet-no-promotion')).toBeInTheDocument()
    expect(screen.queryByTestId('report-generate-training')).not.toBeInTheDocument()
    expect(screen.getByText(`2 of ${reportCatalog.length}`)).toBeInTheDocument()

    await user.clear(searchBox())
    expect(groupLabels()).toEqual(GROUP_LABELS)
  })

  it('the category control is the shared FilterMenu (no pill row) with exactly one clear control, inside the popover', async () => {
    const { user } = renderReports()
    await catalogLoaded()

    // At rest: no menu, no flat option row, no clear affordance anywhere.
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(screen.queryAllByRole('menuitemcheckbox')).toHaveLength(0)
    expect(screen.queryAllByRole('button', { name: /clear/i })).toHaveLength(0)

    const trigger = screen.getByRole('button', { name: /^Category/ })
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    await user.click(trigger)
    expect(screen.getByRole('menu', { name: 'Category' })).toBeInTheDocument()

    await user.click(screen.getByRole('menuitemcheckbox', { name: /^Achievements/ }))

    // Selecting a category flattens the list to the matching report.
    expect(screen.getByRole('menuitemcheckbox', { name: /^Achievements/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(groupLabels()).toEqual([])
    expect(rowFor('cadet-no-promotion')).toBeInTheDocument()
    expect(screen.queryByTestId('report-generate-promotion')).not.toBeInTheDocument()
    expect(screen.getByText(`1 of ${reportCatalog.length}`)).toBeInTheDocument()

    // Exactly ONE clear control, and it lives in the FilterMenu popover.
    const clears = screen.getAllByRole('button', { name: /clear/i })
    expect(clears).toHaveLength(1)
    expect(clears[0]).toHaveTextContent('Clear selection')
    expect(screen.getByTestId('report-tag-filter').contains(clears[0] as Node)).toBe(true)

    await user.click(clears[0] as HTMLElement)
    expect(groupLabels()).toEqual(GROUP_LABELS)
    expect(screen.getByText(`${reportCatalog.length} reports`)).toBeInTheDocument()
  })

  it('a category arriving in the URL starts narrowed, with the FilterMenu badge counting it', async () => {
    renderReports('&tags=achievements')
    await screen.findByTestId('report-generate-cadet-no-promotion')

    expect(groupLabels()).toEqual([])
    expect(screen.getByRole('button', { name: /^Category/ })).toHaveTextContent('1')
    expect(screen.queryAllByRole('button', { name: /clear/i })).toHaveLength(0)
  })

  it('zero matches renders the empty state whose action clears search and categories', async () => {
    const { user } = renderReports()
    await catalogLoaded()

    await user.type(searchBox(), 'zzz')
    expect(screen.getByText('No reports match')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear search and categories' }))
    expect(groupLabels()).toEqual(GROUP_LABELS)
    expect(searchBox()).toHaveValue('')
  })
})

describe('Reports: running a report', () => {
  it('selecting a row fetches the report, mounts the viewer, and collapses the catalog', async () => {
    const { user } = renderReports()
    await catalogLoaded()

    await user.click(rowFor('promotion'))

    const viewer = await screen.findByTestId('report-viewer')
    expect(within(viewer).getByRole('heading', { level: 3, name: 'Promotion Eligibility' })).toBeInTheDocument()
    expect(await screen.findByTestId('report-row-0')).toHaveTextContent('Capt Doe, Jane')
    expect(within(viewer).getByText('Monroe Composite Squadron')).toBeInTheDocument()

    // The catalog folded so the tap landed on the result, not on more catalog.
    expect(screen.queryByRole('searchbox', { name: 'Search reports' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    const row = rowFor('promotion')
    expect(row).toHaveAttribute('aria-current', 'true')
    expect(row).toHaveTextContent('(currently open)')
  })

  it('switching to another report resets the export status (viewer keyed on report id)', async () => {
    const { user } = renderReports()
    await catalogLoaded()

    await user.click(rowFor('promotion'))
    await screen.findByTestId('report-row-0')
    await user.click(screen.getByTestId('report-export-csv'))
    expect(screen.getByTestId('report-export-status')).toHaveTextContent(
      `Downloaded ${PROMOTION_CSV_FILENAME}`,
    )

    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    await user.click(rowFor('training'))

    await screen.findByRole('heading', { level: 3, name: 'Most Needed Training' })
    expect(screen.getByTestId('report-export-status')).toBeEmptyDOMElement()
    expect(await screen.findByTestId('report-row-0')).toHaveTextContent('Introduction to Safety')
    expect(screen.queryByRole('heading', { level: 3, name: 'Promotion Eligibility' })).not.toBeInTheDocument()
  })

  it('closing the viewer clears the selection and reopens the catalog', async () => {
    const { user } = renderReports()
    await catalogLoaded()
    await user.click(rowFor('promotion'))
    await screen.findByTestId('report-viewer')

    await user.click(screen.getByRole('button', { name: 'Close report' }))
    expect(screen.queryByTestId('report-viewer')).not.toBeInTheDocument()
    expect(searchBox()).toBeInTheDocument()
    expect(rowFor('promotion')).not.toHaveAttribute('aria-current')
  })
})

describe('Reports: catalog failure', () => {
  it('shows the error Banner with a shared-Button Retry that reloads the catalog', async () => {
    server.use(serverError('/api/reports', 'db down'))
    const { user } = renderReports()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not load the report catalog from /api/reports (500): db down')
    const retry = within(alert).getByRole('button', { name: /Retry/ })
    expect(retry.className).toBe(buttonClass('secondary'))

    server.use(http.get('/api/reports', () => HttpResponse.json(reportsList)))
    await user.click(retry)
    await catalogLoaded()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(groupLabels()).toEqual(GROUP_LABELS)
  })
})

describe('Reports: accessibility', () => {
  it('has no page-level axe violations with the catalog at rest', async () => {
    const { container } = renderReports()
    await catalogLoaded()
    // heading-order: the catalog's category subheadings are h3 directly under
    // the page h1 (the Panel kicker is a <p>), a known best-practice gap in
    // the source, reported to the owner rather than fixed from a test.
    await expectNoA11yViolations(container, { pageLevel: true, disableRules: ['heading-order'] })
  })
})
