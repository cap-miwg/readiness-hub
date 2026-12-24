import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import clsx from 'clsx'
import {
  Award,
  BookOpen,
  Briefcase,
  Check,
  Circle,
  ChevronRight,
  GraduationCap,
  HeartPulse,
  LifeBuoy,
  Mail,
  ShieldCheck,
  Star,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import type { MemberProfileResponse, SeniorLevelId } from '@shared/contracts'
import { apiFetch, type ApiError } from '../../api/client'
import { Badge, Banner, Button, Modal, ProgressBar, Spinner, VerdictMark } from '../../components/ui'
import LevelDetailModal from './LevelDetailModal'
import EsSkillTreeModal from './EsSkillTreeModal'
import RequirementBar from './RequirementBar'
import PhaseProgressTimeline from './PhaseProgressTimeline'
import MilestoneAwardsCard from './MilestoneAwardsCard'
import AchievementDetailModal from './AchievementDetailModal'
import {
  CADET_STATE_META,
  ES_STATUS_KIND,
  LEVEL_META,
  LEVEL_STATUS_META,
  fmtDate,
  esAreaLabel,
  type CadetDetailJson,
  type CadetState,
  type EsQualJson,
  type LevelStatusJson,
  type ReqStatusJson,
  type SeniorDetailJson,
  type SeniorPromotionJson,
} from './shared'
import {
  CADET_ACHIEVEMENT_TO_RANK,
  achievementDisplayName,
  groupCadetRequirements,
} from './cadetAchievements'

/*
 * The member briefing sheet (quiet-authority direction.md section 4): a
 * one-page typeset brief. Hairlines carry the structure, checklists follow
 * the Home grammar (symbol check done, muted circle pending), and color
 * appears only as labeled verdict marks.
 */

const MICRO_LABEL = 'font-display text-[11px] font-semibold uppercase tracking-[0.08em]'

function Section({ icon: Icon, title, children }: { icon: LucideIcon; title: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-hairline pt-6">
      <h3 className="mb-4 flex items-center gap-2 font-display text-xl font-semibold text-ink">
        <Icon className="h-4 w-4 text-ink2" aria-hidden />
        {title}
      </h3>
      {children}
    </section>
  )
}

/** Done-state checkmark or pending circle, the Home checklist grammar. */
function CheckGlyph({ done }: { done: boolean }) {
  return done ? (
    <Check className="mt-0.5 h-4 w-4 shrink-0 text-symbol" aria-hidden />
  ) : (
    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
  )
}

function LevelStatusMark({ status }: { status: LevelStatusJson }) {
  const meta = LEVEL_STATUS_META[status]
  if (status === 'completed') {
    return (
      <span className={clsx('inline-flex items-center gap-1 text-ink', MICRO_LABEL)}>
        <Check className="h-3.5 w-3.5 text-symbol" aria-hidden /> {meta.label}
      </span>
    )
  }
  if (meta.kind === 'neutral') {
    return <span className={clsx('text-ink2', MICRO_LABEL)}>{meta.label}</span>
  }
  return <VerdictMark kind={meta.kind} label={<span className={MICRO_LABEL}>{meta.label}</span>} />
}

function EsStatusMark({ status }: { status: string }) {
  const kind = ES_STATUS_KIND[status] ?? 'neutral'
  if (kind === 'neutral') {
    return <span className={clsx('text-ink', MICRO_LABEL)}>{status}</span>
  }
  return <VerdictMark kind={kind} label={<span className={MICRO_LABEL}>{status}</span>} />
}

function CadetStateMark({ state }: { state: CadetState }) {
  const meta = CADET_STATE_META[state]
  if (meta.kind === 'neutral') {
    return <span className={clsx('text-ink2', MICRO_LABEL)}>{meta.label}</span>
  }
  return <VerdictMark kind={meta.kind} label={<span className={MICRO_LABEL}>{meta.label}</span>} />
}

function HeaderBlock({ m }: { m: MemberProfileResponse }) {
  const unitName = m.detail.senior?.memberUnitName ?? m.detail.cadet?.unitName ?? `Org ${m.orgid}`
  return (
    <div className="rounded-lg bg-sunken px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* The name is the modal's title bar, a few pixels above this line, so
            the identity row leads the sheet. */}
        <div>
          <div className="tnum font-display text-[15px] font-semibold text-ink">
            CAPID {m.capid} · {unitName} · {m.memberType}
          </div>
          <div className="tnum mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink2">
            <span>Joined: {fmtDate(m.joined)}</span>
            <span>Expires: {fmtDate(m.expiration)}</span>
            {m.rankDate !== null && <span>Date of rank: {fmtDate(m.rankDate)}</span>}
          </div>
        </div>
        {/* Minor PII (CLAUDE.md 5): the profile shows neither exact age nor
            DOB. The only birthdate-derived signal is an Under 18 flag on
            cadets, for Cadet Protection awareness. */}
        {m.detail.cadet != null && m.age !== null && m.age < 18 && (
          <Badge tone="slate">Under 18</Badge>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-hairline pt-3 text-sm">
        <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-ink">
          <Mail className="h-3.5 w-3.5 text-ink2" aria-hidden />
          {m.email !== null ? (
            <a className="break-all text-symbol hover:underline" href={`mailto:${m.email}`}>
              {m.email}
            </a>
          ) : (
            <span className="text-ink2">No email on file</span>
          )}
          {m.doNotContact && <Badge tone="red">Do not contact</Badge>}
        </span>
        {m.restricted?.parentEmail != null && (
          <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-ink">
            <span className="kicker text-ink">Parent/Guardian</span>
            <a className="break-all text-symbol hover:underline" href={`mailto:${m.restricted.parentEmail}`}>
              {m.restricted.parentEmail}
            </a>
          </span>
        )}
      </div>
    </div>
  )
}

function SeniorEtSection({
  senior,
  onLevelClick,
}: {
  senior: SeniorDetailJson
  onLevelClick: (levelId: SeniorLevelId) => void
}) {
  return (
    <Section icon={BookOpen} title="Education and Training">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        <span className="text-ink">
          Current level:{' '}
          <span className="font-medium">
            {senior.currentLevel > 0 ? `Level ${senior.currentLevel}` : 'Not started'}
          </span>
        </span>
        {senior.currentLevel < 3 && (
          <span className="text-ink2">Level 2 track: {senior.level2Track ?? 'Not selected'}</span>
        )}
      </div>
      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {LEVEL_META.map(meta => {
          const p = senior.levelsProgress[meta.id]
          return (
            <button
              key={meta.id}
              type="button"
              data-testid={`profile-level-card-${meta.id}`}
              onClick={() => onLevelClick(meta.id)}
              className="group min-h-24 border-b border-hairline px-1 py-4 text-left transition-colors hover:bg-sunken"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 font-display text-base font-semibold text-ink">
                    {meta.name}<ChevronRight className="h-4 w-4 shrink-0 text-muted group-hover:text-symbol" aria-hidden />
                  </div>
                </div>
                <LevelStatusMark status={p.status} />
              </div>
              {/* Decorative: the line beneath states the same figure as "N of M
                  required tasks" or "Completed <date>", so the bar is hidden
                  rather than announced as a second, nameless percentage. */}
              <ProgressBar className="mt-2" value={p.percent} decorative />
              {/* A completed level is done regardless of how many required
                  tasks were logged against it, so the fraction is suppressed
                  rather than contradicting the mark and the full bar. */}
              <div className="tnum mt-1 flex items-center justify-between text-[11px] text-ink2">
                {p.status === 'completed' ? (
                  <>
                    <span>{p.date !== null ? `Completed ${fmtDate(p.date)}` : 'Completed'}</span>
                    {p.legacy && <span>Legacy award</span>}
                  </>
                ) : (
                  <>
                    <span>
                      {p.totalReq > 0
                        ? `${p.totalComp} of ${p.totalReq} required tasks`
                        : p.legacy
                          ? 'Legacy award'
                          : 'No task data'}
                    </span>
                    {p.date !== null && <span>Completed {fmtDate(p.date)}</span>}
                  </>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </Section>
  )
}

function PromotionCheck({
  label,
  met,
  children,
}: {
  label: string
  met: boolean
  children: ReactNode
}) {
  return (
    <div className="flex items-start gap-2.5 border-b border-hairline py-2.5">
      <CheckGlyph done={met} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-ink">
          {label}
          <span className="sr-only">{met ? ': met' : ': not met'}</span>
        </div>
        <div className="tnum text-xs text-ink2">{children}</div>
      </div>
    </div>
  )
}

function SeniorPromotionSection({
  promotion,
  promotableNow,
}: {
  promotion: SeniorPromotionJson | null
  promotableNow: boolean
}) {
  return (
    <Section icon={TrendingUp} title="Promotion Eligibility">
      {promotion === null ? (
        <p className="text-sm text-ink2">
          No duty-performance promotion pathway for the current grade (CAPR 35-5).
        </p>
      ) : (
        <div className="space-y-2" data-testid="promotion-detail">
          <div className="rounded-lg border-l-4 border-symbol bg-sunken p-4 sm:p-5">
            <div className="kicker text-ink2">Next grade</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <span className="font-display text-3xl font-semibold leading-none text-ink">
                {promotion.nextRank}
              </span>
              {promotableNow ? (
                <span className={clsx('text-symbol', MICRO_LABEL)}>Eligible now</span>
              ) : (
                <span className="tnum text-xs text-ink2">
                  TIG eligible on: {fmtDate(promotion.eligibleDate)}
                </span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            <PromotionCheck label="Time in Grade" met={promotion.isTigMet}>
              {promotion.tigMonthsCurrent} / {promotion.tigMonthsRequired} months
            </PromotionCheck>
            <PromotionCheck label="Education and Training" met={promotion.isLevelMet}>
              Required: {promotion.levelRequired !== '' ? promotion.levelRequired : 'None'}
              <div>Current: {promotion.levelCurrent}</div>
            </PromotionCheck>
            {promotion.dutyReq !== null && (
              <PromotionCheck label="Duty Requirement" met={promotion.isDutyMet}>
                Required: {promotion.dutyReq}
                <div>{promotion.dutyStatusString}</div>
              </PromotionCheck>
            )}
            {promotion.membershipMonthsRequired !== null && (
              <PromotionCheck label="Membership Time" met={promotion.isMembershipMet}>
                {promotion.membershipMonthsCurrent} / {promotion.membershipMonthsRequired} months as
                a member
              </PromotionCheck>
            )}
          </div>
          <p className="text-[11px] text-ink2">
            Requirements per CAPR 35-5 (senior member promotions).
          </p>
        </div>
      )}
    </Section>
  )
}

function SeniorAssignmentsSection({ senior }: { senior: SeniorDetailJson }) {
  return (
    <Section icon={Briefcase} title="Duties, Tracks, and Awards">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <div className="kicker mb-1.5 text-ink">Duty assignments</div>
          {senior.duties.length === 0 && <p className="text-sm text-ink2">No duty assignments</p>}
          <div>
            {senior.duties.map((d, i) => {
              const crossUnit = d.orgString !== senior.memberUnitName
              return (
                <div key={`${d.name}-${i}`} className="border-b border-hairline py-2 text-sm">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-ink">
                    {d.displayName}
                    {crossUnit && <Badge tone="blue">Cross-unit</Badge>}
                    {!d.hasTrack && d.warningMsg !== '' && (
                      <span title={d.warningMsg}>
                        <VerdictMark
                          kind="watch"
                          label={<span className="text-xs">No matching track</span>}
                        />
                      </span>
                    )}
                  </div>
                  <div className="tnum text-xs text-ink2">
                    Unit: {d.orgString} · Assigned: {fmtDate(d.date)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <div>
          <div className="kicker mb-1.5 text-ink">Specialty tracks</div>
          {senior.tracks.length === 0 && <p className="text-sm text-ink2">No specialty tracks</p>}
          <div>
            {senior.tracks.map((t, i) => (
              <div key={`${t.name}-${i}`} className="border-b border-hairline py-2 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                  <span className="font-medium text-ink">{t.name}</span>
                  <span className={clsx('text-ink2', MICRO_LABEL)}>{t.level}</span>
                </div>
                <div className="tnum text-xs text-ink2">Awarded: {fmtDate(t.date)}</div>
                {!t.hasDuty && t.warningMsg !== '' && (
                  <div className="mt-1">
                    <VerdictMark kind="watch" label={<span className="text-xs">{t.warningMsg}</span>} />
                  </div>
                )}
              </div>
            ))}
          </div>
          {senior.seniorAwards.length > 0 && (
            <div className="mt-3">
              <div className="kicker mb-1.5 text-ink">Awards</div>
              <div className="flex flex-wrap gap-1.5">
                {senior.seniorAwards.map((a, i) => (
                  <Badge key={`${a.award}-${i}`} title={`Completed: ${fmtDate(a.completed)}`}>
                    <Award className="h-3 w-3" aria-hidden /> {a.award}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}

function RequirementItem({ req }: { req: ReqStatusJson }) {
  return (
    <div className="flex items-start gap-2 border-b border-hairline py-2">
      <CheckGlyph done={req.completed} />
      <div className="min-w-0">
        <div className={clsx('text-sm', req.completed ? 'font-medium text-ink' : 'text-ink2')}>
          {req.label}
        </div>
        {req.value !== null && <div className="tnum text-xs text-ink2">{req.value}</div>}
      </div>
    </div>
  )
}

function CadetSection({ cadet, stateNow }: { cadet: CadetDetailJson; stateNow: string | null }) {
  const nextRank =
    cadet.nextAchievement !== null ? CADET_ACHIEVEMENT_TO_RANK.get(cadet.nextAchievement) ?? null : null
  const stateKey =
    stateNow !== null && stateNow in CADET_STATE_META ? (stateNow as CadetState) : null

  const opportunity = cadet.nextHonorCreditStatus
  const showOpportunity =
    opportunity !== null && !opportunity.earned && !(opportunity.reason ?? '').startsWith('N/A')

  const hfzStatus = cadet.hfz?.status ?? null
  const tigNotRequired = cadet.nextRequirements?.requirements.some(requirement =>
    requirement.key === 'timeInGrade' && requirement.value === 'No time in grade requirement',
  ) ?? false
  const normalized = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
  const duplicateStateMessage = stateKey !== null && normalized(CADET_STATE_META[stateKey].label) === normalized(cadet.promotion.message)

  return (
    <Section icon={GraduationCap} title="Cadet Program">
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="order-2 border-l border-hairline pl-4 sm:order-1">
          <div className="kicker text-ink2">Current achievement</div>
          <div className="mt-1 font-display text-lg font-semibold leading-tight text-ink">
            {cadet.rank ?? 'No rank'}
          </div>
          <div className="text-xs text-ink2">
            {cadet.currentAchievementName ?? 'No achievement approved'}
            {cadet.publicAchievementNumber !== null && cadet.currentAchievement !== 0 && (
              <span className="tnum ml-1">(Achv {cadet.publicAchievementNumber})</span>
            )}
          </div>
          <div className="tnum mt-1 text-xs text-ink2">{cadet.phase > 0 ? `Phase ${cadet.phase}` : 'Phase not recorded'}</div>
        </div>
        <div className="order-1 rounded-lg border-l-4 border-symbol bg-sunken p-4 sm:order-2">
          <div className="kicker text-ink2">Next achievement</div>
          <div className="mt-1 font-display text-lg font-semibold leading-tight text-ink">
            {cadet.nextAchievement !== null
              ? `${nextRank ?? ''} ${cadet.nextAchievementName ?? ''}`.trim()
              : 'Spaatz Award achieved'}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {stateKey !== null && <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink2">
              <span>Promotion readiness:</span><CadetStateMark state={stateKey} />
            </span>}
            {!duplicateStateMessage && <span className="text-xs text-ink2">{cadet.promotion.message}</span>}
          </div>
          {cadet.nextRequirements !== null && (
            <ProgressBar
              className="mt-2"
              value={cadet.nextRequirements.completionPercent}
              name="Next achievement requirements progress"
            />
          )}
        </div>
      </div>

      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="border-y border-hairline py-4" data-testid="cadet-tig">
          <div className="flex items-center justify-between">
            <span className="kicker text-ink">Time in Grade</span>
            {tigNotRequired ? <span className={clsx('text-ink2', MICRO_LABEL)}>Not required</span> : cadet.timeInGrade.isEligible && (
              <span className={clsx('inline-flex items-center gap-1 text-ink', MICRO_LABEL)}>
                <Check className="h-3.5 w-3.5 text-symbol" aria-hidden /> Met
              </span>
            )}
          </div>
          <div className="tnum mt-1 text-sm text-ink">
            {tigNotRequired && 'Elapsed: '}{cadet.timeInGrade.weeks}w {cadet.timeInGrade.days % 7}d ({cadet.timeInGrade.days} days)
          </div>
          <div className="tnum text-xs text-ink2">
            {tigNotRequired ? 'Standard TIG date:' : 'Eligible on:'} {fmtDate(cadet.timeInGrade.eligibleOn)}
          </div>
          {tigNotRequired && <p className="mt-2 text-xs text-ink2">The next achievement record has no time in grade requirement.</p>}
        </div>
        <div className="border-y border-hairline py-4" data-testid="cadet-hfz">
          <div className="flex items-center justify-between">
            <span className="kicker inline-flex items-center gap-1 text-ink">
              <HeartPulse className="h-3.5 w-3.5 text-ink2" aria-hidden /> HFZ
            </span>
            {hfzStatus !== null &&
              (hfzStatus === 'EXPIRED' ? (
                <VerdictMark kind="watch" label={<span className={MICRO_LABEL}>Expired</span>} />
              ) : hfzStatus === 'ATTEMPTED' ? (
                <VerdictMark kind="plan" label={<span className={MICRO_LABEL}>Attempted</span>} />
              ) : (
                <span className={clsx('text-ink', MICRO_LABEL)}>{hfzStatus.replace('_', ' ')}</span>
              ))}
          </div>
          {cadet.hfz !== null ? (
            <>
              <div className="mt-1 text-sm text-ink">{cadet.hfz.message}</div>
              {cadet.hfz.validUntil !== null && <div className="tnum text-xs text-ink2">Valid until: {fmtDate(cadet.hfz.validUntil)}</div>}
            </>
          ) : (
            <div className="mt-1 text-sm text-ink2">Not applicable</div>
          )}
        </div>
      </div>

      {cadet.cadetDuties.length > 0 && (
        <div className="mb-3">
          <div className="kicker mb-1.5 text-ink">Duty positions</div>
          <div className="flex flex-wrap gap-1.5">
            {cadet.cadetDuties.map((d, i) => (
              <Badge key={`${d.duty}-${i}`} title={`${d.orgName} - Assigned: ${fmtDate(d.date)}`}>
                {d.duty}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {cadet.nextRequirements !== null && (
        <div className="mb-3" data-testid="cadet-requirements">
          <div className="kicker mb-1.5 text-ink">
            Next achievement requirements ({cadet.nextRequirements.completed.length} of{' '}
            {cadet.nextRequirements.requirements.length} complete)
          </div>
          <RequirementBar
            className="mb-4"
            requirements={cadet.nextRequirements.requirements}
          />
          <div className="space-y-3">
            {groupCadetRequirements(cadet.nextRequirements.requirements).map(group => (
              <div key={group.id}>
                <div className="kicker mb-1 text-ink2">{group.label}</div>
                <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                  {group.reqs.map(req => (
                    <RequirementItem key={req.key} req={req} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showOpportunity && opportunity !== null && (
        <div className="mb-3 border-l-2 border-hairline pl-4">
          <div className="flex items-center gap-1.5 font-display text-sm font-semibold text-ink">
            <Star className="h-4 w-4 text-ink2" aria-hidden /> Honor Credit Opportunity
          </div>
          <p className="mt-1 text-xs text-ink2">
            Complete both interactive modules and both written tests (80%+) for the next
            achievement to earn honor credit.
          </p>
          {opportunity.legacyDetails !== null && (
            <div className="mt-2 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
              {(
                [
                  ['Leadership module', opportunity.legacyDetails.leadershipModule],
                  ['Aerospace module', opportunity.legacyDetails.aerospaceModule],
                  ['Leadership test (80%+)', opportunity.legacyDetails.leadershipTest],
                  ['Aerospace test (80%+)', opportunity.legacyDetails.aerospaceTest],
                ] as const
              ).map(([label, done]) => (
                <span
                  key={label}
                  className={clsx(
                    'flex items-center gap-1.5',
                    done ? 'font-medium text-ink' : 'text-ink2',
                  )}
                >
                  {done ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-symbol" aria-hidden />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                  )}
                  {label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

    </Section>
  )
}

/**
 * Phase progression: the vertical five-phase timeline (PhaseProgressTimeline),
 * with the honor-credit roster as a caption beneath. Kept as its own labeled
 * section so the ladder reads as a distinct mental model, not a footnote.
 */
function CadetPhaseProgressSection({
  cadet,
  onSelectAchievement,
}: {
  cadet: CadetDetailJson
  onSelectAchievement: (achievementId: number) => void
}) {
  return (
    <Section icon={TrendingUp} title="Phase Progression">
      <div data-testid="cadet-timeline">
        <p className="mb-4 text-sm text-ink2">Select an achievement to review its requirements and recorded progress.</p>
        <PhaseProgressTimeline cadet={cadet} onSelectAchievement={onSelectAchievement} />
        {cadet.honorCreditAchievements.length > 0 && (
          <div className="mt-3 border-t border-hairline pt-2 text-xs text-ink2">
            Honor credit earned on:{' '}
            {cadet.honorCreditAchievements
              .map(
                h =>
                  `${achievementDisplayName(h.achievementId)}${
                    h.earnedDate !== null ? ` (${fmtDate(h.earnedDate)})` : ''
                  }`,
              )
              .join(', ')}
          </div>
        )}
      </div>
    </Section>
  )
}

function CadetMilestonesSection({ cadet }: { cadet: CadetDetailJson }) {
  return (
    <Section icon={Award} title="Milestone Awards">
      <MilestoneAwardsCard cadet={cadet} />
    </Section>
  )
}

function EsSection({
  quals,
  onOpenTree,
}: {
  quals: readonly EsQualJson[]
  onOpenTree: (achvId: number, name: string) => void
}) {
  return (
    <Section icon={LifeBuoy} title="Emergency Services Qualifications">
      {quals.length === 0 ? (
        <p className="text-sm text-ink2">No ES qualifications on file</p>
      ) : (
        <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2" data-testid="es-quals">
          {quals.map((q, i) => (
            <div
              key={`${q.achvId}-${i}`}
              className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline py-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 break-words text-sm font-medium text-ink">
                  {q.name}
                  {/* The evaluator's glyph is the shield the roster's EsCell
                      already uses; the star stays the cadet honor-credit mark
                      so one icon never carries two meanings. */}
                  {q.isSkillsEvaluator && (
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5 text-ink2"
                      title="Skills evaluator (SET)"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                      <span className="font-display text-[10px] font-semibold uppercase tracking-[0.08em]">
                        SET
                      </span>
                      <span className="sr-only">skills evaluator</span>
                    </span>
                  )}
                </div>
                <div className="tnum text-[11px] text-ink2">
                  {esAreaLabel(q.functionalArea)}
                  {q.expiration !== null && <span> · Expires {fmtDate(q.expiration)}</span>}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  data-testid={`es-skill-tree-open-${q.achvId}`}
                  onClick={() => onOpenTree(q.achvId, q.name)}
                  className="mt-3 w-fit"
                >
                  View skill tree
                </Button>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <EsStatusMark status={q.status} />
                {q.isExpiringSoon && (
                  <VerdictMark kind="watch" label={<span className={MICRO_LABEL}>Expiring soon</span>} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

export default function MemberProfileModal({
  capid,
  onClose,
}: {
  capid: number | null
  onClose: () => void
}) {
  const [levelSel, setLevelSel] = useState<SeniorLevelId | null>(null)
  const [esSel, setEsSel] = useState<{ achvId: number; name: string } | null>(null)
  const [achvSel, setAchvSel] = useState<number | null>(null)

  const q = useQuery<MemberProfileResponse, ApiError>({
    queryKey: ['member', capid],
    queryFn: () => apiFetch<MemberProfileResponse>(`/api/members/${capid}`),
    enabled: capid !== null,
    staleTime: 60_000,
  })

  const m = q.data
  const title =
    m !== undefined && capid === m.capid ? `${m.rank} ${m.nameLast}, ${m.nameFirst}` : 'Member Profile'

  // Closing the profile also drops any open detail modal (level or ES skill
  // tree) so it cannot linger or reopen when the next member loads.
  const handleClose = () => {
    setLevelSel(null)
    setEsSel(null)
    setAchvSel(null)
    onClose()
  }

  const senior = m?.detail.senior ?? null

  return (
    <>
      <Modal open={capid !== null} onClose={handleClose} title={title} size="xl">
        <div data-testid="member-profile-modal">
          {q.isPending && capid !== null && (
            <div className="flex justify-center py-10">
              <Spinner label="Loading member profile..." />
            </div>
          )}
          {q.error && (
            <Banner kind="error">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>Could not load member {capid}: {q.error.message}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => { if (!q.isFetching) void q.refetch() }}
                  aria-disabled={q.isFetching || undefined}
                  aria-busy={q.isFetching || undefined}
                >
                  Retry member profile
                </Button>
              </div>
            </Banner>
          )}
          {m !== undefined && (
            <div className="space-y-6">
              <HeaderBlock m={m} />
              {m.detail.senior !== null && (
                <>
                  <SeniorPromotionSection
                    promotion={m.detail.senior.promotion}
                    promotableNow={m.promotable}
                  />
                  <SeniorEtSection senior={m.detail.senior} onLevelClick={setLevelSel} />
                  <SeniorAssignmentsSection senior={m.detail.senior} />
                </>
              )}
              {m.detail.cadet !== null && (
                <>
                  <CadetSection cadet={m.detail.cadet} stateNow={m.cadetState} />
                  <CadetPhaseProgressSection
                    cadet={m.detail.cadet}
                    onSelectAchievement={setAchvSel}
                  />
                  <CadetMilestonesSection cadet={m.detail.cadet} />
                </>
              )}
              <EsSection
                quals={m.detail.esAll}
                onOpenTree={(achvId, name) => setEsSel({ achvId, name })}
              />
            </div>
          )}
        </div>
      </Modal>

      {m !== undefined && senior !== null && (
        <LevelDetailModal
          capid={capid !== null && levelSel !== null ? m.capid : null}
          levelId={levelSel}
          memberName={`${m.rank} ${m.nameLast}, ${m.nameFirst}`.trim()}
          aggregate={levelSel !== null ? senior.levelsProgress[levelSel] ?? null : null}
          onClose={() => setLevelSel(null)}
          elevated
        />
      )}

      {m !== undefined && (
        <EsSkillTreeModal
          capid={capid !== null && esSel !== null ? m.capid : null}
          achvId={esSel?.achvId ?? null}
          qualName={esSel?.name ?? ''}
          memberName={`${m.rank} ${m.nameLast}, ${m.nameFirst}`.trim()}
          onClose={() => setEsSel(null)}
          elevated
        />
      )}

      {m !== undefined && m.detail.cadet !== null && (
        <AchievementDetailModal
          capid={capid !== null && achvSel !== null ? m.capid : null}
          achievementId={achvSel}
          memberName={`${m.rank} ${m.nameLast}, ${m.nameFirst}`.trim()}
          onClose={() => setAchvSel(null)}
          elevated
        />
      )}
    </>
  )
}
