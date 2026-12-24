/*
 * Home page (TEST_PLAN.md area F, pages/Home.tsx): the greeting and its
 * CAPID-mailbox fallback, My Progress leading for a matched member with the
 * checklist aggregate and its quiet bars, My Unit leading for an unmatched
 * address, the What's New cap, the shared "see more" affordance, and the
 * plain-text announcement contract.
 *
 * Clock: 09:30 LOCAL on 2026-09-02, so greetingFor() reads "Good morning" in
 * every zone. Only Date is faked; timers stay real so react-query, MSW and
 * user-event keep working.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import Home from './Home'
import { buttonClass } from '../components/ui'
import { CHANGELOG_URL, WHATS_NEW, WHATS_NEW_CAP } from '../features/home/changelog'
import { longDate } from '../features/home/format'
import { expectNoA11yViolations } from '../test/axe'
import { findings, meMember, meta, myProgress, myProgressUnmatched } from '../test/fixtures'
import {
  announcementsHostile,
  handlers as pagesHomeHandlers,
  MEETING_LINE,
  UNIT_NAME,
} from '../test/fixtures/pages-home'
import { http, HttpResponse, server } from '../test/msw'
import { renderWithProviders } from '../test/render'

/*
 * changelog.ts inlines the repo-root CHANGELOG.md through Vite's `?raw`
 * import. Under vitest that file sits outside web/ and Vite's server.fs.allow
 * denies it ("Denied ID .../CHANGELOG.md?raw"), so the raw module is replaced
 * with a controlled changelog: five entries in the latest release (three under
 * one area, two under another) plus an older release, which is exactly the
 * shape the per-area cap (2) and the overall cap (3) have to cut down.
 */
vi.mock('../../../CHANGELOG.md?raw', () => ({
  default: [
    '# Changelog',
    '',
    '## 2.1.0',
    '',
    '### Home',
    '- Entry one.',
    '- Entry two.',
    '- Entry three, over the per-area cap.',
    '',
    '### Reports',
    '- Entry four.',
    '- Entry five, over the overall cap.',
    '',
    '## 2.0.0',
    '',
    '### Old',
    '- Old entry from the previous release.',
    '',
  ].join('\n'),
}))

const NOW = new Date(2026, 8, 2, 9, 30, 0)

function renderHome() {
  // The shell (Layout) wraps every page in <main>; the page-level axe rules
  // and the landmark structure assume it, so the test supplies the same wrapper.
  return renderWithProviders(
    <main>
      <Home />
    </main>,
    { route: '/?orgid=490' },
  )
}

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

describe('Home greeting', () => {
  it('greets a name mailbox by first name under the long-form dateline', async () => {
    renderHome()
    const heading = await screen.findByRole('heading', { level: 1, name: 'Good morning, Ada.' })
    const hero = screen.getByTestId('home-greeting')
    expect(hero).toContainElement(heading)
    // Locale-safe: the kicker is the same Intl rendering the page uses.
    expect(hero).toHaveTextContent(longDate(NOW))
  })

  it('falls back to the matched member record for a CAPID mailbox and never greets a number', async () => {
    // Belt and braces: the fixture must really be the numeric case.
    expect(meMember.name).toMatch(/^\d+$/)
    expect(meMember.email.split('@')[0]).toMatch(/^\d+$/)
    server.use(http.get('/api/me', () => HttpResponse.json(meMember)))

    renderHome()
    const heading = await screen.findByRole('heading', { level: 1, name: 'Good morning, Jane.' })
    expect(heading).not.toHaveTextContent('900010')
  })
})

