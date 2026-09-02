/*
 * Area C: the Unit Overview's shared grammar (overviewShared.tsx). These are
 * layout idioms shared by every overview section, so a regression here shows
 * up on six screens at once. The tests pin:
 *
 * - fmtDate delegates to the member formatter (one date voice) but keeps the
 *   overview's "--" placeholder for empty, distinct from the member "-".
 * - ScoreMeter fills 0-100 (clamped) with a labelled role="img".
 * - ProportionBar paints one slice per NON-ZERO segment, each with its ramp
 *   fill; the neutral `muted` step is the darkened color-mix, never the bare
 *   silver token or the empty-track token; there is no `watch` tone at all
 *   (type-level, because SEG_FILL is module-private); LegendDot swatches use
 *   the same fill as the bar for the same tone.
 * - DeltaTag carries direction in the glyph and sign, never in red/green.
 * - MetricStat and FiguresStrip compose label, value, caption, meter, InfoDot.
 *
 * Class assertions are limited to the fill tokens, because the token IS the
 * contract the design review computed contrast against (see the SEG_FILL
 * comment block in the source). No layout is asserted; jsdom has none.
 */
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fmtDate as fmtMemberDate } from '../members/shared'
import { expectNoA11yViolations } from '../../test/axe'
import {
  bandWord,
  DeltaTag,
  FactLedger,
  FactRow,
  FiguresStrip,
  fmtDate,
  fmtRate,
  LegendDot,
  MetricStat,
  NotRecordedBody,
  plural,
  ProportionBar,
  type ProportionSegment,
  ScoreLead,
  ScoreMeter,
} from './overviewShared'

const DATE_OPTS: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
const expectedDate = (y: number, m1: number, d: number) =>
  new Date(y, m1 - 1, d).toLocaleDateString(undefined, DATE_OPTS)

const TONES: readonly ProportionSegment['tone'][] = ['symbol', 'symbolSoft', 'mutedDeep', 'muted', 'scarlet']

/** The single `bg-` class token an element paints with (fill or track). */
function fillToken(el: Element): string {
  const tokens = el.className.split(/\s+/).filter(t => t.startsWith('bg-'))
  expect(tokens, `expected exactly one bg- token in "${el.className}"`).toHaveLength(1)
  return tokens[0] as string
}

/** The slice elements of a rendered ProportionBar (the role="img" track's children). */
function slicesOf(bar: HTMLElement): HTMLElement[] {
  return Array.from(bar.children) as HTMLElement[]
}

// --- Small formatters -----------------------------------------------------------------

describe('fmtDate (overview)', () => {
  it('renders the overview placeholder "--" for null and undefined, not the member "-"', () => {
    expect(fmtDate(null)).toBe('--')
    expect(fmtDate(undefined)).toBe('--')
    expect(fmtMemberDate(null)).toBe('-')
  })

  it('delegates a full timestamp to the member formatter (one date voice, same calendar day)', () => {
    const iso = '2024-09-23T04:00:00.000Z'
    const out = fmtDate(iso)
    expect(out).toBe(fmtMemberDate(iso))
    expect(out).toBe(expectedDate(2024, 9, 23))
    expect(out).not.toMatch(/T04:00|Z$/)
  })

  it('formats a date-only value on the calendar it was written on', () => {
    expect(fmtDate('2026-09-15')).toBe(expectedDate(2026, 9, 15))
  })

  it('returns an unparseable value verbatim rather than "Invalid Date"', () => {
    expect(fmtDate('not-a-date')).toBe('not-a-date')
  })
})

describe('fmtRate', () => {
  it('renders the ledger dash for null', () => {
    expect(fmtRate(null)).toBe('--')
  })

  it('renders a rounded whole percent', () => {
    expect(fmtRate(0.754)).toBe('75%')
    expect(fmtRate(0)).toBe('0%')
    expect(fmtRate(1)).toBe('100%')
    expect(fmtRate(0.005)).toBe('1%')
  })
})

