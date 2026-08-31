import clsx from 'clsx'
import type { CadetNextReqSummaryItem } from '@shared/contracts'
import {
  CADET_REQ_GROUP_LABELS,
  CADET_REQ_GROUP_ORDER,
  type CadetReqGroupId,
} from './cadetAchievements'

/*
 * The compact roster echo of RequirementBar (the profile's segmented next
 * achievement bar): one row split into a segment per requirement, grouped by
 * category in program order, plus a tiny N/M. A completed segment fills Symbol
 * Blue; a pending one stays a muted hairline fill. Category is told apart by
 * grouping and order, never by a chromatic fill, so the roster reads as the
 * same calm system as the modal. Built from the slim nextReqSummary the server
 * derives at request time, so no detail payload is loaded for the roster.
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

  // Group by category, then order the groups by the canonical program order
  // (unknown categories trail). Segment order within a group follows the array.
  const groups = new Map<string, CadetNextReqSummaryItem[]>()
  for (const req of summary) {
    const list = groups.get(req.category)
    if (list) list.push(req)
    else groups.set(req.category, [req])
  }
  const orderedGroups = [...groups.entries()].sort(
    (a, b) => (ORDER_INDEX.get(a[0]) ?? 99) - (ORDER_INDEX.get(b[0]) ?? 99),
  )

  return (
    <div className="flex items-center gap-2" data-testid={`cadet-nextbar-${capid}`}>
      <div
        className="flex min-w-[84px] max-w-[160px] flex-1 items-stretch gap-1"
        role="img"
        aria-label={`${done} of ${total} next-achievement requirements complete`}
      >
        {orderedGroups.map(([category, reqs]) => {
          const label = CADET_REQ_GROUP_LABELS[category as CadetReqGroupId] ?? category
          const groupDone = reqs.filter(r => r.completed).length
          return (
            <div
              key={category}
              className="flex items-stretch gap-0.5"
              style={{ flexGrow: reqs.length, flexBasis: 0 }}
              title={`${label}: ${groupDone}/${reqs.length}`}
            >
              {reqs.map((req, i) => (
                <div
                  key={`${req.key}-${i}`}
                  className={clsx('h-2.5 flex-1 rounded-sm', req.completed ? 'bg-symbol' : 'bg-gray20')}
                />
              ))}
            </div>
          )
        })}
      </div>
      <span className="tnum shrink-0 text-xs text-ink2">
        {done}/{total}
      </span>
    </div>
  )
}
