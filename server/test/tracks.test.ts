import { describe, expect, it } from 'vitest'
import guides from '../src/domain/constants/specialtyTracks.json' with { type: 'json' }
import { loadTrackFiles } from '../src/api/trackFacts.js'
import type { DatabaseReader } from '../src/db/snapshot.js'
import { examName, guideFor, nextRating, TRACK_COURSES, TRACK_QUALS, type TrackFacts } from '../src/domain/tracks.js'

const facts = (over: Partial<TrackFacts> = {}): TrackFacts => ({ today: '2026-12-24', duties: [], training: new Map(), levels: new Set(), awards: new Set(), es: new Set(), esNow: new Set(), ...over })
const job = (title: string, since: string, over: { level?: string; asst?: boolean } = {}) => ({ title, since, level: over.level ?? 'UNIT', asst: over.asst ?? false })
const months = (t: ReturnType<typeof nextRating>) => t!.checks.find(c => c.kind === 'months')

describe('the study guides file', () => {
  it('gives every rating of every track a source page and plain text', () => {
    expect(guides).toHaveLength(21)
    for (const g of guides) {
      expect(g.guide.url).toMatch(/^https:\/\/www\.gocivilairpatrol\.com\/.+\.pdf$/)
      for (const r of ['TECHNICIAN', 'SENIOR', 'MASTER'] as const) {
        expect(g.ratings[r].length, `${g.track} ${r}`).toBeGreaterThan(0)
        for (const i of g.ratings[r]) {
          expect(i.text.length).toBeGreaterThan(5)
          expect(i.page).toBeGreaterThan(0)
          expect(['serve', 'do', 'know']).toContain(i.section)
        }
      }
    }
  })
  it('names each training record once', () => {
    expect(new Set(TRACK_COURSES).size).toBe(TRACK_COURSES.length)
    expect(TRACK_COURSES).toContain('Technician Rating Exam: AE')
  })
})

describe('what the next rating asks for', () => {
  it('walks Technician, Senior, Master and then stops', () => {
    expect(nextRating('AEROSPACE', 'NONE', null, facts())?.to).toBe('TECHNICIAN')
    expect(nextRating('AEROSPACE', 'TECHNICIAN', '2020-01-01', facts())?.to).toBe('SENIOR')
    expect(nextRating('AEROSPACE', 'MASTER', '2020-01-01', facts())).toBeNull()
  })
  it('says nothing when CAP has no current guide', () => {
    expect(guideFor('HEALTH SERVICES')).toBeUndefined()
    expect(nextRating('HEALTH SERVICES', 'NONE', null, facts())).toBeNull()
  })
  it('is ready only with the exam and everything else on record', () => {
    const duties = [job('Aerospace Education Officer', '2026-03-01')]
    const exam = new Map([['Technician Rating Exam: AE', '2026-05-01']])
    expect(nextRating('AEROSPACE', 'NONE', null, facts({ duties, training: exam }))).toMatchObject({ exam: true, ready: true })
    expect(nextRating('AEROSPACE', 'NONE', null, facts({ duties }))).toMatchObject({ exam: false, ready: false })
    expect(nextRating('AEROSPACE', 'NONE', null, facts({ training: exam }))).toMatchObject({ exam: true, ready: false })
  })
  it('never calls a rating ready when it has no online exam', () => {
    expect(examName('HISTORIAN', 'SENIOR')).toBeNull()
    const f = facts({ duties: [job('Historian', '2015-01-01')], levels: new Set([1, 2, 3, 4, 5]) })
    expect(nextRating('HISTORIAN', 'TECHNICIAN', '2016-01-01', f)).toMatchObject({ exam: null, ready: false })
  })
  it('leaves mentor work off the checklist instead of calling it missing', () => {
    const n = nextRating('AEROSPACE', 'NONE', null, facts())!
    expect(n.todo.length).toBeGreaterThan(0)
    expect(n.checks.some(c => n.todo.includes(c.text))).toBe(false)
  })
})

