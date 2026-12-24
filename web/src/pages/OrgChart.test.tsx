/*
 * Org Chart page (pages/OrgChart.tsx). The desktop canvas is a horizontally
 * scrolled overflow container whose content can run 27x the window (a Wing
 * tree), so the page's contract is about what stays readable: the title band
 * lives OUTSIDE the canvas (inside it would park at x = -17,750 once the root
 * is centred) and its export-only twin is mounted only during a capture; the
 * overflow bar states the hidden extent in words with edge controls; centring
 * puts the root under the eye on load and again when an expansion pushes it
 * off screen, but never yanks a reader who has scrolled away on purpose
 * (the `wasInView && !rootInView()` decision, OrgChart.tsx ~793).
 *
 * jsdom has no layout, so the geometry that drives all of this is supplied
 * (TEST_PLAN.md, jsdom limitations): scrollWidth/clientWidth are overridden on
 * Element.prototype and answer only for the canvas; getBoundingClientRect
 * answers for the canvas and the root box from a mutable fixture in which the
 * root's viewport position follows the canvas's real scrollLeft (jsdom stores
 * assignments to scrollLeft, so centring is observable on the element);
 * Element.scrollBy is stubbed (absent in jsdom); requestAnimationFrame runs
 * synchronously so the page's nested-rAF effects settle inside the commit.
 * The PDF stack and html2canvas are mocked and the clock is fixed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expectNoA11yViolations } from '../test/axe'
import { SQUADRON_ORGID, WING_ORGID } from '../test/fixtures'
import {
  COMMANDER_CAPID,
  handlers as pagesReportsHandlers,
  memberProfileNotServed,
  orgChartEmpty,
  ORGCHART_ROOT_ID,
  orgChartSquadron,
} from '../test/fixtures/pages-reports'
import { http, HttpResponse, server } from '../test/msw'
import { renderWithProviders } from '../test/render'
import OrgChart from './OrgChart'

const pdf = vi.hoisted(() => ({
  save: vi.fn<(filename: string) => void>(),
  autoTable: vi.fn(),
}))

vi.mock('jspdf', () => {
  class FakeJsPdf {
    internal = { pageSize: { getWidth: () => 297, getHeight: () => 210 } }
    setFontSize(): void {}
    setFont(): void {}
    text(): void {}
    addPage(): void {}
    addImage(): void {}
    save(filename: string): void {
      pdf.save(filename)
    }
  }
  return { jsPDF: FakeJsPdf }
})
vi.mock('jspdf-autotable', () => ({ default: pdf.autoTable }))
vi.mock('html2canvas', () => ({ default: vi.fn() }))

// --- Fixed clock ----------------------------------------------------------------

const NOW = new Date('2026-09-02T15:00:00Z')
const GENERATED_LABEL = NOW.toLocaleDateString(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

// --- Supplied geometry --------------------------------------------------------------
//
// The canvas is a 1000px viewport onto a 3000px tree by default (a third fits).
// The root box is w-60 (240px). ROOT_CENTRED_X puts its centre at the canvas
// centre when scrollLeft is 0, so centring on load is a no-op; ROOT_FAR_X puts
// the whole box past the viewport's right edge, the "tree relaid out and the
// commander went off screen" case.

const ROOT_BOX_WIDTH = 240
const ROOT_CENTRED_X = 380
const ROOT_FAR_X = 1400
const geo = { scrollWidth: 3000, clientWidth: 1000, rootContentX: ROOT_CENTRED_X }

const CANVAS_SELECTOR = '[data-testid="orgchart-canvas"]'
const isCanvas = (el: Element) => el.getAttribute('data-testid') === 'orgchart-canvas'
const isRootBox = (el: Element) => el.getAttribute('data-testid') === `orgchart-node-${ORGCHART_ROOT_ID}`

function rect(left: number, width: number): DOMRect {
  const r = { x: left, y: 0, left, top: 0, right: left + width, bottom: 100, width, height: 100 }
  return { ...r, toJSON: () => r } as DOMRect
}

const savedAccessors = new Map<string, PropertyDescriptor | undefined>()
function overrideAccessor(name: 'scrollWidth' | 'clientWidth', get: (el: Element) => number): void {
  savedAccessors.set(name, Object.getOwnPropertyDescriptor(Element.prototype, name))
  Object.defineProperty(Element.prototype, name, {
    configurable: true,
    get(this: Element) {
      return get(this)
    },
  })
}
function restoreAccessors(): void {
  for (const [name, desc] of savedAccessors) {
    if (desc) Object.defineProperty(Element.prototype, name, desc)
    else delete (Element.prototype as unknown as Record<string, unknown>)[name]
  }
  savedAccessors.clear()
}

let scrollBy: ReturnType<typeof vi.fn>

function renderOrgChart(search = `?orgid=${SQUADRON_ORGID}`) {
  return renderWithProviders(
    <main>
      <OrgChart />
    </main>,
    { route: `/orgchart${search}` },
  )
}

const canvasLoaded = () => screen.findByTestId('orgchart-canvas')
const overflowBar = () => screen.findByTestId('orgchart-overflow-bar')
const headerBand = () => screen.getByTestId('orgchart-header-band')
const nodeToggle = (title: string) => screen.getByRole('button', { name: title })

/** Let the post-commit effects and their state updates settle. */
const settle = () => act(async () => {})

