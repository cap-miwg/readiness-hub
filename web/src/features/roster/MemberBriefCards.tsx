import type { ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { CadetRow, SeniorLevelId, SeniorRow } from '@shared/contracts'
import { VerdictMark } from '../../components/ui'
import LevelStrip from '../members/LevelStrip'
import CadetNextBar from '../members/CadetNextBar'
import { achievementDisplayName } from '../members/cadetAchievements'
import {
  CADET_STATE_META, LEVEL_META, LEVEL_STATUS_META, cadetBlockerOf, fmtDate,
  levelProgressOf, primaryDutyOf, primaryTrackOf, seniorMissingTrackOf, trackTitleCase,
} from '../members/shared'

const kicker = 'text-[11px] font-medium uppercase tracking-[0.14em] text-ink2'
const card = 'flex h-full min-w-0 flex-col rounded-2xl border border-hairline bg-paper p-5 transition-colors hover:border-symbol/40 focus-within:border-symbol'

function Identity({ row, charter, onOpen }: {
  row: SeniorRow | CadetRow; charter: string; onOpen: () => void
}) {
  const name = row.fullName || `${row.nameLast}, ${row.nameFirst}`
  const initials = `${row.nameFirst.charAt(0)}${row.nameLast.charAt(0)}`.toUpperCase() || '?'
  return (
    <header className="flex items-start gap-3">
      <span aria-hidden="true" className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sunken font-display text-xl font-semibold text-ink2">
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onOpen} aria-label={`Open record for ${name}`} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md text-left focus-visible:ring-2 focus-visible:ring-symbol focus-visible:ring-offset-2">
          <span className="min-w-0 break-words font-display text-[23px] font-semibold leading-6 text-ink">{name}</span>
          <ArrowUpRight size={17} aria-hidden="true" className="shrink-0 text-ink2" />
        </button>
        <p className="mt-0.5 text-xs text-ink2">{row.rank || 'Grade not recorded'} <span aria-hidden="true">·</span> <span className="tabular-nums">CAPID {row.capid}</span></p>
        <p className="mt-1 break-words text-xs text-ink2">{charter || 'Unit not recorded'}</p>
      </div>
    </header>
  )
}

function ContextLine({ label, children }: { label: string; children: ReactNode }) {
  return <p className="text-xs leading-5 text-ink"><span className="mr-2 text-ink2">{label}</span>{children}</p>
}

/** ES facts remain separate from promotion eligibility; neither implies the other. */
function EsContext({ row }: { row: SeniorRow | CadetRow }) {
  const facts = [`${row.esCounts.active} active ES`, `${row.esCounts.training} in training`]
  if (row.esCounts.notApproved > 0) facts.push(`${row.esCounts.notApproved} not approved`)
  if (row.esCounts.missing > 0) facts.push(`${row.esCounts.missing} not recorded`)
  if ('setRated' in row && row.setRated) facts.push('SET rated')
  return <p className="text-xs leading-5 text-ink2">{facts.join(' · ')}</p>
}

export interface SeniorBriefCardProps {
  row: SeniorRow
  charter: string
  onOpen: () => void
  onLevel: (id: SeniorLevelId) => void
}

