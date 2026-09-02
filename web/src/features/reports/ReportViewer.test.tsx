/*
 * ReportViewer (features/reports/ReportViewer.tsx): the export lifecycle the
 * design review pinned. CSV export ends in a role="status" "Downloaded <file>"
 * line (browsers that hide the download shelf give no other sign the file was
 * produced). PDF export announces busy with aria-disabled + aria-busy and NEVER
 * the `disabled` attribute, because Chrome blurs a disabled element and would
 * drop the keyboard operator onto <body> mid-export (WCAG 2.4.3); a rejected
 * export renders the error Banner instead of failing silently. The parent keys
 * the viewer on report.id, so switching reports resets both the confirmation
 * and the error (a stale "Downloaded ..." must never sit under another report).
 *
 * jsdom has no URL.createObjectURL and would try to navigate on the download
 * anchor's click, so both are stubbed (TEST_PLAN.md, jsdom limitations). The
 * PDF stack is mocked at the library level (jspdf, jspdf-autotable) so the
 * real exportReportPdf still runs its filename and doc.save path. The one
 * behaviour that needs a controllable async boundary is the busy state: its
 * window is exactly the lazy `await loadPdfLibs()`, which is not observable
 * deterministically through a module mock, so exportReportPdf gets a seam
 * that delegates to the real function unless a test hands it a deferred.
 */
import type { ReportMeta, ReportResult } from '@shared/reportContracts'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import { buttonClass } from '../../components/ui'
import { formatExtractDay } from '../../components/dates'
import { expectNoA11yViolations } from '../../test/axe'
import { SQUADRON_ORGID } from '../../test/fixtures'
import {
  handlers as pagesReportsHandlers,
  PROMOTION_CSV_FILENAME,
  PROMOTION_PDF_FILENAME,
  promotionResult,
  REPORT_EXTRACT_DATE,
  reportPromotion,
  reportRosterExport,
  reportTraining,
} from '../../test/fixtures/pages-reports'
import { http, HttpResponse, server, serverError } from '../../test/msw'
import { renderWithProviders } from '../../test/render'
import ReportViewer from './ReportViewer'

const pdf = vi.hoisted(() => {
  const real: {
    exportReportPdf: ((meta: ReportMeta, result: ReportResult) => Promise<string>) | null
  } = { exportReportPdf: null }
  return {
    real,
    // Delegates to the real exportReportPdf (with jspdf mocked below) unless a
    // test overrides it with mockImplementationOnce. restoreMocks puts this
    // implementation back before every test.
    exportReportPdf: vi.fn((meta: ReportMeta, result: ReportResult): Promise<string> => {
      if (real.exportReportPdf === null) throw new Error('exportPdf seam used before the module loaded')
      return real.exportReportPdf(meta, result)
    }),
    save: vi.fn<(filename: string) => void>(),
    autoTable: vi.fn(),
  }
})

vi.mock('./exportPdf', async importOriginal => {
  const actual = await importOriginal<typeof import('./exportPdf')>()
  pdf.real.exportReportPdf = actual.exportReportPdf
  return { ...actual, exportReportPdf: pdf.exportReportPdf }
})

vi.mock('jspdf', () => {
  class FakeJsPdf {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } }
    setFontSize(): void {}
    setFont(): void {}
    text(): void {}
    addPage(): void {}
    addImage(): void {}
    save(filename: string): void {
      pdf.save(filename)
    }
  }
  return { jsPDF: FakeJsPdf }
})
vi.mock('jspdf-autotable', () => ({ default: pdf.autoTable }))
vi.mock('html2canvas', () => ({ default: vi.fn() }))

// jsdom has no URL.createObjectURL. Defined once for the file (not per test):
// downloadBlob revokes the URL on a 10s timer, which must still find a function.
const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:report')
const revokeObjectURL = vi.fn<(url: string) => void>()
Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true })
Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true, writable: true })

/** download= names of the anchors the export clicked (jsdom would try to navigate). */
let downloads: string[] = []

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function renderViewer(report: ReportMeta = reportPromotion) {
  return renderWithProviders(
    <ReportViewer
      key={report.id}
      report={report}
      orgid={SQUADRON_ORGID}
      descendants={false}
      onClose={vi.fn()}
    />,
    { route: `/reports?orgid=${SQUADRON_ORGID}&report=${report.id}` },
  )
}

