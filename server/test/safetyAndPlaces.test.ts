import { describe, expect, it } from 'vitest'
import { monthEnd, safetyToday } from '../src/domain/safety.js'
import { miles, pointOf, townName } from '../src/domain/places.js'
import { keepSafetyRow, keepUnitPlaceRow, TABLES } from '../src/ingest/tables.js'

describe('safety education (CAPR 160-1 5.2.1.1)', () => {
  it('counts credit this month as done, good through the end of next month', () => {
    expect(safetyToday('2026-12-01', '2026-12-24')).toEqual({ kind: 'done', last: '2026-12-01', until: '2027-01-31' })
  })
  it('is due, not late, for the whole month after the last credit', () => {
    expect(safetyToday('2026-11-30', '2026-12-01').kind).toBe('due')
    expect(safetyToday('2026-11-02', '2026-12-31')).toMatchObject({ kind: 'due', until: '2026-12-31' })
  })
  it('lapses on the first of the second month, across a new year too', () => {
    expect(safetyToday('2026-11-30', '2027-01-01')).toEqual({ kind: 'lapsed', last: '2026-11-01', until: null })
    expect(safetyToday('2026-12-31', '2027-01-01').kind).toBe('due')
  })
  it('says never when nothing is on record', () => {
    expect(safetyToday(null, '2026-12-24')).toEqual({ kind: 'never', last: null, until: null })
  })
  it('knows how long months are', () => {
    expect(monthEnd('2028-01-15', 1)).toBe('2028-02-29')
    expect(monthEnd('2026-12-15', 1)).toBe('2027-01-31')
  })
  it('keeps a little over a year of credits', () => {
    const now = Date.UTC(2026, 11, 24)
    expect(keepSafetyRow({ DateCompleted: new Date(Date.UTC(2026, 0, 1)) }, now)).toBe(true)
    expect(keepSafetyRow({ DateCompleted: new Date(Date.UTC(2024, 0, 1)) }, now)).toBe(false)
    expect(keepSafetyRow({ DateCompleted: null }, now)).toBe(false)
  })
})

describe('where units meet', () => {
  it('stores the meeting place only, never a mailing or shipping address', () => {
    expect(keepUnitPlaceRow({ Type: 'MEETING', Priority: 'PRIMARY' })).toBe(true)
    for (const Type of ['MAIL', 'SHIPPING', '', null]) expect(keepUnitPlaceRow({ Type, Priority: 'PRIMARY' })).toBe(false)
    expect(keepUnitPlaceRow({ Type: 'MEETING', Priority: 'ALTERNATE' })).toBe(false)
  })
  it('never asks the file for a street or ZIP', () => {
    const spec = TABLES.find(t => t.file === 'OrgAddresses.txt')!
    expect(Object.keys(spec.columns).filter(c => /addr|zip/i.test(c))).toEqual([])
  })
  it('writes towns the way people do', () => {
    expect(townName('SELFRIDGE  ANGB')).toBe('Selfridge ANGB')
    expect(townName('sault ste marie')).toBe('Sault Ste Marie')
    expect(townName('Port Huron')).toBe('Port Huron')
    expect(townName('  ')).toBeNull()
  })
  it('measures straight-line miles, and ignores an empty map pin', () => {
    const lansing = pointOf('42.7325', '-84.5555')!, detroit = pointOf('42.3314', '-83.0458')!
    expect(miles(lansing, detroit)).toBeGreaterThan(78)
    expect(miles(lansing, detroit)).toBeLessThan(84)
    expect(pointOf('0', '0')).toBeNull()
    expect(pointOf('', null)).toBeNull()
    expect(pointOf('120', '10')).toBeNull()
  })
})