export function SeniorBriefCard({ row, charter, onOpen, onLevel }: SeniorBriefCardProps) {
  // Show the first unfinished level in program order. Missing records remain
  // unknown, and never allow a partial payload to imply all levels completed.
  const next = LEVEL_META.find(meta => levelProgressOf(row.levelProgress, meta.id)?.status !== 'completed')
  const progress = next ? levelProgressOf(row.levelProgress, next.id) : null
  const duty = primaryDutyOf(row.duties)
  const track = primaryTrackOf(row.tracks)
  const missingTrack = seniorMissingTrackOf(row)
  const expired = row.esCounts.expired
  const esFinding = [expired > 0 ? `${expired} expired ES` : '', row.esExpiringCount > 0 ? `${row.esExpiringCount} expiring` : ''].filter(Boolean).join(' · ')
  const taskProgress = progress !== null && progress.totalReq > 0
  const percent = progress === null ? 0 : Math.max(0, Math.min(100, progress.percent))

  return (
    <article className={card} data-testid={`brief-card-${row.capid}`}>
      <Identity row={row} charter={charter} onOpen={onOpen} />
      <section className="mt-4 border-t border-hairline pt-3" aria-label={`Education and training next step for ${row.nameFirst} ${row.nameLast}, ${row.capid}`}>
        <p className={kicker}>Next step · Education &amp; training</p>
        <h3 className="mt-1.5 font-display text-xl font-semibold leading-6 text-ink">{next ? next.name : 'All E&T stages complete'}</h3>
        <p className="mt-1 text-xs leading-5 text-ink2">{next
          ? progress === null ? 'Level progress not recorded'
            : progress.approvalStatus === 'disapproved' ? 'Approval disapproved · review the level record'
              : progress.status === 'pending' ? 'Submitted · awaiting approval'
              : LEVEL_STATUS_META[progress.status].label
          : 'Completion recorded across the full E&T sequence'}</p>
        {taskProgress && (
          <div className="mt-3">
            <div role="progressbar" aria-label={`${next?.name} required tasks`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${progress.totalComp} of ${progress.totalReq} required tasks complete`} className="h-1.5 overflow-hidden rounded-full bg-gray20">
              <div className="h-full rounded-full bg-symbol" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1.5 text-xs tabular-nums text-ink2">{progress.totalComp} of {progress.totalReq} required tasks complete</p>
          </div>
        )}
        <div className="mt-2">
          {row.levelProgress !== null ? <LevelStrip levelProgress={row.levelProgress} capid={row.capid} onLevelClick={onLevel} /> : (
            <div className="flex flex-wrap gap-1" aria-label="Education and training levels">
              {LEVEL_META.map(meta => <button key={meta.id} type="button" onClick={() => onLevel(meta.id)} aria-label={`${meta.name}, progress not recorded`} className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-dashed border-hairline text-xs text-ink2 hover:border-symbol focus-visible:ring-2 focus-visible:ring-symbol">{meta.label}</button>)}
            </div>
          )}
        </div>
      </section>
      <div className="my-3 space-y-1.5">
        <ContextLine label="Duty">{duty ? `${duty.asst ? 'Assistant ' : ''}${trackTitleCase(duty.duty)}${duty.heldAtOrgid !== row.orgid ? ' · cross-unit' : ''}` : 'No duty assignment recorded'}{row.duties.length > 1 && <span className="text-ink2"> · +{row.duties.length - 1} more</span>}</ContextLine>
        <ContextLine label="Track">{track ? `${trackTitleCase(track.track)} · ${track.trackLevel === 'NONE' ? 'Enrolled, unrated' : trackTitleCase(track.trackLevel)}` : 'No specialty track recorded'}{row.tracks.length > 1 && <span className="text-ink2"> · +{row.tracks.length - 1} more</span>}</ContextLine>
        {missingTrack && <p className="text-xs leading-5 text-ink2">Duty-track gap: {trackTitleCase(missingTrack.track)} enrollment not recorded for {trackTitleCase(missingTrack.duty)}.</p>}
      </div>
      <footer className="mt-auto space-y-2.5 border-t border-hairline pt-3">
        <EsContext row={row} />
        {(row.promotable || esFinding !== '') && <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
          {row.promotable && <VerdictMark kind="plan" label={row.promotion?.nextRank ? `Eligible for ${row.promotion.nextRank}` : 'Eligible for promotion'} />}
          {esFinding !== '' && <VerdictMark kind={expired > 0 ? 'action' : 'watch'} label={esFinding} />}
        </div>}
      </footer>
    </article>
  )
}

export interface CadetBriefCardProps {
  row: CadetRow
  charter: string
  todayIso: string
  onOpen: () => void
}

export function CadetBriefCard({ row, charter, todayIso, onOpen }: CadetBriefCardProps) {
  const complete = row.state === 'SPAATZ_COMPLETE'
  const blocker = cadetBlockerOf(row, todayIso)
  const state = CADET_STATE_META[row.state]
  const duty = row.duties.find(item => !item.asst) ?? row.duties[0]
  const hasRequirements = row.nextReqSummary !== null && row.nextReqSummary.length > 0
  const timePending = row.tigCompleteOn !== null && row.tigCompleteOn > todayIso
  const guidance = complete ? 'Final cadet milestone recorded complete'
    : row.state === 'READY' ? 'Eligible now · awaiting promotion approval'
      : blocker?.label === 'HFZ' ? blocker.title
        : timePending ? `Time in grade completes ${fmtDate(row.tigCompleteOn)}`
          : row.state === 'TIME_PENDING' ? 'Time requirement pending; completion date not recorded'
            : row.state === 'NEARLY_READY' ? 'Review the remaining requirements in the member record'
              : row.state === 'NOT_STARTED' ? 'Review requirements to plan the next achievement'
                : 'Continue the remaining achievement requirements'

  return (
    <article className={card} data-testid={`brief-card-${row.capid}`}>
      <Identity row={row} charter={charter} onOpen={onOpen} />
      <section className="mt-4 border-t border-hairline pt-3" aria-label={`Cadet achievement next step for ${row.nameFirst} ${row.nameLast}, ${row.capid}`}>
        <p className={kicker}>{complete ? 'Cadet milestone' : 'Next step · Cadet achievement'}</p>
        <h3 className="mt-1.5 font-display text-xl font-semibold leading-6 text-ink">{complete ? achievementDisplayName(21) : row.nextAchvId !== null ? achievementDisplayName(row.nextAchvId) : 'Next achievement not recorded'}</h3>
        {!complete && <div className="mt-3">
          {hasRequirements ? <><CadetNextBar summary={row.nextReqSummary} capid={row.capid} /><p className="mt-1.5 text-xs text-ink2">Next-achievement requirements complete</p></> : <p className="text-xs text-ink2">Requirement progress not recorded</p>}
        </div>}
        <p className="mt-3 text-sm leading-5 text-ink">{guidance}</p>
        {!complete && blocker?.label === 'HFZ' && timePending && <p className="mt-1.5 text-xs text-ink2">Time in grade also pending until {fmtDate(row.tigCompleteOn)}</p>}
      </section>
      <div className="my-3 space-y-1.5">
        <ContextLine label="Last promotion">{row.daysSincePromotion !== null ? `${row.daysSincePromotion} days ago` : row.lastPromotionOn !== null ? fmtDate(row.lastPromotionOn) : 'Not recorded'}</ContextLine>
        {duty && <ContextLine label="Duty">{duty.asst ? 'Assistant ' : ''}{trackTitleCase(duty.duty)}{duty.heldAtOrgid !== row.orgid ? ' · cross-unit' : ''}{row.duties.length > 1 && <span className="text-ink2"> · +{row.duties.length - 1} more</span>}</ContextLine>}
        {(row.honorCredit || row.honorCreditCount > 0) && <p className="text-xs text-ink2">{row.honorCreditCount > 0 ? `${row.honorCreditCount} honor credit${row.honorCreditCount === 1 ? '' : 's'} earned` : 'Honor credit recorded'}</p>}
      </div>
      <footer className="mt-auto space-y-2.5 border-t border-hairline pt-3">
        <EsContext row={row} />
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
          <VerdictMark kind={state.kind} label={state.label} />
          {row.esCounts.expired > 0 ? <VerdictMark kind="action" label={`${row.esCounts.expired} expired ES`} />
            : blocker?.label === 'HFZ' ? <VerdictMark kind="watch" label={row.hfzValidUntil === null ? 'HFZ not recorded' : 'HFZ lapsed'} /> : null}
        </div>
      </footer>
    </article>
  )
}
