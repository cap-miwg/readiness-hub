/*
 * The findings row and the small surface controls around it: FindingRow (and
 * FindingsList's empty state), ExpandCollapseAllControl, PanelHeader,
 * PageHeader and Tabs. Guards: the verdict word never appears without its
 * screen-reader prefix, the action slot stacks under the sentence on phones
 * (the class tokens the review measured), the collapse control's single label
 * casing, the one panel-header treatment, and the PageHeader `min-w-0` that
 * stopped /admin from scrolling sideways.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  ExpandCollapseAllControl,
  FindingRow,
  FindingsList,
  PageHeader,
  PanelHeader,
  Tabs,
} from './ui'
import { expectNoA11yViolations } from '../test/axe'
import { tabs } from '../test/fixtures/kit'

describe('FindingRow', () => {
  it.each([
    ['action', 'Action', 'Alert:'],
    ['watch', 'Watch', 'Warning:'],
    ['plan', 'Plan', 'Planned:'],
  ] as const)('%s renders the visible word "%s" preceded by the sr prefix "%s"', (category, word, sr) => {
    render(
      <FindingsList>
        <FindingRow category={category} index={1}>
          Ground Team Leader rests on one qualified member.
        </FindingRow>
      </FindingsList>,
    )
    const row = screen.getByRole('listitem')
    expect(within(row).getByText(word)).toBeInTheDocument()
    expect(within(row).getByText(sr)).toHaveClass('sr-only')
    expect(row).toHaveTextContent('Ground Team Leader rests on one qualified member.')
    // The verdict glyph is decorative; the word carries the meaning.
    expect(row.querySelector('[aria-hidden]')).not.toBeNull()
  })

  it('renders the index and the footer expander below the sentence', () => {
    render(
      <FindingsList>
        <FindingRow category="watch" index={3} footer={<p>Reason editor</p>}>
          2 memberships expire within 30 days.
        </FindingRow>
      </FindingsList>,
    )
    const row = screen.getByRole('listitem')
    expect(row).toHaveTextContent(/^3/)
    expect(within(row).getByText('Reason editor')).toBeInTheDocument()
  })

  it('stacks the action under the sentence on phones and returns it to the right from sm up', () => {
    render(
      <FindingsList>
        <FindingRow category="action" action={<a href="#review">Review expirations</a>}>
          1 Emergency Services qualification expired in the last 60 days.
        </FindingRow>
      </FindingsList>,
    )
    const slot = screen.getByRole('link', { name: 'Review expirations' }).parentElement
    expect(slot?.className).toMatch(/\bbasis-full\b/)
    expect(slot?.className).toMatch(/\bsm:basis-auto\b/)
    expect(slot?.className).toMatch(/\bsm:ml-auto\b/)
  })

  it('FindingsList shows the calm empty state when there are no rows', () => {
    const { rerender } = render(<FindingsList />)
    expect(screen.getByText('No open findings.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()

    rerender(<FindingsList empty="Nothing needs attention." />)
    expect(screen.getByText('Nothing needs attention.')).toBeInTheDocument()
  })
})

describe('ExpandCollapseAllControl', () => {
  it('offers exactly "Expand all" and "Collapse all" (sentence case) and fires each handler', async () => {
    const user = userEvent.setup()
    const onExpandAll = vi.fn()
    const onCollapseAll = vi.fn()
    render(<ExpandCollapseAllControl onExpandAll={onExpandAll} onCollapseAll={onCollapseAll} />)

    const expand = screen.getByRole('button', { name: 'Expand all' })
    const collapse = screen.getByRole('button', { name: 'Collapse all' })
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Collapse All' })).not.toBeInTheDocument()

    await user.click(expand)
    expect(onExpandAll).toHaveBeenCalledTimes(1)
    await user.click(collapse)
    expect(onCollapseAll).toHaveBeenCalledTimes(1)
  })

  it('disables both controls together', () => {
    render(<ExpandCollapseAllControl onExpandAll={vi.fn()} onCollapseAll={vi.fn()} disabled />)
    expect(screen.getByRole('button', { name: 'Expand all' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Collapse all' })).toBeDisabled()
  })
})

describe('PanelHeader', () => {
  it('renders an h3 by default and the requested level with its id', () => {
    const { rerender } = render(<PanelHeader title="Needs attention" />)
    expect(screen.getByRole('heading', { level: 3, name: 'Needs attention' })).toBeInTheDocument()

    rerender(<PanelHeader as="h2" id="lbl-queue" title="Needs attention" />)
    const h2 = screen.getByRole('heading', { level: 2, name: 'Needs attention' })
    expect(h2).toHaveAttribute('id', 'lbl-queue')
  })

  it('renders the actions slot inside the strip', () => {
    render(<PanelHeader title="Needs attention" actions={<button type="button">Manage findings</button>} />)
    expect(screen.getByRole('button', { name: 'Manage findings' })).toBeInTheDocument()
  })
})

describe('PageHeader', () => {
  it('renders the h1, subtitle, and an actions wrapper that can shrink (min-w-0)', () => {
    render(
      <PageHeader
        title="Administration"
        subtitle="Ingest, settings and audit"
        actions={<button type="button">Act</button>}
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Administration' })).toBeInTheDocument()
    expect(screen.getByText('Ingest, settings and audit')).toBeInTheDocument()
    const wrap = screen.getByRole('button', { name: 'Act' }).parentElement
    expect(wrap?.className).toMatch(/\bmin-w-0\b/)
  })
})

describe('Tabs', () => {
  it('exposes a tablist with the active tab selected and reports clicks (no arrow-key model implemented)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Tabs tabs={tabs} active="expirations" onChange={onChange} />)

    expect(screen.getByRole('tablist')).toBeInTheDocument()
    const all = screen.getAllByRole('tab')
    expect(all).toHaveLength(tabs.length)
    expect(screen.getByRole('tab', { name: 'Expirations' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'false')

    await user.click(screen.getByRole('tab', { name: 'Insights' }))
    expect(onChange).toHaveBeenCalledWith('insights')
  })
})

describe('accessibility', () => {
  it('has no violations across the composed surface controls', async () => {
    const { container } = render(
      <div>
        <PageHeader title="Unit Overview" actions={<Tabs tabs={tabs} active="overview" onChange={vi.fn()} />} />
        <PanelHeader
          as="h2"
          id="lbl-queue"
          title="Needs attention"
          actions={<ExpandCollapseAllControl onExpandAll={vi.fn()} onCollapseAll={vi.fn()} />}
        />
        <FindingsList>
          <FindingRow category="action" index={1} action={<a href="#a">Review expirations</a>}>
            1 qualification expired.
          </FindingRow>
          <FindingRow category="watch" index={2}>
            2 memberships expire within 30 days.
          </FindingRow>
          <FindingRow category="plan" index={3}>
            1 level awaiting approval.
          </FindingRow>
        </FindingsList>
      </div>,
    )
    await expectNoA11yViolations(container)
  })
})
