/**
 * The staff chart of one unit, laid out as CAPR 30-1 draws it (13 January 2020
 * with ICL 24-07 and 26-12, figures 5 to 13).
 *
 * Three promises, each held by a test:
 *  - Titles match exactly. "Encampment Commander" is not the commander.
 *  - Every position a member holds appears once. One person may fill several
 *    (8.2), so nobody's second job may hide behind the first. A title we don't
 *    know goes with its functional area, or to "Other positions".
 *  - Only this unit's own positions appear.
 */

import type { StaffChart, StaffCommittee, StaffOffice, StaffPerson, StaffPost, StaffSection } from '../shared/staffContracts.js'

export interface StaffDuty extends StaffPerson { duty: string; area: string | null; cadet: boolean }

interface OfficeSpec {
  name: string
  /** CAPWATCH functional areas that land here when the title is unknown. */
  areas?: string[]
  /** Titles that run the office, the higher one first. */
  lead: string[]
  posts?: string[]
}

const OFFICES = {
  ig: { name: 'Inspector General', areas: ['IG'], lead: ['Inspector General'] },
  safety: { name: 'Safety', areas: ['SE'], lead: ['Director of Safety', 'Safety Officer'] },
  legal: { name: 'Legal', areas: ['GC'], lead: ['Legal Officer'] },
  govrel: { name: 'Government Relations', lead: ['Government Relations Advisor'] },
  advisor: { name: 'Advisor to the Commander', lead: ['Advisor to the Commander'] },
  finance: { name: 'Finance', areas: ['FM'], lead: ['Director of Finance', 'Finance Officer'] },
  ops: {
    name: 'Operations', areas: ['DO', 'DOC'], lead: ['Director of Operations', 'Operations Officer'],
    posts: ['Standardization/Evaluation Officer', 'Standardization and Evaluation Officer', 'Small Unmanned Aerial Systems Officer', 'Cadet Flight Training Officer', 'Alerting Officer', 'Counterdrug Officer'],
  },
  es: {
    name: 'Emergency Services', areas: ['DOS'], lead: ['Director of Emergency Services', 'Emergency Services Officer'],
    posts: ['Emergency Services Training Officer', 'Search and Rescue Officer', 'Disaster Preparedness Officer', 'Disaster Relief Officer'],
  },
  homeland: { name: 'Homeland Security', lead: ['Homeland Security Officer'] },
  comms: {
    name: 'Communications', areas: ['DC'], lead: ['Director of Communications', 'Communications Officer'],
    posts: ['Communications Engineering Officer', 'Communications Training Officer', 'Communications Licensing Officer'],
  },
  training: {
    name: 'Education and Training', areas: ['PD'],
    lead: ['Director of Education and Training', 'Director of Professional Development', 'Education and Training Officer', 'Professional Development Officer'], posts: ['Testing Officer'],
  },
  logistics: { name: 'Logistics', areas: ['LG'], lead: ['Director of Logistics', 'Logistics Officer'], posts: ['Supply Officer', 'Transportation Officer', 'Maintenance Officer'] },
  admin: { name: 'Administration', areas: ['DP'], lead: ['Director of Administration', 'Administrative Officer'] },
  personnel: { name: 'Personnel', lead: ['Director of Personnel', 'Personnel Officer'] },
  recruiting: { name: 'Recruiting', lead: ['Director of Recruiting', 'Director of Recruiting and Retention', 'Recruiting Officer', 'Recruiting and Retention Officer', 'Recruiting NCO'] },
  // Commanders may appoint one at any level (ICL 26-12, 8.4.3), so it is never counted as open.
  retention: { name: 'Retention', lead: ['Director of Retention', 'Retention Officer', 'Retention NCO'] },
  plans: { name: 'Plans and Programs', areas: ['XP'], lead: ['Director of Plans and Programs', 'Plans and Programs Officer'] },
  publicaffairs: { name: 'Public Affairs', areas: ['PA'], lead: ['Director of Public Affairs', 'Public Affairs Officer'] },
  it: { name: 'Information Technology', areas: ['IT'], lead: ['Director of IT', 'Information Technologies Officer', 'Information Technology Officer'], posts: ['Web Security Administrator'] },
  chaplain: { name: 'Chaplain', areas: ['HC'], lead: ['Wing Chaplain Corps Coordinator', 'Wing Chaplain', 'Chaplain'], posts: ['Character Development Instructor'] },
  historian: { name: 'Historian', lead: ['Historian'] },
  health: { name: 'Health Services', lead: ['Health Services Officer'] },
  development: { name: 'Development', areas: ['DV'], lead: ['Director of Development'], posts: ['Diversity Officer'] },
  aerospace: {
    name: 'Aerospace Education', areas: ['AE'], lead: ['Director of Aerospace Education', 'Aerospace Education Officer'],
    posts: ['Internal Aerospace Education Officer', 'External Aerospace Education Officer', 'Cyber Education Officer'],
  },
  leadership: { name: 'Leadership', lead: ['Squadron Leadership Officer', 'Leadership Officer'] },
  activities: { name: 'Activities', lead: ['Activities Officer'] },
  fitness: { name: 'Fitness', lead: ['Fitness Officer'] },
  cadetprograms: {
    name: 'Cadet Programs', areas: ['CP'], lead: ['Director of Cadet Programs', 'Cadet Programs Officer'],
    posts: ['Cadet Programs Development Officer', 'Leadership Officer', 'Activities Officer', 'Fitness Officer', 'Drug Demand Reduction Officer', 'Encampment Commander', 'Encampment Commandant for Cadets', 'Cadet Advisory Council Senior Advisor'],
  },
} satisfies Record<string, OfficeSpec>
type OfficeKey = keyof typeof OFFICES

