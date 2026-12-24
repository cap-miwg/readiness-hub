/*
 * RecruitingSection (RecruitingSection.tsx) rendered on the area-D fixtures:
 * the four sustainability components each carry an InfoDot and a meter, the
 * MetricStat column renders its retention meter, composition bar, legend and
 * signed delta tag, the focus-area callout names the weakest component, and
 * the membership caption separates operational members (seniors and cadets)
 * from the roster total whenever patrons or sponsors sit on it.
 *
 * StrengthChart is inline SVG (no chart.js), so nothing is mocked here; its
 * own contract (window toggles, caption maths) is Area C's.
 */
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RecruitingSection } from './RecruitingSection'
import { orgStats, orgStatsAllOperational, strengthSeries } from '../../test/fixtures/overview-sections'
import { expectNoA11yViolations } from '../../test/axe'

const DIAG = 'orgStats null for orgid 490 (no ORGStatistics rows in scope)'

function renderSection(stats = orgStats) {
  return render(
    <RecruitingSection
      orgStats={stats}
      strengthSeries={strengthSeries}
      strengthDelta12mo={3}
      emptyDiagnostic={DIAG}
    />,
  )
}

/** Label, strip cell testid, and the fixture's component score (orgStats.metrics.sustainability). */
const COMPONENTS = [
  { label: 'Recruiting', testid: 'rr-metric-recruiting-rate', value: 70 },
  { label: 'Retention', testid: 'rr-metric-retention-rate', value: 58 },
  { label: 'Growth', testid: 'rr-metric-net-growth', value: 80 },
  { label: 'Stability', testid: 'rr-metric-stability', value: 90 },
] as const

describe('RecruitingSection', () => {
  it('renders four component figures, each with a meter and an InfoDot that states the 0 to 100 scale', async () => {
    const user = userEvent.setup()
    renderSection()
    for (const c of COMPONENTS) {
      const cell = screen.getByTestId(c.testid)
      expect(within(cell).getByText(String(c.value))).toBeInTheDocument()
      expect(within(cell).getByRole('img', { name: `${c.value} of 100` })).toBeInTheDocument()

      const dot = within(cell).getByRole('button', { name: `About ${c.label}` })
      await user.click(dot)
      expect(dot).toHaveAttribute('aria-expanded', 'true')
      const tip = screen.getByRole('tooltip')
      expect(tip).toHaveTextContent(/0 to 100/)
      expect(tip).toHaveTextContent(/of the 100 overall sustainability points/)
    }
    // Single-open token (ui.tsx openInfoDot): opening each in turn leaves exactly one.
    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
  })

  it('renders the MetricStat column: retention meter, composition bar with legend, and a signed delta tag', () => {
    renderSection()
    expect(screen.getByTestId('sustainability-score')).toHaveTextContent('72')
    expect(screen.getByText('Good')).toBeInTheDocument()

    const retention = screen.getByTestId('rr-fact-retention')
    expect(within(retention).getByText('85%')).toBeInTheDocument()
    expect(within(retention).getByText('of memberships renewed')).toBeInTheDocument()
    expect(within(retention).getByRole('img', { name: '85 of 100' })).toBeInTheDocument()

    const recruiting = screen.getByTestId('rr-fact-recruiting')
    expect(within(recruiting).getByText('2/mo')).toBeInTheDocument()
    const delta = within(recruiting).getByText('+12% vs prior')
    // Direction rides on the glyph and Symbol Blue, never on a red/green verdict tone.
    expect(delta.className).not.toMatch(/scarlet|afyellow/)
    expect(delta.querySelector('svg')).not.toBeNull()

    const growth = screen.getByTestId('rr-fact-growth')
    expect(within(growth).getByText('+3')).toBeInTheDocument()
    expect(within(growth).getByText('members over the period')).toBeInTheDocument()
    expect(within(growth).queryByText('Declining')).not.toBeInTheDocument()

    const membership = screen.getByTestId('rr-fact-membership')
    expect(within(membership).getByText('42')).toBeInTheDocument()
    const bar = within(membership).getByRole('img', {
      name: '20 seniors, 17 cadets, 2 cadet sponsors, 3 patrons',
    })
    expect(bar.children).toHaveLength(4)
    for (const item of ['20 seniors', '17 cadets', '2 cadet sponsors', '3 patrons']) {
      expect(within(membership).getByText(item)).toBeInTheDocument()
    }
  })

  it('names the lowest component in the Focus area callout', () => {
    renderSection()
    expect(screen.getByText('Focus area: Retention.')).toBeInTheDocument()
    expect(screen.getByText(/At 58 it is the lowest component/)).toBeInTheDocument()
  })

  it('separates operational members from the roster total only when patrons or sponsors are on it', () => {
    const { unmount } = renderSection()
    expect(
      screen.getByText('on the roster, 37 of them operational (seniors and cadets)'),
    ).toBeInTheDocument()
    unmount()

    renderSection(orgStatsAllOperational)
    expect(screen.getByText('on the roster, all operational (seniors and cadets)')).toBeInTheDocument()
    expect(screen.queryByText(/of them operational/)).not.toBeInTheDocument()
    // No patron or sponsor slice and no legend entry for an empty category.
    expect(screen.getByRole('img', { name: '20 seniors, 17 cadets' }).children).toHaveLength(2)
    expect(screen.queryByText(/patron/)).not.toBeInTheDocument()
  })

  it('renders the empty state with the diagnostic when there is no ORGStatistics history', () => {
    render(
      <RecruitingSection
        orgStats={null}
        strengthSeries={undefined}
        strengthDelta12mo={null}
        emptyDiagnostic={DIAG}
      />,
    )
    expect(screen.getByTestId('recruiting-section')).toBeInTheDocument()
    expect(screen.getByText(/No historical membership data is available/)).toBeInTheDocument()
    expect(screen.getByText(DIAG)).toBeInTheDocument()
    expect(screen.queryByTestId('sustainability-score')).not.toBeInTheDocument()
  })

  it('has no accessibility violations', async () => {
    const { container } = renderSection()
    await expectNoA11yViolations(container)
  })
})
