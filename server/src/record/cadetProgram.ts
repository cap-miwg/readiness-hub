/**
 * The cadet ladder in plain language: 21 steps, who each is named for, and
 * what each asks. Source: CAPVA 60-100 Super Chart (May 2025) and CAPR 60-1
 * (18 Aug 2025); audited 23 Dec 2026, docs/rules/cadet-audit-2026-12-23.md.
 */

import type { ElementKey } from '../shared/recordContracts.js'
import type { RequirementKey } from '../domain/constants/cadetConstants.js'

export interface StepDef {
  id: number
  name: string
  honors: string | null
  milestone: boolean
  phase: 1 | 2 | 3 | 4
  grade: string
  ribbon: string | null
}

const s = (
  id: number, name: string, honors: string | null, phase: 1 | 2 | 3 | 4, grade: string,
  ribbon: string | null, milestone = false,
): StepDef => ({ id, name, honors, milestone, phase, grade, ribbon })

export const CADET_STEPS: readonly StepDef[] = [
  s(1, 'Achievement 1', 'Maj Gen John F. Curry', 1, 'C/Amn', 'curry'),
  s(2, 'Achievement 2', 'Gen Hap Arnold', 1, 'C/A1C', 'arnold'),
  s(3, 'Achievement 3', 'Col Mary Feik', 1, 'C/SrA', 'feik'),
  s(4, 'Wright Brothers Award', null, 1, 'C/SSgt', 'wright', true),
  s(5, 'Achievement 4', 'Capt Eddie Rickenbacker', 2, 'C/TSgt', 'rickenbacker'),
  s(6, 'Achievement 5', null, 2, 'C/MSgt', 'lindbergh'),
  s(7, 'Achievement 6', 'Gen Jimmy Doolittle', 2, 'C/SMSgt', 'doolittle'),
  s(8, 'Achievement 7', 'Dr. Robert H. Goddard', 2, 'C/CMSgt', 'goddard'),
  s(9, 'Achievement 8', 'Neil Armstrong', 2, 'C/CMSgt', 'armstrong'),
  s(10, 'Billy Mitchell Award', null, 2, 'C/2d Lt', 'mitchell', true),
  s(11, 'Achievement 9', null, 3, 'C/2d Lt', null),
  s(12, 'Achievement 10', '1st Lt Willa Brown', 3, 'C/1st Lt', null),
  s(13, 'Achievement 11', null, 3, 'C/1st Lt', null),
  s(14, 'Amelia Earhart Award', null, 3, 'C/Capt', 'earhart', true),
  s(15, 'Achievement 12', null, 4, 'C/Capt', null),
  s(16, 'Achievement 13', null, 4, 'C/Capt', null),
  s(17, 'Achievement 14', 'Col George Boyd', 4, 'C/Maj', null),
  s(18, 'Achievement 15', 'Dr. Sally Ride', 4, 'C/Maj', null),
  s(19, 'Achievement 16', null, 4, 'C/Maj', null),
  s(20, 'Ira C. Eaker Award', null, 4, 'C/Lt Col', 'eaker', true),
  s(21, 'Carl A. Spaatz Award', null, 4, 'C/Col', 'spaatz', true),
]

export const PHASE_NAMES = { 1: 'Learning', 2: 'Leadership', 3: 'Command', 4: 'Executive' } as const

/** The program element each requirement belongs to (CAPR 60-1 chapter 5). */
export const ELEMENT_OF: Record<RequirementKey, ElementKey | 'time'> = {
  timeInGrade: 'time',
  physicalFitness: 'fitness', spaatzCFA: 'fitness',
  aerospaceTest: 'aerospace', mitchellAerospaceExam: 'aerospace', spaatzJOFExam: 'aerospace',
  characterDevelopment: 'character', cadetWingmanCourse: 'character',
  cadetWelcomeCourse: 'leadership', cadetProtection: 'participation',
  activeParticipation: 'participation', cadetOath: 'participation', encampment: 'participation', cls: 'participation',
  leadershipTest: 'leadership', drillTest: 'leadership', sdaService: 'leadership',
  sdaPresentation: 'leadership', sdaWriting: 'leadership', leadershipExpectations: 'leadership',
  uniformWear: 'leadership', leadershipFeedback: 'leadership', wrightBrothersLeadershipExam: 'leadership',
  mitchellLeadershipExam: 'leadership', earhartLeadershipExam: 'leadership', achievement8Speech: 'leadership',
  achievement8Essay: 'leadership', eakerSpeech: 'leadership', eakerEssay: 'leadership',
  spaatzLeadershipExam: 'leadership', spaatzEssay: 'leadership',
}

