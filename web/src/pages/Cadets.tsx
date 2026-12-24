import { useCallback, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { GraduationCap, Printer, Star } from 'lucide-react'
import type { CadetRow, CadetsResponse, OrgTreeNode } from '@shared/contracts'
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
import CadetPhaseStrip from '../features/members/CadetPhaseStrip'
import CadetNextBar from '../features/members/CadetNextBar'
import { FigureButton, FigureCell, FigureStrip } from '../features/members/FigureStrip'
import { ProgramHeader, ProgramOverview, WorkView, RosterTools, CardDirectory, ActiveFilters } from '../features/roster/RosterWorkspace'
import { CadetBriefCard } from '../features/roster/MemberBriefCards'
import { cadetInView } from '../features/roster/workViews'
import RosterSearch, { matchesMember } from '../features/roster/RosterSearch'
import CrossUnitTag from '../features/roster/CrossUnitTag'
import EsCell from '../features/roster/EsCell'
import {
  CADET_STATE_META,
  cadetBlockerOf,
  cadetTileRollup,
  fmtDate,
  optionCounts,
  primaryDutyOf,
  type CadetState,
} from '../features/members/shared'

const STATE_OPTIONS = (Object.keys(CADET_STATE_META) as CadetState[]).map(state => ({
  value: state,
  label: CADET_STATE_META[state].label,
}))

const PHASE_LABELS: Record<string, string> = { '1': 'I', '2': 'II', '3': 'III', '4': 'IV' }

/** Test-night rows grouped by the cadets' next achievement, null (no next) last. */
interface TestNightGroup {
  achv: number | null
  rows: CadetRow[]
}

export function groupForTestNight(rows: readonly CadetRow[]): TestNightGroup[] {
  const byAchv = new Map<number | null, CadetRow[]>()
  for (const r of rows) {
    const arr = byAchv.get(r.nextAchvPublicNumber)
    if (arr) arr.push(r)
    else byAchv.set(r.nextAchvPublicNumber, [r])
  }
  const groups = [...byAchv.entries()].map(([achv, groupRows]) => ({
    achv,
    rows: groupRows
      .slice()
      .sort((a, b) =>
        `${a.nameLast}, ${a.nameFirst}`.localeCompare(`${b.nameLast}, ${b.nameFirst}`),
      ),
  }))
  groups.sort((a, b) => {
    if (a.achv === null) return b.achv === null ? 0 : 1
    if (b.achv === null) return -1
    return a.achv - b.achv
  })
  return groups
}

function useCadetsQuery(orgid: number | null, search: string) {
  return useQuery<CadetsResponse, ApiError>({
    queryKey: ['cadets', orgid, search],
    queryFn: () =>
      apiFetch<CadetsResponse>(`/api/orgs/${orgid}/cadets${search !== '' ? `?${search}` : ''}`),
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

/**
 * Row promotion state in the verdict grammar: READY is planned board work,
 * NEARLY_READY is the watch word "Close", time-gated states are neutral text.
 */
function StateCell({ row }: { row: CadetRow }) {
  const meta = CADET_STATE_META[row.state]
  const title = row.stateMessage ?? meta.label
  if (row.state === 'READY') {
    return (
      <span title={title}>
        <VerdictMark kind="plan" label={<span className="text-sm">Ready</span>} />
      </span>
    )
  }
  if (row.state === 'NEARLY_READY') {
    return (
      <span title={title}>
        <VerdictMark kind="watch" label={<span className="text-sm">Close</span>} />
      </span>
    )
  }
  if (row.state === 'TIME_PENDING') {
    return (
      <span className="tnum text-sm text-ink" title={title}>
        TIG until {fmtDate(row.tigCompleteOn)}
      </span>
    )
  }
  return (
    <span className="text-sm text-ink2" title={title}>
      {meta.label}
    </span>
  )
}

/** The named blocking requirement: one line, watch mark only when actionable. */
function BlockerCell({ row, todayIso }: { row: CadetRow; todayIso: string }) {
  const blocker = cadetBlockerOf(row, todayIso)
  if (blocker === null) return <span className="text-xs text-ink2">-</span>
  if (blocker.kind === 'watch') {
    return (
      <span title={blocker.title}>
        <VerdictMark kind="watch" label={<span className="text-sm">{blocker.label}</span>} />
      </span>
    )
  }
  return (
    <span className="tnum text-sm text-ink2" title={blocker.title}>
      {blocker.label}
    </span>
  )
}

export default function Cadets() {
  const { scope } = useOrgScope()
  const orgsQ = useOrgs()
  const orgid = scope.orgid ?? orgsQ.data?.anchorOrgid ?? null

  const [states, setStates] = useListParam('state')
  const [ranks, setRanks] = useListParam('rank')
  const [duties, setDuties] = useListParam('duty')
  const [phases, setPhases] = useListParam('phase')
  const [testNight, setTestNight] = useFlagParam('testNight')
  const patchParams = useParamPatch()
  const [memberQuery, setMemberQuery] = useStringParam('q')
  const [focus, setFocus] = useStringParam('focus')
  const [viewParam, setView] = useStringParam('view')
  const view = viewParam === 'roster' ? 'roster' : 'cards'
  const [filtersOpen, setFiltersOpen] = useFlagParam('filters')

  const [profileCapid, setProfileCapid] = useState<number | null>(null)

  const baseSearch = scope.descendants ? 'descendants=1' : ''
  const filterSearch = useMemo(() => {
    const p = new URLSearchParams()
    if (scope.descendants) p.set('descendants', '1')
    for (const v of states) p.append('state', v)
    for (const v of ranks) p.append('rank', v)
    for (const v of duties) p.append('duty', v)
    for (const v of phases) p.append('phase', v)
    return p.toString()
  }, [scope.descendants, states, ranks, duties, phases])

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const filteredQ = useCadetsQuery(orgid, filterSearch)
  const visibleRows = useMemo(() => (filteredQ.data?.rows ?? []).filter(row => matchesMember(row, memberQuery ?? '') && cadetInView(row, focus, todayIso)), [filteredQ.data, memberQuery, focus, todayIso])
  const baseQ = useCadetsQuery(orgid, baseSearch)

  const activeFilterCount = states.length + ranks.length + duties.length + phases.length

  // One navigation for all four keys: sequential setters each computed from
  // the render-time params, so only the last one survived a "Reset all".
  const selectWorkView = useCallback((next: ParamPatch = {}) => {
    patchParams({ state: null, rank: null, duty: null, phase: null, focus: null, q: null, ...next })
  }, [patchParams])
  const resetFilters = useCallback(() => selectWorkView(), [selectWorkView])

  const stateSetActive = useCallback(
    (target: readonly CadetState[]) =>
      states.length === target.length && target.every(s => states.includes(s)),
    [states],
  )

  /** Tile toggles behave like v1's single-state clicks: set exactly, or clear. */
  const toggleStateSet = useCallback(
    (target: readonly CadetState[]) => {
      setStates(stateSetActive(target) ? [] : [...target])
    },
    [stateSetActive, setStates],
  )

  const togglePhase = useCallback(
    (phase: string) => {
      setPhases(phases.includes(phase) ? phases.filter(p => p !== phase) : [...phases, phase])
    },
    [phases, setPhases],
  )

  const baseRows = baseQ.data?.rows
  const rankOptions = useMemo(() => optionCounts(baseRows, r => [r.rank]), [baseRows])
  const dutyOptions = useMemo(
    () => optionCounts(baseRows, r => r.duties.map(d => d.duty)),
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



  // Work-view counts cover the full unit scope, from the same blocker engine as the
  // per-row chips (shared.ts cadetTileRollup) so the two can never disagree.
  const rollup = useMemo(
    () => cadetTileRollup(baseQ.data?.rows ?? [], todayIso),
    [baseQ.data, todayIso],
  )

  const testNightGroups = useMemo(
    () => groupForTestNight(visibleRows),
    [visibleRows],
  )

  const columns = useMemo((): Column<CadetRow>[] => {
    return [
      {
        key: 'cadet',
        header: 'Cadet',
        render: r => {
          const charter = charterOfOrg(r.orgid)
          return (
            <div data-testid={`cadet-row-${r.capid}`}>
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
          )
        },
        sortValue: r => `${r.nameLast}, ${r.nameFirst}`,
      },
      {
        key: 'phase',
        header: 'Phase',
        render: r => <CadetPhaseStrip row={r} onOpenProfile={setProfileCapid} />,
        sortValue: r => r.phase,
      },
      {
        key: 'status',
        header: 'Status',
        render: r => <StateCell row={r} />,
        sortValue: r => r.state,
      },
      {
        key: 'blocker',
        header: 'Blocker',
        render: r => <BlockerCell row={r} todayIso={todayIso} />,
      },
      {
        key: 'next',
        header: 'Next Achv',
        render: r => <CadetNextBar summary={r.nextReqSummary} capid={r.capid} />,
        sortValue: r =>
          r.nextReqSummary === null || r.nextReqSummary.length === 0
            ? null
            : r.nextReqSummary.filter(x => x.completed).length / r.nextReqSummary.length,
      },
      {
        key: 'eligible',
        header: 'TIG Eligible',
        render: r => (
          <div className="tnum text-xs text-ink2">
            {/* The date is the column; the duration is a demoted aside, and
                neither is allowed to wrap into a ragged stack. */}
            <div className="whitespace-nowrap text-ink">{fmtDate(r.tigCompleteOn)}</div>
            {r.daysSincePromotion !== null && (
              <div className="whitespace-nowrap" title="Days since last promotion">
                ({r.daysSincePromotion}d<span className="sr-only"> in grade</span>)
              </div>
            )}
          </div>
        ),
        sortValue: r => r.tigCompleteOn,
      },
      {
        key: 'honor',
        header: 'Honor',
        align: 'center',
        render: r =>
          r.honorCreditCount > 0 ? (
            <span
              className="inline-flex items-center gap-1 text-sm text-ink2"
              title={`${r.honorCreditCount} honor credit${r.honorCreditCount === 1 ? '' : 's'} earned`}
            >
              <Star className="h-3.5 w-3.5 text-symbol" aria-hidden />
              <span className="tnum">{r.honorCreditCount}</span>
              <span className="sr-only">
                honor credit{r.honorCreditCount === 1 ? '' : 's'}
              </span>
            </span>
          ) : (
            <span className="text-xs text-ink2">-</span>
          ),
        sortValue: r => r.honorCreditCount,
      },
      {
        key: 'duties',
        header: 'Duty',
        render: r => {
          const primary = primaryDutyOf(r.duties)
          if (primary === null) return <span className="text-xs text-ink2">-</span>
          const more = r.duties.length - 1
          const crossUnit = primary.heldAtOrgid !== r.orgid
          return (
            <div
              className="text-sm text-ink"
              title={r.duties
                .map(
                  d =>
                    `${d.duty}${d.asst ? ' (A)' : ''}${
                      d.heldAtOrgid !== r.orgid ? ` - cross-unit at ${unitNameOf(d.heldAtOrgid)}` : ''
                    }`,
                )
                .join(', ')}
            >
              {primary.duty}
              {primary.asst ? ' (A)' : ''}
              {crossUnit && <CrossUnitTag unitName={unitNameOf(primary.heldAtOrgid)} />}
              {more > 0 && <span className="ml-1.5 text-xs text-ink2">+{more}</span>}
            </div>
          )
        },
      },
      {
        key: 'es',
        header: 'ES',
        render: r => <EsCell counts={r.esCounts} testId={`cadet-es-strip-${r.capid}`} />,
        sortValue: r => r.esCounts.active,
      },
    ]
  }, [unitNameOf, charterOfOrg, todayIso, setProfileCapid])

  if (orgsQ.isPending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading units..." />
      </div>
    )
  }

  const data = filteredQ.data
  const tiles = baseQ.data?.tiles
  const unknownPhaseCount = baseQ.data?.rows.filter(row => !['1', '2', '3', '4'].includes(row.phase ?? '')).length ?? 0
  const pendingValue = filteredQ.isPending ? '...' : null

  return (
    <div className="space-y-5">
      <ProgramHeader eyebrow="Cadet programs" title="Cadet Dashboard"
        actions={
          <>
            <button
              type="button"
              data-testid="cadet-test-night-toggle"
              aria-pressed={testNight}
              onClick={() => setTestNight(!testNight)}
              className={clsx(
                'rounded-md border min-h-11 px-3 py-1.5 text-sm font-medium transition-colors print:hidden',
                testNight
                  ? 'border-symbol text-symbol'
                  : 'border-hairline bg-paper text-ink hover:border-muted',
              )}
            >
              Test night
            </button>
            {testNight && (
              <button
                type="button"
                data-testid="cadet-test-night-print"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-paper px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-muted print:hidden"
              >
                <Printer className="h-4 w-4" aria-hidden /> Print
              </button>
            )}
          </>
        }
      >Turn each cadet’s progress into a plan for the next meeting.</ProgramHeader>

      {orgsQ.error && (
        <Banner kind="error">Could not load the unit tree: {orgsQ.error.message}</Banner>
      )}
      {filteredQ.error && (
        <Banner kind="error">
          Could not load cadets for org {orgid}: {filteredQ.error.message}
        </Banner>
      )}

      <div className="print:hidden"><ProgramOverview total={<span data-testid="cadets-tile-total">{baseQ.isPending ? "..." : baseQ.data?.total ?? 0}</span>} noun="cadets" scope={`${unitNameOf(orgid ?? 0)}${scope.descendants ? ' · including sub-units' : ''}`} testid="cadet-tiles">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold text-ink">Cadet progression</h2><span className="text-xs text-ink2">Full unit scope</span></div>
        <div className="grid grid-cols-4 gap-2 sm:gap-4" data-testid="cadet-phase-chips">
          {(['1','2','3','4'] as const).map((phase,index)=>{
            const count=tiles?.phases[phase]??0
            const percent=baseQ.data?.rows.length ? Math.min(100,count/baseQ.data.rows.length*100):0
            return <button type="button" key={phase} data-testid={`cadet-phase-chip-${phase}`} aria-pressed={phases.includes(phase)} onClick={()=>togglePhase(phase)} title={`Phase ${PHASE_LABELS[phase]}: click to filter`} className={clsx('min-h-20 rounded-lg px-2 pb-2 pt-3 text-left transition-colors',phases.includes(phase)?'bg-symbol-20 ring-1 ring-symbol':'hover:bg-sunken')}>
              <span className="flex items-baseline justify-between gap-1"><span className="tnum font-display text-[32px] font-semibold leading-none text-ink">{count}</span><span className="font-display text-sm text-ink2">{PHASE_LABELS[phase]}</span></span>
              <span className="relative my-2 block h-1.5 overflow-hidden rounded-full bg-hairline" aria-hidden><span className="absolute inset-y-0 left-0 rounded-full bg-symbol" style={{width:`${percent}%`}} /></span>
              <span className="font-display text-sm font-semibold text-ink2">{['Learning','Leadership','Command','Executive'][index]}</span>
            </button>
          })}
        </div>
        <p className="mt-2 text-xs text-ink2">Select a phase to focus the roster.{unknownPhaseCount>0&&<span className="tnum"> {unknownPhaseCount} phase not recorded.</span>}</p>
      </ProgramOverview></div>

      <section aria-label="Cadet work views" className="space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold text-ink">Follow-up views</h2><span className="text-xs text-ink2">Starting points for this unit</span></div>
        <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
          <WorkView active={!focus && activeFilterCount===0 && !memberQuery} count={baseQ.data?.rows.length??0} onClick={()=>selectWorkView({focus:null,state:null})}>All cadets</WorkView>
          <WorkView testid="cadets-tile-ready" active={stateSetActive(['READY'])} count={rollup.ready} onClick={()=>selectWorkView({focus:null,state:stateSetActive(['READY'])?null:['READY']})}>Ready</WorkView>
          <WorkView active={stateSetActive(['NEARLY_READY'])} count={(baseQ.data?.rows??[]).filter(row=>row.state==='NEARLY_READY').length} onClick={()=>selectWorkView({focus:null,state:stateSetActive(['NEARLY_READY'])?null:['NEARLY_READY']})}>Close to promotion</WorkView>
          <WorkView testid="cadets-tile-hfz" active={focus==='hfz'} count={rollup.blockedHfz} onClick={()=>selectWorkView({focus:focus==='hfz'?null:'hfz',state:null})}>HFZ follow-up</WorkView>
          <WorkView testid="cadets-tile-tig" active={stateSetActive(['TIME_PENDING'])} count={rollup.blockedTig} onClick={()=>selectWorkView({focus:null,state:stateSetActive(['TIME_PENDING'])?null:['TIME_PENDING']})}>Time in grade</WorkView>
          <WorkView title="90 or more days since the last recorded promotion; excludes completed Spaatz" active={focus==='check-in'} count={(baseQ.data?.rows??[]).filter(row=>cadetInView(row,'check-in',todayIso)).length} onClick={()=>selectWorkView({focus:focus==='check-in'?null:'check-in',state:null})}>90-day check-in</WorkView>
        </div>
      </section>

      <div className="print:hidden"><RosterTools view={view} onViewChange={setView} filtersOpen={filtersOpen} onFiltersToggle={()=>setFiltersOpen(!filtersOpen)} filterCount={activeFilterCount} search={<RosterSearch compact query={memberQuery ?? ''} onChange={value => setMemberQuery(value || null)} count={visibleRows.length} total={data?.rows.length ?? 0} />}>
        {filtersOpen && <div className="rounded-xl border border-hairline bg-paper p-4">      <div
        className="flex flex-wrap items-center gap-2"
        data-testid="cadet-filter-bar"
      >
        <span className="kicker mr-1 text-ink">Filters</span>
        <span data-testid="filter-state">
          <FilterMenu
            label="Promotion Status"
            options={STATE_OPTIONS}
            selected={states}
            onChange={setStates}
          />
        </span>
        <span data-testid="filter-cadet-rank">
          <FilterMenu label="Cadet Rank" options={rankOptions} selected={ranks} onChange={setRanks} />
        </span>
        <span data-testid="filter-cadet-duty">
          <FilterMenu
            label="Duty Position"
            options={dutyOptions}
            selected={duties}
            onChange={setDuties}
            searchable
          />
        </span>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            data-testid="cadet-filter-reset"
            className="tnum text-sm font-medium text-symbol hover:underline"
          >
            Reset all ({activeFilterCount})
          </button>
        )}
      </div>
</div>}
      </RosterTools></div>

      <ActiveFilters items={[...states.map(value=>({label:`Status: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({state:states.filter(item=>item!==value)})})),...ranks.map(value=>({label:`Rank: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({rank:ranks.filter(item=>item!==value)})})),...duties.map(value=>({label:`Duty: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({duty:duties.filter(item=>item!==value)})})),...phases.map(value=>({label:`Phase: ${value.replaceAll('_',' ').toLowerCase()}`,remove:()=>patchParams({phase:phases.filter(item=>item!==value)})})),...(focus?[{label:({hfz:"HFZ follow-up","check-in":"90-day check-in"} as Record<string,string>)[focus] ?? focus,remove:()=>setFocus(null)}]:[])]} onReset={resetFilters} />
      <p className="tnum text-sm text-ink2" data-testid="roster-result-count">{visibleRows.length} members{memberQuery ? ` matching “${memberQuery}”` : " in this view"} · select a name to open their record</p>

      {filteredQ.isPending && orgid !== null ? (
        <div className="flex justify-center py-16">
          <Spinner label="Loading cadet roster..." />
        </div>
      ) : testNight ? (
        data !== undefined && (
          <div data-testid="cadet-test-night" className="space-y-6">
            {testNightGroups.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title="No cadets match"
                message={
                  (memberQuery ?? '').trim() !== '' ? 'No names or CAPIDs match this search.' : activeFilterCount > 0
                    ? 'The active filters exclude every cadet in this scope.'
                    : 'This scope has no cadets.'
                }
              />
            ) : (
              testNightGroups.map(g => (
                <section key={g.achv ?? 'none'} data-testid={`test-night-group-${g.achv ?? 'none'}`}>
                  <h2 className="break-after-avoid border-b border-hairline pb-1 font-display text-[15px] font-semibold text-ink">
                    {g.achv !== null ? `Achievement ${g.achv}` : 'No next achievement'} ·{' '}
                    {g.rows.length} cadet{g.rows.length === 1 ? '' : 's'}
                  </h2>
                  <div>
                    {g.rows.map(r => (
                      <div
                        key={r.capid}
                        data-testid={`test-night-row-${r.capid}`}
                        className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 break-inside-avoid border-b border-hairline py-1.5"
                      >
                        <span className="text-sm font-medium text-ink">
                          {r.nameLast}, {r.nameFirst}
                        </span>
                        <span className="tnum text-xs text-ink2">#{r.capid}</span>
                        <span className="text-xs text-ink2">{r.rank}</span>
                        <BlockerCell row={r} todayIso={todayIso} />
                      </div>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        )
      ) : (
        data !== undefined && (
          view === 'cards' ? <CardDirectory rows={visibleRows} rowKey={row=>row.capid} resetKey={`${orgid}|${filterSearch}|${memberQuery}|${focus}`} render={row=><CadetBriefCard row={row} charter={charterOfOrg(row.orgid) || unitNameOf(row.orgid)} todayIso={todayIso} onOpen={()=>setProfileCapid(row.capid)} />} empty={<EmptyState title="No cadets in this view" message="Try a different name or adjust your filters." action={<Button variant="secondary" onClick={resetFilters}>Reset view</Button>} />} /> : <DataTable
            columns={columns}
            rows={visibleRows}
            rowKey={r => r.capid}
            onRowClick={r => setProfileCapid(r.capid)}
            initialSort={{ key: 'cadet', dir: 'asc' }}
            maxHeight="70vh"
            mobileCard={r => {
              const charter = charterOfOrg(r.orgid)
              return (
                <div data-testid={`cadet-card-${r.capid}`}>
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
                    {r.phase !== null ? ` · Phase ${PHASE_LABELS[r.phase] ?? r.phase}` : ''}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StateCell row={r} />
                    <BlockerCell row={r} todayIso={todayIso} />
                  </div>
                </div>
              )
            }}
            empty={
              <EmptyState
                icon={GraduationCap}
                title="No cadets match"
                message={
                  (memberQuery ?? '').trim() !== '' ? 'No names or CAPIDs match this search.' : activeFilterCount > 0
                    ? 'The active filters exclude every cadet in this scope.'
                    : 'This scope has no cadets.'
                }
                diagnostic={`GET /api/orgs/${orgid}/cadets${filterSearch !== '' ? `?${filterSearch}` : ''} returned ${data.total} in scope, 0 after filters`}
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
    </div>
  )
}
