/**
 * Calendar arithmetic shared by the rules engine. Regulations count in months
 * and birthdays, so nothing here approximates a month as 30.44 days or a year
 * as 365.25 days.
 *
 * Dates reach the domain layer either as UTC midnight (the parse layer) or as
 * local midnight (pg date columns). Each helper reads the calendar day the
 * value was meant to carry, whichever it is.
 */

interface Parts {
  y: number
  m: number
  d: number
  utc: boolean
}

function isUtcMidnight(x: Date): boolean {
  return (
    x.getUTCHours() === 0 &&
    x.getUTCMinutes() === 0 &&
    x.getUTCSeconds() === 0 &&
    x.getUTCMilliseconds() === 0
  )
}

function partsOf(x: Date): Parts {
  return isUtcMidnight(x)
    ? { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate(), utc: true }
    : { y: x.getFullYear(), m: x.getMonth(), d: x.getDate(), utc: false }
}

/** Calendar quarters since year 0, so two dates compare by quarter. */
export function quarterOf(x: Date): number {
  const p = partsOf(x)
  return p.y * 4 + Math.floor(p.m / 3)
}

/** Same day of the month, clamped to the month's last day (31 Aug + 6 months = 28 or 29 Feb). */
export function addCalendarMonths(from: Date, months: number): Date {
  const p = partsOf(from)
  const target = p.y * 12 + p.m + months
  const year = Math.floor(target / 12)
  const month = target - year * 12
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const day = Math.min(p.d, lastDay)
  return p.utc ? new Date(Date.UTC(year, month, day)) : new Date(year, month, day)
}

/** Whole calendar months completed between two dates; 0 when `to` is earlier. */
export function wholeMonthsBetween(from: Date, to: Date): number {
  if (to.getTime() < from.getTime()) return 0
  const a = partsOf(from)
  const b = partsOf(to)
  let months = (b.y - a.y) * 12 + (b.m - a.m)
  if (addCalendarMonths(from, months).getTime() > to.getTime()) months--
  return Math.max(0, months)
}

/** The date `days` later on the calendar. Adding 24-hour blocks lands a day early across the November clock change. */
export function addCalendarDays(from: Date, days: number): Date {
  const p = partsOf(from)
  return p.utc ? new Date(Date.UTC(p.y, p.m, p.d + days)) : new Date(p.y, p.m, p.d + days)
}

/** Calendar days from one date to another, whatever the time of day or daylight saving. */
export function calendarDaysBetween(from: Date, to: Date): number {
  const a = partsOf(from)
  const b = partsOf(to)
  return Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(a.y, a.m, a.d)) / 86_400_000)
}

/** The day a member turns `age`. A 29 February birthday falls on 28 February in a common year. */
export function birthdayAt(dob: Date, age: number): Date {
  return addCalendarMonths(dob, age * 12)
}

/** Age in whole years on a date, from the birthday itself. */
export function ageOn(dob: Date, asOf: Date): number {
  return Math.floor(wholeMonthsBetween(dob, asOf) / 12)
}
