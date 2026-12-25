/**
 * The Hub's server, running in a browser worker. It loads the same loader,
 * rules, SQL and handlers the real server uses; only the database driver and
 * the web framework underneath are stand-ins (see shims/).
 */
import './shims/env'
import { openDatabase } from './shims/pg'
import { visitor } from './shims/guard'
import { ingestZip } from '../../server/src/ingest/run.js'
import { demoToday, generateDemoZip, DEMO_ORGIDS } from '../../server/src/seed/generateDemo.js'
import { registerMetaRoutes, resolveHomeOrgid } from '../../server/src/api/meta.js'
import { registerOrgRoutes } from '../../server/src/api/orgs.js'
import { registerMemberRoutes } from '../../server/src/api/members.js'
import { registerParticipationRoutes } from '../../server/src/api/participation.js'
import { registerRecordRoutes } from '../../server/src/api/record.js'
import { registerBoardRoutes } from '../../server/src/api/board.js'
import { registerStaffRoutes } from '../../server/src/api/staff.js'
import { registerReportRoutes } from '../../server/src/api/reports.js'

const migrations = import.meta.glob<string>('../../server/migrations/*.sql', { query: '?raw', import: 'default', eager: true })

// --- Just enough of the web framework ---

interface Req { method: string; url: string; params: Record<string, string>; query: Record<string, string>; body: unknown; headers: Record<string, string>; rhSession?: unknown }
interface Answer { status: number; body: string }
type Handler = (req: Req, reply: Reply) => unknown
interface Route { method: string; match: RegExp; keys: string[]; before: Handler[]; handler: Handler }

class Reply {
  status = 200
  sent = false
  body: unknown
  code(n: number) { this.status = n; return this }
  header() { return this }
  type() { return this }
  send(body: unknown) { this.sent = true; this.body = body; return this }
}

const routes: Route[] = []
const add = (method: string) => (path: string, a: { preHandler?: Handler | Handler[] } | Handler, b?: Handler) => {
  const keys: string[] = []
  const match = new RegExp(`^${path.replace(/:(\w+)/g, (_, k: string) => { keys.push(k); return '([^/]+)' })}$`)
  const opts = typeof a === 'function' ? {} : a
  routes.push({ method, match, keys, before: [opts.preHandler ?? []].flat(), handler: b ?? (a as Handler) })
}
const app = { get: add('GET'), post: add('POST'), put: add('PUT'), delete: add('DELETE'), addHook() {} } as never

registerMetaRoutes(app); registerOrgRoutes(app); registerMemberRoutes(app); registerParticipationRoutes(app); registerRecordRoutes(app); registerBoardRoutes(app); registerStaffRoutes(app)
const ready = registerReportRoutes(app)
const get = add('GET'), post = add('POST')
get('/api/me', async () => ({ email: visitor.email, name: visitor.name, role: visitor.role, authMode: 'google', homeOrgid: (await resolveHomeOrgid(visitor.email)) ?? undefined, ingestAllowed: false }))
get('/api/announcements', () => ({ announcements: [] }))
post('/api/feedback', (_q, r) => r.code(400).send({ error: 'This try-it page can’t send notes. Please open an issue on the project’s GitHub page, without names or CAP IDs.' }))
post('/auth/logout', () => ({ ok: true }))

async function answer(method: string, address: string, body: unknown): Promise<Answer> {
  await ready
  const url = new URL(address, 'http://here')
  for (const r of routes) {
    const m = r.method === method ? r.match.exec(url.pathname) : null
    if (!m) continue
    const req: Req = { method, url: url.pathname + url.search, body, headers: {}, query: Object.fromEntries(url.searchParams), params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1]!)])) }
    const reply = new Reply()
    for (const h of [...r.before, r.handler]) { const out = await h(req, reply); if (reply.sent) break; if (h === r.handler && out !== undefined) reply.send(out) }
    return { status: reply.status, body: JSON.stringify(reply.body ?? null) }
  }
  return { status: 404, body: '{"error":"not found"}' }
}

// --- Loading ---

let made = false
async function load(zip: Uint8Array, demo: boolean, tell: (step: string) => void): Promise<{ anchor: number }> {
  tell('Starting a private database in this tab')
  const db = await openDatabase()
  if (!made) { for (const name of Object.keys(migrations).sort()) await db.exec(migrations[name]!); made = true }
  tell('Reading the file')
  const names: Record<string, string> = { members: 'members', mbr_tasks: 'emergency services tasks', pl_member_task_credit: 'training', attendance_attendees: 'attendance', computed: 'promotions and qualifications' }
  const say = (m: string) => { const t = /into (\w+?)__incoming/.exec(m)?.[1]; if (t && names[t]) tell(`Loaded ${names[t]}`); if (/attendance_guests__incoming|computed|compute/.test(m)) tell('Working out promotions, qualifications and teams') }
  const res = await ingestZip(zip as Buffer, { source: demo ? 'demo' : 'upload', force: true }, { info: say, warn: () => {}, error: () => {} })
  if (!res.ok) throw new Error(res.error ?? 'That file didn’t load.')
  return { anchor: demo ? DEMO_ORGIDS.wing : res.anchorOrgid! }
}

type Ask = { id: number } & ({ kind: 'http'; method: string; url: string; body: unknown } | { kind: 'load'; zip: Uint8Array | null } | { kind: 'be'; capid: number | null })
self.onmessage = (e: MessageEvent<Ask>) => {
  const q = e.data
  const done = (ok: boolean, value: unknown) => self.postMessage({ id: q.id, ok, value })
  const work = q.kind === 'http' ? answer(q.method, q.url, q.body)
    : q.kind === 'be' ? Promise.resolve((visitor.email = q.capid === null ? 'visitor@example.org' : `${q.capid}@example.org`))
    : load(q.zip ?? (generateDemoZip(undefined, demoToday()) as Uint8Array), q.zip === null, step => self.postMessage({ id: q.id, step }))
  work.then(v => done(true, v), (err: unknown) => done(false, err instanceof Error ? err.message : 'Something went wrong.'))
}
