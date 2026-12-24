/*
 * Unit Overview (TEST_PLAN.md area F, pages/UnitOverview.tsx): the masthead
 * figures and their InfoDots, the Needs Attention queue and its Manage
 * findings entry point, the collapsed-header signals for Professional
 * Development, Personnel and the Cadet Program, and the Section
 * expand/collapse machinery.
 *
 * Clock: 09:30 LOCAL on 2026-09-02. expirationBuckets compares UTC-midnight
 * expiration dates against this instant, so the fixture membership that lapsed
 * on 2026-08-15 is past due and the one expiring 2026-09-20 is within 30 days
 * in every zone. Only Date is faked; timers stay real.
 *
 * No react-chartjs-2 mock: nothing under src/ imports it. The strength chart
 * and the sparkline are hand-drawn SVG, so they render in jsdom as-is.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import UnitOverview from './UnitOverview'
import { buttonClass } from '../components/ui'
import { expectNoA11yViolations } from '../test/axe'
import { findings } from '../test/fixtures'
import {
  cadetsEmpty,
  handlers as pagesHomeHandlers,
  MEETING_LINE,
  participationNotRecorded,
  seniorsOverviewQuiet,
  UNIT_NAME,
} from '../test/fixtures/pages-home'
import { http, HttpResponse, server } from '../test/msw'
import { renderWithProviders } from '../test/render'

const NOW = new Date(2026, 8, 2, 9, 30, 0)

async function renderUnit() {
  // The shell wraps every page in <main>; the page-level axe rules expect it.
  const result = renderWithProviders(
    <main>
      <UnitOverview />
    </main>,
    { route: '/unit?orgid=490' },
  )
  await screen.findByTestId('overview-masthead')
  return result
}

/** A collapsible Section's header: the button carrying aria-expanded/aria-controls. */
const sectionHeader = (title: RegExp) => screen.getByRole('button', { name: title })

/** Every Section header on the page (the InfoDot buttons also carry aria-expanded, so match on aria-controls). */
const allSectionHeaders = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLButtonElement>('button[aria-controls^="section-unit-"]'))