const DEPUTIES = ['Deputy Commander', 'Vice Commander']
const ENLISTED = ['Senior Enlisted Leader', 'Command NCO', 'NCO Advisor', 'Group NCO', 'Squadron NCO']

interface SectionSpec { key: string; name: string; leads?: string[]; offices: OfficeKey[] }
interface Layout {
  command: string[]
  sections: SectionSpec[]
  /** What the figure for this kind of unit shows. "As needed" positions are left out. */
  standard: { offices: OfficeKey[]; titles: string[] }
}

const WING_STANDARD: OfficeKey[] = ['ig', 'safety', 'govrel', 'legal', 'ops', 'comms', 'aerospace', 'training', 'cadetprograms', 'logistics', 'development', 'admin', 'personnel', 'recruiting', 'plans', 'publicaffairs', 'finance', 'it', 'chaplain', 'historian', 'health']

/** Figures 5 and 6. Everyone but the special staff answers through the Chief of Staff. */
const WING: Layout = {
  command: [...DEPUTIES, ...ENLISTED],
  sections: [
    { key: 'staff', name: 'Commander’s staff', offices: ['safety', 'ig', 'legal', 'govrel', 'advisor'] },
    { key: 'chief', name: 'Headquarters staff', leads: ['Chief of Staff'], offices: ['ops', 'es', 'homeland', 'comms', 'aerospace', 'training', 'cadetprograms', 'logistics', 'admin', 'personnel', 'recruiting', 'retention', 'plans', 'publicaffairs', 'finance', 'it', 'chaplain', 'historian', 'health', 'development'] },
  ],
  standard: { offices: WING_STANDARD, titles: ['Deputy Commander', 'Senior Enlisted Leader', 'NCO Advisor', 'Chief of Staff'] },
}

/**
 * Michigan has two deputies, each over part of the staff (its own chart, May
 * 2026). eServices holds the operations deputy as the principal and the support
 * deputy as an assistant; the title they use says which.
 */
const MICHIGAN: Layout = {
  command: ENLISTED,
  sections: [
    { key: 'staff', name: 'Commander’s staff', offices: ['safety', 'finance', 'ig', 'legal', 'govrel', 'advisor'] },
    { key: 'chief', name: 'Headquarters staff', leads: ['Chief of Staff'], offices: ['admin', 'personnel', 'it', 'logistics', 'comms', 'publicaffairs', 'plans', 'recruiting', 'retention', 'chaplain', 'historian', 'health', 'development'] },
    { key: 'operations', name: 'Operations', leads: ['Deputy Commander for Operations'], offices: ['ops', 'es', 'homeland'] },
    { key: 'support', name: 'Support', leads: ['Deputy Commander for Support'], offices: ['training', 'cadetprograms', 'aerospace'] },
  ],
  standard: { offices: WING_STANDARD, titles: ['Senior Enlisted Leader', 'NCO Advisor', 'Chief of Staff', 'Deputy Commander for Operations', 'Deputy Commander for Support'] },
}