beforeEach(() => {
  server.use(...pagesReportsHandlers)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)

  geo.scrollWidth = 3000
  geo.clientWidth = 1000
  geo.rootContentX = ROOT_CENTRED_X
  overrideAccessor('scrollWidth', el => (isCanvas(el) ? geo.scrollWidth : 0))
  overrideAccessor('clientWidth', el => (isCanvas(el) ? geo.clientWidth : 0))
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (isCanvas(this)) return rect(0, geo.clientWidth)
    if (isRootBox(this)) {
      const scrollLeft = this.closest(CANVAS_SELECTOR)?.scrollLeft ?? 0
      return rect(geo.rootContentX - scrollLeft, ROOT_BOX_WIDTH)
    }
    return rect(0, 0)
  })

  scrollBy = vi.fn()
  Object.defineProperty(Element.prototype, 'scrollBy', { configurable: true, writable: true, value: scrollBy })

  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback): number => {
    cb(0)
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', (): void => undefined)
})

afterEach(() => {
  restoreAccessors()
  delete (Element.prototype as unknown as Record<string, unknown>)['scrollBy']
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('OrgChart: header band', () => {
  it('renders the live band OUTSIDE the scroll canvas, with the export copy absent at rest', async () => {
    renderOrgChart()
    const canvas = await canvasLoaded()

    const band = headerBand()
    expect(canvas.contains(band)).toBe(false)
    expect(band).toHaveTextContent('MONROE COMPOSITE SQUADRON')
    expect(band).toHaveTextContent('Vacant hidden')
    expect(band).toHaveTextContent(`Generated ${GENERATED_LABEL}`)
    expect(screen.queryByTestId('orgchart-export-band')).not.toBeInTheDocument()
  })

  it('reflects the filters in the band summary and the tree', async () => {
    const { user } = renderOrgChart()
    await canvasLoaded()
    // Hide Vacant defaults on: the vacant deputy for seniors is not drawn.
    expect(screen.queryByTestId('orgchart-node-cds')).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Hide Vacant Positions' }))
    const cds = await screen.findByTestId('orgchart-node-cds')
    expect(within(cds).getByText('Vacant')).toBeInTheDocument()
    expect(headerBand()).toHaveTextContent('Vacant shown')

    await user.click(screen.getByRole('checkbox', { name: 'Command Chain Only' }))
    expect(headerBand()).toHaveTextContent('Vacant shown / Command chain only')
    await waitFor(() => expect(screen.queryByTestId('orgchart-node-it')).not.toBeInTheDocument())
    expect(screen.getByTestId('orgchart-node-deputy')).toBeInTheDocument()
    expect(screen.getByTestId('orgchart-node-ccmdr')).toBeInTheDocument()
  })

  it('names the wing scope with sub-units and keeps per-unit command nodes under Command Chain Only', async () => {
    const { user } = renderOrgChart(`?orgid=${WING_ORGID}&descendants=1`)
    await canvasLoaded()
    expect(headerBand()).toHaveTextContent('MICHIGAN WING HQ (including sub-units)')

    await user.click(screen.getByRole('checkbox', { name: 'Command Chain Only' }))
    await waitFor(() => expect(screen.queryByTestId('orgchart-node-pao')).not.toBeInTheDocument())
    expect(screen.getByTestId('orgchart-node-group_cmdr_2001')).toBeInTheDocument()
  })
})

describe('OrgChart: overflow bar and edge controls', () => {
  it('states how much of the chart fits when the tree is wider than the canvas', async () => {
    renderOrgChart()
    await canvasLoaded()

    const bar = await overflowBar()
    expect(bar).toHaveTextContent('About 33% of this chart fits the window.')
    expect(bar).toHaveTextContent('More positions continue to the right.')
    expect(within(bar).getByRole('button', { name: /Scroll left/ })).toBeDisabled()
    expect(within(bar).getByRole('button', { name: /Scroll right/ })).toBeEnabled()
    expect(within(bar).getByRole('button', { name: /Recenter/ })).toBeEnabled()
    expect(screen.getByRole('checkbox', { name: 'Fit to Width' })).toBeEnabled()
  })

  it('is absent, and Fit to Width disabled, when the tree fits the window', async () => {
    geo.scrollWidth = geo.clientWidth
    renderOrgChart()
    await canvasLoaded()
    await settle()

    expect(screen.queryByTestId('orgchart-overflow-bar')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Fit to Width' })).toBeDisabled()
  })

  it('Fit to Width toggles once enabled', async () => {
    const { user } = renderOrgChart()
    await canvasLoaded()
    await overflowBar()

    const fit = screen.getByRole('checkbox', { name: 'Fit to Width' })
    expect(fit).not.toBeChecked()
    await user.click(fit)
    expect(fit).toBeChecked()
  })

  it('edge buttons scroll by most of a viewport and follow the scroll position', async () => {
    const { user } = renderOrgChart()
    const canvas = await canvasLoaded()
    const bar = await overflowBar()

    await user.click(within(bar).getByRole('button', { name: /Scroll right/ }))
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: 0.8 * geo.clientWidth }))

    // The browser scrolls; the bar re-reads the edges.
    canvas.scrollLeft = 800
    fireEvent.scroll(canvas)
    expect(bar).toHaveTextContent('More positions continue to the left and right.')
    expect(within(bar).getByRole('button', { name: /Scroll left/ })).toBeEnabled()
    expect(within(bar).getByRole('button', { name: /Scroll right/ })).toBeEnabled()

    canvas.scrollLeft = geo.scrollWidth - geo.clientWidth
    fireEvent.scroll(canvas)
    expect(bar).toHaveTextContent('More positions continue to the left.')
    expect(within(bar).getByRole('button', { name: /Scroll right/ })).toBeDisabled()
    // Same fact while scrolling: the fitted share is layout, not position.
    expect(bar).toHaveTextContent('About 33% of this chart fits the window.')
  })

  it('Recenter brings a far-off root back under the eye', async () => {
    const { user } = renderOrgChart()
    const canvas = await canvasLoaded()
    const bar = await overflowBar()

    // Reader wandered right; the root is well off the viewport's left edge.
    canvas.scrollLeft = 1900
    fireEvent.scroll(canvas)
    await user.click(within(bar).getByRole('button', { name: /Recenter/ }))

    expect(canvas.scrollLeft).toBe(0)
    expect(bar).toHaveTextContent('More positions continue to the right.')
  })
})

