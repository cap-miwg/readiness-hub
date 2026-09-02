/*
 * Exemplar pure-function test: the member/overview date formatter
 * (shared.ts:203-223). The design review found profiles printing raw
 * "1995-02-28T05:00:00.000Z" because the old helper assumed date-only input.
 *
 * Locale note: fmtDate formats with the VIEWER's locale on purpose (one date
 * voice across the app, see components/dates.ts). So these tests do not
 * hard-code "Sep 23, 2024"; they build the expected string with the same Intl
 * options from a Date constructed from the calendar components. That proves
 * the two things that matter: it is a rendered date (not the raw string), and
 * it is the RIGHT calendar day (no UTC-to-local shift) in any locale/zone.
 */
import { describe, expect, it } from 'vitest'
import { fmtDate } from './shared'

const OPTS: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
const expected = (y: number, m1: number, d: number) =>
  new Date(y, m1 - 1, d).toLocaleDateString(undefined, OPTS)

describe('fmtDate (members/shared)', () => {
  it('renders a full ISO timestamp as a calendar date, never the raw string', () => {
    const out = fmtDate('2024-09-23T04:00:00.000Z')
    expect(out).toBe(expected(2024, 9, 23))
    expect(out).not.toMatch(/T04:00|Z$/)
  })

  it('reads the calendar day from the string components, so a UTC stamp does not shift a day west of UTC', () => {
    // 05:00Z on the 28th is still the 27th in US zones; the DATE is what the
    // record means, so the 28th must render.
    expect(fmtDate('1995-02-28T05:00:00.000Z')).toBe(expected(1995, 2, 28))
  })

  it('formats a date-only ISO string', () => {
    expect(fmtDate('2026-09-15')).toBe(expected(2026, 9, 15))
  })

  it('renders a dash for null and undefined', () => {
    expect(fmtDate(null)).toBe('-')
    expect(fmtDate(undefined)).toBe('-')
  })

  it('returns an unparseable value verbatim rather than "Invalid Date"', () => {
    expect(fmtDate('not-a-date')).toBe('not-a-date')
    expect(fmtDate('')).toBe('')
  })
})
