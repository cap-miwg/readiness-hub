import { describe, expect, it } from 'vitest'
import type { ClearedFinding, Finding, FindingsResponse } from '@shared/contracts'
import { summarizeFindings } from './findingsSummary'

function response(open: number, handled = 0, total?: number): FindingsResponse {
  const finding: Finding = {
    id: 'memberships-expiring', category: 'watch', text: 'Memberships expire soon.',
    href: '/reports', actionLabel: 'Review renewals', rank: 1,
  }
  const cleared: ClearedFinding = {
    ...finding, ack: { actorName: 'Test Member', reason: 'Follow-up scheduled', createdAt: '2026-09-05T12:00:00Z' },
  }
  return {
    orgid: 1, descendants: false,
    findings: Array.from({ length: open }, (_, i) => ({ ...finding, id: `open-${i}`, rank: i + 1 })),
    clearedFindings: Array.from({ length: handled }, (_, i) => ({ ...cleared, id: `handled-${i}` })),
    ...(total === undefined ? {} : { openFindingCount: total }),
  }
}

describe('summarizeFindings', () => {
  it('reports the full open total while explaining a capped queue', () => {
    expect(summarizeFindings(response(5, 0, 8))).toEqual({
      openCount: 8, handledCount: 0, headline: '8 open findings',
      detail: 'Showing the top 5 of 8 open findings.',
    })
  })

  it('keeps handled history separate from open items and source resolution', () => {
    expect(summarizeFindings(response(0, 2, 0))).toEqual({
      openCount: 0, handledCount: 2, headline: 'No open findings',
      detail: '2 findings marked handled; source records may still need correction.',
    })
  })

  it('does not claim overall unit health when all available checks are empty', () => {
    expect(summarizeFindings(response(0)).detail).toBe('No open items in the checks available.')
  })

  it('does not mistake an older capped response for the total', () => {
    expect(summarizeFindings(response(5))).toEqual({
      openCount: 5, handledCount: 0, headline: 'Top 5 findings',
      detail: 'Showing selected priorities. More findings may remain.',
    })
  })

  it('uses older uncapped-length responses and singular grammar', () => {
    expect(summarizeFindings(response(1, 1))).toEqual({
      openCount: 1, handledCount: 1, headline: '1 open finding',
      detail: '1 finding marked handled; source records may still need correction.',
    })
    expect(summarizeFindings(response(3)).headline).toBe('3 open findings')
  })

  it('recognizes exactly five total items when the API supplies their total', () => {
    expect(summarizeFindings(response(5, 0, 5))).toMatchObject({ headline: '5 open findings', detail: null })
  })

  it('retains both the capped-list explanation and handled history', () => {
    expect(summarizeFindings(response(5, 1, 7)).detail).toBe(
      'Showing the top 5 of 7 open findings. 1 finding marked handled; source records may still need correction.',
    )
  })

  it('never reports fewer open items than the returned queue', () => {
    expect(summarizeFindings(response(5, 0, 0)).headline).toBe('Top 5 findings')
  })
})
