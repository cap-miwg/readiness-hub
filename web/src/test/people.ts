/** Invented members. Nobody here is real, and no CAP ID here is in use. */
import type { BoardMember } from '@shared/boardContracts'
import type { MemberRecord } from '@shared/recordContracts'

export const cadetRow = (over: Partial<NonNullable<BoardMember['cadet']>> = {}, id = 900001): BoardMember => ({
  capid: id, first: 'Robin', last: `Sample${id % 100}`, grade: 'C/SrA', kind: 'cadet', orgid: 1, duty: null, due: [], es: { held: [], training: [] },
  cadet: { step: 3, phase: 1, nextName: 'Wright Brothers Award', nextGrade: 'C/SSgt', newGrade: true, todo: ['drillTest'], review: [], done: 6, total: 7, timeOn: '2026-01-01', timeMet: true, lastPromotion: '2025-11-06', fitnessUntil: null, ...over },
})
export const seniorRow = (over: Partial<NonNullable<BoardMember['senior']>> = {}, id = 900050): BoardMember => ({
  capid: id, first: 'Alex', last: `Example${id % 100}`, grade: '1st Lt', kind: 'senior', orgid: 1, duty: 'Safety Officer', due: [], es: { held: ['GES'], training: [] },
  senior: { level: 2, working: 3, pending: false, nextGrade: 'Capt', eligible: false, open: ['level'], earliest: '2026-01-01', missing: ['Level 3'], tracks: [], ...over },
})

const base = { asOf: '2026-12-01', turnout: { present: 8, logged: 9 }, duties: [], nextUp: [], currency: [], es: { held: [], training: [], expired: [], open: [] }, cadet: null, senior: null }
const STEPS = ['C/Amn', 'C/A1C', 'C/SrA', 'C/SSgt', 'C/TSgt', 'C/MSgt', 'C/SMSgt', 'C/CMSgt', 'C/CMSgt', 'C/2d Lt', 'C/2d Lt', 'C/1st Lt', 'C/1st Lt', 'C/Capt', 'C/Capt', 'C/Capt', 'C/Maj', 'C/Maj', 'C/Maj', 'C/Lt Col', 'C/Col']

export function cadetRecord(self: boolean, open: string[] = ['drillTest']): MemberRecord {
  const at = 7
  const req = (key: string, element: 'leadership' | 'fitness' | 'participation', label: string) => ({ key, element, label, done: !open.includes(key), note: null })
  const requirements = [req('leadershipTest', 'leadership', 'Learn to Lead, chapter 7'), req('drillTest', 'leadership', 'Drill test'), req('physicalFitness', 'fitness', 'Healthy Fitness Zone in the last 180 days'), { ...req('cadetOath', 'participation', 'Cadet Oath, from memory'), done: false }]
  return {
    ...base,
    member: { capid: 900001, first: 'Robin', last: 'Sample', grade: 'C/SMSgt', kind: 'cadet', unit: { orgid: 1, name: 'SAMPLE COMPOSITE SQDN', label: 'GLR-XX-001' }, joined: '2025-04-15', self },
    rack: { worn: [{ id: 'curry', name: 'Maj Gen John F. Curry Achievement', count: 1, first: '2025-05-01', last: '2025-05-01', devices: [], basis: 'record', why: null }], asCadet: [], check: [], earlierCadet: 0 },
    cadet: {
      steps: STEPS.map((grade, i) => ({ id: i + 1, name: [4, 10, 14, 20, 21].includes(i + 1) ? `Milestone ${i + 1}` : `Achievement ${i + 1}`, honors: null, milestone: [4, 10, 14, 20, 21].includes(i + 1), phase: (i < 4 ? 1 : i < 10 ? 2 : i < 14 ? 3 : 4) as 1, grade, ribbon: null, approved: i < at ? '2026-01-01' : null, state: i < at ? 'done' as const : i === at ? 'next' as const : 'ahead' as const })),
      phase: 2, phaseName: 'Leadership',
      next: { id: 8, name: 'Achievement 7', honors: 'Dr. Robert H. Goddard', grade: 'C/CMSgt', newGrade: true, ribbon: 'goddard', requirements, done: requirements.filter(r => r.done).length, total: 4, timeOn: '2026-10-08', timeMet: true },
      fitness: { attained: null, validUntil: null, daysLeft: null },
      flights: { powered: [6, 7, 8, 9, 10].map(s => ({ syllabus: s, title: 'Flight', flown: null })), glider: 2, backSeat: 0, closed: false }, activities: [],
    },
  }
}

