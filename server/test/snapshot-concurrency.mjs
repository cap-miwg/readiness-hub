// Run inside the rebuilt app container: node /tmp/v2-snapshot-concurrency.mjs
// Uses a uniquely named synthetic schema only. No member data is read or changed.
import assert from 'node:assert/strict'
const base = process.env.SNAPSHOT_DIST ?? '/app/dist'
const { pool } = await import(`${base}/db/pool.js`)
const { withDatasetSnapshot, lockPublication, PUBLICATION_LOCK_KEY } = await import(`${base}/db/snapshot.js`)
const schema = `snapshot_probe_${process.pid}_${Date.now()}`
const table = name => `"${schema}"."${name}"`
const setup = await pool.connect()
const writer = await pool.connect()
let created = false
let writerTransaction = false
async function waiting(pid, mode) {
  for (let n = 0; n < 100; n++) {
    const result = await setup.query(`SELECT 1 FROM pg_locks WHERE locktype='advisory'
      AND objid=$1 AND classid=0 AND NOT granted AND mode=$2 ${pid ? 'AND pid=$3' : ''}`,
      pid ? [PUBLICATION_LOCK_KEY, mode, pid] : [PUBLICATION_LOCK_KEY, mode])
    if (result.rowCount > 0) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(`No waiting ${mode} observed`)
}
try {
  await setup.query(`CREATE SCHEMA "${schema}"`)
  created = true
  for (const name of ['members', 'totals']) {
    await setup.query(`CREATE TABLE ${table(name)} (generation int NOT NULL)`)
    await setup.query(`INSERT INTO ${table(name)} VALUES (1)`)
    await setup.query(`CREATE TABLE ${table(`${name}_incoming`)} (generation int NOT NULL)`)
    await setup.query(`INSERT INTO ${table(`${name}_incoming`)} VALUES (2)`)
  }
  const writerPid = (await writer.query('SELECT pg_backend_pid() AS pid')).rows[0].pid
  let publishing
  const before = await withDatasetSnapshot(async db => {
    const first = (await db.query(`SELECT generation FROM ${table('members')}`)).rows[0].generation
    await writer.query('BEGIN')
    writerTransaction = true
    publishing = lockPublication(writer)
    await waiting(writerPid, 'ExclusiveLock')
    const second = (await db.query(`SELECT generation FROM ${table('totals')}`)).rows[0].generation
    return [first, second]
  })
  assert.deepEqual(before, [1, 1])
  await publishing
  for (const name of ['members', 'totals']) {
    await writer.query(`DROP TABLE ${table(name)}`)
    await writer.query(`ALTER TABLE ${table(`${name}_incoming`)} RENAME TO "${name}"`)
  }
  // A new reader must wait outside its snapshot; after rename commits, it
  // should see generation 2 rows, not an old snapshot of the new relation.
  const afterPromise = withDatasetSnapshot(async db => {
    const one = (await db.query(`SELECT generation FROM ${table('members')}`)).rows[0]?.generation
    const two = (await db.query(`SELECT generation FROM ${table('totals')}`)).rows[0]?.generation
    return [one, two]
  })
  await waiting(null, 'ShareLock')
  await writer.query('COMMIT')
  writerTransaction = false
  assert.deepEqual(await afterPromise, [2, 2])
  let failedReaderPid
  await assert.rejects(withDatasetSnapshot(async db => {
    failedReaderPid = (await db.query('SELECT pg_backend_pid() AS pid')).rows[0].pid
    throw new Error('synthetic read failure')
  }), /synthetic read failure/)
  const leaked = await setup.query(`SELECT 1 FROM pg_locks WHERE locktype='advisory'
    AND objid=$1 AND classid=0 AND pid=$2 AND mode='ShareLock'`, [PUBLICATION_LOCK_KEY, failedReaderPid])
  assert.equal(leaked.rowCount, 0)
  console.log('PASS: concurrent publication waits; old reader coherent; waiting reader sees new renamed tables; failed reader releases lock')
} finally {
  if (writerTransaction) await writer.query('ROLLBACK').catch(() => {})
  if (created) await setup.query(`DROP SCHEMA "${schema}" CASCADE`)
  writer.release()
  setup.release()
  await pool.end()
}
