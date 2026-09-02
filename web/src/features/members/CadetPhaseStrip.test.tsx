/*
 * CadetPhaseStrip: the five-phase strip on a cadet roster row. By default it
 * is a read-only graphic (no buttons; the row itself opens the profile), so
 * `interactive` must be opted into before the nodes become 44px buttons that
 * call onOpenProfile and stop propagation (CadetPhaseStrip.tsx 100-117, 160-179).
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '../../test/axe'
import { CADET_CAPID, cadetRow } from '../../test/fixtures/members'
import CadetPhaseStrip from './CadetPhaseStrip'

describe('CadetPhaseStrip', () => {
  it('renders NO buttons by default, even when a handler is supplied; the click bubbles to the row', async () => {
    const user = userEvent.setup()
    const onOpenProfile = vi.fn()
    const onRow = vi.fn()
    render(
      <div onClick={onRow}>
        <CadetPhaseStrip row={cadetRow} onOpenProfile={onOpenProfile} />
      </div>,
    )
    const strip = screen.getByTestId(`cadet-phasestrip-${CADET_CAPID}`)
    expect(within(strip).queryAllByRole('button')).toHaveLength(0)

    // A tap on a node reaches the row, which is what opens the profile.
    await user.click(within(strip).getByLabelText('Phase II (Leadership), current phase'))
    expect(onRow).toHaveBeenCalledTimes(1)
    expect(onOpenProfile).not.toHaveBeenCalled()
  })

  it('maps phase "2" to I completed, II current, III-V not yet reached, with an sr summary', () => {
    render(<CadetPhaseStrip row={cadetRow} />)
    expect(screen.getByText('Currently in Phase II (Leadership)')).toHaveClass('sr-only')
    expect(screen.getByLabelText('Phase I (Learning), completed')).toBeInTheDocument()
    expect(screen.getByLabelText('Phase II (Leadership), current phase')).toBeInTheDocument()
    expect(screen.getByLabelText('Phase III (Command), not yet reached')).toBeInTheDocument()
    expect(screen.getByLabelText('Phase IV (Executive), not yet reached')).toBeInTheDocument()
    expect(screen.getByLabelText('Phase V (Spaatz), not yet reached')).toBeInTheDocument()
  })

  it('treats a cadet with no phase as working toward Phase I, and Spaatz completion as all phases done', () => {
    const { unmount } = render(<CadetPhaseStrip row={{ ...cadetRow, phase: null, state: 'NOT_STARTED' }} />)
    expect(screen.getByText('Currently in Phase I (Learning)')).toBeInTheDocument()
    expect(screen.getByLabelText('Phase I (Learning), current phase')).toBeInTheDocument()
    expect(screen.getByLabelText('Phase II (Leadership), not yet reached')).toBeInTheDocument()
    unmount()

    render(<CadetPhaseStrip row={{ ...cadetRow, phase: '4', state: 'SPAATZ_COMPLETE' }} />)
    expect(screen.getByText('Spaatz complete, all phases finished')).toBeInTheDocument()
    for (const name of ['Phase I (Learning)', 'Phase II (Leadership)', 'Phase III (Command)', 'Phase IV (Executive)', 'Phase V (Spaatz)']) {
      expect(screen.getByLabelText(`${name}, completed`)).toBeInTheDocument()
    }
  })

  it('with `interactive`, renders five 44px buttons that open the profile without firing the row handler', async () => {
    const user = userEvent.setup()
    const onOpenProfile = vi.fn()
    const onRow = vi.fn()
    render(
      <div onClick={onRow}>
        <CadetPhaseStrip row={cadetRow} onOpenProfile={onOpenProfile} interactive />
      </div>,
    )
    const nodes = screen.getAllByRole('button')
    expect(nodes).toHaveLength(5)
    for (const node of nodes) {
      expect(node.className).toMatch(/\bmin-h-11\b/)
      expect(node.className).not.toMatch(/outline-none/)
      expect(node).toHaveAttribute('type', 'button')
    }

    await user.click(screen.getByRole('button', { name: 'Phase II (Leadership), current phase' }))
    expect(onOpenProfile).toHaveBeenCalledTimes(1)
    expect(onOpenProfile).toHaveBeenCalledWith(CADET_CAPID)
    expect(onRow).not.toHaveBeenCalled()

    expect(screen.getByTestId(`cadet-phasenode-${CADET_CAPID}-2`)).toHaveAttribute(
      'title',
      'Phase II (Leadership), current phase. Click for profile.',
    )
  })

  it('with `interactive` but no handler, stays a read-only graphic', () => {
    render(<CadetPhaseStrip row={cadetRow} interactive />)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('passes axe (interactive strip)', async () => {
    const { container } = render(<CadetPhaseStrip row={cadetRow} onOpenProfile={vi.fn()} interactive />)
    await expectNoA11yViolations(container)
  })
})
