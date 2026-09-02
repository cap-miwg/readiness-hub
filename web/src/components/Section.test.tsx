/*
 * Section (components/Section.tsx): the disclosure the overview pages are
 * built from. The reader-facing contract: the header is a real button that
 * reports its state (aria-expanded, aria-controls), the body lazy-mounts on
 * first open and then hides instead of unmounting, open state persists per
 * page+section in localStorage, a deep-link forceOpen is transient, and
 * ExpandCollapseAll reaches every mounted Section on its page through the
 * module's pub/sub while wearing the shared kit control.
 *
 * jsdom has no layout, so the phone fix for the clipped status strip ("No
 * alerts" rendering as "No ale" at 390px) is asserted as the class tokens the
 * design review measured: the strip takes its own row below sm and may wrap
 * between its parts (`max-sm:basis-full`, `flex-wrap`, no `shrink-0`), and
 * the title is sized from zero (`flex-1`). TEST_PLAN.md, "jsdom limitations".
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExpandCollapseAll, Section, sectionDomId, sectionStorageKey } from './Section'
import { expectNoA11yViolations } from '../test/axe'

const PAGE = 'unit-overview'

/** The header button, found by its visible title (any status text joins the name). */
const header = (title: string | RegExp) => screen.getByRole('button', { name: title })

afterEach(() => {
  vi.useRealTimers()
})

describe('Section header and body', () => {
  it('is a real button carrying aria-expanded and an aria-controls that resolves to the body', () => {
    render(
      <Section page={PAGE} id="es" title="Emergency Services">
        <p>Body copy</p>
      </Section>,
    )
    const btn = header('Emergency Services')
    expect(btn.tagName).toBe('BUTTON')
    expect(btn).toHaveAttribute('type', 'button')
    expect(btn).toHaveAttribute('aria-expanded', 'false')

    const bodyId = btn.getAttribute('aria-controls')
    expect(bodyId).toBeTruthy()
    const body = document.getElementById(bodyId as string)
    expect(body).not.toBeNull()
    expect(body).not.toBeVisible()
  })

  it('toggles on click: the body lazy-mounts on first open and hides (not unmounts) on close', async () => {
    const user = userEvent.setup()
    render(
      <Section page={PAGE} id="es" title="Emergency Services">
        <p>Body copy</p>
      </Section>,
    )
    expect(screen.queryByText('Body copy')).not.toBeInTheDocument()

    await user.click(header('Emergency Services'))
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Body copy')).toBeVisible()

    await user.click(header('Emergency Services'))
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'false')
    // Still in the DOM (state inside the body survives), just hidden.
    expect(screen.getByText('Body copy')).toBeInTheDocument()
    expect(screen.getByText('Body copy')).not.toBeVisible()
  })

  it('defaultOpen starts open with the body mounted and writes nothing to storage', () => {
    render(
      <Section page={PAGE} id="es" title="Emergency Services" defaultOpen>
        <p>Body copy</p>
      </Section>,
    )
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Body copy')).toBeVisible()
    expect(window.localStorage.getItem(sectionStorageKey(PAGE, 'es'))).toBeNull()
  })

  it('forceOpen opens over a persisted closed state and does not write that state back', () => {
    window.localStorage.setItem(sectionStorageKey(PAGE, 'es'), '0')
    render(
      <Section page={PAGE} id="es" title="Emergency Services" forceOpen>
        <p>Body copy</p>
      </Section>,
    )
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Body copy')).toBeVisible()
    expect(window.localStorage.getItem(sectionStorageKey(PAGE, 'es'))).toBe('0')
  })

  it('forceOpen pulses the section once (rh-flash) and the pulse clears after 1600ms', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    render(
      <Section page={PAGE} id="es" title="Emergency Services" forceOpen>
        <p>Body copy</p>
      </Section>,
    )
    const root = document.getElementById(sectionDomId(PAGE, 'es')) as HTMLElement
    expect(root.className).toMatch(/\brh-flash\b/)

    act(() => {
      vi.advanceTimersByTime(1600)
    })
    expect(root.className).not.toMatch(/\brh-flash\b/)
  })

  it('the root carries the deep-link DOM id (sectionDomId) and passes className through', () => {
    expect(sectionDomId('unit-overview', 'es')).toBe('sect-unit-overview-es')
    render(
      <Section page="unit-overview" id="es" title="Emergency Services" className="mt-4">
        <p>Body copy</p>
      </Section>,
    )
    const root = document.getElementById('sect-unit-overview-es')
    expect(root?.tagName).toBe('SECTION')
    expect(root?.className).toMatch(/\bmt-4\b/)
  })
})