describe('plural', () => {
  it('uses the singular only for exactly one', () => {
    expect(plural(1, 'team')).toBe('team')
    expect(plural(0, 'team')).toBe('teams')
    expect(plural(2, 'aircrew')).toBe('aircrews')
  })

  it('honours an explicit plural form', () => {
    expect(plural(2, 'person', 'people')).toBe('people')
    expect(plural(1, 'person', 'people')).toBe('person')
  })
})

describe('bandWord', () => {
  it('maps the four 80/65/50 bands to their words', () => {
    expect(bandWord).toEqual({
      excellent: 'Excellent',
      good: 'Good',
      fair: 'Fair',
      'needs-attention': 'Needs attention',
    })
  })
})

// --- ScoreMeter --------------------------------------------------------------------------

describe('ScoreMeter', () => {
  it('is a labelled graphic ("N of max") whose fill width is the percentage', () => {
    render(<ScoreMeter value={62} />)
    const meter = screen.getByRole('img', { name: '62 of 100' })
    const fill = meter.firstElementChild as HTMLElement
    expect(fill).toHaveStyle({ width: '62%' })
    expect(fillToken(fill)).toBe('bg-symbol')
    expect(fillToken(meter)).toBe('bg-gray20')
  })

  it('clamps the fill and the label to 0-100', () => {
    const { rerender } = render(<ScoreMeter value={130} />)
    expect(screen.getByRole('img', { name: '100 of 100' }).firstElementChild).toHaveStyle({ width: '100%' })

    rerender(<ScoreMeter value={-5} />)
    expect(screen.getByRole('img', { name: '0 of 100' }).firstElementChild).toHaveStyle({ width: '0%' })
  })

  it('scales against a custom max and treats a zero max as empty', () => {
    const { rerender } = render(<ScoreMeter value={25} max={50} />)
    expect(screen.getByRole('img', { name: '25 of 50' }).firstElementChild).toHaveStyle({ width: '50%' })

    rerender(<ScoreMeter value={7} max={0} />)
    expect(screen.getByRole('img', { name: '0 of 0' }).firstElementChild).toHaveStyle({ width: '0%' })
  })

  it('paints the scarlet fill only when asked (a verdict tone, never a gradient)', () => {
    render(<ScoreMeter value={40} tone="scarlet" />)
    const fill = screen.getByRole('img').firstElementChild as HTMLElement
    expect(fillToken(fill)).toBe('bg-scarlet')
  })
})

// --- ProportionBar + LegendDot --------------------------------------------------------

