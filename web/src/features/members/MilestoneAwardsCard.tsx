import clsx from 'clsx'
import { Award, Check } from 'lucide-react'
import { CADET_MILESTONES, milestoneAwardMatches } from './cadetAchievements'
import { fmtDate, type CadetDetailJson } from './shared'

/*
 * The milestone awards card (v1's milestone ribbon, retold in Quiet Authority
 * tokens): the five cadet milestone awards as a row of small cards, earned or
 * not, with an award number and date when one is on record. Earned reads in
 * Symbol Blue with a check; not-yet-earned stays a quiet hairline card. Color is
 * a verdict, never decoration, so nothing is painted gold. Built from data
 * already on the profile payload (approvedAchievements + milestoneAwards).
 */

export interface MilestoneAwardsCardProps {
  cadet: CadetDetailJson
}

export default function MilestoneAwardsCard({ cadet }: MilestoneAwardsCardProps) {
  const approved = new Set(cadet.approvedAchievements)

  return (
    <div
      data-testid="cadet-milestones"
      className="grid grid-cols-1 gap-x-6 sm:grid-cols-2"
    >
      {CADET_MILESTONES.map(milestone => {
        const award = cadet.milestoneAwards.find(a => milestoneAwardMatches(a.award, milestone))
        const earned = approved.has(milestone.achievementId) || award !== undefined
        return (
          <div
            key={milestone.achievementId}
            className={clsx(
              'flex items-center justify-between gap-4 border-b border-hairline py-3',
              earned ? 'text-ink' : 'text-ink2',
            )}
          >
            <div className="flex items-center gap-1.5">
              {earned ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-symbol" aria-hidden />
              ) : (
                <Award className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
              )}
              <span
                className={clsx(
                  'font-display text-sm font-semibold leading-tight',
                  earned ? 'text-ink' : 'text-ink2',
                )}
              >
                {milestone.short}
              </span>
            </div>
            <div className="tnum text-right text-xs text-ink2">
              {earned ? (
                <>
                  {award?.awardNo != null && award.awardNo !== '' ? (
                    <span>No. {award.awardNo}</span>
                  ) : (
                    <span>Earned</span>
                  )}
                  {award?.completed != null && <div>{fmtDate(award.completed)}</div>}
                </>
              ) : (
                <span>Not earned</span>
              )}
              <span className="sr-only">{earned ? ': earned' : ': not earned'}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
