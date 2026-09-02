/*
 * Area C: the Emergency Services shared model (esShared.ts). The section and
 * the deep-dive modal both render from these helpers so that a score, a team
 * or a gap never reads two ways. The tests pin the five component labels and
 * their weight text (one definition), the team-row model including the WATCH
 * gap sentences, and mergeRoster's one-row-per-member fold.
 */
import { describe, expect, it } from 'vitest'
import { Camera, Plane, Radio, Shield, Users } from 'lucide-react'
import { esComponentFigures, esScoreMethod, esTeamRows, iconFor, mergeRoster, ratingLabel, teamIcon } from './esShared'
import { bandWord } from './overviewShared'
import { esAnalysis } from '../../test/fixtures/overview-shared'

describe('ratingLabel', () => {
  it('uses the same 80/65/50 band words as the overview grammar', () => {
    expect(ratingLabel).toEqual(bandWord)
  })
})

describe('esComponentFigures', () => {
  const figures = esComponentFigures(esAnalysis.readinessComponents)

  it('returns exactly five figures in a fixed order with the shared labels', () => {
    expect(figures.map(f => f.label)).toEqual(['Teams', 'Quals', 'Evaluators', 'Resilience', 'Pipeline'])
  })

  it('gives every figure a rounded 0-100 value, the same value as its meter, and a denominator of 100', () => {
    expect(figures.map(f => f.value)).toEqual([55, 86, 50, 75, 60])
    for (const f of figures) {
      expect(f.outOf).toBe(100)
      expect(f.meter).toBe(f.value)
      expect(Number.isInteger(f.value)).toBe(true)
      expect(f.value as number).toBeGreaterThanOrEqual(0)
      expect(f.value as number).toBeLessThanOrEqual(100)
    }
  })

  it('carries an info string per figure stating its weight, and the weights sum to 100', () => {
    const weights = figures.map(f => {
      expect(typeof f.info).toBe('string')
      const m = /Worth (\d+) of the 100 overall readiness points/.exec(f.info as string)
      expect(m, `weight sentence missing for ${String(f.label)}`).not.toBeNull()
      return Number(m?.[1])
    })
    expect(weights).toEqual([35, 25, 15, 15, 10])
    expect(weights.reduce((s, w) => s + w, 0)).toBe(100)
  })

  it('states the same weights, in the same order, in the score method sentence', () => {
    expect(esScoreMethod).toMatch(/teams 35, qualification health 25, evaluators 15, resilience 15, pipeline 10/)
    expect(esScoreMethod).toMatch(/80 and above excellent, 65 good, 50 fair/)
  })

  it('is deterministic: two calls on the same components are equal and labels are unique', () => {
    expect(esComponentFigures(esAnalysis.readinessComponents)).toEqual(figures)
    expect(new Set(figures.map(f => f.label)).size).toBe(5)
  })
})

