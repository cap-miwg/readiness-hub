/*
 * MSW request handlers for the API surface every page touches, seeded from
 * fixtures.ts. Handlers use relative paths on purpose: in jsdom they resolve
 * against window.location.origin (http://localhost:3000, vitest.config.ts),
 * which is also where setup.ts sends the app's relative fetches.
 *
 * Per-test overrides:
 *   server.use(http.get('/api/me/progress', () => HttpResponse.json(myProgressUnmatched)))
 * `server.resetHandlers()` runs after every test (setup.ts), so an override
 * never outlives the test that installed it.
 *
 * Endpoints NOT covered here (rosters, overview, member profile, reports,
 * org chart, admin) are area-owned: add them in web/src/test/fixtures/<area>.ts
 * with a matching `handlers` export, and install per test via server.use, or
 * per file via `beforeEach(() => server.use(...areaHandlers))`.
 */
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import * as fx from './fixtures'

export const handlers = [
  http.get('/api/me', () => HttpResponse.json(fx.me)),
  http.get('/api/meta', () => HttpResponse.json(fx.meta)),
  http.get('/api/orgs', () => HttpResponse.json(fx.orgs)),
  http.get('/api/me/progress', () => HttpResponse.json(fx.myProgress)),
  http.get('/api/announcements', () => HttpResponse.json(fx.announcements)),
  http.get('/api/orgs/:orgid/findings', () => HttpResponse.json(fx.findings)),
  http.get('/auth/dev/users', () => HttpResponse.json({ users: [] })),
]

export const server = setupServer(...handlers)

/** Convenience: an endpoint that answers 401, for auth-gate tests. */
export function unauthorized(path: string) {
  return http.get(path, () => HttpResponse.json({ error: 'unauthorized' }, { status: 401 }))
}

/** Convenience: an endpoint that fails with a server error and a message. */
export function serverError(path: string, message = 'boom') {
  return http.get(path, () => HttpResponse.json({ error: message }, { status: 500 }))
}

export { http, HttpResponse }
