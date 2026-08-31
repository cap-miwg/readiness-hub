import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { Check, Circle } from 'lucide-react'
import type { EsPrereqNodeDto, MemberEsTreeResponse } from '@shared/contracts'
import { apiFetch, type ApiError } from '../../api/client'
import { Banner, Modal, Spinner } from '../../components/ui'
import { fmtDate } from './shared'

/*
 * The ES skill-tree modal (v1 ServicesESDataService drill-down, retold in
 * Quiet Authority): one Emergency Services qualification's prerequisite tree
 * and its per-step training tasks, each a Home-grammar checklist line (Symbol
 * Blue check when held or complete, muted circle when not). Everything is
 * fetched lazily from /api/members/:capid/es/:achvId/tree when the modal opens.
 *
 * Eligibility here is achievement-based only. The age-based special
 * prerequisites in the domain layer carry v1's values marked [unverified]
 * against CAPR 60-3, so no age pass or fail is asserted; the summary is framed
 * as records to verify in eServices, never as a hard requirement check.
 */

const MICRO_LABEL = 'font-display text-[11px] font-semibold uppercase tracking-[0.08em]'

/** One prerequisite, indented by depth: held check or muted pending circle. */
function PrereqNode({ node, depth }: { node: EsPrereqNodeDto; depth: number }) {
  return (
    <>
      <div
        className="flex items-start gap-2 border-b border-hairline py-2"
        style={{ paddingLeft: `${depth * 1.25}rem` }}
      >
        {node.held ? (
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-symbol" aria-hidden />
        ) : (
          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
        )}
        <div className="min-w-0">
          <div className={clsx('text-sm', node.held ? 'font-medium text-ink' : 'text-ink2')}>
            {node.name}
            <span className="sr-only">{node.held ? ': held' : ': not held'}</span>
          </div>
          <div className="tnum text-[11px] text-ink2">
            {node.functionalArea ?? 'General'}
            {node.note !== undefined && <span> · {node.note}</span>}
          </div>
        </div>
      </div>
      {node.prerequisites.map((child, i) => (
        <PrereqNode key={`${child.achvId}-${i}`} node={child} depth={depth + 1} />
      ))}
    </>
  )
}

export interface EsSkillTreeModalProps {
  capid: number | null
  achvId: number | null
  /** Qualification display name for the title, e.g. "GTL - Ground Team Leader". */
  qualName: string
  /** Member display name for the title, e.g. "Maj Doe, Jane". */
  memberName: string
  onClose: () => void
  /** Stack above an already-open modal (the profile modal). */
  elevated?: boolean
}

export default function EsSkillTreeModal({
  capid,
  achvId,
  qualName,
  memberName,
  onClose,
  elevated,
}: EsSkillTreeModalProps) {
  const open = capid !== null && achvId !== null

  const q = useQuery<MemberEsTreeResponse, ApiError>({
    queryKey: ['member-es-tree', capid, achvId],
    queryFn: () => apiFetch<MemberEsTreeResponse>(`/api/members/${capid}/es/${achvId}/tree`),
    enabled: open,
    staleTime: 60_000,
  })

  const detail = q.data !== undefined && q.data.achvId === achvId ? q.data : undefined
  const title = `${qualName} · ${memberName}`
  const hasPrereqs = detail !== undefined && detail.prerequisites.length > 0
  const hasSteps = detail !== undefined && detail.steps.length > 0

  return (
    <Modal open={open} onClose={onClose} title={title} size="xl" elevated={elevated}>
      <div data-testid="es-skill-tree-modal" className="space-y-5">
        {q.isPending && open ? (
          <div className="flex justify-center py-8">
            <Spinner label="Loading skill tree..." />
          </div>
        ) : q.error ? (
          <Banner kind="error">Could not load skill tree: {q.error.message}</Banner>
        ) : detail === undefined ? (
          <p className="text-sm text-ink2">No skill-tree detail is available for this qualification.</p>
        ) : (
          <>
            <div className="rounded-lg bg-sunken p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="kicker text-ink2">Prerequisites on record</span>
                {detail.eligible ? (
                  <span className={clsx('inline-flex items-center gap-1 text-ink', MICRO_LABEL)}>
                    <Check className="h-3.5 w-3.5 text-symbol" aria-hidden /> Met
                  </span>
                ) : (
                  <span className={clsx('text-ink2', MICRO_LABEL)}>Outstanding</span>
                )}
              </div>
              {detail.eligible ? (
                <p className="mt-2 text-sm text-ink2">
                  {hasPrereqs
                    ? 'Every prerequisite qualification is held on record.'
                    : 'No prerequisite qualifications are recorded for this qualification.'}
                </p>
              ) : (
                <p className="mt-2 text-sm text-ink2">
                  Not yet held on record: {detail.reasons.join(', ')}.
                </p>
              )}
              <p className="mt-1 text-[11px] text-ink2">
                Based on Emergency Services records. Age and currency requirements are not checked
                here; verify eligibility in eServices.
              </p>
            </div>

            {hasPrereqs && (
              <div>
                <div className="kicker mb-1.5 text-ink">Prerequisite tree</div>
                <div data-testid="es-prereq-tree">
                  {detail.prerequisites.map((node, i) => (
                    <PrereqNode key={`${node.achvId}-${i}`} node={node} depth={0} />
                  ))}
                </div>
              </div>
            )}

            {hasSteps && (
              <div>
                <div className="kicker mb-1.5 text-ink">Training tasks by step</div>
                <div className="space-y-5" data-testid="es-task-steps">
                  {detail.steps.map(step => {
                    const done = step.tasks.filter(t => t.completed).length
                    return (
                      <div key={step.stepId}>
                        <div className="flex items-baseline justify-between gap-2 border-b border-hairline pb-1">
                          <span className="font-display text-sm font-semibold text-ink">
                            {step.stepName}
                          </span>
                          <span className="tnum text-xs text-ink2">
                            {done} / {step.tasks.length}
                          </span>
                        </div>
                        <div className="sm:grid sm:grid-cols-2 sm:gap-x-8">
                          {step.tasks.length === 0 ? (
                            <p className="py-2 text-xs text-ink2">No tasks listed for this step.</p>
                          ) : (
                            step.tasks.map(t => (
                              <div
                                key={t.taskId}
                                className="flex items-start gap-2 border-b border-hairline py-2 last:border-b-0"
                              >
                                {t.completed ? (
                                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-symbol" aria-hidden />
                                ) : (
                                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={clsx(
                                      'text-sm',
                                      t.completed ? 'font-medium text-ink' : 'text-ink2',
                                    )}
                                  >
                                    {t.taskName}
                                    <span className="sr-only">
                                      {t.completed ? ': complete' : ': incomplete'}
                                    </span>
                                  </div>
                                  <div className="tnum text-[11px] text-ink2">
                                    {t.functionalArea ?? 'General'}
                                    {t.completedDate !== null && (
                                      <span> · Completed {fmtDate(t.completedDate)}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {!hasPrereqs && !hasSteps && (
              <p className="text-sm text-ink2">
                No prerequisite or task detail is recorded for this qualification.
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