describe('ProportionBar', () => {
  const segments: ProportionSegment[] = [
    { value: 20, tone: 'symbol', label: 'seniors' },
    { value: 0, tone: 'symbolSoft', label: 'cadets' },
    { value: 5, tone: 'muted', label: 'patrons' },
  ]

  it('renders one slice per non-zero segment, sized as its share of the total', () => {
    render(<ProportionBar segments={segments} />)
    const bar = screen.getByRole('img')
    const slices = slicesOf(bar)
    expect(slices).toHaveLength(2)
    expect(slices[0]).toHaveStyle({ width: '80%' })
    expect(slices[1]).toHaveStyle({ width: '20%' })
  })

  it('summarises every non-zero labelled segment in its accessible name, skipping zeros', () => {
    render(<ProportionBar segments={segments} />)
    expect(screen.getByRole('img')).toHaveAccessibleName('20 seniors, 5 patrons')
  })

  it('separates slices with a paper hairline from the second slice on', () => {
    render(<ProportionBar segments={segments} />)
    const [first, second] = slicesOf(screen.getByRole('img'))
    expect(first?.className).not.toMatch(/\bborder-l\b/)
    expect(second?.className).toMatch(/\bborder-l\b/)
    expect(second?.className).toMatch(/\bborder-paper\b/)
  })

  it('paints each tone with its ramp fill; the neutral steps are explicit mixes, never the track or bare silver', () => {
    const fills = new Map<ProportionSegment['tone'], string>()
    for (const tone of TONES) {
      const { unmount } = render(<ProportionBar segments={[{ value: 1, tone, label: tone }]} />)
      const slice = slicesOf(screen.getByRole('img'))[0]
      expect(slice).toBeDefined()
      fills.set(tone, fillToken(slice as HTMLElement))
      unmount()
    }
    expect(fills.get('symbol')).toBe('bg-symbol')
    expect(fills.get('scarlet')).toBe('bg-scarlet')
    expect(fills.get('mutedDeep')).toBe('bg-ink2')
    expect(fills.get('symbolSoft')).toMatch(/color-mix\(in_srgb,var\(--cap-symbol-blue\)_60%,var\(--paper\)\)/)

    // The patron sliver: darkened along the silver axis toward ink, so it clears
    // 3:1 against the gray20 track. Not the 2.20:1 bare token, not the track.
    const muted = fills.get('muted') as string
    expect(muted).toMatch(/color-mix\(in_srgb,var\(--cap-silver-gray\)_82%,var\(--ink\)\)/)
    expect(muted).not.toBe('bg-muted')
    expect(muted).not.toBe('bg-gray20')

    // AF-Yellow is not on the magnitude ramp at all.
    for (const fill of fills.values()) expect(fill).not.toMatch(/afyellow/)
  })

  it('has no watch tone: AF-Yellow is not a magnitude step (type-level)', () => {
    // @ts-expect-error 'watch' is not a ProportionSegment tone; the yellow step was removed with no caller.
    const seg: ProportionSegment = { value: 1, tone: 'watch' }
    expect(seg.value).toBe(1)
  })

  it('renders an empty track (no slices, no summary) when every segment is zero', () => {
    render(<ProportionBar segments={[{ value: 0, tone: 'symbol', label: 'seniors' }]} />)
    const bar = screen.getByRole('img')
    expect(slicesOf(bar)).toHaveLength(0)
    expect(bar).not.toHaveAttribute('aria-label')
  })

  it('ignores negative values when sizing the remaining slices', () => {
    render(
      <ProportionBar
        segments={[
          { value: -5, tone: 'symbol', label: 'bogus' },
          { value: 10, tone: 'scarlet', label: 'expired' },
        ]}
      />,
    )
    const slices = slicesOf(screen.getByRole('img'))
    expect(slices).toHaveLength(1)
    expect(slices[0]).toHaveStyle({ width: '100%' })
    expect(screen.getByRole('img')).toHaveAccessibleName('10 expired')
  })
})

describe('LegendDot', () => {
  it('paints its swatch with the same fill the bar uses for that tone, and hides the swatch from AT', () => {
    for (const tone of TONES) {
      const { container, unmount } = render(
        <>
          <LegendDot tone={tone}>{tone} legend</LegendDot>
          <ProportionBar segments={[{ value: 1, tone, label: tone }]} />
        </>,
      )
      const swatch = container.querySelector('span[aria-hidden]')
      expect(swatch, `swatch for ${tone}`).not.toBeNull()
      const slice = slicesOf(screen.getByRole('img'))[0] as HTMLElement
      expect(fillToken(swatch as Element)).toBe(fillToken(slice))
      expect(screen.getByText(`${tone} legend`)).toBeInTheDocument()
      unmount()
    }
  })
})

// --- DeltaTag ----------------------------------------------------------------------------

describe('DeltaTag', () => {
  const tag = (container: HTMLElement) => container.firstElementChild as HTMLElement
  const glyph = (container: HTMLElement) => container.querySelector('svg') as SVGSVGElement

  it('renders a positive change as an up-right arrow with a plus sign, in Symbol Blue', () => {
    const { container } = render(<DeltaTag value={3} />)
    expect(tag(container)).toHaveTextContent(/^\+3$/)
    expect(glyph(container)).toHaveAttribute('aria-hidden', 'true')
    expect(glyph(container).classList.contains('lucide-arrow-up-right')).toBe(true)
    expect(tag(container).className).toMatch(/\btext-symbol\b/)
  })

  it('renders a negative change as a down-right arrow with the minus sign, in quiet ink', () => {
    const { container } = render(<DeltaTag value={-2} />)
    expect(tag(container)).toHaveTextContent(/^-2$/)
    expect(glyph(container).classList.contains('lucide-arrow-down-right')).toBe(true)
    expect(tag(container).className).toMatch(/\btext-ink2\b/)
  })

  it('renders zero as the flat form: a minus glyph, no sign', () => {
    const { container } = render(<DeltaTag value={0} />)
    expect(tag(container)).toHaveTextContent(/^0$/)
    expect(glyph(container).classList.contains('lucide-minus')).toBe(true)
    expect(tag(container).className).toMatch(/\btext-ink2\b/)
  })

  it('never encodes direction as a red/green hue', () => {
    for (const value of [5, 0, -5]) {
      const { container, unmount } = render(<DeltaTag value={value} />)
      expect(tag(container).className).not.toMatch(/scarlet|afyellow/)
      unmount()
    }
  })

  it('appends the suffix after the signed value', () => {
    const { container } = render(<DeltaTag value={3} suffix=" / 12 mo" />)
    expect(tag(container)).toHaveTextContent(/^\+3 \/ 12 mo$/)
  })
})

