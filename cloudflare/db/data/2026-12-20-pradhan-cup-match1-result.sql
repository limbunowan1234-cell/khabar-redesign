-- Pradhan Cup Season 2, Match 1 (Sun 20 Dec 2026), result as reported by the organisers.
-- 1. The two teams that played replaced Karki Dhura FC and Newar Dhura FC,
--    so those two team entries are renamed (their old crests are removed).
-- 2. Full time: Barnesbeg United 4, Newar Dhura Lamahas 3.
--    Man of the Match: Chogel Tamang (Barnesbeg United), hat-trick.
-- 3. Barnesbeg United go into the Match 15 slot ("Winner M1").
-- Safe to run once. Run with:
--   npx wrangler d1 execute khabar-d1 --remote --file=db/data/2026-12-20-pradhan-cup-match1-result.sql

UPDATE sports_teams SET name = 'Barnesbeg United', short_name = 'BBU', logo = NULL
 WHERE id = 'aee1c7fa-70d2-4e69-a017-c5b7bc05fdae';
UPDATE sports_teams SET name = 'Newar Dhura Lamahas', short_name = 'NDL', logo = NULL
 WHERE id = '3f449154-1d49-44d7-88fa-607bafbb7081';

INSERT OR IGNORE INTO sports_players (id, team_id, name)
VALUES ('c4585f10-ac68-47ef-9c46-73e696da25e8', 'aee1c7fa-70d2-4e69-a017-c5b7bc05fdae', 'Chogel Tamang');

INSERT OR IGNORE INTO sports_match_events (id, match_id, team_id, player_id, player_name, kind) VALUES
 ('b70cd2a0-a6fb-4206-8259-672455f7d303', 'a949a8e2-87c2-4a10-a8ac-cea23854d000', 'aee1c7fa-70d2-4e69-a017-c5b7bc05fdae', 'c4585f10-ac68-47ef-9c46-73e696da25e8', 'Chogel Tamang', 'goal'),
 ('4440e724-2335-48b0-b3ae-6710f51223f8', 'a949a8e2-87c2-4a10-a8ac-cea23854d000', 'aee1c7fa-70d2-4e69-a017-c5b7bc05fdae', 'c4585f10-ac68-47ef-9c46-73e696da25e8', 'Chogel Tamang', 'goal'),
 ('6710c087-754a-4d74-82ae-1ff38ac6f0c0', 'a949a8e2-87c2-4a10-a8ac-cea23854d000', 'aee1c7fa-70d2-4e69-a017-c5b7bc05fdae', 'c4585f10-ac68-47ef-9c46-73e696da25e8', 'Chogel Tamang', 'goal');

UPDATE sports_matches SET status = 'ft', home_score = 4, away_score = 3,
  potm_player_id = 'c4585f10-ac68-47ef-9c46-73e696da25e8', potm_name = 'Chogel Tamang',
  updated_by = 'Result entry (organisers)', updated_at = datetime('now')
 WHERE id = 'a949a8e2-87c2-4a10-a8ac-cea23854d000';

UPDATE sports_matches SET home_team_id = 'aee1c7fa-70d2-4e69-a017-c5b7bc05fdae', updated_at = datetime('now')
 WHERE id = '603b9f65-1f9b-4a37-9599-e9be14bf923f' AND home_team_id IS NULL;

UPDATE sports_tournaments SET status = 'live', updated_at = datetime('now')
 WHERE id = '3472f9d1-101c-4177-a75b-12f8d5570ec7' AND status = 'upcoming';

SELECT m.match_no, h.name AS home, m.home_score, m.away_score, a.name AS away, m.status, m.potm_name,
  (SELECT COUNT(*) FROM sports_match_events e WHERE e.match_id = m.id) AS goals_logged
FROM sports_matches m JOIN sports_teams h ON h.id = m.home_team_id LEFT JOIN sports_teams a ON a.id = m.away_team_id
WHERE m.id IN ('a949a8e2-87c2-4a10-a8ac-cea23854d000', '603b9f65-1f9b-4a37-9599-e9be14bf923f');
