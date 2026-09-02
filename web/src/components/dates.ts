/*
 * The app's date voice (V2-DESIGN-PLAN.md D10), and the only place a date
 * format is spelled out for the shell, the reports and the Home fact rows.
 *
 * ONE VOICE. Every date reads month-first short-month with a numeric year,
 * "Aug 28, 2026", matching features/members/shared.ts `fmtDate` (the member
 * and overview formatter, which every roster and ledger cell already goes
 * through). The locale argument is `undefined` on purpose: the viewer's own
 * locale decides the order, so a British reader sees "28 Aug 2026" on every
 * surface at once instead of the split this replaced. The formatters below
 * used to hardcode 'en-GB' while AsOfChip's own stamp used the locale
 * default, which is why the "About the data" popover printed "28 Aug 2026,
 * 03:24 UTC" one row above "Aug 30, 2026, 03:19 PM": two date orders, three
 * adjacent rows, in the control whose whole job is saying when the data is
 * from. Hardcoding a locale here cannot fix that, because the rest of the app
 * does not hardcode one. Do not reintroduce a locale string.
 *
 * TWO CLOCKS, deliberately. A CAPWATCH extract timestamp names a calendar day
 * at the national server, so rendering it in the browser's zone shifts that
 * day for anyone west of UTC (a 2026-08-28T03:24Z extract read "27 August
 * 2026" in Detroit on Home while the chip beside it said "28 Aug"). Extract
 * dates therefore format on the UTC calendar, and the one that shows a time
 * says "UTC" out loud. Run facts (last ingest, next expected, when a finding
 * was handled) are true instants that happened to a person, so they render on
 * that person's clock.
 */

/** The canonical full date. Mirrors members/shared.ts fmtDate exactly. */
const DATE: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }

/** The same voice with the year dropped, for in-year chips and column cells. */
const DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }

/** Time of day, appended to a DATE when the hour is part of the fact. */
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }

/** UTC calendar, for extract dates only (see the two-clocks note above). */
const UTC: Intl.DateTimeFormatOptions = { timeZone: 'UTC' }

/**
 * The single formatting call in this module. An unparseable value renders
 * verbatim rather than as "Invalid Date", matching members/shared.ts; when the
 * caller parsed an augmented form of the input, `verbatim` is the original so
 * the augmentation never leaks. The formatters are typed on string, but a
 * runtime null or empty value renders nothing rather than the 1970 epoch.
 */
function render(iso: string, opts: Intl.DateTimeFormatOptions, verbatim: string = iso): string {
  if (typeof iso !== 'string' || iso === '') return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return verbatim
  return d.toLocaleString(undefined, opts)
}

/** "Aug 28" for an extract timestamp, on its own UTC calendar day. */
export function formatExtractDay(iso: string): string {
  return render(iso, { ...DAY, ...UTC })
}

/** "Aug 28, 2026" for an extract timestamp, on its own UTC calendar day. */
export function formatExtractDate(iso: string): string {
  return render(iso, { ...DATE, ...UTC })
}

/** "Aug 28, 2026, 03:24 AM UTC" for an extract timestamp, labeled as UTC. */
export function formatExtractDateTime(iso: string): string {
  return render(iso, { ...DATE, ...TIME, ...UTC, timeZoneName: 'short' })
}

/** A calendar date with no time part, as opposed to an instant. */
const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/**
 * A run fact is an instant and renders on the viewer's clock. A date-only
 * value is not an instant: "2026-11-15" is 15 November everywhere, so it is
 * read on the calendar it was written on rather than converted, which is the
 * same day members/shared.ts `fmtDate` shows by reading calendar components.
 * Converting it is a guaranteed off-by-one west of UTC: Home listed a
 * qualification (MyProgressExpiringQual.expiration, "ISO yyyy-mm-dd") as
 * "expires 14 Nov" while the member profile called it "Expires Nov 15, 2026".
 */
function stamp(iso: string, opts: Intl.DateTimeFormatOptions): string {
  // A calendar-shaped but impossible date ("2026-13-45") comes back verbatim,
  // not as the augmented string the parse rejected.
  return ISO_DATE_ONLY.test(iso) ? render(`${iso}T00:00:00Z`, { ...opts, ...UTC }, iso) : render(iso, opts)
}

/** "Aug 26" where the year is context (an in-year kicker or chip). */
export function formatStampDay(iso: string): string {
  return stamp(iso, DAY)
}

/** "Aug 30, 2026" for an ack, an event, or a plain calendar date. */
export function formatStampDate(iso: string): string {
  return stamp(iso, DATE)
}

/** "Aug 30, 2026, 03:19 PM" for a run instant, on the viewer's clock. */
export function formatStampDateTime(iso: string): string {
  return render(iso, { ...DATE, ...TIME })
}

/**
 * "Jul 2026" for a 'yyyy-mm' month key (the logistics lastUsedOn grain).
 * Null renders as the ledger dash; anything unparseable renders verbatim.
 * Built as a UTC instant so the month cannot slip back a day into June.
 */
export function formatMonthKey(key: string | null): string {
  if (key === null) return '--'
  const m = /^(\d{4})-(\d{2})$/.exec(key)
  if (m === null) return key
  const month = Number(m[2])
  if (month < 1 || month > 12) return key
  return render(`${key}-01T00:00:00Z`, { month: 'short', year: 'numeric', ...UTC })
}