// --- MetricStat ------------------------------------------------------------------------

describe('MetricStat', () => {
  it('renders the kicker label, value, caption, delta, viz and legend slots', () => {
    render(
      <MetricStat
        label="Retention"
        value="88%"
        caption="of members renewed"
        delta={<DeltaTag value={2} />}
        viz={<ScoreMeter value={88} />}
        legend={<LegendDot tone="symbol">Seniors</LegendDot>}
        testid="metric-retention"
      />,
    )
    const stat = within(screen.getByTestId('metric-retention'))
    expect(stat.getByText('Retention')).toBeInTheDocument()
    expect(stat.getByText('88%')).toBeInTheDocument()
    expect(stat.getByText('of members renewed')).toBeInTheDocument()
    expect(stat.getByText('+2')).toBeInTheDocument()
    expect(stat.getByRole('img', { name: '88 of 100' })).toBeInTheDocument()
    expect(stat.getByText('Seniors')).toBeInTheDocument()
  })

  it('renders only label and value when the optional slots are omitted', () => {
    render(<MetricStat label="Growth" value="+4" testid="metric-growth" />)
    const stat = within(screen.getByTestId('metric-growth'))
    expect(stat.getByText('Growth')).toBeInTheDocument()
    expect(stat.getByText('+4')).toBeInTheDocument()
    expect(stat.queryByRole('img')).not.toBeInTheDocument()
  })
})

// --- FiguresStrip ------------------------------------------------------------------------

describe('FiguresStrip', () => {
  const figures = [
    {
      label: 'Teams',
      value: 55,
      outOf: 100,
      meter: 55,
      info: 'Weighted capability of the five ES teams.',
      testid: 'fig-teams',
    },
    { label: 'Quals', value: 86, testid: 'fig-quals' },
    { label: 'Members', value: 29, band: 'Good', delta: '+3 / 12 mo', testid: 'fig-members' },
  ]

  it('renders one cell per figure with the figure content in each', () => {
    render(<FiguresStrip figures={figures} />)
    const teams = within(screen.getByTestId('fig-teams'))
    expect(teams.getByText('Teams')).toBeInTheDocument()
    expect(teams.getByText('55')).toBeInTheDocument()
    expect(teams.getByText('/100')).toBeInTheDocument()

    const members = within(screen.getByTestId('fig-members'))
    expect(members.getByText('29')).toBeInTheDocument()
    expect(members.getByText('Good')).toBeInTheDocument()
    expect(members.getByText('+3 / 12 mo')).toBeInTheDocument()
  })

  it('renders a ScoreMeter beneath a figure that carries `meter`, and none otherwise', () => {
    render(<FiguresStrip figures={figures} />)
    expect(within(screen.getByTestId('fig-teams')).getByRole('img', { name: '55 of 100' })).toBeInTheDocument()
    expect(within(screen.getByTestId('fig-quals')).queryByRole('img')).not.toBeInTheDocument()
  })

  it('renders an InfoDot named "About <label>" for a figure with `info`, whose tooltip shows the text', async () => {
    const user = userEvent.setup()
    render(<FiguresStrip figures={figures} />)
    expect(within(screen.getByTestId('fig-quals')).queryByRole('button')).not.toBeInTheDocument()

    const about = within(screen.getByTestId('fig-teams')).getByRole('button', { name: 'About Teams' })
    await user.click(about)
    // The tooltip portals to document.body, so search the whole screen.
    expect(screen.getByRole('tooltip')).toHaveTextContent('Weighted capability of the five ES teams.')
    expect(about).toHaveAttribute('aria-expanded', 'true')
  })

  it('goes all-up from md with one column per figure (the strip is the container)', () => {
    const { container, rerender } = render(<FiguresStrip figures={figures} />)
    expect((container.firstElementChild as HTMLElement).className).toMatch(/\bmd:grid-cols-3\b/)

    rerender(<FiguresStrip figures={[...figures, { label: 'A', value: 1 }, { label: 'B', value: 2 }]} />)
    expect((container.firstElementChild as HTMLElement).className).toMatch(/\bmd:grid-cols-5\b/)
  })
})

