import { formatExtractDate, formatStampDateTime, formatStampDay } from '../../components/dates'

/*
 * Pure display helpers for the Home platform page: greeting, date phrases,
 * cron humanizing, and band words.
 *
 * Dates here used to hardcode 'en-GB', so Home printed "WEDNESDAY, 2
 * SEPTEMBER 2026" and "28 August 2026" while the rosters, the ledgers and the
 * data chip printed "Sep 15, 2026". The date functions below are now thin
 * wrappers over components/dates.ts, which holds the one voice. Their names
 * are kept because pages/Home.tsx imports them, so `fullDateLong` and
 * `dateTimeShort` now describe their call site rather than their output.
 */

// Common time-of-day greeting on the user's own clock (Home passes the
// browser-local hour): midnight to noon morning, noon to 5pm afternoon,
// 5pm to midnight evening.
export function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const NUMERIC = /^\d+$/

/** First word of a display name; a bare CAPID ("507610") is not a name. */
function firstWordOf(value: string): string {
  const word = value.trim().split(/\s+/)[0] ?? ''
  return NUMERIC.test(word) ? '' : word
}

/** Given name out of a "Rank Last, First" record name. */
function givenNameOf(fullName: string): string {
  return firstWordOf(fullName.split(',')[1] ?? '')
}

/**
 * First name for the greeting: the display name, else the matched member's
 * record name, else the mailbox local part. CAPID mailboxes sign in with a
 * numeric name and a numeric local part, so a number is skipped at every step
 * and the greeting drops the name rather than addressing someone as a figure.
 */
export function firstNameOf(name: string, email: string, memberFullName?: string): string {
  return (
    firstWordOf(name) ||
    givenNameOf(memberFullName ?? '') ||
    firstWordOf(email.split('@')[0] ?? '')
  )
}

/**
 * The lead sentence of My Progress. The checklist directly below carries the
 * requirements, so the trailing "Remaining: a; b; c." clause is dropped, and
 * the time-in-grade countdown is stated as time left rather than as something
 * already met.
 */
export function nextActionLead(sentence: string): string {
  return sentence
    .replace(/\s*Remaining:[\s\S]*$/, '')
    .trim()
    .replace(
      /\btime in grade is met in (\d+) days?\b/gi,
      (match, days: string) =>
        `${match.slice(0, 1)}ime in grade: ${days} ${days === '1' ? 'day' : 'days'} remaining`,
    )
}

export interface Fraction {
  current: number
  required: number
}

function fraction(current: number, required: number): Fraction | null {
  if (!Number.isInteger(current) || !Number.isInteger(required)) return null
  if (current < 0 || required <= 0) return null
  return { current: Math.min(current, required), required }
}

/**
 * The fraction buried in a checklist detail, whichever phrasing the server
 * reached for. Four shapes carry a real numerator and denominator:
 *
 *   "30 of 48 months"               senior time in grade, membership time
 *                                   (api/myProgress.ts seniorShape)
 *   "2/5 modules completed"         cadet leadership and aerospace modules
 *                                   (domain/cadet.ts moduleCompletion)
 *   "In Progress (21 / 48 months)"  senior duty requirement
 *                                   (domain/senior.ts dutyStatusString)
 *   "27 days (need 29 more days)"   cadet time in grade; states the remainder
 *                                   rather than the total, so the denominator
 *                                   is done + remaining (domain/cadet.ts)
 *
 * Everything else a detail can hold (a level name, "Passed", "Completed on
 * 2026-08-20", "92% on 2026-03-14 (Written Test)", "No HFZ record found")
 * carries no fraction and returns null, which leaves the row a plain
 * check-or-empty line. The date shapes are ISO with dashes, so no date can be
 * mistaken for a slash fraction.
 */
export function fractionOf(detail: string | null | undefined): Fraction | null {
  if (detail === null || detail === undefined) return null
  const s = detail.trim()

  const of = /^(\d+)\s+of\s+(\d+)\b/.exec(s)
  if (of !== null) return fraction(Number(of[1]), Number(of[2]))

  const slash = /^(\d+)\s*\/\s*(\d+)\b/.exec(s)
  if (slash !== null) return fraction(Number(slash[1]), Number(slash[2]))

  const remaining = /^(\d+)\s+days?\s*\(\s*need\s+(\d+)\s+more\s+days?\s*\)/i.exec(s)
  if (remaining !== null) {
    const done = Number(remaining[1])
    return fraction(done, done + Number(remaining[2]))
  }

  const parenthesised = /\(\s*(\d+)\s*\/\s*(\d+)\b/.exec(s)
  if (parenthesised !== null) {
    return fraction(Number(parenthesised[1]), Number(parenthesised[2]))
  }

  return null
}

/**
 * "Wednesday, September 2, 2026" for the greeting kicker: the one editorial
 * dateline in the app, so it spells the weekday and month out in full. It is
 * still month-first in the viewer's locale, so it reads in the same order as
 * every date under it.
 */
export function longDate(d: Date): string {
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

/**
 * "Aug 26" for the two in-year dates Home shows without a year: an
 * announcement's timestamp and a qualification's expiry. The second is a
 * date-only calendar value, which is why this goes through the shared helper
 * rather than `new Date(iso)`: converting "2026-11-15" to the viewer's clock
 * printed "expires Nov 14" here for the qualification the member profile
 * calls "Expires Nov 15, 2026".
 */
export function dayMonthShort(iso: string): string {
  return formatStampDay(iso)
}

/**
 * "Aug 28, 2026" for the Current extract fact row. Rendered on the extract's
 * own UTC calendar day, like every other extract date: read on the viewer's
 * clock, a 2026-08-28T03:24Z extract said "27 August 2026" here while the
 * chip in the bar above it said "28 Aug", from the same field.
 */
export function fullDateLong(iso: string): string {
  return formatExtractDate(iso)
}

/**
 * "Aug 30, 2026, 03:19 PM" for the Ingested fact row: the same instant, in
 * the same words, as the "Last ingest" row of the About the data popover,
 * which reads this same meta.lastIngestAt.
 */
export function dateTimeShort(iso: string): string {
  return formatStampDateTime(iso)
}

const DOW = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

/**
 * Humanize the common shapes of a 5-field CAPWATCH_FETCH_CRON expression
 * (MetaResponse.ingestSchedule): daily, weekly on one weekday, monthly on one
 * day. Anything fancier returns null and the caller shows the raw expression.
 */
export function humanizeCron(cron: string): string | null {
  const parts = cron.trim().split(/\s+/)
  if (parts.length !== 5) return null
  const [minRaw, hourRaw, dom, mon, dow] = parts
  const minute = Number(minRaw)
  const hour = Number(hourRaw)
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return null
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null
  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  if (dom === '*' && mon === '*' && dow === '*') return `Daily at ${time}`
  if (dom === '*' && mon === '*' && dow !== undefined && /^[0-7]$/.test(dow)) {
    const day = DOW[Number(dow) % 7]
    return `${day}s at ${time}`
  }
  if (mon === '*' && dow === '*' && dom !== undefined && /^\d{1,2}$/.test(dom)) {
    return `Monthly on day ${Number(dom)} at ${time}`
  }
  return null
}

/**
 * Band words beside score numerals (the grafted Command Ledger convention).
 * Keys are the shared ES readiness / sustainability rating values.
 */
const BAND_WORDS: Readonly<Record<string, string>> = {
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  'needs-attention': 'Needs attention',
}

export function bandWordOf(rating: string | null | undefined): string | undefined {
  if (rating === null || rating === undefined) return undefined
  return BAND_WORDS[rating]
}
