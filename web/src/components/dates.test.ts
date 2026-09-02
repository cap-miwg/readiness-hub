/*
 * The app's date voice (components/dates.ts). Two contracts, both asserted
 * without assuming the machine's locale or zone:
 *
 *  ONE VOICE. Every formatter renders in the viewer's locale; no locale string
 *  is ever passed (the regression this module replaced was a hardcoded
 *  'en-GB' one row above a default-locale chip). Expected strings are built
 *  the way members/shared.test.ts builds them: a Date from the calendar
 *  components, formatted with `undefined` locale. Where the en-GB rendering
 *  differs from the default one, the output must not be it.
 *
 *  TWO CLOCKS. Extract dates read on the UTC calendar, run facts on the
 *  viewer's clock, and date-only values are never converted. The relationship
 *  is asserted from the same Date's UTC and local components, then pinned
 *  under forced zones: vitest 3 runs each file in its own forked process, so
 *  process.env.TZ is honoured by Date and Intl and cannot leak to other files.
 */
import { describe, expect, it, vi } from 'vitest'
import {
  formatExtractDate,
  formatExtractDateTime,
  formatExtractDay,
  formatMonthKey,
  formatStampDate,
  formatStampDateTime,
  formatStampDay,
} from './dates'
import { fmtDate } from '../features/members/shared'

const DATE: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
const DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
const MONTH: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric' }
const UTC_DATE: Intl.DateTimeFormatOptions = { ...DATE, timeZone: 'UTC' }
const UTC_DATE_TIME: Intl.DateTimeFormatOptions = { ...DATE, ...TIME, timeZone: 'UTC', timeZoneName: 'short' }

/** Calendar components rendered in the viewer's locale (members/shared.test.ts pattern). */
const onDay = (y: number, m1: number, d: number, opts: Intl.DateTimeFormatOptions = DATE): string =>
  new Date(y, m1 - 1, d).toLocaleDateString(undefined, opts)

type Ymd = readonly [number, number, number]
const utcDay = (d: Date): Ymd => [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]
const localDay = (d: Date): Ymd => [d.getFullYear(), d.getMonth() + 1, d.getDate()]

/** The fixtures' meta.downloadDate and meta.lastIngestAt (src/test/fixtures.ts). */
const EXTRACT = '2026-08-28T03:24:00.000Z'
const INGEST = '2026-08-30T19:19:00.000Z'
/** A date-only calendar value (MyProgressExpiringQual.expiration). */
const QUAL_EXPIRY = '2026-11-15'

const STRING_FORMATTERS = {
  formatExtractDay,
  formatExtractDate,
  formatExtractDateTime,
  formatStampDay,
  formatStampDate,
  formatStampDateTime,
} as const

// --- forced-zone plumbing ---------------------------------------------------

const HOME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

/** Run fn with the process clock in another zone, then come home. */
function withZone<T>(tz: string, fn: () => T): T {
  process.env.TZ = tz
  try {
    return fn()
  } finally {
    process.env.TZ = HOME_ZONE
  }
}

/**
 * Detroit is UTC-4 in August and Auckland UTC+12. If the runtime does not
 * honour a TZ change (a threads pool would not), the forced-zone block skips
 * rather than asserting on a clock that never moved.
 */
const zonesSwitch =
  withZone('America/Detroit', () => new Date(EXTRACT).getTimezoneOffset() === 240) &&
  withZone('Pacific/Auckland', () => new Date(EXTRACT).getTimezoneOffset() === -720)

// --- en-GB divergence probes ------------------------------------------------

/** The en-GB and viewer-locale renderings of one value; equal only where the viewer locale is itself day-first like en-GB. */
const probe = (d: Date, opts: Intl.DateTimeFormatOptions) => ({
  enGB: d.toLocaleString('en-GB', opts),
  voice: d.toLocaleString(undefined, opts),
})
const PROBES = [
  probe(new Date(EXTRACT), UTC_DATE),
  probe(new Date(EXTRACT), UTC_DATE_TIME),
  probe(new Date(2026, 10, 15), DATE),
]
const distinguishable = PROBES.every(p => p.enGB !== p.voice)