// --- Ledger, score lead, not-recorded ---------------------------------------------

describe('FactRow / FactLedger', () => {
  it('renders label left and value right in one row', () => {
    render(
      <FactLedger>
        <FactRow label="Meetings" testid="fact-meetings">
          12
        </FactRow>
      </FactLedger>,
    )
    const row = within(screen.getByTestId('fact-meetings'))
    expect(row.getByText('Meetings')).toBeInTheDocument()
    expect(row.getByText('12')).toBeInTheDocument()
  })

  it('flows into two columns from sm only when asked', () => {
    const { container, rerender } = render(<FactLedger columns={2}>x</FactLedger>)
    expect((container.firstElementChild as HTMLElement).className).toMatch(/\bsm:grid-cols-2\b/)
    rerender(<FactLedger>x</FactLedger>)
    expect((container.firstElementChild as HTMLElement).className).not.toMatch(/\bsm:grid\b/)
  })
})

describe('ScoreLead', () => {
  it('renders the numeral, denominator, band word and the methodology behind a disclosure', () => {
    render(<ScoreLead score={62} outOf={100} band="Fair" method="Weighted composite." testid="es-score" />)
    expect(screen.getByTestId('es-score')).toHaveTextContent('62')
    expect(screen.getByText('/100')).toBeInTheDocument()
    expect(screen.getByText('Fair')).toBeInTheDocument()
    const summary = screen.getByText('How this is computed')
    expect(summary.closest('details')).not.toHaveAttribute('open')
    expect(screen.getByText('Weighted composite.')).toBeInTheDocument()
  })

  it('omits the disclosure when there is no method text', () => {
    render(<ScoreLead score={62} />)
    expect(screen.queryByText('How this is computed')).not.toBeInTheDocument()
  })
})

describe('NotRecordedBody', () => {
  it('renders the explanation as neutral copy', () => {
    render(<NotRecordedBody>No meetings are logged in eServices.</NotRecordedBody>)
    expect(screen.getByText('No meetings are logged in eServices.')).toBeInTheDocument()
  })
})

// --- Accessibility ------------------------------------------------------------------------

describe('accessibility', () => {
  it('passes axe for a composed overview block (strip with meter and InfoDot, stat with bar and legend, score lead)', async () => {
    const { container } = render(
      <section>
        <ScoreLead score={62} outOf={100} band="Fair" method="Weighted composite of five components." />
        <FiguresStrip
          figures={[
            { label: 'Teams', value: 55, outOf: 100, meter: 55, info: 'Weighted capability.' },
            { label: 'Quals', value: 86, outOf: 100, meter: 86 },
          ]}
        />
        <MetricStat
          label="Membership"
          value="29"
          caption="on the roster"
          delta={<DeltaTag value={3} suffix=" / 12 mo" />}
          viz={
            <ProportionBar
              segments={[
                { value: 20, tone: 'symbol', label: 'seniors' },
                { value: 9, tone: 'symbolSoft', label: 'cadets' },
              ]}
            />
          }
          legend={
            <>
              <LegendDot tone="symbol">Seniors 20</LegendDot>
              <LegendDot tone="symbolSoft">Cadets 9</LegendDot>
            </>
          }
        />
        <FactLedger>
          <FactRow label="Retention">88%</FactRow>
        </FactLedger>
        <NotRecordedBody>Not recorded.</NotRecordedBody>
      </section>,
    )
    await expectNoA11yViolations(container)
  })
})