describe('Home My Progress (matched member)', () => {
  it('leads the page and reads the checklist aggregate with a quiet bar beneath it', async () => {
    renderHome()
    const met = await screen.findByTestId('home-progress-checklist-met')
    expect(met).toHaveTextContent('1 of 3 requirements met')

    const progress = screen.getByTestId('home-progress')
    const unit = screen.getByTestId('home-unit')
    // My Progress comes FIRST in DOM order for a matched member.
    expect(progress.compareDocumentPosition(unit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // The bars are decorative restatements of the text beside them, so they
    // sit inside an aria-hidden wrapper: query with hidden: true.
    const bars = within(progress).getAllByRole('progressbar', { hidden: true })
    // One aggregate bar plus one per PENDING fractional row (two of the three).
    expect(bars).toHaveLength(3)
    const aggregate = nth(bars, 0)
    expect(aggregate).toHaveAttribute('aria-valuenow', '33')
    expect(aggregate).toHaveAttribute('aria-valuemin', '0')
    expect(aggregate).toHaveAttribute('aria-valuemax', '100')
    expect(aggregate.closest('[aria-hidden="true"]')).not.toBeNull()
    // The aggregate bar follows the "N of M" line.
    expect(met.compareDocumentPosition(aggregate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // Row bars: 30 of 48 months -> 63%, 7 of 12 tasks -> 58%; the met row has none.
    expect(nth(bars, 1)).toHaveAttribute('aria-valuenow', '63')
    expect(nth(bars, 2)).toHaveAttribute('aria-valuenow', '58')

    const list = within(progress).getByRole('list')
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(nth(rows, 0)).toHaveTextContent('Pending:')
    expect(nth(rows, 0)).toHaveTextContent('30 of 48 months')
    expect(nth(rows, 2)).toHaveTextContent('Done:')
    expect(within(nth(rows, 2)).queryByRole('progressbar', { hidden: true })).not.toBeInTheDocument()
  })

  it('states the next action as one sentence with time in grade as time remaining', async () => {
    renderHome()
    const lead = await screen.findByTestId('home-progress-next-action')
    expect(lead).toHaveTextContent(
      'Complete Level 3 of the Education and Training program; time in grade: 549 days remaining.',
    )
    expect(lead).not.toHaveTextContent('Remaining:')
    expect(lead).not.toHaveTextContent('is met in')
    // The three personal figures render beside it. A figure's value is also a
    // checklist row's detail ("30 of 48 months"), so values may appear twice.
    for (const f of myProgress.figures) {
      expect(screen.getByText(f.label)).toBeInTheDocument()
      expect(screen.getAllByText(f.value).length).toBeGreaterThan(0)
    }
  })

  it('describes the member unit with its meeting line, verdict link and three figures', async () => {
    renderHome()
    const verdict = await screen.findByTestId('home-unit-verdict')
    expect(verdict).toHaveTextContent('2 open findings')
    expect(screen.getByTestId('home-unit-findings')).toHaveAttribute('href', '/unit?orgid=490')

    const unit = screen.getByTestId('home-unit')
    expect(within(unit).getByRole('heading', { level: 3 })).toHaveTextContent(UNIT_NAME)
    expect(screen.getByTestId('home-unit-meeting')).toHaveTextContent(MEETING_LINE)
    expect(unit).toHaveTextContent('GLR-MI-104 · SQUADRON')
    // Members 29, Sustainability 72/100 Good, ES readiness 62/100 Fair.
    expect(within(unit).getByText('29')).toBeInTheDocument()
    expect(within(unit).getByText('72')).toBeInTheDocument()
    expect(within(unit).getByText('Good')).toBeInTheDocument()
    expect(within(unit).getByText('62')).toBeInTheDocument()
    expect(within(unit).getByText('Fair')).toBeInTheDocument()
    expect(within(unit).getByRole('button', { name: 'About Sustainability' })).toBeInTheDocument()
    expect(within(unit).getByRole('button', { name: 'About ES readiness' })).toBeInTheDocument()
  })

  it('gives the two "see more" section actions the same affordance', async () => {
    renderHome()
    const fullRecord = await screen.findByTestId('home-progress-full-record')
    const openUnit = await screen.findByTestId('home-hero-unit')
    expect(fullRecord).toHaveAccessibleName('Full record')
    expect(openUnit).toHaveAccessibleName('Open Unit Overview')
    expect(fullRecord).toHaveAttribute('href', '/seniors?orgid=490')
    expect(openUnit).toHaveAttribute('href', '/unit?orgid=490')
    // Same control, same drawing: the outline LinkButton at its default size.
    expect(fullRecord.className).toBe(openUnit.className)
    expect(fullRecord.className).toBe(buttonClass('outline', 'md'))
  })
})

describe('Home My Progress (unmatched address)', () => {
  beforeEach(() => {
    server.use(http.get('/api/me/progress', () => HttpResponse.json(myProgressUnmatched)))
  })

  it('renders one quiet line and lets My Unit lead', async () => {
    renderHome()
    const hint = await screen.findByTestId('home-progress-unmatched')
    expect(hint.tagName).toBe('P')
    expect(hint).toHaveTextContent(/could not be matched to a member record/)

    const progress = screen.getByTestId('home-progress')
    const unit = screen.getByTestId('home-unit')
    // The whole My Progress body is that single paragraph: no second
    // explanatory paragraph, no Full record action.
    expect(progress.querySelectorAll('p')).toHaveLength(1)
    expect(screen.queryByTestId('home-progress-full-record')).not.toBeInTheDocument()
    // My Unit renders ABOVE My Progress in DOM order.
    expect(unit.compareDocumentPosition(progress) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // And My Unit still resolves from the URL scope.
    await screen.findByTestId('home-unit-verdict')
    expect(screen.getByTestId('home-hero-unit')).toHaveAttribute('href', '/unit?orgid=490')
  })
})

describe("Home What's new, announcements and the data panel", () => {
  it("caps What's new at three entries and keeps the full changelog link", async () => {
    renderHome()
    const section = await screen.findByTestId('home-whats-new')
    // The mocked changelog carries five entries in the latest release; the
    // parser keeps two per area and three overall.
    expect(WHATS_NEW_CAP).toBe(3)
    expect(WHATS_NEW).toHaveLength(3)
    const items = within(section).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items.map(li => li.textContent)).toEqual([
      '2.1.0 · HomeEntry one.',
      '2.1.0 · HomeEntry two.',
      '2.1.0 · ReportsEntry four.',
    ])
    expect(section).not.toHaveTextContent('Entry three')
    expect(section).not.toHaveTextContent('Entry five')
    expect(section).not.toHaveTextContent('Old entry')
    const link = within(section).getByRole('link', { name: 'Full changelog' })
    expect(link).toHaveAttribute('href', CHANGELOG_URL)
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
  })

  it('renders announcement markup as inert text, never as HTML', async () => {
    server.use(http.get('/api/announcements', () => HttpResponse.json(announcementsHostile)))
    renderHome()
    const section = await screen.findByTestId('home-announcements')
    await within(section).findByText('<b>Encampment</b> applications open')
    expect(within(section).getByText(/<script>window\.__pwned=2<\/script>/)).toBeInTheDocument()
    expect(within(section).getByText(/<img src=x onerror=/)).toBeInTheDocument()
    expect(section.querySelector('script, img, b')).toBeNull()
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined()
    expect(section).toHaveTextContent('admin@example.org')
  })

  it('shows an empty announcements state when there are none', async () => {
    renderHome()
    const section = await screen.findByTestId('home-announcements')
    await within(section).findByText('No announcements.')
  })

  it('states the extract facts in the shared date voice and humanizes the cron', async () => {
    renderHome()
    const panel = await screen.findByTestId('home-about-data')
    await waitFor(() => expect(panel).toHaveTextContent('Daily at 04:00'))
    // Extract dates render on the UTC calendar day: build the expectation the
    // same way rather than hard-coding "Aug 28, 2026".
    const expectedExtract = new Date(meta.downloadDate ?? '').toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    })
    expect(within(panel).getByText('Current extract').parentElement).toHaveTextContent(expectedExtract)
    expect(panel).not.toHaveTextContent(/\d{4}-\d{2}-\d{2}T/)
    expect(screen.getByTestId('home-version')).toHaveTextContent('Readiness Hub vtest')
  })
})

describe('Home accessibility', () => {
  it('has no page-level axe violations once the personal and unit cards have loaded', async () => {
    const { container } = renderHome()
    await screen.findByTestId('home-progress-checklist-met')
    await screen.findByTestId('home-unit-verdict')
    await screen.findByTestId('home-whats-new')
    await expectNoA11yViolations(container, { pageLevel: true })
  })
})


describe('Home data trust and recovery', () => {
  it('does not describe handled findings as a clean unit', async () => {
    server.use(http.get('/api/orgs/:orgid/findings', () => HttpResponse.json({
      ...findings, findings: [], clearedFindings: [{ ...findings.findings[0], ack: {
        actorName: 'Test Member', reason: 'Follow-up assigned', createdAt: '2026-09-02T00:00:00Z',
      } }],
    })))
    renderHome()
    const verdict = await screen.findByTestId('home-unit-verdict')
    expect(verdict).toHaveTextContent('1 finding marked handled; source records may still need correction.')
    expect(verdict).not.toHaveTextContent(/healthy|clean/)
  })

  it('shows a failed findings check and recovers through its retry button', async () => {
    let failing = true
    server.use(http.get('/api/orgs/:orgid/findings', () => failing
      ? HttpResponse.json({ error: 'Temporarily unavailable' }, { status: 503 })
      : HttpResponse.json(findings)))
    const { user } = renderHome()
    await screen.findByText('Findings could not be checked. Unit readiness is unconfirmed.')
    failing = false
    await user.click(screen.getByRole('button', { name: 'Retry findings' }))
    expect(await screen.findByTestId('home-unit-verdict')).toHaveTextContent('2 open findings')
  })

  it('refreshes dashboard requests without reloading the page', async () => {
    let requests = 0
    server.use(http.get('/api/meta', () => { requests++; return HttpResponse.json(meta) }))
    const { user } = renderHome()
    await waitFor(() => expect(requests).toBe(1))
    await user.click(screen.getByRole('button', { name: 'Refresh data' }))
    await waitFor(() => expect(requests).toBe(2))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh data' })).toBeEnabled())
  })
})