/** Learn to Lead chapter per CadetAchvID. */
const L2L: Record<number, number> = { 1: 1, 2: 2, 3: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 11: 9, 12: 10, 13: 11, 15: 12, 16: 13, 17: 14, 18: 15, 19: 16 }
const AD: Record<number, string> = {
  2: 'Module 1, Introduction to Flight', 3: 'Module 2, Aircraft Systems and Airports', 5: 'Module 3, Air Environment',
  6: 'Module 4, Rockets', 7: 'Module 5, Space Environment', 8: 'Module 6, Spacecraft', 9: 'Module 7, Cyber Security',
}
const JOF: Record<number, string> = { 11: '1, 7 and 8', 12: '2, 9 and 10', 13: '3, 18 and 19', 17: '4, 21 and 23', 18: '5, 24 and 25', 19: '6, 26 and 27' }

export function plainRequirement(key: RequirementKey, achv: number): string {
  switch (key) {
    case 'leadershipTest': return `Learn to Lead, chapter ${L2L[achv] ?? ''}`.trim()
    case 'aerospaceTest': return AD[achv] ? `Aerospace Dimensions, ${AD[achv]}` : `Journey of Flight, chapters ${JOF[achv] ?? ''}`.trim()
    case 'drillTest': return 'Drill test'
    case 'leadershipExpectations': return 'Meets leadership expectations for the grade'
    case 'uniformWear': return 'Wears the uniform properly'
    case 'leadershipFeedback': return 'Leadership feedback for this phase'
    case 'physicalFitness': return achv <= 3 ? 'Fitness test attempted in the last 180 days' : 'Healthy Fitness Zone in the last 180 days'
    case 'characterDevelopment': return 'Character forum'
    case 'cadetWingmanCourse': return 'Cadet Wingman Course'
    case 'cadetWelcomeCourse': return 'Cadet Welcome Course'
    case 'cadetProtection': return 'Cadet Protection training, current'
    case 'activeParticipation': return 'Active participation'
    case 'cadetOath': return 'Cadet Oath, from memory'
    case 'encampment': return 'Encampment'
    case 'cls': return 'Leadership academy (COS, RCLS or approved equivalent)'
    case 'sdaService': return 'Staff duty: eight weeks of service'
    case 'sdaPresentation': return 'Staff duty: oral presentation'
    case 'sdaWriting': return 'Staff duty: written assignment'
    case 'wrightBrothersLeadershipExam': return 'Leadership exam, Learn to Lead 1 to 3'
    case 'mitchellLeadershipExam': return 'Leadership exam, Learn to Lead 4 to 8'
    case 'mitchellAerospaceExam': return 'Aerospace exam, Dimensions 1 to 7'
    case 'earhartLeadershipExam': return 'Leadership exam, Learn to Lead 9 to 11'
    case 'achievement8Speech': case 'eakerSpeech': return 'Speech'
    case 'achievement8Essay': case 'eakerEssay': return 'Essay'
    case 'spaatzLeadershipExam': return 'Leadership exam, Learn to Lead 1 to 16'
    case 'spaatzJOFExam': return 'Aerospace exam, Journey of Flight'
    case 'spaatzEssay': return 'Essay exam'
    case 'spaatzCFA': return 'Air Force Academy fitness test'
    case 'timeInGrade': return 'Time in grade'
  }
}

/** Orientation flight syllabi (CAPP 60-40). */
export const POWERED: readonly [number, string][] = [
  [6, 'Ground handling, takeoff and landing'], [7, 'Normal flight maneuvers'], [8, 'Advanced maneuvers'],
  [9, 'Use of instruments'], [10, 'Weather'],
]
/** Glider syllabi 1 to 5 and the partial-flight code. The program paused 1 Dec 2024 and ended Nov 2025; past flights still count as history. */
export const GLIDER_CODES: ReadonlySet<number> = new Set([1, 2, 3, 4, 5, 50])

/** Only names we are sure of; any other code shows as CAPWATCH writes it. */
export const ACTIVITY_NAMES: Record<string, string> = {
  ENCAMP: 'Encampment', RCLS: 'Region Cadet Leadership School', COS: 'Cadet Officer School', NESA: 'National Emergency Services Academy',
  'NESA-MTT': 'National Emergency Services Academy', NFAP: 'National Flight Academy, powered', NFAG: 'National Flight Academy, glider',
  NBB: 'National Blue Beret', IACE: 'International Air Cadet Exchange', NCC: 'National Cadet Competition', RSTInPer: 'Required Staff Training',
  HGA: 'Honor Guard Academy', PJOC: 'Pararescue Orientation Course', Hawk: 'Hawk Mountain Ranger School',
}

/** What leaders confirm at the promotion review, as opposed to what the cadet goes and does (CAPR 60-1 5.2.3, 5.7). */
export const LEADER_CONFIRMS: ReadonlySet<string> = new Set(['leadershipExpectations', 'uniformWear', 'activeParticipation', 'cadetOath', 'leadershipFeedback'])
