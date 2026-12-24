import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Download, FileDown, FileX, RefreshCw, X } from 'lucide-react'
import type { ReportMeta, ReportResult } from '@shared/reportContracts'
import { ApiError, apiFetch } from '../../api/client'
import { formatExtractDay } from '../../components/dates'
import { Badge, Banner, Button, DataTable, EmptyState, Panel, Spinner, type Column } from '../../components/ui'
import { exportReportCsv } from './exportCsv'
import { exportReportPdf } from './exportPdf'
import { formatCell, reportIcon } from './format'

interface IndexedRow {
  i: number
  cells: Record<string, unknown>
}

function reportPath(id: string, orgid: number | null, descendants: boolean): string {
  const params = new URLSearchParams()
  if (orgid !== null) params.set('orgid', String(orgid))
  if (descendants) params.set('descendants', '1')
  const qs = params.toString()
  return `/api/reports/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`
}

function useReportResult(id: string, orgid: number | null, descendants: boolean) {
  return useQuery<ReportResult, ApiError>({
    queryKey: ['report', id, orgid, descendants],
    queryFn: () => apiFetch<ReportResult>(reportPath(id, orgid, descendants)),
    staleTime: 60_000,
  })
}

function metaChips(meta: Record<string, unknown> | undefined): [string, string][] {
  if (!meta) return []
  const out: [string, string][] = []
  for (const [key, value] of Object.entries(meta)) {
    if (value === null) continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out.push([key, formatCell(value)])
    }
  }
  return out
}

export interface ReportViewerProps {
  report: ReportMeta
  orgid: number | null
  descendants: boolean
  onClose: () => void
}

