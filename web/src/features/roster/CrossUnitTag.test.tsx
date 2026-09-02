/*
 * CrossUnitTag: a duty held at another unit, spelled out in words on both
 * rosters because a glyph alone carries no meaning on touch (no hover title).
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { expectNoA11yViolations } from '../../test/axe'
import CrossUnitTag from './CrossUnitTag'

describe('CrossUnitTag', () => {
  it('renders the spelled-out word and a title naming the unit', () => {
    render(<CrossUnitTag unitName="GLR-MI-998" />)
    const tag = screen.getByText('cross-unit')
    expect(tag).toBeVisible()
    expect(tag).toHaveAttribute('title', 'Cross-unit at GLR-MI-998')
    // The word is the marker; there is no icon standing in for it.
    expect(tag.querySelector('svg')).toBeNull()
  })

  it('passes axe', async () => {
    const { container } = render(
      <p>
        Information Technologies Officer
        <CrossUnitTag unitName="GLR-MI-998" />
      </p>,
    )
    await expectNoA11yViolations(container)
  })
})
