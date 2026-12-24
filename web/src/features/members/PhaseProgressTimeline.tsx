import clsx from 'clsx'
import { Star } from 'lucide-react'
import {
  CADET_ACHIEVEMENT_TO_RANK,
  CADET_MILESTONES,
  CADET_PHASE_DEFS,
  achievementDisplayName,
  milestoneAwardMatches,
  publicAchievementNumber,
} from './cadetAchievements'
import { fmtDate, type CadetDetailJson } from './shared'

/*
 * The cadet phase-progression timeline (v1's five-phase promotion ladder, retold
 * in Quiet Authority tokens): a vertical rail of the five program phases, each
 * listing its achievements as small chips. An approved achievement fills Symbol
 * Blue; the next one is a Symbol Blue outline; a milestone chip carries a hairline
 * ring; an honor-credit achievement carries a muted star. Color is a verdict, so
 * the star is ink-muted, never a saturated gold. Built entirely from data already
 * on the profile payload (approvedAchievements, honorCreditAchievements,
 * milestoneAwards, phase); no birthdate-derived signal is surfaced.
 */

const R = 8

type PhaseStatus = 'completed' | 'current' | 'later'

function PhaseNode({ status }: { status: PhaseStatus }) {
  const common = { width: 18, height: 18, viewBox: '0 0 20 20', className: 'shrink-0' }
  if (status === 'completed') {
    return (
      <svg {...common} aria-hidden>
        <circle cx={10} cy={10} r={R} fill="var(--cap-symbol-blue)" />
        <path
          d="M6.5 10.2 l2.2 2.2 L14 7.5"
          fill="none"
          stroke="var(--paper)"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (status === 'current') {
    return (
      <svg {...common} aria-hidden>
        <circle cx={10} cy={10} r={R} fill="var(--paper)" stroke="var(--cap-symbol-blue)" strokeWidth={1.6} />
        <circle cx={10} cy={10} r={2.8} fill="var(--cap-symbol-blue)" />
      </svg>
    )
  }
  return (
    <svg {...common} aria-hidden>
      <circle cx={10} cy={10} r={R} fill="none" stroke="var(--hairline)" strokeWidth={1.4} />
    </svg>
  )
}

interface ChipProps {
  achievementId: number
  isApproved: boolean
  isCurrent: boolean
  isNext: boolean
  isMilestone: boolean
  honorEarned: boolean
  onSelect?: (achievementId: number) => void
}

function AchievementChip({
  achievementId,
  isApproved,
  isCurrent,
  isNext,
  isMilestone,
  honorEarned,
  onSelect,
}: ChipProps) {
  const publicNo = publicAchievementNumber(achievementId)
  const rank = CADET_ACHIEVEMENT_TO_RANK.get(achievementId) ?? ''
  const milestone = CADET_MILESTONES.find(m => m.achievementId === achievementId)
  const title = `${achievementDisplayName(achievementId)}${
    publicNo !== null && !isMilestone ? ` (Achievement ${publicNo})` : ''
  }${rank !== '' ? ` - ${rank}` : ''}${isApproved ? ' - approved' : ''}${
    honorEarned ? ' - honor credit' : ''
  }`
  const face = isMilestone ? (milestone?.short ?? achievementId) : (publicNo ?? achievementId)
  const className = clsx(
    'tnum inline-flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full px-1.5 font-display text-[11px] font-semibold',
    isMilestone && 'ring-1 ring-inset ring-muted',
    isApproved
      ? 'bg-symbol-20 text-symbol'
      : isNext
        ? 'border border-symbol bg-paper text-symbol'
        : 'bg-gray20 text-ink2',
    isCurrent && 'ring-2 ring-symbol',
  )
  const inner = (
    <>
      {face}
      {honorEarned && <Star className="h-3 w-3" aria-hidden />}
    </>
  )
  if (onSelect !== undefined) {
    return (
      <button
        type="button"
        title={`${title}. Click for detail.`}
        aria-label={title}
        onClick={() => onSelect(achievementId)}
        className={clsx(className, 'min-h-11 min-w-11 rounded-lg px-3 text-sm transition-colors hover:bg-sunken')}
      >
        {inner}
      </button>
    )
  }
  return (
    <span title={title} aria-label={title} className={className}>
      {inner}
    </span>
  )
}

export interface PhaseProgressTimelineProps {
  cadet: CadetDetailJson
  /** When set, each achievement chip becomes a button opening its detail. */
  onSelectAchievement?: (achievementId: number) => void
}

export default function PhaseProgressTimeline({
  cadet,
  onSelectAchievement,
}: PhaseProgressTimelineProps) {
  const approved = new Set(cadet.approvedAchievements)
  const honorEarned = new Set(cadet.honorCreditAchievements.map(h => h.achievementId))
  const lastIdx = CADET_PHASE_DEFS.length - 1

  return (
    <div data-testid="cadet-phase-timeline">
      {CADET_PHASE_DEFS.map((phase, idx) => {
        const ids = [...phase.achievements, phase.milestoneAchv]
        const milestoneApproved = approved.has(phase.milestoneAchv)
        const status: PhaseStatus = milestoneApproved
          ? 'completed'
          : cadet.phase === phase.phase
            ? 'current'
            : 'later'
        const milestoneDef = CADET_MILESTONES.find(m => m.achievementId === phase.milestoneAchv)
        const award =
          milestoneDef !== undefined
            ? cadet.milestoneAwards.find(a => milestoneAwardMatches(a.award, milestoneDef))
            : undefined

        return (
          <div key={phase.phase} className="flex gap-3">
            <div className="flex flex-col items-center">
              <PhaseNode status={status} />
              {idx < lastIdx && <span className="w-px flex-1 bg-hairline" aria-hidden />}
            </div>
            <div className={clsx('min-w-0 flex-1', idx < lastIdx && 'pb-4')}>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-display text-base font-semibold text-ink">{phase.name}</span>
                {milestoneApproved && (
                  <span className="inline-flex items-center gap-1 text-xs text-ink2">
                    <Star className="h-3 w-3 text-muted" aria-hidden />
                    {milestoneDef?.name ?? phase.milestoneName} earned
                    {award?.completed != null && (
                      <span className="tnum"> ({fmtDate(award.completed)})</span>
                    )}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {ids.map(id => (
                  <AchievementChip
                    key={id}
                    achievementId={id}
                    isApproved={approved.has(id)}
                    isCurrent={cadet.currentAchievement === id}
                    isNext={cadet.nextAchievement === id}
                    isMilestone={id === phase.milestoneAchv}
                    honorEarned={honorEarned.has(id)}
                    onSelect={onSelectAchievement}
                  />
                ))}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
