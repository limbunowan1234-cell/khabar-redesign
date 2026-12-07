-- GHUMTI ("Ground-level Hill Updates from Many Travellers, Instantly",
-- tagline "Har ghumti ko khabar"): anyone can report a road problem (blocked,
-- landslide, broken road, bridge damage, construction progress, jam, snow,
-- cleared). Reports go live at once, labelled as unverified reader reports,
-- on the /ghumti map. They drop off the public map after 48 hours, or as soon
-- as GHUMTI_FLAGS_TO_HIDE different people flag one, and an admin can hide
-- any report. Every 6 hours Ghumti AI (Workers AI) reads recent reports and
-- writes one short bulletin per area into ghumti_bulletins. Neither table
-- ever touches road_status: verified entries stay admin-only.

CREATE TABLE ghumti_reports (
  id           TEXT PRIMARY KEY,
  area         TEXT NOT NULL,                 -- darjeeling | siliguri | kurseong | kalimpong | mirik | sikkim
  kind         TEXT NOT NULL,                 -- blocked | landslide | broken | bridge | construction | jam | snow | cleared | other
  road         TEXT NOT NULL,                 -- free text, e.g. "NH-10 near Teesta Bazaar"
  description  TEXT NOT NULL,
  lat          REAL,                          -- optional map pin
  lng          REAL,
  photo_key    TEXT,                          -- in the IMAGES bucket under ghumti/
  reporter_name TEXT,                         -- optional, shown publicly if given
  ip_hash      TEXT NOT NULL,                 -- for rate limiting only; never shown
  flags        INTEGER NOT NULL DEFAULT 0,
  hidden       INTEGER NOT NULL DEFAULT 0,    -- 1 = hidden by an admin or by flags
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ghumti_reports_live ON ghumti_reports (hidden, created_at);
CREATE INDEX ghumti_reports_area ON ghumti_reports (area, created_at);

-- One flag per (report, flagger); flagger_key is a hashed IP or a random
-- per-device id, never the raw IP.
CREATE TABLE ghumti_flags (
  report_id    TEXT NOT NULL,
  flagger_key  TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (report_id, flagger_key)
);

CREATE TABLE ghumti_limits (
  ip_hash TEXT NOT NULL,
  day     TEXT NOT NULL,
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, day)
);

-- Ghumti AI's bulletins: one row per area per run. The page shows the newest
-- row for each area.
CREATE TABLE ghumti_bulletins (
  id           TEXT PRIMARY KEY,
  area         TEXT NOT NULL,
  headline     TEXT NOT NULL,
  body         TEXT NOT NULL,
  report_count INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ghumti_bulletins_area ON ghumti_bulletins (area, created_at);
