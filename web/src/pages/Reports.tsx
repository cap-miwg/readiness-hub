import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronRight, Filter, RefreshCw, Search } from 'lucide-react'
import clsx from 'clsx'
import type { ReportMeta, ReportsListResponse } from '@shared/reportContracts'
import { ApiError, apiFetch, useOrgs } from '../api/client'
import { useListParam, useOrgScope, useParamPatch, useStringParam } from '../lib/urlState'
import {
  Banner,
  Button,
  EmptyState,
  FilterMenu,
  Spinner,
} from '../components/ui'
import { optionCounts } from '../features/members/shared'
import ReportViewer from '../features/reports/ReportViewer'
import { formatTagLabel, groupByCategory, reportIcon } from '../features/reports/format'

function useReportsList() {
  return useQuery<ReportsListResponse, ApiError>({
    queryKey: ['reports'],
    queryFn: () => apiFetch<ReportsListResponse>('/api/reports'),
    staleTime: 5 * 60_000,
  })
}

/** Case-insensitive match over title, description, and tag labels. */
export function matchesQuery(report: ReportMeta, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (q === '') return true
  return (
    report.title.toLowerCase().includes(q) ||
    report.description.toLowerCase().includes(q) ||
    report.tags.some(t => t.toLowerCase().includes(q))
  )
}

function ReportRow({
  report,
  selected,
  onOpen,
}: {
  report: ReportMeta
  selected: boolean
  onOpen: () => void
}) {
  const Icon = reportIcon(report.icon)
  return (
    <li data-testid={`report-card-${report.id}`} className="border-b border-hairline">
      <button
        type="button"
        data-testid={`report-generate-${report.id}`}
        onClick={onOpen}
        aria-current={selected || undefined}
        className={clsx(
          'group flex w-full items-start gap-4 rounded-lg px-3 py-5 text-left transition-colors hover:bg-sunken',
          selected && 'shadow-[inset_2px_0_0_var(--cap-symbol-blue)]',
        )}
      >
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-ink" strokeWidth={1.5} aria-hidden />
        <span className="min-w-0 flex-1">
          <span
            className={clsx(
              'block text-base font-medium',
              selected ? 'text-symbol' : 'text-ink',
            )}
          >
            {report.title}
            {selected && <span className="sr-only"> (currently open)</span>}
          </span>
          <span className="mt-1 block max-w-[80ch] text-sm leading-relaxed text-ink2">{report.description}</span>

        </span>
        {/* Tap-through convention: the row runs a query, so it wears the same
            trailing chevron the member rows do. */}
        <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
      </button>
    </li>
  )
}

