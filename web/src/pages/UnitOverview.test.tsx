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

describe('UnitOverview masthead', () => {
  it('renders the unit, its kicker, and the four figures with an InfoDot each', async () => {
    await renderUnit()
    const masthead = screen.getByTestId('overview-masthead')
    expect(within(masthead).getByRole('heading', { level: 1 })).toHaveTextContent(UNIT_NAME)
    expect(masthead).toHaveTextContent(`GLR-MI-104 · SQUADRON · ${MEETING_LINE}`)

    const members = within(masthead).getByTestId('overview-stat-total-members')
    expect(within(members).getByText('29')).toBeInTheDocument()
    expect(members).toHaveTextContent('+3 / 12 mo')

    const sustainability = within(masthead).getByTestId('overview-stat-sustainability')
    expect(within(sustainability).getByText('72')).toBeInTheDocument()
    expect(sustainability).toHaveTextContent('/100')
    expect(sustainability).toHaveTextContent('Good')

    const es = within(masthead).getByTestId('overview-stat-es-readiness')
    expect(within(es).getByText('62')).toBeInTheDocument()
    expect(es).toHaveTextContent('/100')
    expect(es).toHaveTextContent('Fair')

    const open = within(masthead).getByTestId('overview-stat-open-findings')
    await within(open).findByRole('link')

    const dots = within(masthead).getAllByRole('button', { name: /^About / })
    expect(dots.map(b => b.getAttribute('aria-label'))).toEqual([
      'About Members',
      'About Sustainability',
      'About ES readiness',
      'About Open findings',
    ])
    for (const dot of dots) expect(dot).toHaveAttribute('aria-expanded', 'false')

    // With an ACTION finding open, the queue link IS the verdict sentence:
    // the masthead does not restate it.
    expect(screen.queryByTestId('overview-verdict')).not.toBeInTheDocument()
  })

  it('makes the Open findings figure a jump link to the queue anchor', async () => {
    await renderUnit()
    const open = screen.getByTestId('overview-stat-open-findings')
    const link = await within(open).findByRole('link', {
      name: /2\s*open findings, jump to the Needs attention list/,
    })
    expect(link).toHaveAttribute('href', '#queue')
    expect(open).toHaveTextContent('Jump to the list')
    const queue = screen.getByTestId('findings-queue')
    expect(queue).toHaveAttribute('id', 'queue')
    expect(document.getElementById('queue')).toBe(queue)
  })
})

describe('UnitOverview Needs Attention', () => {
  it('renders Manage findings as a primary button with the ListChecks icon that opens the modal', async () => {
    const { user } = await renderUnit()
    const button = await screen.findByTestId('respond-findings-open')
    expect(button).toHaveAccessibleName('Manage findings')
    expect(button.className).toMatch(/\bbg-symbol\b/)
    expect(button.className).toBe(buttonClass('primary', 'sm'))
    const icon = button.querySelector('svg.lucide-list-checks')
    expect(icon).not.toBeNull()
    expect(icon).toHaveAttribute('aria-hidden', 'true')

    await user.click(button)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAccessibleName(`Manage findings for ${UNIT_NAME}`)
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
      expect(link.className).toBe(buttonClass('outline', 'sm'))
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
    expect(body).toHaveTextContent('1 completed level awaits approval in eServices')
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
    expect(within(body).getByText('Awaiting approval').parentElement).toHaveTextContent('None')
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
    expect(header).toHaveTextContent('No alerts')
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
