import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { Check, Circle } from 'lucide-react'
import type { MemberAchievementDetailResponse } from '@shared/contracts'
import { apiFetch, type ApiError } from '../../api/client'
import { Banner, Button, Modal, Spinner } from '../../components/ui'
import RecordSummary from './RecordSummary'
import { groupCadetRequirements } from './cadetAchievements'

/*
 * The cadet achievement detail modal (parallel to the E&T Level Detail modal):
 * one cadet achievement's requirement checklist, grouped by category in program
 * order (Home-grammar checklist lines, Symbol Blue check when done, muted circle
 * when not). The per-requirement breakdown is fetched lazily from
 * /api/members/:capid/achievement/:achievementId when the modal opens.
 */

export interface AchievementDetailModalProps {
  capid: number | null
  achievementId: number | null
  /** Member display name for the title, e.g. "C/SSgt Doe, Jane". */
  memberName: string
  onClose: () => void
  /** Stack above an already-open modal (the profile modal). */
  elevated?: boolean
}

export default function AchievementDetailModal({
  capid,
  achievementId,
  memberName,
  onClose,
  elevated,
}: AchievementDetailModalProps) {
  const open = capid !== null && achievementId !== null

  const q = useQuery<MemberAchievementDetailResponse, ApiError>({
    queryKey: ['member-achievement', capid, achievementId],
    queryFn: () =>
      apiFetch<MemberAchievementDetailResponse>(
        `/api/members/${capid}/achievement/${achievementId}`,
      ),
    enabled: open,
    staleTime: 60_000,
  })

  const detail = q.data !== undefined && q.data.achievementId === achievementId ? q.data : undefined
  const heading = detail?.name ?? (achievementId !== null ? `Achievement ${achievementId}` : 'Achievement')
  const groups = detail !== undefined ? groupCadetRequirements(detail.requirements) : []

  return (
    <Modal open={open} onClose={onClose} title={heading} description={memberName} size="xl" elevated={elevated}>
      <div data-testid="cadet-achievement-modal" className="space-y-4">
        {q.isPending && open ? (
          <div className="flex justify-center py-8">
            <Spinner label="Loading achievement detail..." />
          </div>
        ) : q.error ? (
          <Banner kind="error">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Could not load achievement detail: {q.error.message}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => { if (!q.isFetching) void q.refetch() }}
                aria-disabled={q.isFetching || undefined}
                aria-busy={q.isFetching || undefined}
              >
                Retry achievement detail
              </Button>
            </div>
          </Banner>
        ) : detail === undefined ? (
          <p className="text-sm text-ink2">No requirement detail is available for this achievement.</p>
        ) : (
          <>
            <RecordSummary
              eyebrow="Achievement record"
              status={<span className="kicker text-ink">{detail.approved ? 'Approval recorded' : 'Approval not recorded'}</span>}
              title={detail.total > 0 ? `${detail.completed} of ${detail.total} requirements complete` : 'No requirement detail recorded'}
              progress={detail.total > 0 ? detail.completionPercent : undefined}
            >
              {detail.rank !== null && <p>Associated grade: {detail.rank}</p>}
              <p>{detail.approved ? 'Approval is recorded for this achievement.' : 'Review the recorded requirements below.'}</p>
            </RecordSummary>

            {groups.length === 0 ? (
              <p className="text-sm text-ink2">No requirements are recorded for this achievement.</p>
            ) : (
              <div className="space-y-6" data-testid="cadet-achievement-groups">
                {groups.map(group => (
                  <div key={group.id}>
                    <div className="flex items-baseline justify-between gap-3 border-b-2 border-hairline pb-2">
                      <span className="font-display text-base font-semibold text-ink">
                        {group.label}
                      </span>
                      <span className="tnum text-xs text-ink2">
                        {group.reqs.filter(r => r.completed).length} / {group.reqs.length}
                      </span>
                    </div>
                    <div className="sm:grid sm:grid-cols-2 sm:gap-x-8">
                      {group.reqs.map(req => (
                        <div
                          key={req.key}
                          className="flex items-start gap-3 border-b border-hairline py-3 last:border-b-0"
                        >
                          {req.completed ? (
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-symbol" aria-hidden />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                          )}
                          <div className="min-w-0">
                            <div
                              className={clsx(
                                'text-sm',
                                req.completed ? 'font-medium text-ink' : 'text-ink2',
                              )}
                            >
                              {req.label}
                              <span className="sr-only">
                                {req.completed ? ': complete' : ': incomplete'}
                              </span>
                            </div>
                            {req.value !== null && (
                              <div className="tnum text-xs text-ink2">{req.value}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
