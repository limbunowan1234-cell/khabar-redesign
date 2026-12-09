-- News trackers: a running story followed over days (a hunger strike, an
-- election, a landslide). Shown on the home page, on a /track/<slug> page,
-- and as a banner on every article that mentions the story's match terms.
-- Additive only: two new tables, nothing existing is changed.

CREATE TABLE news_trackers (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,          -- "Bikram Adi Rai's Gorkhaland hunger strike"
  summary       TEXT,                   -- two or three neutral sentences
  status        TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'ended')),
  started_on    TEXT,                   -- YYYY-MM-DD, drives the "Day N" counter
  ended_on      TEXT,
  counter_label TEXT,                   -- "of the hunger strike" -> "Day 6 of the hunger strike"
  match_terms   TEXT NOT NULL DEFAULT '[]', -- JSON array; articles whose title/deck/body contain one are linked
  image_file_id TEXT,                   -- optional, an IMAGES key like an article image
  show_on_home  INTEGER NOT NULL DEFAULT 1,
  auto_update   INTEGER NOT NULL DEFAULT 1, -- the 3-hourly AI job may add entries
  news_query    TEXT,                   -- Google News search the job reads, e.g. "Bikram Adi Rai" OR Gorkhaland
  last_auto_run TEXT,
  created_by    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE news_tracker_updates (
  id          TEXT PRIMARY KEY,
  tracker_id  TEXT NOT NULL REFERENCES news_trackers(id),
  happened_on TEXT NOT NULL,            -- YYYY-MM-DD the event happened (not when we typed it)
  headline    TEXT NOT NULL,
  body        TEXT,
  sources     TEXT,                     -- "Sikkim Express; Millennium Post"
  article_id  TEXT,                     -- optional link to our own article
  origin      TEXT NOT NULL DEFAULT 'staff' CHECK (origin IN ('staff', 'auto_article', 'auto_news')),
  source_url  TEXT,                     -- outside report this entry is taken from
  created_by  TEXT,
  created_by_name TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at  TEXT
);
CREATE INDEX news_tracker_updates_by_tracker ON news_tracker_updates(tracker_id, happened_on DESC);
-- The auto job never adds the same outside report or article twice, and
-- never brings back one an editor removed (deleted rows still count).
CREATE UNIQUE INDEX news_tracker_updates_source ON news_tracker_updates(tracker_id, source_url) WHERE source_url IS NOT NULL;
CREATE UNIQUE INDEX news_tracker_updates_article ON news_tracker_updates(tracker_id, article_id) WHERE article_id IS NOT NULL AND origin = 'auto_article';