describe('OrgChart: centring on the root', () => {
  it('leaves scrollLeft alone on load when the root is already in view', async () => {
    renderOrgChart()
    const canvas = await canvasLoaded()
    await overflowBar()
    expect(canvas.scrollLeft).toBe(0)
  })

  it('centres the root on load when it starts off screen (a Wing tree must not open on blank canvas)', async () => {
    geo.rootContentX = ROOT_FAR_X
    renderOrgChart()
    const canvas = await canvasLoaded()
    await overflowBar()
    expect(canvas.scrollLeft).toBeGreaterThan(0)
  })

  it('re-runs when the expansion state changes: Collapse all then Expand all recentre rather than leaving scrollLeft 0', async () => {
    const { user } = renderOrgChart()
    const canvas = await canvasLoaded()
    await overflowBar()
    expect(canvas.scrollLeft).toBe(0)

    // The relayout moves the commander out past the viewport.
    geo.rootContentX = ROOT_FAR_X
    await user.click(screen.getByRole('button', { name: 'Collapse all' }))
    const afterCollapse = canvas.scrollLeft
    expect(afterCollapse).toBeGreaterThan(0)

    // Expanding widens the tree again and shifts the root further right.
    geo.rootContentX = ROOT_FAR_X + 1000
    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(canvas.scrollLeft).toBeGreaterThan(afterCollapse)
    expect(screen.getByTestId('orgchart-node-deputy')).toBeInTheDocument()
  })

  it('a single toggle recentres only when it pushed a visible root off screen', async () => {
    const { user } = renderOrgChart()
    const canvas = await canvasLoaded()
    await overflowBar()

    // Collapsing the root leaves it where it was: no move.
    await user.click(nodeToggle('Squadron Commander'))
    expect(canvas.scrollLeft).toBe(0)

    // Re-expanding relays the tree and the root lands off screen: recentre.
    geo.rootContentX = ROOT_FAR_X
    await user.click(nodeToggle('Squadron Commander'))
    expect(canvas.scrollLeft).toBeGreaterThan(0)
  })

  it('never yanks a reader who scrolled away from the root on purpose', async () => {
    const { user } = renderOrgChart()
    const canvas = await canvasLoaded()
    await overflowBar()

    canvas.scrollLeft = 900
    fireEvent.scroll(canvas)

    await user.click(nodeToggle('Squadron Commander'))
    expect(canvas.scrollLeft).toBe(900)
    await user.click(nodeToggle('Squadron Commander'))
    expect(canvas.scrollLeft).toBe(900)
  })
})

