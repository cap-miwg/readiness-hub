/*
 * The shell header (TEST_PLAN.md area F, components/Layout.tsx): the brand
 * link yielding to a data-age verdict, the 44px touch-floor tokens on every
 * header control, the account menu, and the primary nav with its active route.
 *
 * Clock: 2026-08-30T21:00Z, 1h41m after fixtures.meta.lastIngestAt and well
 * inside the 26h staleness window, so the default chip is neutral and only
 * metaFailedRun carries a verdict. On the real clock the same fixture would
 * already read "aging" and the no-verdict case could never be exercised.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import type { MeResponse } from '@shared/contracts'
import Layout from './Layout'
import { expectNoA11yViolations } from '../test/axe'
import { me, meMember, metaFailedRun } from '../test/fixtures'
import { http, HttpResponse, server } from '../test/msw'
import { renderWithProviders } from '../test/render'

const NOW = new Date('2026-08-30T21:00:00Z')

function renderShell(who: MeResponse = me, route = '/?orgid=490') {
  return renderWithProviders(
    <Layout me={who}>
      <h1>Page</h1>
    </Layout>,
    { route },
  )
}

const brandLink = () => screen.getByRole('link', { name: 'Readiness Hub home' })
const accountTrigger = () => screen.getByRole('button', { name: 'Account menu' })
/** Layout's wrapper around the compact dot: `lg:hidden`, plus `max-sm:hidden` only without a verdict. */
const compactChipWrapper = () => {
  const wrapper = screen.getByTestId('as-of-chip-compact').closest('div.lg\\:hidden')
  if (wrapper === null) throw new Error('compact chip is not inside the lg:hidden wrapper')
  return wrapper
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Layout brand link', () => {
  it('hides the whole link below sm when the data-age chip carries a verdict', async () => {
    server.use(http.get('/api/meta', () => HttpResponse.json(metaFailedRun)))
    renderShell()
    const chip = await screen.findByTestId('as-of-chip')
    expect(chip).toHaveTextContent('Ingest failed')

    // The class is on the LINK itself (not only the mark), so the anchor never
    // survives as a zero-width tab stop.
    expect(brandLink().className).toMatch(/\bmax-sm:hidden\b/)
    // The verdict chip stays on the bar to take the room the brand gave up.
    expect(compactChipWrapper().className).not.toMatch(/\bmax-sm:hidden\b/)
    expect(screen.getByTestId('as-of-chip-compact')).toHaveAccessibleName(
      /Alert: the last data ingest failed/,
    )
  })

  it('stays visible with the mark when the chip is neutral', async () => {
    renderShell()
    const chip = await screen.findByTestId('as-of-chip')
    expect(chip).not.toHaveTextContent('Ingest failed')
    expect(chip).not.toHaveTextContent('aging')

    const link = brandLink()
    expect(link.className).not.toMatch(/\bmax-sm:hidden\b/)
    // The mark (the mounted logo, or the neutral roundel once it fails) is inside the link.
    expect(link.querySelector('img[src="/brand/logo"], svg')).not.toBeNull()
    expect(link).toHaveTextContent('Readiness Hub')
    expect(link).toHaveAttribute('href', '/?orgid=490')
    // A neutral dot moves into the drawer on phones.
    expect(compactChipWrapper().className).toMatch(/\bmax-sm:hidden\b/)
  })
})

