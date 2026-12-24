import { useEffect, useSyncExternalStore } from 'react'

const KEY = 'rh.appearance'
const EVENT = 'rh-appearance-change'
export interface Appearance { density: 'comfortable' | 'compact'; motion: 'automatic' | 'reduce' }
const defaults: Appearance = { density: 'comfortable', motion: 'automatic' }
function read() { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }
function subscribe(listener: () => void) {
  window.addEventListener('storage', listener)
  window.addEventListener(EVENT, listener)
  return () => { window.removeEventListener('storage', listener); window.removeEventListener(EVENT, listener) }
}
export function saveAppearance(value: Appearance): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
    window.dispatchEvent(new Event(EVENT))
    return true
  } catch { return false }
}
export function useAppearance(): Appearance {
  const raw = useSyncExternalStore(subscribe, read, () => '')
  let parsed: Partial<Appearance> = defaults
  try { parsed = JSON.parse(raw) ?? defaults } catch { /* Default on unreadable preferences. */ }
  const density = parsed.density === 'compact' ? 'compact' : 'comfortable'
  const motion = parsed.motion === 'reduce' ? 'reduce' : 'automatic'
  useEffect(() => {
    document.documentElement.dataset.density = density
    document.documentElement.dataset.motion = motion
  }, [density, motion])
  return { density, motion }
}