describe('OrgChart: nodes and members', () => {
  it('the per-node toggle is a named button reporting aria-expanded and hides the subtree', async () => {
    const { user } = renderOrgChart()
    await canvasLoaded()

    const toggle = nodeToggle('Squadron Commander')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('orgchart-node-deputy')).toBeInTheDocument()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('orgchart-node-deputy')).not.toBeInTheDocument()
  })

  it('Expand all / Collapse all is the shared control and drives every toggle', async () => {
    const { user } = renderOrgChart()
    await canvasLoaded()

    await user.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(nodeToggle('Squadron Commander')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('orgchart-node-deputy')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(nodeToggle('Squadron Commander')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('orgchart-node-deputy')).toBeInTheDocument()
  })

  it('clicking a member opens the shared MemberProfileModal for that CAPID', async () => {
    const requested: number[] = []
    server.use(memberProfileNotServed(capid => requested.push(capid)))
    const { user } = renderOrgChart()
    await canvasLoaded()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByTestId(`orgchart-member-${COMMANDER_CAPID}`))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAccessibleName('Member Profile')
    expect(within(dialog).getByTestId('member-profile-modal')).toBeInTheDocument()
    await waitFor(() => expect(requested).toEqual([COMMANDER_CAPID]))

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders the empty state when the server has no chart for the scope', async () => {
    server.use(http.get('/api/orgs/:orgid/orgchart', () => HttpResponse.json(orgChartEmpty)))
    renderOrgChart()
    expect(await screen.findByText('No organization data available')).toBeInTheDocument()
    expect(screen.queryByTestId('orgchart-canvas')).not.toBeInTheDocument()
  })
})

