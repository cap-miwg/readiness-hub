import { describe, expect, it } from 'vitest'
import {
  buildDataset,
  type DatasetInput,
  type DutyPositionRow,
  type MemberRow,
  type OrganizationRow,
} from '../src/domain/dataset.js'
import type { OrgChartNode } from '../src/domain/computedTypes.js'

// config.ts validates env at import time; satisfy it before loading compute.
process.env.SESSION_SECRET ??= 'vitest-only-session-secret-0123456789'
const { buildOrgChart } = await import('../src/domain/compute.js')

// --- Minimal factories (mirrors of the compute.test.ts helpers) ---

function member(capid: number, orgid: number, over: Partial<MemberRow> = {}): MemberRow {
  return {
    capid,
    nameLast: `L${capid}`,
    nameFirst: `F${capid}`,
    nameMiddle: null,
    nameSuffix: null,
    dob: null,
    orgid,
    wing: 'MI',
    unit: '001',
    rank: 'Capt',
    joined: null,
    expiration: null,
    orgJoined: null,
    dateMod: null,
    type: 'SENIOR',
    rankDate: null,
    region: 'GLR',
    mbrStatus: 'ACTIVE',
    ...over,
  }
}

function org(orgid: number, over: Partial<OrganizationRow> = {}): OrganizationRow {
  return {
    orgid,
    region: 'GLR',
    wing: 'MI',
    unit: String(orgid),
    nextLevel: null,
    name: `Unit ${orgid}`,
    type: 'COMPOSITE SQUADRON',
    dateChartered: null,
    status: 'ACTIVE',
    scope: 'UNIT',
    ...over,
  }
}

function duty(
  capid: number,
  orgid: number,
  dutyName: string,
  over: Partial<DutyPositionRow> = {},
): DutyPositionRow {
  return { capid, duty: dutyName, functArea: null, lvl: null, asst: false, dateMod: null, orgid, ...over }
}

function emptyInput(): DatasetInput {
  return {
    members: [],
    organizations: [],
    mbrContact: [],
    dutyPositions: [],
    cadetDutyPositions: [],
    mbrAchievements: [],
    mbrTasks: [],
    cadetAchv: [],
    cadetAchvAprs: [],
    cadetAchvFullReport: [],
    cadetActivities: [],
    cadetHfz: [],
    cadetRank: [],
    cadetPhase: [],
    cadetAwards: [],
    seniorLevel: [],
    seniorAwards: [],
    specTrack: [],
    training: [],
    oFlight: [],
    mbrCommittee: [],
    orgStatistics: [],
    plPaths: [],
    plGroups: [],
    plTasks: [],
    plTaskGroupAssignments: [],
    plMemberPathCredit: [],
    plMemberTaskCredit: [],
    plVolUInstructors: [],
    achievements: [],
    tasks: [],
    achvStepTasks: [],
    achvStepAchv: [],
    cdtAchvEnum: [],
  }
}

/** Build a chart for one org from a prepared input, at that org's self scope. */
function chartFor(input: DatasetInput, orgid: number): OrgChartNode {
  const dataset = buildDataset(input)
  const target = dataset.orgByOrgid.get(orgid) as OrganizationRow
  return buildOrgChart(dataset, target, new Set([orgid]), dataset.membersByOrgid.get(orgid) ?? [])
}

const childIds = (n: OrgChartNode | undefined): string[] => (n?.children ?? []).map(c => c.id)
const kid = (n: OrgChartNode | undefined, id: string): OrgChartNode | undefined =>
  (n?.children ?? []).find(c => c.id === id)
const capids = (n: OrgChartNode | undefined): number[] => (n?.members ?? []).map(m => m.capid as number)

