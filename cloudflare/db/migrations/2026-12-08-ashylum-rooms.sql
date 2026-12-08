-- ASHYLUM friend rooms for Traitor's Table (/play/ashylum?room=CODE).
-- A host opens a room, friends join with just a nickname (no login), and
-- empty seats are filled by bots when the host starts. The whole game lives
-- in one JSON row (rules: src/lib/traitorsTable.ts), updated with an
-- optimistic version check. Seat tokens are random secrets handed to each
-- player's browser; they are never sent back in the public game view.
-- Rooms are deleted two days after their last move.

CREATE TABLE ashylum_rooms (
  code        TEXT PRIMARY KEY,               -- 6 chars, e.g. "K7QM2X"
  state       TEXT NOT NULL,                  -- TableState JSON
  tokens      TEXT NOT NULL,                  -- JSON { token: seat }
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ashylum_rooms_updated ON ashylum_rooms (updated_at);

-- Room creation limit per hashed IP per day (raw IPs are never stored).
CREATE TABLE ashylum_limits (
  ip_hash  TEXT NOT NULL,
  day      TEXT NOT NULL,
  count    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, day)
);
