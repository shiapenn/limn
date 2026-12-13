export const MIGRATION_0008_ASK_SUBMISSIONS_NAME = '0008_ask_submissions';

export const MIGRATION_0008_ASK_SUBMISSIONS_SQL = `
CREATE TABLE IF NOT EXISTS ask_submissions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scope TEXT NOT NULL DEFAULT 'portfolio',
  entry_id TEXT NULL,
  as_of TEXT NULL,
  question TEXT NOT NULL,
  answer_ref TEXT NULL,
  sources_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('answered', 'no-answer', 'filtered', 'error')),
  client_hash TEXT NOT NULL,
  spam_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  contact_info TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_ask_submissions_created_status
  ON ask_submissions (created_at DESC, status);
`;

export const MIGRATION_0008_ASK_SUBMISSIONS_DOWN_SQL = `
DROP INDEX IF EXISTS idx_ask_submissions_created_status;
DROP TABLE IF EXISTS ask_submissions;
`;