describe('OrgChart: PDF export', () => {
  it('saves a slugified, dated file with the flat position table honouring the filters', async () => {
    const { user } = renderOrgChart()
    await canvasLoaded()

    await user.click(screen.getByTestId('orgchart-export-pdf'))

    await waitFor(() =>
      expect(pdf.save).toHaveBeenCalledWith('monroe-composite-squadron-org-chart-2026-09-02.pdf'),
    )
    const table = pdf.autoTable.mock.calls[0]?.[1] as { body: string[][] } | undefined
    expect(table?.body.map(row => row[0]?.trim())).toEqual([
      'Squadron Commander',
      'Deputy Commander',
      "Commander's Staff",
      'Information Technology Officer',
      'Cadet Commander',
    ])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('OrgChart: accessibility', () => {
  it('has no page-level axe violations with the chart loaded', async () => {
    const { container } = renderOrgChart()
    await canvasLoaded()
    await overflowBar()
    await expectNoA11yViolations(container, { pageLevel: true })
  })
})

describe('OrgChart: coverage and position directory', () => {
  it('counts actual positions instead of grouping headers or extra assignees, independently of view filters', async () => {
    const { user } = renderOrgChart()
    await canvasLoaded()
    const summary = screen.getByTestId('orgchart-staffing-summary')
    const count = (label: string) => within(summary).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent
    expect(count('Positions')).toBe('5')
    expect(count('Staffed')).toBe('4')
    expect(count('Unfilled')).toBe('1')
    await user.click(screen.getByTestId('orgchart-toggle-command-chain'))
    await user.click(screen.getByTestId('orgchart-toggle-hide-vacant'))
    expect(count('Positions')).toBe('5')
    expect(count('Staffed')).toBe('4')
    expect(within(summary).getByText(/before view filters/)).toBeInTheDocument()
  })

  it('finds people by CAPID and opens their record from a result, returning focus when closed', async () => {
    const requested: number[] = []
    server.use(memberProfileNotServed(capid => requested.push(capid)))
    const { user } = renderOrgChart()
    await canvasLoaded()
    await user.type(screen.getByRole('searchbox', { name: 'Find a person or position' }), String(COMMANDER_CAPID))
    const results = screen.getByRole('region', { name: 'Position search results' })
    expect(within(results).getByRole('status')).toHaveTextContent('1 matching result')
    const member = within(results).getByRole('button', { name: 'Maj Rivera, Elena' })
    await user.click(member)
    await waitFor(() => expect(requested).toEqual([COMMANDER_CAPID]))
    await user.keyboard('{Escape}')
    expect(member).toHaveFocus()
  })

  it('searches positions under the current filters, with clear empty and reset states', async () => {
    const { user } = renderOrgChart()
    await canvasLoaded()
    const search = screen.getByRole('searchbox', { name: 'Find a person or position' })
    await user.type(search, 'Information Technology')
    const results = screen.getByRole('region', { name: 'Position search results' })
    expect(within(results).getByText('Information Technology Officer')).toBeInTheDocument()
    expect(within(results).getByRole('button', { name: 'SMSgt Park, Jae' })).toBeInTheDocument()
    await user.click(screen.getByTestId('orgchart-toggle-command-chain'))
    expect(within(results).getByRole('status')).toHaveTextContent('0 matching results')
    expect(within(results).getByText(/adjust the chart filters/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear position search' }))
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(screen.queryByRole('region', { name: 'Position search results' })).not.toBeInTheDocument()
  })

  it('keeps unfilled positions searchable when vacancies are shown', async () => {
    const { user } = renderOrgChart('?orgid=490&showVacant=1')
    await canvasLoaded()
    await user.type(screen.getByRole('searchbox', { name: 'Find a person or position' }), 'Deputy Commander for Seniors')
    const results = screen.getByRole('region', { name: 'Position search results' })
    expect(within(results).getByText('Vacant')).toBeInTheDocument()
    expect(within(results).queryByRole('button')).not.toBeInTheDocument()
  })
})


it('excludes member collections from coverage and only shows the matched person in a collection search', async () => {
  const chart = { ...orgChartSquadron, orgchart: { ...orgChartSquadron.orgchart!, children: [
    ...orgChartSquadron.orgchart!.children,
    { id: 'additional_members', title: 'Additional Members (2)', type: 'senior', vacant: false, children: [], members: [
      { capid: 900100, display: 'Capt Synthetic, First', asst: false },
      { capid: 900200, display: 'Lt Synthetic, Second', asst: false },
    ] },
  ] } }
  server.use(http.get('/api/orgs/:orgid/orgchart', () => HttpResponse.json(chart)))
  const { user } = renderOrgChart()
  await canvasLoaded()
  const summary = screen.getByTestId('orgchart-staffing-summary')
  expect(within(summary).getByText('Positions', { selector: 'dt' }).nextElementSibling).toHaveTextContent('5')
  expect(within(summary).getByText('Staffed', { selector: 'dt' }).nextElementSibling).toHaveTextContent('4')
  await user.type(screen.getByRole('searchbox', { name: 'Find a person or position' }), '900200')
  const results = screen.getByRole('region', { name: 'Position search results' })
  expect(within(results).getByRole('button', { name: 'Lt Synthetic, Second' })).toBeInTheDocument()
  expect(within(results).queryByRole('button', { name: 'Capt Synthetic, First' })).not.toBeInTheDocument()
})
