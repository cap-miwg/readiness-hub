/*
 * Area H: the accessibility sweep (TEST_PLAN.md section H).
 *
 * Every page renders inside the real Layout with realistic fixtures
 * (fixtures/a11y.ts) and is checked with axe-core with the page-level rules
 * on. Beyond axe, the sweep walks the keyboard paths axe cannot see: Tab
 * reaches a roster row, Enter opens the profile, Escape closes it and focus
 * RETURNS to the row; the same for Manage findings and the ES deep dive on
 * Unit Overview, and for the stacked (elevated) detail modals. It also asserts,
 * per page state, that every open dialog, button and link has an accessible
 * name and that nothing resets the base-layer focus ring.
 *
 * AXE CONTEXT. The checks run against `document.documentElement`, not the
 * render container. axe evaluates `region`, `landmark-one-main`,
 * `page-has-heading-one`, `bypass`, `html-has-lang` and `document-title` only
 * when the document root is in the context (their selector is
 * `html:not(html *)`, and `region` collapses regionless content up to the
 * children of <body>), so `expectNoA11yViolations(container, { pageLevel:
 * true })` silently skips exactly the rules page mode exists to keep on: a
 * page with no landmark at all passes it (verified on Login). To make the
 * document a fair stand-in for the real one, `lang` and the title are set to
 * what web/index.html ships.
 *
 * WHAT EACH RUN CHECKS: the 89 rules axe-core 4.13 enables by default, minus
 * `color-contrast` (test/axe.ts JSDOM_CANNOT: jsdom has no layout and no
 * rendering, so contrast is not computable). Nothing else is disabled. Rules
 * axe leaves off by default (target-size, p-as-heading, duplicate-id, ...) are
 * not covered, and rules that need geometry (scrollable-region-focusable) can
 * only pass here.
 *
 * Every state below is expected CLEAN. The first run of this sweep pinned five
 * genuine defects (unnamed progress bars, an unlabeled select and file input,
 * heading-order skips, a landmark-less Login) rather than disabling rules; all
 * five were then fixed in source, and a regression in any of them fails here.
 */
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import type { MeResponse } from '@shared/contracts'
import Layout from '../components/Layout'
import Admin from '../pages/Admin'
import Cadets from '../pages/Cadets'
import Home from '../pages/Home'
import Login from '../pages/Login'
import OrgChart from '../pages/OrgChart'
import Reports from '../pages/Reports'
import Seniors from '../pages/Seniors'
import UnitOverview from '../pages/UnitOverview'
import { expectNoA11yViolations } from './axe'
import { me as meDev, myProgressUnmatched, SQUADRON_ORGID, WING_ORGID } from './fixtures'
import {
  A11Y_NOW_ISO,
  a11yHandlers,
  CADET_CAPID,
  loginDevHandlers,
  loginGoogleHandlers,
  meGoogle,
  REPORT_ID,
  SENIOR_CAPID,
} from './fixtures/a11y'
import { http, HttpResponse, server } from './msw'
import { renderWithProviders } from './render'

// The PDF stack is lazy-imported only when an export runs, which the sweep
// never triggers; mocked so an accidental import can never touch the DOM.
vi.mock('html2canvas', () => ({ default: vi.fn() }))
vi.mock('jspdf', () => ({ jsPDF: vi.fn() }))
vi.mock('jspdf-autotable', () => ({ default: vi.fn() }))


// Whole pages with every section expanded are large DOMs; axe needs a few
// seconds per run in jsdom.
vi.setConfig({ testTimeout: 30_000 })

// --- Known defects (each pinned exactly where it shows) ---------------------

// --- Helpers ---------------------------------------------------------------

function renderInShell(ui: ReactElement, route: string, who: MeResponse = meGoogle) {
  return renderWithProviders(<Layout me={who}>{ui}</Layout>, { route })
}

/** The page has no axe violations at all (document context, page rules on). */
async function expectPageClean() {
  await expectNoA11yViolations(document.documentElement, { pageLevel: true })
}

