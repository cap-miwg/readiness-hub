import Fastify, { type FastifyInstance } from 'fastify'
import fastifyCookie from '@fastify/cookie'
import { afterEach, describe, expect, it, vi } from 'vitest'

process.env.SESSION_SECRET ??= 'vitest-only-session-secret-0123456789'
process.env.AUTH_MODE = 'google'
process.env.BASE_URL = 'http://localhost:8080'
process.env.ADMIN_EMAILS = 'boss@example.org'

const { sessions, query } = vi.hoisted(() => ({
  sessions: new Map<string, { email: string; role: string }>(),
  query: vi.fn(),
}))
vi.mock('../src/db/pool.js', () => ({ pool: { query, connect: vi.fn() } }))

const { addResponseHooks, isLocalHost } = await import('../src/http.js')
const { csrfProtect, requireAdmin, requireAuth } = await import('../src/auth/guard.js')
const { registerAnnouncementRoutes } = await import('../src/api/announcements.js')
const { registerFeedbackRoutes } = await import('../src/api/feedback.js')

query.mockImplementation(async (sql: string, args: string[]) => {
  if (!sql.includes('FROM sessions')) return { rows: [], rowCount: 0 }
  const s = sessions.get(args[0]!)
  const now = new Date()
  return { rows: s ? [{ id: args[0], name: 'Test', created_at: now, last_seen_at: now, expires_at: new Date(now.getTime() + 3_600_000), ...s }] : [] }
})
sessions.set('member', { email: 'member@example.org', role: 'viewer' })
sessions.set('boss', { email: 'boss@example.org', role: 'admin' })
// Signed in as an administrator, then taken off the list.
sessions.set('former', { email: 'former@example.org', role: 'admin' })

const apps: FastifyInstance[] = []
afterEach(async () => { await Promise.all(apps.splice(0).map(a => a.close())) })

/** The app's real hooks and guards around a handler that records whether it ran. */
async function hub() {
  const ran = vi.fn(() => ({ secret: 'x'.repeat(3000) }))
  const app = Fastify()
  apps.push(app)
  await app.register(fastifyCookie, { secret: process.env.SESSION_SECRET as string })
  addResponseHooks(app, 'https://hub.example.org')
  app.addHook('onRequest', csrfProtect('http://localhost:8080'))
  app.get('/api/open', { preHandler: requireAuth }, async () => ran())
  app.delete('/api/admin/thing', { preHandler: [requireAuth, requireAdmin] }, async () => ran())
  registerAnnouncementRoutes(app)
  registerFeedbackRoutes(app)
  await app.ready()
  return { app, ran }
}
const as = (who: string) => ({ cookie: `rh_session=${who}`, origin: 'http://localhost:8080', 'x-rh-csrf': '1', 'accept-encoding': 'gzip' })

describe('a refused request never reaches its handler', () => {
  it.each([
    ['signed out', 'GET', '/api/open', {}, 401],
    ['signed out, admin action', 'DELETE', '/api/admin/thing', { origin: 'http://localhost:8080', 'x-rh-csrf': '1' }, 401],
    ['an ordinary member, admin action', 'DELETE', '/api/admin/thing', as('member'), 403],
    ['a former administrator', 'DELETE', '/api/admin/thing', as('former'), 403],
    ['another website', 'DELETE', '/api/admin/thing', { ...as('boss'), origin: 'https://evil.example' }, 403],
    ['no origin at all', 'DELETE', '/api/admin/thing', { cookie: 'rh_session=boss', 'x-rh-csrf': '1' }, 403],
  ] as const)('%s', async (_who, method, url, headers, status) => {
    const { app, ran } = await hub()
    const res = await app.inject({ method, url, headers: headers as Record<string, string> })
    expect(res.statusCode).toBe(status)
    // Let anything that wrongly kept going finish before looking.
    await new Promise(r => setTimeout(r, 20))
    expect(ran).not.toHaveBeenCalled()
  })

  it('writes nothing when a member calls the real admin routes', async () => {
    const { app } = await hub()
    for (const [method, url] of [['POST', '/api/admin/announcements'], ['PUT', '/api/admin/announcements/1'], ['DELETE', '/api/admin/announcements/1'], ['GET', '/api/admin/feedback']] as const) {
      query.mockClear()
      const res = await app.inject({ method, url, headers: as('member'), ...(method === 'POST' || method === 'PUT' ? { payload: { title: 'x', body: 'y' } } : {}) })
      await new Promise(r => setTimeout(r, 10))
      expect([url, res.statusCode]).toEqual([url, 403])
      expect(query.mock.calls.filter(([sql]) => !String(sql).includes('FROM sessions'))).toEqual([])
    }
  })

  it('still lets the right people through, compressed and with the security headers', async () => {
    const { app, ran } = await hub()
    expect((await app.inject({ method: 'DELETE', url: '/api/admin/thing', headers: as('boss') })).statusCode).toBe(200)
    const res = await app.inject({ method: 'GET', url: '/api/open', headers: as('member') })
    expect(res.statusCode).toBe(200)
    expect(res.headers).toMatchObject({ 'content-encoding': 'gzip', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000' })
    expect(ran).toHaveBeenCalledTimes(2)
  })
})

describe('dev mode', () => {
  it('answers only to this computer’s own names', () => {
    expect(['localhost:8090', '127.0.0.1:8080', 'localhost', '[::1]:8080'].map(isLocalHost)).toEqual([true, true, true, true])
    expect(['evil.example:8090', 'localhost.evil.example', '192.168.1.5:8080', undefined].map(isLocalHost)).toEqual([false, false, false, false])
  })
})
