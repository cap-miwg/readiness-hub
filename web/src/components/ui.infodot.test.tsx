/*
 * InfoDot: the in-place help affordance beside a figure or label. Guards the
 * mechanisms the design review measured:
 *  - the tooltip renders in a portal to document.body, so an overflow-hidden
 *    panel, section or modal can never clip it;
 *  - exactly ONE tooltip is open at a time, whether the second is opened by
 *    pointer or by keyboard (focusin dismissal + the module-level open slot);
 *  - Escape is consumed on the capture phase, so it closes the tooltip and NOT
 *    the Modal underneath; a second Escape reaches the Modal;
 *  - the (i) glyph carries a 44px hit area without moving.
 *
 * No scroll or resize is dispatched here: `follow()` calls
 * document.elementFromPoint, which jsdom does not implement (TEST_PLAN.md,
 * "jsdom limitations").
 */
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { InfoDot, Modal } from './ui'
import { expectNoA11yViolations } from '../test/axe'

function TwoDots() {
  return (
    <p>
      Members <InfoDot label="Members">Operational members in this unit.</InfoDot> Sustainability{' '}
      <InfoDot label="Sustainability">A 0 to 100 composite.</InfoDot>
    </p>
  )
}

function ModalHarness() {
  const [open, setOpen] = useState(true)
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Emergency Services deep dive">
      <p>
        Teams <InfoDot label="Teams">How many teams the unit can field.</InfoDot>
      </p>
    </Modal>
  )
}

describe('InfoDot', () => {
  it('opens its tooltip in a body portal on click, flips aria-expanded, and closes on Escape', async () => {
    const user = userEvent.setup()
    const { container } = render(<InfoDot label="Members">Operational members in this unit.</InfoDot>)
    const trigger = screen.getByRole('button', { name: 'About Members' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    await user.click(trigger)
    const tip = screen.getByRole('tooltip')
    expect(tip).toHaveTextContent('Operational members in this unit.')
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    // Portalled: a child of document.body, not of the component's own subtree,
    // so an overflow-hidden ancestor has nothing to clip.
    expect(container.contains(tip)).toBe(false)
    expect(tip.parentElement).toBe(document.body)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('toggles closed on a second click and dismisses on a pointer press outside', async () => {
    const user = userEvent.setup()
    render(<InfoDot label="Members">Operational members.</InfoDot>)
    const trigger = screen.getByRole('button', { name: 'About Members' })

    await user.click(trigger)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    await user.click(trigger)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    await user.click(trigger)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    await user.click(document.body)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('keeps a single tooltip open when a second one is opened from the keyboard (focusin dismissal)', async () => {
    const user = userEvent.setup()
    render(<TwoDots />)
    const a = screen.getByRole('button', { name: 'About Members' })
    const b = screen.getByRole('button', { name: 'About Sustainability' })

    await user.click(a)
    expect(screen.getAllByRole('tooltip')).toHaveLength(1)

    // Moving focus to the next trigger is itself the dismissal: keyboard
    // activation fires click with no mousedown, so a mousedown-only guard left
    // the first tooltip open under the second.
    await user.tab()
    expect(b).toHaveFocus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(screen.getAllByRole('tooltip')).toHaveLength(1))
    expect(screen.getByRole('tooltip')).toHaveTextContent('A 0 to 100 composite.')
    expect(a).toHaveAttribute('aria-expanded', 'false')
    expect(b).toHaveAttribute('aria-expanded', 'true')
  })

  it('evicts the previous tooltip through the single-open slot even without a focus change', async () => {
    const user = userEvent.setup()
    render(<TwoDots />)
    const a = screen.getByRole('button', { name: 'About Members' })
    const b = screen.getByRole('button', { name: 'About Sustainability' })

    await user.click(a)
    expect(a).toHaveAttribute('aria-expanded', 'true')

    // A bare click event: no pointer, no focus movement, so only the module
    // slot can close A. It must.
    fireEvent.click(b)

    await waitFor(() => expect(screen.getAllByRole('tooltip')).toHaveLength(1))
    expect(a).toHaveAttribute('aria-expanded', 'false')
    expect(b).toHaveAttribute('aria-expanded', 'true')
  })

  it('inside a Modal, the first Escape closes only the tooltip and the second closes the Modal', async () => {
    const user = userEvent.setup()
    render(<ModalHarness />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'About Teams' }))
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not swallow Escape when no tooltip is open (the capture listener exists only while open)', async () => {
    const user = userEvent.setup()
    render(<ModalHarness />)
    // Modal moved focus into its panel on open; Escape from there closes it in one press.
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('carries the 44px hit area on the trigger without moving the glyph (after: pseudo-element)', () => {
    render(<InfoDot label="Members">Operational members.</InfoDot>)
    const cls = screen.getByRole('button', { name: 'About Members' }).className
    expect(cls).toMatch(/\bafter:h-11\b/)
    expect(cls).toMatch(/\bafter:w-11\b/)
    expect(cls).toMatch(/\bafter:absolute\b/)
  })

  it('has no accessibility violations with the tooltip open', async () => {
    const user = userEvent.setup()
    render(<TwoDots />)
    await user.click(screen.getByRole('button', { name: 'About Members' }))
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    // The tooltip lives in body, outside the render container, so check the body.
    await expectNoA11yViolations(document.body)
  })
})
