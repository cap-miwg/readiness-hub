import { describe, expect, it } from 'vitest'
import { buildCommittees, buildStaffChart, layoutFor, type StaffDuty } from '../src/domain/staffChart.js'
import type { StaffChart, StaffPost } from '../src/shared/staffContracts.js'

let n = 900000
const duty = (title: string, area: string | null = null, over: Partial<StaffDuty> = {}): StaffDuty => ({ capid: ++n, name: `Person ${n}`, grade: 'Capt', asst: false, duty: title, area, cadet: false, ...over })
const cadet = (title: string) => duty(title, null, { cadet: true, grade: 'C/SSgt' })
const posts = (c: StaffChart): StaffPost[] => [c.commander, ...c.command, ...c.sections.flatMap(s => [...s.leads, ...s.offices.flatMap(o => [o.lead, ...o.posts])])]
const WING = { type: 'WING', wing: 'XX', hasCadets: false }, MI = { type: 'WING', wing: 'MI', hasCadets: false }
const SQ = { type: 'COMPOSITE', wing: 'XX', hasCadets: true }
const holders = (c: StaffChart, title: string) => posts(c).filter(p => p.title === title).flatMap(p => p.people.map(x => x.name))

/** Every senior title in use across one real wing, with its functional area. */
const TITLES: [string, string][] = ([
  ['EX', 'Commander|Deputy Commander|Deputy Commander for Seniors|Deputy Commander for Cadets|Chief of Staff|Senior Enlisted Leader|NCO Advisor|Group NCO|Squadron NCO|Advisor to the Commander|Government Relations Advisor|Health Services Officer|Historian'],
  ['AE', 'Director of Aerospace Education|Aerospace Education Officer|Internal Aerospace Education Officer|External Aerospace Education Officer|Cyber Education Officer'],
  ['CP', 'Director of Cadet Programs|Cadet Programs Officer|Cadet Programs Development Officer|Activities Officer|Fitness Officer|Squadron Leadership Officer|Drug Demand Reduction Officer|Cadet Advisory Council Senior Advisor|Encampment Commander|Encampment Commandant for Cadets'],
  ['DC', 'Director of Communications|Communications Officer |Communications Training Officer'], ['DO', 'Director of Operations|Operations Officer|Alerting Officer|CIS Officer|Homeland Security Officer|Small Unmanned Aerial Systems Officer|Standardization/Evaluation Officer'],
  ['DOC', 'Counterdrug Officer'], ['DOS', 'Director of Emergency Services|Emergency Services Officer|Emergency Services Training Officer|Search and Rescue Officer|Disaster Preparedness Officer'],
  ['DP', 'Director of Administration|Administrative Officer|Personnel Officer'], ['FM', 'Director of Finance|Finance Officer'], ['GC', 'Legal Officer'], ['HC', 'Chaplain|Character Development Instructor'], ['IG', 'Inspector General'],
  ['IT', 'Director of IT|Information Technologies Officer|Web Security Administrator'], ['LG', 'Director of Logistics|Logistics Officer|Supply Officer|Transportation Officer|Maintenance Officer'], ['PA', 'Public Affairs Officer|Director of Recruiting|Recruiting Officer'],
  ['PD', 'Director of Education and Training|Education and Training Officer|Testing Officer'], ['SE', 'Director of Safety|Safety Officer'], ['MR', 'Retention Officer|Director of Retention'], ['XP', 'Plans and Programs Officer'],
] as [string, string][]).flatMap(([a, l]) => l.split('|').map((t): [string, string] => [t, a]))

