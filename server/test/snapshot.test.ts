import { beforeEach, describe, expect, it, vi } from 'vitest'

const { query, release, connect } = vi.hoisted(() => {
  const query = vi.fn(async (..._args: unknown[]) => ({ rows: [] }))
  const release = vi.fn()
  return { query, release, connect: vi.fn(async () => ({ query, release })) }
})
vi.mock('../src/db/pool.js', () => ({ pool: { connect } }))
const { withDatasetSnapshot, lockPublication, PUBLICATION_LOCK_KEY } = await import('../src/db/snapshot.js')

beforeEach(() => {
  query.mockReset().mockResolvedValue({ rows: [] })
  release.mockClear()
  connect.mockClear()
})

describe('dataset snapshot lifecycle', () => {
  it('waits for publication before creating the snapshot and releases the lock after committing', async () => {
    const result = await withDatasetSnapshot(async db => {
      await db.query('SELECT member_count FROM synthetic_counts')
      await db.query('SELECT revision FROM synthetic_revision')
      return 'coherent response'
    })
    expect(result).toBe('coherent response')
    expect(query.mock.calls).toEqual([
      ['SELECT pg_advisory_lock_shared($1)', [PUBLICATION_LOCK_KEY]],
      ['BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'],
      ['SELECT member_count FROM synthetic_counts'],
      ['SELECT revision FROM synthetic_revision'],
      ['COMMIT'],
      ['SELECT pg_advisory_unlock_shared($1)', [PUBLICATION_LOCK_KEY]],
    ])
    expect(release).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('rolls back failed reads and releases the session lock so publication can proceed', async () => {
    const failure = new Error('query failed')
    await expect(withDatasetSnapshot(async () => { throw failure })).rejects.toBe(failure)
    expect(query.mock.calls.map(call => call[0])).toEqual([
      'SELECT pg_advisory_lock_shared($1)',
      'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY',
      'ROLLBACK',
      'SELECT pg_advisory_unlock_shared($1)',
    ])
    expect(release).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('discards a connection if unlocking fails rather than leaking its lock into the pool', async () => {
    query.mockImplementation(async (...args: unknown[]) => {
      if (String(args[0]).includes('unlock_shared')) throw new Error('connection lost')
      return { rows: [] }
    })
    await withDatasetSnapshot(async () => 'done')
    expect(release).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('discards an aborted transaction when rollback fails, preserving the original error', async () => {
    const failure = new Error('original failure')
    query.mockImplementation(async (...args: unknown[]) => {
      if (args[0] === 'ROLLBACK') throw new Error('rollback failed')
      return { rows: [] }
    })
    await expect(withDatasetSnapshot(async () => { throw failure })).rejects.toBe(failure)
    expect(release).toHaveBeenCalledExactlyOnceWith(true)
    expect(query.mock.calls.at(-1)?.[0]).toContain('unlock_shared')
  })

  it('releases its client if lock acquisition fails without running the handler', async () => {
    query.mockRejectedValueOnce(new Error('cannot acquire'))
    const read = vi.fn()
    await expect(withDatasetSnapshot(read)).rejects.toThrow('cannot acquire')
    expect(read).not.toHaveBeenCalled()
    expect(release).toHaveBeenCalledOnce()
  })

  it('uses an automatically released exclusive transaction lock for publication', async () => {
    await lockPublication({ query } as unknown as import('pg').PoolClient)
    expect(query).toHaveBeenCalledExactlyOnceWith('SELECT pg_advisory_xact_lock($1)', [PUBLICATION_LOCK_KEY])
  })
})