/** Figures 7 and 8. */
const GROUP: Layout = {
  command: [...DEPUTIES, ...ENLISTED],
  sections: [
    { key: 'staff', name: 'Commander’s staff', offices: ['safety', 'legal', 'advisor', 'ig', 'govrel'] },
    { key: 'group', name: 'Group staff', leads: ['Chief of Staff'], offices: ['ops', 'es', 'homeland', 'comms', 'aerospace', 'training', 'cadetprograms', 'logistics', 'admin', 'personnel', 'recruiting', 'retention', 'plans', 'publicaffairs', 'finance', 'it', 'chaplain', 'historian', 'health', 'development'] },
  ],
  standard: { offices: ['safety', 'ops', 'comms', 'aerospace', 'training', 'cadetprograms', 'logistics', 'admin', 'personnel', 'recruiting', 'plans', 'publicaffairs', 'finance', 'chaplain', 'it', 'health'], titles: ['Deputy Commander', 'NCO Advisor'] },
}

const UNIT_STAFF: OfficeKey[] = ['safety', 'finance', 'admin', 'personnel', 'publicaffairs', 'recruiting', 'retention', 'it', 'chaplain', 'health', 'historian', 'legal', 'advisor', 'plans', 'development', 'govrel', 'ig']
const UNIT_OPS: OfficeKey[] = ['ops', 'es', 'homeland', 'comms', 'training', 'logistics']
const UNIT_CADETS: OfficeKey[] = ['aerospace', 'leadership', 'activities', 'fitness', 'cadetprograms']
const CADET_LINE = ['Cadet Commander', 'Cadet First Sergeant', 'Cadet Flight Commander', 'Cadet Flight Sergeant', 'Cadet Element Leader', 'Cadet Deputy Commander for Operations', 'Cadet Deputy Commander for Support']

/** Figure 11, and figure 13 for the cadets. */
const COMPOSITE: Layout = {
  command: [...DEPUTIES, ...ENLISTED],
  sections: [
    { key: 'staff', name: 'Commander’s staff', offices: UNIT_STAFF },
    { key: 'seniors', name: 'Operations, training and support', leads: ['Deputy Commander for Seniors'], offices: UNIT_OPS },
    { key: 'cadetprograms', name: 'Cadet programs', leads: ['Deputy Commander for Cadets'], offices: UNIT_CADETS },
  ],
  standard: { offices: ['safety', 'chaplain', 'admin', 'publicaffairs', 'finance', 'ops', 'comms', 'training', 'logistics', 'aerospace', 'leadership', 'fitness'], titles: ['NCO Advisor', 'Deputy Commander for Seniors', 'Deputy Commander for Cadets', ...CADET_LINE] },
}
/** Figures 12 and 13. */
const CADET: Layout = { ...COMPOSITE, standard: { offices: ['safety', 'leadership', 'chaplain', 'activities', 'aerospace', 'admin', 'fitness', 'publicaffairs', 'finance'], titles: ['Deputy Commander', 'NCO Advisor', ...CADET_LINE] } }
/** Figures 9 and 10. */
const SENIOR: Layout = {
  command: [...DEPUTIES, 'Deputy Commander for Seniors', ...ENLISTED],
  sections: [{ key: 'staff', name: 'Commander’s staff', offices: UNIT_STAFF }, { key: 'seniors', name: 'Operations, training and support', offices: [...UNIT_OPS, 'aerospace', 'cadetprograms'] }],
  standard: { offices: ['safety', 'ops', 'comms', 'aerospace', 'training', 'logistics', 'admin', 'personnel', 'recruiting', 'publicaffairs', 'finance', 'historian', 'chaplain', 'it', 'health'], titles: ['Deputy Commander', 'NCO Advisor'] },
}

export function layoutFor(unit: { type: string; wing: string; hasCadets: boolean }): Layout {
  const t = unit.type.toUpperCase()
  if (t.includes('WING')) return unit.wing.toUpperCase() === 'MI' ? MICHIGAN : WING
  if (t.includes('REGION') || t.includes('NATIONAL')) return WING
  if (t.includes('GROUP')) return GROUP
  if (t.includes('COMPOSITE')) return COMPOSITE
  if (t.includes('CADET')) return CADET
  // A flight uses the squadron charts only as a guide (30-1, 7), so none of its positions count as open.
  if (t.includes('FLIGHT')) return { ...(unit.hasCadets ? COMPOSITE : SENIOR), standard: { offices: [], titles: [] } }
  return SENIOR
}

export const titleKey = (t: string) => t.trim().replace(/\s+/g, ' ').toUpperCase()

