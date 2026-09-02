/*
 * LevelStrip: the six-node E&T level strip on a senior roster row. Each node
 * is a real button with the 44px hit-area class and stops propagation so a
 * click opens the level modal instead of the row's profile handler
 * (LevelStrip.tsx 124-145). Without a handler the strip is a read-only
 * graphic with no buttons at all.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expectNoA11yViolations } from '../../test/axe'
import { SENIOR_CAPID, seniorRow } from '../../test/fixtures/members'
import LevelStrip from './LevelStrip'
import { LEVEL_META } from './shared'

describe('LevelStrip', () => {
  it('renders one button per level, each named by level and status, each carrying the 44px floor', () => {
    render(<LevelStrip levelProgress={seniorRow.levelProgress} onLevelClick={vi.fn()} capid={SENIOR_CAPID} />)
    const nodes = screen.getAllByRole('button')
    expect(nodes).toHaveLength(LEVEL_META.length)
    for (const node of nodes) {
      expect(node.className).toMatch(/\bmin-h-11\b/)
      expect(node.className).not.toMatch(/outline-none/)
      expect(node).toHaveAttribute('type', 'button')
    }
    expect(screen.getByRole('button', { name: 'Level 1, Completed' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Level 2 Part 1, In progress, 38%' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Level 3, Not started' })).toBeInTheDocument()
    expect(screen.getByTestId(`senior-levelstrip-${SENIOR_CAPID}`)).toBeInTheDocument()
  })

  it('clicking a node opens that level and does NOT bubble to the clickable row', async () => {
    const user = userEvent.setup()
    const onLevelClick = vi.fn()
    const onRow = vi.fn()
    render(
      <div onClick={onRow}>
        <LevelStrip levelProgress={seniorRow.levelProgress} onLevelClick={onLevelClick} capid={SENIOR_CAPID} />
      </div>,
    )

    await user.click(screen.getByRole('button', { name: 'Level 2 Part 1, In progress, 38%' }))
    expect(onLevelClick).toHaveBeenCalledTimes(1)
    expect(onLevelClick).toHaveBeenCalledWith('L2P1')
    expect(onRow).not.toHaveBeenCalled()

    // Keyboard activation follows the same path (a real button).
    screen.getByTestId(`senior-levelnode-${SENIOR_CAPID}-L1`).focus()
    await user.keyboard('{Enter}')
    expect(onLevelClick).toHaveBeenLastCalledWith('L1')
    expect(onRow).not.toHaveBeenCalled()
  })

  it('carries the task fraction in the title for levels with logged tasks', () => {
    render(<LevelStrip levelProgress={seniorRow.levelProgress} onLevelClick={vi.fn()} capid={SENIOR_CAPID} />)
    expect(screen.getByRole('button', { name: 'Level 2 Part 1, In progress, 38%' })).toHaveAttribute(
      'title',
      'Level 2 Part 1, In progress, 38% (3 of 8 tasks). Click for detail.',
    )
    expect(screen.getByRole('button', { name: 'Level 3, Not started' })).toHaveAttribute(
      'title',
      'Level 3, Not started. Click for detail.',
    )
  })

  it('renders a read-only graphic with no buttons when no handler is given', () => {
    render(<LevelStrip levelProgress={seniorRow.levelProgress} />)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByLabelText('Level 1, Completed')).toBeInTheDocument()
    expect(screen.getByLabelText('Level 2 Part 1, In progress, 38%')).toBeInTheDocument()
  })

  it('treats a null levelProgress as six not-started nodes', () => {
    render(<LevelStrip levelProgress={null} onLevelClick={vi.fn()} />)
    const nodes = screen.getAllByRole('button')
    expect(nodes).toHaveLength(6)
    for (const node of nodes) expect(node).toHaveAccessibleName(/, Not started$/)
  })

  it('passes axe (interactive strip)', async () => {
    const { container } = render(
      <LevelStrip levelProgress={seniorRow.levelProgress} onLevelClick={vi.fn()} capid={SENIOR_CAPID} />,
    )
    await expectNoA11yViolations(container)
  })
})
