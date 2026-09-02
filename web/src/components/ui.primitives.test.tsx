/*
 * The verdict grammar and the small primitives: VerdictGlyph / VerdictMark /
 * Badge (color never appears without words), ProgressBar, LinkButton, Banner,
 * EmptyState and Spinner. Guards the screen-reader prefixes, the decorative
 * glyphs being hidden, the progressbar value contract, the link/anchor split,
 * and the alert vs status roles of the banner kinds.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Badge, Banner, EmptyState, LinkButton, ProgressBar, Spinner, VerdictMark } from './ui'
import { expectNoA11yViolations } from '../test/axe'
import { renderWithProviders } from '../test/render'

describe('VerdictMark', () => {
  it.each([
    ['action', 'Alert:'],
    ['watch', 'Warning:'],
    ['plan', 'Planned:'],
    ['notRecorded', 'Not recorded:'],
  ] as const)('%s pairs a hidden glyph with the sr prefix "%s" and the visible label', (kind, sr) => {
    const { container } = render(<VerdictMark kind={kind} label="2 expired" />)
    expect(screen.getByText(sr)).toHaveClass('sr-only')
    expect(screen.getByText('2 expired')).toBeInTheDocument()
    const glyph = container.querySelector('span[aria-hidden]')
    expect(glyph).not.toBeNull()
    expect(glyph).toBeEmptyDOMElement()
  })

  it('neutral carries no prefix: the label is the whole announcement', () => {
    const { container } = render(<VerdictMark kind="neutral" label="No alerts" />)
    expect(container).toHaveTextContent(/^No alerts$/)
    expect(container.querySelector('.sr-only')).toBeNull()
  })
})

describe('Badge', () => {
  it('red and amber tones add a glyph and the sr prefix; identity and neutral tones do not', () => {
    const { container, rerender } = render(<Badge tone="red">Expired</Badge>)
    expect(screen.getByText('Alert:')).toHaveClass('sr-only')
    expect(container.querySelector('span[aria-hidden]')).not.toBeNull()

    rerender(<Badge tone="amber">Expiring</Badge>)
    expect(screen.getByText('Warning:')).toHaveClass('sr-only')
    expect(container.querySelector('span[aria-hidden]')).not.toBeNull()

    for (const tone of ['blue', 'indigo', 'green', 'slate'] as const) {
      rerender(<Badge tone={tone}>Cross-unit</Badge>)
      expect(container.querySelector('.sr-only')).toBeNull()
      expect(container.querySelector('span[aria-hidden]')).toBeNull()
      expect(container).toHaveTextContent(/^Cross-unit$/)
    }
  })

  it('defaults to the slate tone and passes a title through', () => {
    render(<Badge title="Assigned outside the unit">Cross-unit</Badge>)
    expect(screen.getByTitle('Assigned outside the unit')).toHaveTextContent('Cross-unit')
  })
})

describe('ProgressBar', () => {
  it('exposes a rounded percentage through role=progressbar with a 0-100 range', () => {
    render(<ProgressBar value={1} max={3} />)
    const bar = screen.getByRole('progressbar')
    expect(bar).toHaveAttribute('aria-valuenow', '33')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '100')
  })

  it('renders the visible caption and percentage only when a label is given', () => {
    const { rerender } = render(<ProgressBar value={1} max={3} />)
    expect(screen.queryByText(/%$/)).not.toBeInTheDocument()

    rerender(<ProgressBar value={1} max={3} label="Requirements met" />)
    expect(screen.getByText('Requirements met')).toBeInTheDocument()
    expect(screen.getByText('33%')).toBeInTheDocument()
  })

  it('clamps to 0-100 and treats a zero max as empty', () => {
    const { rerender } = render(<ProgressBar value={150} />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
    rerender(<ProgressBar value={-5} />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    rerender(<ProgressBar value={5} max={0} />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })
})

describe('LinkButton', () => {
  it('renders a router link for `to`, in the outline look by default, without cancelling the focus ring', () => {
    renderWithProviders(<LinkButton to="/unit?orgid=490">Open Unit Overview</LinkButton>)
    const link = screen.getByRole('link', { name: 'Open Unit Overview' })
    expect(link).toHaveAttribute('href', '/unit?orgid=490')
    expect(link.className).toMatch(/\bborder-symbol\b/)
    expect(link.className).not.toMatch(/outline-none/)
  })

  it('renders a plain anchor for `href` and honours the variant', () => {
    render(
      <LinkButton href="https://www.gocivilairpatrol.com" variant="primary">
        eServices
      </LinkButton>,
    )
    const link = screen.getByRole('link', { name: 'eServices' })
    expect(link).toHaveAttribute('href', 'https://www.gocivilairpatrol.com')
    expect(link.className).toMatch(/\bbg-symbol\b/)
  })
})

describe('Banner', () => {
  it('error is a live alert with the sr prefix; warn and info are status', () => {
    const { rerender } = render(<Banner kind="error">PDF export failed.</Banner>)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('PDF export failed.')
    expect(screen.getByText('Alert:')).toHaveClass('sr-only')

    rerender(<Banner kind="warn">Data is 5 days old.</Banner>)
    expect(screen.getByRole('status')).toHaveTextContent('Data is 5 days old.')
    expect(screen.getByText('Warning:')).toHaveClass('sr-only')

    rerender(<Banner kind="info">Development auth mode is active.</Banner>)
    expect(screen.getByRole('status')).toHaveTextContent('Development auth mode is active.')
    expect(screen.queryByText(/^(Alert|Warning):$/)).not.toBeInTheDocument()
  })

  it('renders the action slot beside the message', () => {
    render(
      <Banner kind="error" action={<button type="button">Retry</button>}>
        Could not load.
      </Banner>,
    )
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })
})

describe('EmptyState', () => {
  it('always gives the operator the title, message, diagnostic and action, with a decorative icon', () => {
    const { container } = render(
      <EmptyState
        title="No members match"
        message="Try clearing a filter."
        diagnostic="rank=officer track=aerospace"
        action={<button type="button">Clear filters</button>}
      />,
    )
    expect(screen.getByText('No members match')).toBeInTheDocument()
    expect(screen.getByText('Try clearing a filter.')).toBeInTheDocument()
    expect(screen.getByText('rank=officer track=aerospace')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('Spinner', () => {
  it('is a status region with a screen-reader label by default and a visible one when given', () => {
    const { rerender } = render(<Spinner />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getByText('Loading')).toHaveClass('sr-only')

    rerender(<Spinner label="Preparing PDF" />)
    expect(screen.getByRole('status')).toHaveTextContent('Preparing PDF')
    expect(screen.queryByText('Loading')).not.toBeInTheDocument()
  })
})

describe('accessibility', () => {
  it('has no violations across the composed primitives', async () => {
    // ProgressBar is wrapped aria-hidden the way the app does when the figure
    // beside it already states the number (see QuietBar in pages/Home.tsx);
    // a bare progressbar has no accessible name and would be flagged.
    const { container } = renderWithProviders(
      <div>
        <Banner kind="info">Data as of 28 Aug.</Banner>
        <Banner kind="warn">Data is 5 days old.</Banner>
        <Banner kind="error" action={<button type="button">Retry</button>}>
          Export failed.
        </Banner>
        <p>
          <VerdictMark kind="action" label="2 expired" /> <Badge tone="amber">Expiring</Badge>{' '}
          <Badge>Cross-unit</Badge>
        </p>
        <p>1 of 3 requirements met</p>
        <div aria-hidden>
          <ProgressBar value={1} max={3} />
        </div>
        <LinkButton to="/unit">Open Unit Overview</LinkButton>
        <Spinner label="Preparing PDF" />
        <EmptyState title="No members match" message="Try clearing a filter." />
      </div>,
    )
    await expectNoA11yViolations(container)
  })
})
