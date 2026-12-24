import { useCallback, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { ChevronDown, Users } from 'lucide-react'
import type {
  OrgTreeNode,
  SeniorLevelId,
  SeniorRow,
  SeniorsResponse,
} from '@shared/contracts'
import { apiFetch, useOrgs, type ApiError } from '../api/client'
import { useFlagParam, useListParam, useOrgScope, useParamPatch, useStringParam, type ParamPatch } from '../lib/urlState'
import {
  Banner,
  Button,
  DataTable,
  EmptyState,
  Figure,
  FilterMenu,
  PageHeader,
  Panel,
  Spinner,
  VerdictMark,
  type Column,
} from '../components/ui'
import { flattenOrgTree } from '../components/charter'
import MemberProfileModal from '../features/members/MemberProfileModal'
import LevelStrip from '../features/members/LevelStrip'
import LevelDetailModal from '../features/members/LevelDetailModal'
import { FigureButton, FigureCell, FigureStrip } from '../features/members/FigureStrip'
import { ProgramHeader, ProgramOverview, WorkView, RosterTools, CardDirectory, ActiveFilters } from '../features/roster/RosterWorkspace'
import { SeniorBriefCard } from '../features/roster/MemberBriefCards'
import { seniorInView } from '../features/roster/workViews'
import RosterSearch, { matchesMember } from '../features/roster/RosterSearch'
import CrossUnitTag from '../features/roster/CrossUnitTag'
import EsCell from '../features/roster/EsCell'
import {
  LEVEL_META,
  etLevelLine,
  fmtDate,
  levelProgressOf,
  optionCounts,
  primaryDutyOf,
  seniorMissingTrackOf,
  trackTitleCase,
  type LevelProgressJson,
} from '../features/members/shared'

// Rank category sets shown in the filter (v1 Index.html:1204-1207); the server
// owns the matching semantics, these are display options only.
const RANK_CATEGORY_OPTIONS = [
  { value: 'OFFICER', label: 'Officer' },
  { value: 'NCO', label: 'NCO' },
  { value: 'FLIGHT', label: 'Flight Officer' },
  { value: 'SM', label: 'Senior Member' },
] as const

const TRACK_LEVEL_OPTIONS = [
  { value: 'MASTER' },
  { value: 'SENIOR' },
  { value: 'TECHNICIAN' },
  { value: 'NONE' },
] as const

const DUTY_ASST_OPTIONS = [
  { value: 'PRIMARY', label: 'Primary' },
  { value: 'ASSISTANT', label: 'Assistant' },
] as const

const PROMOTABLE_TOOLTIP = 'Members who meet all promotion requirements (TIG, level, duty)'

function useSeniorsQuery(orgid: number | null, search: string) {
  return useQuery<SeniorsResponse, ApiError>({
    queryKey: ['seniors', orgid, search],
    queryFn: () =>
      apiFetch<SeniorsResponse>(`/api/orgs/${orgid}/seniors${search !== '' ? `?${search}` : ''}`),
    enabled: orgid !== null,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  })
}

interface OrgLabels {
  names: Map<number, string>
  charters: Map<number, string>
}

function orgLabelsOf(tree: OrgTreeNode | undefined): OrgLabels {
  const names = new Map<number, string>()
  const charters = new Map<number, string>()
  if (tree !== undefined) {
    for (const org of flattenOrgTree(tree)) {
      names.set(org.orgid, org.name)
      charters.set(org.orgid, org.charter)
    }
  }
  return { names, charters }
}

/*
 * Roster visual atoms (V1 idiom, V2 tokens). Magnitude reads from SHAPE and
 * COUNT in Symbol Blue for identity/achievement; hue stays reserved for
 * verdicts (the ES expired/expiring marks). These reuse the node grammar of
 * LevelStrip / CadetPhaseStrip so the roster reads as one system.
 */

const TRACK_LEVEL_PIPS: Readonly<Record<string, number>> = {
  MASTER: 3,
  SENIOR: 2,
  TECHNICIAN: 1,
  NONE: 0,
}

function trackPipCount(level: string): number {
  return TRACK_LEVEL_PIPS[level.toUpperCase().trim()] ?? 0
}

/**
 * Level-rating pips on a 3-dot scale: filled = Symbol Blue, empty = hairline
 * outline. Master fills 3, Senior 2, Technician 1; None shows a single hollow
 * pip. Rating is encoded by COUNT, never by hue.
 */
function TrackPips({ level }: { level: string }) {
  const filled = trackPipCount(level)
  const pips = filled === 0 ? 1 : 3
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5" aria-hidden>
      {Array.from({ length: pips }, (_, i) => (
        <span
          key={i}
          className={clsx('h-1.5 w-1.5 rounded-full', i < filled ? 'bg-symbol' : 'border border-hairline')}
        />
      ))}
    </span>
  )
}