export function seniorRecord(self: boolean): MemberRecord {
  return {
    ...base,
    member: { capid: 900050, first: 'Alex', last: 'Example', grade: 'SMSgt', kind: 'senior', unit: { orgid: 1, name: 'SAMPLE COMPOSITE SQDN', label: 'GLR-XX-001' }, joined: '2016-04-11', self },
    rack: {
      worn: [{ id: 'leadership', name: 'Leadership Award', count: 1, first: null, last: null, devices: ['silver-star'], basis: 'rules', why: 'Master in 1 specialty' }, { id: 'encampment', name: 'Encampment Ribbon', count: 7, first: '2012-08-19', last: '2020-07-08', devices: ['silver-clasp', 'bronze-clasp'], basis: 'record', why: '7 encampments on record' }],
      asCadet: [{ id: 'afa', name: 'Air Force Association Award to Unit Cadet of the Year', count: 1, first: '2015-01-24', last: '2015-01-24', devices: [], basis: 'record', why: 'Listed for cadets only' }],
      check: [], earlierCadet: 9,
    },
    nextUp: [{ tone: 'act', title: 'Renew your membership', detail: 'Runs out 31 Dec 2026.' }, { tone: 'build', title: 'Work on Level 5', detail: '2 of 26 done.' }],
    currency: [{ key: 'membership', label: 'Membership', state: 'soon', until: '2099-12-31', daysLeft: 8, windowDays: 365, note: null }, { key: 'cadet-protection', label: 'Cadet Protection', state: 'check', until: '2026-12-10', daysLeft: -4, windowDays: 365, note: 'Basic Course' }],
    es: { held: [{ achvId: 53, code: 'GES', name: 'General Emergency Services', until: null, daysLeft: null, evaluator: false }], training: [{ achvId: 76, code: 'MRO', name: 'Mission Radio Operator', done: 15, total: 15, nextTask: null, until: null }], expired: [], open: [{ achvId: 80, code: 'MSA', name: 'Mission Staff Assistant' }] },
    senior: {
      promotion: { nextGrade: 'CMSgt', eligible: false, earliest: '2029-04-09', notes: ['By selection.'], gates: [{ key: 'time', label: 'Time in grade', met: false, have: 20, need: 48, detail: '20 of 48 months' }, { key: 'duty', label: 'Senior Enlisted Leader', met: false, have: null, need: null, detail: 'By selection' }] },
      levels: (['L1', 'L2', 'L3', 'L4', 'L5'] as const).map((id, i) => ({ id, name: `Level ${i + 1}`, ribbon: i === 1 ? null : 'loening', award: `Award ${i + 1}`, state: i < 4 ? 'done' as const : 'working' as const, completed: i < 4 ? '2020-01-01' : null, tasksDone: 2, tasksTotal: 26 })),
      tracks: [
        { name: 'Safety', guide: null, next: null, rating: 'MASTER', since: '2020-01-01', hasDuty: true },
        { name: 'Logistics', rating: 'TECHNICIAN', since: '2022-05-01', hasDuty: true, guide: { number: 'CAPP 206', title: 'Logistics Officer', date: '2013-04-18', url: 'https://www.gocivilairpatrol.com/media/cms/sample.pdf' },
          next: { to: 'SENIOR', exam: true, ready: false, todo: ['Run a wall-to-wall inventory'], know: ['How property is transferred'], checks: [
            { text: 'Pass the online Senior exam', kind: 'exam', done: true, on: '2025-06-13' }, { text: 'Serve 12 months as a logistics officer', kind: 'months', done: false, on: null, have: 7, need: 12 }] } },
      ],
    },
  }
}
