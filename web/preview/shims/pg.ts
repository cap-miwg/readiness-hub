/**
 * The database driver, for the try-it page: the server's code asks for a
 * Postgres pool, and gets a Postgres that lives in this browser tab.
 * There is one connection, and nothing writes while pages are open, so
 * transactions and locks have nothing to protect here.
 */
import { PGlite, types } from '@electric-sql/pglite'

let db: PGlite | null = null
export async function openDatabase(): Promise<PGlite> {
  db ??= await PGlite.create({ parsers: {
    // node-postgres reads a date as local midnight; the server's date code expects that.
    [types.DATE]: (v: string) => { const [y, m, d] = v.split('-').map(Number); return new Date(y!, m! - 1, d!) },
  } })
  return db
}

const NOTHING = { rows: [], rowCount: 0 }
async function query(text: string, params: unknown[] = []) {
  if (/^\s*(BEGIN|COMMIT|ROLLBACK)\b/i.test(text)) return NOTHING
  if (/pg_(try_)?advisory/i.test(text)) return { rows: [{ locked: true }], rowCount: 1 }
  const res = await (await openDatabase()).query<Record<string, unknown>>(text, params)
  return { rows: res.rows, rowCount: res.affectedRows || res.rows.length }
}
const client = { query, release() {} }

class Pool {
  query = query
  async connect() { return client }
  on() { return this }
  async end() {}
}
export default { Pool }
