/**
 * Cadet Protection training currency (CAPR 60-2, 18 Aug 2025, ICL 26-13
 * incorporated). One implementation: the cadet promotion engine, the training
 * reports and the Quality Unit Award all read it, so they cannot disagree.
 */
import { addCalendarDays, addCalendarMonths } from './dates.js'

/** The three Training.txt columns the index needs. */
export interface TrainingRecord {
  capid: number
  typeCrs: string
  completed: Date | null
}

export interface TlcRecord {
  date: Date
  label: string
}

export interface TrainingEntry {
  /** Latest Basic, Cadet or legacy CPPT course. */
  basic: Date | null
  advanced: Date | null
  tlc: TlcRecord | null
}

/** Courses last 12 months (CAPR 60-2 3.2.4, 3.3.4); dueSoonDays is this app's own warning. */
export const CADET_PROTECTION_CONFIG = {
  dueSoonDays: 60,
  /** New adults have 60 days from joining (CAPR 60-2 3.2.3). */
  newAdultGraceDays: 60,
  /** Cadets may take the course at 17 (3.2.1) and must hold it at 18 (3.2.3). */
  cadetEligibleAge: 17,
  cadetRequiredAge: 18,
} as const

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Course names as CAPWATCH Training.txt writes them. Undated rows do not count.
 */
export function buildTrainingIndex(rows: readonly TrainingRecord[]): Map<number, TrainingEntry> {
  const later = (a: Date | null, b: Date): Date => (a === null || b > a ? b : a)
  const out = new Map<number, TrainingEntry>()
  for (const record of rows) {
    if (record.completed === null) continue
    const course = record.typeCrs.replace(/\s+/g, ' ').trim().toLowerCase()
    const isBasic =
      course === 'cadet protection - basic course' ||
      course === 'cadet protection - cadet course' ||
      course === 'cppt'
    const isAdvanced = course === 'cadet protection - advanced course'
    const isTlc = /\btlc\b/.test(course) || course.includes('training leaders of cadets')
    if (!isBasic && !isAdvanced && !isTlc) continue
    let entry = out.get(record.capid)
    if (entry === undefined) {
      entry = { basic: null, advanced: null, tlc: null }
      out.set(record.capid, entry)
    }
    if (isBasic) entry.basic = later(entry.basic, record.completed)
    if (isAdvanced) entry.advanced = later(entry.advanced, record.completed)
    if (isTlc && (entry.tlc === null || record.completed > entry.tlc.date)) {
      const label =
        course.includes('on-demand') || course.includes('on demand')
          ? 'TLC On-Demand'
          : course.includes('basic')
            ? 'TLC Basic'
            : course.includes('intermediate')
              ? 'TLC Intermediate'
              : course.includes('advanced')
                ? 'TLC Advanced'
                : 'TLC'
      entry.tlc = { date: record.completed, label }
    }
  }
  return out
}

export interface BasicCredit {
  /** The date the 12 months run from. */
  date: Date
  renewedBy: 'basic' | 'advanced'
}

/**
 * The credit that keeps the Basic requirement current. A later Advanced course
 * renews it (CAPR 60-2 3.2.4), but only once Basic is on record: Basic is the
 * prerequisite for Advanced (3.3).
 */
export function basicCreditOf(entry: TrainingEntry | undefined): BasicCredit | null {
  if (entry === undefined || entry.basic === null) return null
  return entry.advanced !== null && entry.advanced > entry.basic
    ? { date: entry.advanced, renewedBy: 'advanced' }
    : { date: entry.basic, renewedBy: 'basic' }
}

export type ProtectionToday =
  | { kind: 'credit'; until: Date; renewedBy: BasicCredit['renewedBy'] }
  /** A new adult inside, or just past, the 60 days from joining. */
  | { kind: 'due-by'; until: Date }
  | { kind: 'none' }

/** Where someone stands today. The member page and the unit pages both ask here. */
export function protectionToday(entry: TrainingEntry | undefined, joined: Date | null, isSenior: boolean): ProtectionToday {
  const credit = basicCreditOf(entry)
  if (credit !== null) return { kind: 'credit', until: trainingValidUntil(credit.date), renewedBy: credit.renewedBy }
  if (isSenior && joined !== null) return { kind: 'due-by', until: addCalendarDays(joined, CADET_PROTECTION_CONFIG.newAdultGraceDays) }
  return { kind: 'none' }
}

export function trainingValidUntil(completed: Date): Date {
  // "Every 12 months" is a calendar year, leap day or not.
  return addCalendarMonths(completed, 12)
}

/** The last day a new adult may go without the Basic Course; null once past it. */
export function newAdultDueBy(joined: Date | null, asOf: Date): Date | null {
  if (joined === null) return null
  const due = new Date(joined)
  due.setDate(due.getDate() + CADET_PROTECTION_CONFIG.newAdultGraceDays)
  return asOf.getTime() < due.getTime() + DAY_MS ? due : null
}
