/**
 * The member record: everything the "My page" screens show, for a cadet or a
 * senior, assembled once on the server. Types only; the web imports them.
 */

/** A number is the Red Service longevity device. */
import type { TrackGuide, TrackNext, TrackRating } from './trackContracts.js'

export type RibbonDevice = 'bronze-clasp' | 'silver-clasp' | 'bronze-star' | 'silver-star' | 'gold-star' | `${number}`

export interface Ribbon {
  /** Key into the web app's ribbon art (web/src/art/ribbons.ts). */
  id: string
  name: string
  /** Times earned, or steps reached for years of service. */
  count: number
  first: string | null
  last: string | null
  /** In viewing order, left to right. Never more than four. */
  devices: RibbonDevice[]
  /** Listed in eServices, or worked out from the rest of the record. */
  basis: 'record' | 'rules'
  why: string | null
}
/** Something on record suggests it, but a person has to confirm. */
export interface RackCheck { id: string; name: string; why: string }
export interface RibbonRack {
  /** Highest first. */
  worn: Ribbon[]
  /** Earned as a cadet and not on the senior chart. */
  asCadet: Ribbon[]
  check: RackCheck[]
  /** Cadet program ribbons below the highest, which a senior no longer wears. */
  earlierCadet: number
}

export type StepState = 'done' | 'next' | 'ahead'

export interface CadetStep {
  /** CadetAchvID, 1..21. */
  id: number
  /** "Achievement 7" or "Billy Mitchell Award". */
  name: string
  /** Who the step is named for, when it is named. */
  honors: string | null
  milestone: boolean
  phase: 1 | 2 | 3 | 4
  grade: string
  ribbon: string | null
  approved: string | null
  state: StepState
}

export type ElementKey = 'leadership' | 'aerospace' | 'fitness' | 'character' | 'participation'

export interface CadetRequirement {
  key: string
  element: ElementKey
  label: string
  done: boolean
  note: string | null
}

export interface FlightSlot {
  syllabus: number
  title: string
  flown: string | null
}

export interface CadetPath {
  steps: CadetStep[]
  phase: 1 | 2 | 3 | 4 | null
  phaseName: string | null
  next: {
    id: number
    name: string
    honors: string | null
    grade: string
    newGrade: boolean
    ribbon: string | null
    requirements: CadetRequirement[]
    done: number
    total: number
    /** Earliest date time in grade allows; null when no wait applies. */
    timeOn: string | null
    timeMet: boolean
  } | null
  fitness: { attained: string | null; validUntil: string | null; daysLeft: number | null }
  /** `glider` counts flights from before CAP ended the glider program. */
  flights: { powered: FlightSlot[]; glider: number; backSeat: number; closed: boolean }
  activities: { type: string; name: string; location: string | null; completed: string }[]
}

export interface SeniorLevel {
  id: 'L1' | 'L2' | 'L3' | 'L4' | 'L5'
  name: string
  /** Null for Level II: the Davis Award is a certificate. */
  ribbon: string | null
  award: string
  state: 'done' | 'working' | 'pending' | 'ahead'
  completed: string | null
  tasksDone: number
  tasksTotal: number
}

export interface SeniorPath {
  promotion: {
    nextGrade: string
    eligible: boolean
    earliest: string | null
    /** What the record can't show, such as the commander's recommendation. */
    notes: string[]
    gates: {
      key: 'time' | 'level' | 'duty' | 'membership'
      label: string
      met: boolean
      have: number | null
      need: number | null
      detail: string
    }[]
  } | null
  levels: SeniorLevel[]
  tracks: {
    name: string
    rating: TrackRating
    since: string | null
    hasDuty: boolean
    /** CAP's study guide; null when there is no current one. */
    guide: TrackGuide | null
    /** What the next rating asks for; null at Master or without a guide. */
    next: TrackNext | null
  }[]
}

export type CurrencyState = 'good' | 'soon' | 'check' | 'overdue' | 'missing' | 'open'

export interface CurrencyItem {
  key: string
  label: string
  state: CurrencyState
  /** When it runs out; null when it does not expire or was never done. */
  until: string | null
  daysLeft: number | null
  /** Length of the validity window in days, for the gauge. */
  windowDays: number | null
  note: string | null
  /** Never done yet; `until` is the day it is due by. */
  firstTime?: boolean
  /** Said instead of the usual word for the state. */
  word?: string
}

export interface EsQual {
  achvId: number
  code: string
  name: string
  until: string | null
  daysLeft: number | null
  evaluator: boolean
}

export interface EsTrainee {
  achvId: number
  code: string
  name: string
  done: number
  total: number
  nextTask: string | null
  until: string | null
}

export interface NextUp {
  tone: 'act' | 'ready' | 'build'
  title: string
  detail: string
}

export interface MemberRecord {
  member: {
    capid: number
    first: string
    last: string
    grade: string
    kind: 'cadet' | 'senior' | 'other'
    unit: { orgid: number; name: string; label: string } | null
    joined: string | null
    self: boolean
  }
  /** CAPWATCH extract date the record reflects. */
  asOf: string | null
  /** Meetings the unit logged in the 90 days before the records were pulled; null when it logged none. */
  turnout: { present: number; logged: number } | null
  duties: { title: string; assistant: boolean; unit: string; since: string | null }[]
  rack: RibbonRack
  nextUp: NextUp[]
  currency: CurrencyItem[]
  es: {
    held: EsQual[]
    training: EsTrainee[]
    expired: EsQual[]
    /** Not started, prerequisites on record, and old enough: what they could begin next. */
    open: { achvId: number; code: string; name: string }[]
  }
  cadet: CadetPath | null
  senior: SeniorPath | null
}
