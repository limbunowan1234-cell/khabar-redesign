-- Secret "live scoring" link for a tournament, 2026-12-19. Anyone holding the
-- link (no login) can log goals and Man of the Match from their phone at
-- /sports/live/<token>. One link per tournament; making a new one replaces the
-- old one, which stops working. Additive: only new tables plus one new
-- nullable column on sports_match_events.

CREATE TABLE IF NOT EXISTS sports_live_links (
  tournament_id TEXT PRIMARY KEY,
  token         TEXT NOT NULL UNIQUE,
  created_by    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Submission throttle: writes per hashed IP per 10-minute slot.
CREATE TABLE IF NOT EXISTS sports_live_tries (
  ip_hash  TEXT NOT NULL,
  slot     TEXT NOT NULL,
  count    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, slot)
);

-- Who logged an event through the live link (NULL for events added by staff).
-- Only these can be undone from the link, and only for a few hours.
ALTER TABLE sports_match_events ADD COLUMN added_by TEXT;