/** Interactive controls a screen reader would announce; skips hidden subtrees. */
function visibleControls(root: ParentNode = document.body): HTMLElement[] {
  const all = root.querySelectorAll<HTMLElement>(
    'button, a[href], [role="button"], [role="link"], [role="tab"], [role="option"], [role="menuitem"], [role="menuitemcheckbox"]',
  )
  return [...all].filter(el => el.closest('[hidden], [aria-hidden="true"]') === null)
}

/** Every button and link on screen has an accessible name. */
function expectEveryControlNamed() {
  const controls = visibleControls()
  expect(controls.length).toBeGreaterThan(0)
  for (const el of controls) {
    expect(el, `unnamed <${el.tagName.toLowerCase()}> ${el.outerHTML.slice(0, 160)}`).toHaveAccessibleName()
  }
}

/** Every open dialog is named (Modal: aria-labelledby its title; popovers: aria-label). */
function expectEveryDialogNamed() {
  const dialogs = screen.getAllByRole('dialog')
  expect(dialogs.length).toBeGreaterThan(0)
  for (const d of dialogs) expect(d).toHaveAccessibleName()
}

/**
 * The product's one keyboard focus indicator is the base-layer :focus-visible
 * ring (index.css). A utility-layer `focus-visible:outline-none` would cancel
 * it silently, so no rendered element may carry the token. (Checked on
 * document.body so portalled layers count too.)
 */
function expectNoFocusRingReset() {
  const offenders = [...document.body.querySelectorAll<HTMLElement>('[class*="focus-visible:outline-none"]')]
  expect(offenders.map(el => el.outerHTML.slice(0, 160))).toEqual([])
}

/** The invariants that go beyond axe, run after each axe pass. */
function expectPageInvariants() {
  expectEveryControlNamed()
  expectNoFocusRingReset()
}

