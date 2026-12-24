/**
 * Safety education: every cadet and senior member, at least once in each
 * calendar month (CAPR 160-1 5.2.1.1). eServices keeps the credit good through
 * the end of the following month, so a member is never late on the first.
 */

export type SafetyKind = 'done' | 'due' | 'lapsed' | 'never'
export interface SafetyToday {
  kind: SafetyKind
  /** The last month with credit, as its first day. */
  last: string | null
  /** The day the credit runs out; null when it already has. */
  until: string | null
}

const month = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
/** Last day of the month `n` months after the one holding `day`. */
export function monthEnd(day: string, n = 0): string {
  const i = month(day) + n
  const y = Math.floor(i / 12), m = (i % 12) + 1
  return iso(y, m, new Date(y, m, 0).getDate())
}

/** `last` is the latest completion date on record, `today` the calendar day here. */
export function safetyToday(last: string | null, today: string): SafetyToday {
  if (last === null) return { kind: 'never', last: null, until: null }
  const behind = month(today) - month(last)
  const first = `${last.slice(0, 7)}-01`
  if (behind <= 0) return { kind: 'done', last: first, until: monthEnd(last, 1) }
  if (behind === 1) return { kind: 'due', last: first, until: monthEnd(last, 1) }
  return { kind: 'lapsed', last: first, until: null }
}
