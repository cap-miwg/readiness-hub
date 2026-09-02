import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Filter, RefreshCw, Search } from 'lucide-react'
import clsx from 'clsx'
import type { ReportMeta, ReportsListResponse } from '@shared/reportContracts'
import { ApiError, apiFetch, useOrgs } from '../api/client'
import { useListParam, useOrgScope, useStringParam } from '../lib/urlState'
import {
  Banner,
  Button,
  EmptyState,
  ExpandCollapseAllControl,
  FilterMenu,
  PageHeader,
  Panel,
  Spinner,
} from '../components/ui'
import { optionCounts } from '../features/members/shared'
import ReportViewer from '../features/reports/ReportViewer'
import { formatTagLabel, groupByCategory, reportIcon } from '../features/reports/format'

/*
 * Reports (V2-DESIGN-PLAN.md section 6): a searchable hairline list, not a
 * card grid. Whole-row tap targets, monochrome ink icons (accent colors
 * ignored: category is never a color), one search input plus the shared
 * category FilterMenu (AND semantics, v1 parity), and the selected report's
 * viewer below. The resting catalog is chunked by primary category; a search
 * or category filter is already a narrowing, so those results go flat.
 */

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
          'flex w-full items-start gap-3 rounded-md px-2 py-3.5 text-left transition-colors hover:bg-sunken',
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
          <span className="mt-0.5 block text-sm text-ink2">{report.description}</span>
        </span>
        <span className="kicker mt-1 hidden shrink-0 text-right text-muted sm:block">
          {report.tags.map(formatTagLabel).join(' · ')}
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
  const [selectedId, setSelectedId] = useStringParam('report')
  const [catalogCollapsed, setCatalogCollapsed] = useState(false)
  const viewerRef = useRef<HTMLDivElement>(null)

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

  // The viewer renders below the list; bring it into view on selection so a
  // row tap lands on the result, not on more catalog.
  useEffect(() => {
    if (selectedId !== null) {
      viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [selectedId])

  const openReport = (id: string) => {
    setSelectedId(id)
    setCatalogCollapsed(true)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports"
        subtitle="Every export prints the extract date it was generated from"
      />

      {selectedId !== null && listQ.data && selected === null && (
        <Banner kind="warn">
          Unknown report id in the URL: {selectedId}. Pick a report from the catalog below.
        </Banner>
      )}

      <Panel as="section" aria-label="Report catalog">
        <div className="flex items-baseline gap-3">
          <h2 className="kicker text-ink">Report catalog</h2>
          {listQ.data && (
            <span className="tnum text-sm text-ink2">
              {filtered.length === reports.length
                ? `${reports.length} reports`
                : `${filtered.length} of ${reports.length}`}
            </span>
          )}
          <span className="ml-auto" data-testid="report-catalog-toggle">
            <ExpandCollapseAllControl
              onExpandAll={() => setCatalogCollapsed(false)}
              onCollapseAll={() => setCatalogCollapsed(true)}
            />
          </span>
        </div>

        {!catalogCollapsed && (
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted" aria-hidden />
                <input
                  type="search"
                  value={query ?? ''}
                  data-testid="report-search"
                  onChange={e => setQuery(e.target.value === '' ? null : e.target.value)}
                  placeholder="Search reports..."
                  aria-label="Search reports"
                  className="w-full rounded-md border border-hairline bg-paper py-2 pl-8 pr-3 text-sm text-ink placeholder:text-muted focus:border-symbol focus:outline-none"
                />
              </div>
              {/* Clearing the categories lives inside FilterMenu's popover
                  ("Clear selection"), the same control Seniors and Cadets
                  use. No second clear affordance out here. */}
              {tagOptions.length > 0 && (
                <span data-testid="report-tag-filter">
                  <FilterMenu
                    label="Category"
                    options={tagOptions}
                    selected={tagFilter}
                    onChange={setTagFilter}
                  />
                </span>
              )}
            </div>

            {listQ.isPending && (
              <div className="flex justify-center py-10">
                <Spinner label="Loading report catalog..." />
              </div>
            )}

            {listQ.error && (
              <div className="mt-4">
                <Banner
                  kind="error"
                  action={
                    <Button variant="secondary" onClick={() => void listQ.refetch()}>
                      <RefreshCw className="h-3 w-3" aria-hidden /> Retry
                    </Button>
                  }
                >
                  Could not load the report catalog from /api/reports (
                  {listQ.error.status || 'network'}): {listQ.error.message}
                </Banner>
              </div>
            )}

            {listQ.data &&
              (filtered.length > 0 ? (
                narrowed ? (
                  <ol className="mt-4 list-none border-t border-hairline">
                    {filtered.map(report => (
                      <ReportRow
                        key={report.id}
                        report={report}
                        selected={report.id === selectedId}
                        onOpen={() => openReport(report.id)}
                      />
                    ))}
                  </ol>
                ) : (
                  <div className="mt-4 space-y-5">
                    {groups.map(group => (
                      <section key={group.label}>
                        <h3 className="kicker sticky top-14 z-10 bg-paper py-1.5 text-ink2">
                          {group.label}
                          <span className="tnum ml-2 font-normal">{group.reports.length}</span>
                        </h3>
                        <ol className="list-none border-t border-hairline">
                          {group.reports.map(report => (
                            <ReportRow
                              key={report.id}
                              report={report}
                              selected={report.id === selectedId}
                              onOpen={() => openReport(report.id)}
                            />
                          ))}
                        </ol>
                      </section>
                    ))}
                  </div>
                )
              ) : (
                <div className="mt-4">
                  <EmptyState
                    icon={Filter}
                    title="No reports match"
                    message="Clear the search or adjust the categories to see more of the catalog."
                    diagnostic={`q=${query ?? ''} tags=${tagFilter.join(',')} matched 0 of ${reports.length} reports`}
                    action={
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setTagFilter([])
                          setQuery(null)
                        }}
                      >
                        Clear search and categories
                      </Button>
                    }
                  />
                </div>
              ))}
          </div>
        )}
      </Panel>

      {selected && (
        <div ref={viewerRef} className="scroll-mt-16">
          {/* Keyed on the report id so switching reports gets a fresh viewer:
              the export confirmation and the export error belong to one
              report, and without this they survive the switch and read as if
              the newly opened report had been exported (or had failed). */}
          <ReportViewer
            key={selected.id}
            report={selected}
            orgid={orgid}
            descendants={scope.descendants}
            onClose={() => {
              setSelectedId(null)
              setCatalogCollapsed(false)
            }}
          />
        </div>
      )}
    </div>
  )
}