describe('extract formatters read the UTC calendar', () => {
  it('formatExtractDate renders the UTC day of the timestamp in the one voice, never the raw string', () => {
    const out = formatExtractDate(EXTRACT)
    expect(out).toBe(onDay(2026, 8, 28))
    expect(out).not.toMatch(/T03:24|Z$/)
  })

  it('formatExtractDay drops the year and keeps the UTC day', () => {
    expect(formatExtractDay(EXTRACT)).toBe(onDay(2026, 8, 28, DAY))
    expect(formatExtractDay(EXTRACT)).not.toContain('2026')
  })

  it('formatExtractDateTime says the UTC time and labels it UTC out loud', () => {
    const out = formatExtractDateTime(EXTRACT)
    expect(out).toMatch(/UTC$/)
    expect(out).toMatch(/03:24/)
    expect(out).toMatch(/\b28\b/)
    expect(out).toBe(new Date(EXTRACT).toLocaleString(undefined, UTC_DATE_TIME))
  })

  it('holds the UTC day from its first minute to its last, whatever the machine zone', () => {
    expect(formatExtractDate('2026-08-28T00:00:00Z')).toBe(onDay(2026, 8, 28))
    expect(formatExtractDate('2026-08-28T23:59:59Z')).toBe(onDay(2026, 8, 28))
  })

  it('agrees with the member formatter (members/shared.ts fmtDate) for the same extract stamp', () => {
    expect(formatExtractDate(EXTRACT)).toBe(fmtDate(EXTRACT))
    expect(formatExtractDate('2026-08-28T23:59:59Z')).toBe(fmtDate('2026-08-28T23:59:59Z'))
  })
})

describe('stamp formatters read the viewer clock, except for calendar dates', () => {
  it('formatStampDate renders the LOCAL day of an instant; it differs from the extract day exactly when the zone moves the date', () => {
    const d = new Date(EXTRACT)
    expect(formatStampDate(EXTRACT)).toBe(onDay(...localDay(d)))
    expect(formatExtractDate(EXTRACT)).toBe(onDay(...utcDay(d)))
    if (d.getDate() !== d.getUTCDate()) {
      expect(formatStampDate(EXTRACT)).not.toBe(formatExtractDate(EXTRACT))
    } else {
      expect(formatStampDate(EXTRACT)).toBe(formatExtractDate(EXTRACT))
    }
  })

  it('formatStampDay is the same local day without the year', () => {
    const d = new Date(INGEST)
    expect(formatStampDay(INGEST)).toBe(onDay(...localDay(d), DAY))
    expect(formatStampDay(INGEST)).not.toContain('2026')
  })

  it('formatStampDateTime carries the local clock time and is not labelled UTC', () => {
    const d = new Date(INGEST)
    const out = formatStampDateTime(INGEST)
    expect(out).toBe(d.toLocaleString(undefined, { ...DATE, ...TIME }))
    expect(out).toMatch(new RegExp(`:${String(d.getMinutes()).padStart(2, '0')}\\b`))
    expect(out).not.toMatch(/UTC$/)
  })

  it('a date-only value is read on the calendar it was written on: "2026-11-15" is Nov 15 everywhere', () => {
    expect(formatStampDate(QUAL_EXPIRY)).toBe(onDay(2026, 11, 15))
    expect(formatStampDay(QUAL_EXPIRY)).toBe(onDay(2026, 11, 15, DAY))
    // Year edge: never "Dec 31, 2025".
    expect(formatStampDate('2026-01-01')).toBe(onDay(2026, 1, 1))
  })

  it('agrees with the member formatter for a date-only value (the profile said Nov 15; Home must too)', () => {
    expect(formatStampDate(QUAL_EXPIRY)).toBe(fmtDate(QUAL_EXPIRY))
    expect(formatStampDate('2026-01-01')).toBe(fmtDate('2026-01-01'))
  })
})

describe('empty, unparseable and null input', () => {
  const cases = Object.entries(STRING_FORMATTERS)

  it.each(cases)('%s returns an unparseable value verbatim rather than "Invalid Date"', (_name, fn) => {
    expect(fn('not-a-date')).toBe('not-a-date')
    expect(fn('yesterday')).toBe('yesterday')
  })

  it.each(cases)('%s returns the empty string for empty input', (_name, fn) => {
    expect(fn('')).toBe('')
  })

  it('the direct renderers return a calendar-shaped but impossible date verbatim', () => {
    for (const fn of [formatExtractDay, formatExtractDate, formatExtractDateTime, formatStampDateTime]) {
      expect(fn('2026-13-45')).toBe('2026-13-45')
    }
  })

  it('formatStampDay and formatStampDate return a calendar-shaped but impossible date verbatim', () => {
    // stamp() parses a yyyy-mm-dd value as `${iso}T00:00:00Z`; when that parse
    // fails the ORIGINAL input comes back, never the augmented string.
    for (const fn of [formatStampDay, formatStampDate]) {
      expect(fn('2026-13-45')).toBe('2026-13-45')
    }
  })

  it.each(cases)('%s renders nothing for a runtime null or undefined, never the 1970 epoch', (_name, fn) => {
    expect(fn(null as unknown as string)).toBe('')
    expect(fn(undefined as unknown as string)).toBe('')
  })

  it('rejects null at the type level: callers guard nullable fields before they reach the voice', () => {
    const typeOnly = (): void => {
      // @ts-expect-error the string formatters do not take null (fmtDate and formatMonthKey do)
      formatExtractDate(null)
    }
    expect(typeOnly).toBeTypeOf('function')
  })
})

