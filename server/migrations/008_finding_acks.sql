-- Needs Attention finding acknowledgements (V2 dashboard-only). A member may
-- clear or annotate a unit's Needs Attention finding with a reason so their
-- Unit Overview reads clean; the clear rolls up into the Cleared Findings Log
-- report. This is a dashboard convenience, NEVER a source of record: it does
-- not gate eServices, CAPWATCH, or any live condition. The key is
-- (orgid, descendants, finding_id) so the scope a finding was cleared from is
-- honoured (a unit clearing its self view does not hide the same finding from
-- a parent's aggregate view, and vice versa). category and finding_text are
-- snapshots so the log can still show what was cleared after the live
-- condition resolves.
--
-- Standalone table (not a CAPWATCH mirror, not in the ingest swap registry),
-- so it survives every ingest, exactly like feedback and announcements.

CREATE TABLE finding_acks (
  id bigserial PRIMARY KEY,
  orgid integer NOT NULL,
  descendants boolean NOT NULL,
  finding_id text NOT NULL,
  category text NOT NULL,
  finding_text text NOT NULL,
  reason text NOT NULL,
  actor_email text NOT NULL,
  actor_name text NOT NULL,
  actor_capid integer,
  actor_home_orgid integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  cleared boolean NOT NULL DEFAULT true
);

-- One active (cleared) ack per finding: clear = upsert onto this partial
-- unique index; restore = flip cleared=false, which leaves the index free for
-- a later re-clear.
CREATE UNIQUE INDEX finding_acks_active_idx
  ON finding_acks (orgid, descendants, finding_id)
  WHERE cleared;

-- Rollup scan for the Cleared Findings Log across a scope's orgids.
CREATE INDEX finding_acks_orgid_idx ON finding_acks (orgid);
