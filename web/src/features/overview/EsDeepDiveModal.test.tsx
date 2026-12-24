/*
 * EsDeepDiveModal (EsDeepDiveModal.tsx): the initialTab resync on reopen
 * (useEffect on [open, initialTab]), the Overview tab carrying the same five
 * component labels and InfoDots as the section (both from esShared), and the
 * team ledger rendered by the one shared EsTeamLedger on both surfaces.
 */
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EsDeepDiveModal, type EsDeepDiveTab } from './EsDeepDiveModal'
import { EsReadinessSection } from './EsReadinessSection'
import { esComponentFigures, esTeamRows } from './esShared'
import { esAnalysis } from '../../test/fixtures/overview-sections'
import { expectNoA11yViolations } from '../../test/axe'

function Harness() {
  const [tab, setTab] = useState<EsDeepDiveTab | null>(null)
  return (
    <>
      <button type="button" onClick={() => setTab('overview')}>
        Open on Overview
      </button>
      <button type="button" onClick={() => setTab('pipeline')}>
        Open on Pipeline
      </button>
      <button type="button" onClick={() => setTab('expirations')}>
        Open on Expirations
      </button>
      <EsDeepDiveModal
        es={esAnalysis}
        open={tab !== null}
        initialTab={tab ?? 'overview'}
        onClose={() => setTab(null)}
      />
    </>
  )
}

const selectedTab = () => screen.getByRole('tab', { selected: true })
const teamTestid = (name: string) => `es-team-${name.toLowerCase().replace(/\s+/g, '-')}`

describe('EsDeepDiveModal', () => {
  it('opens on initialTab and re-applies a different initialTab when reopened', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Open on Pipeline' }))
    expect(selectedTab()).toHaveTextContent('Pipeline')
    expect(screen.getByText(/in training across/)).toBeInTheDocument()

    // The viewer wanders to another tab, then closes.
    await user.click(screen.getByRole('tab', { name: 'Insights' }))
    expect(selectedTab()).toHaveTextContent('Insights')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Reopening from a different verdict lands on that tab, not the stale one.
    await user.click(screen.getByRole('button', { name: 'Open on Expirations' }))
    expect(selectedTab()).toHaveTextContent('Expirations')
    expect(screen.getByText(/expiring within the next 90 days/)).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Open on Overview' }))
    expect(selectedTab()).toHaveTextContent('Overview')
  })

  it('distinguishes multiple training records from unique members', () => {
    const first = esAnalysis.pipeline.activeTraining[0]!
    const es = { ...esAnalysis, pipeline: { ...esAnalysis.pipeline, activeTraining: [first, { ...first, achvId: first.achvId + 1, position: 'Second position' }] } }
    render(<EsDeepDiveModal es={es} open onClose={() => {}} initialTab="pipeline" />)
    expect(screen.getByText(/in training across/)).toHaveTextContent('2 qualifications in training across 1 member.')
  })

  it('offers a reset when roster filters have no matches', async () => {
    const user = userEvent.setup()
    render(<EsDeepDiveModal es={esAnalysis} open onClose={() => {}} initialTab="roster" />)
    await user.type(screen.getByRole('textbox', { name: 'Find an ES member' }), 'no-such-member')
    expect(screen.getByText('No ES members match')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear roster filters' }))
    expect(screen.queryByText('No ES members match')).not.toBeInTheDocument()
  })

  it('renders the same five component labels and InfoDots as the section, both from esComponentFigures', async () => {
    const user = userEvent.setup()
    const labels = esComponentFigures(esAnalysis.readinessComponents).map(f => String(f.label))
    expect(labels).toHaveLength(5)

    const section = render(<EsReadinessSection es={esAnalysis} />)
    const inSection = labels.map(
      l => within(section.container).getByRole('button', { name: `About ${l}` }).getAttribute('aria-label'),
    )
    section.unmount()

    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open on Overview' }))
    const dialog = screen.getByRole('dialog')
    const inModal = labels.map(
      l => within(dialog).getByRole('button', { name: `About ${l}` }).getAttribute('aria-label'),
    )
    expect(inModal).toEqual(inSection)
    for (const f of esComponentFigures(esAnalysis.readinessComponents)) {
      expect(within(dialog).getByRole('img', { name: `${f.meter} of 100` })).toBeInTheDocument()
    }

    // The tooltip opens inside the modal, and its Escape closes the tooltip only.
    await user.click(within(dialog).getByRole('button', { name: 'About Teams' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent(/Worth 35 of the 100 overall readiness points/)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows the same team ledger and WATCH gap marks as the section (shared EsTeamLedger)', async () => {
    const user = userEvent.setup()
    const rows = esTeamRows(esAnalysis)
    const gaps = rows.flatMap(r => r.gaps)
    expect(gaps).toEqual(expect.arrayContaining(['Need IC', 'Need 1 pilot']))

    const section = render(<EsReadinessSection es={esAnalysis} />)
    const sectionLedger = rows.map(
      r => within(section.container).getByTestId(teamTestid(r.name)).textContent,
    )
    section.unmount()

    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open on Overview' }))
    const dialog = screen.getByRole('dialog')
    const modalLedger = rows.map(r => within(dialog).getByTestId(teamTestid(r.name)).textContent)
    expect(modalLedger).toEqual(sectionLedger)

    for (const gap of gaps) {
      const mark = within(dialog).getByText(gap).parentElement as HTMLElement
      expect(within(mark).getByText('Warning:')).toHaveClass('sr-only')
    }
    expect(within(dialog).getByTestId('es-team-command-staff')).toHaveTextContent('Need IC')
  })

  it('is a named dialog with six tabs that Escape closes, and has no accessibility violations', async () => {
    const user = userEvent.setup()
    const { container } = render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open on Overview' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAccessibleName('Emergency Services Readiness')
    expect(dialog).toHaveFocus()
    expect(within(dialog).getByRole('tablist')).toBeInTheDocument()
    expect(within(dialog).getAllByRole('tab').map(t => t.textContent)).toEqual([
      'Overview',
      'ES Roster',
      'Qualifications',
      'Expirations',
      'Pipeline',
      'Insights',
    ])
    await expectNoA11yViolations(container)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
