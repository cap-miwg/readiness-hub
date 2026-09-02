/*
 * CadetNextBar: the roster's compact echo of the profile's RequirementBar.
 * One unbroken run of equal segments, one per requirement, sized by count,
 * with an N/M figure beside it (CadetNextBar.tsx 21-79). The category-gap
 * grouping and the short label row belong to RequirementBar in the profile
 * modal and must be absent here.
 */
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { CadetNextReqSummaryItem } from '@shared/contracts'
import { expectNoA11yViolations } from '../../test/axe'
import { CADET_CAPID, cadetNextReqSummary } from '../../test/fixtures/members'
import CadetNextBar from './CadetNextBar'
import { CADET_REQ_GROUP_SHORT } from './cadetAchievements'

describe('CadetNextBar', () => {
  it('renders a single run with one leaf segment per requirement and the N/M figure', () => {
    render(<CadetNextBar summary={cadetNextReqSummary} capid={CADET_CAPID} />)
    const bar = screen.getByTestId(`cadet-nextbar-${CADET_CAPID}`)
    const run = within(bar).getByRole('img')
    expect(run).toHaveAccessibleName('4 of 8 next-achievement requirements complete')

    // Sized by requirement count: eight requirements, eight segments, and no
    // intermediate group wrappers (a flat run, not RequirementBar's groups).
    const segments = Array.from(run.children)
    expect(segments).toHaveLength(cadetNextReqSummary.length)
    for (const seg of segments) expect(seg.children).toHaveLength(0)

    expect(segments.filter(s => s.className.includes('bg-symbol'))).toHaveLength(4)
    expect(segments.filter(s => s.className.includes('bg-gray20'))).toHaveLength(4)
    expect(within(bar).getByText('4/8')).toBeInTheDocument()
  })

  it('carries no category label row; the breakdown lives only in the hover title', () => {
    render(<CadetNextBar summary={cadetNextReqSummary} capid={CADET_CAPID} />)
    const bar = screen.getByTestId(`cadet-nextbar-${CADET_CAPID}`)
    // The short labels RequirementBar prints beneath its grouped bar.
    for (const short of Object.values(CADET_REQ_GROUP_SHORT)) {
      expect(within(bar).queryByText(new RegExp(`\\b${short}\\b`))).not.toBeInTheDocument()
    }
    expect(bar.textContent?.trim()).toBe('4/8')
    expect(within(bar).getByRole('img')).toHaveAttribute(
      'title',
      'Leadership: 1/2 · Aerospace: 1/1 · Fitness: 1/1 · Character: 1/3 · Activities and Other: 0/1',
    )
  })

  it('orders the run in program order regardless of the payload order', () => {
    const shuffled: CadetNextReqSummaryItem[] = [
      { key: 'timeInGrade', category: 'other', completed: false },
      { key: 'physicalFitness', category: 'fitness', completed: true },
      { key: 'characterDevelopment', category: 'character', completed: false },
      { key: 'aerospaceTest', category: 'aerospace', completed: true },
      { key: 'leadershipTest', category: 'leadership', completed: true },
      { key: 'mystery', category: 'not-a-category', completed: true },
    ]
    render(<CadetNextBar summary={shuffled} capid={CADET_CAPID} />)
    const run = screen.getByRole('img')
    // The title is built from the sorted run, so its order proves the sort;
    // an unknown category trails and falls back to its raw id.
    expect(run).toHaveAttribute(
      'title',
      'Leadership: 1/1 · Aerospace: 1/1 · Fitness: 1/1 · Character: 0/1 · Activities and Other: 0/1 · not-a-category: 1/1',
    )
    const fills = Array.from(run.children).map(s => (s.className.includes('bg-symbol') ? 'done' : 'todo'))
    expect(fills).toEqual(['done', 'done', 'done', 'todo', 'todo', 'done'])
    expect(screen.getByText('4/6')).toBeInTheDocument()
  })

  it('renders the quiet dash for a null or empty summary (past Spaatz, or no requirements)', () => {
    const { unmount } = render(<CadetNextBar summary={null} capid={CADET_CAPID} />)
    expect(screen.getByText('-')).toBeInTheDocument()
    expect(screen.queryByTestId(`cadet-nextbar-${CADET_CAPID}`)).not.toBeInTheDocument()
    unmount()

    render(<CadetNextBar summary={[]} capid={CADET_CAPID} />)
    expect(screen.getByText('-')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('passes axe', async () => {
    const { container } = render(<CadetNextBar summary={cadetNextReqSummary} capid={CADET_CAPID} />)
    await expectNoA11yViolations(container)
  })
})