describe('buildOrgChart: wing', () => {
  // Wing 1 with a group 100 -> squadron 200; a full duty roster on the wing.
  function wingInput(): DatasetInput {
    const input = emptyInput()
    input.organizations = [
      org(1, { type: 'WING', name: 'Test Wing', scope: 'WING' }),
      org(100, { type: 'GROUP', name: 'First Group', nextLevel: 1 }),
      org(200, { type: 'COMPOSITE SQUADRON', name: 'Alpha Squadron', nextLevel: 100 }),
    ]
    input.members = [
      member(9, 1, { nameLast: 'Cmdr' }),
      member(10, 1, { nameLast: 'Chief' }),
      member(12, 1, { nameLast: 'Bravo' }),
      member(13, 1, { nameLast: 'Charlie' }),
      member(14, 1, { nameLast: 'Sel' }),
      member(15, 1, { nameLast: 'Nco' }),
      member(16, 1, { nameLast: 'Suas' }),
      member(17, 1, { nameLast: 'Test' }),
      member(18, 1, { nameLast: 'AeIn' }),
      member(19, 1, { nameLast: 'Dev' }),
      member(20, 1, { nameLast: 'Home' }),
      member(21, 1, { nameLast: 'Adv' }),
      member(22, 1, { nameLast: 'Gov' }),
      member(30, 100, { nameLast: 'GroupCmdr' }),
      member(40, 200, { nameLast: 'SqCmdr' }),
    ]
    input.dutyPositions.push(
      duty(9, 1, 'COMMANDER'),
      duty(10, 1, 'CHIEF OF STAFF'),
      duty(12, 1, 'DEPUTY COMMANDER'),
      duty(13, 1, 'DEPUTY COMMANDER', { asst: true }),
      duty(14, 1, 'SENIOR ENLISTED LEADER'),
      duty(15, 1, 'NCO ADVISOR'),
      duty(16, 1, 'SMALL UNMANNED AERIAL SYSTEMS OFFICER'),
      duty(17, 1, 'TESTING OFFICER'),
      duty(18, 1, 'INTERNAL AEROSPACE EDUCATION OFFICER'),
      duty(19, 1, 'DIRECTOR OF DEVELOPMENT'),
      duty(20, 1, 'HOMELAND SECURITY OFFICER'),
      duty(21, 1, 'ADVISOR TO THE COMMANDER'),
      duty(22, 1, 'GOVERNMENT RELATIONS ADVISOR'),
      duty(30, 100, 'COMMANDER'),
      duty(40, 200, 'COMMANDER'),
    )
    return input
  }

  it('lays out the wing branch: chief of staff, senior enlisted, and both deputies', () => {
    const chart = chartFor(wingInput(), 1)
    expect(chart.id).toBe('commander')
    expect(capids(chart)).toEqual([9])

    // Top-level left-to-right: group commander(s), Commander's Staff, then the
    // wing branch (chief_staff, senior_enlisted, deputy_ops, deputy_support).
    expect(chart.children.map(c => c.id)).toEqual([
      'group_cmdr_100',
      'commander_staff',
      'chief_staff',
      'senior_enlisted',
      'deputy_ops',
      'deputy_support',
    ])
  })

  it('parents the Chief of Staff staff in the fixed v1 order with Development appended', () => {
    const chart = chartFor(wingInput(), 1)
    const chief = kid(chart, 'chief_staff')
    expect(childIds(chief)).toEqual([
      'admin',
      'personnel',
      'plans',
      'historian',
      'health',
      'it',
      'log',
      'pa',
      'recruiting',
      'chaplain',
      'finance',
      'dev',
    ])
    // Nested: IT -> Web Security; Logistics -> Supply/Transportation/Maintenance/Communications.
    expect(childIds(kid(chief, 'it'))).toEqual(['websec'])
    expect(childIds(kid(chief, 'log'))).toEqual(['supply', 'transport', 'maint', 'comm'])
    // Development resolves at the wing.
    expect(capids(kid(chief, 'dev'))).toEqual([19])
  })

  it('gives the Senior Enlisted Leader an NCO Advisor child at the wing', () => {
    const chart = chartFor(wingInput(), 1)
    const sel = kid(chart, 'senior_enlisted')
    expect(capids(sel)).toEqual([14])
    expect(childIds(sel)).toEqual(['nco'])
    expect(capids(kid(sel, 'nco'))).toEqual([15])
  })

  it('routes the assistant Deputy Commander to Support and the principal to Operations', () => {
    const chart = chartFor(wingInput(), 1)
    const ops = kid(chart, 'deputy_ops')
    const sup = kid(chart, 'deputy_support')
    expect(capids(ops)).toEqual([12])
    expect(capids(sup)).toEqual([13])
    // The assistant marker is stripped once the duty is routed to Support.
    expect(sup?.members[0]?.display).not.toContain('(A)')
    expect(ops?.members[0]?.display).not.toContain('(A)')

    // Operations staff = Operations, Emergency Services, Homeland Security.
    expect(childIds(ops)).toEqual(['ops', 'es', 'homeland'])
    // Support staff = Education and Training, Cadet Programs, Aerospace Education.
    expect(childIds(sup)).toEqual(['pd', 'dcp', 'ae'])
    expect(capids(kid(ops, 'homeland'))).toEqual([20])
  })

  it('adds the wing-only sub-children (sUAS, Testing, AE Internal/External)', () => {
    const chart = chartFor(wingInput(), 1)
    const ops = kid(chart, 'deputy_ops')
    const sup = kid(chart, 'deputy_support')
    // sUAS under Operations.
    expect(childIds(kid(ops, 'ops'))).toEqual(['staneval', 'alerting', 'suas'])
    expect(capids(kid(kid(ops, 'ops'), 'suas'))).toEqual([16])
    // Testing under Education and Training.
    expect(childIds(kid(sup, 'pd'))).toEqual(['test'])
    expect(capids(kid(kid(sup, 'pd'), 'test'))).toEqual([17])
    // AE Internal/External under Aerospace Education.
    expect(childIds(kid(sup, 'ae'))).toEqual(['ae_internal', 'ae_external'])
    expect(capids(kid(kid(sup, 'ae'), 'ae_internal'))).toEqual([18])
  })

  it('renders Commander\'s Staff as a header-only grouping node with the advisors', () => {
    const chart = chartFor(wingInput(), 1)
    const cs = kid(chart, 'commander_staff')
    expect(cs?.type).toBe('grouping')
    expect(cs?.members).toHaveLength(0)
    // Wing direct staff is Legal/Safety/IG; then the two commander advisors.
    expect(childIds(cs)).toEqual(['legal', 'safety', 'ig', 'advisor', 'gov_relations'])
    expect(capids(kid(cs, 'advisor'))).toEqual([21])
    expect(capids(kid(cs, 'gov_relations'))).toEqual([22])
  })

  it('builds per-group command nodes with squadron commander children', () => {
    const chart = chartFor(wingInput(), 1)
    const group = kid(chart, 'group_cmdr_100')
    expect(group).toBeDefined()
    expect(capids(group)).toEqual([30])
    // The group carries its own command chain plus a squadron_cmdr_ node.
    const sq = kid(group, 'squadron_cmdr_200')
    expect(sq).toBeDefined()
    expect(capids(sq)).toEqual([40])
  })

  it('carries the combined deputy staff under a filled DC for Seniors', () => {
    const input = wingInput()
    input.members.push(member(23, 1, { nameLast: 'Dcs' }))
    input.dutyPositions.push(duty(23, 1, 'DEPUTY COMMANDER FOR SENIORS'))
    const chart = chartFor(input, 1)
    const cds = kid(chart, 'cds')
    expect(cds).toBeDefined()
    expect(capids(cds)).toEqual([23])
    // Combined = support staff then ops staff (v1 order).
    expect(childIds(cds)).toEqual(['pd', 'dcp', 'ae', 'ops', 'es', 'homeland'])
    // Ops and Support deputies still render in parallel.
    expect(kid(chart, 'deputy_ops')).toBeDefined()
    expect(kid(chart, 'deputy_support')).toBeDefined()
  })

  it('builds squadron command nodes when the chart is built for a group', () => {
    const chart = chartFor(wingInput(), 100)
    const sq = kid(chart, 'squadron_cmdr_200')
    expect(sq).toBeDefined()
    expect(capids(sq)).toEqual([40])
    // Group has no group_cmdr_ node of its own.
    expect(chart.children.some(c => c.id.startsWith('group_cmdr_'))).toBe(false)
  })
})

