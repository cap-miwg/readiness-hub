import { findingsForModal } from '../../test/fixtures/overview-sections'
/*
 * RespondFindingsModal (RespondFindingsModal.tsx) over a stateful MSW
 * findings queue (test/fixtures/overview-sections.ts findingsScenario): the
 * dialog name, the phone-stacking action wrapper (basis-full sm:basis-auto,
 * parity with FindingRow), the ack POST body and the row's move into the
 * Handled list with "Handled by <actor>" in the app's date voice, Restore
 * through unack, and the inline error.
 *
 * The modal takes findings as props, so the harness reads them through
 * useFindings: the ack mutation invalidates that query, the refetch returns
 * the scenario's mutated state, and the row moves for real.
 */
import { useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { RespondFindingsModal } from './RespondFindingsModal'
import { useFindings } from './useOverviewData'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/msw'
import { SQUADRON_ORGID } from '../../test/fixtures'
import {
  ACK_ACTOR,
  ACK_CREATED_AT,
  ackFailing,
  expiredFinding,
  findingsScenario,
  handledFinding,
  openFindings,
  type FindingsScenario,
} from '../../test/fixtures/overview-sections'
import { expectNoA11yViolations } from '../../test/axe'

const UNIT = 'Monroe Composite Squadron'
const OPTS: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
/** The app's stamp voice (components/dates.ts formatStampDate): viewer clock, undefined locale. */
const stampDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, OPTS)

function Harness() {
  const q = useFindings(SQUADRON_ORGID, false)
  const [open, setOpen] = useState(true)
  if (q.data === undefined) return <p>Loading findings</p>
  return (
    <RespondFindingsModal
      open={open}
      onClose={() => setOpen(false)}
      unitName={UNIT}
      findings={q.data.findings}
      openFindingCount={q.data.openFindingCount}
      cleared={q.data.clearedFindings}
      orgid={SQUADRON_ORGID}
      descendants={false}
    />
  )
}

async function openModal() {
  const utils = renderWithProviders(<Harness />)
  const dialog = await screen.findByRole('dialog')
  return { ...utils, dialog }
}

