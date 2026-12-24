import { useEffect, useRef, useState } from 'react'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "8 October 2026"; short: "8 Oct 2026"; the year drops when it is this year. */
export function day(iso: string | null, style: 'long' | 'short' = 'short'): string {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  const name = MONTHS[m! - 1]!
  const year = y === new Date().getFullYear() ? '' : ` ${y}`
  return `${d} ${style === 'long' ? name : name.slice(0, 3)}${year}`
}
export const monthYear = (iso: string | null): string => {
  if (!iso) return ''
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS[m! - 1]!.slice(0, 3)} ${y}`
}
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
export const count = (n: number): string => WORDS[n] ?? String(n)
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** How long from now, in the unit a person would use. */
export function span(days: number): string {
  const n = Math.abs(days)
  if (n < 60) return plural(n, 'day')
  if (n < 720) return plural(Math.round(n / 30.4), 'month')
  return plural(Math.round(n / 365.25), 'year')
}

/** "MONROE COMPOSITE SQDN" to "Monroe Composite Squadron". */
export function unitName(raw: string): string {
  return raw.trim().toLowerCase().replace(/\bsqdn\b/g, 'squadron').replace(/\bgp\b/g, 'group').replace(/(^|[\s/-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\bHq\b/g, 'HQ')
}

export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 1200 : window.innerWidth))
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(e => setW(Math.round(e[0]!.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** Today where the reader is, never UTC. */
export const today = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
