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
