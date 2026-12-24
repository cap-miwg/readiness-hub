import type { jsPDF } from 'jspdf'
import type { ReportMeta, ReportResult } from '@shared/reportContracts'
import { today } from '../lib'
import { formatCell, formatExtractDay, notesOf, slugify } from './format'

/** Lazy-load the PDF stack so it stays out of the main bundle. */
export async function loadPdfLibs() {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  return { jsPDF, autoTable: autoTableMod.default }
}

// Wide reports forced to landscape regardless of column count
// (v1 Index.html:5831-5849 detectOrientation).
const LANDSCAPE_REPORT_IDS: ReadonlySet<string> = new Set([
  'promotion-requirements',
  'aerospace-education',
  'encampment-status',
  'near-promotion',
  'cac-representatives',
  'promotion',
  'tlc-compliance',
])

export type PdfOrientation = 'portrait' | 'landscape'

export function orientationFor(reportId: string, columnCount: number): PdfOrientation {
  if (LANDSCAPE_REPORT_IDS.has(reportId) || columnCount > 6) return 'landscape'
  return 'portrait'
}

/**
 * Extract provenance for the printed page ("As of" is reserved for extract
 * dates): the CAPWATCH extract day the rows were built from, with the export
 * day in parentheses.
 */
export function pdfProvenanceLine(result: ReportResult, exportedAtIso: string): string {
  const exported = formatExtractDay(exportedAtIso)
  if (result.extractDate == null) return `Extract date unknown (exported ${exported})`
  return `Data as of ${formatExtractDay(result.extractDate)} (exported ${exported})`
}

function addHeader(doc: jsPDF, title: string, result: ReportResult): number {
  let y = 15
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.text(title, doc.internal.pageSize.getWidth() / 2, y, { align: 'center' })
  y += 8
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  const scopeSuffix = result.scope.descendants ? ' (including sub-units)' : ''
  doc.text(`Scope: ${result.scope.orgName}${scopeSuffix}`, 15, y)
  y += 5
  doc.text(`Members in scope: ${result.scope.memberCount}`, 15, y)
  y += 5
  doc.text(pdfProvenanceLine(result, new Date().toISOString()), 15, y)
  return y + 8
}

/** Returns the filename written, so the viewer can name the file it produced. */
export async function exportReportPdf(meta: ReportMeta, result: ReportResult): Promise<string> {
  const { jsPDF, autoTable } = await loadPdfLibs()
  const doc = new jsPDF({
    orientation: orientationFor(meta.id, result.columns.length),
    unit: 'mm',
    format: 'a4',
  })
  const startY = addHeader(doc, meta.title, result)

  if (result.rows.length === 0) {
    doc.setFontSize(10)
    doc.setFont('helvetica', 'italic')
    doc.text('No rows for this scope.', 15, startY + 4)
  } else {
    autoTable(doc, {
      startY,
      head: [result.columns.map(c => c.header)],
      body: result.rows.map(row => result.columns.map(c => formatCell(row[c.key]))),
      styles: { fontSize: 8, cellPadding: 2 },
      // Symbol Blue #001871, the one chromatic voice (design plan section 3).
      headStyles: { fillColor: [0, 24, 113], textColor: 255, fontStyle: 'bold', fontSize: 8 },
      margin: { left: 15, right: 15 },
      theme: 'grid',
    })
    // The caveats travel with the paper, not just the screen.
    const lines = notesOf(result).flatMap(n => doc.splitTextToSize(n.replace(/[“”]/g, '"').replace(/’/g, "'"), doc.internal.pageSize.getWidth() - 30) as string[])
    if (lines.length > 0) {
      let y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY) + 8
      if (y + lines.length * 4.5 > doc.internal.pageSize.getHeight() - 12) { doc.addPage(); y = 18 }
      doc.setFontSize(9)
      doc.setFont('helvetica', 'normal')
      doc.text(lines, 15, y, { lineHeightFactor: 1.35 })
    }
  }

  const date = today(new Date(result.generatedAt))
  const filename = `${slugify(result.scope.orgName)}-${slugify(meta.title)}-${date}.pdf`
  doc.save(filename)
  return filename
}
