/** Specialty track ratings: what the next one asks for. Types only. */

export type TrackRating = 'NONE' | 'TECHNICIAN' | 'SENIOR' | 'MASTER'
export interface TrackGuide { number: string; title: string; date: string; url: string }

/** Something eServices can prove. */
export interface TrackCheck {
  text: string
  kind: 'exam' | 'course' | 'level' | 'award' | 'es' | 'months'
  done: boolean
  on: string | null
  /** For time in a job: months so far, and months needed. */
  have?: number
  need?: number
}
export interface TrackNext {
  to: Exclude<TrackRating, 'NONE'>
  checks: TrackCheck[]
  /** Done with a mentor. eServices keeps no record of these, so they are never shown as missing. */
  todo: string[]
  /** To be able to explain. */
  know: string[]
  /** Whether the online exam is passed; null when the rating has none on record. */
  exam: boolean | null
  /** The exam is passed and everything else eServices keeps for this rating is done. */
  ready: boolean
}