describe('formatMonthKey', () => {
  it('renders a yyyy-mm key as month and year in the one voice, with no day', () => {
    const out = formatMonthKey('2026-08')
    expect(out).toBe(onDay(2026, 8, 1, MONTH))
    expect(out).toMatch(/2026/)
    expect(out).not.toMatch(/\b0?1\b/)
  })

  it('cannot slip into the neighbouring month or year at either edge', () => {
    expect(formatMonthKey('2026-01')).toBe(onDay(2026, 1, 1, MONTH))
    expect(formatMonthKey('2026-12')).toBe(onDay(2026, 12, 1, MONTH))
  })

  it('renders null as the ledger dash and anything unparseable verbatim', () => {
    expect(formatMonthKey(null)).toBe('--')
    for (const raw of ['2026-13', '2026-00', '2026-8', '2026', 'garbage', '']) {
      expect(formatMonthKey(raw)).toBe(raw)
    }
  })
})

describe('one voice: no locale is hardcoded', () => {
  it('passes undefined (the viewer locale) to every Date formatting call', () => {
    const toLocaleString = vi.spyOn(Date.prototype, 'toLocaleString')
    const toLocaleDateString = vi.spyOn(Date.prototype, 'toLocaleDateString')

    for (const fn of Object.values(STRING_FORMATTERS)) {
      fn(EXTRACT)
      fn(QUAL_EXPIRY)
    }
    formatMonthKey('2026-08')

    const calls = [...toLocaleString.mock.calls, ...toLocaleDateString.mock.calls]
    expect(calls.length).toBeGreaterThanOrEqual(13)
    for (const call of calls) expect(call[0]).toBeUndefined()
  })

  it.skipIf(!distinguishable)(
    'does not render the day-first en-GB forms this module replaced (skipped only where the viewer locale is en-GB-like)',
    () => {
      expect(formatExtractDate(EXTRACT)).toBe(PROBES[0]?.voice)
      expect(formatExtractDate(EXTRACT)).not.toBe(PROBES[0]?.enGB)
      expect(formatExtractDateTime(EXTRACT)).toBe(PROBES[1]?.voice)
      expect(formatExtractDateTime(EXTRACT)).not.toBe(PROBES[1]?.enGB)
      expect(formatStampDate(QUAL_EXPIRY)).toBe(PROBES[2]?.voice)
      expect(formatStampDate(QUAL_EXPIRY)).not.toBe(PROBES[2]?.enGB)
    },
  )
})

describe.skipIf(!zonesSwitch)('two clocks, pinned under forced zones', () => {
  it('Detroit (UTC-4): the extract still says Aug 28 while the same instant as a run fact says Aug 27', () => {
    withZone('America/Detroit', () => {
      expect(formatExtractDate(EXTRACT)).toBe(onDay(2026, 8, 28))
      expect(formatExtractDay(EXTRACT)).toBe(onDay(2026, 8, 28, DAY))
      expect(formatStampDate(EXTRACT)).toBe(onDay(2026, 8, 27))
      expect(formatStampDay(EXTRACT)).toBe(onDay(2026, 8, 27, DAY))
      expect(formatStampDate(EXTRACT)).not.toBe(formatExtractDate(EXTRACT))
    })
  })

  it('Detroit: a date-only expiry and a month key are not converted ("Nov 15", never "Nov 14"; "Aug 2026", never July)', () => {
    withZone('America/Detroit', () => {
      expect(formatStampDay(QUAL_EXPIRY)).toBe(onDay(2026, 11, 15, DAY))
      expect(formatStampDate(QUAL_EXPIRY)).toBe(fmtDate(QUAL_EXPIRY))
      expect(formatMonthKey('2026-08')).toBe(onDay(2026, 8, 1, MONTH))
    })
  })

  it('Detroit: the ingest instant renders at 15:19 local while the extract time stays 03:24 UTC', () => {
    withZone('America/Detroit', () => {
      expect(formatStampDateTime(INGEST)).toMatch(/\b(15|03):19\b/)
      expect(formatExtractDateTime(EXTRACT)).toMatch(/03:24.*UTC$/)
    })
  })

  it('Auckland (UTC+12): a late-evening UTC extract does not roll into the next day, though the run fact does', () => {
    withZone('Pacific/Auckland', () => {
      const late = '2026-08-28T23:59:00Z'
      expect(formatExtractDate(late)).toBe(onDay(2026, 8, 28))
      expect(formatStampDate(late)).toBe(onDay(2026, 8, 29))
    })
  })
})
