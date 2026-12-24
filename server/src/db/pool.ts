import pg from 'pg'
import { config } from '../config.js'

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: 10,
  // Fail with an error a person can retry instead of hanging while the database is away.
  connectionTimeoutMillis: 15_000,
})
// Without a listener, a database restart takes the whole app down with it.
pool.on('error', err => console.error(`database connection lost: ${err.message}`))

/** Run fn inside a transaction on one client. Rolls back on throw. */
export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}
