/*
 * Exemplar kit test: Modal focus/keyboard contract and the Button focus-ring
 * guard. Pattern for every ui.tsx component test: render the real component
 * through a tiny stateful harness, drive it with userEvent, and assert the
 * accessibility contract (roles, names, focus) rather than class names, except
 * where a class IS the contract (the focus-ring reset, the touch floor).
 */
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, buttonClass, Modal } from './ui'

function Harness({ title = 'Level detail' }: { title?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open details
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <p>Body copy</p>
        <button type="button">Inside action</button>
      </Modal>
    </>
  )
}

describe('Modal', () => {
  it('is named by its visible title through aria-labelledby (ui.tsx: useId + PanelHeader h2)', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open details' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleName('Level detail')
    // The name comes from the heading, not from the Close control.
    expect(screen.getByRole('heading', { level: 2, name: 'Level detail' })).toBeInTheDocument()
  })

  it('keeps background scrolling locked until the final nested dialog closes', () => {
    document.body.style.overflow = 'auto'
    const dialogs = (outer: boolean, inner: boolean) => <>
      <Modal open={outer} onClose={() => {}} title="Member" description="Record details"><p>Member body</p></Modal>
      <Modal open={inner} onClose={() => {}} title="Level"><p>Level body</p></Modal>
    </>
    const { rerender, unmount } = render(dialogs(true, false))
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Record details')
    expect(document.body.style.overflow).toBe('hidden')
    rerender(dialogs(true, true))
    rerender(dialogs(true, false))
    expect(document.body.style.overflow).toBe('hidden')
    rerender(dialogs(false, false))
    expect(document.body.style.overflow).toBe('auto')
    rerender(dialogs(true, true))
    unmount()
    expect(document.body.style.overflow).toBe('auto')
    document.body.style.overflow = ''
  })

  it('moves focus into the panel on open and restores it to the opener on Escape', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open details' })

    await user.click(opener)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('restores focus to the opener when closed from the Close control', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open details' })

    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('does not re-steal focus on a re-render while open (focus effect keyed on `open` alone)', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open details' }))

    const inside = screen.getByRole('button', { name: 'Inside action' })
    inside.focus()
    expect(inside).toHaveFocus()

    // A parent re-render hands Modal a fresh onClose closure; focus must stay put.
    rerender(<Harness title="Level detail" />)
    expect(inside).toHaveFocus()
  })
})

describe('Button', () => {
  it('never cancels the base-layer keyboard focus ring (index.css :focus-visible)', () => {
    render(<Button>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' }).className).not.toMatch(/outline-none/)

    for (const variant of ['primary', 'secondary', 'outline', 'danger'] as const) {
      for (const size of ['sm', 'md', 'lg'] as const) {
        expect(buttonClass(variant, size)).not.toMatch(/outline-none/)
      }
    }
  })

  it('compact size carries the 44px touch floor below lg, on the kit-wide breakpoint', () => {
    expect(buttonClass('outline', 'sm')).toMatch(/\bmax-lg:min-h-11\b/)
    expect(buttonClass('outline', 'sm')).not.toMatch(/\bmax-sm:/)
  })

  it('defaults to type="button" so it never submits an enclosing form by accident', () => {
    render(<Button>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button')
  })
})
