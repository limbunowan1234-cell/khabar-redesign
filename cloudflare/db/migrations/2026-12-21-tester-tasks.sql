-- Daily tester tasks for the Android app's closed test (2026-12-21).
-- One row per signed-in tester per day (India time): opened_at is set when
-- the app is opened that day, done_at when that day's small task is done.
-- Additive only: no existing table is touched.
CREATE TABLE IF NOT EXISTS tester_days (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,              -- YYYY-MM-DD, Asia/Kolkata
  opened_at TEXT,
  task_id TEXT,
  done_at TEXT,
  app_version TEXT,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS idx_tester_days_day ON tester_days (day);

-- Finishers of the 7-day challenge get a prize from the admin by hand;
-- this records that it was sent.
CREATE TABLE IF NOT EXISTS tester_prizes (
  user_id TEXT PRIMARY KEY,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  note TEXT
);
