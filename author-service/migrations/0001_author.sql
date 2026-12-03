CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  csrf TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE TABLE drafts (
  id TEXT PRIMARY KEY,
  source_key TEXT UNIQUE,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  document TEXT NOT NULL,
  pub_status TEXT NOT NULL DEFAULT 'none',
  pub_nonce TEXT,
  pub_started INTEGER,
  pub_revision INTEGER,
  pub_sha TEXT,
  pub_slug TEXT,
  pub_candidate_blob TEXT,
  pub_error TEXT,
  applied_blob TEXT,
  applied_slug TEXT UNIQUE
);
CREATE TABLE media (
  draft_id TEXT NOT NULL REFERENCES drafts(id),
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes BLOB NOT NULL,
  PRIMARY KEY(draft_id, id)
);
