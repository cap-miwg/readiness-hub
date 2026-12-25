/**
 * Synthetic CAPWATCH demo dataset generator. Produces an in-memory zip that is
 * structurally faithful to a real wing extract (real upstream headers from the
 * 2026-08-29 extract, including non-allowlisted columns like Member.SSN so
 * ingest provably drops them) while every member is obviously fake: CAPIDs
 * 900000+, name-pool names, @example.org contacts. Catalogue/config tables
 * (PL_*, Achievements, Tasks, AchvStep*, CdtAchvEnum) are the real national
 * catalogues from configTables.ts, and generated member credit rows are
 * derived from them so domain rules compute real results. Deterministic:
 * one seeded PRNG, no Math.random, no wall clock; all dates are relative to
 * DEMO_REFERENCE_DATE.
 */
import AdmZip from 'adm-zip'
import { parse } from 'csv-parse/sync'
import { trackForDuty } from '../domain/dutyTrack.js'
import { examName } from '../domain/tracks.js'
import { CONFIG_TABLE_TEXT } from './configTables.js'

export const DEMO_SEED_DEFAULT = 42

/** The default "today" every generated date hangs off, and the DownLoadDate. Fixed, so tests repeat. */
export const DEMO_REFERENCE_DATE = new Date(Date.UTC(2026, 7, 15))
let reference = DEMO_REFERENCE_DATE

export const DEMO_README_ENTRY = 'DemoReadme.txt'

export const DEMO_ORGIDS = {
  national: 900001,
  region: 900002,
  wing: 900010,
  group1: 900021,
  group2: 900022,
  squadrons: [900101, 900102, 900103, 900104, 900105, 900106],
  otherWing: 900201,
  strayNational: 900202,
  /** Assigned as a member home org but absent from Organization.txt, so the
   *  member lands under the synthetic UNASSIGNED_ORGID -1 (ingest/orgTree.ts). */
  missingHome: 999999,
} as const

const WING = 'DM'
const REGION = 'GLR'

export interface DemoFixture {
  zip: Buffer
  seed: number
  fileNames: string[]
  rowCounts: Record<string, number>
  memberCount: number
  cadetCount: number
  mitchellEdgeCapid: number
  groundTeamOrgid: number
  skillsEvaluatorCapid: number
  unassignedCapid: number
  doNotContactCapid: number
}

// --- deterministic PRNG (mulberry32) ---

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// --- date and CSV helpers ---

const DAY_MS = 86_400_000

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * DAY_MS)
}

/** MM/DD/YYYY, the padded CAPWATCH date form. */
function fmt(d: Date): string {
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${mm}/${dd}/${d.getUTCFullYear()}`
}

/** Date string `days` relative to the reference date (negative = past). */
function rel(days: number): string {
  return fmt(addDays(reference, days))
}

type Cell = string | number

/** CAPWATCH shape: plain header row, every data value double-quoted, CRLF. */
function csvFile(header: readonly string[], rows: readonly (readonly Cell[])[]): string {
  const lines = [header.join(',')]
  for (const row of rows) {
    lines.push(row.map(v => `"${String(v).replaceAll('"', '""')}"`).join(','))
  }
  return lines.join('\r\n') + '\r\n'
}

// --- catalogue access (the real config tables embedded in configTables.ts) ---

function configText(file: string): string {
  const text = CONFIG_TABLE_TEXT[file]
  if (text === undefined) throw new Error(`demo generator: config table missing: ${file}`)
  return text
}

function configRows(file: string): Record<string, string>[] {
  return parse(configText(file), {
    bom: true,
    columns: true,
    skip_empty_lines: true,
  }) as Record<string, string>[]
}

function need(row: Record<string, string>, key: string, file: string): string {
  const v = row[key]
  if (v === undefined) throw new Error(`demo generator: ${file} lacks column ${key}`)
  return v
}

interface Catalogue {
  pathIdByName: Map<string, number>
  groupsByPathId: Map<number, { groupId: number; required: number }[]>
  taskIdsByGroupId: Map<number, number[]>
  /** CadetAchvID -> grade string, N/A rows skipped (CdtAchvEnum.txt). */
  cadetRankByAchv: Map<number, string>
  cadetNameByAchv: Map<number, string>
  esStepTaskIdsByAchv: Map<number, number[]>
}

function loadCatalogue(): Catalogue {
  const pathIdByName = new Map<string, number>()
  for (const r of configRows('PL_Paths.txt')) {
    pathIdByName.set(need(r, 'PathName', 'PL_Paths.txt'), Number(need(r, 'PathID', 'PL_Paths.txt')))
  }
  const groupsByPathId = new Map<number, { groupId: number; required: number }[]>()
  for (const r of configRows('PL_Groups.txt')) {
    const pathId = Number(need(r, 'PathID', 'PL_Groups.txt'))
    const entry = {
      groupId: Number(need(r, 'GroupID', 'PL_Groups.txt')),
      required: Number(need(r, 'NumberOfRequiredTasks', 'PL_Groups.txt')),
    }
    const arr = groupsByPathId.get(pathId)
    if (arr) arr.push(entry)
    else groupsByPathId.set(pathId, [entry])
  }
  const taskIdsByGroupId = new Map<number, number[]>()
  for (const r of configRows('PL_TaskGroupAssignments.txt')) {
    const groupId = Number(need(r, 'GroupID', 'PL_TaskGroupAssignments.txt'))
    const taskId = Number(need(r, 'TaskID', 'PL_TaskGroupAssignments.txt'))
    const arr = taskIdsByGroupId.get(groupId)
    if (arr) arr.push(taskId)
    else taskIdsByGroupId.set(groupId, [taskId])
  }
  const cadetRankByAchv = new Map<number, string>()
  const cadetNameByAchv = new Map<number, string>()
  for (const r of configRows('CdtAchvEnum.txt')) {
    const id = Number(need(r, 'CadetAchvID', 'CdtAchvEnum.txt'))
    const rank = need(r, 'Rank', 'CdtAchvEnum.txt')
    cadetNameByAchv.set(id, need(r, 'AchvName', 'CdtAchvEnum.txt'))
    if (rank !== 'N/A') cadetRankByAchv.set(id, rank)
  }
  const esStepTaskIdsByAchv = new Map<number, number[]>()
  for (const r of configRows('AchvStepTasks.txt')) {
    const achvId = Number(need(r, 'AchvID', 'AchvStepTasks.txt'))
    const taskId = Number(need(r, 'TaskID', 'AchvStepTasks.txt'))
    const arr = esStepTaskIdsByAchv.get(achvId)
    if (arr) arr.push(taskId)
    else esStepTaskIdsByAchv.set(achvId, [taskId])
  }
  return {
    pathIdByName,
    groupsByPathId,
    taskIdsByGroupId,
    cadetRankByAchv,
    cadetNameByAchv,
    esStepTaskIdsByAchv,
  }
}

/**
 * Completing a path means completing NumberOfRequiredTasks tasks in each of
 * its groups (the PL model the senior domain computes over); the demo picks
 * the first N assigned tasks of each group so generated credit rows are
 * consistent with the real PL_Groups/PL_TaskGroupAssignments config.
 */
function pathTaskPlan(cat: Catalogue, pathId: number): number[] {
  const out: number[] = []
  for (const g of cat.groupsByPathId.get(pathId) ?? []) {
    const tasks = cat.taskIdsByGroupId.get(g.groupId) ?? []
    const n = Math.min(g.required, tasks.length)
    for (let i = 0; i < n; i++) out.push(tasks[i] as number)
  }
  return out
}

/** The six E&T level paths in completion order (senior domain LEVELS order). */
const LEVEL_PATH_NAMES = [
  'Level 1',
  'Level 2 Part 1',
  'Level 2 Part 2',
  'Level 3',
  'Level 4',
  'Level 5',
] as const

// --- fake identity pools (all names obviously synthetic pairings) ---

