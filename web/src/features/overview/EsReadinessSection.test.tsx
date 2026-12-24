/*
 * EsReadinessSection (EsReadinessSection.tsx) on the area-D ES fixture: five
 * component meters from esShared, the verdict rows leading the fact ledger
 * with their inline deep-link actions, the qualification-health bar with
 * expired in the scarlet verdict tone, the aircraft disclaimer, the capped
 * training-pipeline breakdown, and team gaps as WATCH marks.
 */
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EsReadinessSection } from './EsReadinessSection'
import { esComponentFigures } from './esShared'
import { esAnalysis, esAnalysisQuiet, vehicles, vehicleSummary } from '../../test/fixtures/overview-sections'
import { expectNoA11yViolations } from '../../test/axe'

function renderSection(es = esAnalysis) {
  return render(<EsReadinessSection es={es} vehicles={vehicles} vehicleSummary={vehicleSummary} />)
}

/** The VerdictMark wrapping a visible label (ui.tsx VerdictMark: glyph, sr prefix, label). */
function markOf(label: HTMLElement): HTMLElement {
  return label.parentElement as HTMLElement
}

describe('EsReadinessSection', () => {
  it('renders the five readiness components from esShared, each with an info dot and a meter out of 100', () => {
    renderSection()
    const figures = esComponentFigures(esAnalysis.readinessComponents)
    expect(figures.map(f => f.label)).toEqual(['Teams', 'Quals', 'Evaluators', 'Resilience', 'Pipeline'])
    for (const f of figures) {
      expect(screen.getByRole('button', { name: `About ${String(f.label)}` })).toBeInTheDocument()
      expect(screen.getByRole('img', { name: `${f.meter} of 100` })).toBeInTheDocument()
    }
    expect(screen.getAllByRole('img', { name: /of 100$/ })).toHaveLength(5)
    expect(screen.getByTestId('es-readiness-score')).toHaveTextContent('61')
    expect(screen.getByText('Fair')).toBeInTheDocument()
  })

  it('leads the ledger with the verdict rows, each carrying its inline deep-link action', () => {
    renderSection()
    const spofRow = screen.getByTestId('es-alerts')
    const ledger = spofRow.parentElement as HTMLElement
    const rows = Array.from(ledger.children) as HTMLElement[]

    // Verdicts first, then the neutral rows: SPOF, expiring, GES, evaluators, pipeline.
    expect(rows[0]).toBe(spofRow)
    expect(rows[1]).toHaveTextContent('Expiring within 90 days')
    expect(rows).toHaveLength(2)
    expect(screen.getByRole('heading', { name: 'Training and evaluator coverage' })).toBeInTheDocument()
    expect(screen.getByText('General Emergency Services')).toBeInTheDocument()
    expect(screen.getByText('Evaluator coverage')).toBeInTheDocument()

    // SPOF names the position at rest as an ACTION mark (the member name lives in the deep dive).
    expect(spofRow).toHaveTextContent('Single point of failure')
    expect(markOf(within(spofRow).getByText('Ground Team Leader'))).toHaveTextContent('Alert:')
    expect(spofRow).not.toHaveTextContent('Doe, Jane')
    expect(within(spofRow).getByRole('button', { name: 'View position' })).toBeInTheDocument()

    const expiringRow = rows[1] as HTMLElement
    expect(markOf(within(expiringRow).getByText('1 qualification'))).toHaveTextContent('Warning:')
    expect(within(expiringRow).getByRole('button', { name: 'Review expirations' })).toBeInTheDocument()
  })

  it('opens the deep dive on the tab that answers each inline action', async () => {
    const user = userEvent.setup()
    renderSection()

    const openAndCheck = async (testid: string, tabName: string) => {
      await user.click(screen.getByTestId(testid))
      const modal = screen.getByRole('dialog')
      expect(within(modal).getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true')
      expect(within(modal).getAllByRole('tab', { selected: true })).toHaveLength(1)
      await user.keyboard('{Escape}')
      expect(screen.queryByTestId('es-deep-dive-modal')).not.toBeInTheDocument()
    }

    await openAndCheck('es-spof-link', 'Insights')
    await openAndCheck('es-expiring-link', 'Expirations')
    await openAndCheck('es-expired-link', 'Qualifications')

    await user.click(screen.getByTestId('es-deep-dive-button'))
    expect(
      within(screen.getByRole('dialog')).getByRole('tab', { name: 'Overview' }),
    ).toHaveAttribute('aria-selected', 'true')
  })

  it('shows qualification health as a stacked bar with expired in the scarlet verdict tone and a legend', () => {
    renderSection()
    const bar = screen.getByRole('img', { name: '12 active, 3 in training, 2 expired' })
    expect(bar.children).toHaveLength(3)
    expect(bar.children[0]?.className).toMatch(/\bbg-symbol\b/)
    expect(bar.children[0]?.className).not.toMatch(/scarlet/)
    expect(bar.children[1]?.className).not.toMatch(/scarlet/)
    expect(bar.children[2]?.className).toMatch(/\bbg-scarlet\b/)

    expect(screen.getByText('12 active')).toBeInTheDocument()
    expect(screen.getByText('3 in training')).toBeInTheDocument()
    const expiredLegend = screen.getByText('2 expired')
    expect(expiredLegend.firstElementChild?.className).toMatch(/\bbg-scarlet\b/)
    // The inline action sits beside the expired legend entry.
    expect(within(expiredLegend.parentElement as HTMLElement).getByRole('button', { name: 'Review qualifications' })).toBeInTheDocument()
  })

  it('states that aircraft are managed in eServices (ORMS), not the CAPWATCH extract', () => {
    renderSection()
    expect(
      screen.getByText('Aircraft are managed in eServices (ORMS), not the CAPWATCH extract.'),
    ).toBeInTheDocument()
    const row = screen.getByTestId('es-vehicles')
    expect(row).toHaveTextContent('2 vehicles')
    expect(row).toHaveTextContent('1 van, 1 other')
    expect(row).toHaveTextContent('1 roadable')
    expect(markOf(within(row).getByText('1 down'))).toHaveTextContent('Alert:')
  })

  it('caps the training pipeline breakdown at four positions with a "+N more" tail', () => {
    renderSection()
    expect(screen.getByText('11 qualifications in training')).toBeInTheDocument()
    const breakdown = screen.getByText(/\+2 more/)
    expect(breakdown).toHaveTextContent('(GTM3 3, GTL 2, MRO 2, UDF 2, +2 more)')
    expect(breakdown).not.toHaveTextContent('MP 1')
    expect(breakdown).not.toHaveTextContent('MS 1')
  })

  it('renders team gaps as WATCH marks with the "Warning:" prefix on the yellow diamond', () => {
    renderSection()
    for (const gap of ['Need IC', 'Need 1 pilot', 'Need 1 GTL']) {
      const mark = markOf(screen.getByText(gap))
      expect(within(mark).getByText('Warning:')).toHaveClass('sr-only')
      expect(mark.querySelector('[aria-hidden]')?.className).toMatch(/bg-afyellow/)
    }
    expect(screen.getByTestId('es-team-command-staff')).toHaveTextContent('Need IC')
    expect(screen.getByTestId('es-team-air-operations')).toHaveTextContent('Need 1 pilot')
    expect(screen.getByTestId('es-team-field-operations')).toHaveTextContent(
      '1 ground, 1 UDF team fieldable (1 GTL, 6 GTM, 2 UDF)',
    )
  })

  it('reads "None" for expirations and drops every inline action when there is nothing to act on', () => {
    renderSection(esAnalysisQuiet)
    expect(screen.queryByTestId('es-alerts')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /View position/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Review expirations' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Review qualifications' })).not.toBeInTheDocument()
    expect(screen.getByText('0 expired')).toBeInTheDocument()
    const expiringRow = screen.getByText('Expiring within 90 days').parentElement as HTMLElement
    expect(expiringRow).toHaveTextContent('None')
    // With no verdicts the expiring row is the first neutral row.
    expect(expiringRow.parentElement?.children[0]).toBe(expiringRow)
  })

  it('has no accessibility violations', async () => {
    const { container } = renderSection()
    await expectNoA11yViolations(container)
  })
})