/**
 * Command billets carry Symbol-Blue authority emphasis on the duty roster:
 * the commander, deputy commanders, chaplain, and character development
 * instructor. Matched case-insensitively on the CAPWATCH duty name.
 */
function isCommandBillet(duty: string): boolean {
  const u = duty.toUpperCase()
  return u.includes('COMMANDER') || u.includes('CHAPLAIN') || u.includes('CHARACTER DEVELOPMENT')
}

/**
 * A neutral eye-anchor for the member row: the last-name initial in a quiet
 * hairline chip. Not a saturated avatar (identity, not a verdict).
 */
function Monogram({ last }: { last: string }) {
  const initial = last.trim().charAt(0).toUpperCase() || '?'
  return (
    <span
      aria-hidden
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper font-display text-sm font-semibold text-ink"
    >
      {initial}
    </span>
  )
}

export default function Seniors() {
  const { scope } = useOrgScope()
  const orgsQ = useOrgs()
  const orgid = scope.orgid ?? orgsQ.data?.anchorOrgid ?? null

  const [rankCategories, setRankCategories] = useListParam('rankCategory')
  const [ranks, setRanks] = useListParam('rank')
  const [trackLevels, setTrackLevels] = useListParam('trackLevel')
  const [tracks, setTracks] = useListParam('track')
  const [functAreas, setFunctAreas] = useListParam('functArea')
  const [duties, setDuties] = useListParam('duty')
  const [dutyAsst, setDutyAsst] = useListParam('dutyAsst')
  const [levelComplete, setLevelComplete] = useStringParam('levelComplete')
  const [levelIncomplete, setLevelIncomplete] = useStringParam('levelIncomplete')
  const [promotable, setPromotable] = useFlagParam('promotable')
  const patchParams = useParamPatch()
  const [memberQuery, setMemberQuery] = useStringParam('q')
  const [focus, setFocus] = useStringParam('focus')
  const [viewParam, setView] = useStringParam('view')
  const view = viewParam === 'roster' ? 'roster' : 'cards'
  const [filtersOpen, setFiltersOpen] = useFlagParam('filters')

  const [profileCapid, setProfileCapid] = useState<number | null>(null)
  const [levelModal, setLevelModal] = useState<{
    capid: number
    memberName: string
    levelId: SeniorLevelId
    aggregate: LevelProgressJson | null
  } | null>(null)

  const openLevel = useCallback((r: SeniorRow, levelId: SeniorLevelId) => {
    setLevelModal({
      capid: r.capid,
      memberName: `${r.nameLast}, ${r.nameFirst}`,
      levelId,
      aggregate: levelProgressOf(r.levelProgress, levelId),
    })
  }, [])

  const baseSearch = scope.descendants ? 'descendants=1' : ''
  const filterSearch = useMemo(() => {
    const p = new URLSearchParams()
    if (scope.descendants) p.set('descendants', '1')
    for (const v of rankCategories) p.append('rankCategory', v)
    for (const v of ranks) p.append('rank', v)
    for (const v of trackLevels) p.append('trackLevel', v)
    for (const v of tracks) p.append('track', v)
    for (const v of functAreas) p.append('functArea', v)
    for (const v of duties) p.append('duty', v)
    // The API takes a single dutyAsst value; both selected means no filter.
    const asst = dutyAsst.length === 1 ? dutyAsst[0] : undefined
    if (asst !== undefined) p.set('dutyAsst', asst.toLowerCase())
    if (levelComplete !== null) p.set('levelComplete', levelComplete)
    if (levelIncomplete !== null) p.set('levelIncomplete', levelIncomplete)
    if (promotable) p.set('promotable', 'true')
    return p.toString()
  }, [
    scope.descendants,
    rankCategories,
    ranks,
    trackLevels,
    tracks,
    functAreas,
    duties,
    dutyAsst,
    levelComplete,
    levelIncomplete,
    promotable,
  ])

  const filteredQ = useSeniorsQuery(orgid, filterSearch)
  const visibleRows = useMemo(() => (filteredQ.data?.rows ?? []).filter(row => matchesMember(row, memberQuery ?? '') && seniorInView(row, focus)), [filteredQ.data, memberQuery, focus])
  const baseQ = useSeniorsQuery(orgid, baseSearch)

  const activeFilterCount =
    rankCategories.length +
    ranks.length +
    trackLevels.length +
    tracks.length +
    functAreas.length +
    duties.length +
    (dutyAsst.length === 1 ? 1 : 0) +
    (levelComplete !== null ? 1 : 0) +
    (levelIncomplete !== null ? 1 : 0) +
    (promotable ? 1 : 0)

  // The rare facets live behind a disclosure; the badge (and forcing it open
  // while one is set) keeps a hidden filter from silently shaping the roster.
  const moreFilterCount = trackLevels.length + functAreas.length + (dutyAsst.length === 1 ? 1 : 0)
  const [moreOpen, setMoreOpen] = useState(false)
  const moreVisible = moreOpen || moreFilterCount > 0

  // One navigation for all ten keys. Ten sequential setters each computed
  // from the render-time params, so only the last survived and "Reset all"
  // from ?rank=Capt&promotable=1 left ?rank=Capt behind.
  const selectWorkView = useCallback((next: ParamPatch = {}) => {
    patchParams({ focus: null, q: null, rankCategory: null, rank: null, trackLevel: null, track: null, functArea: null, duty: null, dutyAsst: null, levelComplete: null, levelIncomplete: null, promotable: null, ...next })
  }, [patchParams])
  const resetFilters = useCallback(() => selectWorkView(), [selectWorkView])

  // complete -> incomplete -> clear, each step as ONE update. The two-key
  // step used to be two setters, and the second re-added the key the first
  // had removed, leaving both filters in the URL and an empty roster.
  const cycleLevelFilter = useCallback(
    (id: SeniorLevelId) => {
      if (levelComplete === id) patchParams({ levelComplete: null, levelIncomplete: id })
      else if (levelIncomplete === id) patchParams({ levelIncomplete: null })
      else patchParams({ levelIncomplete: null, levelComplete: id })
    },
    [levelComplete, levelIncomplete, patchParams],
  )

  const baseRows = baseQ.data?.rows
  const rankOptions = useMemo(() => optionCounts(baseRows, r => [r.rank]), [baseRows])
  const trackOptions = useMemo(
    () => optionCounts(baseRows, r => r.tracks.map(t => t.track)),
    [baseRows],
  )
  const dutyOptions = useMemo(
    () => optionCounts(baseRows, r => r.duties.map(d => d.duty)),
    [baseRows],
  )
  const functAreaOptions = useMemo(
    () => optionCounts(baseRows, r => r.duties.flatMap(d => (d.functArea !== null ? [d.functArea] : []))),
    [baseRows],
  )

  const orgLabels = useMemo(() => orgLabelsOf(orgsQ.data?.tree), [orgsQ.data])
  const unitNameOf = useCallback(
    (id: number): string => {
      if (id === -1) return 'Unassigned'
      return orgLabels.names.get(id) ?? `Org ${id}`
    },
    [orgLabels],
  )
  const charterOfOrg = useCallback(
    (id: number): string => orgLabels.charters.get(id) ?? '',
    [orgLabels],
  )

  const activeLevel = LEVEL_META.find(m => m.id === (levelComplete ?? levelIncomplete)) ?? null
  const levelFilterCaption =
    activeLevel === null
      ? 'Click to filter complete · again for incomplete'
      : levelComplete !== null
        ? `Filtering L${activeLevel.label} complete · click for incomplete`
        : `Filtering L${activeLevel.label} incomplete · click to clear`

  const chipsByLevel = useMemo(() => {
    const m = new Map<SeniorLevelId, { complete: number; incomplete: number }>()
    for (const chip of baseQ.data?.levelChips ?? []) {
      m.set(chip.level, { complete: chip.complete, incomplete: chip.incomplete })
    }
    return m
  }, [baseQ.data])

  const columns = useMemo((): Column<SeniorRow>[] => {
    return [
      {
        key: 'member',
        header: 'Member',
        render: r => {
          const charter = charterOfOrg(r.orgid)
          return (
            <div data-testid={`senior-row-${r.capid}`} className="flex items-center gap-2.5">
              <Monogram last={r.nameLast} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[15px] font-medium text-ink">
                    {r.nameLast}, {r.nameFirst}
                  </span>
                  <span
                    className="tnum font-display text-[11px] font-semibold text-ink2"
                    title={unitNameOf(r.orgid)}
                  >
                    {charter !== '' ? charter : unitNameOf(r.orgid)}
                  </span>
                </div>
                <div className="tnum text-xs text-ink2">
                  {r.rank} · #{r.capid}
                </div>
              </div>
            </div>
          )
        },
        sortValue: r => `${r.nameLast}, ${r.nameFirst}`,
      },
      {
        key: 'level',
        header: 'E&T Level',
        render: r => (
          <div>
            {/* The sentence still reaches screen readers; the strip is the glance. */}
            <span className="sr-only">{etLevelLine(r.currentLevel, r.levelProgress)}</span>
            <LevelStrip
              levelProgress={r.levelProgress}
              capid={r.capid}
              onLevelClick={id => openLevel(r, id)}
            />
          </div>
        ),
        sortValue: r => r.currentLevel,
      },
      {
        key: 'tracks',
        header: 'Specialty Track',
        render: r => {
          if (r.tracks.length === 0) return <span className="text-xs text-ink2">None</span>
          // Highest-rated tracks lead; the full list stays in the profile modal.
          const sorted = [...r.tracks].sort(
            (a, b) => trackPipCount(b.trackLevel) - trackPipCount(a.trackLevel),
          )
          const shown = sorted.slice(0, 3)
          const more = sorted.length - shown.length
          return (
            <div
              className="flex flex-col gap-0.5"
              data-testid={`senior-track-pips-${r.capid}`}
              title={sorted.map(t => `${t.track} (${t.trackLevel})`).join(', ')}
            >
              {shown.map((t, i) => (
                <div key={`${t.track}-${i}`} className="flex items-center gap-1.5">
                  <span className="text-sm text-ink">{t.track}</span>
                  <TrackPips level={t.trackLevel} />
                </div>
              ))}
              {more > 0 && <span className="text-xs text-ink2">+{more} more</span>}
            </div>
          )
        },
      },
      {
        key: 'duties',
        header: 'Duty',
        render: r => {
          if (r.duties.length === 0) return <span className="text-xs text-ink2">None</span>
          // The actionable case only: a held duty whose required track is
          // missing. The mark names the track itself, no tooltip needed.
          const missing = seniorMissingTrackOf(r)
          const primary = primaryDutyOf(r.duties)
          // Lead with the primary (non-assistant) duty, then the rest in order.
          const ordered =
            primary !== null ? [primary, ...r.duties.filter(d => d !== primary)] : [...r.duties]
          const shown = ordered.slice(0, 2)
          const more = ordered.length - shown.length
          return (
            <div
              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink"
              title={r.duties
                .map(
                  d =>
                    `${d.duty}${d.asst ? ' (A)' : ''}${
                      d.heldAtOrgid !== r.orgid ? ` - cross-unit at ${unitNameOf(d.heldAtOrgid)}` : ''
                    }`,
                )
                .join(', ')}
            >
              <span className="flex flex-wrap items-center gap-x-1.5">
                {shown.map((d, i) => {
                  const command = isCommandBillet(d.duty)
                  const crossUnit = d.heldAtOrgid !== r.orgid
                  return (
                    <span key={`${d.duty}-${i}`} className="inline-flex items-baseline">
                      <span className={command ? 'font-medium text-symbol' : 'text-ink'}>
                        {d.duty}
                        {d.asst ? ' (A)' : ''}
                      </span>
                      {crossUnit && <CrossUnitTag unitName={unitNameOf(d.heldAtOrgid)} />}
                      {i < shown.length - 1 && <span className="text-ink2">,</span>}
                    </span>
                  )
                })}
                {more > 0 && <span className="ml-0.5 text-xs text-ink2">+{more}</span>}
              </span>
              {missing !== null && (
                <VerdictMark
                  kind="watch"
                  label={`Missing track: ${trackTitleCase(missing.track)}`}
                  className="text-xs"
                />
              )}
            </div>
          )
        },
      },
      {
        key: 'promotion',
        header: 'Promotion',
        render: r =>
          r.promotable ? (
            <span
              className="font-display text-[12px] font-semibold uppercase tracking-[0.08em] text-symbol"
              title={PROMOTABLE_TOOLTIP}
            >
              Promotable
            </span>
          ) : r.promotion !== null ? (
            <div className="text-xs text-ink2">
              <div className="text-ink">Next: {r.promotion.nextRank}</div>
              {r.promotableOn !== null && <div className="tnum">Eligible {fmtDate(r.promotableOn)}</div>}
            </div>
          ) : (
            <span className="text-xs text-ink2">-</span>
          ),
        sortValue: r => (r.promotable ? 1 : 0),
      },
      {
        key: 'es',
        header: 'ES',
        render: r => (
          <EsCell
            counts={r.esCounts}
            expiringCount={r.esExpiringCount}
            setRated={r.setRated}
            testId={`senior-es-strip-${r.capid}`}
            setTestId={`senior-set-${r.capid}`}
          />
        ),
        sortValue: r => r.esCounts.active,
      },
    ]
  }, [unitNameOf, charterOfOrg, openLevel])

  if (orgsQ.isPending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading units..." />
      </div>
    )
  }

  const data = filteredQ.data
  const pendingValue = filteredQ.isPending ? '...' : null

  return (
    <div className="space-y-5">
      <ProgramHeader eyebrow="People & development" title="Senior Dashboard">Build experience, prepare promotions, and move each member forward.</ProgramHeader>

      {orgsQ.error && (
        <Banner kind="error">Could not load the unit tree: {orgsQ.error.message}</Banner>
      )}
      {filteredQ.error && (
        <Banner kind="error">
          Could not load seniors for org {orgid}: {filteredQ.error.message}
        </Banner>
      )}

      <ProgramOverview total={<span data-testid="seniors-tile-total">{baseQ.isPending ? "..." : baseQ.data?.total ?? 0}</span>} noun="senior members" scope={`${unitNameOf(orgid ?? 0)}${scope.descendants ? ' · including sub-units' : ''}`} testid="senior-tiles">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold text-ink">Education & training</h2><span className="text-xs text-ink2">Completed stages · full unit scope</span></div>
        <div className="grid grid-cols-6 gap-2 sm:gap-4" data-testid="senior-level-chips">
          {LEVEL_META.map(meta => {
            const chip = chipsByLevel.get(meta.id)
            const mode = levelComplete === meta.id ? 'complete' : levelIncomplete === meta.id ? 'incomplete' : null
            const count = mode === 'incomplete' ? chip?.incomplete ?? 0 : chip?.complete ?? 0
            const percent = baseQ.data?.rows.length ? Math.min(100, count / baseQ.data.rows.length * 100) : 0
            return <button type="button" key={meta.id} data-testid={`senior-level-chip-${meta.id}`} aria-pressed={mode !== null} onClick={() => cycleLevelFilter(meta.id)}
              aria-label={`${meta.name}: ${chip?.complete ?? 0} complete, ${chip?.incomplete ?? 0} incomplete.${mode === null ? '' : ` Filtering ${mode}.`}`}
              title={`${meta.name}: click for complete, again for incomplete`}
              className={clsx('group flex min-h-20 flex-col justify-end rounded-lg px-2 pb-2 pt-3 text-left transition-colors', mode ? 'bg-symbol-20 ring-1 ring-symbol' : 'hover:bg-sunken')}>
              <span className="tnum font-display text-[32px] font-semibold leading-none text-ink">{count}</span>
              <span className="relative my-2 block h-1.5 overflow-hidden rounded-full bg-hairline" aria-hidden><span className="absolute inset-y-0 left-0 rounded-full bg-symbol" style={{width:`${percent}%`}} /></span>
              <span className="font-display text-sm font-semibold text-ink2">L{meta.label}</span>
            </button>
          })}
        </div>
        <p className="mt-2 text-xs text-ink2" data-testid="senior-level-chip-caption">{levelFilterCaption}</p>
      </ProgramOverview>

      <section aria-label="Senior work views" className="space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold text-ink">Follow-up views</h2><span className="text-xs text-ink2">Starting points for this unit</span></div>
        <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
          <WorkView active={!focus && activeFilterCount===0 && !memberQuery} count={baseQ.data?.rows.length ?? 0} onClick={() => selectWorkView({focus:null,promotable:null})}>All members</WorkView>
          <WorkView testid="seniors-tile-promotable" title={PROMOTABLE_TOOLTIP} active={promotable} count={baseQ.data?.promotableCount ?? 0} onClick={() => selectWorkView({focus:null,promotable:promotable?null:'1'})}>Promotable</WorkView>
          {([{id:'approvals',label:'Approval follow-up'},{id:'renewals',label:'ES renewals'},{id:'track-gaps',label:'Track gaps'}]).map(item=><WorkView key={item.id} active={focus===item.id} count={(baseQ.data?.rows??[]).filter(row=>seniorInView(row,item.id)).length} onClick={()=>selectWorkView({focus:focus===item.id?null:item.id,promotable:null})}>{item.label}</WorkView>)}
        </div>
      </section>

      <RosterTools view={view} onViewChange={setView} filtersOpen={filtersOpen} onFiltersToggle={()=>setFiltersOpen(!filtersOpen)} filterCount={activeFilterCount} search={<RosterSearch compact query={memberQuery ?? ''} onChange={value => setMemberQuery(value || null)} count={visibleRows.length} total={data?.rows.length ?? 0} />}>
        {filtersOpen && <div className="rounded-xl border border-hairline bg-paper p-4">      <div
        className="flex flex-wrap items-center gap-2"
        data-testid="senior-filter-bar"
      >
        <span className="kicker mr-1 text-ink">Filters</span>
        <span data-testid="filter-rank-category">
          <FilterMenu
            label="Rank Category"
            options={RANK_CATEGORY_OPTIONS}
            selected={rankCategories}
            onChange={setRankCategories}
          />
        </span>
        <span data-testid="filter-rank">
          <FilterMenu label="Specific Rank" options={rankOptions} selected={ranks} onChange={setRanks} />
        </span>
        <span data-testid="filter-track">
          <FilterMenu
            label="Specific Track"
            options={trackOptions}
            selected={tracks}
            onChange={setTracks}
            searchable
          />
        </span>
        <span data-testid="filter-duty">
          <FilterMenu
            label="Duty Position"
            options={dutyOptions}
            selected={duties}
            onChange={setDuties}
            searchable
          />
        </span>
        {/* The three rare facets stay one click away; the badge reports how
            many are set, and a set facet keeps the group open. */}
        <Button
          variant="secondary"
          onClick={() => setMoreOpen(v => !v)}
          aria-expanded={moreVisible}
          data-testid="senior-more-filters"
        >
          More filters
          {moreFilterCount > 0 && (
            <span className="tnum rounded bg-symbol px-1.5 text-xs font-semibold text-paper">
              {moreFilterCount}
            </span>
          )}
          <ChevronDown
            className={clsx('h-4 w-4 text-muted transition-transform', moreVisible && 'rotate-180')}
            aria-hidden
          />
        </Button>
        {moreVisible && (
          <>
            <span data-testid="filter-track-level">
              <FilterMenu
                label="Track Level"
                options={TRACK_LEVEL_OPTIONS}
                selected={trackLevels}
                onChange={setTrackLevels}
              />
            </span>
            <span data-testid="filter-funct-area">
              <FilterMenu
                label="Functional Area"
                options={functAreaOptions}
                selected={functAreas}
                onChange={setFunctAreas}
              />
            </span>
            <span data-testid="filter-duty-asst">
              <FilterMenu
                label="Assignment Type"
                options={DUTY_ASST_OPTIONS}
                selected={dutyAsst}
                onChange={setDutyAsst}
              />
            </span>
          </>
        )}
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            data-testid="senior-filter-reset"
            className="tnum text-sm font-medium text-symbol hover:underline"
          >
            Reset all ({activeFilterCount})
          </button>
        )}
      </div>
