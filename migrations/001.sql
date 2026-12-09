PRAGMA foreign_keys = ON;
CREATE TABLE rules (
  version TEXT PRIMARY KEY
);
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  telegram_sub TEXT NOT NULL UNIQUE,
  nickname TEXT,
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1))
);
CREATE TABLE logins (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires INTEGER NOT NULL
);
CREATE TABLE auth_flows (
  state TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  version TEXT NOT NULL REFERENCES rules(version),
  seed INTEGER NOT NULL,
  player TEXT NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','checking','confirmed','rejected')),
  digest TEXT,
  payload TEXT
);
CREATE TABLE results (
  run_id TEXT PRIMARY KEY REFERENCES runs(id),
  ticks INTEGER NOT NULL,
  points INTEGER NOT NULL,
  distance INTEGER NOT NULL,
  confirmed INTEGER NOT NULL
);
CREATE INDEX runs_owner_version ON runs(user_id, version);
CREATE INDEX runs_status ON runs(status);
CREATE INDEX results_ranking ON results(ticks DESC, points DESC, confirmed, run_id);
