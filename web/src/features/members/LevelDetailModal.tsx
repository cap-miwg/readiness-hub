import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { Check, Circle } from 'lucide-react'
import type { MemberLevelDetailResponse, SeniorLevelId } from '@shared/contracts'
import { apiFetch, type ApiError } from '../../api/client'
import { Banner, Modal, ProgressBar, Spinner, VerdictMark } from '../../components/ui'
import {
  LEVEL_META,
  LEVEL_STATUS_META,
  fmtDate,
  type LevelProgressJson,
  type LevelStatusJson,
} from './shared'

/*
 * The Level Detail modal (v1 ModalLevelDetail, retold in Quiet Authority): a
 * status header for one E&T level, then its requirement groups and the task
 * rows inside them, each a Home-grammar checklist line (Symbol Blue check when
 * done, muted circle when not). The per-task breakdown is fetched lazily from
 * /api/members/:capid/level/:levelId; the summary already on the roster row is
 * shown immediately and stands in if that fetch has not returned.
 */

const MICRO_LABEL = 'font-display text-[13px] font-semibold uppercase tracking-[0.06em]'

function StatusMark({ status }: { status: LevelStatusJson }) {
  const meta = LEVEL_STATUS_META[status]
  if (status === 'completed') {
    return (
      <span className={clsx('inline-flex items-center gap-1 text-ink', MICRO_LABEL)}>
        <Check className="h-4 w-4 text-symbol" aria-hidden /> {meta.label}
      </span>
    )
  }
  if (meta.kind === 'plan' || meta.kind === 'watch' || meta.kind === 'action') {
    return <VerdictMark kind={meta.kind} label={<span className={MICRO_LABEL}>{meta.label}</span>} />
  }
  return <span className={clsx('text-ink2', MICRO_LABEL)}>{meta.label}</span>
}

function contextMessage(
  status: LevelStatusJson,
  totalComp: number,
  totalReq: number,
  legacy: boolean,
): string {
  switch (status) {
    case 'completed':
      return legacy ? 'Completed on a legacy award on file.' : 'All requirements complete.'
    case 'ready':
      return 'All required tasks complete. Ready to submit for approval.'
    case 'pending':
      return 'Submitted. Awaiting approval.'
    case 'in-progress':
      return `${totalComp} of ${totalReq} required tasks complete.`
    case 'not-started':
      return 'Not started.'
  }
}

export interface LevelDetailModalProps {
  capid: number | null
  levelId: SeniorLevelId | null
  /** Member display name for the title, e.g. "Doe, Jane" or "Maj Doe, Jane". */
  memberName: string
  /** Summary already on the row; header falls back to this before the fetch. */
  aggregate?: LevelProgressJson | null
  onClose: () => void
  /** Stack above an already-open modal (the profile modal). */
  elevated?: boolean
}

export default function LevelDetailModal({
  capid,
  levelId,
  memberName,
  aggregate,
  onClose,
  elevated,
}: LevelDetailModalProps) {
  const open = capid !== null && levelId !== null

  const q = useQuery<MemberLevelDetailResponse, ApiError>({
    queryKey: ['member-level', capid, levelId],
    queryFn: () => apiFetch<MemberLevelDetailResponse>(`/api/members/${capid}/level/${levelId}`),
    enabled: open,
    staleTime: 60_000,
  })

  const detail = q.data !== undefined && q.data.levelId === levelId ? q.data : undefined
  const levelName = LEVEL_META.find(m => m.id === levelId)?.name ?? detail?.name ?? 'Level'
  const title = `${levelName} · ${memberName}`

  const status: LevelStatusJson = detail?.status ?? aggregate?.status ?? 'not-started'
  const percent = detail?.percent ?? aggregate?.percent ?? 0
  const totalComp = detail?.totalComp ?? aggregate?.totalComp ?? 0
  const totalReq = detail?.totalReq ?? aggregate?.totalReq ?? 0
  const date = detail?.date ?? aggregate?.date ?? null
  const legacy = detail?.legacy ?? aggregate?.legacy ?? false
  const groups = detail?.groups ?? []

  return (
    <Modal open={open} onClose={onClose} title={title} size="xl" elevated={elevated}>
      <div data-testid="level-detail-modal" className="space-y-4">
        <div className="rounded-lg bg-sunken p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="kicker text-ink2">Level status</span>
            <StatusMark status={status} />
          </div>
          {/* Decorative: the fraction or completion date printed beneath
              states the figure, so the bar is hidden from assistive tech. */}
          <ProgressBar className="mt-2" value={percent} decorative />
          {/* A completed level is done however many required tasks were logged
              against it, so the fraction gives way to the completion date. */}
          <div className="tnum mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-ink2">
            {status === 'completed' ? (
              // The legacy-award case is spelled out by contextMessage below.
              <span>{date !== null ? `Completed ${fmtDate(date)}` : 'Completed'}</span>
            ) : (
              <>
                <span>
                  {totalReq > 0
                    ? `${totalComp} of ${totalReq} required tasks`
                    : legacy
                      ? 'Legacy award'
                      : 'No task data'}
                </span>
                {date !== null && <span>Completed {fmtDate(date)}</span>}
              </>
            )}
          </div>
          <p className="mt-2 text-sm text-ink2">
            {contextMessage(status, totalComp, totalReq, legacy)}
          </p>
        </div>

        {q.isPending && open ? (
          <div className="flex justify-center py-8">
            <Spinner label="Loading level detail..." />
          </div>
        ) : q.error ? (
          <div className="space-y-2">
            <Banner kind="error">Could not load per-task detail: {q.error.message}</Banner>
            <p className="text-sm text-ink2">The summary above still applies.</p>
          </div>
        ) : groups.length === 0 ? (
          <p className="text-sm text-ink2">
            {legacy
              ? 'This level is credited by a legacy award, so per-task detail is not tracked.'
              : 'No requirement groups are recorded for this level.'}
          </p>
        ) : (
          <div className="space-y-5" data-testid="level-detail-groups">
            {groups.map((g, gi) => (
              <div key={`${g.groupName}-${gi}`}>
                <div className="flex items-baseline justify-between gap-2 border-b border-hairline pb-1">
                  <span className="font-display text-sm font-semibold text-ink">{g.groupName}</span>
                  <span className="tnum text-xs text-ink2">
                    {g.completedCount} / {g.required}
                  </span>
                </div>
                <div className="sm:grid sm:grid-cols-2 sm:gap-x-8">
                  {g.tasks.length === 0 ? (
                    <p className="py-2 text-xs text-ink2">No tasks listed for this group.</p>
                  ) : (
                    g.tasks.map(t => (
                      <div
                        key={t.taskId}
                        className="flex items-start gap-2 border-b border-hairline py-2 last:border-b-0"
                      >
                        {t.completed ? (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-symbol" aria-hidden />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                        )}
                        <div className="min-w-0">
                          <div
                            className={clsx('text-sm', t.completed ? 'font-medium text-ink' : 'text-ink2')}
                          >
                            {t.taskName}
                            <span className="sr-only">{t.completed ? ': complete' : ': incomplete'}</span>
                          </div>
                          {t.description !== null && t.description !== '' && (
                            <div className="text-xs text-ink2">{t.description}</div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
