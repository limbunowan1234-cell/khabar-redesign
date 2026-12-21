-- Inter Samaj Football Tournament, organised by Ghoom Jorebunglow Sporting Academy (estd 2006).
-- 16 teams, 15 knockout matches (18 Dec 2026 - final 10 Jan 2027, 2 pm), from the official bracket poster.
-- Later slots use "Winner M<n>" labels, so winners move on automatically. Safe to run twice.

INSERT OR IGNORE INTO sports_tournaments (id, slug, name, sport, team_size, venue, description, status, starts_on, ends_on)
VALUES ('3d8d65cb-16cc-474e-9da7-319796274918', 'inter-samaj-football-tournament', 'Inter Samaj Football Tournament', 'football', 7, NULL,
 'Knockout football tournament between samaj (community) teams from around Ghoom and Jorebunglow, organised by Ghoom Jorebunglow Sporting Academy (established 2006). 16 teams and 15 matches, from 18 December 2026 to the final on 10 January 2027 at 2 pm.',
 'live', '2026-12-18', '2027-01-10');

INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('7dde6837-7419-431d-a8a7-3537d9856290', '3d8d65cb-16cc-474e-9da7-319796274918', 'Gaon Sudhar Samaj (H.C. Road)', 'GSS', 'H.C. Road', '#1d4ed8');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('13946a8e-b3b3-49de-8298-0fb35e53a96f', '3d8d65cb-16cc-474e-9da7-319796274918', 'Sarvahitosh Samaj (Ghoom Bhanjyang)', 'SVS', 'Ghoom Bhanjyang', '#b91c1c');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('ad9bbf07-e7e2-4bb0-8a24-490396752c36', '3d8d65cb-16cc-474e-9da7-319796274918', 'Jyoti Samaj (Chota Batasia)', 'JSCB', 'Chota Batasia', '#ca8a04');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('eeb85b2e-427f-4704-9ac1-6600fbda5530', '3d8d65cb-16cc-474e-9da7-319796274918', 'Gram Sudhar Samiti (Batasia)', 'GRSS', 'Batasia', '#15803d');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('19110d09-ac70-42da-8185-75706e7b56c5', '3d8d65cb-16cc-474e-9da7-319796274918', 'Himali Pariwar (S.K Road)', 'HMP', 'S.K Road', '#0e7490');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('ba42ead1-0d64-45c4-a2e9-a4a93469c1de', '3d8d65cb-16cc-474e-9da7-319796274918', 'Sakya Gumba', 'SKG', NULL, '#9a3412');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('7a59314a-4aa9-4473-973d-0d855cf8af0f', '3d8d65cb-16cc-474e-9da7-319796274918', 'Sarbodai Samaj (Bherikhan)', 'SBS', 'Bherikhan', '#6d28d9');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('dc822e03-5414-4b4f-91a1-c7112e648631', '3d8d65cb-16cc-474e-9da7-319796274918', 'Batasia Bikash Samiti', 'BBS', 'Batasia', '#be185d');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('c4ef0b8c-5531-4468-878d-f42d09acd35d', '3d8d65cb-16cc-474e-9da7-319796274918', 'Singsha Kiduk', 'SGK', NULL, '#0f766e');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('1a3680dc-c428-4210-b79a-9cbb009eec74', '3d8d65cb-16cc-474e-9da7-319796274918', 'Biswa Jyoti Samaj (Panchipool)', 'BJS', 'Panchipool', '#c2410c');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('0d1d810b-aeca-47f2-8877-abd269f19a32', '3d8d65cb-16cc-474e-9da7-319796274918', 'Jiwan Jyoti Samaj (S.K Road)', 'JJS', 'S.K Road', '#4338ca');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('1188a05b-30c0-47e7-b565-dbb0d5faa596', '3d8d65cb-16cc-474e-9da7-319796274918', 'Divya Jyoti Samaj (Gandhi Road)', 'DJS', 'Gandhi Road', '#a16207');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('bc24594f-21c0-4d8d-b848-97ee7e94d239', '3d8d65cb-16cc-474e-9da7-319796274918', 'Sahara Samaj (M.T Road)', 'SHS', 'M.T Road', '#047857');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('01b0e921-6920-4696-ae4b-2d1d377aa6a3', '3d8d65cb-16cc-474e-9da7-319796274918', 'Sangam Samaj (Mochi Khola)', 'SGS', 'Mochi Khola', '#991b1b');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('27d23ec7-4197-41ac-af4c-0246ae57b3e1', '3d8d65cb-16cc-474e-9da7-319796274918', 'Jyoti Samaj (Bherikhan)', 'JSBK', 'Bherikhan', '#7c3aed');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, area, color) VALUES ('8c37f2dd-f546-4b27-b2b7-3e81d834ad09', '3d8d65cb-16cc-474e-9da7-319796274918', 'Walung Kiduk', 'WLK', NULL, '#0369a1');

INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('07f71a67-34e2-402b-b5e8-26edd9a7d225', '3d8d65cb-16cc-474e-9da7-319796274918', 1, 'Round 1', '7a59314a-4aa9-4473-973d-0d855cf8af0f', 'dc822e03-5414-4b4f-91a1-c7112e648631', NULL, NULL, '2026-12-18T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('5dffbe67-2190-4b36-ad61-d6ec33bd595e', '3d8d65cb-16cc-474e-9da7-319796274918', 2, 'Round 1', 'c4ef0b8c-5531-4468-878d-f42d09acd35d', '1a3680dc-c428-4210-b79a-9cbb009eec74', NULL, NULL, '2026-12-18T12:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('2e187b64-9f7f-435d-bb0c-365cacb8babb', '3d8d65cb-16cc-474e-9da7-319796274918', 3, 'Round 1', 'ad9bbf07-e7e2-4bb0-8a24-490396752c36', 'eeb85b2e-427f-4704-9ac1-6600fbda5530', NULL, NULL, '2026-12-19T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('b7b9fe02-01de-4c91-b210-3fc9593a3101', '3d8d65cb-16cc-474e-9da7-319796274918', 4, 'Round 1', 'bc24594f-21c0-4d8d-b848-97ee7e94d239', '01b0e921-6920-4696-ae4b-2d1d377aa6a3', NULL, NULL, '2026-12-19T12:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('1c1e68ba-c2ef-4aca-8be7-fddafb9759b1', '3d8d65cb-16cc-474e-9da7-319796274918', 5, 'Round 1', '19110d09-ac70-42da-8185-75706e7b56c5', 'ba42ead1-0d64-45c4-a2e9-a4a93469c1de', NULL, NULL, '2026-12-21T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('efb445b0-f617-49a8-85a8-f5c66e36be14', '3d8d65cb-16cc-474e-9da7-319796274918', 6, 'Round 1', '0d1d810b-aeca-47f2-8877-abd269f19a32', '1188a05b-30c0-47e7-b565-dbb0d5faa596', NULL, NULL, '2026-12-22T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('a65af3f4-d3cb-48d9-b6ba-ed6d2d271db1', '3d8d65cb-16cc-474e-9da7-319796274918', 7, 'Round 1', '7dde6837-7419-431d-a8a7-3537d9856290', '13946a8e-b3b3-49de-8298-0fb35e53a96f', NULL, NULL, '2026-12-23T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('6c993b52-68fe-4dc9-baa2-9a2e1a0e1b8b', '3d8d65cb-16cc-474e-9da7-319796274918', 8, 'Round 1', '27d23ec7-4197-41ac-af4c-0246ae57b3e1', '8c37f2dd-f546-4b27-b2b7-3e81d834ad09', NULL, NULL, '2026-12-24T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('ab9f0486-cde7-4549-80cf-88158e56f4e4', '3d8d65cb-16cc-474e-9da7-319796274918', 9, 'Quarter-final', NULL, NULL, 'Winner M5', 'Winner M1', '2026-12-25T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('1c79488f-c59d-439b-bf7a-cb0e392a8691', '3d8d65cb-16cc-474e-9da7-319796274918', 10, 'Quarter-final', NULL, NULL, 'Winner M2', 'Winner M6', '2026-12-27T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('b8cd17a6-eddd-4335-823f-80325a4c1f91', '3d8d65cb-16cc-474e-9da7-319796274918', 11, 'Quarter-final', NULL, NULL, 'Winner M7', 'Winner M3', '2026-12-29T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('536bd100-d1e4-41a3-b99b-020b2a703e90', '3d8d65cb-16cc-474e-9da7-319796274918', 12, 'Quarter-final', NULL, NULL, 'Winner M4', 'Winner M8', '2027-01-02T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('8f37d8a0-460a-4b2e-8bca-f9ffbde1fea0', '3d8d65cb-16cc-474e-9da7-319796274918', 13, 'Semi-final', NULL, NULL, 'Winner M10', 'Winner M12', '2027-01-04T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('95690617-ab36-475a-8b16-0f928841db92', '3d8d65cb-16cc-474e-9da7-319796274918', 14, 'Semi-final', NULL, NULL, 'Winner M11', 'Winner M9', '2027-01-06T10:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('0cd95e06-ec49-4f87-9fb2-8cfed77947a0', '3d8d65cb-16cc-474e-9da7-319796274918', 15, 'Final', NULL, NULL, 'Winner M14', 'Winner M13', '2027-01-10T14:00', 'scheduled', 'Fixture import (poster)');

SELECT m.match_no, m.round, m.kickoff, COALESCE(h.name, m.home_label) AS home, COALESCE(a.name, m.away_label) AS away
FROM sports_matches m LEFT JOIN sports_teams h ON h.id = m.home_team_id LEFT JOIN sports_teams a ON a.id = m.away_team_id
WHERE m.tournament_id = '3d8d65cb-16cc-474e-9da7-319796274918' ORDER BY m.match_no;
