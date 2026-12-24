/** Small builders shared by the rules tests. CAPIDs 900001 to 900999 are made up. */
import {
  buildDataset,
  emptyDatasetInput,
  type CadetAchvRow,
  type Dataset,
  type DatasetInput,
  type MbrAchievementRow,
  type MemberRow,
  type PlMemberTaskCreditRow,
} from '../src/domain/dataset.js'

export const ASOF = new Date(2026, 11, 23)
export const DAY = 86_400_000
export const daysAgo = (n: number): Date =>
  new Date(ASOF.getFullYear(), ASOF.getMonth(), ASOF.getDate() - n)
export const yearsAgo = (n: number): Date =>
  new Date(ASOF.getFullYear() - n, ASOF.getMonth(), ASOF.getDate())

export function person(capid: number, over: Partial<MemberRow> = {}): MemberRow {
  return {
    capid, nameLast: 'Test', nameFirst: `M${capid}`, nameMiddle: null, nameSuffix: null,
    dob: yearsAgo(40), orgid: 1000, wing: 'MI', unit: '205', rank: 'Capt', joined: yearsAgo(5),
    expiration: null, orgJoined: null, dateMod: null, type: 'SENIOR', rankDate: yearsAgo(1),
    region: 'GLR', mbrStatus: 'ACTIVE', ...over,
  }
}

export const cadet = (capid: number, over: Partial<MemberRow> = {}): MemberRow =>
  person(capid, { type: 'CADET', rank: 'CADET', dob: yearsAgo(15), joined: yearsAgo(1), rankDate: null, ...over })

let seq = 1
export const task = (capid: number, taskId: number, completed: Date | null = daysAgo(30)): PlMemberTaskCreditRow => ({
  memberTaskCreditId: seq++, taskId, capid, statusId: 8, completed, expiration: null,
})

export function achvRow(capid: number, cadetAchvId: number, over: Partial<CadetAchvRow> = {}): CadetAchvRow {
  return {
    capid, cadetAchvId, phyFitTest: null, leadLabDateP: null, leadLabScore: null, aeDateP: null, aeScore: null,
    aeMod: null, aeTest: null, moralLDateP: null, activePart: null, otherReq: null, sdaReport: null, dateMod: null,
    drillDate: null, drillScore: null, leadCurr: null, cadetOath: null, aeBookValue: null, mileRun: null,
    shuttleRun: null, sitAndReach: null, pushUps: null, curlUps: null, hfzId: null, staffServiceDate: null,
    technicalWritingAssignment: null, technicalWritingAssignmentDate: null, oralPresentationDate: null,
    speechDate: null, leadershipEssayDate: null, ...over,
  }
}

export const qual = (capid: number, achvId: number, over: Partial<MbrAchievementRow> = {}): MbrAchievementRow => ({
  capid, achvId, status: 'ACTIVE', originallyAccomplished: null, completed: yearsAgo(2),
  expiration: new Date(2028, 0, 1), authDate: null, dateMod: null, orgid: 1000, ...over,
})

export function dataset(fill: (input: DatasetInput) => void): Dataset {
  const input = emptyDatasetInput()
  fill(input)
  return buildDataset(input)
}
