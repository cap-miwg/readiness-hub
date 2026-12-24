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
  trainingResult,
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

  it('opens a task shortcut directly into the viewer and returns to the library', async () => {
    const { user } = renderReports()
    await catalogLoaded()
    await user.click(screen.getByTestId('report-shortcut-training'))
    expect(await screen.findByTestId('report-viewer')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Report catalog' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Browse reports' }))
    expect(searchBox()).toBeInTheDocument()
    expect(rowFor('training')).toHaveAttribute('aria-current', 'true')
    await user.click(screen.getByRole('button', { name: 'Return to open report' }))
    expect(await screen.findByTestId('report-viewer')).toBeInTheDocument()
  })

  it('opens a report URL directly without placing the catalog ahead of the output', async () => {
    renderReports('&report=training')
    expect(await screen.findByTestId('report-viewer')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Report catalog' })).not.toBeInTheDocument()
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

  it('shows category navigation and intersects multiple selected categories', async () => {
    const { user } = renderReports()
    await catalogLoaded()
    const categories = screen.getByRole('navigation', { name: 'Report categories' })
    await user.click(within(categories).getByRole('button', { name: /^Achievements/ }))
    expect(within(categories).getByRole('button', { name: /^Achievements/ })).toHaveAttribute('aria-pressed', 'true')
    expect(groupLabels()).toEqual([])
    expect(rowFor('cadet-no-promotion')).toBeInTheDocument()
    expect(screen.queryByTestId('report-generate-promotion')).not.toBeInTheDocument()
    await user.click(within(categories).getByRole('button', { name: /^Senior/ }))
    expect(screen.getByText('No reports match')).toBeInTheDocument()
    await user.click(within(categories).getByRole('button', { name: /^All reports/ }))
    expect(groupLabels()).toEqual(GROUP_LABELS)
  })

  it('reflects categories arriving in the URL in the navigation', async () => {
    renderReports('&tags=achievements')
    await screen.findByTestId('report-generate-cadet-no-promotion')
    expect(groupLabels()).toEqual([])
    expect(screen.getByRole('button', { name: /^Achievements/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('clears combined search and category filters together and preserves scope', async () => {
    const { user } = renderReports('&tags=senior&tags=cadet&q=zzz&descendants=1')
    await screen.findByText('No reports match')

    await user.click(screen.getByRole('button', { name: 'Clear search and categories' }))

    expect(groupLabels()).toEqual(GROUP_LABELS)
    expect(searchBox()).toHaveValue('')
    expect(screen.getByText(`${reportCatalog.length} reports`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^All reports/ })).toHaveAttribute('aria-pressed', 'true')
    const requested = vi.fn()
    server.use(http.get('/api/reports/training', ({ request }) => {
      requested(new URL(request.url).searchParams.toString())
      return HttpResponse.json({ ...trainingResult, scope: { ...trainingResult.scope, descendants: true } })
    }))
    await user.click(rowFor('training'))
    expect(await screen.findByTestId('report-viewer')).toHaveTextContent('including sub-units')
    expect(requested).toHaveBeenCalledWith(`orgid=${SQUADRON_ORGID}&descendants=1`)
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
    expect(within(viewer).getByRole('heading', { level: 2, name: 'Promotion Eligibility' })).toBeInTheDocument()
    expect(await screen.findByTestId('report-row-0')).toHaveTextContent('Capt Doe, Jane')
    expect(within(viewer).getByText('Monroe Composite Squadron')).toBeInTheDocument()

    // The catalog folded so the tap landed on the result, not on more catalog.
    expect(screen.queryByRole('searchbox', { name: 'Search reports' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Browse reports' }))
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

    await user.click(screen.getByRole('button', { name: 'Browse reports' }))
    await user.click(rowFor('training'))

    await screen.findByRole('heading', { level: 2, name: 'Most Needed Training' })
    expect(screen.getByTestId('report-export-status')).toBeEmptyDOMElement()
    expect(await screen.findByTestId('report-row-0')).toHaveTextContent('Introduction to Safety')
    expect(screen.queryByRole('heading', { level: 2, name: 'Promotion Eligibility' })).not.toBeInTheDocument()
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
    await expectNoA11yViolations(container, { pageLevel: true })
  })
})