describe('buildOrgChart: composite squadron', () => {
  it('nests senior staff under DC for Seniors and the cadet chain under DC for Cadets', () => {
    const input = emptyInput()
    input.organizations = [org(500, { type: 'COMPOSITE SQUADRON' })]
    input.members = [
      member(50, 500, { nameLast: 'Cmdr' }),
      member(51, 500, { nameLast: 'Dcs' }),
      member(52, 500, { nameLast: 'Dcc' }),
      member(53, 500, { nameLast: 'Ops' }),
      member(54, 500, { nameLast: 'Lead' }),
      member(55, 500, { type: 'CADET', rank: 'C/Capt', nameLast: 'CCmdr' }),
      member(56, 500, { nameLast: 'Loose', type: 'LIFE' }),
    ]
    input.dutyPositions.push(
      duty(50, 500, 'COMMANDER'),
      duty(51, 500, 'DEPUTY COMMANDER FOR SENIORS'),
      duty(52, 500, 'DEPUTY COMMANDER FOR CADETS'),
      duty(53, 500, 'OPERATIONS OFFICER'),
      duty(54, 500, 'LEADERSHIP OFFICER'),
    )
    input.cadetDutyPositions.push(duty(55, 500, 'CADET COMMANDER'))

    const chart = chartFor(input, 500)
    const byId = new Map(chart.children.map(c => [c.id, c] as const))

    // Senior staff nests under DC for Seniors (not at the root).
    const cds = byId.get('cds')
    expect(cds).toBeDefined()
    expect(capids(cds)).toEqual([51])
    expect(kid(cds, 'ops')).toBeDefined()
    expect(byId.has('ops')).toBe(false)

    // Additional Members nests under the deputy, not at the top level.
    expect(kid(cds, 'additional_members')).toBeDefined()
    expect(byId.has('additional_members')).toBe(false)

    // Cadet chain nests under DC for Cadets, alongside the cadet-support staff.
    const cdc = byId.get('cdc')
    expect(cdc).toBeDefined()
    expect(kid(cdc, 'lead')).toBeDefined()
    const ccmdr = kid(cdc, 'ccmdr')
    expect(ccmdr).toBeDefined()
    expect(capids(ccmdr)).toEqual([55])
  })

  it('falls back to the Deputy Commander, then the root, when no DC for Seniors', () => {
    const input = emptyInput()
    input.organizations = [org(510, { type: 'COMPOSITE SQUADRON' })]
    input.members = [
      member(60, 510, { nameLast: 'Cmdr' }),
      member(61, 510, { nameLast: 'Dep' }),
      member(62, 510, { nameLast: 'Ops' }),
    ]
    input.dutyPositions.push(
      duty(60, 510, 'COMMANDER'),
      duty(61, 510, 'DEPUTY COMMANDER'),
      duty(62, 510, 'OPERATIONS OFFICER'),
    )
    const chart = chartFor(input, 510)
    const byId = new Map(chart.children.map(c => [c.id, c] as const))
    expect(byId.has('cds')).toBe(false)
    const deputy = byId.get('deputy')
    expect(deputy).toBeDefined()
    expect(capids(deputy)).toEqual([61])
    expect(kid(deputy, 'ops')).toBeDefined()
    expect(byId.has('ops')).toBe(false)
  })
})

