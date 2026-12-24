import type { CadetRow, SeniorRow } from '@shared/contracts'
import { cadetBlockerOf, seniorMissingTrackOf } from '../members/shared'

export function seniorInView(row: SeniorRow, focus: string | null): boolean {
  if (focus === 'approvals') return Object.values(row.levelProgress ?? {}).some(level => level?.status === 'pending' || level?.status === 'ready')
  if (focus === 'renewals') return row.esExpiringCount > 0
  if (focus === 'track-gaps') return seniorMissingTrackOf(row) !== null
  return true
}
export function cadetInView(row: CadetRow, focus: string | null, todayIso: string): boolean {
  if (focus === 'hfz') return row.state !== 'READY' && row.state !== 'SPAATZ_COMPLETE' && cadetBlockerOf(row, todayIso)?.kind === 'watch'
  if (focus === 'check-in') return row.daysSincePromotion !== null && row.daysSincePromotion >= 90 && row.state !== 'SPAATZ_COMPLETE'
  return true
}
