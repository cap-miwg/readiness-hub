/** Coherent multi-query reads across the ingest's atomic table replacement. */
import type pg from 'pg'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { pool } from './pool.js'

export type DatabaseReader = Pick<pg.PoolClient, 'query'>
// Separate from the long-running ingest lock: only publication blocks readers.
export const PUBLICATION_LOCK_KEY = 727003

/** Called inside each publication transaction, before replacing any table. */
export async function lockPublication(client: pg.PoolClient): Promise<void> {
  await client.query('SELECT pg_advisory_xact_lock($1)', [PUBLICATION_LOCK_KEY])
}

/**
 * Acquire the shared lock BEFORE beginning the snapshot. Acquiring it inside
 * REPEATABLE READ could pin a pre-publication snapshot while waiting for the
 * newly renamed tables. Reads remain concurrent with staging and with other
 * readers; publication waits only for these short database-only handlers.
 */
export async function withDatasetSnapshot<T>(
  read: (db: DatabaseReader) => Promise<T>,
): Promise<T> {
  const client = await pool.connect()
  let locked = false
  let discard = false
  try {
    await client.query('SELECT pg_advisory_lock_shared($1)', [PUBLICATION_LOCK_KEY])
    locked = true
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    try {
      const result = await read(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK').catch(() => { discard = true })
      throw error
    }
  } finally {
    if (locked) {
      // Never return a connection with a session-level lock to the pool.
      await client.query('SELECT pg_advisory_unlock_shared($1)', [PUBLICATION_LOCK_KEY])
        .catch(() => { discard = true })
    }
    client.release(discard)
  }
}

export function snapshotRoute(
  handler: (req: FastifyRequest, reply: FastifyReply, db: DatabaseReader) => Promise<void>,
): (req: FastifyRequest, reply: FastifyReply) => Promise<void> {
  return (req, reply) => withDatasetSnapshot(db => handler(req, reply, db))
}