async function expectDialogClosed() {
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

// --- Fixed clock, document facts and fixtures -------------------------------

beforeEach(() => {
  // Date only: timers stay real so MSW, react-query and user-event behave.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(A11Y_NOW_ISO))
  // What web/index.html ships; without them html-has-lang and document-title
  // would report the test document rather than the app.
  document.documentElement.lang = 'en'
  document.title = 'Readiness Hub'
  server.use(...a11yHandlers)
})

afterEach(() => {
  vi.useRealTimers()
})

// --- Home ------------------------------------------------------------------

describe('Home', () => {
  it('matched member: My progress leads, checklist and unit verdict rendered', async () => {
    renderInShell(<Home />, `/?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId('home-progress-checklist-met')
    await screen.findByTestId('home-unit-verdict')
    await expectPageClean()
    expectPageInvariants()
  })

  it('unmatched user: the quiet hint and My unit leading', async () => {
    server.use(http.get('/api/me/progress', () => HttpResponse.json(myProgressUnmatched)))
    renderInShell(<Home />, `/?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId('home-progress-unmatched')
    await screen.findByTestId('home-unit-verdict')
    await expectPageClean()
    expectPageInvariants()
  })
})

// --- Unit Overview ---------------------------------------------------------

const SECTION_BODIES = [
  'recruiting-section',
  'es-readiness-section',
  'cadet-program-section',
  'pd-section',
  'personnel-section',
  'participation-section',
  'logistics-section',
  'adoption-section',
] as const

/** Render the overview and expand every collapsible section (bodies lazy-mount). */
async function renderOverviewExpanded(route: string) {
  const r = renderInShell(<UnitOverview />, route)
  await screen.findByTestId('overview-masthead')
  await screen.findByTestId('respond-findings-open')
  // The Workspace Adoption section only mounts once its sideload resolves, and
  // Expand all only reaches sections that exist when it is clicked.
  await screen.findByRole('button', { name: /Workspace Adoption/ })
  await r.user.click(screen.getByRole('button', { name: 'Expand all' }))
  for (const id of SECTION_BODIES) await screen.findByTestId(id)
  return r
}

describe('Unit Overview', () => {
  it('squadron self scope, every section expanded', async () => {
    await renderOverviewExpanded(`/unit?orgid=${SQUADRON_ORGID}`)
    await expectPageClean()
    expectPageInvariants()
  })

  it('wing aggregate scope (comparison table), every section expanded', async () => {
    await renderOverviewExpanded(`/unit?orgid=${WING_ORGID}&descendants=1`)
    await screen.findByTestId('comparison-table')
    await expectPageClean()
    expectPageInvariants()
  })

  it('Manage findings: keyboard open moves focus into the named dialog, Escape returns it', async () => {
    const { user } = await renderOverviewExpanded(`/unit?orgid=${SQUADRON_ORGID}`)
    const manage = screen.getByTestId('respond-findings-open')
    manage.focus()
    await user.keyboard('{Enter}')

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAccessibleName('Manage findings')
    expect(dialog).toHaveAccessibleDescription('MONROE COMPOSITE SQUADRON')
    expect(dialog).toHaveFocus()
    expect(screen.getByTestId('respond-findings-modal')).toBeInTheDocument()
    expect(screen.getByTestId('respond-findings-handled-list')).toBeInTheDocument()
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()

    await user.keyboard('{Escape}')
    await expectDialogClosed()
    expect(manage).toHaveFocus()
  })

  it('ES deep dive: keyboard open lands in the named dialog on Overview, Escape returns focus', async () => {
    const { user } = await renderOverviewExpanded(`/unit?orgid=${SQUADRON_ORGID}`)
    const open = screen.getByTestId('es-deep-dive-button')
    open.focus()
    await user.keyboard('{Enter}')

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAccessibleName('Emergency Services Readiness')
    expect(dialog).toHaveFocus()
    expect(screen.getByTestId('es-deep-dive-modal')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()

    await user.keyboard('{Escape}')
    await expectDialogClosed()
    expect(open).toHaveFocus()
  })

  it.each([
    { tab: 'ES Roster' },
    { tab: 'Qualifications' },
    { tab: 'Expirations' },
    { tab: 'Pipeline' },
    { tab: 'Insights' },
  ])('ES deep dive, $tab tab', async ({ tab }) => {
    const { user } = await renderOverviewExpanded(`/unit?orgid=${SQUADRON_ORGID}`)
    await user.click(screen.getByTestId('es-deep-dive-button'))
    await screen.findByRole('dialog')
    await user.click(screen.getByRole('tab', { name: tab }))
    expect(screen.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true')
    await expectPageClean()
    expectPageInvariants()
  })

  it('inline verdict links open the deep dive on the tab that answers them', async () => {
    const { user } = await renderOverviewExpanded(`/unit?orgid=${SQUADRON_ORGID}`)
    const link = screen.getByTestId('es-spof-link')
    link.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveFocus()
    expect(screen.getByRole('tab', { name: 'Insights' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Escape}')
    await expectDialogClosed()
    expect(link).toHaveFocus()
  })
})

// --- Rosters ---------------------------------------------------------------

/**
 * The DataTable keyboard contract on a real page: from the last sortable
 * header, one Tab lands on the first row's open control; Enter opens the
 * profile with focus in the dialog; Escape closes it and focus returns to that
 * same row control.
 */
async function walkRosterKeyboardPath(
  user: ReturnType<typeof renderWithProviders>['user'],
  rowTestId: string,
  expectedDialogName: string,
  loadedMarker: () => Promise<unknown>,
) {
  const lastHeader = screen.getByRole('button', { name: 'ES' })
  lastHeader.focus()
  await user.tab()
  const rowButton = screen.getByTestId(rowTestId).closest('button')
  expect(rowButton, 'the first cell of a clickable row is a real button').not.toBeNull()
  expect(rowButton).toHaveFocus()

  await user.keyboard('{Enter}')
  const dialog = await screen.findByRole('dialog')
  expect(dialog).toHaveFocus()
  await loadedMarker()
  expect(dialog).toHaveAccessibleName(expectedDialogName)
  expectEveryDialogNamed()
  await expectPageClean()
  expectPageInvariants()

  await user.keyboard('{Escape}')
  await expectDialogClosed()
  expect(rowButton).toHaveFocus()
}

describe('Seniors', () => {
  it('default progress cards', async () => {
    renderInShell(<Seniors />, `/seniors?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId(`brief-card-${SENIOR_CAPID}`)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await expectPageClean()
    expectPageInvariants()
  })

  it('roster with filters, tiles and level chips', async () => {
    renderInShell(<Seniors />, `/seniors?orgid=${SQUADRON_ORGID}&view=roster&filters=1`)
    await screen.findByTestId(`senior-row-${SENIOR_CAPID}`)
    await expectPageClean()
    expectPageInvariants()
  })

  it('keyboard: Tab to a row, Enter opens the profile, Escape returns focus to the row', async () => {
    const { user } = renderInShell(<Seniors />, `/seniors?orgid=${SQUADRON_ORGID}&view=roster&filters=1`)
    await screen.findByTestId(`senior-row-${SENIOR_CAPID}`)
    await walkRosterKeyboardPath(
      user,
      `senior-row-${SENIOR_CAPID}`,
      'Capt Doe, Jane',
      () => screen.findByRole('heading', { name: 'Education and Training' }),
    )
  })

  it('stacked detail modals over the profile: Level Detail and the ES skill tree', async () => {
    const { user } = renderInShell(<Seniors />, `/seniors?orgid=${SQUADRON_ORGID}&view=roster&filters=1`)
    await screen.findByTestId(`senior-row-${SENIOR_CAPID}`)
    const rowButton = screen.getByTestId(`senior-row-${SENIOR_CAPID}`).closest('button') as HTMLButtonElement
    await user.click(rowButton)
    await screen.findByRole('heading', { name: 'Education and Training' })

    // Level detail (elevated modal). Escape
    // closes only the top layer and returns focus to the card that opened it.
    const levelCard = screen.getByTestId('profile-level-card-L3')
    levelCard.focus()
    await user.keyboard('{Enter}')
    await screen.findByTestId('level-detail-groups')
    expect(screen.getAllByRole('dialog')).toHaveLength(2)
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
    expect(levelCard).toHaveFocus()

    // ES skill tree (elevated modal).
    const treeButton = screen.getByTestId('es-skill-tree-open-55')
    treeButton.focus()
    await user.keyboard('{Enter}')
    await screen.findByTestId('es-prereq-tree')
    expect(screen.getAllByRole('dialog')).toHaveLength(2)
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
    expect(treeButton).toHaveFocus()

    await user.keyboard('{Escape}')
    await expectDialogClosed()
    expect(rowButton).toHaveFocus()
  })
})

describe('Cadets', () => {
  it('default progress cards', async () => {
    renderInShell(<Cadets />, `/cadets?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId(`brief-card-${CADET_CAPID}`)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await expectPageClean()
    expectPageInvariants()
  })

  it('roster with tiles, phase chips and blockers', async () => {
    renderInShell(<Cadets />, `/cadets?orgid=${SQUADRON_ORGID}&view=roster&filters=1`)
    await screen.findByTestId(`cadet-row-${CADET_CAPID}`)
    await expectPageClean()
    expectPageInvariants()
  })

  it('keyboard: Tab to a row, Enter opens the profile, Escape returns focus to the row', async () => {
    const { user } = renderInShell(<Cadets />, `/cadets?orgid=${SQUADRON_ORGID}&view=roster&filters=1`)
    await screen.findByTestId(`cadet-row-${CADET_CAPID}`)
    await walkRosterKeyboardPath(
      user,
      `cadet-row-${CADET_CAPID}`,
      'C/SSgt Adams, Casey',
      () => screen.findByTestId('cadet-timeline'),
    )
  })

  it('achievement detail stacked over the cadet profile', async () => {
    const { user } = renderInShell(<Cadets />, `/cadets?orgid=${SQUADRON_ORGID}&view=roster&filters=1`)
    await screen.findByTestId(`cadet-row-${CADET_CAPID}`)
    await user.click(screen.getByTestId(`cadet-row-${CADET_CAPID}`).closest('button') as HTMLButtonElement)
    const timeline = await screen.findByTestId('cadet-timeline')
    const chip = within(timeline).getByRole('button', { name: /^Achievement 5/ })
    chip.focus()
    await user.keyboard('{Enter}')
    await screen.findByTestId('cadet-achievement-groups')
    expect(screen.getAllByRole('dialog')).toHaveLength(2)
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1))
    expect(chip).toHaveFocus()
  })

  it('test night print view', async () => {
    renderInShell(<Cadets />, `/cadets?orgid=${SQUADRON_ORGID}&testNight=1`)
    await screen.findByTestId('cadet-test-night')
    await expectPageClean()
    expectPageInvariants()
  })
})

// --- Reports ---------------------------------------------------------------

describe('Reports', () => {
  it('resting catalog grouped by category', async () => {
    renderInShell(<Reports />, `/reports?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId(`report-card-${REPORT_ID}`)
    await expectPageClean()
    expectPageInvariants()
  })

  it('a report opened from the catalog (viewer with its result table)', async () => {
    const { user } = renderInShell(<Reports />, `/reports?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId(`report-card-${REPORT_ID}`)
    await user.click(screen.getByRole('button', { name: /ES Qualification Expirations/ }))
    await screen.findByTestId('report-viewer')
    await screen.findByTestId('report-row-0')
    await expectPageClean()
    expectPageInvariants()
  })

  it('a shared link: the linked report leads with the catalog collapsed', async () => {
    renderInShell(<Reports />, `/reports?orgid=${SQUADRON_ORGID}&report=${REPORT_ID}`)
    await screen.findByTestId('report-viewer')
    await screen.findByTestId('report-row-0')
    expect(screen.getByTestId('report-viewer')).toHaveTextContent('ES Qualification Expirations')
    expect(screen.queryByRole('region', { name: 'Report catalog' })).not.toBeInTheDocument()
    await expectPageClean()
    expectPageInvariants()
  })
})

// --- Org Chart -------------------------------------------------------------

describe('Org Chart', () => {
  it('tree, toolbar and position list', async () => {
    renderInShell(<OrgChart />, `/orgchart?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId('orgchart-canvas')
    await screen.findByTestId('orgchart-node-commander')
    await expectPageClean()
    expectPageInvariants()
  })

  it('member name opens the profile, Escape returns focus to the name', async () => {
    const { user } = renderInShell(<OrgChart />, `/orgchart?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId('orgchart-node-commander')
    const nameButton = screen.getAllByTestId(`orgchart-member-${SENIOR_CAPID}`)[0] as HTMLButtonElement
    nameButton.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveFocus()
    await screen.findByRole('heading', { name: 'Education and Training' })
    expect(dialog).toHaveAccessibleName('Capt Doe, Jane')
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()
    await user.keyboard('{Escape}')
    await expectDialogClosed()
    expect(nameButton).toHaveFocus()
  })
})

// --- Admin -----------------------------------------------------------------

const ADMIN_TABS: readonly { tab: string; marker: string }[] = [
  { tab: 'ingest', marker: 'ingest-zip-upload' },
  { tab: 'runs', marker: 'runs-row-41' },
  { tab: 'announcements', marker: 'announcement-row-1' },
  { tab: 'usage', marker: 'usage-active-7d' },
  { tab: 'settings', marker: 'settings-save' },
  { tab: 'audit', marker: 'audit-row-1' },
  { tab: 'security', marker: 'sessions-revoke-all' },
]

describe('Admin', () => {
  it.each(ADMIN_TABS)('$tab tab', async ({ tab, marker }) => {
    renderInShell(<Admin />, tab === 'ingest' ? '/admin' : `/admin?tab=${tab}`)
    await screen.findByTestId(marker)
    await expectPageClean()
    expectPageInvariants()
  })

  it('Runs: a run opened in its modal', async () => {
    const { user } = renderInShell(<Admin />, '/admin?tab=runs')
    await screen.findByTestId('runs-row-41')
    const rowButton = screen.getByTestId('runs-row-41').closest('button') as HTMLButtonElement
    rowButton.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAccessibleName('Ingest run 41 (fetch)')
    expect(dialog).toHaveFocus()
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()
    await user.keyboard('{Escape}')
    await expectDialogClosed()
    expect(rowButton).toHaveFocus()
  })

  it('Security: the revoke-all confirmation', async () => {
    const { user } = renderInShell(<Admin />, '/admin?tab=security')
    const revoke = await screen.findByTestId('sessions-revoke-all')
    revoke.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAccessibleName('Revoke all sessions?')
    expect(dialog).toHaveFocus()
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()
    await user.keyboard('{Escape}')
    await expectDialogClosed()
    expect(revoke).toHaveFocus()
  })

  it('viewer role: the denied state', async () => {
    const viewer: MeResponse = { ...meGoogle, role: 'viewer' }
    server.use(http.get('/api/me', () => HttpResponse.json(viewer)))
    renderInShell(<Admin />, '/admin', viewer)
    await screen.findByTestId('admin-denied')
    await expectPageClean()
    expectPageInvariants()
  })
})

// --- Login (outside the shell) ---------------------------------------------

describe('Login', () => {
  it('Google sign-in mode', async () => {
    server.use(...loginGoogleHandlers)
    renderWithProviders(<Login />, { route: '/login' })
    await screen.findByRole('link', { name: /Continue with Google/ })
    await expectPageClean()
    expectPageInvariants()
  })

  it('dev picker mode', async () => {
    server.use(...loginDevHandlers)
    renderWithProviders(<Login />, { route: '/login?error=session' })
    await screen.findByRole('button', { name: /Ada Admin/ })
    await expectPageClean()
    expectPageInvariants()
  })
})

// --- The shell itself ------------------------------------------------------

describe('Layout shell', () => {
  it('transient layers: account menu, unit scope panel, About the data popover', async () => {
    const { user } = renderInShell(<Home />, `/?orgid=${SQUADRON_ORGID}`)
    await screen.findByTestId('home-unit-verdict')

    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    expect(screen.getByRole('menuitem', { name: 'Admin' })).toBeInTheDocument()
    await expectPageClean()
    await user.keyboard('{Escape}')

    const scope = screen.getByRole('button', { name: /MI-104/ })
    await waitFor(() => expect(scope).toBeEnabled())
    await user.click(scope)
    const panel = screen.getByRole('dialog', { name: 'Unit scope' })
    expect(within(panel).getByRole('listbox', { name: 'Units' })).toBeInTheDocument()
    expectEveryDialogNamed()
    await expectPageClean()
    await user.keyboard('{Escape}')
    await expectDialogClosed()
    expect(scope).toHaveFocus()

    await user.click(screen.getByTestId('as-of-chip'))
    expect(screen.getByRole('dialog', { name: 'About the data' })).toBeInTheDocument()
    expectEveryDialogNamed()
    await expectPageClean()
    expectPageInvariants()
  })

  it('dev-auth mode banner (outside <main>, but a live region is not a landmark gap)', async () => {
    server.use(http.get('/api/me', () => HttpResponse.json(meDev)))
    renderInShell(<Home />, `/?orgid=${SQUADRON_ORGID}`, meDev)
    await screen.findByTestId('home-unit-verdict')
    expect(screen.getByText(/Development sign-in is active/)).toBeInTheDocument()
    await expectPageClean()
    expectPageInvariants()
  })
})
