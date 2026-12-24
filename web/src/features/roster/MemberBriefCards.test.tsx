import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SeniorRow } from '@shared/contracts'
import { expectNoA11yViolations } from '../../test/axe'
import { cadetRow, seniorRow } from '../../test/fixtures/members'
import { CadetBriefCard, SeniorBriefCard } from './MemberBriefCards'

const seniorProps = { charter: 'DM-001', onOpen: vi.fn(), onLevel: vi.fn() }
const cadetProps = { charter: 'DM-001', todayIso: '2026-09-05', onOpen: vi.fn() }

function withNextLevel(overrides: Partial<NonNullable<SeniorRow['levelProgress']>['L2P1']>): SeniorRow {
  return { ...seniorRow, levelProgress: { ...seniorRow.levelProgress!, L2P1: { ...seniorRow.levelProgress!.L2P1, ...overrides } } }
}

describe('SeniorBriefCard', () => {
  it('keeps record and six level actions independently keyboard accessible', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    const onLevel = vi.fn()
    const { container } = render(<SeniorBriefCard {...seniorProps} row={seniorRow} onOpen={onOpen} onLevel={onLevel} />)
    expect(screen.getByTestId(`brief-card-${seniorRow.capid}`).tagName).toBe('ARTICLE')
    expect(container.querySelector('button button')).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(7)
    screen.getByRole('button', { name: `Open record for ${seniorRow.fullName}` }).focus()
    await user.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledOnce()
    screen.getByRole('button', { name: 'Level 2 Part 1, In progress, 38%' }).focus()
    await user.keyboard(' ')
    expect(onLevel).toHaveBeenCalledWith('L2P1')
    expect(onOpen).toHaveBeenCalledOnce()
    await expectNoA11yViolations(container)
  })

  it('distinguishes unknown progress from a recorded zero and keeps level access', () => {
    const { rerender } = render(<SeniorBriefCard {...seniorProps} row={{ ...seniorRow, levelProgress: null }} />)
    expect(screen.getByText('Level progress not recorded')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /progress not recorded$/ })).toHaveLength(6)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.queryByText('All E&T stages complete')).not.toBeInTheDocument()
    rerender(<SeniorBriefCard {...seniorProps} row={withNextLevel({ percent: 0, totalComp: 0, totalReq: 8, status: 'not-started' })} />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByText('0 of 8 required tasks complete')).toBeInTheDocument()
  })

  it('does not describe a disapproved submission as awaiting approval', () => {
    const { rerender } = render(<SeniorBriefCard {...seniorProps} row={withNextLevel({ status: 'pending', approvalStatus: 'pending' })} />)
    expect(screen.getByText('Submitted · awaiting approval')).toBeInTheDocument()
    rerender(<SeniorBriefCard {...seniorProps} row={withNextLevel({ status: 'pending', approvalStatus: 'disapproved' })} />)
    expect(screen.getByText('Approval disapproved · review the level record')).toBeInTheDocument()
    expect(screen.queryByText('Submitted · awaiting approval')).not.toBeInTheDocument()
  })

  it('retains duty-track gaps, evaluator status and both expired and expiring qualifications', () => {
    render(<SeniorBriefCard {...seniorProps} row={{ ...seniorRow, tracks: [], promotable: true }} />)
    expect(screen.getByText(/Duty-track gap: Information Technology enrollment not recorded/)).toBeInTheDocument()
    expect(screen.getByText(/SET rated/)).toBeInTheDocument()
    expect(screen.getByText('1 expired ES · 1 expiring')).toBeInTheDocument()
    expect(screen.getByText(/Eligible for/)).toBeInTheDocument()
  })
})

describe('CadetBriefCard', () => {
  it('uses internal achievement IDs for milestone names and opens records from the keyboard', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    const { container } = render(<CadetBriefCard {...cadetProps} row={{ ...cadetRow, nextAchvId: 10, nextAchvPublicNumber: 9 }} onOpen={onOpen} />)
    expect(screen.getByRole('heading', { name: 'Billy Mitchell' })).toBeInTheDocument()
    expect(screen.getByRole('img')).toHaveAccessibleName('4 of 8 next-achievement requirements complete')
    screen.getByRole('button', { name: `Open record for ${cadetRow.fullName}` }).focus()
    await user.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledOnce()
    await expectNoA11yViolations(container)
  })

  it('keeps unknown achievements, progress and promotion dates explicit', () => {
    render(<CadetBriefCard {...cadetProps} row={{ ...cadetRow, nextAchvId: null, nextAchvPublicNumber: null, nextReqSummary: null, lastPromotionOn: null, daysSincePromotion: null, state: 'TIME_PENDING', tigCompleteOn: null }} />)
    expect(screen.getByRole('heading', { name: 'Next achievement not recorded' })).toBeInTheDocument()
    expect(screen.getByText('Requirement progress not recorded')).toBeInTheDocument()
    expect(screen.getByText('Time requirement pending; completion date not recorded')).toBeInTheDocument()
    expect(screen.getByText('Not recorded')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument()
  })

  it('preserves recorded requirement credit even when the computed state is not started', () => {
    render(<CadetBriefCard {...cadetProps} row={{ ...cadetRow, state: 'NOT_STARTED' }} />)
    expect(screen.getByRole('img')).toHaveAccessibleName('4 of 8 next-achievement requirements complete')
    expect(screen.queryByText(/No progress recorded/)).not.toBeInTheDocument()
    expect(screen.getByText('Review requirements to plan the next achievement')).toBeInTheDocument()
  })

  it('shows simultaneous missing HFZ, pending time, expired ES and honor credit without losing either blocker', () => {
    render(<CadetBriefCard {...cadetProps} row={{ ...cadetRow, hfzValidUntil: null, tigCompleteOn: '2026-10-10' }} />)
    expect(screen.getByText('No HFZ credit on file; the next promotion requires one')).toBeInTheDocument()
    expect(screen.getByText(/Time in grade also pending until/)).toBeInTheDocument()
    expect(screen.getByText('1 expired ES')).toBeInTheDocument()
    expect(screen.getByText('1 honor credit earned')).toBeInTheDocument()
  })

  it('treats Spaatz completion as completion rather than missing requirements', () => {
    render(<CadetBriefCard {...cadetProps} row={{ ...cadetRow, state: 'SPAATZ_COMPLETE', nextAchvId: null, nextReqSummary: null }} />)
    expect(screen.getByRole('heading', { name: 'Gen Carl A Spaatz' })).toBeInTheDocument()
    expect(screen.getByText('Final cadet milestone recorded complete')).toBeInTheDocument()
    expect(screen.queryByText('Requirement progress not recorded')).not.toBeInTheDocument()
  })
})
