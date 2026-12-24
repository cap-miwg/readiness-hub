import type pg from 'pg'

/** Current CAPWATCH snapshot, including one whose extract date is unknown. */
export const LATEST_CAPWATCH_RUN_SQL = `SELECT id, finished_at, download_date FROM ingest_runs
  WHERE status = 'succeeded' AND kind = 'capwatch'
  ORDER BY finished_at DESC, id DESC LIMIT 1`

/** Caller must hold the publication transaction; a rollback also rolls back the revision. */
export async function publishDataRevision(client: pg.PoolClient): Promise<void> {
  await client.query(`INSERT INTO app_settings (key, value, updated_at)
    VALUES ('data.revision', to_jsonb(txid_current()::text), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`)
}
