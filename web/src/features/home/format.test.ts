/*
 * Home's pure display helpers (features/home/format.ts): the greeting and its
 * first-name fallback chain, the My Progress lead sentence, the checklist
 * fraction parser, cron humanizing, band words, and the four date wrappers
 * that used to hardcode 'en-GB' ("WEDNESDAY, 2 SEPTEMBER 2026" above rosters
 * saying "Sep 15, 2026"). The wrappers now delegate to components/dates.ts,
 * so here they are checked for delegation and for the one voice: equal to
 * the `undefined`-locale rendering and, where that differs, not the en-GB one.
 */
import { describe, expect, it, vi } from 'vitest'
import {
  bandWordOf,
  dateTimeShort,
  dayMonthShort,
  firstNameOf,
  fractionOf,
  fullDateLong,
  greetingFor,
  humanizeCron,
  longDate,
  nextActionLead,
  type Fraction,
} from './format'
import { formatExtractDate, formatStampDateTime, formatStampDay } from '../../components/dates'
import { fmtDate } from '../members/shared'

const DATE: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
const DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
const LONG: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }

/** Calendar components rendered in the viewer's locale (members/shared.test.ts pattern). */
const onDay = (y: number, m1: number, d: number, opts: Intl.DateTimeFormatOptions = DATE): string =>
  new Date(y, m1 - 1, d).toLocaleDateString(undefined, opts)

/** The fixtures' meta.downloadDate and meta.lastIngestAt (src/test/fixtures.ts). */
const EXTRACT = '2026-08-28T03:24:00.000Z'
const INGEST = '2026-08-30T19:19:00.000Z'
/** A date-only calendar value (MyProgressExpiringQual.expiration). */
const QUAL_EXPIRY = '2026-11-15'
/** The greeting kicker's date: Wednesday 2 September 2026, on the viewer's clock. */
const KICKER = new Date(2026, 8, 2)

/** The en-GB and viewer-locale renderings of one value; equal only where the viewer locale is itself day-first like en-GB. */
const PROBES = [
  { enGB: KICKER.toLocaleDateString('en-GB', LONG), voice: KICKER.toLocaleDateString(undefined, LONG) },
  {
    enGB: new Date(EXTRACT).toLocaleString('en-GB', { ...DATE, timeZone: 'UTC' }),
    voice: new Date(EXTRACT).toLocaleString(undefined, { ...DATE, timeZone: 'UTC' }),
  },
  {
    enGB: new Date(INGEST).toLocaleString('en-GB', { ...DATE, ...TIME }),
    voice: new Date(INGEST).toLocaleString(undefined, { ...DATE, ...TIME }),
  },
]
const distinguishable = PROBES.every(p => p.enGB !== p.voice)

