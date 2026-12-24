/**
 * Read-time re-derivation of time-dependent flags from the dates stored in
 * computed_member. Compute freezes facts, never states: the API calls these
 * with request-time now() so a stalled ingest ages the data banner instead of
 * freezing time (docs/ARCHITECTURE.md, Compute). Pure functions; heavy rule
 * logic stays in the domain modules and these only re-evaluate the stored
 * time gates.
 */

import type { PromotionState } from './cadet.js'
import type { CadetStateFacts } from './computedTypes.js'
import { birthdayAt, calendarDaysBetween, quarterOf } from './dates.js'

/** Calendar days from a stored date to asOf: 0 on the day itself, negative before it. */
const daysFrom = (stored: number, asOf: Date): number => calendarDaysBetween(new Date(stored), asOf)

/** Accepts pg Dates and the ISO strings stored inside JSONB payloads. */
function toTime(value: Date | string | null): number | null {
  if (value === null) return null
  const t = value instanceof Date ? value.getTime() : new Date(value).getTime()
  return Number.isNaN(t) ? null : t
}

/**
 * Re-derive the six-state cadet promotion machine (port of
 * ServicesCadetDataService.html:770-810 via domain/cadet.ts
 * calculatePromotionReadiness) from stored facts at any asOf. Only the time
 * gates move: time in grade (tigEligibleOn, unless the step has no wait),
 * fitness currency (hfzValidUntil, when the fitness requirement was satisfied
 * through the 180-day window) and, from age 18, Cadet Protection currency
 * (protectionValidUntil). Everything else is frozen at compute, matching what
 * the stored columns can support.
 */
export function deriveCadetState(facts: CadetStateFacts, asOf: Date): PromotionState {
  if (facts.spaatzComplete) return 'SPAATZ_COMPLETE'

  const tigEligibleAt = toTime(facts.tigEligibleOn)
  const tigReady =
    facts.noWait === true || (tigEligibleAt !== null && daysFrom(tigEligibleAt, asOf) >= 0)

  const hfzValidAt = toTime(facts.hfzValidUntil)
  const hfzExpired =
    facts.hfzCounted && (hfzValidAt === null || daysFrom(hfzValidAt, asOf) > 0)

  const protectionValidAt = toTime(facts.protectionValidUntil ?? null)
  // Good through the last day.
  const protectionExpired =
    protectionValidAt !== null && daysFrom(protectionValidAt, asOf) > 0

  const reqsReady = facts.reqsReady && !hfzExpired && !protectionExpired
  // An expired HFZ window removes the fitness hard-requirement group and one
  // controllable completion; the other stored counts cannot move with time.
  const hardDone = Math.max(0, facts.hardDone - (hfzExpired ? 1 : 0))
  const controllableDone = Math.max(
    0,
    facts.controllableDone - (hfzExpired ? 1 : 0) - (protectionExpired ? 1 : 0),
  )

  if (tigReady && reqsReady) return 'READY'
  if (reqsReady && !tigReady) return 'TIME_PENDING'
  if (hardDone >= 2) return 'NEARLY_READY'
  if (controllableDone > 0) return 'IN_PROGRESS'
  return 'NOT_STARTED'
}

/**
 * computed_member.promotable_on semantics: a non-null date means every
 * non-time requirement was met at compute; the member is promotable once asOf
 * reaches it.
 */
export function isPromotableNow(promotableOn: Date | string | null, asOf: Date): boolean {
  const t = toTime(promotableOn)
  return t !== null && daysFrom(t, asOf) >= 0
}

/**
 * Active-item expiration window: true when expiration falls inside
 * [asOf, asOf + windowDays]. Already-expired items return false (they are
 * expired, not expiring). Standard windows are 90/180/730 days
 * (docs/ARCHITECTURE.md, Compute).
 */
export function isExpiringSoon(
  expiration: Date | string | null,
  asOf: Date,
  windowDays: number,
): boolean {
  const t = toTime(expiration)
  if (t === null) return false
  const left = -daysFrom(t, asOf)
  return left >= 0 && left <= windowDays
}

/** Membership expiration against computed_member.expiration; same window rule. */
export function membershipExpiresSoon(
  expiration: Date | string | null,
  asOf: Date,
  windowDays: number,
): boolean {
  return isExpiringSoon(expiration, asOf, windowDays)
}

export function isExpired(expiration: Date | string | null, asOf: Date): boolean {
  const t = toTime(expiration)
  return t !== null && t < asOf.getTime()
}

/**
 * Age from computed_member.dob_year, year granularity: the age the member
 * reaches on their birthday during asOf's calendar year. Exact DOB is
 * admin-gated in members; viewer-facing age gates accept this coarseness.
 */
export function ageAsOf(dobYear: number | null, asOf: Date): number | null {
  if (dobYear === null) return null
  return asOf.getFullYear() - dobYear
}

/** Birthdays that change a cadet's membership (CAPR 39-2 2.1, 3.2.4.4). */
export const AGE_MILESTONES = [18, 21] as const
export type AgeMilestone = (typeof AGE_MILESTONES)[number]
/** How far ahead to flag one. This app's own planning window, not CAP's. */
export const AGE_MILESTONE_WINDOW_DAYS = 180

/**
 * The milestone birthday inside the next `windowDays`, from the real date of
 * birth. Runs on the server: only the 18 or 21 leaves it, never the date. A
 * birth year alone cannot answer this: in December it misses January birthdays
 * and in January it calls 17-year-olds 18.
 */
export function ageMilestoneWithin(
  dob: Date | null,
  asOf: Date,
  windowDays: number = AGE_MILESTONE_WINDOW_DAYS,
): AgeMilestone | null {
  if (dob === null) return null
  for (const age of AGE_MILESTONES) {
    const days = calendarDaysBetween(asOf, birthdayAt(dob, age))
    if (days >= 0 && days <= windowDays) return age
  }
  return null
}

const QUARTERS = ['January to March', 'April to June', 'July to September', 'October to December'] as const

/**
 * The milestone birthday, told only as the quarter it falls in: this one or the
 * next two. It stays listed until that quarter is over, so neither appearing
 * nor disappearing gives the day away.
 */
export function ageMilestoneQuarter(dob: Date | null, asOf: Date): { age: AgeMilestone; label: string } | null {
  if (dob === null) return null
  const now = quarterOf(asOf)
  for (const age of AGE_MILESTONES) {
    const q = quarterOf(birthdayAt(dob, age))
    if (q >= now && q <= now + 2) return { age, label: `${QUARTERS[q % 4]} ${Math.floor(q / 4)}` }
  }
  return null
}

/** Days between asOf and a stored date; negative when the date has passed. */
export function daysUntil(date: Date | string | null, asOf: Date): number | null {
  const t = toTime(date)
  if (t === null) return null
  return calendarDaysBetween(asOf, new Date(t))
}
