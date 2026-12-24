/** One visitor, looking at their own copy. There is no one else to keep out. */
import type { FastifyRequest } from 'fastify'

export const visitor = { id: 'here', email: 'visitor@example.org', name: 'You', role: 'viewer' as const, createdAt: new Date(), lastSeenAt: new Date(), expiresAt: new Date() }
export async function requireAuth(req: FastifyRequest): Promise<void> { req.rhSession = visitor }
export async function requireAdmin(): Promise<void> {}
