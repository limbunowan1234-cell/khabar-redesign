-- Error reports from the Android app (1.4.4+). One row per distinct error;
-- repeats only raise the count. Holds no account, name, email or device id.
CREATE TABLE IF NOT EXISTS app_errors (
  fingerprint     TEXT PRIMARY KEY,            -- sha-256 of version + device + Android + message + top of stack
  kind            TEXT NOT NULL,               -- render | fatal | error
  message         TEXT NOT NULL,
  stack           TEXT,
  component_stack TEXT,
  screen          TEXT,
  app_version     TEXT,
  android         TEXT,                        -- API level, e.g. 31
  device          TEXT,                        -- brand and model
  count           INTEGER NOT NULL DEFAULT 1,
  first_at        TEXT NOT NULL DEFAULT (datetime('now')),
  last_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_app_errors_last ON app_errors(last_at);