describe('Layout header controls', () => {
  it('carry the 44px touch floor below lg on every control', async () => {
    renderShell()
    await screen.findByTestId('as-of-chip')
    const unitTrigger = await screen.findByRole('button', { name: /MI-104/ })

    expect(accountTrigger().className).toMatch(/\bmax-lg:h-11\b/)
    expect(accountTrigger().className).toMatch(/\bmax-lg:w-11\b/)
    // The hamburger only exists below lg, so its floor is unconditional.
    const hamburger = screen.getByRole('button', { name: 'Menu' })
    expect(hamburger.className).toMatch(/\bh-11\b/)
    expect(hamburger.className).toMatch(/\bw-11\b/)
    expect(hamburger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('as-of-chip').className).toMatch(/\bmax-lg:min-h-11\b/)
    expect(screen.getByTestId('as-of-chip-compact').className).toMatch(/\bh-11\b/)
    expect(screen.getByTestId('as-of-chip-compact').className).toMatch(/\bw-11\b/)
    expect(unitTrigger).toHaveAttribute('aria-haspopup', 'listbox')
    expect(unitTrigger.className).toMatch(/\bmax-lg:min-h-11\b/)
    // The brand link takes the floor vertically only (height, never width).
    expect(brandLink().className).toMatch(/\bmax-lg:min-h-11\b/)
    expect(brandLink().className).not.toMatch(/\bmax-lg:min-w/)
    // Kit-wide breakpoint: never the phone-only prefix.
    for (const el of [accountTrigger(), hamburger, unitTrigger, brandLink()]) {
      expect(el.className).not.toMatch(/\bmax-sm:min-h/)
    }
  })

  it('opens the mobile drawer from the hamburger, with Admin for an admin', async () => {
    const { user } = renderShell()
    await screen.findByTestId('as-of-chip')
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'true')
    const drawer = screen.getByRole('navigation', { name: 'Primary, mobile' })
    expect(within(drawer).getAllByRole('link').map(l => l.textContent)).toEqual([
      'Home',
      'Unit Overview',
      'Seniors',
      'Cadets',
      'Reports',
      'Org Chart',
      'Admin',
    ])
  })
})

describe('Layout account menu', () => {
  it('is a labelled menu button whose items clear the touch floor, with Admin for an admin', async () => {
    const { user } = renderShell()
    const trigger = accountTrigger()
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveTextContent('AA')

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const menu = screen.getByRole('menu', { name: 'Account' })
    const admin = within(menu).getByRole('menuitem', { name: 'Admin' })
    const settings = within(menu).getByRole('menuitem', { name: 'Settings' })
    const feedback = within(menu).getByRole('menuitem', { name: 'Send feedback' })
    const signOut = within(menu).getByRole('menuitem', { name: 'Sign out' })
    expect(admin).toHaveAttribute('href', '/admin')
    // A menu button opens with focus on the first item, and Down/Up walk the items.
    expect(admin).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(settings).toHaveFocus()
    await user.keyboard('{End}')
    expect(signOut).toHaveFocus()
    for (const item of [admin, settings, feedback, signOut]) {
      expect(item.className).toMatch(/\bmax-lg:min-h-11\b/)
      expect(item.className).not.toMatch(/\bmax-sm:/)
    }
    expect(screen.getByText(me.email)).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    // Escape hands focus back to the trigger rather than dropping it on <body>.
    expect(trigger).toHaveFocus()
  })

  it('omits Admin for a viewer', async () => {
    const { user } = renderShell(meMember)
    await user.click(accountTrigger())
    expect(screen.queryByRole('menuitem', { name: 'Admin' })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByText('viewer')).toBeInTheDocument()
  })

  it('opens the feedback dialog from the menu', async () => {
    const { user } = renderShell()
    await user.click(accountTrigger())
    await user.click(screen.getByTestId('feedback-open'))
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Send feedback')
  })
})

describe('Layout primary nav', () => {
  it('lists the six tabs in order, carries the scope, and keeps Admin out of the tab row', () => {
    renderShell()
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    const links = within(nav).getAllByRole('link')
    expect(links.map(l => l.textContent)).toEqual([
      'Home',
      'Unit Overview',
      'Seniors',
      'Cadets',
      'Reports',
      'Org Chart',
    ])
    expect(within(nav).queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
    for (const link of links) {
      expect(link).toHaveAttribute('href', expect.stringMatching(/\?orgid=490$/))
    }
  })

  it('marks the active route and only that route', () => {
    renderShell(me, '/unit?orgid=490')
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    const active = within(nav).getByRole('link', { name: 'Unit Overview' })
    expect(active).toHaveAttribute('aria-current', 'page')
    expect(active.className).toMatch(/\btext-symbol\b/)
    expect(active.className).toMatch(/\bfont-semibold\b/)
    // Home uses `end`, so it is not active on a sibling route.
    const home = within(nav).getByRole('link', { name: 'Home' })
    expect(home).not.toHaveAttribute('aria-current')
    expect(home.className).not.toMatch(/\bfont-semibold\b/)
    expect(within(nav).getAllByRole('link').filter(l => l.getAttribute('aria-current') === 'page')).toHaveLength(1)
  })
})

describe('Layout accessibility', () => {
  it('has no page-level axe violations at rest', async () => {
    const { container } = renderShell()
    await screen.findByTestId('as-of-chip')
    await screen.findByRole('button', { name: /MI-104/ })
    await expectNoA11yViolations(container, { pageLevel: true })
  })
})