describe('who is the commander', () => {
  it('is only the person who holds that exact title', () => {
    const boss = duty('Commander', 'EX'), camp = duty('Encampment Commander', 'CP')
    const c = buildStaffChart(MI, [camp, boss, duty('Deputy Commander', 'EX')])
    expect(c.commander.people.map(p => p.capid)).toEqual([boss.capid])
    const programs = c.sections.flatMap(s => s.offices).find(o => o.key === 'cadetprograms')!
    expect(programs.posts.find(p => p.title === 'Encampment Commander')?.people[0]?.capid).toBe(camp.capid)
  })
  it('a wing shows no cadet commander, only its cadet advisory council', () => {
    const c = buildStaffChart(MI, [duty('Commander', 'EX'), cadet('Cadet WCAC Representative'), cadet('Cadet WCAC Chair'), cadet('Cadet WCAC Vice Chair')])
    expect(posts(c).some(p => p.title === 'Cadet Commander')).toBe(false)
    const cadets = c.sections.find(s => s.key === 'cadets')!
    expect(cadets.name).toBe('Cadets')
    expect(cadets.offices[0]!.lead.title).toBe('Cadet WCAC Chair')
    expect(cadets.offices[0]!.posts.map(p => p.title)).toEqual(['Cadet WCAC Vice Chair', 'Cadet WCAC Representative'])
  })
})

describe('every position appears once', () => {
  const kinds = ['WING', 'GROUP', 'COMPOSITE', 'CADET', 'SENIOR', 'FLIGHT', 'REGION', '']
  it.each([...kinds.map(type => ({ type, wing: 'XX', hasCadets: true })), MI])('in a $type unit in $wing', unit => {
    const held = [...TITLES.flatMap(([t, a]) => [duty(t, a), duty(t, a, { asst: true })]), duty('Keeper of the Goat', 'ZZ'), duty('New Radio Job', 'DC'), ...['Cadet Commander', 'Cadet First Sergeant', 'Cadet Element Leader', 'Cadet Supply NCO', 'Cadet GCAC Representative', 'Cadet Deputy Commander for Support'].map(cadet)]
    const shown = posts(buildStaffChart(unit, held)).flatMap(p => p.people.map(x => x.capid))
    expect(shown.length).toBe(held.length)
    expect(new Set(shown)).toEqual(new Set(held.map(d => d.capid)))
  })
  it('shows one person in every job they hold', () => {
    const me = { capid: 900001, name: 'Busy Person' }
    const c = buildStaffChart(SQ, [duty('Safety Officer', 'SE', me), duty('Testing Officer', 'PD', me), duty('Finance Officer', 'FM', { ...me, asst: true })])
    expect(posts(c).filter(p => p.people.some(x => x.capid === me.capid)).map(p => p.title).sort()).toEqual(['Finance Officer', 'Safety Officer', 'Testing Officer'])
    expect(c.counts).toMatchObject({ people: 1, jobs: 3 })
  })
  it('puts an unknown title with its functional area', () => {
    const c = buildStaffChart(WING, [duty('New Radio Job', 'DC'), duty('Keeper of the Goat', 'ZZ')])
    expect(c.sections.flatMap(s => s.offices).find(o => o.key === 'comms')!.posts.map(p => p.title)).toEqual(['New Radio Job'])
    expect(c.sections.find(s => s.key === 'other')!.offices.map(o => o.name)).toEqual(['Keeper of the Goat'])
  })
})

describe('layout', () => {
  it('gives Michigan’s two deputies their halves of the staff, and leaves other wings as the regulation draws them', () => {
    const held = [duty('Deputy Commander', 'EX', { name: 'Ops' }), duty('Deputy Commander', 'EX', { name: 'Sup', asst: true }), duty('Director of Operations', 'DO')]
    const mi = buildStaffChart(MI, held)
    expect(mi.sections.find(s => s.key === 'operations')!.leads[0]).toMatchObject({ title: 'Deputy Commander for Operations', people: [{ name: 'Ops', asst: false }] })
    expect(mi.sections.find(s => s.key === 'support')!.leads[0]!.people[0]).toMatchObject({ name: 'Sup', asst: false })
    const other = buildStaffChart(WING, held)
    expect(other.command.find(p => p.title === 'Deputy Commander')!.people.map(p => [p.name, p.asst])).toEqual([['Ops', false], ['Sup', true]])
  })
  it('keeps internal and external aerospace apart from the director', () => {
    const c = buildStaffChart(WING, [duty('Director of Aerospace Education', 'AE', { name: 'D' }), duty('Internal Aerospace Education Officer', 'AE', { name: 'I' })])
    expect(holders(c, 'Director of Aerospace Education')).toEqual(['D'])
    expect(holders(c, 'Internal Aerospace Education Officer')).toEqual(['I'])
  })
  it('lets the principal lead, even when an assistant holds the higher title', () => {
    const c = buildStaffChart(WING, [duty('Director of Recruiting', 'PA', { asst: true }), duty('Recruiting Officer', 'PA')])
    expect(c.sections.flatMap(s => s.offices).find(o => o.key === 'recruiting')!.lead.title).toBe('Recruiting Officer')
  })
})

