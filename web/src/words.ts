import { ChevronsUp, HeartPulse, Plane, Scale, Users, type LucideIcon } from 'lucide-react'
import type { ElementKey } from '@shared/recordContracts'

export const ELEMENTS: Record<ElementKey, { name: string; Icon: LucideIcon }> = {
  leadership: { name: 'Leadership', Icon: ChevronsUp }, aerospace: { name: 'Aerospace', Icon: Plane }, fitness: { name: 'Fitness', Icon: HeartPulse },
  character: { name: 'Character', Icon: Scale }, participation: { name: 'Taking part', Icon: Users },
}

interface Word {
  /** Label under a requirement bar segment. */
  bar: string
  element: ElementKey
  /** Second person: "Pass your drill test". */
  do: string
  /** What a unit would offer: "a drill test". */
  offer: string
}
const w = (bar: string, element: ElementKey, doIt: string, offer: string): Word => ({ bar, element, do: doIt, offer })
export const REQ: Record<string, Word> = {
  leadershipTest: w('Leadership', 'leadership', 'Finish your leadership chapter', 'leadership testing'),
  drillTest: w('Drill', 'leadership', 'Pass your drill test', 'a drill test'),
  leadershipExpectations: w('Expectations', 'leadership', 'Meet the leadership expectations', 'a leadership review'),
  uniformWear: w('Uniform', 'leadership', 'Pass a uniform inspection', 'a uniform inspection'),
  leadershipFeedback: w('Feedback', 'leadership', 'Get your leadership feedback', 'leadership feedback'),
  wrightBrothersLeadershipExam: w('Leadership', 'leadership', 'Pass the Wright Brothers exam', 'the Wright Brothers exam'),
  mitchellLeadershipExam: w('Leadership', 'leadership', 'Pass the Mitchell leadership exam', 'the Mitchell leadership exam'),
  earhartLeadershipExam: w('Leadership', 'leadership', 'Pass the Earhart exam', 'the Earhart exam'),
  spaatzLeadershipExam: w('Leadership', 'leadership', 'Pass the Spaatz leadership exam', 'the Spaatz leadership exam'),
  spaatzEssay: w('Essay', 'leadership', 'Pass the Spaatz essay exam', 'the Spaatz essay exam'),
  sdaService: w('Staff duty', 'leadership', 'Finish your staff duty service', 'staff duty'),
  sdaPresentation: w('Briefing', 'leadership', 'Give your staff duty briefing', 'staff duty briefings'),
  sdaWriting: w('Writing', 'leadership', 'Finish your staff duty writing', 'staff duty writing'),
  achievement8Speech: w('Speech', 'leadership', 'Give your speech', 'time for speeches'),
  achievement8Essay: w('Essay', 'leadership', 'Write your essay', 'essay review'),
  eakerSpeech: w('Speech', 'leadership', 'Give your speech', 'time for speeches'),
  eakerEssay: w('Essay', 'leadership', 'Write your essay', 'essay review'),
  aerospaceTest: w('Aerospace', 'aerospace', 'Finish your aerospace module', 'aerospace testing'),
  mitchellAerospaceExam: w('Aerospace', 'aerospace', 'Pass the Mitchell aerospace exam', 'the Mitchell aerospace exam'),
  spaatzJOFExam: w('Aerospace', 'aerospace', 'Pass the Spaatz aerospace exam', 'the Spaatz aerospace exam'),
  physicalFitness: w('Fitness', 'fitness', 'Renew your fitness credit', 'a fitness test'),
  spaatzCFA: w('Fitness', 'fitness', 'Pass the Air Force Academy fitness test', 'the Spaatz fitness test'),
  characterDevelopment: w('Character', 'character', 'Take part in a character forum', 'a character forum'),
  cadetWingmanCourse: w('Wingman', 'character', 'Complete the Wingman Course', 'the Wingman Course'),
  cadetWelcomeCourse: w('Welcome', 'leadership', 'Finish the Cadet Welcome Course', 'the Cadet Welcome Course'),
  cadetProtection: w('Protection', 'participation', 'Renew your Cadet Protection training', 'Cadet Protection training'),
  activeParticipation: w('Active', 'participation', 'Keep taking part', 'regular meetings'),
  cadetOath: w('Oath', 'participation', 'Recite the Cadet Oath', 'an oath check'),
  encampment: w('Encampment', 'participation', 'Complete encampment', 'encampment'),
  cls: w('Academy', 'participation', 'Complete a leadership academy', 'a leadership academy'),
}
export const reqWord = (key: string): Word => REQ[key] ?? w(key, 'leadership', key, key)
/** "a drill test" to "A drill test". */
export const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1)

export const CREDO = 'eServices is always the official record. The Hub makes it easier to read.'
