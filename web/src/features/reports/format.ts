import {
  AlertCircle,
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle,
  Clock,
  FileText,
  GraduationCap,
  List,
  Plane,
  RefreshCw,
  Shield,
  ShieldCheck,
  Stamp,
  Target,
  Tent,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { ReportMeta } from '@shared/reportContracts'

// Icon names served by ReportMeta.icon (server reports/catalog.ts, v1 parity
// with Index.html:4274-4455 reportCatalog, plus the module-roadmap additions:
// CalendarCheck for expiring-quals windows, UserMinus for the transfers
// ledger). Unknown names fall back to FileText. All report icons render
// monochrome ink: ReportMeta.accent is served for v1 parity and deliberately
// ignored, because category is never a color (V2-DESIGN-PLAN.md section 3).
const REPORT_ICONS: Record<string, LucideIcon> = {
  AlertCircle,
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle,
  Clock,
  FileText,
  GraduationCap,
  List,
  Plane,
  RefreshCw,
  Shield,
  ShieldCheck,
  Stamp,
  Target,
  Tent,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users,
}

export function reportIcon(name: string): LucideIcon {
  return REPORT_ICONS[name] ?? FileText
}

export function formatTagLabel(tag: string): string {
  return tag
    .split(' ')
    .map(w => (w === '&' ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

/*
 * Catalog partition: two dozen reports in one flat list is a wall, so the
 * default view groups them under one primary category. A report carries
 * several tags, so the first group claiming any of them wins: the order below
 * is the priority, which is why 'readiness' sits last (nearly every report
 * carries it) and reads as the residual "everything else operational" group.
 */
const OTHER_CATEGORY = 'Other reports'

export const REPORT_CATEGORIES: readonly { label: string; tags: readonly string[] }[] = [
  {
    label: 'Education & training',
    tags: ['education & training', 'specialty track', 'duty assignment'],
  },
  { label: 'Cadet achievements', tags: ['achievements'] },
  { label: 'Activities', tags: ['activities'] },
  { label: 'Participation', tags: ['participation'] },
  { label: 'Membership & recruiting', tags: ['membership', 'recruiting', 'retention'] },
  { label: 'Awards & compliance', tags: ['compliance', 'leadership'] },
  { label: 'Readiness', tags: ['readiness'] },
]

export function primaryCategory(report: ReportMeta): string {
  for (const group of REPORT_CATEGORIES) {
    if (group.tags.some(tag => report.tags.includes(tag))) return group.label
  }
  return OTHER_CATEGORY
}

/** Reports bucketed by primary category, in catalog order, empties dropped. */
export function groupByCategory(
  reports: readonly ReportMeta[],
): { label: string; reports: ReportMeta[] }[] {
  const buckets = new Map<string, ReportMeta[]>()
  for (const report of reports) {
    const label = primaryCategory(report)
    const bucket = buckets.get(label)
    if (bucket) bucket.push(report)
    else buckets.set(label, [report])
  }
  return [...REPORT_CATEGORIES.map(g => g.label), OTHER_CATEGORY].flatMap(label => {
    const bucket = buckets.get(label)
    return bucket ? [{ label, reports: bucket }] : []
  })
}

/** Render one report cell value as display text (rows are Record<string, unknown>). */
export function formatCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(formatCell).filter(s => s !== '').join('; ')
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
