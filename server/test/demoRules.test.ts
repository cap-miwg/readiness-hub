/**
 * The made-up wing is the first thing people see, and members know the
 * regulations. So its people have to be possible: nobody holds a grade, job,
 * rating or seat that the rules wouldn't let them.
 */
import AdmZip from 'adm-zip'
import { parse } from 'csv-parse/sync'
import { describe, expect, it } from 'vitest'
import { generateDemoZip } from '../src/seed/generateDemo.js'

type Row = Record<string, string>
const DAY = 86_400_000
const at = (s: string | undefined): number => { const [m, d, y] = (s ?? '').split(' ')[0]!.split('/').map(Number); return Date.UTC(y!, m! - 1, d) }
const CADET = ['C/AB', 'C/Amn', 'C/A1C', 'C/SrA', 'C/SSgt', 'C/TSgt', 'C/MSgt', 'C/SMSgt', 'C/CMSgt', 'C/2dLt', 'C/1stLt', 'C/Capt', 'C/Maj', 'C/LtCol', 'C/Col']
/** CAPR 60-1 Table 4.1: lowest and highest grade. Every title the demo uses must be here. */
const TABLE_4_1: Record<string, [string, string]> = {
  'Cadet Commander': ['C/2dLt', 'C/Col'], 'Cadet Deputy Commander for Operations': ['C/2dLt', 'C/Col'], 'Cadet Communications Officer': ['C/2dLt', 'C/Col'],
  'Cadet Flight Commander': ['C/MSgt', 'C/Capt'], 'Cadet First Sergeant': ['C/MSgt', 'C/CMSgt'], 'Cadet Aerospace Education NCO': ['C/SSgt', 'C/CMSgt'], 'Cadet Flight Sergeant': ['C/SSgt', 'C/CMSgt'], 'Cadet Element Leader': ['C/Amn', 'C/CMSgt'],
}
/** Level parts finished, and the fewest days from joining (CAPR 35-5 figures 2 and 8). */
const SENIOR: Record<string, [number, number]> = {
  SM: [0, 0], '2d Lt': [2, 180], '1st Lt': [3, 725], Capt: [4, 1635], Maj: [5, 3095], 'Lt Col': [6, 4920], Col: [6, 4920], SSgt: [2, 180], TSgt: [3, 545], MSgt: [4, 1275], SMSgt: [5, 2370], CMSgt: [6, 3830],
}
/** CAPR 35-5 figure 9. */
const NCO_JOB: Record<string, string> = { MSgt: 'Squadron NCO', SMSgt: 'NCO Advisor', CMSgt: 'Senior Enlisted Leader' }
const GRADE_ORDER = ['SM', 'SSgt', 'TSgt', 'MSgt', 'SMSgt', 'CMSgt', '2d Lt', '1st Lt', 'Capt', 'Maj', 'Lt Col', 'Col']

