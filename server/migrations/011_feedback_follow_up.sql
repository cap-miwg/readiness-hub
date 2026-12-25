-- Following up on what people send: whether it reached the private GitHub
-- repository (github_issue already existed), and whether someone dealt with it.
ALTER TABLE feedback
  ADD COLUMN github_url text,
  ADD COLUMN github_tried_at timestamptz,
  ADD COLUMN github_tries integer NOT NULL DEFAULT 0,
  ADD COLUMN handled_at timestamptz,
  ADD COLUMN handled_by text;

CREATE INDEX feedback_open_idx ON feedback (id) WHERE handled_at IS NULL;
