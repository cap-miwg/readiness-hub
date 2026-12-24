import { day } from '../lib'

/** "27 August 2026" for provenance lines; the full year always shows on paper. */
export function formatExtractDay(iso: string): string {
  const d = new Date(iso)
  const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const t = day(s, 'long')
  return /\d{4}$/.test(t) ? t : `${t} ${d.getFullYear()}`
}

/** Render one report cell value as display text (rows are Record<string, unknown>). */
export function formatCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'string') return /^\d{4}-\d\d-\d\d$/.test(value) ? formatExtractDay(`${value}T12:00:00`).replace(/^(\d+ \w{3})\w*/, '$1') : value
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

/** What a reader should know before acting on a list; the server writes these. */
export function notesOf(result: { meta?: Record<string, unknown> }): string[] {
  const n = result.meta?.['notes']
  return Array.isArray(n) ? n.filter((x): x is string => typeof x === 'string') : []
}