export function buildStaffChart(unit: { type: string; wing: string; hasCadets: boolean }, held: readonly StaffDuty[]): StaffChart {
  const layout = layoutFor(unit)
  const standard = new Set(layout.standard.titles.map(titleKey))
  const twoDeputies = layout === MICHIGAN

  // One bucket per title, so each position is taken from here exactly once.
  const buckets = new Map<string, { title: string; area: string | null; cadet: boolean; people: StaffPerson[] }>()
  for (const d of held) {
    let title = d.duty.trim().replace(/\s+/g, ' ')
    let asst = d.asst
    if (twoDeputies && !d.cadet && titleKey(title) === 'DEPUTY COMMANDER') { title = `Deputy Commander for ${asst ? 'Support' : 'Operations'}`; asst = false }
    const key = `${d.cadet ? 'C' : 'S'}:${titleKey(title)}`
    const b = buckets.get(key) ?? { title, area: d.area, cadet: d.cadet, people: [] }
    b.people.push({ capid: d.capid, name: d.name, grade: d.grade, asst })
    buckets.set(key, b)
  }
  for (const b of buckets.values()) b.people.sort((x, y) => Number(x.asst) - Number(y.asst))

  let open = 0
  const take = (title: string, isStandard = standard.has(titleKey(title)), cadet = false): StaffPost | null => {
    const key = `${cadet ? 'C' : 'S'}:${titleKey(title)}`
    const b = buckets.get(key)
    buckets.delete(key)
    const people = b?.people ?? []
    const vacant = isStandard && !people.some(p => !p.asst)
    if (people.length === 0 && !vacant) return null
    if (vacant) open++
    return { title: b?.title ?? title, people, open: vacant }
  }
  const all = (titles: readonly string[], cadet = false) => titles.flatMap(t => take(t, undefined, cadet) ?? [])

  const commander = take('Commander', true)!
  // "NCO Advisor" is the standard name; a unit that fills it as "Squadron NCO" has it covered.
  if (['Command NCO', 'Group NCO', 'Squadron NCO'].some(t => buckets.has(`S:${titleKey(t)}`))) standard.delete('NCO ADVISOR')
  const command = all(layout.command)

  // Leads and named posts first; whatever is left then follows its functional area.
  const sections: (StaffSection & { spec: SectionSpec })[] = layout.sections.map(spec => ({ key: spec.key, name: spec.name, spec, leads: all(spec.leads ?? []), offices: [] }))
  const offices = new Map<OfficeKey, StaffOffice>()
  for (const s of sections) for (const key of s.spec.offices) {
    const o: OfficeSpec = OFFICES[key]
    const runs = o.lead.filter(t => buckets.has(`S:${titleKey(t)}`))
    // The highest title anyone holds as the principal leads; a lone assistant doesn't outrank one.
    const top = runs.find(t => buckets.get(`S:${titleKey(t)}`)!.people.some(p => !p.asst)) ?? runs[0]
    const lead = take(top ?? leadTitle(o, unit.type), layout.standard.offices.includes(key))
    const posts = all([...runs.filter(t => t !== top), ...(o.posts ?? [])])
    if (lead === null && posts.length === 0) continue
    offices.set(key, { key, name: o.name, lead: lead ?? { title: o.name, people: [], open: false }, posts })
  }
  const cadets: StaffSection = { key: 'cadets', name: 'Cadet staff', leads: [], offices: [] }
  const other: StaffPost[] = []
  for (const [key, b] of [...buckets]) {
    if (b.cadet) continue
    const home = layout.sections.flatMap(s => s.offices).find(k => (OFFICES[k] as OfficeSpec).areas?.includes((b.area ?? '').toUpperCase()))
    buckets.delete(key)
    const post = { title: b.title, people: b.people, open: false }
    if (home === undefined) { other.push(post); continue }
    const o = offices.get(home) ?? { key: home, name: OFFICES[home].name, lead: { title: OFFICES[home].name, people: [], open: false }, posts: [] }
    o.posts.push(post)
    offices.set(home, o)
  }
  for (const s of sections) s.offices = s.spec.offices.flatMap(k => offices.get(k) ?? [])
  if (other.length > 0) sections.push({ key: 'other', name: 'Other positions', spec: { key: 'other', name: '', offices: [] }, leads: [], offices: other.map((p, i) => ({ key: `other-${i}`, name: p.title, lead: p, posts: [] })) })

  // The cadets' own chain (figure 13). Above the squadron it is only the advisory council.
  const council = [...buckets.values()].filter(b => b.cadet && /\b[NRWG]?CAC\b/i.test(b.title)).map(b => b.title)
  const councilPosts = council.sort((a, b) => councilOrder(a) - councilOrder(b) || a.localeCompare(b)).flatMap(t => take(t, false, true) ?? [])
  if (unit.hasCadets || [...buckets.values()].some(b => b.cadet)) {
    cadets.leads = all(['Cadet Commander'], true)
    const office = (key: string, name: string, lead: StaffPost | null | undefined, posts: StaffPost[]) => { if (lead || posts.length > 0) cadets.offices.push({ key, name, lead: lead ?? { title: name, people: [], open: false }, posts }) }
    office('first-sergeant', 'First Sergeant', take('Cadet First Sergeant', undefined, true), [])
    office('flights', 'Operations and flights', take('Cadet Deputy Commander for Operations', undefined, true), all(['Cadet Flight Commander', 'Cadet Flight Sergeant', 'Cadet Element Leader'], true))
    const support = take('Cadet Deputy Commander for Support', undefined, true)
    office('cadet-support', 'Support', support, all([...buckets.values()].filter(b => b.cadet).map(b => b.title).sort(), true))
  }
  if (councilPosts.length > 0) cadets.offices.push({ key: 'council', name: 'Cadet Advisory Council', lead: councilPosts[0]!, posts: councilPosts.slice(1) })
  if (cadets.leads.length > 0 || cadets.offices.length > 0) {
    if (cadets.leads.length === 0 && cadets.offices.every(o => o.key === 'council')) cadets.name = 'Cadets'
    sections.push({ ...cadets, spec: { key: 'cadets', name: '', offices: [] } })
  }

  return {
    commander, command,
    sections: sections.filter(s => s.leads.length > 0 || s.offices.length > 0).map(({ spec: _spec, ...s }) => s),
    counts: { people: new Set(held.map(d => d.capid)).size, jobs: held.length, open },
  }
}