export default function Reports() {
  const listQ = useReportsList()
  const orgsQ = useOrgs()
  const { scope } = useOrgScope()
  const [tagFilter, setTagFilter] = useListParam('tags')
  const [query, setQuery] = useStringParam('q')
  const patchParams = useParamPatch()
  const [selectedId, setSelectedId] = useStringParam('report')
  const [catalogCollapsed, setCatalogCollapsed] = useState(selectedId !== null)
  const viewerRef = useRef<HTMLDivElement>(null)
  const catalogRef = useRef<HTMLElement>(null)

  const orgid = scope.orgid ?? orgsQ.data?.anchorOrgid ?? null
  const reports = listQ.data?.reports ?? []

  const tagOptions = useMemo(
    () => optionCounts(reports, r => r.tags).map(o => ({ ...o, label: formatTagLabel(o.value) })),
    [reports],
  )

  // Tag filter is AND semantics: a report must carry every selected tag
  // (v1 Index.html:4467-4471). The search input narrows further.
  const filtered = useMemo(() => {
    let out = reports
    if (tagFilter.length > 0) out = out.filter(r => tagFilter.every(t => r.tags.includes(t)))
    if (query !== null) out = out.filter(r => matchesQuery(r, query))
    return out
  }, [reports, tagFilter, query])

  // A search or a category filter is itself the narrowing, so its results read
  // as one ranked list; only the resting catalog is chunked.
  const narrowed = (query ?? '').trim() !== '' || tagFilter.length > 0
  const groups = useMemo(() => groupByCategory(filtered), [filtered])

  const selected = selectedId !== null ? reports.find(r => r.id === selectedId) ?? null : null

  useEffect(() => {
    if (selected && catalogCollapsed) viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [selected?.id, catalogCollapsed])

  const openReport = (id: string) => {
    setSelectedId(id)
    setCatalogCollapsed(true)
  }
  const browseReports = () => {
    setCatalogCollapsed(false)
    requestAnimationFrame(() => catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const featured = [
    { id: 'training', label: 'Plan your next training', detail: 'Find the modules your members need most.' },
    { id: 'membership-lapse', label: 'Stay ahead of renewals', detail: 'See whose membership is coming due.' },
    { id: 'promotion', label: 'Review promotion readiness', detail: 'Prepare the next advancement conversation.' },
  ].filter(item => reports.some(report => report.id === item.id))

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-hairline pb-7 pt-2 sm:pb-9">
        <div>
          <p className="kicker mb-3 text-symbol">Analysis &amp; exports</p>
          <h1 className="font-display text-[42px] font-semibold leading-none tracking-tight text-ink sm:text-5xl">Reports</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink2">Turn readiness questions into working lists for your next conversation, training night, or staff meeting.</p>
        </div>
        {selected && <Button variant="outline" onClick={browseReports}>Browse reports <ChevronRight className="h-4 w-4" aria-hidden /></Button>}
      </header>

      {selectedId !== null && listQ.data && selected === null && (
        <Banner kind="warn">Unknown report id in the URL: {selectedId}. Pick a report from the catalog below.</Banner>
      )}

      {selected && catalogCollapsed && (
        <div ref={viewerRef} className="scroll-mt-20">
          <ReportViewer key={selected.id} report={selected} orgid={orgid} descendants={scope.descendants}
            onClose={() => { setSelectedId(null); setCatalogCollapsed(false) }} />
        </div>
      )}

      {(!catalogCollapsed || !selected) && <>
        {!narrowed && featured.length > 0 && (
          <section aria-label="Report shortcuts" className="grid gap-3 md:grid-cols-3">
            {featured.map((item, index) => (
              <button key={item.id} type="button" onClick={() => openReport(item.id)} data-testid={`report-shortcut-${item.id}`}
                className="group flex min-w-0 items-start gap-4 rounded-xl border border-hairline bg-paper p-4 sm:p-5 text-left transition-colors hover:border-symbol hover:bg-symbol-20">
                <span className="tnum pt-0.5 text-xs text-muted" aria-hidden>0{index + 1}</span>
                <span className="min-w-0 flex-1"><span className="block font-display text-xl font-semibold leading-tight text-ink">{item.label}</span><span className="mt-2 block text-sm leading-relaxed text-ink2">{item.detail}</span></span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-symbol transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
              </button>
            ))}
          </section>
        )}

        <section ref={catalogRef} aria-label="Report catalog" className="scroll-mt-20">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-3"><h2 className="font-display text-2xl font-semibold text-ink">Report library</h2>
              {listQ.data && <span className="tnum text-sm text-ink2" role="status">{filtered.length === reports.length ? `${reports.length} reports` : `${filtered.length} of ${reports.length}`}</span>}
            </div>
            {selected && <Button variant="outline" size="sm" onClick={() => setCatalogCollapsed(true)}>Return to open report</Button>}
          </div>
          <div className="grid items-start gap-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-9">
            <nav aria-label="Report categories" className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1">
              <p className="kicker mb-3 hidden text-ink2 lg:block">Categories</p>
              <div className="lg:hidden"><FilterMenu label="Categories" options={tagOptions} selected={tagFilter} onChange={setTagFilter} /></div>
              <div className="hidden flex-col gap-1 lg:flex">
                <button type="button" aria-pressed={tagFilter.length === 0} onClick={() => setTagFilter([])} className={clsx('flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-left text-sm font-medium', tagFilter.length === 0 ? 'bg-ink text-paper' : 'text-ink2 hover:bg-sunken')}>All reports <span className="tnum text-xs">{reports.length}</span></button>
                {tagOptions.map(option => <button key={option.value} type="button" aria-pressed={tagFilter.includes(option.value)} onClick={() => setTagFilter(tagFilter.includes(option.value) ? tagFilter.filter(tag => tag !== option.value) : [...tagFilter, option.value])} className={clsx('flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-left text-sm', tagFilter.includes(option.value) ? 'bg-symbol-20 font-semibold text-symbol' : 'text-ink2 hover:bg-sunken')}><span>{option.label}</span><span className="tnum text-xs">{option.count}</span></button>)}
              </div>
              <p className="mt-3 hidden text-xs leading-relaxed text-ink2 lg:block">Choose multiple categories to find reports that match all of them.</p>
            </nav>
            <div className="min-w-0 rounded-xl border border-hairline bg-paper px-4 pb-2 pt-4 sm:px-6 sm:pt-6">
              <div className="relative">
                <Search className="absolute left-3 top-3.5 h-4 w-4 text-muted" aria-hidden />
                <input type="search" value={query ?? ''} data-testid="report-search" onChange={e => setQuery(e.target.value === '' ? null : e.target.value)} placeholder="Search by topic, task, or report name" aria-label="Search reports" className="min-h-11 w-full rounded-lg border border-hairline bg-sunken py-2 pl-10 pr-3 text-sm text-ink placeholder:text-muted focus:border-symbol focus:outline-none" />
              </div>
              {listQ.isPending && <div className="flex justify-center py-10"><Spinner label="Loading report catalog..." /></div>}
              {listQ.error && <div className="my-4"><Banner kind="error" action={<Button variant="secondary" onClick={() => void listQ.refetch()}><RefreshCw className="h-3 w-3" aria-hidden /> Retry</Button>}>Could not load the report catalog from /api/reports ({listQ.error.status || 'network'}): {listQ.error.message}</Banner></div>}
              {listQ.data && (filtered.length > 0 ? narrowed ? (
                <ol className="mt-4 list-none">{filtered.map(report => <ReportRow key={report.id} report={report} selected={report.id === selectedId} onOpen={() => openReport(report.id)} />)}</ol>
              ) : (
                <div className="mt-5 space-y-5">{groups.map(group => <section key={group.label}><h3 className="border-b border-hairline pb-3 pt-2 text-xs font-semibold uppercase tracking-wider text-ink2">{group.label}<span className="tnum ml-2 font-normal">{group.reports.length}</span></h3><ol className="list-none">{group.reports.map(report => <ReportRow key={report.id} report={report} selected={report.id === selectedId} onOpen={() => openReport(report.id)} />)}</ol></section>)}</div>
              ) : <div className="my-6"><EmptyState icon={Filter} title="No reports match" message="Clear the search or adjust the categories to see more of the library." diagnostic={`q=${query ?? ''} tags=${tagFilter.join(',')} matched 0 of ${reports.length} reports`} action={<Button variant="secondary" onClick={() => patchParams({ tags: null, q: null })}>Clear search and categories</Button>} /></div>)}
            </div>
          </div>
        </section>
      </>}
    </div>
  )
}
