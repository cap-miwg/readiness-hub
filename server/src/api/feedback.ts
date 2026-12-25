/**
 * POST /api/feedback, and GET /api/admin/feedback for the people who run the
 * Hub. People describe problems with real names in them, so the note as written
 * stays on this server. A copy without names can go to a private GitHub
 * repository (feedback/deliver.ts), never to the project's public issue list.
 */

import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { pool } from '../db/pool.js'
import { requireAdmin, requireAuth } from '../auth/guard.js'
import { audit } from '../auth/audit.js'
import { loadCleaner, notesState, sendNote, setHandled, shared, type NoteRow } from '../feedback/deliver.js'
import type { AdminFeedbackResponse, FeedbackResponse } from '../shared/contracts.js'
import { SlidingWindowLimiter } from './util.js'

export const FEEDBACK_USER_LIMIT = 5
export const FEEDBACK_GLOBAL_LIMIT = 30
const WINDOW_MS = 60 * 60 * 1000
const GLOBAL_KEY = '*'

const userLimiter = new SlidingWindowLimiter(FEEDBACK_USER_LIMIT, WINDOW_MS)
const globalLimiter = new SlidingWindowLimiter(FEEDBACK_GLOBAL_LIMIT, WINDOW_MS)

export async function openNotes(): Promise<number> {
  return (await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM feedback WHERE handled_at IS NULL')).rows[0]?.n ?? 0
}

const feedbackSchema = z.object({
  category: z.enum(['bug', 'feature', 'question', 'other']),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(5000),
})

export function registerFeedbackRoutes(app: FastifyInstance): void {
  app.post('/api/feedback', { preHandler: requireAuth }, async (req, reply) => {
    const session = req.rhSession
    if (session === undefined) {
      reply.code(401).send({ error: 'unauthorized' })
      return
    }
    const parsed = feedbackSchema.safeParse(req.body)
    if (!parsed.success) {
      const issues = parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')
      reply.code(400).send({ error: `invalid feedback: ${issues}` })
      return
    }

    const now = Date.now()
    if (!userLimiter.wouldAllow(session.email, now) || !globalLimiter.wouldAllow(GLOBAL_KEY, now)) {
      reply.code(429).send({ error: 'feedback rate limit reached, try again later' })
      return
    }
    userLimiter.record(session.email, now)
    globalLimiter.record(GLOBAL_KEY, now)

    const { category, title, body } = parsed.data
    const insert = await pool.query<{ id: number }>(
      `INSERT INTO feedback (email, name, category, title, body)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::int AS id`,
      [session.email, session.name, category, title, body],
    )
    const id = insert.rows[0]?.id
    if (id === undefined) {
      reply.code(500).send({ error: 'feedback insert failed' })
      return
    }

    const response: FeedbackResponse = { ok: true, id }
    reply.send(response)
    // The sender doesn't wait on GitHub.
    void sendNote(id, app.log).catch(e => app.log.warn(`feedback: note ${id}: ${e instanceof Error ? e.message : String(e)}`))
  })

  app.get('/api/admin/feedback', { preHandler: [requireAuth, requireAdmin] }, async (): Promise<AdminFeedbackResponse> => {
    const cols = 'id::int AS id, at, name, email, category, title, body, handled_at AS "handledAt", handled_by AS "handledBy", github_url AS "issueUrl"'
    const res = await pool.query<NoteRow & { email: string; handledAt: Date | null; handledBy: string | null; issueUrl: string | null }>(
      `(SELECT ${cols} FROM feedback WHERE handled_at IS NULL) UNION ALL (SELECT ${cols} FROM feedback WHERE handled_at IS NOT NULL ORDER BY id DESC LIMIT 100) ORDER BY id DESC`,
    )
    const clean = res.rows.length > 0 ? await loadCleaner() : null
    const { on, repo, problem } = notesState()
    return {
      feedback: res.rows.map(r => ({ ...r, at: r.at.toISOString(), handledAt: r.handledAt?.toISOString() ?? null, shared: shared(r, clean!) })),
      github: on ? { repo, problem } : null,
    }
  })

  app.post('/api/admin/feedback/:id/handled', { preHandler: [requireAuth, requireAdmin] }, async (req, reply) => {
    const id = z.coerce.number().int().positive().safeParse((req.params as { id: string }).id)
    const body = z.object({ handled: z.boolean() }).safeParse(req.body)
    if (!id.success || !body.success) return reply.code(400).send({ error: 'Say which note, and whether it is handled.' })
    const by = req.rhSession?.email ?? 'unknown'
    if (!(await setHandled(id.data, body.data.handled, by, app.log))) return reply.code(404).send({ error: 'That note isn’t here.' })
    await audit(by, body.data.handled ? 'admin.feedback.handled' : 'admin.feedback.reopened', { note: id.data })
    return { ok: true }
  })
}