export default function ReportViewer({ report, orgid, descendants, onClose }: ReportViewerProps) {
  const resultQ = useReportResult(report.id, orgid, descendants)
  const result = resultQ.data
  const [pdfBusy, setPdfBusy] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  // Boxed so exporting the same file twice is a new value, and the
  // confirmation re-announces.
  const [exported, setExported] = useState<{ filename: string } | null>(null)

  // The confirmation says the file left the app, then gets out of the way.
  useEffect(() => {
    if (exported === null) return
    const timer = window.setTimeout(() => setExported(null), 8000)
    return () => window.clearTimeout(timer)
  }, [exported])

  const failExport = (kind: string, err: unknown) => {
    setExported(null)
    setExportError(`${kind} export failed: ${err instanceof Error ? err.message : String(err)}.`)
  }

  const onExportCsv = () => {
    if (!result) return
    setExportError(null)
    try {
      setExported({ filename: exportReportCsv(report, result) })
    } catch (err) {
      failExport('CSV', err)
    }
  }

  // The PDF stack is lazy-loaded and the table is rendered client-side, so
  // this is the one action here that can run well past 400ms. Re-entry is
  // guarded here rather than with the `disabled` attribute: see the button.
  const onExportPdf = async () => {
    if (!result || pdfBusy) return
    setExportError(null)
    setPdfBusy(true)
    try {
      setExported({ filename: await exportReportPdf(report, result) })
    } catch (err) {
      failExport('PDF', err)
    } finally {
      setPdfBusy(false)
    }
  }

  const columns = useMemo<Column<IndexedRow>[]>(() => {
    if (!result) return []
    return result.columns.map((col, colIndex) => ({
      key: col.key,
      header: col.header,
      render: (row: IndexedRow) =>
        colIndex === 0 ? (
          <span data-testid={`report-row-${row.i}`}>{formatCell(row.cells[col.key])}</span>
        ) : (
          formatCell(row.cells[col.key])
        ),
      sortValue: (row: IndexedRow) => {
        const v = row.cells[col.key]
        if (v === null || v === undefined) return null
        if (typeof v === 'number') return v
        return formatCell(v)
      },
    }))
  }, [result])

  const rows = useMemo<IndexedRow[]>(
    () => (result ? result.rows.map((cells, i) => ({ i, cells })) : []),
    [result],
  )

  const Icon = reportIcon(report.icon)
  const chips = metaChips(result?.meta)

  return (
    <Panel padded={false} data-testid="report-viewer">
      <div className="flex flex-wrap items-start justify-between gap-5 border-b border-hairline px-5 py-6 sm:px-7">
        <div className="min-w-0 flex-1 basis-72">
          <p className="kicker mb-3 text-symbol">Report output</p>
          <h2 className="flex items-start gap-3 font-display text-2xl font-semibold leading-tight text-ink sm:text-3xl"><Icon className="mt-1 h-6 w-6 shrink-0" strokeWidth={1.5} aria-hidden />{report.title}</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink2">{report.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <>
            {result && (
              <>
                <span
                  className="tnum mr-2 text-sm font-medium text-ink2"
                  title={`Generated ${new Date(result.generatedAt).toLocaleString()}`}
                >
                  {result.rows.length} rows
                </span>
                <Button variant="outline" size="sm" data-testid="report-export-csv" onClick={onExportCsv}>
                  <Download className="h-4 w-4" aria-hidden /> CSV
                </Button>
                {/* Busy is announced, never enforced by the `disabled`
                    attribute: Chrome blurs a disabled element, so disabling the
                    focused button mid-export drops the keyboard operator onto
                    <body> and leaves them there (WCAG 2.4.3). aria-disabled +
                    aria-busy carry the same semantics while the button keeps
                    focus; the handler's `if (pdfBusy) return` stops the second
                    generation the disabled state used to stop. */}
                <Button
                  variant="outline"
                  size="sm"
                  data-testid="report-export-pdf"
                  onClick={() => void onExportPdf()}
                  aria-disabled={pdfBusy || undefined}
                  aria-busy={pdfBusy || undefined}
                  className="aria-disabled:opacity-50"
                >
                  {pdfBusy ? (
                    <>
                      <Spinner /> Preparing PDF...
                    </>
                  ) : (
                    <>
                      <FileDown className="h-4 w-4" aria-hidden /> PDF
                    </>
                  )}
                </Button>
              </>
            )}
            <button
              type="button"
              data-testid="report-viewer-close"
              onClick={onClose}
              aria-label="Close report"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-ink2 hover:bg-gray20 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </>
        </div>
      </div>
      <div className="p-5 sm:p-7">
        {resultQ.isPending && (
          <div className="flex justify-center py-10">
            <Spinner label={`Generating ${report.title}...`} />
          </div>
        )}

        {resultQ.error && (
          <Banner
            kind="error"
            action={
              <Button variant="secondary" onClick={() => void resultQ.refetch()}>
                <RefreshCw className="h-3 w-3" aria-hidden /> Retry
              </Button>
            }
          >
            Could not generate this report ({resultQ.error.status || 'network'}):{' '}
            {resultQ.error.message}
          </Banner>
        )}

        {exportError !== null && (
          <Banner kind="error" className="mb-3">
            {exportError} Try the export again.
          </Banner>
        )}

        {/* Terminal step of the flow: browsers that hide the download shelf give
            no sign the file was produced, so the app says so itself. */}
        <p
          role="status"
          data-testid="report-export-status"
          className="mb-3 flex items-center gap-1.5 text-sm text-ink2 empty:hidden"
        >
          {exported !== null && (
            <>
              <Check className="h-4 w-4 shrink-0 text-symbol" aria-hidden />
              Downloaded {exported.filename}
            </>
          )}
        </p>

        {result && (
          <div className="space-y-3">
            <div className="tnum flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink2">
              <span className="font-medium text-ink">{result.scope.orgName}</span>
              {result.scope.descendants && <Badge tone="blue">including sub-units</Badge>}
              <span aria-hidden className="text-muted">
                |
              </span>
              <span>{result.scope.memberCount} members in scope</span>
              <span aria-hidden className="text-muted">
                |
              </span>
              {/* "As of" is reserved for extract dates; generation time is secondary. */}
              <span className="text-ink">
                {result.extractDate != null
                  ? `Data as of ${formatExtractDay(result.extractDate)}`
                  : 'Extract date unknown'}
              </span>
              <span className="text-xs">
                generated {new Date(result.generatedAt).toLocaleString()}
              </span>
            </div>

            {chips.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {chips.map(([key, value]) => (
                  <Badge key={key} tone="slate" title={key}>
                    {key}: {value}
                  </Badge>
                ))}
              </div>
            )}

            {result.columns.length > 4 && result.rows.length > 0 && (
              <p className="text-xs text-ink2 md:hidden">Scroll across the table to see all {result.columns.length} columns. Tap a column heading to sort.</p>
            )}
            <div className={result.columns.length > 4 ? '[&_table]:min-w-[760px]' : undefined}>
            <DataTable<IndexedRow>
              variant="plain"
              columns={columns}
              rows={rows}
              rowKey={row => row.i}
              maxHeight="65vh"
              empty={
                <EmptyState
                  icon={FileX}
                  title="No rows in this report"
                  message="The report generated successfully but produced no rows for the current scope."
                  diagnostic={`report=${report.id} orgid=${result.scope.orgid} descendants=${result.scope.descendants ? '1' : '0'} members=${result.scope.memberCount} generatedAt=${result.generatedAt}`}
                />
              }
            />
            </div>
          </div>
        )}
      </div>
    </Panel>
  )
}
