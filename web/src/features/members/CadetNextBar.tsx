import clsx from 'clsx'
import type { CadetNextReqSummaryItem } from '@shared/contracts'
import {
  CADET_REQ_GROUP_LABELS,
  CADET_REQ_GROUP_ORDER,
  type CadetReqGroupId,
} from './cadetAchievements'

/*
 * The compact roster echo of RequirementBar (the profile's segmented next
 * achievement bar): one unbroken run of equal segments, one per requirement,
 * in program order, plus a tiny N/M. A completed segment fills Symbol Blue; a
 * pending one stays a muted hairline fill. The run's length is the workload
 * (magnitude reads by size), and its fill is the progress. The grouping gaps
 * that split the modal's bar by category stay in the modal, where the label
 * row that decodes them lives; at roster scale they were undecodable noise
 * between rows. Built from the slim nextReqSummary the server derives at
 * request time, so no detail payload is loaded for the roster.
 */

export interface CadetNextBarProps {
  summary: readonly CadetNextReqSummaryItem[] | null
  capid: number
}

const ORDER_INDEX = new Map<string, number>(
  CADET_REQ_GROUP_ORDER.map((id, i) => [id as string, i]),
)

export default function CadetNextBar({ summary, capid }: CadetNextBarProps) {
  if (summary === null || summary.length === 0) {
    return <span className="text-xs text-ink2">-</span>
  }

  const total = summary.length
  const done = summary.filter(r => r.completed).length

  // Segments still sit in canonical program order (unknown categories trail),
  // so the run reads in the same sequence as the modal's grouped bar; the sort
  // is stable, so order within a category follows the array.
  const ordered = [...summary].sort(
    (a, b) => (ORDER_INDEX.get(a.category) ?? 99) - (ORDER_INDEX.get(b.category) ?? 99),
  )

  // The category breakdown the gaps used to imply, kept on hover.
  const byCategory = new Map<string, { done: number; total: number }>()
  for (const req of ordered) {
    const tally = byCategory.get(req.category) ?? { done: 0, total: 0 }
    tally.total++
    if (req.completed) tally.done++
    byCategory.set(req.category, tally)
  }
  const title = [...byCategory.entries()]
    .map(
      ([category, tally]) =>
        `${CADET_REQ_GROUP_LABELS[category as CadetReqGroupId] ?? category}: ${tally.done}/${tally.total}`,
    )
    .join(' · ')

  return (
    <div className="flex items-center gap-2" data-testid={`cadet-nextbar-${capid}`}>
      <div
        className="flex max-w-[160px] items-stretch gap-0.5"
        role="img"
        aria-label={`${done} of ${total} next-achievement requirements complete`}
        title={title}
      >
        {ordered.map((req, i) => (
          <div
            key={`${req.key}-${i}`}
            className={clsx('h-2.5 w-2.5 rounded-sm', req.completed ? 'bg-symbol' : 'bg-gray20')}
          />
        ))}
      </div>
      <span className="tnum shrink-0 text-xs text-ink2">
        {done}/{total}
      </span>
    </div>
  )
}