describe.each([[42, new Date(Date.UTC(2026, 7, 15))], [7, new Date(Date.UTC(2026, 11, 24))], [2027, new Date(Date.UTC(2027, 1, 28))]])('the made-up wing, seed %i', (seed, asOf) => {
  const zip = new AdmZip(generateDemoZip(seed, asOf)), now = asOf.getTime()
  const table = (n: string): Row[] => parse(zip.readAsText(n), { columns: true, bom: true, skip_empty_lines: true, relax_quotes: true }) as Row[]
  const members = table('Member.txt'), byId = new Map(members.map(m => [m['CAPID']!, m])), of = (r: Row): Row => byId.get(r['CAPID']!)!
  const cadets = members.filter(m => m['Type'] === 'CADET'), seniors = members.filter(m => m['Type'] !== 'CADET')
  const duties = table('DutyPosition.txt'), cadetDuties = table('CadetDutyPositions.txt'), training = table('Training.txt'), quals = table('MbrAchievements.txt'), seats = table('MbrCommittee.txt'), orgs = table('Organization.txt')
  const years = (m: Row, when = now): number => (when - at(m['DOB'])) / (365.2425 * DAY)
  const credits = table('PL_MemberPathCredit.txt').filter(c => c['StatusID'] === '8'), legacy = table('SeniorLevel.txt')
  const partsOf = (m: Row): number => { const n = legacy.filter(l => l['CAPID'] === m['CAPID']).length; return n > 0 ? n + 1 : credits.filter(c => c['CAPID'] === m['CAPID']).length }
  const holds = (m: Row, title: string): boolean => duties.some(d => d['CAPID'] === m['CAPID'] && d['Duty'] === title && d['Asst'] === '0')
  const wrong = (rows: Row[], bad: (r: Row) => boolean, say: (r: Row) => string): string[] => rows.filter(bad).map(say)

  it('gives cadets only the positions their grade allows, and one cadet commander at most (60-1 Table 4.1)', () => {
    expect([...new Set(cadetDuties.map(d => d['Duty']!))].filter(t => !TABLE_4_1[t])).toEqual([])
    const step = (r: Row): number => CADET.indexOf(of(r)['Rank']!.replace(/ /g, ''))
    expect(wrong(cadetDuties, d => step(d) < CADET.indexOf(TABLE_4_1[d['Duty']!]![0]) || step(d) > CADET.indexOf(TABLE_4_1[d['Duty']!]![1]), d => `${d['Duty']}: ${of(d)['Rank']}`)).toEqual([])
    for (const o of orgs) expect(cadetDuties.filter(d => d['ORGID'] === o['ORGID'] && d['Duty'] === 'Cadet Commander').length).toBeLessThanOrEqual(1)
    expect(cadetDuties.some(d => d['Duty'] === 'Cadet Commander')).toBe(true)
  })
  it('has cadets join from 12 to 18, and promote no sooner than every 56 days (39-2; 60-1 5.6)', () => {
    expect(wrong(cadets, m => years(m, at(m['Joined'])) < 12 || years(m, at(m['Joined'])) >= 19 || years(m) >= 21, m => `${m['Rank']} joined at ${years(m, at(m['Joined'])).toFixed(1)}`)).toEqual([])
    const steps = table('CadetAchvAprs.txt').filter(a => a['Status'] === 'APR')
    for (const m of cadets) {
      const days = [at(m['Joined']), ...steps.filter(a => a['CAPID'] === m['CAPID']).map(a => at(a['DateCreated']))]
      days.slice(1).forEach((d, i) => expect((d - days[i]!) / DAY, `${m['Rank']} step ${i + 1}`).toBeGreaterThanOrEqual(56))
    }
  })
  it('puts encampment before the Mitchell, and flights in order, after joining and before 18', () => {
    const camps = table('CadetActivities.txt').filter(a => a['Type'] === 'ENCAMP')
    for (const a of table('CadetAwards.txt').filter(x => x['Award'] === 'Billy Mitchell')) expect(camps.some(c => c['CAPID'] === a['CAPID'] && at(c['Completed']) < at(a['Completed']))).toBe(true)
    const flights = table('OFlight.txt')
    expect(flights.length).toBeGreaterThan(20)
    expect(wrong(flights, f => at(f['FltDate']) <= at(of(f)['Joined']) || years(of(f), at(f['FltDate'])) >= 18 || at(f['FltDate']) >= now, f => `syllabus ${f['Syllabus']}`)).toEqual([])
    for (const m of cadets) { const mine = flights.filter(f => f['CAPID'] === m['CAPID']); expect(mine.map(f => f['Syllabus'])).toEqual(['6', '7', '8', '9', '10'].slice(0, mine.length)) }
  })
  it('gives seniors the time and levels their grade takes (35-5 figures 2 and 8)', () => {
    expect(wrong(seniors, m => !SENIOR[m['Rank']!] || partsOf(m) < SENIOR[m['Rank']!]![0] || (now - at(m['Joined'])) / DAY < SENIOR[m['Rank']!]![1] || at(m['RankDate']) < at(m['Joined']), m => `${m['Rank']}, ${partsOf(m)} parts, ${Math.round((now - at(m['Joined'])) / DAY)} days`)).toEqual([])
    expect(wrong(seniors, m => years(m, at(m['Joined'])) < 21 || years(m) > 85, m => `${m['Rank']} is ${years(m).toFixed(0)}`)).toEqual([])
  })
  it('puts senior NCOs in the position each grade needs, one to a unit, and officers in command (35-5 figure 9; 30-1 8.3)', () => {
    for (const m of seniors) { const job = NCO_JOB[m['Rank']!]; if (job) expect(holds(m, job), `${m['Rank']} as ${job}`).toBe(true) }
    for (const o of orgs) for (const job of Object.values(NCO_JOB)) expect(duties.filter(d => d['ORGID'] === o['ORGID'] && d['Duty'] === job).length).toBeLessThanOrEqual(1)
    expect(wrong(duties, d => d['Duty'] === 'Commander' && !/Lt$|Capt|Maj|Col/.test(of(d)['Rank']!), d => of(d)['Rank']!)).toEqual([])
    expect(duties.filter(d => /Vice Commander|Command NCO/.test(d['Duty']!))).toEqual([])
    expect(wrong(duties, d => at(d['DateMod']) < at(of(d)['Joined']), d => d['Duty']!)).toEqual([])
  })
  it('keeps every commander inside a standard term (30-1 Table 1)', () => {
    expect(wrong(table('Commanders.txt'), c => (now - at(c['DateAsg'])) / DAY > (c['Unit'] === '001' ? 3 : 4) * 365.25, c => c['Unit']!)).toEqual([])
  })
  it('matches specialty ratings to the levels that ask for them (Technician 2, Senior 3, Master 4)', () => {
    const rated: Record<string, number> = { NONE: 0, TECHNICIAN: 1, SENIOR: 2, MASTER: 3 }
    for (const t of table('SpecTrack.txt')) expect(rated[t['TrackLevel']!], `${of(t)['Rank']} ${t['Track']}`).toBe(Math.max(0, Math.min(3, partsOf(of(t)) - 2)))
  })
  it('seats each board as its regulation says', () => {
    const on = (org: string, name: string): Row[] => seats.filter(s => s['ORGID'] === org && s['Committee'] === name)
    const job = (org: string, title: RegExp): string | undefined => duties.find(d => d['ORGID'] === org && title.test(d['Duty']!) && d['Asst'] === '0')?.['CAPID']
    for (const o of orgs.filter(x => job(x['ORGID']!, /^Commander$/))) {
      const id = o['ORGID']!, finance = on(id, 'Finance Committee'), awards = on(id, 'Awards Review Board'), promotion = on(id, 'Promotion Review Board (Senior)'), membership = on(id, 'Unit Membership Board')
      // 173-1 9.b and 9.c: the commander in the chair, the finance officer, and at least three others at a wing or one below it.
      expect(finance.find(s => s['Chair'] === '1')?.['CAPID']).toBe(job(id, /^Commander$/))
      expect(finance.map(s => s['CAPID'])).toContain(duties.find(d => d['ORGID'] === id && /Finance/.test(d['Duty']!))?.['CAPID'])
      expect(finance.length).toBeGreaterThanOrEqual(o['Scope'] === 'WING' ? 5 : 3)
      expect(finance.slice(1).some(s => of(s)['NameLast'] === of(finance[0]!)['NameLast'])).toBe(false)
      // 39-3 7: the personnel officer and two more.
      if (awards.length > 0) { expect(awards).toHaveLength(3); expect(awards.map(s => s['CAPID'])).toContain(duties.find(d => d['ORGID'] === id && /^Personnel/.test(d['Duty']!))?.['CAPID']) }
      // 35-5 1.10.1: three or more, chaired by the most senior.
      expect(promotion.length).toBeGreaterThanOrEqual(3)
      const rank = (s: Row): number => GRADE_ORDER.indexOf(of(s)['Rank']!)
      expect(rank(promotion.find(s => s['Chair'] === '1')!)).toBe(Math.max(...promotion.map(rank)))
      // 39-2 1.5.1: two to five seniors.
      if (o['Scope'] === 'UNIT') { expect(membership.length).toBeGreaterThanOrEqual(2); expect(membership.length).toBeLessThanOrEqual(5) }
    }
  })
  it('trains the people who need it: Cadet Protection, the advanced course, and two TLC graduates a squadron (60-2 3; 60-1 2.3.2.5)', () => {
    const latest = (id: string, course: RegExp): number => Math.max(-Infinity, ...training.filter(t => t['CAPID'] === id && course.test(t['TypeCrs']!)).map(t => at(t['Completed'])))
    const lapsed = members.filter(m => (m['Type'] === 'CADET' ? years(m) >= 18 : (now - at(m['Joined'])) / DAY > 60) && now - latest(m['CAPID']!, /^Cadet Protection - Basic/) > 365 * DAY)
    // One on purpose, so people can see how the Hub shows it.
    expect(lapsed).toHaveLength(1)
    for (const d of duties.filter(x => /^(Commander|Deputy Commander for Cadets|Chief of Staff|Director of Cadet Programs)$/.test(x['Duty']!) || (x['Duty'] === 'Deputy Commander' && x['Lvl'] !== 'UNIT'))) expect(now - latest(d['CAPID']!, /Advanced/), d['Duty']).toBeLessThan(365 * DAY)
    for (const o of orgs.filter(x => x['Scope'] === 'UNIT')) expect(seniors.filter(m => m['ORGID'] === o['ORGID'] && now - latest(m['CAPID']!, /^TLC/) < 1095 * DAY).length, o['Name']).toBeGreaterThanOrEqual(2)
    expect(wrong(training, t => at(t['Completed']) < at(of(t)['Joined']) || at(t['Completed']) > now, t => t['TypeCrs']!)).toEqual([])
  })
  it('gives nobody a qualification without the ones before it', () => {
    const has = (id: string, q: string): boolean => quals.some(x => x['CAPID'] === id && x['AchvID'] === q && x['Status'] !== 'TRAINING')
    // GES first (60-3(I)); ground team 1 after 2 after 3.
    for (const q of quals) { expect(has(q['CAPID']!, '53'), q['AchvID']).toBe(true); if (q['AchvID'] === '127') expect(has(q['CAPID']!, '126')).toBe(true); if (q['AchvID'] === '126') expect(has(q['CAPID']!, '70')).toBe(true) }
    expect(wrong(quals, q => at(q['Completed']) < at(of(q)['Joined']) || (q['Status'] === 'ACTIVE' && q['Expiration'] !== '' && at(q['Expiration']) < now), q => q['AchvID']!)).toEqual([])
  })
})