describe('time in a job', () => {
  it('counts whole months in a job that fits the track', () => {
    const at = (since: string, title = 'Aerospace Education Officer') => months(nextRating('AEROSPACE', 'NONE', null, facts({ duties: [job(title, since)] })))
    expect(at('2026-06-24')).toMatchObject({ have: 6, need: 6, done: true })
    expect(at('2026-06-25')).toMatchObject({ have: 5, done: false })
    expect(at('2015-01-01', 'Finance Officer')).toMatchObject({ have: 0, done: false })
  })
  it('counts from the last rating when the guide says to', () => {
    const f = facts({ duties: [job('Aerospace Education Officer', '2018-01-01')] })
    expect(months(nextRating('AEROSPACE', 'TECHNICIAN', '2026-10-01', f))).toMatchObject({ have: 2, need: 6, done: false })
  })
  it('wants a group or wing job where the guide does', () => {
    const at = (level: string) => months(nextRating('EMERGENCY SERVICES', 'TECHNICIAN', '2020-01-01', facts({ duties: [job('Emergency Services Officer', '2021-01-01', { level })] })))
    expect(at('UNIT')).toMatchObject({ have: 0, done: false })
    expect(at('GROUP')).toMatchObject({ done: true })
    expect(at('WING')).toMatchObject({ done: true })
  })
  it('skips assistants where only the primary counts', () => {
    const at = (asst: boolean) => months(nextRating('LOGISTICS', 'TECHNICIAN', '2020-01-01', facts({ duties: [job('Logistics Officer', '2021-01-01', { asst })] })))
    expect(at(true)).toMatchObject({ have: 0 })
    expect(at(false)).toMatchObject({ done: true })
  })
  it('hands an unproven either-or to the mentor, and counts a proven one', () => {
    const at = (title: string) => nextRating('CADET PROGRAMS', 'SENIOR', '2020-01-01', facts({ duties: [job(title, '2021-01-01')] }))!
    expect(months(at('Cadet Programs Officer'))).toBeUndefined()
    expect(at('Cadet Programs Officer').todo.some(t => t.startsWith('Serve 18 months'))).toBe(true)
    expect(months(at('Deputy Commander for Cadets'))).toMatchObject({ done: true })
  })
})

describe('qualifications', () => {
  const FRO = 186
  const done = (from: 'TECHNICIAN' | 'SENIOR', text: RegExp, over: Partial<TrackFacts>) =>
    nextRating('OPERATIONS', from, null, facts(over))!.checks.find(c => text.test(c.text))!.done

  it('counts one held before where the guide asks to earn it', () => {
    expect(done('TECHNICIAN', /appointed flight release officer/, { es: new Set([FRO]) })).toBe(true)
  })

  it('wants a current one where the guide asks to keep it', () => {
    expect(done('SENIOR', /^Keep your flight release/, { es: new Set([FRO]) })).toBe(false)
    expect(done('SENIOR', /^Keep your flight release/, { es: new Set([FRO]), esNow: new Set([FRO]) })).toBe(true)
  })

  it('reads the records for every qualification a check names, pilot ratings included', async () => {
    expect(TRACK_QUALS).toEqual(expect.arrayContaining([59, 60, FRO]))
    const asked: { sql: string; params: unknown[] }[] = []
    const db = {
      query: async (sql: string, params: unknown[]) => {
        asked.push({ sql, params })
        return { rows: sql.includes('mbr_achievements') ? [{ capid: 1, achv_id: 59, now: true }, { capid: 1, achv_id: FRO, now: false }] : [] }
      },
    } as unknown as DatabaseReader
    const files = await loadTrackFiles([1], db)
    expect([...files(1).es]).toEqual([59, FRO])
    expect([...files(1).esNow]).toEqual([59])
    expect(files(2).es.size).toBe(0)
    expect(asked.find(q => q.sql.includes('mbr_achievements'))!.params).toEqual([[1], TRACK_QUALS])
  })
})
