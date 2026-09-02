/*
 * Area C: the membership strength chart (StrengthChart.tsx).
 *
 * The plan's canvas workaround (vi.mock('react-chartjs-2')) does not apply
 * here: StrengthChart is a hand-rolled inline SVG, so everything it decides is
 * already in the DOM. The tests read the domain through the three y-axis
 * <text> labels, the window through the period chips' aria-pressed and the
 * month labels, the caption through the rendered sentence and the svg's
 * accessible name, and the tooltip through the keyboard path (focus, arrows,
 * Home, End): the pointer path returns early on jsdom's zero-width rect.
 *
 * Month strings are built with the same Intl call formatMonthKey makes (short
 * month, numeric year, UTC) so the expectations hold in any locale.
 */
import { describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrengthChart } from './StrengthChart'
import { expectNoA11yViolations } from '../../test/axe'
import {
  strengthSeries12,
  strengthSeries24,
  strengthSeries25,
  strengthSeries5,
  strengthSeries8,
  strengthSeriesNearZero,
  strengthSeriesSmallBand,
  strengthSeriesWideBand,
} from '../../test/fixtures/overview-shared'

const MONTH_OPTS: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric', timeZone: 'UTC' }
const month = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleString(undefined, MONTH_OPTS)

const chart = () => screen.getByTestId('recruiting-chart')
const svg = () => screen.getByRole('img')
const chip = (label: string) => screen.getByRole('button', { name: label })
const captionText = () => chart().textContent ?? ''

/** Focus the svg the way a keyboard user reaches it; React's onFocus listens on focusin. */
function focusChart(): void {
  act(() => {
    const el = svg()
    el.focus()
    if (document.activeElement !== el) fireEvent.focus(el)
  })
}

/**
 * The y-axis labels are the only numeric <text> nodes at x = GUT_L - 6; read
 * them as {hi, mid, lo} in DOM order (they are rendered top to bottom).
 */
function yAxis(): { hi: number; mid: number; lo: number } {
  const texts = Array.from(svg().querySelectorAll('text')).filter(t => t.getAttribute('text-anchor') === 'end')
  // The last month label is also anchored "end"; the axis labels are the first three.
  const [hi, mid, lo] = texts.slice(0, 3).map(t => Number(t.textContent))
  return { hi: hi as number, mid: mid as number, lo: lo as number }
}

const last24 = strengthSeries24[strengthSeries24.length - 1]

