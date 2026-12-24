import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
process.env.SESSION_SECRET ??= 'vitest-only-session-secret-0123456789'
process.env.BASE_URL = 'http://localhost:8080'

const { snapshotQuery, outsideQuery, release } = vi.hoisted(() => ({
  snapshotQuery: vi.fn(),
  outsideQuery: vi.fn(() => { throw new Error('dataset query escaped snapshot') }),
  release: vi.fn(),
}))
vi.mock('../src/db/pool.js', () => ({ pool: {
  query: outsideQuery,
  connect: async () => ({ query: snapshotQuery, release }),
} }))
vi.mock('../src/auth/guard.js', () => ({ requireAuth: async () => {}, requireAdmin: async () => {} }))
const { registerMetaRoutes } = await import('../src/api/meta.js')
const { registerFindingsRoutes } = await import('../src/api/findings.js')
const { registerOrgRoutes } = await import('../src/api/orgs.js')
const { registerBoardRoutes } = await import('../src/api/board.js')
const { registerStaffRoutes } = await import('../src/api/staff.js')

function resultsFor(sql: string) {
  if (sql.includes('FROM duty_positions')) return []
  if (sql.includes('FROM org_closure')) return [{ ancestor_orgid: 100, descendant_orgid: 100, depth: 0 }, { ancestor_orgid: 100, descendant_orgid: -1, depth: 1 }]
  if (sql.includes('FROM organizations')) return [{ orgid: 100, name: 'Synthetic Unit', unit: '001', type: 'SQUADRON', scope: '', wing: 'MI', region: 'GLR' }]
  if (sql.includes('FROM computed_org')) return [{ orgid: 100, scope: 'self', member_count: 2, senior_count: 1, cadet_count: 1, es: { risks: { singlePointsOfFailure: [] } }, org_stats: null }]
  if (sql.includes("key = 'data.revision'")) return [{ value: 'synthetic-revision' }]
  if (sql.includes('count(*)::int AS n FROM adoption_units')) return [{ n: 1 }]
  if (sql.includes('count(*)::int AS n FROM computed_member')) return [{ n: 2 }]
  if (sql.includes("status = 'succeeded' AND kind")) return [{ id: 1, finished_at: new Date('2026-09-05T12:00:00Z'), download_date: null }]
  if (sql.includes("SELECT status FROM ingest_runs")) return [{ status: 'succeeded' }]
  return []
}
const apps: ReturnType<typeof Fastify>[] = []
afterEach(async () => {
  await Promise.all(apps.splice(0).map(app => app.close()))
  vi.clearAllMocks()
})

describe('core dataset routes', () => {
  it.each(['/api/meta', '/api/orgs', '/api/orgs/100/findings', '/api/board/100', '/api/orgs/100/es', '/api/orgs/100/staff', '/api/orgs/100/adoption'])(
    '%s keeps every scope and payload read on the same snapshot connection', async url => {
      snapshotQuery.mockImplementation(async (sql: string) => ({ rows: resultsFor(sql) }))
      const app = Fastify()
      apps.push(app)
      registerMetaRoutes(app)
      registerFindingsRoutes(app)
      registerOrgRoutes(app)
      registerBoardRoutes(app)
      registerStaffRoutes(app)
      const res = await app.inject(url)
      expect(res.statusCode, res.body).toBe(200)
      expect(outsideQuery).not.toHaveBeenCalled()
      expect(release).toHaveBeenCalledExactlyOnceWith(false)
      expect(snapshotQuery.mock.calls[0]?.[0]).toContain('pg_advisory_lock_shared')
      expect(snapshotQuery.mock.calls.at(-1)?.[0]).toContain('pg_advisory_unlock_shared')
      if (url.endsWith('/findings')) expect(res.json().openFindingCount).toBe(0)
      if (url === '/api/meta') expect(res.json()).toMatchObject({ dataRevision: 'synthetic-revision', memberCount: 2, downloadDate: null })
    },
  )
})
