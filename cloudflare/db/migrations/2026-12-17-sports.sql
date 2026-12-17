-- Local sports (2026-12-17): tournaments run by sports admins (users with
-- the "sports" label, plus site admins). First up: Pradhan Cup Season 2,
-- 7-a-side football. Additive only: no existing table is touched.

CREATE TABLE IF NOT EXISTS sports_tournaments (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sport TEXT NOT NULL DEFAULT 'football',
  team_size INTEGER NOT NULL DEFAULT 7,      -- players on the field per side
  venue TEXT,
  description TEXT,
  article_url TEXT,                          -- optional "read the full preview" link: /article/... or https://...
  banner TEXT,                               -- optional wide hero image behind the tournament header
  logo TEXT,                                 -- optional tournament logo: an IMAGES key from POST /cdn/articles
  status TEXT NOT NULL DEFAULT 'upcoming',   -- upcoming | live | completed
  starts_on TEXT,                            -- YYYY-MM-DD
  ends_on TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sports_teams (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  name TEXT NOT NULL,
  short_name TEXT,
  area TEXT,                                 -- village / club home
  color TEXT,                                -- kit colour, #rrggbb
  logo TEXT,                                 -- optional crest: an IMAGES key from POST /cdn/articles
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sports_teams_tournament ON sports_teams (tournament_id);

CREATE TABLE IF NOT EXISTS sports_players (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  name TEXT NOT NULL,
  number INTEGER,
  position TEXT,                             -- GK | DEF | MID | FWD
  photo TEXT,                                -- optional photo: an IMAGES key from POST /cdn/articles
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sports_players_team ON sports_players (team_id);

CREATE TABLE IF NOT EXISTS sports_matches (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  match_no INTEGER NOT NULL,
  round TEXT,                                -- e.g. Round 1, Quarter-final, Final
  group_name TEXT,                           -- set only for group-stage games
  home_team_id TEXT,
  away_team_id TEXT,
  home_label TEXT,                           -- shown until a team is set, e.g. "Winner M3"
  away_label TEXT,
  kickoff TEXT,                              -- YYYY-MM-DDTHH:MM India time, or YYYY-MM-DD when the time is TBA
  venue TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',  -- scheduled | live | ft | postponed | cancelled
  home_score INTEGER,
  away_score INTEGER,
  home_pens INTEGER,
  away_pens INTEGER,
  potm_player_id TEXT,
  potm_name TEXT,
  report TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tournament_id, match_no)
);
CREATE INDEX IF NOT EXISTS idx_sports_matches_tournament ON sports_matches (tournament_id, match_no);

CREATE TABLE IF NOT EXISTS sports_match_events (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  team_id TEXT NOT NULL,                     -- the side the event counts for (an own goal counts for the other side)
  player_id TEXT,
  player_name TEXT,
  kind TEXT NOT NULL,                        -- goal | penalty | own_goal | yellow | red
  minute INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sports_events_match ON sports_match_events (match_id);

CREATE TABLE IF NOT EXISTS sports_lineups (
  match_id TEXT NOT NULL,
  team_id TEXT NOT NULL,
  formation TEXT NOT NULL,                   -- outfield lines, e.g. 3-3, 2-2-2, 2-3-1
  starters TEXT NOT NULL DEFAULT '[]',       -- JSON: player ids, GK first, then each line left to right
  subs TEXT NOT NULL DEFAULT '[]',           -- JSON: player ids
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (match_id, team_id)
);