describe('buildOrgChart: cadet squadron', () => {
  it('nests the cadet chain under a filled Deputy Commander', () => {
    const input = emptyInput()
    input.organizations = [org(700, { type: 'CADET SQUADRON' })]
    input.members = [
      member(70, 700, { nameLast: 'Cmdr' }),
      member(71, 700, { nameLast: 'Dep' }),
      member(72, 700, { type: 'CADET', rank: 'C/Capt', nameLast: 'CCmdr' }),
    ]
    input.dutyPositions.push(duty(70, 700, 'COMMANDER'), duty(71, 700, 'DEPUTY COMMANDER'))
    input.cadetDutyPositions.push(duty(72, 700, 'CADET COMMANDER'))

    const chart = chartFor(input, 700)
    const byId = new Map(chart.children.map(c => [c.id, c] as const))
    expect(byId.has('cds')).toBe(false)
    const deputy = byId.get('deputy')
    expect(deputy).toBeDefined()
    // Cadet-support staff plus the cadet chain hang off the Deputy Commander.
    expect(kid(deputy, 'lead')).toBeDefined()
    expect(capids(kid(deputy, 'ccmdr'))).toEqual([72])
    // A cadet squadron has no senior staff branch.
    expect(byId.has('ops')).toBe(false)
  })
})

describe('buildOrgChart: sibling order', () => {
  it('keeps duty-position members in duty-file order, not alphabetical', () => {
    const input = emptyInput()
    input.organizations = [org(600, { type: 'SENIOR SQUADRON' })]
    input.members = [
      member(80, 600, { nameLast: 'Zeta' }),
      member(81, 600, { nameLast: 'Alpha' }),
    ]
    // Both hold Operations Officer; 80 (Zeta) is listed before 81 (Alpha).
    input.dutyPositions.push(duty(80, 600, 'OPERATIONS OFFICER'), duty(81, 600, 'OPERATIONS OFFICER'))

    const chart = chartFor(input, 600)
    const byId = new Map(chart.children.map(c => [c.id, c] as const))
    const ops = byId.get('ops')
    expect(ops).toBeDefined()
    // Duty-file order (80 then 81), the opposite of the alphabetical [81, 80].
    expect(capids(ops)).toEqual([80, 81])
    expect(capids(ops)).not.toEqual([81, 80])
  })
})
