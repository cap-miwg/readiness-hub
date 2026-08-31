import { groupCadetRequirements } from './cadetAchievements'
import type { ReqStatusJson } from './shared'

/*
 * The segmented requirement bar (v1's ComponentProgressBar, retold in Quiet
 * Authority tokens): one horizontal bar split into a segment per requirement of
 * the next achievement, grouped by category in program order. A completed
 * segment fills Symbol Blue; a pending one stays a muted hairline fill. Color is
 * a verdict, never a category: the categories are told apart by the short label
 * row beneath and by their grouping and order, not by chromatic fills (v1's
 * saturated per-category colors are deliberately dropped). Each segment carries
 * a title tooltip with the requirement label and value.
 */

export interface RequirementBarProps {
  requirements: readonly ReqStatusJson[]
  className?: string
}

export default function RequirementBar({ requirements, className }: RequirementBarProps) {
  if (requirements.length === 0) return null
  const groups = groupCadetRequirements(requirements)
  const total = requirements.length
  const done = requirements.filter(r => r.completed).length

  return (
    <div className={className} data-testid="cadet-requirement-bar">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="kicker text-ink">Requirement progress</span>
        <span className="tnum text-xs font-semibold text-ink2">
          {done} of {total} complete
        </span>
      </div>

      {/* The bar: one segment per requirement, grouped and sized by count.
          aria-label carries the summary; per-segment titles carry the detail. */}
      <div
        className="flex items-stretch gap-1.5"
        role="img"
        aria-label={`${done} of ${total} next-achievement requirements complete`}
      >
        {groups.map(group => (
          <div
            key={group.id}
            className="flex items-stretch gap-0.5"
            style={{ flexGrow: group.reqs.length, flexBasis: 0 }}
          >
            {group.reqs.map(req => (
              <div
                key={req.key}
                title={`${group.label} · ${req.label}${req.value !== null ? `: ${req.value}` : req.completed ? ': Complete' : ': Incomplete'}`}
                className={`h-2.5 flex-1 rounded-sm ${req.completed ? 'bg-symbol' : 'bg-gray20'}`}
              />
            ))}
          </div>
        ))}
      </div>

      {/* The category row, aligned to each group's span of the bar above. */}
      <div className="mt-1 flex items-baseline gap-1.5" aria-hidden>
        {groups.map(group => {
          const groupDone = group.reqs.filter(r => r.completed).length
          return (
            <div
              key={group.id}
              className="tnum min-w-0 truncate text-[10px] leading-tight text-ink2"
              style={{ flexGrow: group.reqs.length, flexBasis: 0 }}
            >
              {group.short} {groupDone}/{group.reqs.length}
            </div>
          )
        })}
      </div>
    </div>
  )
}
