/** Sends the app's own requests to the engine in this tab instead of a server. */
import Engine from './engine?worker'

const engine = new Engine()
const waiting = new Map<number, { ok: (v: never) => void; no: (e: Error) => void; step?: ((s: string) => void) | undefined }>()
let last = 0
engine.onmessage = (e: MessageEvent<{ id: number; ok?: boolean; value?: unknown; step?: string }>) => {
  const w = waiting.get(e.data.id)
  if (!w) return
  if (e.data.step !== undefined) { w.step?.(e.data.step); return }
  waiting.delete(e.data.id)
  if (e.data.ok) w.ok(e.data.value as never); else w.no(new Error(String(e.data.value)))
}
let dead: Error | null = null
engine.onerror = () => { dead = new Error('This browser couldn’t run the try-it page. A current Chrome, Edge, Firefox or Safari on a computer works best.'); for (const w of waiting.values()) w.no(dead); waiting.clear() }

function ask<T>(message: object, step?: (s: string) => void): Promise<T> {
  if (dead) return Promise.reject(dead)
  return new Promise<T>((ok, no) => { const id = ++last; waiting.set(id, { ok: ok as (v: never) => void, no, step }); engine.postMessage({ ...message, id }) })
}

export const load = (zip: Uint8Array | null, step: (s: string) => void) => ask<{ anchor: number }>({ kind: 'load', zip }, step)
export const be = (capid: number | null) => ask({ kind: 'be', capid })

const network = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname + input.search : input.url
  if (!/^\/(api|auth)\//.test(url)) return network(input, init)
  const r = await ask<{ status: number; body: string }>({ kind: 'http', method: init?.method ?? 'GET', url, body: typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : null })
  return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json' } })
}
