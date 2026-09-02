/*
 * EsCell: the one ES column drawing shared by the senior and cadet rosters
 * (EsCell.tsx 16-90). Magnitude is shape and count in Symbol Blue; hue is
 * reserved for the verdicts (scarlet expired, AF-yellow expiring) which only
 * ever appear as labelled VerdictMarks, never bare dots. The evaluator mark is
 * a ShieldCheck; the Star stays the cadet honor-credit glyph.
 *
 * The senior roster passes every prop; the cadet roster passes only `counts`.
 * Both shapes are exercised here from the area E fixtures.
 */
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { EsCounts } from '@shared/contracts'
import { expectNoA11yViolations } from '../../test/axe'
import { cadetRow, seniorRow } from '../../test/fixtures/members'
import EsCell from './EsCell'

const ZERO: EsCounts = { active: 0, training: 0, expired: 0, missing: 0, notApproved: 0 }

function renderSenior() {
  return render(
    <EsCell
      counts={seniorRow.esCounts}
      expiringCount={seniorRow.esExpiringCount}
      setRated={seniorRow.setRated}
      testId="es-cell"
      setTestId="es-cell-set"
    />,
  )
}

/** The scarlet glyph must be aria-hidden and sit beside a visible word. */
function expectLabelledActionMark(scope: HTMLElement, label: string) {
  const dot = scope.querySelector('.bg-scarlet')
  expect(dot).not.toBeNull()
  expect(dot).toHaveAttribute('aria-hidden')
  const mark = dot?.parentElement
  expect(mark).not.toBeNull()
  expect(mark).toHaveTextContent(`Alert: ${label}`)
  expect(within(mark as HTMLElement).getByText('Alert:')).toHaveClass('sr-only')
  expect(within(mark as HTMLElement).getByText(label)).toBeVisible()
}

describe('EsCell', () => {
  it('renders the quiet dash for all-zero counts with nothing else', () => {
    render(<EsCell counts={ZERO} testId="es-cell" />)
    expect(screen.getByText('-')).toBeInTheDocument()
    expect(screen.queryByTestId('es-cell')).not.toBeInTheDocument()
    expect(screen.queryByText(/expired|expiring|Alert:|Warning:/)).not.toBeInTheDocument()
  })

  it('senior row (all props): squares for active and training, a labelled expired verdict, a watch mark, and the SET shield', () => {
    renderSenior()
    const cell = screen.getByTestId('es-cell')

    // Magnitude by shape and count: 3 filled + 1 hairline square, all decorative.
    const squares = cell.querySelector('[aria-hidden]')
    expect(squares).not.toBeNull()
    expect(squares?.querySelectorAll('.bg-symbol')).toHaveLength(3)
    expect(squares?.querySelectorAll('.border-hairline')).toHaveLength(1)
    expect(within(cell).getByText('3 active, 1 in training')).toHaveClass('sr-only')

    // The expired verdict is a labelled mark with the count, never a bare dot.
    expectLabelledActionMark(cell, '1 expired')

    // Expiring soon: the yellow diamond with its word and sr prefix.
    expect(within(cell).getByText('1 expiring')).toBeInTheDocument()
    expect(within(cell).getByText('Warning:')).toHaveClass('sr-only')
    expect(cell.querySelector('.bg-afyellow')).toHaveAttribute('aria-hidden')

    // Skills evaluator: ShieldCheck + sr text, and no Star anywhere in the cell.
    const set = screen.getByTestId('es-cell-set')
    expect(set.querySelector('svg.lucide-shield-check')).not.toBeNull()
    expect(set.querySelector('svg.lucide-shield-check')).toHaveAttribute('aria-hidden')
    expect(within(set).getByText('Skills evaluator (SET)')).toHaveClass('sr-only')
    expect(cell.querySelector('svg.lucide-star')).toBeNull()

    // The hover summary lists every figure.
    expect(cell).toHaveAttribute(
      'title',
      '3 active, 1 training, 1 expired, 1 expiring soon, skills evaluator (SET)',
    )
  })

  it('cadet row (counts only): the expired verdict still renders as a labelled mark; no watch mark, no SET', () => {
    expect(cadetRow.esCounts.expired).toBe(1)
    render(<EsCell counts={cadetRow.esCounts} testId="es-cell" />)
    const cell = screen.getByTestId('es-cell')

    expectLabelledActionMark(cell, '1 expired')
    expect(within(cell).getByText('1 active, 0 in training')).toHaveClass('sr-only')
    expect(within(cell).queryByText(/expiring/)).not.toBeInTheDocument()
    expect(within(cell).queryByText('Warning:')).not.toBeInTheDocument()
    expect(within(cell).queryByText('Skills evaluator (SET)')).not.toBeInTheDocument()
    expect(cell.querySelector('svg')).toBeNull()
    expect(cell).toHaveAttribute('title', '1 active, 0 training, 1 expired')
  })

  it('renders the watch mark only when the expiring count is positive', () => {
    const { unmount } = render(<EsCell counts={{ ...ZERO, active: 2 }} expiringCount={0} testId="es-cell" />)
    expect(screen.queryByText(/expiring/)).not.toBeInTheDocument()
    expect(screen.queryByText('Warning:')).not.toBeInTheDocument()
    unmount()

    render(<EsCell counts={{ ...ZERO, active: 2 }} expiringCount={2} testId="es-cell" />)
    expect(screen.getByText('2 expiring')).toBeInTheDocument()
    expect(screen.getByText('Warning:')).toHaveClass('sr-only')
  })

  it('training-only quals draw hairline squares with no verdict, and an expired-only cell draws only the verdict', () => {
    const { unmount } = render(<EsCell counts={{ ...ZERO, training: 2 }} testId="es-cell" />)
    let cell = screen.getByTestId('es-cell')
    expect(cell.querySelectorAll('.border-hairline')).toHaveLength(2)
    expect(cell.querySelectorAll('.bg-symbol')).toHaveLength(0)
    expect(within(cell).getByText('0 active, 2 in training')).toBeInTheDocument()
    expect(cell.querySelector('.bg-scarlet')).toBeNull()
    unmount()

    render(<EsCell counts={{ ...ZERO, expired: 3 }} testId="es-cell" />)
    cell = screen.getByTestId('es-cell')
    expectLabelledActionMark(cell, '3 expired')
    expect(within(cell).queryByText(/in training/)).not.toBeInTheDocument()
  })

  it('caps the squares at eight and shows the overflow as a count', () => {
    render(<EsCell counts={{ ...ZERO, active: 7, training: 4 }} testId="es-cell" />)
    const cell = screen.getByTestId('es-cell')
    expect(cell.querySelectorAll('.bg-symbol')).toHaveLength(7)
    expect(cell.querySelectorAll('.border-hairline')).toHaveLength(1)
    expect(within(cell).getByText('+3')).toBeInTheDocument()
    // The sr sentence still carries the true totals.
    expect(within(cell).getByText('7 active, 4 in training')).toBeInTheDocument()
  })

  it('renders the SET shield alone when that is all the member has', () => {
    render(<EsCell counts={ZERO} setRated testId="es-cell" setTestId="es-cell-set" />)
    expect(screen.getByTestId('es-cell-set').querySelector('svg.lucide-shield-check')).not.toBeNull()
    expect(screen.getByText('Skills evaluator (SET)')).toBeInTheDocument()
    expect(screen.queryByText('-')).not.toBeInTheDocument()
  })

  it('passes axe for the fully loaded senior cell', async () => {
    const { container } = renderSenior()
    await expectNoA11yViolations(container)
  })
})
