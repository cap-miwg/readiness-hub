import { Component, type ReactNode } from 'react'
import { Plain } from './Plain'

const KEY = 'rh.reloaded'

/**
 * A page left open across an update asks for script files that no longer
 * exist. Reload once to pick up the new version; if that was moments ago, stop
 * and let the message below explain, rather than reload forever.
 */
export function reloadForUpdate(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { return false }
  window.location.reload()
  return true
}

/** The last net: one broken part never leaves a blank screen. */
export class Oops extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    if (!this.state.broken) return this.props.children
    return <Plain title="Something went wrong on this page" onRetry={() => window.location.reload()} action={<a className="btn light" href={import.meta.env.BASE_URL}>Go to my page</a>}>Your records are fine. Try again, and if it keeps happening, tell your wing’s IT team what you were looking at.</Plain>
  }
}
