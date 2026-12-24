import type { FastifyInstance } from 'fastify'
import { config } from '../config.js'
import type { Role } from '../shared/contracts.js'
import { audit } from './audit.js'
import { createSession, sessionCookieOptions, SESSION_COOKIE } from './session.js'

export interface DevUser {
  email: string
  name: string
  role: Role
}

export const DEV_USERS: readonly DevUser[] = [
  { email: 'admin@example.org', name: 'Wing Admin', role: 'admin' },
  { email: 'commander@example.org', name: 'Unit Commander', role: 'viewer' },
  { email: 'member@example.org', name: 'Member', role: 'viewer' },
]

export function findDevUser(email: unknown): DevUser | null {
  if (typeof email !== 'string') return null
  const normalized = email.trim().toLowerCase()
  return DEV_USERS.find(u => u.email === normalized) ?? null
}

/**
 * Well-formed enough to be a login identity: exactly one '@', a non-empty
 * local part and domain, and no whitespace. Deliberately loose (dev-mode
 * convenience, not RFC validation) so a tester can enter a CAPID mailbox like
 * 900395@wing.cap.gov and have My Progress resolve the member.
 */
export function isWellFormedEmail(email: string): boolean {
  if (/\s/.test(email)) return false
  const parts = email.split('@')
  if (parts.length !== 2) return false
  const [local, domain] = parts
  return local !== undefined && local.length > 0 && domain !== undefined && domain.length > 0
}

/** Display name for a preview session: the email local part, else the email. */
export function deriveDisplayName(email: string): string {
  const local = email.slice(0, email.indexOf('@'))
  return local !== '' ? local : email
}

/**
 * Dev-mode auth: a fixed user picker, no Google dependency. The routes exist
 * in both modes but refuse everything unless AUTH_MODE=dev, so a
 * misconfigured proxy cannot expose a login bypass in google mode.
 */
export function registerDevAuth(app: FastifyInstance): void {
  app.get('/auth/dev/users', async (_req, reply) => {
    if (config.AUTH_MODE !== 'dev') {
      reply.code(404).send({ error: 'not found' })
      return
    }
    reply.send(DEV_USERS)
  })

  app.post('/auth/dev/login', async (req, reply) => {
    if (config.AUTH_MODE !== 'dev') {
      reply.code(404).send({ error: 'not found' })
      return
    }
    const body = req.body as { email?: unknown } | null | undefined

    // Quick-pick: one of the three fixed synthetic users.
    const fixed = findDevUser(body?.email)
    if (fixed) {
      const session = await createSession(fixed)
      reply.setCookie(SESSION_COOKIE, session.id, sessionCookieOptions(config.BASE_URL))
      await audit(fixed.email, 'auth.login', { mode: 'dev', role: fixed.role })
      reply.send({ ok: true })
      return
    }

    // Preview-as-member: accept any well-formed email so a tester can sign in
    // as a REAL member (typically a CAPID mailbox) and preview My Progress on
    // real data. Always a viewer, name derived from the local part. This path
    // is gated by AUTH_MODE === 'dev' above exactly like the fixed users, so it
    // is inert in google mode; it grants no elevated role.
    const raw = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (raw === '' || !isWellFormedEmail(raw)) {
      reply.code(400).send({ error: 'invalid email' })
      return
    }
    const user: DevUser = { email: raw, name: deriveDisplayName(raw), role: 'viewer' }
    const session = await createSession(user)
    reply.setCookie(SESSION_COOKIE, session.id, sessionCookieOptions(config.BASE_URL))
    await audit(user.email, 'auth.login', { mode: 'dev', role: user.role, preview: true })
    reply.send({ ok: true })
  })
}