describe('RespondFindingsModal', () => {
  let scenario: FindingsScenario
  beforeEach(() => {
    scenario = findingsScenario()
    server.use(...scenario.handlers)
  })

  it('shows the full open total when the priority list is capped', async () => {
    scenario = findingsScenario({ ...findingsForModal, openFindingCount: 9 })
    server.use(...scenario.handlers)
    const { dialog } = await openModal()
    expect(within(dialog).getByRole('status')).toHaveTextContent('9 open')
    expect(within(dialog).getByText(/Showing the top/)).toHaveTextContent('Other open findings appear as these are handled.')
  })

  it('names its purpose and unit and lists each open finding with its chip, sentence and action link', async () => {
    const { dialog } = await openModal()
    expect(dialog).toHaveAccessibleName("Manage findings")
    expect(dialog).toHaveAccessibleDescription(UNIT)
    expect(screen.getByRole('heading', { level: 2, name: "Manage findings" })).toBeInTheDocument()

    const expiredRow = within(dialog).getByText(expiredFinding.text).closest('li') as HTMLElement
    const expiredChip = within(expiredRow).getByText('Action')
    expect(expiredChip).toHaveTextContent('Alert:')
    expect(within(expiredRow).getByRole('link', { name: 'Review expirations' })).toHaveAttribute(
      'href',
      expiredFinding.href,
    )
    expect(within(expiredRow).getByLabelText(/Reason or context/)).toBeInTheDocument()

    const expiringRow = within(dialog).getByText(openFindings[1]?.text ?? '').closest('li') as HTMLElement
    expect(within(expiringRow).getByText('Watch')).toHaveTextContent('Warning:')
    expect(within(expiringRow).getByRole('link', { name: 'Open renewal list' })).toBeInTheDocument()

    const handled = screen.getByTestId('respond-findings-handled-list')
    expect(within(handled).getByText(handledFinding.text)).toBeInTheDocument()
    expect(within(handled).getByText(/Handled by/)).toHaveTextContent(
      `Handled by ${handledFinding.ack.actorName}: ${handledFinding.ack.reason} (${stampDate(handledFinding.ack.createdAt)})`,
    )
    expect(within(handled).getByRole('button', { name: 'Restore' })).toBeInTheDocument()
  })

  it('stacks each open finding action on its own line below sm (basis-full, sm:basis-auto), like FindingRow', async () => {
    const { dialog } = await openModal()
    for (const f of openFindings) {
      const link = within(dialog).getByRole('link', { name: f.actionLabel })
      const wrapper = link.parentElement as HTMLElement
      expect(wrapper.className).toMatch(/\bbasis-full\b/)
      expect(wrapper.className).toMatch(/\bsm:basis-auto\b/)
      expect(wrapper.className).toMatch(/\bsm:ml-auto\b/)
    }
    // The handled attribution drops under its sentence the same way.
    const attribution = within(screen.getByTestId('respond-findings-handled-list')).getByText(/Handled by/)
    expect(attribution.className).toMatch(/\bbasis-full\b/)
    expect(attribution.className).toMatch(/\bsm:basis-auto\b/)
  })

  it('posts the reason to the ack path and moves the finding to Handled with the actor and a month-first date', async () => {
    const { user } = await openModal()
    const id = expiredFinding.id
    const reason = 'Renewals scheduled at the next meeting'

    const submit = screen.getByTestId(`respond-finding-submit-${id}`)
    expect(submit).toBeDisabled()
    await user.type(screen.getByTestId(`respond-finding-reason-${id}`), reason)
    expect(submit).toBeEnabled()
    await user.click(submit)

    const handled = screen.getByTestId('respond-findings-handled-list')
    await within(handled).findByText(expiredFinding.text)

    expect(scenario.requests).toEqual([
      {
        path: `/api/orgs/${SQUADRON_ORGID}/findings/${id}/ack`,
        body: { descendants: false, category: 'action', text: expiredFinding.text, reason },
      },
    ])
    // The row left the open list ...
    expect(screen.queryByTestId(`respond-finding-reason-${id}`)).not.toBeInTheDocument()
    // ... and is attributed in the app's one date voice.
    const row = within(handled).getByText(expiredFinding.text).closest('li') as HTMLElement
    expect(row).toHaveTextContent(`Handled by ${ACK_ACTOR}: ${reason} (${stampDate(ACK_CREATED_AT)})`)
    // Never the en-GB day-first form this file used to hardcode (skipped where the
    // viewer's own locale legitimately IS day-first, since then the two coincide).
    const dayFirst = new Date(ACK_CREATED_AT).toLocaleDateString('en-GB', OPTS)
    if (dayFirst !== stampDate(ACK_CREATED_AT)) expect(row.textContent).not.toContain(dayFirst)
    expect(row.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}T/)
  })

  it('restores a handled finding through the unack path and returns it to the open list', async () => {
    const { user } = await openModal()
    await user.click(screen.getByTestId(`respond-finding-restore-${handledFinding.id}`))
    await screen.findByTestId(`respond-finding-reason-${handledFinding.id}`)
    expect(scenario.requests).toEqual([
      { path: `/api/orgs/${SQUADRON_ORGID}/findings/${handledFinding.id}/unack`, body: { descendants: false } },
    ])
    // Nothing handled remains, so the Handled section is gone.
    expect(screen.queryByTestId('respond-findings-handled-list')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View position' })).toBeInTheDocument()
  })

  it('shows the server message inline when the ack fails, and leaves the finding open', async () => {
    server.use(ackFailing('Reason is required'))
    const { user } = await openModal()
    const id = expiredFinding.id
    await user.type(screen.getByTestId(`respond-finding-reason-${id}`), 'x')
    await user.click(screen.getByTestId(`respond-finding-submit-${id}`))
    expect(await screen.findByTestId(`respond-finding-error-${id}`)).toHaveTextContent('Reason is required')
    expect(screen.getByTestId(`respond-finding-reason-${id}`)).toBeInTheDocument()
    expect(screen.getByTestId(`respond-finding-submit-${id}`)).toBeEnabled()
    expect(scenario.requests).toHaveLength(0)
  })

  it('has no accessibility violations', async () => {
    const { container } = await openModal()
    await expectNoA11yViolations(container)
  })
})
