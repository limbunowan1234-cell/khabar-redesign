-- Tracker page views (2026-12-13). One row per tracker per day (India time).
-- Kept for good (no retention job), so lifetime views = SUM(views).
-- Additive only: no existing table is touched.
CREATE TABLE IF NOT EXISTS news_tracker_views (
  tracker_id TEXT NOT NULL,
  day TEXT NOT NULL,            -- YYYY-MM-DD, Asia/Kolkata
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tracker_id, day)
);
