/** One response behind the Squadron, Cadets and Seniors pages, at any level. Types only. */

import type { CurrencyState } from './recordContracts.js'
import type { TrackRating } from './trackContracts.js'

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
  /** This month's safety education; absent when the file isn't loaded. */
  safety?: 'done' | 'due' | 'lapsed' | 'never'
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
    /** `ready` names the rating when everything eServices keeps for it is done. */
    tracks: { name: string; rating: TrackRating; ready: 'Technician' | 'Senior' | 'Master' | null }[]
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
  city: string | null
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
    city: string | null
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
  /** Share of today's members with safety education in each month, oldest first; null when the file isn't loaded. */
  safety: { month: string; done: number; of: number }[] | null
  /** Who could help: the closest units first. Only for a single unit that has a meeting place on record. */
  nearby: NearbyUnit[]
  /** The emergency services officers one step up. */
  esUpline: { capid: number; name: string; grade: string; title: string; unit: string }[]
}

export interface NearbyUnit {
  orgid: number; name: string; label: string; city: string | null
  /** Straight line. */
  miles: number
  ground: number; udf: number; aircrew: number; suas: number
}

export interface FoundMember { capid: number; name: string; grade: string; unit: string }
