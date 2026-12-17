-- Password access to the Sports Desk (/admin/sports), 2026-12-17. A site
-- admin sets one shared password; anyone who types it (plus their name) gets
-- a 30-day access key for sports editing only. Changing the password bumps
-- `version`, which signs out every key made with the old one. Only a salted
-- hash is stored (lib/password.ts). Additive only: no existing table is touched.

CREATE TABLE IF NOT EXISTS sports_access (
  id          INTEGER PRIMARY KEY CHECK (id = 1),   -- a single row
  hash        TEXT NOT NULL,                       -- lib/password.ts format, salt included
  version     INTEGER NOT NULL DEFAULT 1,
  updated_by  TEXT,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Wrong-password guard: tries per hashed IP per 15-minute slot.
CREATE TABLE IF NOT EXISTS sports_unlock_tries (
  ip_hash  TEXT NOT NULL,
  slot     TEXT NOT NULL,
  count    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, slot)
);
