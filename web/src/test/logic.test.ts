import { publicForm } from '../admin/AdminPage'
import { describe, expect, it } from 'vitest'
import { gradeWords } from '../art/Insignia'
import { RIBBON_ART } from '../art/ribbons'
import { day, span, unitName } from '../lib'
import { formatCell } from '../reports/format'
import { buildReportCsv } from '../reports/exportCsv'
import { cadetsOf, isReady, isWaiting, needsOf, oneAway, oneLevelAway, seniorsOf, unitInsight } from '../unit/insight'
import { needs } from '../unit/SeniorsPage'
import { REQ } from '../words'
import { cadetRow, seniorRow } from './people'
import src from '../../../server/src/domain/constants/cadetConstants.ts?raw'

const cadets = (...todo: string[][]) => cadetsOf(todo.map((t, i) => cadetRow({ todo: t }, 900001 + i)))

describe('what a unit should do first', () => {
  it('puts what would promote the most cadets ahead of what the most cadets need', () => {
    const n = needsOf(cadets(['drillTest'], ['drillTest'], ['physicalFitness', 'aerospaceTest'], ['physicalFitness', 'aerospaceTest'], ['physicalFitness', 'aerospaceTest']))
    expect(n.map(x => [x.label, x.last.length, x.all.length])).toEqual([['Drill test', 2, 2], ['Fitness test', 0, 3], ['Aerospace testing', 0, 3]])
  })
  it('does not count a cadet still waiting on time in grade as one away or ready', () => {
    const [early, done] = [cadetsOf([cadetRow({ timeMet: false })])[0]!, cadetsOf([cadetRow({ todo: [], timeMet: false })])[0]!]
    expect([oneAway(early), isReady(done), isWaiting(done)]).toEqual([false, false, true])
  })
  it('never calls a Spaatz cadet ready for something further', () => { expect(isReady(cadetsOf([cadetRow({ step: 21, todo: [] })])[0]!)).toBe(false) })
  it('says it in one plain sentence', () => {
    expect(unitInsight([cadetRow({}, 900001), cadetRow({}, 900002)], 'X').title).toBe('A drill test would put two cadets up for promotion')
    expect(unitInsight([cadetRow({ todo: [] })], 'X').title).toBe('One cadet is ready to go up for promotion')
    expect(unitInsight([seniorRow({ eligible: true, open: [] })], 'X').title).toBe('One senior member meets every promotion requirement')
    expect(unitInsight([seniorRow()], 'Sample Squadron').title).toBe('Everyone in Sample Squadron is current')
    expect(unitInsight([], 'Sample Squadron').title).toBe('No one is listed in Sample Squadron')
  })
  it('calls a senior one level away only when one level is left, and names each one that is', () => {
    const [one, two] = seniorsOf([seniorRow({ missing: ['Level 3'] }), seniorRow({ nextGrade: 'Maj', missing: ['Level 3', 'Level 4'] })])
    expect([oneLevelAway(one!), oneLevelAway(two!)]).toEqual([true, false])
    expect(needs(two!.senior)).toBe('Maj needs Level 3 and Level 4')
  })
})

describe('words and numbers', () => {
  it('writes dates the way members do, with the year only when it matters', () => { expect(day('2030-04-09', 'long')).toBe('9 April 2030'); expect(day(`${new Date().getFullYear()}-04-09`)).toBe('9 Apr') })
  it('does not shift a date by a day', () => { expect(day('2030-01-01')).toBe('1 Jan 2030') })
  it('rounds time to a unit people use', () => { expect([span(1), span(45), span(100), span(900)]).toEqual(['1 day', '45 days', '3 months', '2 years']) })
  it('spells out unit names and grades', () => {
    expect(unitName('MONROE COMPOSITE SQDN ')).toBe('Monroe Composite Squadron')
    expect([gradeWords('C/2dLt'), gradeWords('C/LtCol'), gradeWords('SMSgt'), gradeWords('CADET')]).toEqual(['Cadet Second Lieutenant', 'Cadet Lieutenant Colonel', 'Senior Master Sergeant', 'Cadet Airman Basic'])
  })
  it('shows report dates in words and blanks as blanks', () => { expect([formatCell('2026-11-15'), formatCell(null), formatCell(true)]).toEqual(['15 Nov 2026', '', 'Yes']) })
})

describe('requirements', () => {
  it('has plain words for every requirement the server can send', () => {
    const keys = [...src.slice(src.indexOf('REQUIREMENT_KEYS = ['), src.indexOf('] as const')).matchAll(/'(\w+)'/g)].map(m => m[1]!)
    expect(keys.length).toBeGreaterThan(25)
    expect(keys.filter(k => k !== 'timeInGrade' && !REQ[k])).toEqual([])
  })
})

describe('ribbons', () => {
  it('every ribbon’s stripes add up to a full ribbon', () => { for (const [id, s] of Object.entries(RIBBON_ART)) expect(s.reduce((n, [, w]) => n + w, 0), id).toBe(100) })
})

describe('spreadsheet export', () => {
  it('cannot be made to run a formula by a name in the data', () => {
    const csv = buildReportCsv({ columns: [{ key: 'n', header: 'Name' }], rows: [{ n: '=HYPERLINK("x")' }, { n: '+1' }], generatedAt: '2026-12-01T00:00:00Z', scope: { orgid: 1, descendants: false, orgName: 'X', memberCount: 1 } })
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`); expect(csv).toContain("'+1")
  })
})

describe('sharing a note with the project', () => {
  const f = { category: 'bug', shared: { title: '[name] is missing', body: 'x'.repeat(5000) } }
  it('fills in the right public form from the cleaned copy, short enough for a link', () => {
    const u = new URL(publicForm(f, '3.2.0'))
    expect(u.origin + u.pathname).toBe('https://github.com/cap-miwg/readiness-hub/issues/new')
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ template: 'broken.yml', title: '[name] is missing', version: '3.2.0' })
    expect(u.href.length).toBeLessThan(4000)
    expect(new URL(publicForm({ ...f, category: 'question' }, undefined)).searchParams.get('template')).toBeNull()
  })
})
