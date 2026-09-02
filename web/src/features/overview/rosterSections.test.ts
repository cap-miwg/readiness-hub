/*
 * Exemplar pure-function test: expirationBuckets (rosterSections.tsx:252-270).
 * The design review found that `if (days < 0) continue` silently dropped every
 * membership that had already lapsed; the fix added a Past due bucket. These
 * tests pin the bucket AND the day-0 boundary: a membership expiring TODAY is
 * still "within 30 days", never past due.
 *
 * dayMs() (rosterSections.tsx:27) parses yyyy-mm-dd as UTC midnight and the
 * bucket edge is Math.ceil((t - now) / DAY_MS), so a fixed UTC afternoon makes
 * the arithmetic exact and independent of the machine's zone.
 */
import { describe, expect, it } from 'vitest'
import { expirationBuckets } from './rosterSections'

// 2026-09-02 15:00Z: "today" is 2026-09-02 on the UTC calendar dayMs uses.
const NOW = Date.UTC(2026, 8, 2, 15, 0, 0)

describe('expirationBuckets', () => {
  it('counts a membership that already lapsed as past due instead of dropping it', () => {
    const b = expirationBuckets(['2026-09-01', '2026-08-15', '2025-01-01'], NOW)
    expect(b).toEqual({ pastDue: 3, in30: 0, in60: 0, in90: 0 })
  })

  it('treats a membership expiring today as within 30 days, not past due (day-0 boundary)', () => {
    const b = expirationBuckets(['2026-09-02'], NOW)
    expect(b.pastDue).toBe(0)
    expect(b.in30).toBe(1)
  })

  it('puts each edge day in the nearer bucket: 30 -> in30, 31 -> in60, 60 -> in60, 61 -> in90, 90 -> in90', () => {
    // 2026-10-02 is 30 days out (minus 15h -> ceil 30); 2026-10-03 ceils to 31.
    expect(expirationBuckets(['2026-10-02'], NOW)).toMatchObject({ in30: 1, in60: 0 })
    expect(expirationBuckets(['2026-10-03'], NOW)).toMatchObject({ in30: 0, in60: 1 })
    expect(expirationBuckets(['2026-11-01'], NOW)).toMatchObject({ in60: 1, in90: 0 })
    expect(expirationBuckets(['2026-11-02'], NOW)).toMatchObject({ in60: 0, in90: 1 })
    expect(expirationBuckets(['2026-12-01'], NOW)).toMatchObject({ in90: 1 })
  })

  it('ignores expirations beyond 90 days, nulls, and unparseable values', () => {
    const b = expirationBuckets(['2026-12-02', '2027-06-30', null, 'not-a-date', ''], NOW)
    expect(b).toEqual({ pastDue: 0, in30: 0, in60: 0, in90: 0 })
  })

  it('tallies a mixed roster into every bucket at once', () => {
    const b = expirationBuckets(
      ['2026-08-30', '2026-09-02', '2026-09-20', '2026-10-15', '2026-11-20', null],
      NOW,
    )
    expect(b).toEqual({ pastDue: 1, in30: 2, in60: 1, in90: 1 })
  })
})