describe('StrengthChart', () => {
  it('renders nothing for an empty series', () => {
    const { container } = render(<StrengthChart series={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  describe('caption', () => {
    it('defaults to the 12-month window and captions the DISPLAYED endpoints and their difference', () => {
      render(<StrengthChart series={strengthSeries24} />)
      expect(chip('12 mo')).toHaveAttribute('aria-pressed', 'true')
      expect(chip('6 mo')).toHaveAttribute('aria-pressed', 'false')
      expect(chip('24 mo')).toHaveAttribute('aria-pressed', 'false')

      expect(captionText()).toContain('110 to 121 (+11)')
      expect(svg()).toHaveAccessibleName(
        `Total strength over the 12 months to ${month('2026-07')}: 110 in ${month('2025-08')} to 121 in ${month('2026-07')}, a change of +11.`,
      )
    })

    it('recomputes the parenthetical from the window on screen when the window changes, never from the served delta', async () => {
      const user = userEvent.setup()
      render(<StrengthChart series={strengthSeries24} delta={15} />)

      expect(captionText()).toContain('110 to 121 (+11)')

      await user.click(chip('6 mo'))
      expect(chip('6 mo')).toHaveAttribute('aria-pressed', 'true')
      expect(captionText()).toContain('118 to 121 (+3)')
      expect(captionText()).not.toContain('(+15)')

      await user.click(chip('24 mo'))
      expect(captionText()).toContain('100 to 121 (+21)')
      expect(captionText()).not.toContain('(+15)')
    })

    it('adds the served 12-month figure only under the 12 mo window, and only when it differs, named as the year-ago comparison', async () => {
      const user = userEvent.setup()
      const { rerender } = render(<StrengthChart series={strengthSeries24} delta={15} />)
      expect(captionText()).toContain('net +15 against the same month a year ago')

      await user.click(chip('6 mo'))
      expect(captionText()).not.toContain('a year ago')

      await user.click(chip('12 mo'))
      expect(captionText()).toContain('net +15 against the same month a year ago')

      // Equal to the window delta: saying it twice would be noise.
      rerender(<StrengthChart series={strengthSeries24} delta={11} />)
      expect(captionText()).not.toContain('a year ago')

      rerender(<StrengthChart series={strengthSeries24} delta={null} />)
      expect(captionText()).not.toContain('a year ago')

      rerender(<StrengthChart series={strengthSeries24} />)
      expect(captionText()).not.toContain('a year ago')
    })

    it('names the span by its closing month ("the N months to <month>"), since N counts readings, not elapsed months', () => {
      // 12 readings Aug 2025 .. Jul 2026 are 11 elapsed months; "over 12 months" would be one out.
      render(<StrengthChart series={strengthSeries12} />)
      expect(captionText()).toContain(`over the 12 months to ${month('2026-07')}`)
      expect(captionText()).not.toMatch(/over 12 months/)
      // Every month reads as a rendered month, never the raw yyyy-mm key.
      expect(captionText()).not.toMatch(/\b\d{4}-\d{2}\b/)
    })

    it('uses the singular for a single reading', () => {
      render(<StrengthChart series={[last24 as (typeof strengthSeries24)[number]]} />)
      expect(captionText()).toContain('121 to 121 (0)')
      expect(captionText()).toContain(`over the 1 month to ${month('2026-07')}`)
    })
  })

  describe('period chips', () => {
    it('offers only the fixed windows the series supports, and no "All" when the widest window shows everything', () => {
      render(<StrengthChart series={strengthSeries24} />)
      const group = screen.getByRole('group', { name: 'Chart period' })
      expect(within(group).getAllByRole('button').map(b => b.textContent)).toEqual(['6 mo', '12 mo', '24 mo'])
    })

    it('adds "All" only when the series runs past the widest fixed window', async () => {
      const user = userEvent.setup()
      render(<StrengthChart series={strengthSeries25} />)
      const group = screen.getByRole('group', { name: 'Chart period' })
      expect(within(group).getAllByRole('button').map(b => b.textContent)).toEqual(['6 mo', '12 mo', '24 mo', 'All'])

      await user.click(chip('All'))
      expect(chip('All')).toHaveAttribute('aria-pressed', 'true')
      expect(captionText()).toContain('99 to 121 (+22)')
      expect(captionText()).toContain(`over the 25 months to ${month('2026-07')}`)
    })

    it('falls back to the widest option when 12 mo is unavailable, so a chip is always pressed', async () => {
      const user = userEvent.setup()
      render(<StrengthChart series={strengthSeries8} />)
      const group = screen.getByRole('group', { name: 'Chart period' })
      expect(within(group).getAllByRole('button').map(b => b.textContent)).toEqual(['6 mo', 'All'])
      expect(chip('All')).toHaveAttribute('aria-pressed', 'true')
      expect(captionText()).toContain(`over the 8 months to ${month('2026-07')}`)

      await user.click(chip('6 mo'))
      expect(captionText()).toContain(`over the 6 months to ${month('2026-07')}`)
    })

    it('renders no chip group when the series supports a single window', () => {
      render(<StrengthChart series={strengthSeries5} />)
      expect(screen.queryByRole('group')).not.toBeInTheDocument()
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
      expect(captionText()).toContain(`over the 5 months to ${month('2026-07')}`)
    })

    it('re-slices the plotted months when 6 mo is chosen (first, middle, last labels)', async () => {
      const user = userEvent.setup()
      render(<StrengthChart series={strengthSeries24} />)
      const plot = within(svg())
      expect(plot.getByText(month('2025-08'))).toBeInTheDocument()
      expect(plot.getByText(month('2026-01'))).toBeInTheDocument()
      expect(plot.getByText(month('2026-07'))).toBeInTheDocument()

      await user.click(chip('6 mo'))
      expect(plot.queryByText(month('2025-08'))).not.toBeInTheDocument()
      expect(plot.getByText(month('2026-02'))).toBeInTheDocument()
      expect(plot.getByText(month('2026-04'))).toBeInTheDocument()
      expect(plot.getByText(month('2026-07'))).toBeInTheDocument()
    })
  })

  describe('y domain', () => {
    it('never lets a one-to-three member change fill the plot: a 21..23 series gets the 10-member minimum band', () => {
      // min 21, max 23: band = max(2 * 1.3, 10) = 10, centre 22 -> lo 17, hi 27, mid 22.
      render(<StrengthChart series={strengthSeriesSmallBand} />)
      const axis = yAxis()
      expect(axis).toEqual({ hi: 27, mid: 22, lo: 17 })
      expect(axis.hi - axis.lo).toBeGreaterThanOrEqual(10)
      expect(axis.lo).toBeLessThan(21)
      expect(axis.hi).toBeGreaterThan(23)
    })

    it('pads a wide range by about 15 percent each side instead of the floor', () => {
      // min 100, max 160: band = 60 * 1.3 = 78, centre 130 -> lo 91, hi 169, mid 130.
      render(<StrengthChart series={strengthSeriesWideBand} />)
      const axis = yAxis()
      expect(axis).toEqual({ hi: 169, mid: 130, lo: 91 })
      expect(100 - axis.lo).toBeCloseTo(60 * 0.15, 0)
      expect(axis.hi - 160).toBeCloseTo(60 * 0.15, 0)
    })

    it('floors the domain at zero and keeps the full band above it', () => {
      // min 1, max 3: band 10, centre 2 -> lo would be -3, floored to 0; hi = 0 + 10.
      render(<StrengthChart series={strengthSeriesNearZero} />)
      expect(yAxis()).toEqual({ hi: 10, mid: 5, lo: 0 })
    })
  })

  describe('tooltip (keyboard)', () => {
    it('shows Total, Seniors and Cadets for the latest reading on focus, and walks the window with the arrow keys', async () => {
      const user = userEvent.setup()
      render(<StrengthChart series={strengthSeries24} />)
      expect(screen.queryByTestId('recruiting-chart-tooltip')).not.toBeInTheDocument()

      focusChart()
      const tip = screen.getByTestId('recruiting-chart-tooltip')
      expect(tip).toHaveTextContent(`Total ${last24?.total}`)
      expect(screen.getByTestId('recruiting-chart-tooltip-senior')).toHaveTextContent(`Seniors ${last24?.senior}`)
      expect(screen.getByTestId('recruiting-chart-tooltip-cadet')).toHaveTextContent(`Cadets ${last24?.cadet}`)
      expect(tip).toHaveTextContent(month('2026-07'))

      await user.keyboard('{ArrowLeft}')
      expect(screen.getByTestId('recruiting-chart-tooltip')).toHaveTextContent('Total 120')
      expect(screen.getByTestId('recruiting-chart-tooltip')).toHaveTextContent(month('2026-06'))

      await user.keyboard('{Home}')
      expect(screen.getByTestId('recruiting-chart-tooltip')).toHaveTextContent('Total 110')
      expect(screen.getByTestId('recruiting-chart-tooltip')).toHaveTextContent(month('2025-08'))

      // Home is the first reading of the WINDOW, so ArrowLeft cannot go further.
      await user.keyboard('{ArrowLeft}')
      expect(screen.getByTestId('recruiting-chart-tooltip')).toHaveTextContent('Total 110')

      await user.keyboard('{End}')
      expect(screen.getByTestId('recruiting-chart-tooltip')).toHaveTextContent('Total 121')
    })

    it('hides the tooltip on blur and when the window changes', async () => {
      const user = userEvent.setup()
      render(<StrengthChart series={strengthSeries24} />)

      focusChart()
      expect(screen.getByTestId('recruiting-chart-tooltip')).toBeInTheDocument()
      act(() => {
        svg().blur()
        if (document.activeElement === svg()) fireEvent.blur(svg())
      })
      expect(screen.queryByTestId('recruiting-chart-tooltip')).not.toBeInTheDocument()

      focusChart()
      expect(screen.getByTestId('recruiting-chart-tooltip')).toBeInTheDocument()
      await user.click(chip('6 mo'))
      expect(screen.queryByTestId('recruiting-chart-tooltip')).not.toBeInTheDocument()
    })
  })

  it('passes axe (labelled graphic, named chip group with pressed state)', async () => {
    const { container } = render(<StrengthChart series={strengthSeries24} delta={15} />)
    await expectNoA11yViolations(container)
  })
})
