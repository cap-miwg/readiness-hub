/** One response behind the Squadron, Cadets and Seniors pages, at any level. Types only. */

import type { CurrencyState } from './recordContracts.js'

export interface BoardCurrency {
  key: 'membership' | 'cadet-protection' | 'es'
  /** Qualification code or course name. */
  label: string
  state: Exclude<CurrencyState, 'good' | 'open'>
  until: string | null
  daysLeft: number | null
}

export interface BoardMember {
  capid: number
  first: string
  last: string
  grade: string
  kind: 'cadet' | 'senior'
  orgid: number
  duty: string | null
  /** Everything that needs renewing; empty when current. */
  due: BoardCurrency[]
  es: { held: string[]; training: string[] }
  cadet?: {
    /** Steps earned, 0..21. */
    step: number
    phase: 1 | 2 | 3 | 4
    nextName: string
    nextGrade: string
    newGrade: boolean
    /** Requirement keys still open that the cadet goes and does. */
    todo: string[]
    /** Requirement keys a leader confirms at the review and has not yet. */
    review: string[]
    done: number
    total: number
    timeOn: string | null
    timeMet: boolean
    lastPromotion: string | null
    fitnessUntil: string | null
  }
  senior?: {
    level: number
    working: number | null
    pending: boolean
    nextGrade: string | null
    eligible: boolean
    /** Gates still open: time, level, duty, membership. */
    open: string[]
    earliest: string | null
    /** Levels (or parts) still to finish for the next grade. */
    missing: string[]
    tracks: { name: string; rating: 'NONE' | 'TECHNICIAN' | 'SENIOR' | 'MASTER' }[]
  }
}

export interface BoardUnit {
  orgid: number
  name: string
  label: string
  type: string
  group: string | null
  seniors: number
  cadets: number
  /** Change in membership over 12 months; null without a year of history. */
  change12: number | null
  commander: string | null
  meets: string | null
  ground: number
  aircrew: number
  suas: number
}

export interface Board {
  org: {
    orgid: number
    name: string
    label: string
    type: string
    command: boolean
    parent: { orgid: number; name: string } | null
    meets: string | null
    website: string | null
    commander: { capid: number; name: string; grade: string; since: string | null } | null
  }
  /** Includes the units below this one. */
  sub: boolean
  asOf: string | null
  members: BoardMember[]
  units: BoardUnit[]
  /** Teams these members could fill today, each person counted once per team. */
  teams: { ground: number; udf: number; aircrew: number; suas: number }
  /** Oldest first. */
  strength: { month: string; senior: number; cadet: number }[]
}

export interface FoundMember { capid: number; name: string; grade: string; unit: string }
