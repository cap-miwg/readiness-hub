/*
 * ParticipationSection (ParticipationSection.tsx): the hasRecentMeetings gate
 * that replaces a stale trend line with an honest sentence, the Sparkline's
 * accessible label naming the range, and guests appearing exactly once (as a
 * count figure, never also as a fact row).
 *
 * Sparkline is inline SVG (ui.tsx), so no chart library is mocked.
 */
import { describe, expect, it } from 'vitest'
import { render as rtlRender, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { ParticipationSection } from './ParticipationSection'
import {
  participation,
  participationNoRecent,
  participationNotRecorded,
} from '../../test/fixtures/overview-sections'
import { expectNoA11yViolations } from '../../test/axe'

const render = (ui: ReactElement) => rtlRender(ui, { wrapper: MemoryRouter })

const NO_TREND = 'Not enough recent attendance logged to show a trend.'

describe('ParticipationSection', () => {
  it('omits the sparkline and says so when nothing was logged in the last 90 days', () => {
    const { container } = render(<ParticipationSection participation={participationNoRecent} />)
    expect(screen.getByText(NO_TREND)).toBeInTheDocument()
    expect(screen.getByText('Not assessed without recent meeting records')).toBeInTheDocument()
    expect(screen.queryByText(/Every active member has been marked present/)).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /attendance rate/ })).not.toBeInTheDocument()
    expect(container.querySelector('polyline')).toBeNull()
    expect(screen.queryByText('12-month attendance rate')).not.toBeInTheDocument()
    // The figures still render honestly: zero meetings, no rate.
    expect(screen.getByText('Meetings, 90 days')).toBeInTheDocument()
    expect(screen.getByText('--')).toBeInTheDocument()
  })

  it('draws the sparkline with an accessible label naming the range when meetings are recent', () => {
    const { container } = render(<ParticipationSection participation={participation} />)
    const spark = screen.getByRole('img', { name: /^12-month attendance rate, 75% in .+ to 88% in .+$/ })
    expect(spark.tagName.toLowerCase()).toBe('svg')
    expect(container.querySelector('polyline')).not.toBeNull()
    expect(screen.getByText('75% to 88%')).toBeInTheDocument()
    expect(screen.getByText('12-month attendance rate')).toBeInTheDocument()
    expect(screen.queryByText(NO_TREND)).not.toBeInTheDocument()
  })

  it('reports guests exactly once, as a count figure with its InfoDot, never as a fact row', () => {
    render(<ParticipationSection participation={participation} />)
    expect(screen.getAllByText(/guests/i)).toHaveLength(1)
    expect(screen.getByText('Guests, 90 days')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'About Guests, 90 days' })).toBeInTheDocument()
    expect(screen.getAllByText('5')).toHaveLength(1)
    expect(screen.getByText('8')).toBeInTheDocument()
    expect(screen.getByText('82%')).toBeInTheDocument()
  })

  it('marks quiet members as a WATCH verdict and names them at single-unit scope', () => {
    render(<ParticipationSection participation={participation} />)
    const label = screen.getByText('3 members without a present or excused mark in 60 days')
    expect(label.parentElement).toHaveTextContent('Warning:')
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getAllByText('Nash, Nico').length).toBeGreaterThan(0)
    expect(screen.getByText('Not in the last 12 months')).toBeInTheDocument()
    expect(screen.getByText(/Names are shown at single-unit scope only/)).toBeInTheDocument()
  })

  it('renders the neutral NOT RECORDED body when the unit logs no attendance', () => {
    render(<ParticipationSection participation={participationNotRecorded} />)
    expect(screen.getByText(/No attendance recorded in eServices for this unit/)).toBeInTheDocument()
    expect(screen.queryByText('Meetings, 90 days')).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('has no accessibility violations', async () => {
    const { container } = render(<ParticipationSection participation={participation} />)
    await expectNoA11yViolations(container)
  })
})
