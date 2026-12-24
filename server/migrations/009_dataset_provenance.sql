-- A missing extract date is not a reliable way to identify an adoption import.
ALTER TABLE ingest_runs ADD COLUMN kind text NOT NULL DEFAULT 'capwatch'
  CHECK (kind IN ('capwatch', 'adoption'));

-- Historical adoption-only runs can be identified by their persisted file stats.
UPDATE ingest_runs SET kind = 'adoption'
WHERE EXISTS (
  SELECT 1 FROM jsonb_array_elements(COALESCE(file_stats->'files', '[]'::jsonb)) f
  WHERE f->>'table' IN ('adoption_units', 'adoption_users')
) AND NOT EXISTS (
  SELECT 1 FROM jsonb_array_elements(COALESCE(file_stats->'files', '[]'::jsonb)) f
  WHERE f->>'table' = 'members'
);

CREATE INDEX ingest_runs_capwatch_success_idx ON ingest_runs (finished_at DESC, id DESC)
  WHERE kind = 'capwatch' AND status = 'succeeded';

-- Revision is published in the SAME transaction as each dataset change.
INSERT INTO app_settings (key, value) VALUES ('data.revision', to_jsonb(txid_current()::text))
ON CONFLICT (key) DO NOTHING;
