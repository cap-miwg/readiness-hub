import type { FindingsResponse } from '@shared/contracts'

export interface FindingsSummary {
  /** Total open findings, or the visible lower bound on older API responses. */
  openCount: number
  handledCount: number
  headline: string
  detail: string | null
}

/** One truthful queue summary shared by Home and Unit Overview. */
export function summarizeFindings(response: FindingsResponse): FindingsSummary {
  const shown = response.findings.length
  const reported = response.openFindingCount
  const hasTotal = typeof reported === 'number' && Number.isInteger(reported) && reported >= shown
  const openCount = hasTotal ? reported : shown
  const handledCount = response.clearedFindings.length
  const unknownRemainder = !hasTotal && shown >= 5
  const headline = unknownRemainder
    ? `Top ${shown} findings`
    : openCount === 0
      ? 'No open findings'
      : `${openCount} open ${openCount === 1 ? 'finding' : 'findings'}`
  const details: string[] = []

  if (unknownRemainder) {
    details.push('Showing selected priorities. More findings may remain.')
  } else if (openCount > shown) {
    details.push(`Showing the top ${shown} of ${openCount} open findings.`)
  } else if (openCount === 0 && handledCount === 0) {
    details.push('No open items in the checks available.')
  }
  if (handledCount > 0) {
    details.push(`${handledCount} ${handledCount === 1 ? 'finding marked' : 'findings marked'} handled; source records may still need correction.`)
  }

  return { openCount, handledCount, headline, detail: details.join(' ') || null }
}
