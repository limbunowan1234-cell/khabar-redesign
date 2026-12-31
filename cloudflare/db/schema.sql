-- Khabar Darjeeling — D1 schema (Phase 1)
-- Mirrors the 17 Appwrite collections currently in production. Field names
-- match the live Appwrite documents (verified against real data on
-- 2026-08-20), not the original camelCase — SQL convention (snake_case)
-- throughout; the Worker API layer is the translation point back to the
-- shapes the Next.js app already expects, so no frontend code needs to
-- change its data shapes, only its fetch URLs.
--
-- D1 has no native boolean — 0/1 INTEGER throughout, matching SQLite
-- convention. No native array type — repeatable sub-data (article
-- supporting images) becomes a child table instead of a JSON blob, so it
-- stays queryable and indexable.

PRAGMA foreign_keys = ON;

-- ─── Content ────────────────────────────────────────────────────────────

CREATE TABLE articles (
  id                TEXT PRIMARY KEY,
  slug              TEXT UNIQUE,
  title             TEXT NOT NULL,
  side_header       TEXT,
  content            TEXT,
  genre             TEXT,
  category          TEXT,
  status            TEXT NOT NULL DEFAULT 'published',
  location_district TEXT,
  location_area     TEXT,
  image_file_id     TEXT,
  image_caption     TEXT,
  youtube_id        TEXT,
  submitter_id      TEXT,
  submitter_name    TEXT,
  submitter_email   TEXT,
  submitter_avatar  TEXT,
  author_name       TEXT,
  author_email      TEXT,
  views             INTEGER NOT NULL DEFAULT 0,
  is_breaking       INTEGER NOT NULL DEFAULT 0,
  is_featured       INTEGER NOT NULL DEFAULT 0,
  is_contest_entry  INTEGER NOT NULL DEFAULT 0,
  is_weekly_pick    INTEGER NOT NULL DEFAULT 0,
  weekly_live       INTEGER NOT NULL DEFAULT 0,
  weekly_issue      TEXT,
  weekly_section    TEXT,
  weekly_order      INTEGER NOT NULL DEFAULT 0,
  is_weekly_lead    INTEGER NOT NULL DEFAULT 0,
  is_genre_featured INTEGER,
  is_genre_pinned   INTEGER,
  is_region_featured INTEGER,
  is_region_pinned  INTEGER,
  rejection_reason  TEXT,
  tracker_data      TEXT,
  -- Legacy field, superseded by location_area for every article that
  -- predates this migration (confirmed: every article with a non-null
  -- `location` already has location_area set, which always wins in the
  -- app's own `locationArea || location` fallback). Kept only because
  -- the admin photo-story creation flow still sets it unconditionally.
  location          TEXT,
  submitted_at      TEXT,
  published_at      TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_articles_status_created ON articles(status, created_at DESC);
CREATE INDEX idx_articles_district ON articles(location_district);
CREATE INDEX idx_articles_genre ON articles(genre);
CREATE INDEX idx_articles_submitter ON articles(submitter_id);
CREATE INDEX idx_articles_slug ON articles(slug);

-- Appwrite stored supportingImages as an array of JSON strings
-- ({fileId, caption}) on the article document itself.
CREATE TABLE article_supporting_images (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id  TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  file_id     TEXT NOT NULL,
  caption     TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_supporting_images_article ON article_supporting_images(article_id);

-- Admin photo-story articles (category = 'Photo Story') attach extra
-- gallery images beyond the one cover image_file_id -- same child-table
-- shape as supporting images, just no caption.
CREATE TABLE article_gallery_images (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id  TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  file_id     TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_gallery_images_article ON article_gallery_images(article_id);

-- ─── Engagement ─────────────────────────────────────────────────────────

-- Article-likes and comment-likes share this table in Appwrite too
-- (distinguished by comment_id being NULL or not) — several profile-page
-- bugs this year came from call sites forgetting that split, so the
-- UNIQUE constraint below is new discipline D1 gets for free.
CREATE TABLE likes (
  id          TEXT PRIMARY KEY,
  article_id  TEXT NOT NULL,
  comment_id  TEXT,
  user_id     TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(article_id, comment_id, user_id)  -- table-level only; see the
  -- partial indexes below for what actually enforces one-like-per-user.
  -- SQL treats every NULL comment_id as distinct from every other NULL,
  -- so this constraint alone does NOT stop a user racking up more than
  -- one article-level like on the same article. Found this while wiring
  -- up the first real write path (see cloudflare/src/routes/likes.ts) --
  -- worth calling out since it's exactly the class of gap that produced
  -- the ~18.5% duplicate rate the initial data export had to dedupe.
);
CREATE INDEX idx_likes_article ON likes(article_id) WHERE comment_id IS NULL;
CREATE INDEX idx_likes_comment ON likes(comment_id) WHERE comment_id IS NOT NULL;
CREATE INDEX idx_likes_user ON likes(user_id);
CREATE UNIQUE INDEX idx_likes_article_unique ON likes(article_id, user_id) WHERE comment_id IS NULL;
CREATE UNIQUE INDEX idx_likes_comment_unique ON likes(comment_id, user_id) WHERE comment_id IS NOT NULL;

CREATE TABLE comments (
  id                TEXT PRIMARY KEY,
  article_id        TEXT NOT NULL,  -- also holds the fixed contest-discussion pseudo-id
  parent_comment_id TEXT,
  user_id           TEXT NOT NULL,
  author_name       TEXT,
  comment_text      TEXT NOT NULL,
  avatar_url        TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_comments_article ON comments(article_id, created_at DESC);
CREATE INDEX idx_comments_parent ON comments(parent_comment_id);

CREATE TABLE follows (
  id             TEXT PRIMARY KEY,
  follower_id    TEXT NOT NULL,
  follower_name  TEXT,
  following_id   TEXT NOT NULL,
  following_name TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(follower_id, following_id)
);
CREATE INDEX idx_follows_follower ON follows(follower_id);
CREATE INDEX idx_follows_following ON follows(following_id);

CREATE TABLE bookmarks (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  article_id  TEXT NOT NULL,
  saved_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, article_id)
);
CREATE INDEX idx_bookmarks_user ON bookmarks(user_id);

-- ─── Auth ───────────────────────────────────────────────────────────────
-- Replaces Appwrite Auth entirely (Appwrite Cloud's free-tier Storage quota
-- was exceeded, which put the whole project — including Auth — behind a
-- blanket billing_limit_exceeded 402; not paying to fix a billing cap on a
-- migration that was already ~complete everywhere except auth). See the
-- migration plan for the full design. id is preserved as the original
-- Appwrite $id for every migrated user, so it keeps lining up with
-- profiles.user_id and every other user_id/submitter_id-shaped column
-- already in this schema. New signups after cutover get a fresh
-- crypto.randomUUID() instead.

CREATE TABLE users (
  id                    TEXT PRIMARY KEY,
  email                 TEXT NOT NULL,
  password_hash         TEXT,                       -- NULL until a migrated account completes its first reset
  name                  TEXT NOT NULL,
  labels                TEXT NOT NULL DEFAULT '[]',  -- JSON array, e.g. ["admin"] — mirrors Appwrite's labels shape 1:1
  needs_password_reset  INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_users_email ON users(email COLLATE NOCASE);

-- One row per active login session (refresh token). The raw token is never
-- stored, only its SHA-256 hash — a DB read alone can't be replayed as a
-- session. Deleting/marking revoked_at is what "logout" does; the
-- short-lived access JWT minted per-use from a session is not itself
-- revocable before its own ~15 min expiry (see src/lib/jwt.ts) — an
-- accepted simplification matching Appwrite's own JWT exposure window.
CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_hash TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at   TEXT NOT NULL,
  revoked_at   TEXT,
  user_agent   TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_refresh_hash ON sessions(refresh_hash);

-- One row per outstanding password-reset link. token_hash is
-- SHA-256(raw token) — the raw token only ever exists in the emailed URL
-- and briefly in the client's memory, never at rest here.
CREATE TABLE password_reset_tokens (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  used_at     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_reset_tokens_hash ON password_reset_tokens(token_hash);

-- ─── People ─────────────────────────────────────────────────────────────

-- user_id = users.id above (own table since it long predates this Auth
-- section and every other table already references "user_id" loosely by
-- convention rather than a hard FK — kept that way here too, for
-- consistency with the rest of this schema).
CREATE TABLE profiles (
  user_id       TEXT PRIMARY KEY,
  display_name  TEXT,
  user_name     TEXT,
  bio           TEXT,
  avatar_url    TEXT,
  cover_url     TEXT,
  banner_theme  TEXT,
  home_district TEXT,
  joined_at     TEXT
);

-- ─── Contest ────────────────────────────────────────────────────────────

-- Single-row table — replaces Appwrite's "one document named main" pattern
-- also used by news_digest below.
CREATE TABLE contest_settings (
  id                 INTEGER PRIMARY KEY CHECK (id = 1),
  certificates_live  INTEGER NOT NULL DEFAULT 0,
  pinned_comment_id  TEXT
);
INSERT INTO contest_settings (id, certificates_live) VALUES (1, 0);

CREATE TABLE certificate_state (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL UNIQUE,
  download_count INTEGER NOT NULL DEFAULT 0,
  rank           TEXT
);

CREATE TABLE bhasa_diwas_submissions (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  category       TEXT,               -- 'poetry' | 'essay' | 'photo'
  description    TEXT,               -- the actual submitted text
  image_file_id  TEXT,
  submitter_id   TEXT,
  submitter_name TEXT,
  votes          INTEGER NOT NULL DEFAULT 0,  -- denormalized counter, see bhasa_diwas_votes
  is_featured    INTEGER NOT NULL DEFAULT 0,  -- added Week 38, via ALTER TABLE on the live DB
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  -- Below: added Week 44, via ALTER TABLE on the live DB. winner_rank is
  -- 1/2/3 within the submission's own category (NULL = not a winner), set
  -- by POST /bhasa-diwas/finalize-winners. The winner_* address fields are
  -- filled in later, directly by the winner themselves, for memento
  -- delivery -- never exposed on the public submissions/winners read, only
  -- via the admin-only GET /bhasa-diwas/winners/full.
  winner_rank         INTEGER,
  winner_full_name    TEXT,
  winner_address      TEXT,
  winner_phone        TEXT,
  address_submitted_at TEXT
);
CREATE INDEX idx_bhasa_submitter ON bhasa_diwas_submissions(submitter_id);

-- One row per vote cast, so a voter can't vote the same submission twice
-- (Appwrite enforced this with a listDocuments-then-check, not a real
-- constraint -- see the export script for what that let through).
CREATE TABLE bhasa_diwas_votes (
  id             TEXT PRIMARY KEY,
  submission_id  TEXT NOT NULL,
  voter_id       TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(submission_id, voter_id)
);
CREATE INDEX idx_bhasa_votes_voter ON bhasa_diwas_votes(voter_id);

-- ─── Media ──────────────────────────────────────────────────────────────

CREATE TABLE photography (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  caption        TEXT,
  location       TEXT,
  image_file_id  TEXT,
  submitter_id   TEXT,
  submitter_name TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- General photo/ad-creative bucket (distinct from the Hills in Frame
-- gallery above) — confirmed fields: imageFileId, type, title, slug.
CREATE TABLE photos (
  id             TEXT PRIMARY KEY,
  image_file_id  TEXT,
  type           TEXT,      -- e.g. 'ad', 'story'
  title          TEXT,
  slug           TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_photos_type ON photos(type);

-- ─── Notifications & push ───────────────────────────────────────────────

CREATE TABLE notifications (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL,
  type          TEXT NOT NULL DEFAULT 'general',
  message       TEXT NOT NULL,
  article_id    TEXT,
  article_slug  TEXT,
  from_user_name TEXT,
  read          INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_notifications_user ON notifications(user_id, created_at DESC);

CREATE TABLE push_subscriptions (
  id        TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  endpoint  TEXT NOT NULL,
  p256dh    TEXT NOT NULL,
  auth      TEXT NOT NULL
);
CREATE INDEX idx_push_subs_user ON push_subscriptions(user_id);

CREATE TABLE fcm_tokens (
  id       TEXT PRIMARY KEY,
  user_id  TEXT NOT NULL,
  token    TEXT NOT NULL
);
CREATE INDEX idx_fcm_tokens_user ON fcm_tokens(user_id);

-- Added [weather-alerts feature]. One row per (city, forecast date,
-- severity) that has already triggered a push, so the cron in
-- src/index.ts scheduled() can re-check every few hours without
-- re-notifying everyone each time -- the UNIQUE constraint is what
-- makes "have we sent this one yet" an atomic INSERT ... ON CONFLICT
-- DO NOTHING instead of a check-then-write race.
CREATE TABLE weather_alert_log (
  id           TEXT PRIMARY KEY,
  city         TEXT NOT NULL,
  alert_date   TEXT NOT NULL,
  severity     TEXT NOT NULL,
  sent_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(city, alert_date, severity)
);

-- ─── Advertising ────────────────────────────────────────────────────────

-- One row per advertiser campaign. `active` is the master kill switch --
-- AdSlot.tsx (see lib/adConfig.ts) refuses to render anything for a
-- campaign unless both this row AND the campaign's own config entry say
-- active. Defaults to 0 deliberately: a campaign exists in the system
-- (trackable, billable) without being live on the site until someone
-- explicitly flips it on.
CREATE TABLE ad_campaigns (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  advertiser  TEXT NOT NULL,
  active      INTEGER NOT NULL DEFAULT 0,
  start_date  TEXT,
  end_date    TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Impression/click events, one row each -- deliberately not deduplicated
-- or aggregated at write time (matches analytics_events' own pattern);
-- GET /ads/analytics aggregates on read.
CREATE TABLE ad_events (
  id            TEXT PRIMARY KEY,
  campaign_id   TEXT NOT NULL,
  placement_id  TEXT NOT NULL,
  event_type    TEXT NOT NULL,  -- 'impression' | 'click'
  device_type   TEXT,
  visitor_id    TEXT,
  page_url      TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_ad_events_campaign ON ad_events(campaign_id, event_type, created_at);
CREATE INDEX idx_ad_events_placement ON ad_events(placement_id, event_type, created_at);

-- ─── Analytics & admin utilities ────────────────────────────────────────

CREATE TABLE analytics_events (
  id           TEXT PRIMARY KEY,
  visitor_id   TEXT NOT NULL,
  user_id      TEXT,
  event_type   TEXT NOT NULL,   -- 'view' | 'comment' | 'like'
  article_id   TEXT,
  user_country TEXT,
  timestamp    TEXT NOT NULL
);
CREATE INDEX idx_analytics_timestamp ON analytics_events(timestamp);
CREATE INDEX idx_analytics_article ON analytics_events(article_id);
-- Retention: delete WHERE timestamp < 30 days ago — port the existing
-- cron logic from lib/analyticsEvents.ts's deleteEventsOlderThan().

CREATE TABLE app_counters (
  key    TEXT PRIMARY KEY,
  value  INTEGER NOT NULL DEFAULT 0
);
INSERT INTO app_counters (key, value) VALUES ('apk_downloads', 0);

-- News Digest admin cache — same single-row pattern as contest_settings.
CREATE TABLE news_digest (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  sections_json TEXT NOT NULL DEFAULT '[]',
  last_verified TEXT,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO news_digest (id) VALUES (1);

-- ─── Fundraisers ────────────────────────────────────────────────────────

-- Support-message log for the /raunak-fundraiser page. Actual money moves
-- directly between a donor and the family's own UPI ID via the QR codes on
-- that page -- this table never touches a real payment, it's a
-- self-reported pledge/message wall (amount is whatever the donor typed
-- in, not a verified transaction), matching how the page presents it.
CREATE TABLE donations (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT,
  amount     REAL,
  message    TEXT,
  timestamp  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_donations_timestamp ON donations(timestamp DESC);

-- ─── Apps & Games downloads ─────────────────────────────────────────────

-- The /apps page: a catalogue of downloadable apps, games, magic-trick
-- apps and game materials. A row is either hosted in R2 (file_key, under
-- the downloads/ prefix of the IMAGES bucket) or points at a file hosted
-- elsewhere (external_url -- for anything too big to upload through a
-- Worker, ~90MB). Downloads always go through GET /downloads/:id/download
-- so they can be counted and so an external URL is never exposed in the
-- public list.
CREATE TABLE downloads (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  category       TEXT NOT NULL,   -- 'apps' | 'games' | 'magic-tricks' | 'game-materials'
  description    TEXT,
  version        TEXT,
  icon_file_id   TEXT,            -- image in the IMAGES bucket, served at /cdn/articles/<id>
  file_key       TEXT,
  file_name      TEXT,
  size_bytes     INTEGER,
  external_url   TEXT,
  download_count INTEGER NOT NULL DEFAULT 0,
  active         INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  -- App-store fields (db/migrations/2026-10-15-apps-store.sql). Public
  -- listings need status = 'approved' AND active = 1; community
  -- submissions start as 'pending' until an admin approves them.
  slug             TEXT,
  tagline          TEXT,
  screenshots      TEXT NOT NULL DEFAULT '[]',   -- JSON array of image file ids
  developer_name   TEXT,
  developer_email  TEXT,                          -- private, admin/submitter only
  website_url      TEXT,
  play_store_url   TEXT,
  app_store_url    TEXT,
  featured         INTEGER NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'approved', -- 'pending' | 'approved' | 'rejected'
  rejection_reason TEXT,
  submitter_id     TEXT
);
CREATE INDEX idx_downloads_category ON downloads(category, active, created_at DESC);
CREATE UNIQUE INDEX idx_downloads_slug ON downloads(slug) WHERE slug IS NOT NULL;
CREATE INDEX idx_downloads_status ON downloads(status, active, featured, created_at DESC);
CREATE INDEX idx_downloads_submitter ON downloads(submitter_id);

-- ─── Players, games and app reviews ─────────────────────────────────────
-- (db/migrations/2026-10-18-players-games-reviews.sql)

-- Lightweight accounts for the game and app reviews: an in-game name, a
-- phone number and a 4-digit PIN. Separate from `users` (the site's email
-- accounts) on purpose -- players never get reporter/admin powers, and their
-- tokens are signed with a different key so they can't pass verifyUser().
-- The phone number is private: it is only ever returned to the player
-- themselves (masked) and to a site admin.
CREATE TABLE players (
  id                TEXT PRIMARY KEY,
  game_name         TEXT NOT NULL,
  phone             TEXT NOT NULL,           -- normalised E.164, e.g. +919876543210
  pin_hash          TEXT NOT NULL,           -- lib/password.ts format
  failed_pin_count  INTEGER NOT NULL DEFAULT 0,
  locked_until      TEXT,                    -- set after repeated wrong PINs
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_players_phone ON players(phone);
CREATE UNIQUE INDEX idx_players_game_name ON players(game_name COLLATE NOCASE);

-- One row per game started. The Worker picks the seed, so the colour
-- sequence is fixed before the player sees it, and the finished game is
-- replayed server-side from the player's taps (see lib/simonSpeed.ts).
CREATE TABLE game_sessions (
  id           TEXT PRIMARY KEY,
  player_id    TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game         TEXT NOT NULL,                -- 'simon-speed'
  mode         TEXT NOT NULL,                -- 'easy' | 'medium' | 'hard'
  seed         INTEGER NOT NULL,
  started_at   TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at  TEXT
);
CREATE INDEX idx_game_sessions_player ON game_sessions(player_id, started_at DESC);

-- Verified results. `period` is the competition month in India time
-- ('2026-10'); the Top 10 is each player's best score per game/mode/period.
CREATE TABLE game_scores (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL UNIQUE REFERENCES game_sessions(id) ON DELETE CASCADE,
  player_id   TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game        TEXT NOT NULL,
  mode        TEXT NOT NULL,
  period      TEXT NOT NULL,
  score       INTEGER NOT NULL,
  level       INTEGER NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_game_scores_board ON game_scores(game, mode, period, score DESC);
CREATE INDEX idx_game_scores_player ON game_scores(player_id, game, mode, period);

-- One rating (1-5) and optional comment per player per app; posting again
-- updates it.
CREATE TABLE app_reviews (
  id          TEXT PRIMARY KEY,
  app_id      TEXT NOT NULL REFERENCES downloads(id) ON DELETE CASCADE,
  player_id   TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_app_reviews_one_per_player ON app_reviews(app_id, player_id);
CREATE INDEX idx_app_reviews_app ON app_reviews(app_id, updated_at DESC);

-- Simon Speed prize claims (db/migrations/2026-11-17-prize-claims.sql)
CREATE TABLE prize_claims (
  id          TEXT PRIMARY KEY,
  player_id   TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game        TEXT NOT NULL,                  -- 'simon-speed'
  mode        TEXT NOT NULL,                  -- 'easy' | 'medium' | 'hard'
  period      TEXT NOT NULL,                  -- the round, e.g. '2026-11'
  amount      INTEGER NOT NULL,               -- rupees, fixed when claimed
  qr_key      TEXT NOT NULL,                  -- private R2 key under prize-qr/, never public
  qr_type     TEXT NOT NULL,
  upi_id      TEXT,
  status      TEXT NOT NULL DEFAULT 'submitted', -- 'submitted' | 'paid'
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at     TEXT
);
CREATE UNIQUE INDEX idx_prize_claims_round ON prize_claims(game, mode, period);
CREATE INDEX idx_prize_claims_player ON prize_claims(player_id);

-- Breaking-news push for the Android app (Khabar Darjeeling 1.2.0+).
-- device_tokens: one row per installed app. Every reader registers at
-- startup, logged in or not, and is subscribed to the FCM topic "breaking".
-- breaking_pushes: one row per article already announced, so toggling
-- the breaking flag off and on again never pushes the same story twice.
-- New tables only, so the currently-deployed Worker keeps working until
-- the new one ships.
CREATE TABLE device_tokens (
  token        TEXT PRIMARY KEY,               -- native FCM registration token
  platform     TEXT NOT NULL DEFAULT 'android',
  app_version  TEXT,
  topic_ok     INTEGER NOT NULL DEFAULT 0,     -- 1 once subscribed to /topics/breaking
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE breaking_pushes (
  article_id   TEXT PRIMARY KEY,
  sent_at      TEXT NOT NULL DEFAULT (datetime('now')),
  message_id   TEXT
);

-- ─── Road status ────────────────────────────────────────────────────────

-- The /road-status page: closures, restrictions, diversions and road /
-- bridge projects on the routes linking the hills and the plains. One row
-- per road or project, edited from /admin/roads. `diversion` is the
-- alternative route, shown in its own box on the public page. Rows are
-- never auto-expired; the page instead shows each row's own updated_at and
-- warns when it's gone stale, so an old "closed until..." can't quietly
-- pass for current.
CREATE TABLE road_status (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  status      TEXT NOT NULL,   -- 'closed' | 'restricted' | 'open' | 'planned'
  summary     TEXT NOT NULL,
  details     TEXT,
  diversion   TEXT,
  next_date   TEXT,
  source      TEXT,
  link_url    TEXT,
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_road_status_active ON road_status(active, status, updated_at DESC);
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

-- Anonymous daily counts of what Ghumti AI is asked about (area, topic and
-- script, sorted by keyword rules in src/lib/chatTopics.ts). Holds no message
-- text, IP address, install ID or account. Rows older than 180 days are deleted.
CREATE TABLE ghumti_chat_topics (
  day       TEXT NOT NULL,
  area      TEXT NOT NULL,
  topic     TEXT NOT NULL,
  script    TEXT NOT NULL,
  messages  INTEGER NOT NULL DEFAULT 0,
  new_chats INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, area, topic, script)
);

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

-- ASHYLUM leaderboard (/play/ashylum). Every finished game (solo or a
-- friend room) is counted in ashylum_plays; a game whose player gave a
-- nickname also goes on that day's board in ashylum_scores. "Day" is the
-- India date (UTC+5:30). The board keeps each player's best score of the
-- day; #1 is that game's Day Leader. Score rows older than 60 days are pruned.

CREATE TABLE ashylum_scores (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  day         TEXT NOT NULL,                  -- YYYY-MM-DD, India time
  game        TEXT NOT NULL,                  -- cipher | auction | traitor
  pid         TEXT NOT NULL,                  -- random id kept in the player's browser
  name        TEXT NOT NULL DEFAULT '',       -- '' until the player names it
  score       INTEGER NOT NULL,
  tier        TEXT NOT NULL,
  mode        TEXT NOT NULL DEFAULT 'solo',   -- solo | friends
  claim       TEXT NOT NULL,                  -- secret that lets this browser name the row later
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ashylum_scores_board ON ashylum_scores (day, game, score DESC);

CREATE TABLE ashylum_plays (
  game   TEXT NOT NULL,
  day    TEXT NOT NULL,
  count  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (game, day)
);

-- OUTWIT room talk (migrations/2026-12-16-ashylum-talk.sql)
CREATE TABLE ashylum_chat (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  code  TEXT NOT NULL,
  seat  INTEGER NOT NULL,
  text  TEXT NOT NULL,
  at    INTEGER NOT NULL                  -- ms since epoch
);
CREATE INDEX ashylum_chat_room ON ashylum_chat (code, id);

CREATE TABLE ashylum_voice (
  code  TEXT NOT NULL,
  seat  INTEGER NOT NULL,
  at    INTEGER NOT NULL,                 -- last heartbeat, ms
  PRIMARY KEY (code, seat)
);

CREATE TABLE ashylum_signals (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL,
  from_seat  INTEGER NOT NULL,
  to_seat    INTEGER NOT NULL,
  kind       TEXT NOT NULL,               -- offer | answer
  data       TEXT NOT NULL,
  at         INTEGER NOT NULL
);
CREATE INDEX ashylum_signals_to ON ashylum_signals (code, to_seat, id);

-- Sports Desk password access (migrations/2026-12-17-sports-access.sql)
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