const FIRST_NAMES = [
  'Alex', 'Jordan', 'Taylor', 'Casey', 'Riley', 'Morgan', 'Avery', 'Quinn',
  'Rowan', 'Emerson', 'Skyler', 'Dakota', 'Reese', 'Finley', 'Harper', 'Sage',
  'Peyton', 'Cameron', 'Drew', 'Ellis', 'Hayden', 'Jules', 'Kai', 'Lane',
  'Marlow', 'Noor', 'Oakley', 'Parker', 'Remy', 'Shiloh',
] as const

const LAST_NAMES = [
  'Rivera', 'Chen', 'Okafor', 'Nakamura', 'Ortiz', 'Kowalski', 'Haddad',
  'Lindqvist', 'Mbeki', 'Petrov', 'Alvarez', 'Singh', 'Fontaine', 'Novak',
  'Reyes', 'Kim', 'Diallo', 'Vasquez', 'Larsen', 'Moreau', 'Tanaka', 'Osei',
  'Bergman', 'Castillo', 'Nguyen', 'Farrell', 'Ibarra', 'Sato', 'Weber',
  'Zamora',
] as const

/**
 * How a senior member gets to each grade: the level parts finished first, and
 * the least time in the grade before it, in days (CAPR 35-5 figures 2 and 8).
 * Colonel is a special appointment, here the wing commander's.
 */
interface Rung { rank: string; parts: number; days: number }
const OFFICER: readonly Rung[] = [
  { rank: 'SM', parts: 0, days: 0 }, { rank: '2d Lt', parts: 2, days: 185 }, { rank: '1st Lt', parts: 3, days: 550 }, { rank: 'Capt', parts: 4, days: 915 },
  { rank: 'Maj', parts: 5, days: 1465 }, { rank: 'Lt Col', parts: 6, days: 1830 }, { rank: 'Col', parts: 6, days: 1000 },
]
const NCO: readonly Rung[] = [
  { rank: 'SM', parts: 0, days: 0 }, { rank: 'SSgt', parts: 2, days: 185 }, { rank: 'TSgt', parts: 3, days: 370 }, { rank: 'MSgt', parts: 4, days: 735 },
  { rank: 'SMSgt', parts: 5, days: 1100 }, { rank: 'CMSgt', parts: 6, days: 1465 },
]

// --- ES achievement ids used by the fixture (domain constants esConstants.ts) ---

const ES = {
  GES: 53,
  MS: 55,
  GTL: 69,
  GTM3: 70,
  UDF: 71,
  SET: 124,
  GTM1: 127,
  GTM2: 126,
} as const

/** Milestone exam PL TaskIDs (domain constants cadetConstants.ts MILESTONE_EXAM_TASKS). */
const MITCHELL_EXAM_TASKS = { lead: 378, aero: 379 } as const

interface DemoMember {
  capid: number
  first: string
  last: string
  type: 'CADET' | 'SENIOR' | 'LIFE'
  orgid: number
  unit: string
  rank: string
  dobDays: number
  joinedDays: number
  expirationDays: number
  rankDateDays: number
  /** For seniors: days ago each level part was finished, in order (Level 1, 2 part 1, 2 part 2, 3, 4, 5). */
  partDays: number[]
}

interface DemoOrg {
  orgid: number
  region: string
  wing: string
  unit: string
  nextLevel: number | ''
  name: string
  type: string
  scope: string
}

/** Today's calendar day where this is running. In the evening the UTC day is already tomorrow. */
export const demoToday = (now = new Date()): Date => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))