describe('greetingFor', () => {
  it.each<[number, string]>([
    [0, 'Good morning'],
    [6, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [14, 'Good afternoon'],
    [16, 'Good afternoon'],
    [17, 'Good evening'],
    [20, 'Good evening'],
    [23, 'Good evening'],
  ])('hour %i reads "%s"', (hour, expected) => {
    expect(greetingFor(hour)).toBe(expected)
  })
})

describe('firstNameOf', () => {
  it('reads the given name out of a "Rank Last, First" record when the mailbox is a CAPID', () => {
    expect(firstNameOf('900010', '900010@example.org', 'Capt Doe, Jane')).toBe('Jane')
  })

  it('takes the first word of a display name when there is one', () => {
    expect(firstNameOf('Ada Admin', 'admin@example.org')).toBe('Ada')
    expect(firstNameOf('  Ada   Admin ', 'admin@example.org')).toBe('Ada')
  })

  it('prefers the display name over the matched record', () => {
    expect(firstNameOf('Ada Admin', 'admin@example.org', 'Capt Doe, Jane')).toBe('Ada')
  })

  it('falls back to the mailbox local part when neither name is usable', () => {
    expect(firstNameOf('', 'jane@example.org')).toBe('jane')
    expect(firstNameOf('', 'jane@example.org', '')).toBe('jane')
  })

  it('never addresses someone by a number: all-numeric everywhere yields the empty string', () => {
    expect(firstNameOf('900010', '900010@example.org')).toBe('')
    expect(firstNameOf('900010', '900010@example.org', '')).toBe('')
    expect(firstNameOf('900010', '900010@example.org', 'Capt 900010, 900010')).toBe('')
  })

  it('takes only the first given name and tolerates spacing around the comma', () => {
    expect(firstNameOf('', '1@example.org', 'Lt Col Van Dyke, Mary Ann')).toBe('Mary')
    expect(firstNameOf('', '1@example.org', ' Capt Doe ,  Jane ')).toBe('Jane')
  })
})

describe('nextActionLead', () => {
  it('rewords the time-in-grade countdown as remaining time (the fixture sentence)', () => {
    expect(
      nextActionLead(
        'Complete Level 3 of the Education and Training program; time in grade is met in 549 days.',
      ),
    ).toBe('Complete Level 3 of the Education and Training program; time in grade: 549 days remaining.')
  })

  it('drops the trailing "Remaining:" clause, which the checklist below already carries', () => {
    expect(nextActionLead('Complete Level 3. Remaining: Level 3 complete; time in grade for Major.')).toBe(
      'Complete Level 3.',
    )
  })

  it('does both at once and leaves one sentence', () => {
    const out = nextActionLead('Complete Level 3; time in grade is met in 549 days. Remaining: a; b.')
    expect(out).toBe('Complete Level 3; time in grade: 549 days remaining.')
    expect(out).not.toMatch(/Remaining:|is met in/)
  })

  it('keeps the sentence case of the clause and singularises one day', () => {
    expect(nextActionLead('Time in grade is met in 30 days.')).toBe('Time in grade: 30 days remaining.')
    expect(nextActionLead('Promotion follows once time in grade is met in 1 day.')).toBe(
      'Promotion follows once time in grade: 1 day remaining.',
    )
  })

  it('returns a sentence with neither clause unchanged, trimmed', () => {
    expect(nextActionLead('  Complete the Level 2 course.  ')).toBe('Complete the Level 2 course.')
  })
})

describe('fractionOf', () => {
  it.each<[string, Fraction]>([
    ['8 of 12 months', { current: 8, required: 12 }],
    ['30 of 48 months', { current: 30, required: 48 }],
    ['2/5 modules completed', { current: 2, required: 5 }],
    ['In Progress (21 / 48 months)', { current: 21, required: 48 }],
    ['27 days (need 29 more days)', { current: 27, required: 56 }],
    ['1 day (need 1 more day)', { current: 1, required: 2 }],
  ])('%j -> %j', (detail, expected) => {
    expect(fractionOf(detail)).toEqual(expected)
  })

  it('clamps an over-complete numerator to the denominator', () => {
    expect(fractionOf('13 of 12 tasks')).toEqual({ current: 12, required: 12 })
  })

  it.each([
    'Technician',
    'Passed',
    'Completed on 2026-08-20',
    '92% on 2026-03-14 (Written Test)',
    'No HFZ record found',
    '0 of 0 tasks',
    '',
    '   ',
  ])('returns null for %j (no fraction to draw)', detail => {
    expect(fractionOf(detail)).toBeNull()
  })

  it('returns null for null and undefined', () => {
    expect(fractionOf(null)).toBeNull()
    expect(fractionOf(undefined)).toBeNull()
  })
})

describe('humanizeCron', () => {
  it.each<[string, string]>([
    ['0 4 * * *', 'Daily at 04:00'],
    ['30 18 * * 1', 'Mondays at 18:30'],
    ['0 4 * * 0', 'Sundays at 04:00'],
    ['0 4 * * 7', 'Sundays at 04:00'],
    ['0 6 15 * *', 'Monthly on day 15 at 06:00'],
    ['  0   4 * * *  ', 'Daily at 04:00'],
  ])('%j reads "%s"', (cron, expected) => {
    expect(humanizeCron(cron)).toBe(expected)
  })

  it.each(['*/5 * * * *', '0 4 * * 1-5', '0 4 1 1 *', '0 4 * *', '0 4 * * * *', '60 4 * * *', '0 24 * * *', 'garbage', ''])(
    'returns null for %j so the caller shows the raw expression',
    cron => {
      expect(humanizeCron(cron)).toBeNull()
    },
  )
})

describe('date wrappers speak the one voice', () => {
  it('longDate spells out weekday and month in the viewer locale (the greeting kicker)', () => {
    expect(longDate(KICKER)).toBe(KICKER.toLocaleDateString(undefined, LONG))
    expect(longDate(KICKER)).toMatch(/2026/)
  })

  it('fullDateLong is the extract date on the UTC calendar (delegates to formatExtractDate)', () => {
    expect(fullDateLong(EXTRACT)).toBe(formatExtractDate(EXTRACT))
    expect(fullDateLong(EXTRACT)).toBe(onDay(2026, 8, 28))
    expect(fullDateLong(EXTRACT)).toBe(fmtDate(EXTRACT))
  })

  it('dateTimeShort is the run instant on the viewer clock (delegates to formatStampDateTime)', () => {
    expect(dateTimeShort(INGEST)).toBe(formatStampDateTime(INGEST))
    expect(dateTimeShort(INGEST)).toBe(new Date(INGEST).toLocaleString(undefined, { ...DATE, ...TIME }))
  })

  it('dayMonthShort reads a date-only expiry on its own calendar: Nov 15, never Nov 14 (delegates to formatStampDay)', () => {
    expect(dayMonthShort(QUAL_EXPIRY)).toBe(formatStampDay(QUAL_EXPIRY))
    expect(dayMonthShort(QUAL_EXPIRY)).toBe(onDay(2026, 11, 15, DAY))
    expect(dayMonthShort(QUAL_EXPIRY)).not.toContain('2026')
  })

  it('dayMonthShort renders an announcement instant on the viewer clock', () => {
    const d = new Date(INGEST)
    expect(dayMonthShort(INGEST)).toBe(onDay(d.getFullYear(), d.getMonth() + 1, d.getDate(), DAY))
  })

  it('returns unparseable and empty input verbatim', () => {
    for (const fn of [fullDateLong, dateTimeShort, dayMonthShort]) {
      expect(fn('not-a-date')).toBe('not-a-date')
      expect(fn('')).toBe('')
    }
  })

  it('passes undefined (the viewer locale) to every Date formatting call', () => {
    const toLocaleString = vi.spyOn(Date.prototype, 'toLocaleString')
    const toLocaleDateString = vi.spyOn(Date.prototype, 'toLocaleDateString')

    longDate(KICKER)
    fullDateLong(EXTRACT)
    dateTimeShort(INGEST)
    dayMonthShort(QUAL_EXPIRY)

    const calls = [...toLocaleString.mock.calls, ...toLocaleDateString.mock.calls]
    expect(calls.length).toBeGreaterThanOrEqual(4)
    for (const call of calls) expect(call[0]).toBeUndefined()
  })

  it.skipIf(!distinguishable)(
    'no longer renders the en-GB day-first forms ("2 September 2026", "28 August 2026"); skipped only where the viewer locale is en-GB-like',
    () => {
      expect(longDate(KICKER)).toBe(PROBES[0]?.voice)
      expect(longDate(KICKER)).not.toBe(PROBES[0]?.enGB)
      expect(fullDateLong(EXTRACT)).toBe(PROBES[1]?.voice)
      expect(fullDateLong(EXTRACT)).not.toBe(PROBES[1]?.enGB)
      expect(dateTimeShort(INGEST)).toBe(PROBES[2]?.voice)
      expect(dateTimeShort(INGEST)).not.toBe(PROBES[2]?.enGB)
    },
  )
})

describe('bandWordOf', () => {
  it.each<[string, string]>([
    ['excellent', 'Excellent'],
    ['good', 'Good'],
    ['fair', 'Fair'],
    ['needs-attention', 'Needs attention'],
  ])('%s -> %s', (rating, word) => {
    expect(bandWordOf(rating)).toBe(word)
  })

  it('returns undefined for null, undefined and an unknown rating', () => {
    expect(bandWordOf(null)).toBeUndefined()
    expect(bandWordOf(undefined)).toBeUndefined()
    expect(bandWordOf('stellar')).toBeUndefined()
  })
})