const firstRow = () => screen.findByTestId('report-row-0')
const exportStatus = () => screen.getByTestId('report-export-status')

beforeEach(() => {
  server.use(...pagesReportsHandlers)
  downloads = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download)
  })
})

describe('ReportViewer: result rendering', () => {
  it('fetches the report for the scope and renders scope line, meta chips, and the table', async () => {
    renderViewer()
    expect(await firstRow()).toHaveTextContent('Capt Doe, Jane')

    expect(screen.getByRole('heading', { level: 3, name: 'Promotion Eligibility' })).toBeInTheDocument()
    expect(screen.getByText('Monroe Composite Squadron')).toBeInTheDocument()
    expect(screen.getByText('29 members in scope')).toBeInTheDocument()
    expect(screen.getByText(`Data as of ${formatExtractDay(REPORT_EXTRACT_DATE)}`)).toBeInTheDocument()
    expect(screen.getByText('2 rows')).toBeInTheDocument()
    expect(screen.getByText('eligible: 1')).toBeInTheDocument()

    const headers = screen.getAllByRole('columnheader').map(h => h.textContent?.trim())
    expect(headers).toEqual(['Member', 'Grade', 'Eligible'])
    // Header row + two data rows; the boolean cell reads as a word.
    expect(screen.getAllByRole('row')).toHaveLength(3)
    expect(screen.getByText('Yes')).toBeInTheDocument()
  })

  it('renders the empty state when the report generates zero rows', async () => {
    renderViewer(reportRosterExport)
    expect(await screen.findByText('No rows in this report')).toBeInTheDocument()
    expect(screen.queryByTestId('report-export-status')).toBeEmptyDOMElement()
  })

  it('shows the error Banner with a shared-Button Retry, and Retry re-runs the report', async () => {
    server.use(serverError(`/api/reports/${reportPromotion.id}`, 'db down'))
    const { user } = renderViewer()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not generate this report (500): db down')
    const retry = within(alert).getByRole('button', { name: /Retry/ })
    expect(retry.className).toBe(buttonClass('secondary'))

    server.use(http.get('/api/reports/:id', () => HttpResponse.json(promotionResult)))
    await user.click(retry)
    expect(await firstRow()).toHaveTextContent('Capt Doe, Jane')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('Close report calls onClose', async () => {
    const onClose = vi.fn()
    const { user } = renderWithProviders(
      <ReportViewer report={reportPromotion} orgid={SQUADRON_ORGID} descendants={false} onClose={onClose} />,
    )
    await firstRow()
    await user.click(screen.getByRole('button', { name: 'Close report' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('ReportViewer: CSV export', () => {
  it('downloads the slugified file and announces it in the role=status line', async () => {
    const { user } = renderViewer()
    await firstRow()
    expect(exportStatus()).toBeEmptyDOMElement()

    await user.click(screen.getByTestId('report-export-csv'))

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(createObjectURL.mock.calls[0]?.[0]).toBeInstanceOf(Blob)
    expect(downloads).toEqual([PROMOTION_CSV_FILENAME])

    const status = exportStatus()
    expect(status).toHaveAttribute('role', 'status')
    expect(status).toHaveTextContent(`Downloaded ${PROMOTION_CSV_FILENAME}`)
  })

  it('the confirmation is transient: the 8s timer clears it', async () => {
    const { user } = renderViewer()
    await firstRow()
    // Pass-through spy: the component schedules its dismissal with
    // window.setTimeout; invoking that exact callback stands in for the clock.
    const timers = vi.spyOn(window, 'setTimeout')

    await user.click(screen.getByTestId('report-export-csv'))
    expect(exportStatus()).toHaveTextContent(/^Downloaded /)

    const dismiss = timers.mock.calls.find(([, delay]) => delay === 8000)?.[0]
    expect(typeof dismiss).toBe('function')
    act(() => {
      ;(dismiss as () => void)()
    })
    expect(exportStatus()).toBeEmptyDOMElement()
  })
})

describe('ReportViewer: PDF export', () => {
  it('runs the real export against the mocked PDF stack and announces the file', async () => {
    const { user } = renderViewer()
    await firstRow()
    const button = screen.getByTestId('report-export-pdf')
    expect(button).toHaveTextContent('PDF')

    await user.click(button)

    expect(await screen.findByText(`Downloaded ${PROMOTION_PDF_FILENAME}`)).toBeInTheDocument()
    expect(pdf.save).toHaveBeenCalledWith(PROMOTION_PDF_FILENAME)
    expect(pdf.autoTable).toHaveBeenCalledTimes(1)
    expect(button).toBeEnabled()
    expect(button).not.toHaveAttribute('aria-busy')
    expect(button).not.toHaveAttribute('aria-disabled')
    expect(button).toHaveFocus()
  })

  it('announces busy with aria-disabled/aria-busy, never the disabled attribute, and keeps focus', async () => {
    const gate = deferred<string>()
    pdf.exportReportPdf.mockImplementationOnce(() => gate.promise)
    const { user } = renderViewer()
    await firstRow()
    const button = screen.getByTestId('report-export-pdf')

    await user.click(button)

    await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'))
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).not.toHaveAttribute('disabled')
    expect(button).toBeEnabled()
    expect(button).toHaveTextContent('Preparing PDF...')
    expect(button).toHaveFocus()

    // Re-entry is guarded in the handler, not by disabling the control.
    await user.click(button)
    expect(pdf.exportReportPdf).toHaveBeenCalledTimes(1)

    gate.resolve('held.pdf')
    expect(await screen.findByText('Downloaded held.pdf')).toBeInTheDocument()
    expect(button).not.toHaveAttribute('aria-busy')
    expect(button).not.toHaveAttribute('aria-disabled')
    expect(button).toHaveTextContent('PDF')
    // Same element, still focused: the button was never remounted or blurred.
    expect(button).toHaveFocus()
  })

  it('a rejected export renders the error Banner, drops any prior confirmation, and re-enables', async () => {
    const { user } = renderViewer()
    await firstRow()
    await user.click(screen.getByTestId('report-export-csv'))
    expect(exportStatus()).toHaveTextContent(/^Downloaded /)

    pdf.save.mockImplementationOnce(() => {
      throw new Error('disk full')
    })
    const button = screen.getByTestId('report-export-pdf')
    await user.click(button)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('PDF export failed: disk full. Try the export again.')
    expect(exportStatus()).toBeEmptyDOMElement()
    expect(button).toBeEnabled()
    expect(button).not.toHaveAttribute('aria-busy')
    expect(button).toHaveFocus()
  })
})

describe('ReportViewer: keyed remount on report switch', () => {
  it('a switch clears the export confirmation (the parent keys the viewer on report.id)', async () => {
    const { user, rerender } = renderViewer(reportPromotion)
    await firstRow()
    await user.click(screen.getByTestId('report-export-csv'))
    expect(exportStatus()).toHaveTextContent(`Downloaded ${PROMOTION_CSV_FILENAME}`)

    rerender(
      <ReportViewer
        key={reportTraining.id}
        report={reportTraining}
        orgid={SQUADRON_ORGID}
        descendants={false}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByRole('heading', { level: 3, name: 'Most Needed Training' })).toBeInTheDocument()
    expect(exportStatus()).toBeEmptyDOMElement()
    expect(await firstRow()).toHaveTextContent('Introduction to Safety')
  })

  it('a switch clears the export error too', async () => {
    pdf.save.mockImplementationOnce(() => {
      throw new Error('disk full')
    })
    const { user, rerender } = renderViewer(reportPromotion)
    await firstRow()
    await user.click(screen.getByTestId('report-export-pdf'))
    expect(await screen.findByRole('alert')).toHaveTextContent('PDF export failed')

    rerender(
      <ReportViewer
        key={reportTraining.id}
        report={reportTraining}
        orgid={SQUADRON_ORGID}
        descendants={false}
        onClose={vi.fn()}
      />,
    )

    await screen.findByRole('heading', { level: 3, name: 'Most Needed Training' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('ReportViewer: accessibility', () => {
  it('has no axe violations with a loaded report', async () => {
    const { container } = renderViewer()
    await firstRow()
    await expectNoA11yViolations(container)
  })
})