/** Pass today's date to keep a demo looking current. */
export function generateDemo(seed: number = DEMO_SEED_DEFAULT, asOf: Date = DEMO_REFERENCE_DATE): DemoFixture {
  reference = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()))
  const rng = mulberry32(seed === 0 ? 1 : seed)
  const int = (min: number, max: number): number => min + Math.floor(rng() * (max - min + 1))
  const cat = loadCatalogue()

  // Deterministic collision-free name assignment: shuffle the full pool once.
  const namePool: { first: string; last: string }[] = []
  for (const f of FIRST_NAMES) for (const l of LAST_NAMES) namePool.push({ first: f, last: l })
  for (let i = namePool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const a = namePool[i] as { first: string; last: string }
    namePool[i] = namePool[j] as { first: string; last: string }
    namePool[j] = a
  }
  let nameIdx = 0
  const nextName = (): { first: string; last: string } =>
    namePool[nameIdx++] as { first: string; last: string }

  const O = DEMO_ORGIDS

  const orgs: DemoOrg[] = [
    { orgid: O.national, region: '', wing: '', unit: '000', nextLevel: '', name: 'DEMO NATIONAL HEADQUARTERS', type: 'National', scope: 'NATIONAL' },
    { orgid: O.region, region: REGION, wing: '', unit: '001', nextLevel: O.national, name: 'DEMO GREAT LAKES REGION', type: 'Region', scope: 'REGION' },
    { orgid: O.wing, region: REGION, wing: WING, unit: '001', nextLevel: O.region, name: 'DEMO WING', type: 'Wing', scope: 'WING' },
    { orgid: O.group1, region: REGION, wing: WING, unit: '701', nextLevel: O.wing, name: 'DEMO GROUP 701', type: 'Group', scope: 'GROUP' },
    { orgid: O.group2, region: REGION, wing: WING, unit: '702', nextLevel: O.wing, name: 'DEMO GROUP 702', type: 'Group', scope: 'GROUP' },
    // Out-of-anchor-subtree orgs: exercise the LCA anchor derivation. No demo
    // member homes here, otherwise the anchor would climb to national.
    { orgid: O.otherWing, region: 'NER', wing: 'XD', unit: '001', nextLevel: O.national, name: 'DEMO OTHER WING', type: 'Wing', scope: 'WING' },
    { orgid: O.strayNational, region: '', wing: '', unit: '999', nextLevel: '', name: 'DEMO NATIONAL ACTIVITY', type: 'Activity', scope: 'NATIONAL' },
  ]
  const squadronUnits = ['101', '102', '103', '104', '105', '106'] as const
  O.squadrons.forEach((orgid, i) => {
    orgs.push({
      orgid,
      region: REGION,
      wing: WING,
      unit: squadronUnits[i] as string,
      nextLevel: i < 3 ? O.group1 : O.group2,
      name: `DEMO COMPOSITE SQUADRON ${squadronUnits[i]}`,
      type: 'Composite Squadron',
      scope: 'UNIT',
    })
  })
  const unitByOrgid = new Map<number, string>(orgs.map(o => [o.orgid, o.unit]))

  // --- members ---
  const members: DemoMember[] = []
  let capidCounter = 900001

  function addMember(m: Omit<DemoMember, 'capid' | 'first' | 'last' | 'unit' | 'expirationDays'>): DemoMember {
    const made: DemoMember = {
      ...nextName(), capid: capidCounter++, unit: unitByOrgid.get(m.orgid) ?? '000',
      // Every 15th member's expiration lands inside 60 days so renewal tiles always have data.
      expirationDays: members.length % 15 === 7 ? int(5, 55) : int(61, 700), ...m,
    }
    members.push(made)
    return made
  }

  /**
   * A senior whose time, grade and education agree. `more` is level parts
   * finished beyond the grade, and `held` how long they have had it.
   */
  function senior(rank: string, orgid: number, o: { type?: 'SENIOR' | 'LIFE'; more?: number; held?: [number, number]; joinedAt?: [number, number] } = {}): DemoMember {
    const ladder = OFFICER.some(r => r.rank === rank) ? OFFICER : NCO
    const at = ladder.findIndex(r => r.rank === rank)
    if (at < 0) throw new Error(`demo generator: no career for ${rank}`)
    // Days ago each grade began, latest first; index 0 is the day they joined.
    const began: number[] = []
    began[at] = int(...(o.held ?? (at === 0 ? [20, 170] : [60, 900])))
    for (let k = at; k > 0; k--) began[k - 1] = began[k]! + ladder[k]!.days + int(0, 240)
    const partDays: number[] = []
    for (let k = 1; k <= at; k++) {
      const from = ladder[k - 1]!.parts, n = ladder[k]!.parts - from
      for (let j = 0; j < n; j++) partDays[from + j] = Math.round(began[k - 1]! - (began[k - 1]! - began[k]!) * ((j + 1) / (n + 0.15)))
    }
    const more = Math.min(o.more ?? 0, 6 - partDays.length)
    for (let j = 0; j < more; j++) partDays.push(Math.max(8, Math.round(began[at]! * (1 - (j + 1) / (more + 0.6)))))
    const joinedDays = began[0]!
    return addMember({ type: o.type ?? 'SENIOR', orgid, rank, joinedDays, rankDateDays: at === 0 ? joinedDays : began[at]!, partDays, dobDays: joinedDays + int(...(o.joinedAt ?? [22, 45])) * 365 + int(0, 300) })
  }

  // Wing HQ staff.
  const wingCC = senior('Col', O.wing, { held: [380, 700] })
  const wingCV = senior('Lt Col', O.wing)
  const wingDC = senior('Maj', O.wing) // Director of Communications
  const wingIT = senior('Capt', O.wing, { more: 1 })
  const wingNCO = senior('CMSgt', O.wing, { held: [200, 900] }) // Senior Enlisted Leader: one a wing
  const wingAdvisor = senior('SMSgt', O.wing, { held: [200, 700] }) // NCO Advisor: one a wing
  const wingChief = senior('Lt Col', O.wing)
  const wingCadets = senior('Maj', O.wing)
  const wingES = senior('Maj', O.wing)
  const wingSafety = senior('Capt', O.wing)
  const wingFinance = senior('Maj', O.wing)
  const wingPersonnel = senior('Lt Col', O.wing, { type: 'LIFE', held: [2000, 3500] })
  senior('Lt Col', O.wing, { type: 'LIFE', held: [3000, 4500] })

  // Group staff: a commander, a deputy, and the two offices squadrons call most.
  const groupStaff = [O.group1, O.group2].map((orgid, i) => ({ orgid, cc: senior(i === 0 ? 'Lt Col' : 'Maj', orgid), cd: senior('Maj', orgid), es: senior('Capt', orgid), fm: senior('1st Lt', orgid) }))

  // Squadrons: 7 seniors (first is commander) + 10 cadets each.
  // Commander, cadets, communications, aerospace, seniors, personnel, finance.
  const SQUADRON_GRADES: readonly (readonly string[])[] = [
    ['Maj', 'Capt', '1st Lt', '2d Lt', 'Capt', 'MSgt', 'Maj'],
    ['Capt', '2d Lt', '1st Lt', '2d Lt', '1st Lt', 'TSgt', 'Capt'],
    ['Capt', '2d Lt', 'SM', '1st Lt', 'Capt', 'SSgt', 'Maj'],
    ['Maj', '1st Lt', '2d Lt', '2d Lt', 'Capt', 'MSgt', 'Lt Col'],
    ['Capt', 'Capt', '2d Lt', 'SM', '1st Lt', '2d Lt', 'Maj'],
    ['Capt', '1st Lt', '2d Lt', '2d Lt', '1st Lt', 'SM', 'Capt'],
  ]
  /** Steps each cadet has finished, most senior units first. Two squadrons have no cadet officer yet. */
  const CADET_STEPS_DONE: readonly (readonly number[])[] = [
    // The Mitchell edge (8 and 9 both C/CMSgt, so time runs from 9's approval), a new C/2d Lt, a C/SSgt and a Phase IV cadet come first.
    [9, 10, 4, 15, 6, 5, 3, 2, 1, 0], [12, 8, 6, 5, 4, 3, 2, 1, 1, 0], [7, 6, 5, 4, 3, 2, 2, 1, 0, 0], [14, 11, 8, 5, 4, 3, 2, 1, 0, 0], [10, 8, 6, 4, 4, 3, 2, 1, 1, 0], [8, 7, 5, 3, 3, 2, 1, 1, 0, 0],
  ]
  const squadronCCs: DemoMember[] = []
  const squadronSeniors = new Map<number, DemoMember[]>()
  interface CadetPlan { member: DemoMember; depth: number; aprDays: number[] }
  const cadetPlans: CadetPlan[] = []
  O.squadrons.forEach((orgid, k) => {
    const staff = (SQUADRON_GRADES[k] as readonly string[]).map((rank, i) => senior(rank, orgid, {
      ...(i === 6 ? { type: 'LIFE' as const } : {}),
      // A few have the time and the level for the next grade.
      ...((k * 7 + i) % 6 === 4 && rank !== 'MSgt' ? { more: 1, held: [600, 1900] as [number, number] } : {}),
      // Long enough as Senior rated to ask for Master in Cadet Programs.
      ...(k === 4 && i === 1 ? { held: [800, 1200] as [number, number] } : {}),
    }))
    squadronCCs.push(staff[0]!)
    squadronSeniors.set(orgid, staff)
    for (const depth of CADET_STEPS_DONE[k] as readonly number[]) {
      // At least 56 days between steps (CAPR 60-1 5.6), counted back from the latest.
      const aprDays: number[] = []
      let day = -(cadetPlans.length === 0 ? int(70, 120) : int(30, 200))
      for (let a = depth; a >= 1; a--) { aprDays[a - 1] = day; day -= int(60, 105) }
      const joinedDays = depth === 0 ? int(15, 90) : -(aprDays[0] as number) + int(60, 110)
      // Cadets join from 12 (CAPR 39-2), and nobody here has turned 20.
      const joinedAt = int(12 * 366, Math.max(12 * 366 + 60, Math.min(16 * 365, 19 * 365 - joinedDays)))
      cadetPlans.push({ depth, aprDays, member: addMember({ type: 'CADET', orgid, rank: 'C/AB', joinedDays, rankDateDays: joinedDays, partDays: [], dobDays: joinedDays + joinedAt }) })
    }
  })
  const cadets = cadetPlans.map(c => c.member)
  // No two seniors in a unit share a surname, so nobody on a finance committee looks like the commander's family.
  members.forEach((m, i) => {
    while (m.type !== 'CADET' && members.some((x, j) => j < i && x.type !== 'CADET' && x.orgid === m.orgid && x.last === m.last)) Object.assign(m, nextName())
  })

  // A member whose home org is not in Organization.txt: rides the synthetic
  // UNASSIGNED_ORGID -1 closure attachment.
  const unassigned = senior('Maj', O.missingHome)

  // --- table row buffers ---
  const memberRows: Cell[][] = []
  const orgRows: Cell[][] = []
  const mbrContactRows: Cell[][] = []
  const dutyRows: Cell[][] = []
  const cadetDutyRows: Cell[][] = []
  const mbrAchvRows: Cell[][] = []
  const mbrTaskRows: Cell[][] = []
  const cadetAchvRows: Cell[][] = []
  const cadetAprsRows: Cell[][] = []
  const cadetFullRows: Cell[][] = []
  const cadetActivityRows: Cell[][] = []
  const hfzRows: Cell[][] = []
  const cadetRankRows: Cell[][] = []
  const cadetPhaseRows: Cell[][] = []
  const cadetAwardRows: Cell[][] = []
  const seniorLevelRows: Cell[][] = []
  const seniorAwardRows: Cell[][] = []
  const specTrackRows: Cell[][] = []
  const trainingRows: Cell[][] = []
  const oFlightRows: Cell[][] = []
  const committeeRows: Cell[][] = []
  const orgStatRows: Cell[][] = []
  const commanderRows: Cell[][] = []
  const orgContactRows: Cell[][] = []
  const pathCreditRows: Cell[][] = []
  const taskCreditRows: Cell[][] = []
  const volURows: Cell[][] = []
  const orgAddressRows: Cell[][] = []
  const safetyRows: Cell[][] = []

  const MOD = rel(-3)

  // --- organizations ---
  for (const o of orgs) {
    orgRows.push([
      o.orgid, o.region, o.wing, o.unit, o.nextLevel, o.name, o.type,
      '06/01/1995', 'ACTIVE', o.scope, 'demo', MOD, 'demo', '06/01/1995', '', '',
    ])
  }

  // --- cadet progression ---
  let hfzCounter = 500001
  let awardCounter = 90001
  let pathCreditCounter = 700001
  let taskCreditCounter = 800001
  const email = (m: DemoMember): string =>
    `${m.first}.${m.last}.${m.capid}@example.org`.toLowerCase()

  const mitchellEdge = (cadetPlans[0] as CadetPlan).member

  const rankForDepth = (depth: number): { rank: string; achv: number } => {
    let rank = 'C/AB'
    let achv = 0
    for (let i = 1; i <= depth; i++) {
      const r = cat.cadetRankByAchv.get(i)
      if (r !== undefined) {
        rank = r
        achv = i
      }
    }
    return { rank, achv }
  }

  for (const [idx, plan] of cadetPlans.entries()) {
    const m = plan.member
    const { rank, achv: rankAchv } = rankForDepth(plan.depth)
    m.rank = rank
    if (rankAchv > 0) m.rankDateDays = -(plan.aprDays[rankAchv - 1] as number)
    cadetRankRows.push([m.capid, rank, rel(-m.rankDateDays), '', 'demo', MOD, 'demo', rel(-m.rankDateDays)])

    for (let a = 1; a <= plan.depth; a++) {
      const aprDay = plan.aprDays[a - 1] as number
      const milestone = a === 4 || a === 10 || a === 14 || a === 20 || a === 21
      cadetAprsRows.push([
        m.capid, a, 'APR', wingCC.capid, '', milestone ? String(awardCounter++) : '0',
        '', 'demo', rel(aprDay), 'demo', rel(aprDay), '',
      ])
      const hfzId = hfzCounter++
      hfzRows.push([
        hfzId, m.capid, rel(aprDay - 20), m.orgid, 'True', '',
        '45', '', 'True', '', '', '', '30', '', 'True', '25', '', 'True', '12', '', 'True',
      ])
      cadetAchvRows.push([
        m.capid, a, rel(aprDay - 20), rel(aprDay - 15), '85', rel(aprDay - 12), '82', '', 'O',
        rel(aprDay - 10), 'True', '', '', 'demo', rel(aprDay), 'demo', rel(aprDay - 30),
        a <= 10 ? rel(aprDay - 8) : '', a <= 10 ? '90' : '', '', 'True', '',
        '', '', '', '', '', hfzId,
        // Staff duty analysis from Achievement 9; the speech and essay belong to Achievement 8.
        a >= 11 && !milestone ? rel(aprDay - 6) : '', a >= 11 && !milestone ? 'True' : '', a >= 11 && !milestone ? rel(aprDay - 7) : '', a >= 11 && !milestone ? rel(aprDay - 5) : '',
        a === 9 ? rel(aprDay - 9) : '', a === 9 ? rel(aprDay - 11) : '',
      ])
      const name = cat.cadetNameByAchv.get(a) ?? `Achievement ${a}`
      cadetFullRows.push([m.capid, name, rel(aprDay), '', '', ''])
    }

    // In-progress next achievement: a partially dated CadetAchv row, and for
    // some cadets a PENDING approval row.
    if (plan.depth < 21) {
      const nextA = plan.depth + 1
      cadetAchvRows.push([
        m.capid, nextA, rel(-int(5, 12)), '', '', '', '', '', '', '', '', '', '',
        'demo', MOD, 'demo', rel(-int(5, 12)), '', '', '', '', '', '', '', '', '', '',
        '', '', '', '', '', '', '',
      ])
      if (plan.depth >= 2 && rng() < 0.25) {
        cadetAprsRows.push([m.capid, nextA, 'PENDING', '', '', '0', '', 'demo', MOD, 'demo', MOD, ''])
      }
    }

    // HFZ currency spread: stale passes and recent fails alongside the
    // per-achievement passes (HFZ credit window is 180 days).
    // Nobody has a fitness test from before they joined.
    const since = (from: number, to: number): string => rel(-Math.min(int(from, to), m.joinedDays - 3))
    if (idx % 5 === 1) {
      hfzRows.push([
        hfzCounter++, m.capid, since(200, 400), m.orgid, 'True', '',
        '40', '', 'True', '', '', '', '28', '', 'True', '22', '', 'True', '11', '', 'True',
      ])
    } else if (idx % 5 === 3) {
      hfzRows.push([
        hfzCounter++, m.capid, since(20, 170), m.orgid, 'False', '',
        '20', '', 'False', '', '', '', '12', '', 'False', '8', '', 'False', '4', '', 'True',
      ])
    } else if (plan.depth > 0) {
      hfzRows.push([
        hfzCounter++, m.capid, since(20, 170), m.orgid, 'True', '',
        '48', '', 'True', '', '', '', '32', '', 'True', '26', '', 'True', '13', '', 'True',
      ])
    }

    // Milestone awards and encampment/CLS activity credit.
    if (plan.depth >= 4) {
      cadetAwardRows.push([m.capid, 'Wright Brothers', String(awardCounter++), rel(plan.aprDays[3] as number), 'demo', MOD])
      cadetPhaseRows.push([m.capid, 'PHASE I', rel(plan.aprDays[3] as number), 'demo', MOD])
    }
    if (plan.depth >= 10) {
      cadetAwardRows.push([m.capid, 'Billy Mitchell', String(awardCounter++), rel(plan.aprDays[9] as number), 'demo', MOD])
      cadetPhaseRows.push([m.capid, 'PHASE II', rel(plan.aprDays[9] as number), 'demo', MOD])
    }
    if (plan.depth >= 14) {
      cadetAwardRows.push([m.capid, 'Amelia Earhart', String(awardCounter++), rel(plan.aprDays[13] as number), 'demo', MOD])
      cadetPhaseRows.push([m.capid, 'PHASE III', rel(plan.aprDays[13] as number), 'demo', MOD])
    }
    // Encampment comes before the Mitchell (CAPR 60-1 5.5.2). National activities ask for one too (8.4.5.2).
    if (plan.depth >= 9) cadetActivityRows.push([m.capid, 'ENCAMP', 'DEMO ENCAMPMENT', rel((plan.aprDays[8] as number) - 30), 'demo', MOD])
    else if (plan.depth >= 6) cadetActivityRows.push([m.capid, 'ENCAMP', 'DEMO ENCAMPMENT', rel((plan.aprDays[4] as number) + 12), 'demo', MOD])
    if (plan.depth >= 15) cadetActivityRows.push([m.capid, 'COS', 'DEMO COS', rel((plan.aprDays[14] as number) - 10), 'demo', MOD])
    if (plan.depth >= 10) cadetActivityRows.push([m.capid, 'NCSA', 'DEMO ACTIVITY', rel((plan.aprDays[9] as number) + 14), 'demo', MOD])

    // O-flights for younger cadets.
    // In order, after joining and before turning 18 (CAPR 70-1 6.4.2).
    if (idx % 3 !== 1 && m.joinedDays > 120) {
      const flights = Math.min(5, 1 + (idx % 4))
      const first = m.joinedDays - 45, last = Math.max(12, m.dobDays - 18 * 365 + 20)
      if (first > last + flights) {
        for (let f = 1; f <= flights; f++) {
          const day = Math.round(first - ((first - last) * (f - 0.5)) / flights)
          // Powered syllabi are 6 to 10 (CAPP 60-40).
          oFlightRows.push([m.capid, WING, m.unit, '0', String(5 + f), 'P', rel(-day), rel(-Math.max(1, day - 9)), '', 'N900DM', '0.8', 'demo', MOD, ''])
        }
      }
    }
  }

  // Mitchell edge extras: honor credit on the Achievement 8 path plus both
  // Mitchell exam task credits, so the promotion panel shows a live edge case.
  const achv8Path = cat.pathIdByName.get('Achievement 8')
  if (achv8Path !== undefined) {
    pathCreditRows.push([
      pathCreditCounter++, achv8Path, mitchellEdge.capid, 8,
      rel((cadetPlans[0] as CadetPlan).aprDays[7] as number), '',
      '{ CreditEarned: true, EarnedDate: 2026-03-01 }',
    ])
  }
  taskCreditRows.push([taskCreditCounter++, MITCHELL_EXAM_TASKS.lead, mitchellEdge.capid, 8, rel(-20), '', '', ''])
  taskCreditRows.push([taskCreditCounter++, MITCHELL_EXAM_TASKS.aero, mitchellEdge.capid, 8, rel(-15), '', '', ''])

  // --- senior professional learning, consistent with the real PL config ---
  const seniors = members.filter(m => m.type !== 'CADET')
  const levelPathIds = LEVEL_PATH_NAMES.map(name => {
    const id = cat.pathIdByName.get(name)
    if (id === undefined) throw new Error(`demo generator: PL_Paths.txt lacks path ${name}`)
    return id
  })

  seniors.forEach((m, i) => {
    const done = m.partDays.length
    // Life members finished their levels under the old program: SeniorLevel
    // awards and no PL credit rows. Some hold all five.
    if (m.type === 'LIFE') {
      ;[0, 2, 3, 4, 5].filter(part => part < done).forEach((part, n) => {
        const on = rel(-(m.partDays[part] as number))
        seniorLevelRows.push([m.capid, `LV${n + 1}`, on, 'demo', MOD, 'demo', on, String(600000 + i * 10 + n)])
      })
    } else {
      for (let n = 0; n < done; n++) {
        const pathId = levelPathIds[n] as number
        const doneDay = -(m.partDays[n] as number), before = n === 0 ? -m.joinedDays : -(m.partDays[n - 1] as number)
        pathCreditRows.push([pathCreditCounter++, pathId, m.capid, 8, rel(doneDay), '', ''])
        for (const taskId of pathTaskPlan(cat, pathId)) {
          taskCreditRows.push([taskCreditCounter++, taskId, m.capid, 8, rel(doneDay - int(0, Math.max(0, Math.min(90, doneDay - before - 1)))), '', '', ''])
        }
      }
      // One in-progress path: pending credit and half the task plan complete.
      if (done < 6 && i % 4 === 1) {
        const pathId = levelPathIds[done] as number
        pathCreditRows.push([pathCreditCounter++, pathId, m.capid, 26, '', '', ''])
        const plan = pathTaskPlan(cat, pathId)
        const latest = Math.max(6, Math.min(200, done === 0 ? m.joinedDays - 2 : (m.partDays[done - 1] as number)))
        for (const taskId of plan.slice(0, Math.ceil(plan.length / 2))) taskCreditRows.push([taskCreditCounter++, taskId, m.capid, 8, rel(-int(5, latest)), '', '', ''])
      }
    }
    if (done >= 5) seniorAwardRows.push([m.capid, 'Paul E. Garber', String(awardCounter++), rel(-(m.partDays[4] as number)), 'demo', MOD])
  })

  // --- duty positions ---
  // The date is when eServices last changed the position: the only start date it gives.
  function duty(m: DemoMember, title: string, functArea: string, lvl: string, asst: 0 | 1, orgid: number, days?: number): void {
    dutyRows.push([m.capid, title, functArea, lvl, asst, 'demo', rel(-Math.min(days ?? 120 + ((m.capid * 47) % 900), m.joinedDays - 10)), orgid])
  }
  duty(wingCC, 'Commander', 'EX', 'WING', 0, O.wing, wingCC.rankDateDays)
  duty(wingCV, 'Deputy Commander', 'EX', 'WING', 0, O.wing)
  duty(wingChief, 'Chief of Staff', 'EX', 'WING', 0, O.wing)
  // Senior NCOs are promoted into these positions (CAPR 35-5 6.3).
  duty(wingNCO, 'Senior Enlisted Leader', 'EX', 'WING', 0, O.wing, wingNCO.rankDateDays)
  duty(wingAdvisor, 'NCO Advisor', 'EX', 'WING', 0, O.wing, wingAdvisor.rankDateDays)
  duty(wingDC, 'Director of Communications', 'DC', 'WING', 0, O.wing)
  duty(wingIT, 'Director of IT', 'IT', 'WING', 0, O.wing)
  duty(wingIT, 'Director of Communications', 'DC', 'WING', 1, O.wing)
  duty(wingCadets, 'Director of Cadet Programs', 'CP', 'WING', 0, O.wing)
  duty(wingES, 'Director of Emergency Services', 'DOS', 'WING', 0, O.wing)
  duty(wingSafety, 'Director of Safety', 'SE', 'WING', 0, O.wing)
  duty(wingFinance, 'Director of Finance', 'FM', 'WING', 0, O.wing)
  duty(wingPersonnel, 'Personnel Officer', 'DP', 'WING', 0, O.wing)
  // Terms run four years for groups and squadrons (CAPR 30-1 Table 1). One is close to its end.
  const commandDays = new Map<number, number>([[wingCC.capid, wingCC.rankDateDays]])
  const TERM_DAYS = [1300, 420, 860, 240, 1010, 610] as const
  groupStaff.forEach((g, i) => commandDays.set(g.cc.capid, i === 0 ? 700 : 330))
  squadronCCs.forEach((m, k) => commandDays.set(m.capid, TERM_DAYS[k] as number))
  for (const g of groupStaff) {
    duty(g.cc, 'Commander', 'EX', 'GROUP', 0, g.orgid, commandDays.get(g.cc.capid))
    duty(g.cd, 'Deputy Commander', 'EX', 'GROUP', 0, g.orgid)
    duty(g.es, 'Emergency Services Officer', 'DOS', 'GROUP', 0, g.orgid)
    duty(g.es, 'Personnel Officer', 'DP', 'GROUP', 0, g.orgid)
    duty(g.fm, 'Finance Officer', 'FM', 'GROUP', 0, g.orgid)
  }
  // One person may fill several positions (CAPR 30-1 8.2). A member without a
  // grade yet assists rather than leads. The rest stay open, as in most units.
  const SQUADRON_JOBS: readonly (readonly (readonly [string, string])[])[] = [
    [['Commander', 'EX']], [['Deputy Commander for Cadets', 'EX']], [['Communications Officer', 'DC'], ['Information Technologies Officer', 'IT']],
    [['Aerospace Education Officer', 'AE'], ['Education and Training Officer', 'PD']], [['Deputy Commander for Seniors', 'EX'], ['Safety Officer', 'SE']],
    [['Personnel Officer', 'DP'], ['Administrative Officer', 'DP']], [['Finance Officer', 'FM']],
  ]
  O.squadrons.forEach((orgid, k) => {
    ;(squadronSeniors.get(orgid) ?? []).forEach((m, i) => {
      for (const [title, area] of SQUADRON_JOBS[i] ?? []) duty(m, title, area, 'UNIT', m.rank === 'SM' ? 1 : 0, orgid, i === 0 ? commandDays.get(m.capid) : (k === 0 || k === 4) && i === 1 ? 760 : undefined)
      if (m.rank === 'MSgt') duty(m, 'Squadron NCO', 'EX', 'UNIT', 0, orgid, m.rankDateDays)
    })
  })

  // Cadet staff. Every grade fits CAPR 60-1 Table 4.1: the cadet commander is
  // an officer, so a unit without one is led by its first sergeant.
  O.squadrons.forEach((orgid, k) => {
    const here = cadetPlans.filter(c => c.member.orgid === orgid).sort((a, b) => b.depth - a.depth)
    const give = (from: number, to: number, titles: readonly string[]): void => {
      here.filter(c => c.depth >= from && c.depth <= to).slice(0, titles.length).forEach((c, i) => {
        cadetDutyRows.push([c.member.capid, titles[i] as string, 'CP', 'UNIT', 0, 'demo', rel(-Math.min(20 + ((c.member.capid * 13) % 150), c.member.rankDateDays)), orgid])
      })
    }
    give(10, 21, ['Cadet Commander', k === 3 ? 'Cadet Communications Officer' : 'Cadet Deputy Commander for Operations'])
    give(6, 9, ['Cadet First Sergeant', 'Cadet Flight Commander'])
    give(4, 5, ['Cadet Flight Sergeant', 'Cadet Aerospace Education NCO'])
    give(3, 3, ['Cadet Element Leader'])
  })

  // --- specialty tracks: the rating each level asks for, in a track that fits the job ---
  // Level 2 takes a Technician rating, Level 3 a Senior and Level 4 a Master.
  const held = (m: DemoMember, course: string, days: number): void => { trainingRows.push([m.capid, course, 'Online', String(3000 + trainingRows.length), rel(-Math.max(2, Math.min(days, m.joinedDays - 4))), 'demo', MOD]) }
  const RUNGS = [['TECHNICIAN', 2], ['SENIOR', 3], ['MASTER', 4]] as const
  const trackOf = (m: DemoMember): string => {
    const title = dutyRows.filter(d => d[0] === m.capid).map(d => String(d[1])).find(t => trackForDuty(t) !== null && trackForDuty(t) !== 'COMMAND')
    return (title && trackForDuty(title)) ?? 'CADET PROGRAMS'
  }
  seniors.forEach(m => {
    const track = trackOf(m), done = m.partDays.length
    const earned = RUNGS.filter(([, part]) => done > part)
    earned.forEach(([rung, part]) => { const exam = examName(track, rung); if (exam) held(m, exam, (m.partDays[part] as number) + 40) })
    const top = earned[earned.length - 1]
    specTrackRows.push([m.capid, track, top ? top[0] : 'NONE', top ? 'Training' : '', top ? rel(-((m.partDays[top[1]] as number) + 12)) : '', 'demo', rel(-Math.min(top ? (m.partDays[top[1]] as number) + 12 : 200, m.joinedDays - 6))])
  })
  // Several have passed the next exam. Some need only ask, and some are short on time.
  O.squadrons.forEach((orgid, k) => {
    const [, dcc, comm, aerospace] = squadronSeniors.get(orgid) ?? []
    const next = (m: DemoMember | undefined): void => {
      if (!m) return
      const rung = (['TECHNICIAN', 'SENIOR', 'MASTER'] as const)[Math.max(0, m.partDays.length - 2)]
      const exam = m.partDays.length >= 1 && rung ? examName(trackOf(m), rung) : null
      if (exam) held(m, exam, 30 + k * 11)
    }
    next(dcc)
    if (k % 3 !== 2) next(aerospace)
    if (k % 2 === 1) next(comm)
  })

  // --- Cadet Protection (CAPR 60-2): everyone but the newest, who have 60 days ---
  // Commanders and those who lead cadet programs hold the advanced course too.
  // One member has let it lapse, because the Hub should show what that looks like.
  const advanced = new Set<number>([wingCC, wingCV, wingChief, wingCadets, ...groupStaff.flatMap(g => [g.cc, g.cd]), ...[...squadronSeniors.values()].flatMap(st => [st[0]!, st[1]!])].map(m => m.capid))
  members.forEach((m, i) => {
    if (m.type === 'CADET' && m.dobDays < 18 * 365.25) return
    if (m.type !== 'CADET' && m.joinedDays < 55) return
    const ago = m === squadronSeniors.get(O.squadrons[1] as number)?.[6] ? 381 : Math.min(15 + ((m.capid * 29) % 335), m.joinedDays - 3)
    trainingRows.push([m.capid, 'Cadet Protection - Basic Course', 'Online', String(4000 + i), rel(-ago), 'demo', MOD])
    if (advanced.has(m.capid)) trainingRows.push([m.capid, 'Cadet Protection - Advanced Course', 'Online', String(4400 + i), rel(-Math.max(5, ago - 9)), 'demo', MOD])
  })
  // Every squadron has two members with a current TLC (CAPR 60-1 2.3.2.5), and its commander has the courses CAPR 30-1 asks for.
  O.squadrons.forEach((orgid, k) => {
    const [cc, dcc, , , dcs] = squadronSeniors.get(orgid) ?? []
    if (!cc || !dcc || !dcs) return
    held(cc, 'UCC', 1500); held(cc, 'SLS', 1700)
    held(dcc, 'TLC Basic', 90 + k * 60)
    held(dcc, 'TLC Intermediate', 60 + k * 40)
    held(k % 2 === 0 ? cc : dcs, 'TLC Basic', 300 + k * 90)
  })

  // --- where units meet: invented towns, spread over about 100 miles ---
  const towns = ['Cedar Falls Landing', 'North Harbor', 'Millbrook', 'Lakeview Heights', 'Fort Alder', 'Pine Junction'] as const
  O.squadrons.forEach((orgid, i) => {
    const at = [(43 + ((i * 37) % 100) / 100).toFixed(4), (-85 + ((i * 53) % 130) / 100).toFixed(4)]
    const place = (type: string, city: string): Cell[] => [orgid, WING, squadronUnits[i] as string, type, 'PRIMARY', '100 Example Street', '', city, 'XX', '00000', ...at, 'demo', MOD]
    orgAddressRows.push(place('MEETING', towns[i] as string), place('MAIL', 'Not Stored'))
  })

  // --- safety education: once a month for most, with a few who fell behind ---
  members.forEach((m, i) => {
    const habit = (m.capid * 31) % 10 // 0 never, 1 and 2 stopped a while ago, the rest keep up
    if (habit === 0) return
    for (let back = habit < 3 ? 3 : i % 4 === 0 ? 1 : 0; back < 12; back++) {
      const first = new Date(Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth() - back, 1))
      const day = back === 0 ? Math.min(reference.getUTCDate(), 1 + (i % 9)) : 1 + ((i * 7 + back * 3) % 27)
      if ((i + back) % 9 !== 8 || back < 2) {
        const date = addDays(first, day - 1), on = fmt(date)
        if (date < addDays(reference, -m.joinedDays)) continue
        safetyRows.push([m.capid, 1000 + back, '', on, '', 'demo', on, 'demo', on, 'Demo safety briefing', m.orgid])
      }
    }
  })

  // --- commanders mirror table ---
  const orgOf = new Map<number, DemoOrg>(orgs.map(o => [o.orgid, o]))
  function commanderRow(m: DemoMember, orgid: number): void {
    const o = orgOf.get(orgid)
    commanderRows.push([
      orgid, o?.region ?? '', o?.wing ?? '', o?.unit ?? '', m.capid, rel(-(commandDays.get(m.capid) as number)),
      'demo', MOD, m.last, m.first, '', '', m.rank,
    ])
  }
  commanderRow(wingCC, O.wing)
  for (const g of groupStaff) commanderRow(g.cc, g.orgid)
  squadronCCs.forEach(m => commanderRow(m, m.orgid))

  // --- ES qualifications: one fieldable ground team and one Skills Evaluator ---
  const groundTeamOrgid = O.squadrons[0] as number
  const gtStaff = squadronSeniors.get(groundTeamOrgid) ?? []
  const [, gtl, gtm1, gtm2, gtm3] = gtStaff
  if (!gtl || !gtm1 || !gtm2 || !gtm3) throw new Error('demo generator: ground team staff underflow')

  function esQual(
    m: DemoMember,
    achvId: number,
    status: string,
    completedDay: number,
    /** Most last three years; GES and the like never run out. */
    lasts = true,
  ): void {
    const done = Math.max(completedDay, -(m.joinedDays - 40))
    mbrAchvRows.push([
      m.capid, achvId, status, rel(Math.max(done - 400, -(m.joinedDays - 30))), rel(done),
      lasts && status !== 'TRAINING' ? rel(done + 1095) : '',
      wingCC.capid, '', rel(done), 'demo', String(300000 + mbrAchvRows.length),
      'demo', rel(done), 'demo', MOD, m.orgid,
    ])
  }

  // GTL held for 2 years + active SET: this member is the Skills Evaluator
  // (SET 124 plus a qual completed 1+ year before the reference date).
  esQual(gtl, ES.GTL, 'ACTIVE', -730)
  esQual(gtl, ES.SET, 'ACTIVE', -400)
  // Each step of the ground team ladder needs the one below it.
  for (const step of [ES.GTM3, ES.GTM2, ES.GTM1]) esQual(gtl, step, 'ACTIVE', -760)
  esQual(gtm1, ES.GTM3, 'ACTIVE', -300)
  esQual(gtm2, ES.GTM3, 'ACTIVE', -250)
  for (const step of [ES.GTM3, ES.GTM2, ES.GTM1]) esQual(gtm3, step, 'ACTIVE', -1055) // expires inside 90 days
  const gtTrainee = gtStaff[5]
  if (gtTrainee) esQual(gtTrainee, ES.GTM3, 'TRAINING', -60)
  // A second unit can send a direction finding team.
  const udf = (squadronSeniors.get(O.squadrons[4] as number) ?? []).slice(0, 2)
  for (const m of udf) esQual(m, ES.UDF, 'ACTIVE', -420)
  esQual(wingDC, ES.UDF, 'EXPIRED', -1200)
  esQual(unassigned, ES.MS, 'ACTIVE', -500)

  // General Emergency Services comes before every other qualification.
  const inES = new Set(mbrAchvRows.map(r => r[0]))
  seniors.forEach((m, i) => { if (inES.has(m.capid) || i % 5 < 2) esQual(m, ES.GES, 'ACTIVE', inES.has(m.capid) ? -1400 : -int(100, 1500), false) })

  // ES task progress for the GTM trainee, from the real AchvStepTasks steps.
  const gtmTaskIds = (cat.esStepTaskIdsByAchv.get(ES.GTM3) ?? []).slice(0, 4)
  gtmTaskIds.forEach((taskId, i) => {
    if (!gtTrainee) return
    mbrTaskRows.push([
      gtTrainee.capid, taskId, String(400000 + i), 'ACTIVE', rel(-70 - i * 5), rel(-70 - i * 5), '',
      gtl.capid, '', rel(-70 - i * 5), 'demo', String(410000 + i), 'demo', rel(-70 - i * 5),
      'demo', MOD, gtl.capid, '', '', '', gtTrainee.orgid, '',
    ])
  })

  // --- contacts ---
  members.forEach((m, i) => {
    mbrContactRows.push([
      m.capid, 'EMAIL', 'PRIMARY', email(m), 'demo', MOD,
      i === 10 ? 'True' : 'False', '',
    ])
    if (m.type === 'CADET' && i % 3 === 0) {
      mbrContactRows.push([m.capid, 'CADET PARENT EMAIL', 'PRIMARY', `parent.${m.capid}@example.org`, 'demo', MOD, 'False', ''])
    }
  })
  const doNotContact = members[10] as DemoMember

  // --- org contacts, committees, VolU instructors ---
  for (const o of orgs) {
    if (o.scope === 'UNIT' || o.scope === 'WING') {
      orgContactRows.push([o.orgid, o.wing, o.unit, 'EMAIL', 'PRIMARY', `unit.${o.unit}@example.org`, 'demo', MOD])
    }
  }
  committeeRows.push([wingCV.capid, 'Conference Committee', 1, O.wing, rel(-200)])
  committeeRows.push([wingIT.capid, 'Conference Committee', 0, O.wing, rel(-200)])
  // Who sits where: finance is the commander, the finance officer and others, none of them family (CAPR 173-1 9);
  // awards is the personnel officer and two more (39-3 7); membership is two to five seniors (39-2 1.5.1);
  // promotion is three or more under a chair of high enough grade (35-5 1.10.1). One unit still owes an awards board.
  const byId = new Map(members.map(m => [m.capid, m]))
  const standing = (m: DemoMember): number => Math.max(OFFICER.findIndex(r => r.rank === m.rank) * 2, NCO.findIndex(r => r.rank === m.rank))
  for (const o of orgs) {
    const here = dutyRows.filter(r => r[7] === o.orgid)
    const who = (title: RegExp): DemoMember | undefined => byId.get(Number(here.find(r => title.test(String(r[1])))?.[0]))
    const boss = who(/^Commander$/), money = who(/Finance/), people = who(/^Personnel/)
    if (!boss || !money || !people) continue
    const rest = [...new Set(here.map(r => Number(r[0])))].map(id => byId.get(id)!).filter(m => ![boss, money, people].includes(m) && m.rank !== 'SM').sort((a, b) => standing(b) - standing(a))
    const seat = (name: string, sitting: readonly DemoMember[]): void => sitting.forEach((m, i) => committeeRows.push([m.capid, name, i === 0 ? 1 : 0, o.orgid, rel(-Math.min(150, m.joinedDays - 10))]))
    seat('Finance Committee', [boss, money, ...rest.slice(0, o.scope === 'WING' ? 3 : 1)])
    if (o.unit !== '102') seat('Awards Review Board', [people, ...[...rest, money].slice(0, 2)])
    if (o.scope === 'UNIT') seat('Unit Membership Board', rest.slice(0, 3))
    seat('Promotion Review Board (Senior)', [money, people, ...rest.slice(0, 2)].filter(m => m.rank !== 'SM').sort((a, b) => standing(b) - standing(a)))
  }
  volURows.push([`${wingCV.first} ${wingCV.last}`, wingCV.capid, REGION, WING, '001', 'Instructor', 'Volunteer University', 'Level 4', ])
  volURows.push([`${wingCC.first} ${wingCC.last}`, wingCC.capid, REGION, WING, '001', 'Senior Instructor', 'Volunteer University', 'Level 5', ])

  // --- org statistics: four month-end TOTAL snapshots per org ---
  const statOrgs = [O.wing, ...O.squadrons]
  for (let k = 1; k <= 4; k++) {
    const monthEnd = new Date(Date.UTC(
      reference.getUTCFullYear(),
      reference.getUTCMonth() - k + 1,
      0,
    ))
    for (const orgid of statOrgs) {
      const o = orgOf.get(orgid)
      const inOrg = members.filter(m => m.orgid === orgid)
      const cadetsHere = inOrg.filter(m => m.type === 'CADET').length
      const seniorsHere = inOrg.length - cadetsHere
      orgStatRows.push([orgid, REGION, WING, o?.unit ?? '', 'CADET', 'TOTAL', Math.max(0, cadetsHere - (k % 2)), fmt(monthEnd)])
      orgStatRows.push([orgid, REGION, WING, o?.unit ?? '', 'SENIOR', 'TOTAL', Math.max(0, seniorsHere - (k > 2 ? 1 : 0)), fmt(monthEnd)])
    }
  }

  // --- Member.txt: real upstream header including allowlist-dropped columns
  // (SSN, Gender, ...) with obviously fake filler, proving parse drops them ---
  for (const m of members) {
    memberRows.push([
      m.capid, '000-00-0000', m.last, m.first, '', '', '', rel(-m.dobDays), '', '', '',
      m.orgid, WING, m.unit, m.rank, rel(-m.joinedDays), rel(m.expirationDays), rel(-m.joinedDays),
      'demo', MOD, '', m.type, rel(-m.rankDateDays), REGION, 'ACTIVE', '', '', '', '',
    ])
  }

  // --- assemble the zip ---
  const files = new Map<string, string>()
  const rowCounts: Record<string, number> = {}
  const put = (name: string, header: readonly string[], rows: readonly (readonly Cell[])[]): void => {
    files.set(name, csvFile(header, rows))
    rowCounts[name] = rows.length
  }

  put('Member.txt', ['CAPID', 'SSN', 'NameLast', 'NameFirst', 'NameMiddle', 'NameSuffix', 'Gender', 'DOB', 'Profession', 'EducationLevel', 'Citizen', 'ORGID', 'Wing', 'Unit', 'Rank', 'Joined', 'Expiration', 'OrgJoined', 'UsrID', 'DateMod', 'LSCode', 'Type', 'RankDate', 'Region', 'MbrStatus', 'PicStatus', 'PicDate', 'CdtWaiver', 'Ethnicity'], memberRows)
  put('Organization.txt', ['ORGID', 'Region', 'Wing', 'Unit', 'NextLevel', 'Name', 'Type', 'DateChartered', 'Status', 'Scope', 'UsrID', 'DateMod', 'FirstUsr', 'DateCreated', 'DateReceived', 'OrgNotes'], orgRows)
  put('MbrContact.txt', ['CAPID', 'Type', 'Priority', 'Contact', 'UsrID', 'DateMod', 'DoNotContact', 'ContactName'], mbrContactRows)
  put('DutyPosition.txt', ['CAPID', 'Duty', 'FunctArea', 'Lvl', 'Asst', 'UsrID', 'DateMod', 'ORGID'], dutyRows)
  put('CadetDutyPositions.txt', ['CAPID', 'Duty', 'FunctArea', 'Lvl', 'Asst', 'UsrID', 'DateMod', 'ORGID'], cadetDutyRows)
  put('MbrAchievements.txt', ['CAPID', 'AchvID', 'Status', 'OriginallyAccomplished', 'Completed', 'Expiration', 'AuthByCAPID', 'AuthReason', 'AuthDate', 'Source', 'RecID', 'FirstUsr', 'DateCreated', 'UsrID', 'DateMod', 'ORGID'], mbrAchvRows)
  put('MbrTasks.txt', ['CAPID', 'TaskID', 'ID', 'Status', 'OriginallyAccomplished', 'Completed', 'Expiration', 'AuthByCAPID', 'AuthReason', 'AuthDate', 'Source', 'RecID', 'FirstUsr', 'DateCreated', 'UsrID', 'DateMod', 'EvalCAPID', 'MissionID', 'CertID', 'CheckPilot', 'ORGID', 'AircraftType'], mbrTaskRows)
  put('CadetAchv.txt', ['CAPID', 'CadetAchvID', 'PhyFitTest', 'LeadLabDateP', 'LeadLabScore', 'AEDateP', 'AEScore', 'AEMod', 'AETest', 'MoralLDateP', 'ActivePart', 'OtherReq', 'SDAReport', 'UsrID', 'DateMod', 'FirstUsr', 'DateCreated', 'DrillDate', 'DrillScore', 'LeadCurr', 'CadetOath', 'AEBookValue', 'MileRun', 'ShuttleRun', 'SitAndReach', 'PushUps', 'CurlUps', 'HFZID', 'StaffServiceDate', 'TechnicalWritingAssignment', 'TechnicalWritingAssignmentDate', 'OralPresentationDate', 'SpeechDate', 'LeadershipEssayDate'], cadetAchvRows)
  put('CadetAchvAprs.txt', ['CAPID', 'CadetAchvID', 'Status', 'AprCAPID', 'DspReason', 'AwardNo', 'JROTCWaiver', 'UsrID', 'DateMod', 'FirstUsr', 'DateCreated', 'PrintedCert'], cadetAprsRows)
  put('CadetAchvFullReport.txt', ['CAPID', 'AchvName', 'AprDate', 'PhyFitTest', 'LeadLabDateP', 'LeadLabScore'], cadetFullRows)
  put('CadetActivities.txt', ['CAPID', 'Type', 'Location', 'Completed', 'UsrID', 'DateMod'], cadetActivityRows)
  put('CadetHFZInformation.txt', ['HFZID', 'CAPID', 'DateTaken', 'ORGID', 'IsPassed', 'WeatherWaiver', 'PacerRun', 'PacerRunWaiver', 'PacerRunPassed', 'MileRun', 'MileRunWaiver', 'MileRunPassed', 'CurlUp', 'CurlUpWaiver', 'CurlUpPassed', 'PushUp', 'PushUpWaiver', 'PushUpPassed', 'SitAndReach', 'SitAndReachWaiver', 'SitAndReachPassed'], hfzRows)
  put('CadetRank.txt', ['CAPID', 'Rank', 'RankDate', 'Waiver', 'UsrID', 'DateMod', 'FirstUsr', 'DateCreated'], cadetRankRows)
  put('CadetPhase.txt', ['CAPID', 'Type', 'Completed', 'UsrID', 'DateMod'], cadetPhaseRows)
  put('CadetAwards.txt', ['CAPID', 'Award', 'AwardNo', 'Completed', 'UsrID', 'DateMod'], cadetAwardRows)
  put('SeniorLevel.txt', ['CAPID', 'Lvl', 'Completed', 'UsrID', 'DateMod', 'FirstUsr', 'DateCreated', 'RecID'], seniorLevelRows)
  put('SeniorAwards.txt', ['CAPID', 'Award', 'AwardNo', 'Completed', 'UsrID', 'DateMod'], seniorAwardRows)
  put('SpecTrack.txt', ['CAPID', 'Track', 'TrackLevel', 'HowComplete', 'Completed', 'UsrID', 'DateMod'], specTrackRows)
  put('Training.txt', ['CAPID', 'TypeCrs', 'HowComplete', 'CrsID', 'Completed', 'UsrID', 'DateMod'], trainingRows)
  put('OFlight.txt', ['CAPID', 'Wing', 'Unit', 'Amount', 'Syllabus', 'Type', 'FltDate', 'TransDate', 'FltRlsNum', 'AcftTailNum', 'FltTime', 'LstUsr', 'LstDateMod', 'Comments'], oFlightRows)
  put('MbrCommittee.txt', ['CAPID', 'Committee', 'Chair', 'ORGID', 'DateAssigned'], committeeRows)
  put('ORGStatistics.txt', ['ORGID', 'Region', 'Wing', 'Unit', 'MbrType', 'CntType', 'Quantity', 'CntDate'], orgStatRows)
  put('Commanders.txt', ['ORGID', 'Region', 'Wing', 'Unit', 'CAPID', 'DateAsg', 'UsrID', 'DateMod', 'NameLast', 'NameFirst', 'NameMiddle', 'NameSuffix', 'Rank'], commanderRows)
  put('OrgContact.txt', ['ORGID', 'Wing', 'Unit', 'Type', 'Priority', 'Contact', 'UsrID', 'DateMod'], orgContactRows)
  put('PL_MemberPathCredit.txt', ['MemberPathCreditID', 'PathID', 'CAPID', 'StatusID', 'Completed', 'Expiration', 'ExtraCreditEarned'], pathCreditRows)
  put('PL_MemberTaskCredit.txt', ['MemberTaskCreditID', 'TaskID', 'CAPID', 'StatusID', 'Completed', 'Expiration', 'Comments', 'AdditionalOptions'], taskCreditRows)
  put('PL_VolUInstructors.txt', ['FullName', 'CAPID', 'Region', 'Wing', 'Unit', 'InstructorType', 'Category', 'PathName'], volURows)

  put('OrgAddresses.txt', ['ORGID', 'Wing', 'Unit', 'Type', 'Priority', 'Addr1', 'Addr2', 'City', 'State', 'Zip', 'Latitude', 'Longitude', 'UsrID', 'DateMod'], orgAddressRows)
  put('SafetyBriefingsMonthly.txt', ['CAPID', 'BriefingID', 'OtherBriefings', 'DateCompleted', 'ExpirationDate', 'FirstUsr', 'DateCreated', 'UsrID', 'DateMod', 'Title', 'ORGID'], safetyRows)

  // Real catalogue/config tables, verbatim.
  for (const [name, text] of Object.entries(CONFIG_TABLE_TEXT)) files.set(name, text)

  files.set('DownLoadDate.txt', `DownLoadDate\r\n"${rel(0)} 3:00:00 AM"\r\n`)
  files.set(
    DEMO_README_ENTRY,
    'Synthetic Readiness Hub demo dataset. Every member is fake (CAPIDs 900000+, example.org contacts). This entry is unregistered on purpose: ingest must skip it.\r\n',
  )

  const zip = new AdmZip()
  for (const [name, text] of files) zip.addFile(name, Buffer.from(text, 'utf8'))

  return {
    zip: zip.toBuffer(),
    seed,
    fileNames: [...files.keys()].sort(),
    rowCounts,
    memberCount: members.length,
    cadetCount: cadets.length,
    mitchellEdgeCapid: mitchellEdge.capid,
    groundTeamOrgid,
    skillsEvaluatorCapid: gtl.capid,
    unassignedCapid: unassigned.capid,
    doNotContactCapid: doNotContact.capid,
  }
}

export function generateDemoZip(seed: number = DEMO_SEED_DEFAULT, asOf: Date = DEMO_REFERENCE_DATE): Buffer {
  return generateDemo(seed, asOf).zip
}