describe('open positions', () => {
  it('counts only what the regulation’s figure shows for that kind of unit', () => {
    const empty = buildStaffChart(SQ, [])
    const open = posts(empty).filter(p => p.open).map(p => p.title)
    expect(open).toContain('Commander'); expect(open).toContain('Safety Officer'); expect(open).toContain('Cadet Commander')
    for (const t of ['Testing Officer', 'Historian', 'Legal Officer', 'Retention Officer']) expect(open).not.toContain(t)
    expect(posts(buildStaffChart(WING, [])).filter(p => p.open).map(p => p.title)).toEqual(expect.arrayContaining(['Legal Officer', 'Director of Safety', 'Chaplain', 'Director of Logistics']))
    expect(empty.counts.open).toBe(open.length)
  })
  it('an assistant alone leaves the position open, and shows', () => {
    const c = buildStaffChart(SQ, [duty('Safety Officer', 'SE', { asst: true })])
    expect(posts(c).find(p => p.title === 'Safety Officer')).toMatchObject({ open: true, people: [{ asst: true }] })
  })
  it('a Squadron NCO fills the NCO advisor position', () => {
    expect(posts(buildStaffChart(SQ, [duty('Squadron NCO', 'EX')])).filter(p => /NCO/.test(p.title)).map(p => p.open)).toEqual([false])
  })
  it('a flight owes no particular positions', () => {
    expect(layoutFor({ type: 'FLIGHT', wing: 'XX', hasCadets: true }).standard).toEqual({ offices: [], titles: [] })
    expect(posts(buildStaffChart({ type: 'FLIGHT', wing: 'XX', hasCadets: true }, [])).filter(p => p.open).map(p => p.title)).toEqual(['Commander'])
  })
})

describe('committees and boards', () => {
  const seat = (committee: string, chair = false) => ({ capid: ++n, name: `Person ${n}`, grade: 'Maj', asst: false, committee, chair })
  it('groups members under each, with the chair apart', () => {
    const { committees } = buildCommittees('COMPOSITE', [seat('Unit Membership Board'), seat('Finance Committee'), seat('Finance Committee', true), seat('Picnic Committee')])
    expect(committees.map(c => [c.name, c.chair.length, c.members.length])).toEqual([['Finance Committee', 1, 1], ['Unit Membership Board', 0, 1], ['Picnic Committee', 0, 1]])
  })
  it('names what a regulation asks for and eServices doesn’t list', () => {
    const missing = (type: string, ...have: string[]) => buildCommittees(type, have.map(c => seat(c))).missingCommittees
    expect(missing('COMPOSITE')).toEqual(['Finance Committee', 'Awards Review Board', 'Unit Membership Board', 'Promotion Review Board (Senior)'])
    expect(missing('FLIGHT')).not.toContain('Awards Review Board')
    expect(missing('WING', 'Finance Committee', 'Promotion Review Board (Senior)')).toEqual(['Awards Review Board'])
    expect(missing('CADET', 'Finance Committee', 'Awards Review Board', 'Unit Membership Board', 'Promotion Review Board (Senior)')).toEqual([])
  })
})