/** The name an empty office's lead would have: a director at a wing, an officer below it. */
function leadTitle(o: OfficeSpec, type: string): string {
  const wing = /WING|REGION|NATIONAL/i.test(type)
  return (wing ? o.lead.find(t => /^Director /.test(t)) : undefined) ?? o.lead.find(t => !/^(Director|Wing) /.test(t)) ?? o.lead[0]!
}
const councilOrder = (t: string) => ['CHAIR', 'VICE CHAIR', 'RECORDER', 'REPRESENTATIVE', 'ASSISTANT'].findIndex(x => (x === 'CHAIR' ? /(?<!VICE )CHAIR$/i.test(t) : t.toUpperCase().endsWith(x)))

/**
 * Committees and boards, and which ones each kind of unit has to have.
 *  - Finance: every wing and unit (CAPR 173-1 9.b, 9.c). A wing can waive it for a unit with no money.
 *  - Awards: region, wing, group and squadron (CAPR 39-3 7).
 *  - Promotion: every echelon (CAPR 35-5 1.10.1). NCOs may share the senior board.
 *  - Membership: units, which take in new members (CAPR 39-2 1.5).
 */
const COMMITTEES: { name: string; needed: (t: UnitKind) => boolean }[] = [
  { name: 'Finance Committee', needed: () => true },
  { name: 'Awards Review Board', needed: t => t !== 'flight' },
  { name: 'Unit Membership Board', needed: t => t === 'squadron' || t === 'flight' },
  { name: 'Promotion Review Board (Senior)', needed: () => true },
  { name: 'Promotion Review Board (Senior - NCO)', needed: () => false },
  { name: 'Promotion Review Board (Cadet)', needed: () => false },
]
type UnitKind = 'headquarters' | 'group' | 'squadron' | 'flight'
const kindOf = (type: string): UnitKind => (/WING|REGION|NATIONAL/i.test(type) ? 'headquarters' : /GROUP/i.test(type) ? 'group' : /FLIGHT/i.test(type) ? 'flight' : 'squadron')

export function buildCommittees(type: string, seats: readonly (StaffPerson & { committee: string; chair: boolean })[]): { committees: StaffCommittee[]; missingCommittees: string[] } {
  const found = new Map<string, StaffCommittee>()
  for (const { committee, chair, ...p } of seats) {
    const name = committee.trim().replace(/\s+/g, ' ')
    const c = found.get(titleKey(name)) ?? { name, chair: [], members: [] }
    ;(chair ? c.chair : c.members).push(p)
    found.set(titleKey(name), c)
  }
  const place = (n: string) => { const i = COMMITTEES.findIndex(c => titleKey(c.name) === titleKey(n)); return i < 0 ? COMMITTEES.length : i }
  return {
    committees: [...found.values()].sort((a, b) => place(a.name) - place(b.name) || a.name.localeCompare(b.name)),
    missingCommittees: COMMITTEES.filter(c => c.needed(kindOf(type)) && !found.has(titleKey(c.name))).map(c => c.name),
  }
}