/** Index into a Testing Library result without a non-null assertion. */
function nth<T>(items: readonly T[], i: number): T {
  const v = items[i]
  if (v === undefined) throw new Error(`expected an element at index ${i}, found ${items.length}`)
  return v
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  server.use(...pagesHomeHandlers)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('UnitOverview action-first brief', () => {
  it('puts the queue before indicators and keeps meeting information in a disclosure', async () => {
    const { user } = await renderUnit()
    const masthead = screen.getByTestId('overview-masthead')
    expect(within(masthead).getByRole('heading', { level: 1 })).toHaveTextContent(UNIT_NAME)
    expect(masthead).toHaveTextContent('GLR-MI-104 · SQUADRON')
    const meeting = within(masthead).getByText(MEETING_LINE)
    expect(meeting).not.toBeVisible()
    await user.click(within(masthead).getByText('Meeting and office information'))
    expect(meeting).toBeVisible()
    const indicators = screen.getByTestId('overview-indicators')
    expect(screen.getByTestId('findings-queue').compareDocumentPosition(indicators) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(indicators).getByTestId('overview-stat-total-members')).toHaveTextContent('29')
    expect(within(indicators).getByTestId('overview-stat-total-members')).toHaveTextContent('+3 / 12 mo')
    expect(within(indicators).getByTestId('overview-stat-sustainability')).toHaveTextContent('72/100')
    expect(within(indicators).getByTestId('overview-stat-es-readiness')).toHaveTextContent('62/100')
    expect(within(indicators).getAllByRole('button', { name: /^About / })).toHaveLength(3)
    await user.click(within(indicators).getByRole('button', { name: 'About Sustainability' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('recruiting 25%, retention 35%, growth 25%, stability 15%')
  })

  it('reports the total open queue separately from the visible priorities', async () => {
    server.use(http.get('/api/orgs/:orgid/findings', () => HttpResponse.json({ ...findings, openFindingCount: 8 })))
    await renderUnit()
    expect(await screen.findByTestId('findings-summary')).toHaveTextContent('8 open findings')
    expect(screen.getByTestId('findings-summary')).toHaveTextContent('Showing the top 2 of 8 open findings.')
    expect(within(screen.getByTestId('findings-queue')).getAllByRole('listitem')).toHaveLength(2)
  })
})

describe('UnitOverview Needs Attention', () => {
  it('keeps Manage findings secondary to the first review action with the ListChecks icon that opens the modal', async () => {
    const { user } = await renderUnit()
    const button = await screen.findByTestId('respond-findings-open')
    expect(button).toHaveAccessibleName('Manage findings')
        expect(button.className).toBe(buttonClass('secondary', 'sm'))
    const icon = button.querySelector('svg.lucide-list-checks')
    expect(icon).not.toBeNull()
    expect(icon).toHaveAttribute('aria-hidden', 'true')

    await user.click(button)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAccessibleName("Manage findings")
    expect(dialog).toHaveAccessibleDescription(UNIT_NAME)
    expect(screen.getByTestId('respond-findings-modal')).toBeInTheDocument()
    expect(dialog).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('renders one row per finding with its category, sentence and outline action link', async () => {
    await renderUnit()
    const queue = screen.getByTestId('findings-queue')
    expect(within(queue).getByRole('heading', { level: 2 })).toHaveTextContent('Needs attention')
    const rows = await within(queue).findAllByRole('listitem')
    expect(rows).toHaveLength(findings.findings.length)

    for (const [i, finding] of findings.findings.entries()) {
      const row = nth(rows, i)
      expect(row).toHaveTextContent(finding.text)
      const link = within(row).getByRole('link', { name: finding.actionLabel })
      expect(link).toHaveAttribute('href', finding.href)
      expect(link.className).toBe(buttonClass(i === 0 ? 'primary' : 'outline', 'sm'))
      // The action wrapper stacks below the sentence on phones (FindingRow contract).
      expect(link.parentElement?.className).toMatch(/\bbasis-full\b/)
      expect(link.parentElement?.className).toMatch(/\bsm:basis-auto\b/)
    }
    expect(nth(rows, 0)).toHaveTextContent('Alert:')
    expect(nth(rows, 0)).toHaveTextContent('Action')
    expect(nth(rows, 1)).toHaveTextContent('Warning:')
    expect(nth(rows, 1)).toHaveTextContent('Watch')
  })
})

describe('UnitOverview Professional Development header', () => {
  it('shows "N awaiting approval" when a level is pending, never "Steady"', async () => {
    const { user } = await renderUnit()
    const header = sectionHeader(/Professional Development/)
    await waitFor(() => expect(header).toHaveTextContent('1 awaiting approval'))
    expect(header).toHaveTextContent('Planned:')
    expect(header).not.toHaveTextContent('Steady')

    await user.click(header)
    const body = await screen.findByTestId('pd-section')
    expect(body).toHaveTextContent('1 senior member has a level awaiting approval in eServices')
    expect(within(body).getByRole('link', { name: 'Open Senior Dashboard' })).toHaveAttribute(
      'href',
      '/seniors?orgid=490',
    )
    expect(screen.getByTestId('pd-level-L1')).toHaveTextContent('2/2')
  })

  it('shows "No alerts" when nothing is pending, never "Steady"', async () => {
    server.use(http.get('/api/orgs/:orgid/seniors', () => HttpResponse.json(seniorsOverviewQuiet)))
    const { user } = await renderUnit()
    const header = sectionHeader(/Professional Development/)
    await waitFor(() => expect(header).toHaveTextContent('No alerts'))
    expect(header).not.toHaveTextContent('Steady')
    expect(header).not.toHaveTextContent('awaiting approval')

    await user.click(header)
    const body = await screen.findByTestId('pd-section')
    expect(within(body).getByText('Awaiting approval').parentElement).toHaveTextContent('No pending level approvals recorded')
  })
})

describe('UnitOverview Personnel and Expirations', () => {
  it('leads the header with the past-due count and renders the Past due bucket with the scarlet verdict', async () => {
    const { user } = await renderUnit()
    const header = sectionHeader(/Personnel and Expirations/)
    await waitFor(() => expect(header).toHaveTextContent(/1\s*past due/))
    expect(header).toHaveTextContent('Alert:')
    expect(header).toHaveTextContent('Action')
    expect(header).not.toHaveTextContent('expiring soon')

    await user.click(header)
    const body = await screen.findByTestId('personnel-section')
    const pastDue = within(body).getByTestId('personnel-expired')
    expect(within(pastDue).getByText('1')).toBeInTheDocument()
    expect(within(pastDue).getByText('Expired')).toBeInTheDocument()
    expect(pastDue).toHaveTextContent('Alert:')
    expect(pastDue.querySelector('.bg-scarlet')).not.toBeNull()
    expect(within(pastDue).getByRole('button', { name: 'About Past due' })).toBeInTheDocument()
    // The cadet expiring 2026-09-20 lands in the 30-day bucket; the rest are empty.
    expect(within(within(body).getByTestId('personnel-expiring-30')).getByText('1')).toBeInTheDocument()
    expect(within(within(body).getByTestId('personnel-expiring-60')).getByText('0')).toBeInTheDocument()
    expect(within(within(body).getByTestId('personnel-expiring-90')).getByText('0')).toBeInTheDocument()
    expect(screen.getByTestId('personnel-open-renewal-report')).toHaveAttribute(
      'href',
      '/reports?report=membership-lapse&orgid=490',
    )
  })

  it('falls back to the expiring-soon count with no verdict when nothing has lapsed', async () => {
    server.use(http.get('/api/orgs/:orgid/seniors', () => HttpResponse.json(seniorsOverviewQuiet)))
    await renderUnit()
    const header = sectionHeader(/Personnel and Expirations/)
    await waitFor(() => expect(header).toHaveTextContent(/1\s*expiring soon/))
    expect(header).toHaveTextContent('No expired memberships')
    expect(header).not.toHaveTextContent('past due')
  })
})

describe('UnitOverview Cadet Program', () => {
  it('collapses to one neutral line for a cadet-less scope', async () => {
    server.use(http.get('/api/orgs/:orgid/cadets', () => HttpResponse.json(cadetsEmpty)))
    const { user } = await renderUnit()
    const header = sectionHeader(/Cadet Program/)
    await waitFor(() => expect(header).toHaveTextContent('No cadets'))
    expect(header).toHaveTextContent('Not recorded:')
    expect(header).not.toHaveTextContent('ready')

    await user.click(header)
    const body = await screen.findByTestId('cadet-program-section')
    expect(body).toHaveTextContent('No cadets in this scope.')
    expect(body.textContent?.trim()).toBe('No cadets in this scope.')
    expect(within(body).queryByText('Ready for promotion')).not.toBeInTheDocument()
    expect(within(body).queryByRole('link', { name: 'Open Cadet Dashboard' })).not.toBeInTheDocument()
  })

  it('renders the full body when cadets are in scope', async () => {
    const { user } = await renderUnit()
    const header = sectionHeader(/Cadet Program/)
    await waitFor(() => expect(header).toHaveTextContent(/1\s*ready/))
    expect(header).toHaveTextContent('No alerts')

    await user.click(header)
    const body = await screen.findByTestId('cadet-program-section')
    expect(within(body).getByText('Ready for promotion').parentElement).toHaveTextContent('1 awaiting a board')
    expect(within(body).getByText('Working requirements').parentElement).toHaveTextContent('1 in progress')
    expect(body).toHaveTextContent('Phase distribution')
    expect(within(body).getByRole('link', { name: 'Open Cadet Dashboard' })).toHaveAttribute(
      'href',
      '/cadets?orgid=490',
    )
  })
})

describe('UnitOverview sections', () => {
  it('toggle individually and all at once from Expand all / Collapse all', async () => {
    const { container, user } = await renderUnit()
    const headers = allSectionHeaders(container)
    // recruiting, es, cadet-program, pd, personnel, participation, logistics
    // (Workspace Adoption is absent: the adoption endpoint answers 404).
    expect(headers).toHaveLength(7)
    expect(screen.queryByRole('button', { name: /Workspace Adoption/ })).not.toBeInTheDocument()
    for (const h of headers) expect(h).toHaveAttribute('aria-expanded', 'false')
    // Bodies lazy-mount: nothing has rendered a section body yet.
    expect(screen.queryByTestId('pd-section')).not.toBeInTheDocument()

    const pd = sectionHeader(/Professional Development/)
    await user.click(pd)
    expect(pd).toHaveAttribute('aria-expanded', 'true')
    const body = await screen.findByTestId('pd-section')
    expect(body).toBeVisible()
    const controlled = pd.getAttribute('aria-controls')
    expect(controlled).not.toBeNull()
    expect(document.getElementById(controlled ?? '')).toContainElement(body)

    await user.click(pd)
    expect(pd).toHaveAttribute('aria-expanded', 'false')
    // Closed again: the body stays mounted but hidden.
    expect(screen.getByTestId('pd-section')).not.toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    for (const h of allSectionHeaders(container)) expect(h).toHaveAttribute('aria-expanded', 'true')
    for (const id of [
      'recruiting-section',
      'es-readiness-section',
      'cadet-program-section',
      'pd-section',
      'personnel-section',
      'participation-section',
      'logistics-section',
    ]) {
      expect(await screen.findByTestId(id)).toBeVisible()
    }

    await user.click(screen.getByRole('button', { name: 'Collapse all' }))
    for (const h of allSectionHeaders(container)) expect(h).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('recruiting-section')).not.toBeVisible()
  })

  it('reports NOT RECORDED neutrally for participation and logistics', async () => {
    await renderUnit()
    const participation = sectionHeader(/^Participation/)
    const logistics = sectionHeader(/^Logistics/)
    await waitFor(() => expect(participation).toHaveTextContent('Not recorded'))
    await waitFor(() => expect(logistics).toHaveTextContent('Not recorded'))
    expect(participation).not.toHaveTextContent('Alert:')
    expect(logistics).not.toHaveTextContent('Alert:')
  })
})

describe('UnitOverview accessibility', () => {
  it('has no page-level axe violations with every section expanded', async () => {
    const { container, user } = await renderUnit()
    await screen.findByTestId('respond-findings-open')
    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    await screen.findByTestId('recruiting-section')
    await screen.findByTestId('es-readiness-section')
    await screen.findByTestId('personnel-section')
    await expectNoA11yViolations(container, { pageLevel: true })
  })
})


describe('UnitOverview navigation and uncertainty', () => {
  it('does not call old attendance records a current clean result', async () => {
    server.use(http.get('/api/orgs/:orgid/participation', () => HttpResponse.json({
      ...participationNotRecorded, recorded: true,
    })))
    await renderUnit()
    const header = sectionHeader(/Participation/)
    await waitFor(() => expect(header).toHaveTextContent('No recent records'))
    expect(header).not.toHaveTextContent('No alerts')
  })

  it('opens and focuses a duty area, including selecting it again after collapse', async () => {
    const { user } = await renderUnit()
    const picker = screen.getByRole('combobox', { name: 'Jump to readiness area' })
    await user.selectOptions(picker, 'pd')
    const header = sectionHeader(/Professional Development/)
    await waitFor(() => expect(header).toHaveAttribute('aria-expanded', 'true'))
    await waitFor(() => expect(header).toHaveFocus())
    await user.click(header)
    expect(header).toHaveAttribute('aria-expanded', 'false')
    await user.selectOptions(picker, 'pd')
    await waitFor(() => expect(header).toHaveAttribute('aria-expanded', 'true'))
  })

  it('exposes an unavailable roster in its collapsed header and retries the request', async () => {
    let failing = true
    server.use(http.get('/api/orgs/:orgid/seniors', () => failing
      ? HttpResponse.json({ error: 'Temporarily unavailable' }, { status: 503 })
      : HttpResponse.json(seniorsOverviewQuiet)))
    const { user } = await renderUnit()
    const header = sectionHeader(/Professional Development/)
    await waitFor(() => expect(header).toHaveTextContent('Unavailable'))
    expect(header).toHaveAttribute('aria-expanded', 'false')
    await user.click(header)
    failing = false
    await user.click(screen.getByRole('button', { name: 'Retry senior roster' }))
    await waitFor(() => expect(header).toHaveTextContent('No alerts'))
    expect(header).not.toHaveTextContent('Unavailable')
  })

  it('never calls handled findings a healthy unit', async () => {
    server.use(http.get('/api/orgs/:orgid/findings', () => HttpResponse.json({
      ...findings, findings: [], openFindingCount: 0,
      clearedFindings: [{ ...findings.findings[0], ack: { actorName: 'Test Member', reason: 'Follow-up assigned', createdAt: '2026-09-02T00:00:00Z' } }],
    })))
    await renderUnit()
    const summary = await screen.findByTestId('findings-summary')
    expect(summary).toHaveTextContent('No open findings')
    expect(summary).toHaveTextContent('1 finding marked handled; source records may still need correction.')
    expect(screen.getByTestId('overview-masthead')).not.toHaveTextContent(/healthy|clean/)
    expect(screen.getByTestId('findings-queue')).not.toHaveTextContent(/unit is healthy|everything reads clean/)
  })
})
