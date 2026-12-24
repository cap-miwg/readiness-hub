import { describe, expect, it } from 'vitest'
import type { SeniorRow } from '@shared/contracts'
import {
  cadetAchebe, cadetDelacroix, cadetFerreira, cadetHaddad,
  seniorBrightwater, seniorLindqvist, seniorOkafor, seniorVance,
} from '../../test/fixtures/pages-rosters'
import { cadetInView, seniorInView } from './workViews'

const today = '2026-09-05'
type Level = NonNullable<SeniorRow['levelProgress']>['L4']

describe('senior work views', () => {
  it.each([
    ['ready', 'ready', true],
    ['pending', 'pending', true],
    ['pending', 'disapproved', true],
    ['completed', 'approved', false],
    ['in-progress', null, false],
    ['not-started', null, false],
  ] satisfies [Level['status'], Level['approvalStatus'], boolean][])(
    'approvals includes status %s with approval %s: %s', (status, approvalStatus, included) => {
      // Disapproved levels still need review, but completed and unfinished
      // tasks alone must not make this queue appear actionable.
      const row: SeniorRow = { ...seniorVance, levelProgress: {
        ...seniorVance.levelProgress!,
        L4: { ...seniorVance.levelProgress!.L4, status, approvalStatus },
      } }
      expect(seniorInView(row, 'approvals')).toBe(included)
    },
  )

  it('does not infer approval work from unknown level progress or rank eligibility', () => {
    expect(seniorInView({ ...seniorVance, levelProgress: null, promotable: true }, 'approvals')).toBe(false)
    expect(seniorInView(seniorVance, 'approvals')).toBe(false)
  })

  it('renewals means upcoming ES expirations, excluding already-expired qualifications alone', () => {
    expect(seniorVance.esCounts.expired).toBeGreaterThan(0)
    expect(seniorInView(seniorVance, 'renewals')).toBe(false)
    expect(seniorInView(seniorOkafor, 'renewals')).toBe(true)
    expect(seniorInView({ ...seniorOkafor, esExpiringCount: 0 }, 'renewals')).toBe(false)
  })

  it('requires a mapped duty without its track; an unrated enrollment already fills the gap', () => {
    expect(seniorInView(seniorLindqvist, 'track-gaps')).toBe(false)
    expect(seniorInView(seniorBrightwater, 'track-gaps')).toBe(false)
    expect(seniorInView({ ...seniorBrightwater, tracks: [] }, 'track-gaps')).toBe(true)
    expect(seniorInView({ ...seniorBrightwater, tracks: [{ track: 'EMERGENCY SERVICES', trackLevel: 'NONE' }] }, 'track-gaps')).toBe(false)
  })

  it.each([null, '', 'future-view'])('keeps an unrecognized focus (%s) inclusive', focus => {
    expect(seniorInView({ ...seniorLindqvist, levelProgress: null }, focus)).toBe(true)
  })
})

describe('cadet work views', () => {
  it.each([
    ['2026-09-04', true],
    ['2026-09-05', false],
    ['2026-09-06', false],
    [null, true],
  ] as const)('HFZ credit valid until %s needs attention: %s', (hfzValidUntil, included) => {
    expect(cadetInView({ ...cadetFerreira, hfzValidUntil }, 'hfz', today)).toBe(included)
  })

  it('does not infer an HFZ requirement from early or unknown next achievements', () => {
    expect(cadetInView(cadetDelacroix, 'hfz', today)).toBe(false)
    expect(cadetInView(cadetHaddad, 'hfz', today)).toBe(false)
    expect(cadetInView({ ...cadetFerreira, nextAchvPublicNumber: null, hfzValidUntil: null }, 'hfz', today)).toBe(false)
    expect(cadetInView({ ...cadetFerreira, nextAchvPublicNumber: 4, hfzValidUntil: null }, 'hfz', today)).toBe(true)
  })

  it.each(['READY', 'SPAATZ_COMPLETE'] as const)('excludes %s from HFZ work even with stale credit', state => {
    expect(cadetInView({ ...cadetFerreira, state, hfzValidUntil: null }, 'hfz', today)).toBe(false)
  })

  it.each([[89, false], [90, true], [91, true], [0, false], [null, false]] as const)(
    'includes %s days since promotion in check-in: %s', (daysSincePromotion, included) => {
      expect(cadetInView({ ...cadetFerreira, daysSincePromotion }, 'check-in', today)).toBe(included)
    },
  )

  it('excludes final milestone completion and unknown elapsed time but retains ready cadets at 90+ days', () => {
    expect(cadetInView({ ...cadetFerreira, state: 'SPAATZ_COMPLETE', daysSincePromotion: 180 }, 'check-in', today)).toBe(false)
    expect(cadetInView(cadetHaddad, 'check-in', today)).toBe(false)
    expect(cadetInView(cadetAchebe, 'check-in', today)).toBe(true)
  })

  it.each([null, '', 'future-view'])('keeps an unrecognized focus (%s) inclusive', focus => {
    expect(cadetInView(cadetHaddad, focus, today)).toBe(true)
  })
})
