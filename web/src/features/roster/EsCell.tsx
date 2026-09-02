import { ShieldCheck } from 'lucide-react'
import type { EsCounts } from '@shared/contracts'
import { VerdictMark } from '../../components/ui'

/*
 * The one ES column drawing, shared by the senior and cadet rosters so the
 * same esCounts shape never reads two ways. Magnitude is SHAPE and COUNT
 * (filled square = active, hairline square = in training) in Symbol Blue;
 * hue stays reserved for the verdicts the column carries (scarlet = expired,
 * AF-yellow diamond = expiring soon) and the Symbol-Blue evaluator mark.
 */

// Cap on ES status squares before an overflow count keeps the cell compact.
const ES_SQUARE_CAP = 8

export interface EsCellProps {
  counts: EsCounts
  /** Quals inside the expiring-soon window; omit on rosters that lack it. */
  expiringCount?: number
  /** Skills-evaluator (SET) rating; omit on rosters that lack it. */
  setRated?: boolean
  testId?: string
  setTestId?: string
}

export default function EsCell({
  counts,
  expiringCount = 0,
  setRated = false,
  testId,
  setTestId,
}: EsCellProps) {
  const active = Math.max(0, counts.active)
  const training = Math.max(0, counts.training)
  const expired = Math.max(0, counts.expired)
  const expiring = Math.max(0, expiringCount)
  // Active fills first, then training, within the square cap.
  const shownActive = Math.min(active, ES_SQUARE_CAP)
  const shownTraining = Math.min(training, Math.max(0, ES_SQUARE_CAP - shownActive))
  const overflow = active + training - (shownActive + shownTraining)

  if (active + training + expired + expiring === 0 && !setRated) {
    return <span className="text-xs text-ink2">-</span>
  }

  const title = [
    `${active} active`,
    `${training} training`,
    `${expired} expired`,
    ...(expiring > 0 ? [`${expiring} expiring soon`] : []),
    ...(setRated ? ['skills evaluator (SET)'] : []),
  ].join(', ')

  return (
    <div
      className="flex flex-wrap items-center gap-x-2 gap-y-0.5"
      data-testid={testId}
      title={title}
    >
      {shownActive + shownTraining > 0 && (
        <span className="inline-flex items-center">
          <span className="flex items-center gap-0.5" aria-hidden>
            {Array.from({ length: shownActive }, (_, i) => (
              <span key={`a${i}`} className="h-2 w-2 rounded-[1px] bg-symbol" />
            ))}
            {Array.from({ length: shownTraining }, (_, i) => (
              <span key={`t${i}`} className="h-2 w-2 rounded-[1px] border border-hairline" />
            ))}
            {overflow > 0 && <span className="ml-0.5 text-[11px] text-ink2">+{overflow}</span>}
          </span>
          <span className="sr-only">
            {active} active, {training} in training
          </span>
        </span>
      )}
      {expired > 0 && (
        <VerdictMark kind="action" label={<span className="tnum text-xs">{expired} expired</span>} />
      )}
      {expiring > 0 && (
        <VerdictMark kind="watch" label={<span className="tnum text-xs">{expiring} expiring</span>} />
      )}
      {setRated && (
        <span className="inline-flex items-center" data-testid={setTestId}>
          {/* The shield is the evaluator's own glyph; the star stays the cadet
              roster's honor-credit mark so one icon never carries two meanings. */}
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-symbol" aria-hidden />
          <span className="sr-only">Skills evaluator (SET)</span>
        </span>
      )}
    </div>
  )
}