describe('persistence', () => {
  it('keys state as rh.section.<page>.<id>', () => {
    expect(sectionStorageKey('unit-overview', 'es')).toBe('rh.section.unit-overview.es')
  })

  it('writes "1" on open and "0" on close', async () => {
    const user = userEvent.setup()
    render(
      <Section page={PAGE} id="es" title="Emergency Services">
        <p>Body copy</p>
      </Section>,
    )
    const key = sectionStorageKey(PAGE, 'es')
    expect(window.localStorage.getItem(key)).toBeNull()

    await user.click(header('Emergency Services'))
    expect(window.localStorage.getItem(key)).toBe('1')

    await user.click(header('Emergency Services'))
    expect(window.localStorage.getItem(key)).toBe('0')
  })

  it('a persisted "0" starts the section closed even when defaultOpen is set', () => {
    window.localStorage.setItem(sectionStorageKey(PAGE, 'es'), '0')
    render(
      <Section page={PAGE} id="es" title="Emergency Services" defaultOpen>
        <p>Body copy</p>
      </Section>,
    )
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Body copy')).not.toBeInTheDocument()
  })

  it('a persisted "1" starts the section open', () => {
    window.localStorage.setItem(sectionStorageKey(PAGE, 'es'), '1')
    render(
      <Section page={PAGE} id="es" title="Emergency Services">
        <p>Body copy</p>
      </Section>,
    )
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Body copy')).toBeVisible()
  })

  it('persistence is scoped by page: the same id on another page is independent', () => {
    window.localStorage.setItem(sectionStorageKey('home', 'es'), '1')
    render(
      <Section page={PAGE} id="es" title="Emergency Services">
        <p>Body copy</p>
      </Section>,
    )
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('status strip (phone clipping fix)', () => {
  it('takes its own row below sm and wraps between its parts instead of clipping mid-word', () => {
    render(
      <Section page={PAGE} id="participation" title="Participation" status={<span>No alerts</span>}>
        <p>Body copy</p>
      </Section>,
    )
    const strip = screen.getByText('No alerts').parentElement as HTMLElement
    expect(strip.className).toMatch(/\bmax-sm:basis-full\b/)
    expect(strip.className).toMatch(/\bflex-wrap\b/)
    expect(strip.className).not.toMatch(/\bshrink-0\b/)
    // The status is part of the header's accessible name, so a reader hears it.
    expect(header(/Participation/)).toHaveAccessibleName(/No alerts/)
  })

  it('sizes the title from zero (flex-1) so its intrinsic width never decides the line break', () => {
    render(
      <Section page={PAGE} id="participation" title="Participation" status={<span>No alerts</span>}>
        <p>Body copy</p>
      </Section>,
    )
    expect(screen.getByText('Participation').className).toMatch(/\bflex-1\b/)
  })

  it('renders no strip when status is omitted: the header reads as the title alone', () => {
    render(
      <Section page={PAGE} id="participation" title="Participation">
        <p>Body copy</p>
      </Section>,
    )
    expect(header('Participation')).toHaveTextContent(/^Participation$/)
  })
})

describe('ExpandCollapseAll', () => {
  it('wears the shared kit control: exactly two buttons, "Expand all" and "Collapse all"', () => {
    const { container } = render(<ExpandCollapseAll page={PAGE} ids={['es']} className="ml-auto" />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map(b => b.textContent)).toEqual(['Expand all', 'Collapse all'])
    expect(screen.getByRole('button', { name: 'Expand all' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Collapse all' })).toBeEnabled()
    expect((container.firstElementChild as HTMLElement).className).toMatch(/\bml-auto\b/)
  })

  it('opens then closes every mounted Section with a listed id on its page, leaving others alone', async () => {
    const user = userEvent.setup()
    render(
      <>
        <ExpandCollapseAll page={PAGE} ids={['es', 'pd']} />
        <Section page={PAGE} id="es" title="Emergency Services">
          <p>ES body</p>
        </Section>
        <Section page={PAGE} id="pd" title="Professional Development">
          <p>PD body</p>
        </Section>
        <Section page={PAGE} id="cadets" title="Cadet Program">
          <p>Cadet body</p>
        </Section>
        <Section page="home" id="es" title="Home digest">
          <p>Home body</p>
        </Section>
      </>,
    )
    // A section outside the list, opened by hand, must be untouched either way.
    await user.click(header('Cadet Program'))
    expect(header('Cadet Program')).toHaveAttribute('aria-expanded', 'true')

    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'true')
    expect(header('Professional Development')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('ES body')).toBeVisible()
    expect(screen.getByText('PD body')).toBeVisible()
    expect(header('Cadet Program')).toHaveAttribute('aria-expanded', 'true')
    // Same id, other page: not this control's business.
    expect(header('Home digest')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Home body')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'false')
    expect(header('Professional Development')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('ES body')).not.toBeVisible()
    expect(screen.getByText('PD body')).not.toBeVisible()
    expect(header('Cadet Program')).toHaveAttribute('aria-expanded', 'true')
    expect(header('Home digest')).toHaveAttribute('aria-expanded', 'false')
  })

  it('persists "1" on expand and "0" on collapse for every listed id, and nothing else', async () => {
    const user = userEvent.setup()
    render(
      <>
        <ExpandCollapseAll page={PAGE} ids={['es', 'pd']} />
        <Section page={PAGE} id="es" title="Emergency Services">
          <p>ES body</p>
        </Section>
        <Section page={PAGE} id="pd" title="Professional Development">
          <p>PD body</p>
        </Section>
        <Section page={PAGE} id="cadets" title="Cadet Program">
          <p>Cadet body</p>
        </Section>
      </>,
    )
    await user.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(window.localStorage.getItem(sectionStorageKey(PAGE, 'es'))).toBe('1')
    expect(window.localStorage.getItem(sectionStorageKey(PAGE, 'pd'))).toBe('1')
    expect(window.localStorage.getItem(sectionStorageKey(PAGE, 'cadets'))).toBeNull()
    expect(window.localStorage.getItem(sectionStorageKey('home', 'es'))).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(window.localStorage.getItem(sectionStorageKey(PAGE, 'es'))).toBe('0')
    expect(window.localStorage.getItem(sectionStorageKey(PAGE, 'pd'))).toBe('0')
    expect(window.localStorage.getItem(sectionStorageKey(PAGE, 'cadets'))).toBeNull()
  })

  it('a Section mounted after Collapse all starts closed from the persisted state', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<ExpandCollapseAll page={PAGE} ids={['es']} />)
    await user.click(screen.getByRole('button', { name: 'Collapse all' }))

    rerender(
      <>
        <ExpandCollapseAll page={PAGE} ids={['es']} />
        <Section page={PAGE} id="es" title="Emergency Services" defaultOpen>
          <p>ES body</p>
        </Section>
      </>,
    )
    expect(header('Emergency Services')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('ES body')).not.toBeInTheDocument()
  })

  it('has no accessibility violations with the control and open and closed status-bearing sections', async () => {
    const { container } = render(
      <div>
        <ExpandCollapseAll page={PAGE} ids={['es', 'pd']} />
        <Section page={PAGE} id="es" title="Emergency Services" status={<span>Score 72</span>} defaultOpen>
          <p>ES body</p>
        </Section>
        <Section page={PAGE} id="pd" title="Professional Development" status={<span>No alerts</span>}>
          <p>PD body</p>
        </Section>
      </div>,
    )
    await expectNoA11yViolations(container)
  })
})