</div>}
      </RosterTools>

      <ActiveFilters items={[...rankCategories.map(value=>({label:`Rank category: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({rankCategory:rankCategories.filter(item=>item!==value)})})),...ranks.map(value=>({label:`Rank: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({rank:ranks.filter(item=>item!==value)})})),...trackLevels.map(value=>({label:`Track rating: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({trackLevel:trackLevels.filter(item=>item!==value)})})),...tracks.map(value=>({label:`Track: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({track:tracks.filter(item=>item!==value)})})),...functAreas.map(value=>({label:`Area: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({functArea:functAreas.filter(item=>item!==value)})})),...duties.map(value=>({label:`Duty: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({duty:duties.filter(item=>item!==value)})})),...dutyAsst.map(value=>({label:`Assignment: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({dutyAsst:dutyAsst.filter(item=>item!==value)})})),...(levelComplete?[{label:`Level ${activeLevel?.label ?? levelComplete} complete`,remove:()=>setLevelComplete(null)}]:[]),...(levelIncomplete?[{label:`Level ${activeLevel?.label ?? levelIncomplete} incomplete`,remove:()=>setLevelIncomplete(null)}]:[]),...(promotable?[{label:"Promotable",remove:()=>setPromotable(false)}]:[]),...(focus?[{label:({approvals:"Approval follow-up",renewals:"ES renewals","track-gaps":"Track gaps"} as Record<string,string>)[focus] ?? focus,remove:()=>setFocus(null)}]:[])]} onReset={resetFilters} />
      <p className="tnum text-sm text-ink2" data-testid="roster-result-count">{visibleRows.length} members{memberQuery ? ` matching “${memberQuery}”` : " in this view"} · select a name to open their record</p>

      {filteredQ.isPending && orgid !== null ? (
        <div className="flex justify-center py-16">
          <Spinner label="Loading senior roster..." />
        </div>
      ) : (
        data !== undefined && (
          view === 'cards' ? <CardDirectory rows={visibleRows} rowKey={row=>row.capid} resetKey={`${orgid}|${filterSearch}|${memberQuery}|${focus}`} render={row=><SeniorBriefCard row={row} charter={charterOfOrg(row.orgid) || unitNameOf(row.orgid)} onOpen={()=>setProfileCapid(row.capid)} onLevel={level=>openLevel(row,level)} />} empty={<EmptyState title="No members in this view" message="Try a different name or adjust your filters." action={<Button variant="secondary" onClick={resetFilters}>Reset view</Button>} />} /> : <DataTable
            columns={columns}
            rows={visibleRows}
            rowKey={r => r.capid}
            onRowClick={r => setProfileCapid(r.capid)}
            initialSort={{ key: 'member', dir: 'asc' }}
            maxHeight="70vh"
            mobileCard={r => {
              const charter = charterOfOrg(r.orgid)
              return (
                <div data-testid={`senior-card-${r.capid}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[15px] font-medium text-ink">
                      {r.nameLast}, {r.nameFirst}
                    </span>
                    <span className="tnum font-display text-[11px] font-semibold text-ink2">
                      {charter !== '' ? charter : unitNameOf(r.orgid)}
                    </span>
                  </div>
                  <div className="tnum text-xs text-ink2">
                    {r.rank} · #{r.capid}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink">
                    <span>{etLevelLine(r.currentLevel, r.levelProgress)}</span>
                    {r.promotable && (
                      <span className="font-display text-[11px] font-semibold uppercase tracking-[0.08em] text-symbol">
                        Promotable
                      </span>
                    )}
                    {r.esExpiringCount > 0 && (
                      <VerdictMark
                        kind="watch"
                        label={<span className="tnum text-xs">{r.esExpiringCount} ES expiring</span>}
                      />
                    )}
                  </div>
                </div>
              )
            }}
            empty={
              <EmptyState
                icon={Users}
                title="No senior members match"
                message={
                  (memberQuery ?? '').trim() !== '' ? 'No names or CAPIDs match this search.' : activeFilterCount > 0
                    ? 'The active filters exclude every senior member in this scope.'
                    : 'This scope has no senior members.'
                }
                diagnostic={`GET /api/orgs/${orgid}/seniors${filterSearch !== '' ? `?${filterSearch}` : ''} returned ${data.total} in scope, 0 after filters`}
                action={
                  (memberQuery ?? '').trim() !== '' ? (
                    <Button variant="secondary" onClick={() => setMemberQuery(null)}>Clear member search</Button>
                  ) : activeFilterCount > 0 ? (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="rounded-md border border-hairline bg-paper px-3 py-1.5 text-sm font-medium text-ink hover:bg-gray20"
                    >
                      Reset filters
                    </button>
                  ) : undefined
                }
              />
            }
          />
        )
      )}

      <MemberProfileModal capid={profileCapid} onClose={() => setProfileCapid(null)} />

      <LevelDetailModal
        capid={levelModal?.capid ?? null}
        levelId={levelModal?.levelId ?? null}
        memberName={levelModal?.memberName ?? ''}
        aggregate={levelModal?.aggregate ?? null}
        onClose={() => setLevelModal(null)}
      />
    </div>
  )
}
