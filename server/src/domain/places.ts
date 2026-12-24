/** Where units meet: tidy town names, and how far apart they are. */

const KEEP = new Set(['ANGB', 'AFB', 'ARB', 'JRB', 'AFS', 'NAS'])
/** "SELFRIDGE  ANGB" to "Selfridge ANGB"; "Sault Ste Marie" stays as it is. */
export function townName(raw: string | null): string | null {
  const t = (raw ?? '').trim().replace(/\s+/g, ' ')
  if (t === '') return null
  return t.split(' ').map(w => (KEEP.has(w.toUpperCase()) ? w.toUpperCase() : /[a-z]/.test(w) && /^[A-Z]/.test(w) ? w : w.toLowerCase().replace(/(^|[-'.])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()))).join(' ')
}

export interface Point { lat: number; lon: number }
export function pointOf(lat: string | null, lon: string | null): Point | null {
  const a = Number.parseFloat(lat ?? ''), b = Number.parseFloat(lon ?? '')
  // Zero, zero is what an empty form saves. Nobody meets there.
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a !== 0 || b !== 0) ? { lat: a, lon: b } : null
}
/** Straight-line miles. The drive is longer. */
export function miles(a: Point, b: Point): number {
  const r = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2
  return 2 * 3958.8 * Math.asin(Math.sqrt(h))
}
