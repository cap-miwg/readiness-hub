/**
 * POST /api/feedback, and GET /api/admin/feedback for the people who run the
 * Hub. It stays on this server: people describe problems with real names in
 * them, so nothing here is copied to the project's public issue list.
 */

import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { pool } from '../db/pool.js'
import { requireAdmin, requireAuth } from '../auth/guard.js'
import type { AdminFeedbackResponse, FeedbackResponse } from '../shared/contracts.js'
import { SlidingWindowLimiter } from './util.js'

export const FEEDBACK_USER_LIMIT = 5
export const FEEDBACK_GLOBAL_LIMIT = 30
const WINDOW_MS = 60 * 60 * 1000
const GLOBAL_KEY = '*'

const userLimiter = new SlidingWindowLimiter(FEEDBACK_USER_LIMIT, WINDOW_MS)
const globalLimiter = new SlidingWindowLimiter(FEEDBACK_GLOBAL_LIMIT, WINDOW_MS)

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
  })

  app.get('/api/admin/feedback', { preHandler: [requireAuth, requireAdmin] }, async (): Promise<AdminFeedbackResponse> => {
    const res = await pool.query<{ id: number; at: Date; name: string; email: string; category: string; title: string; body: string }>(
      'SELECT id::int AS id, at, name, email, category, title, body FROM feedback ORDER BY id DESC LIMIT 100',
    )
    return { feedback: res.rows.map(r => ({ ...r, at: r.at.toISOString() })) }
  })
}