describe('esTeamRows', () => {
  const rows = esTeamRows(esAnalysis)

  it('maps the five teams to rows in a fixed order with their served names and icons', () => {
    expect(rows.map(r => r.key)).toEqual(['fieldOps', 'aircrew', 'suas', 'missionBase', 'command'])
    expect(rows.map(r => r.name)).toEqual(['Field Operations', 'Aircrew', 'sUAS', 'Mission Base', 'Command'])
    expect(rows.map(r => r.icon)).toEqual(['Users', 'Plane', 'Camera', 'Radio', 'Shield'])
  })

  it('writes one capability sentence per team (GTM summed across GTM1-3)', () => {
    expect(rows.map(r => r.detail)).toEqual([
      '1 ground, 1 UDF team fieldable (1 GTL, 3 GTM, 2 UDF)',
      '0 aircrews fieldable',
      '1 team fieldable',
      '2 qualified, 2 of 8 position types covered',
      '0 qualified, 0 of 5 position types covered',
    ])
  })

  it('carries the WATCH gap sentences through unchanged so both surfaces show them', () => {
    const gaps = Object.fromEntries(rows.map(r => [r.key, r.gaps]))
    expect(gaps).toEqual({
      fieldOps: [],
      aircrew: ['Need 1 pilot'],
      suas: [],
      missionBase: ['Need MSO'],
      command: ['Need IC'],
    })
  })

  it('marks field teams fieldable by canField and staffing teams by having anyone qualified', () => {
    expect(rows.map(r => r.fieldable)).toEqual([true, false, true, true, false])
  })

  it('pluralises team and aircrew counts', () => {
    const es = {
      ...esAnalysis,
      teams: {
        ...esAnalysis.teams,
        fieldOps: { ...esAnalysis.teams.fieldOps, udfTeamsFieldable: 2 },
        aircrew: { ...esAnalysis.teams.aircrew, teamsFieldable: 1 },
        suas: { ...esAnalysis.teams.suas, teamsFieldable: 3 },
      },
    }
    const [fieldOps, aircrew, suas] = esTeamRows(es)
    expect(fieldOps?.detail).toContain('2 UDF teams fieldable')
    expect(aircrew?.detail).toBe('1 aircrew fieldable')
    expect(suas?.detail).toBe('3 teams fieldable')
  })
})

describe('mergeRoster', () => {
  const roster = mergeRoster(esAnalysis)

  it('folds six team memberships into four members, sorted by name', () => {
    expect(roster.map(r => r.name)).toEqual(['Doe, Jane', 'Loe, Ann', 'Poe, Sam', 'Roe, Rick'])
  })

  it('dedupes a member holding qualifications on two teams into one row keyed by CAPID, merging positions', () => {
    const jane = roster.find(r => r.capid === 100001)
    expect(jane).toMatchObject({ name: 'Doe, Jane', rank: 'Capt' })
    expect(jane?.positions).toEqual(['GTL', 'GTM1', 'UASMP'])

    const rick = roster.find(r => r.capid === 100002)
    expect(rick?.positions).toEqual(['UDF', 'MSA'])
    expect(roster.filter(r => r.capid === 100001)).toHaveLength(1)
  })

  it('lists a position once even when two teams both report it', () => {
    const es = {
      ...esAnalysis,
      teams: {
        ...esAnalysis.teams,
        suas: {
          ...esAnalysis.teams.suas,
          qualifiedMembers: [{ capid: 100001, name: 'Doe, Jane', rank: 'Capt', positions: ['GTL', 'UASMP'] }],
        },
      },
    }
    const jane = mergeRoster(es).find(r => r.capid === 100001)
    expect(jane?.positions).toEqual(['GTL', 'GTM1', 'UASMP'])
  })

  it('overlays evaluator status with the upper-cased qualification names they can sign off', () => {
    const jane = roster.find(r => r.capid === 100001)
    expect(jane?.isEvaluator).toBe(true)
    expect([...(jane?.canEvaluate ?? [])].sort()).toEqual(['GTM3', 'UDF'])

    const rick = roster.find(r => r.capid === 100002)
    expect(rick?.isEvaluator).toBe(false)
    expect(rick?.canEvaluate.size).toBe(0)
  })

  it('does not mutate the served analysis while merging positions', () => {
    const before = JSON.stringify(esAnalysis)
    mergeRoster(esAnalysis)
    expect(JSON.stringify(esAnalysis)).toBe(before)
  })
})

describe('team icons', () => {
  it('maps the five served icon names to glyphs and falls back to Users', () => {
    expect(Object.keys(teamIcon).sort()).toEqual(['Camera', 'Plane', 'Radio', 'Shield', 'Users'])
    expect(iconFor('Plane')).toBe(Plane)
    expect(iconFor('Camera')).toBe(Camera)
    expect(iconFor('Radio')).toBe(Radio)
    expect(iconFor('Shield')).toBe(Shield)
    expect(iconFor('Users')).toBe(Users)
    expect(iconFor('NotAnIcon')).toBe(Users)
  })
})
