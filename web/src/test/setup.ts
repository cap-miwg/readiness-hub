/*
 * Runs before every test file (vitest.config.ts setupFiles).
 *
 * - jest-dom matchers (toHaveAccessibleName, toHaveFocus, ...), typed for vitest.
 * - MSW request interception with `onUnhandledRequest: 'error'`, so a page test
 *   that hits an endpoint nobody stubbed fails loudly instead of hanging.
 * - Relative-URL fetch: the app calls same-origin paths like '/api/me', which
 *   Node's fetch rejects ("Failed to parse URL"). We absolutize against
 *   window.location.origin AFTER MSW has installed its interceptor, so the
 *   wrapper is outermost and MSW sees a URL it can match.
 * - jsdom gaps the kit touches: matchMedia, ResizeObserver, IntersectionObserver,
 *   scrollIntoView/scrollBy/scrollTo, and a silent canvas getContext. The
 *   charts (StrengthChart, Sparkline) are hand-drawn SVG and need no mock.
 * - Document identity: `lang` and the title match web/index.html so the
 *   page-level axe rules (html-has-lang, document-title) are meaningful.
 * - Per-test hygiene: unmount, reset handler overrides, clear localStorage
 *   (Section persistence keys), so tests never leak into one another.
 */
import '@testing-library/jest-dom/vitest'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { cleanup } from '@testing-library/react'
import { server } from './msw'

// --- jsdom gaps -------------------------------------------------------------

if (typeof window.matchMedia !== 'function') {
  const stub = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList
  Object.defineProperty(window, 'matchMedia', { value: stub, writable: true, configurable: true })
}

class ObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): never[] {
    return []
  }
}
if (!('ResizeObserver' in window)) {
  Object.defineProperty(window, 'ResizeObserver', { value: ObserverStub, writable: true, configurable: true })
}
if (!('IntersectionObserver' in window)) {
  Object.defineProperty(window, 'IntersectionObserver', {
    value: ObserverStub,
    writable: true,
    configurable: true,
  })
}

if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => undefined
}
if (typeof Element.prototype.scrollBy !== 'function') {
  Element.prototype.scrollBy = () => undefined
}
Object.defineProperty(window, 'scrollTo', { value: () => undefined, writable: true, configurable: true })

// What web/index.html ships; page-level axe checks html-has-lang and document-title.
document.documentElement.lang = 'en'
document.title = 'Readiness Hub'

// vitest's jsdom environment does not always expose Web Storage on the global
// window. Section persistence and the per-test reset below need it, so install
// an in-memory Storage when it is missing (or when jsdom throws for an opaque
// origin). Reading the property itself can throw, hence the try.
function memoryStorage(): Storage {
  const m = new Map<string, string>()
  const s = {
    get length(): number {
      return m.size
    },
    clear: (): void => m.clear(),
    getItem: (k: string): string | null => m.get(k) ?? null,
    key: (i: number): string | null => [...m.keys()][i] ?? null,
    removeItem: (k: string): void => {
      m.delete(k)
    },
    setItem: (k: string, v: string): void => {
      m.set(k, String(v))
    },
  }
  return s as unknown as Storage
}
for (const name of ['localStorage', 'sessionStorage'] as const) {
  let present = false
  try {
    present = typeof window[name] === 'object' && window[name] !== null
  } catch {
    present = false
  }
  if (!present) {
    const storage = memoryStorage()
    Object.defineProperty(window, name, { value: storage, configurable: true, writable: true })
    Object.defineProperty(globalThis, name, { value: storage, configurable: true, writable: true })
  }
}

// jsdom's canvas returns null and logs "not implemented"; return null quietly.
// Nothing in the app draws to a canvas in tests (the charts are inline SVG);
// this only silences the warning if a dependency probes for one.
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
  value: () => null,
  writable: true,
  configurable: true,
})

// --- MSW lifecycle ------------------------------------------------------------

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  const mswFetch = globalThis.fetch
  const absolutizing = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const target =
      typeof input === 'string' && input.startsWith('/')
        ? new URL(input, window.location.origin).toString()
        : input
    return mswFetch(target, init)
  }
  globalThis.fetch = absolutizing as typeof fetch
})

afterEach(() => {
  cleanup()
  server.resetHandlers()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

afterAll(() => {
  server.close()
})
