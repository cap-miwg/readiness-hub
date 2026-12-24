import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import type { LogisticsResponse } from '@shared/logisticsContracts'
import { renderWithProviders } from '../../test/render'
import { cadetsOverview, seniorsOverview } from '../../test/fixtures/pages-home'
import { vehicles, vehicleSummary } from '../../test/fixtures/overview-sections'
import { CadetProgramBody, cadetProgramRollup, PdBody, PersonnelBody } from './rosterSections'
import { LogisticsSection } from './LogisticsSection'
import { expectNoA11yViolations } from '../../test/axe'

const scope = { orgid: 490, descendants: true }
const logistics: LogisticsResponse = {
  ...scope, recorded: true, vehicles, vehicleSummary, equipment: [],
  equipmentSummary: { total: 0, issuedCount: 0, byStatus: [] }, property: [],
}

describe('Expanded readiness work areas', () => {
  it('keeps cadet review beside the promotion summary and preserves selected scope', () => {
    renderWithProviders(<CadetProgramBody {...scope} cadets={cadetsOverview}
      rollup={cadetProgramRollup(cadetsOverview.rows, Date.UTC(2026, 8, 2))} />)
    expect(screen.getByRole('heading', { name: 'Promotion planning' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Cadet Dashboard' })).toHaveAttribute('href', '/cadets?orgid=490&descendants=1')
  })

  it('accounts for cadets whose phase is not recorded instead of losing them from the distribution', () => {
    const cadets = { ...cadetsOverview, tiles: { ...cadetsOverview.tiles, phases: { '1': 35, '2': 5, '3': 0, '4': 1 } } }
    const rollup = { ...cadetProgramRollup(cadets.rows, Date.UTC(2026, 8, 2)), total: 60 }
    renderWithProviders(<CadetProgramBody {...scope} cadets={cadets} rollup={rollup} />)
    expect(within(screen.getByTestId('cadet-phase-unknown')).getByText('19')).toBeInTheDocument()
    expect(screen.getByText('Phase not recorded')).toBeInTheDocument()
  })

  it('describes pending members without claiming a count of levels', () => {
    renderWithProviders(<PdBody {...scope} seniors={seniorsOverview} awaiting={2} />)
    expect(screen.getByRole('heading', { name: '2 senior members await level approval' })).toBeInTheDocument()
    expect(screen.getByText('2 senior members have a level awaiting approval in eServices')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Senior Dashboard' })).toHaveAttribute('href', '/seniors?orgid=490&descendants=1')
  })

  it('renders a neutral senior-empty scope without a misleading progression grid', () => {
    renderWithProviders(<PdBody {...scope} seniors={{ ...seniorsOverview, rows: [] }} awaiting={0} />)
    expect(screen.getByText('No senior members in this scope.')).toBeInTheDocument()
    expect(screen.queryByText('Level progression')).not.toBeInTheDocument()
  })

  it('leads renewal planning with expired memberships and a scoped report link', () => {
    renderWithProviders(<PersonnelBody {...scope} buckets={{ pastDue: 2, in30: 3, in60: 4, in90: 1 }} />)
    expect(screen.getByRole('heading', { name: '2 memberships need renewal follow-up' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open renewal report' })).toHaveAttribute('href', '/reports?report=membership-lapse&orgid=490&descendants=1')
  })

  it('links a down-vehicle review to the same scope and keeps the source explicit', async () => {
    const { container } = renderWithProviders(<LogisticsSection logistics={logistics} />)
    expect(screen.getByRole('heading', { name: '1 vehicle needs a status review' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open asset report' })).toHaveAttribute('href', '/reports?report=logistics-property&orgid=490&descendants=1')
    expect(screen.getByText(/ORMS remains the source of record/)).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })
})
