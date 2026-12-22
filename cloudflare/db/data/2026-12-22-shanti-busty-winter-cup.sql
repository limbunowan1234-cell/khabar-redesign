-- Shanti Busty Youth Winter Cup, Season 2 (2026/27), from the official fixture bracket.
-- 34 teams, 33 knockout matches (26 Dec 2026 - final 26 Jan 2027). Later slots use "Winner M<n>"
-- labels so winners move on automatically. Safe to run twice.

INSERT OR IGNORE INTO sports_tournaments (id, slug, name, sport, team_size, venue, description, status, starts_on, ends_on)
VALUES ('5062f13e-a94c-406a-91f9-83c681e5c73f', 'shanti-busty-youth-winter-cup-season-2', 'Shanti Busty Youth Winter Cup Season 2', 'football', 7, NULL,
 'Knockout football tournament organised by Shanti Busty Youth, under the motto "Build the youth, build the nation". 34 teams and 33 matches, starting with two preliminary matches on 26 and 27 December 2026, with the final on 26 January 2027.',
 'upcoming', '2026-12-26', '2027-01-26');

INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('a69709de-098d-423e-a6c5-ea06a24e9b57', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'M D FC', 'MD', '#972020');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('24fb673f-7e12-4f3f-8aac-b468904086ae', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Kharkay FC', 'KHAR', '#204297');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('757175f2-5684-41a6-befe-d7ecf42e24a4', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'UGRC', 'UGRC', '#659720');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('21ba6c82-db6b-4872-873c-5ddbc114f7b2', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Brave Orange FC', 'BO', '#972088');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('c41dfe5c-3e73-4b39-9973-0b1643f5a025', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'SSC', 'SSC', '#209783');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('e3e26ac8-795b-4d6b-922c-d6a9d00d60be', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Karmatar Jr FC', 'KJ', '#976020');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('7d5b2524-c4fa-4346-88a0-b2d711e99e01', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Karfactar FC', 'KARF', '#3d2097');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('3fce6c66-2d84-4d9c-9579-e64242365718', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Lepcha Goaw FC', 'LG', '#259720');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('5c1fccb9-e21c-4a9c-b2b6-1986be4aeddc', '5062f13e-a94c-406a-91f9-83c681e5c73f', '365 FC', '365', '#972048');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('fcd6fbe5-26a0-42c2-afb8-879c0573f09f', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Married Six', 'MS', '#206b97');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('dc36649d-4a64-4427-810f-27db08ae4ee9', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'GT Boys', 'GB', '#8d9720');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('a540c280-b718-4df4-a16a-da62767aede9', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Compound Majitar FC', 'CM', '#7e2097');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('3ca909cf-6b14-4def-8f24-8b9f00dbfe7c', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'GB10 Mali Dhura', 'GMD', '#20975b');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('19837f64-4bda-4d85-9df2-7f9724ef2f3e', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Singla Bazar FC', 'SB', '#973820');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('c4718c1b-f1a1-40cc-8b05-3f058e74cee6', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Jojo Sikkim', 'JS', '#202a97');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('65ecc434-01a8-4133-8276-a68680d6c0cf', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Jamunay Driver FC', 'JD', '#4d9720');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('b3b38681-8d68-45f9-a5b2-692d07c90e01', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Alphine United', 'AU', '#972070');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('8e256d8e-d9ac-4ef6-98da-7652e434667d', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Lepcha Khati FC', 'LK', '#209397');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('c9626597-976b-4db6-b6b4-f23be724a760', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Phoobshring 4no FC', 'P4', '#977820');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('bb562e89-c937-4946-88ef-a91a13c7d5e4', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'MajiGoaw Jorthang FC', 'MJ', '#562097');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('4c39ddfe-c125-43f3-bac6-2d3567de3e84', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Assangthang FC', 'ASSA', '#209733');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('b8d454cb-affa-41d5-97bb-7e775ac85f2d', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'GairiGoaw FC', 'GAIR', '#97202f');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('debff892-693a-41ce-a8b1-33d81262c6df', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'MGYC Khaling Dhura', 'MKD', '#205297');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('8a48ea61-f6a6-4356-9a63-a85d281c4def', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Naya Busty FC', 'NB', '#759720');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('07575960-a164-4839-bdc5-02274b105499', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Bhalu FC', 'BHAL', '#962097');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('18670bba-d95d-4e54-9d3e-6ed0de9a03e7', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'PYC', 'PYC', '#209773');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('bc709a5f-c2e8-4a9d-962a-0b285828248e', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Harssing FC', 'HARS', '#975020');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('9749df76-79b8-4142-b5db-7ba18d94c4c4', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'SB Club', 'SC', '#2d2097');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('f747c97d-8d7a-420e-986a-fb2d7338df4a', '5062f13e-a94c-406a-91f9-83c681e5c73f', '4th Division', '4D', '#359720');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('72293088-9077-4eaf-b160-79e8f90dadab', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Re-United', 'RU', '#972057');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('e165aa43-e931-4192-8f94-8064a81fb40a', '5062f13e-a94c-406a-91f9-83c681e5c73f', '6 Brothers FC', '6B', '#207a97');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('78dcaec7-5198-405b-9baa-d48ae1eaa0b4', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'NDYC', 'NDYC', '#979120');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('1dc25860-f5ff-4840-8376-38c87266c065', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Shanti Busty Jr', 'SBJ', '#6e2097');
INSERT OR IGNORE INTO sports_teams (id, tournament_id, name, short_name, color) VALUES ('22f91233-8ba9-4f34-82f7-948f8d4e1799', '5062f13e-a94c-406a-91f9-83c681e5c73f', 'Limbubusty FC', 'LIMB', '#20974b');

INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('826d22cb-27f1-4a5d-b99a-525995c072f3', '5062f13e-a94c-406a-91f9-83c681e5c73f', 1, 'Preliminary', 'a69709de-098d-423e-a6c5-ea06a24e9b57', '24fb673f-7e12-4f3f-8aac-b468904086ae', NULL, NULL, '2026-12-26T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('75886f43-60a7-4423-b0fa-276f29789aec', '5062f13e-a94c-406a-91f9-83c681e5c73f', 2, 'Round 1', '757175f2-5684-41a6-befe-d7ecf42e24a4', '21ba6c82-db6b-4872-873c-5ddbc114f7b2', NULL, NULL, '2026-12-27T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('6eb06f2b-01eb-4fc1-936c-fe81c1837ebf', '5062f13e-a94c-406a-91f9-83c681e5c73f', 3, 'Preliminary', 'c41dfe5c-3e73-4b39-9973-0b1643f5a025', 'e3e26ac8-795b-4d6b-922c-d6a9d00d60be', NULL, NULL, '2026-12-27T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('286e8b9e-6eb2-46df-850f-a10bcfb16863', '5062f13e-a94c-406a-91f9-83c681e5c73f', 4, 'Round 1', '7d5b2524-c4fa-4346-88a0-b2d711e99e01', '3fce6c66-2d84-4d9c-9579-e64242365718', NULL, NULL, '2026-12-28T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('348f5509-d614-4d73-9777-cc2267f8e3a2', '5062f13e-a94c-406a-91f9-83c681e5c73f', 5, 'Round 1', '5c1fccb9-e21c-4a9c-b2b6-1986be4aeddc', 'fcd6fbe5-26a0-42c2-afb8-879c0573f09f', NULL, NULL, '2026-12-28T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('3e132f2b-edb5-418f-8e0f-c07a96914121', '5062f13e-a94c-406a-91f9-83c681e5c73f', 6, 'Round 1', 'dc36649d-4a64-4427-810f-27db08ae4ee9', 'a540c280-b718-4df4-a16a-da62767aede9', NULL, NULL, '2026-12-29T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('f6f63a4c-dbcd-4b34-878f-203d097fa3c0', '5062f13e-a94c-406a-91f9-83c681e5c73f', 7, 'Round 1', '3ca909cf-6b14-4def-8f24-8b9f00dbfe7c', '19837f64-4bda-4d85-9df2-7f9724ef2f3e', NULL, NULL, '2026-12-29T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('1b8e5fe4-fb5c-45c4-849d-c60464140e83', '5062f13e-a94c-406a-91f9-83c681e5c73f', 8, 'Round 1', 'c4718c1b-f1a1-40cc-8b05-3f058e74cee6', '65ecc434-01a8-4133-8276-a68680d6c0cf', NULL, NULL, '2026-12-30T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('bf50c268-07b8-4ad1-87ec-d803c2104820', '5062f13e-a94c-406a-91f9-83c681e5c73f', 9, 'Round 1', 'b3b38681-8d68-45f9-a5b2-692d07c90e01', '8e256d8e-d9ac-4ef6-98da-7652e434667d', NULL, NULL, '2026-12-30T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('a2b73f2c-b5e1-4d13-94c0-f463dc035b76', '5062f13e-a94c-406a-91f9-83c681e5c73f', 10, 'Round 1', 'c9626597-976b-4db6-b6b4-f23be724a760', 'bb562e89-c937-4946-88ef-a91a13c7d5e4', NULL, NULL, '2026-12-31T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('169f2a54-7a08-40a9-a08a-ef5dde88f02a', '5062f13e-a94c-406a-91f9-83c681e5c73f', 11, 'Round 1', '4c39ddfe-c125-43f3-bac6-2d3567de3e84', 'b8d454cb-affa-41d5-97bb-7e775ac85f2d', NULL, NULL, '2026-12-31T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('924a18ee-ce6a-4804-8fc4-86e765d88261', '5062f13e-a94c-406a-91f9-83c681e5c73f', 12, 'Round 1', 'debff892-693a-41ce-a8b1-33d81262c6df', '8a48ea61-f6a6-4356-9a63-a85d281c4def', NULL, NULL, '2027-01-02T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('70a219c5-6dcc-4256-b204-726b82f613bb', '5062f13e-a94c-406a-91f9-83c681e5c73f', 13, 'Round 1', '07575960-a164-4839-bdc5-02274b105499', '18670bba-d95d-4e54-9d3e-6ed0de9a03e7', NULL, NULL, '2027-01-02T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('74142b51-0d3f-47e5-a793-54160aef7d2d', '5062f13e-a94c-406a-91f9-83c681e5c73f', 14, 'Round 1', 'bc709a5f-c2e8-4a9d-962a-0b285828248e', '9749df76-79b8-4142-b5db-7ba18d94c4c4', NULL, NULL, '2027-01-03T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('5c7e6771-5581-452d-a25f-78c0b843c2ea', '5062f13e-a94c-406a-91f9-83c681e5c73f', 15, 'Round 1', 'f747c97d-8d7a-420e-986a-fb2d7338df4a', '72293088-9077-4eaf-b160-79e8f90dadab', NULL, NULL, '2027-01-03T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('4fd12ddd-b7be-4939-85fe-cf906360b0a0', '5062f13e-a94c-406a-91f9-83c681e5c73f', 16, 'Round 1', 'e165aa43-e931-4192-8f94-8064a81fb40a', NULL, NULL, 'Winner M1', '2027-01-04T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('9b2b4acc-99ca-470f-b7bc-4f5709ffb9f1', '5062f13e-a94c-406a-91f9-83c681e5c73f', 17, 'Round 1', '78dcaec7-5198-405b-9baa-d48ae1eaa0b4', '1dc25860-f5ff-4840-8376-38c87266c065', NULL, NULL, '2027-01-04T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('40a30a39-5827-4f51-abe2-94267780eb28', '5062f13e-a94c-406a-91f9-83c681e5c73f', 18, 'Round 1', '22f91233-8ba9-4f34-82f7-948f8d4e1799', NULL, NULL, 'Winner M3', '2027-01-05T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('e31beb9e-0128-4220-b01b-5b0ca2c40443', '5062f13e-a94c-406a-91f9-83c681e5c73f', 19, 'Round 2', NULL, NULL, 'Winner M8', 'Winner M10', '2027-01-05T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('ecb0f699-09a1-4c92-88ee-40b5025835e1', '5062f13e-a94c-406a-91f9-83c681e5c73f', 20, 'Round 2', NULL, NULL, 'Winner M12', 'Winner M14', '2027-01-06T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('0d9a2c07-e21e-425b-808a-2cafa8a928b8', '5062f13e-a94c-406a-91f9-83c681e5c73f', 21, 'Round 2', NULL, NULL, 'Winner M11', 'Winner M13', '2027-01-06T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('7973a09d-1419-4630-ae61-c954782edaf4', '5062f13e-a94c-406a-91f9-83c681e5c73f', 22, 'Round 2', NULL, NULL, 'Winner M16', 'Winner M2', '2027-01-07T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('c4a4ed9f-17b3-4c8a-8769-663883f66b83', '5062f13e-a94c-406a-91f9-83c681e5c73f', 23, 'Round 2', NULL, NULL, 'Winner M15', 'Winner M17', '2027-01-07T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('07252226-e2ff-45fa-bde1-2a424a293c68', '5062f13e-a94c-406a-91f9-83c681e5c73f', 24, 'Round 2', NULL, NULL, 'Winner M4', 'Winner M6', '2027-01-08T13:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('a22796e2-8afd-4df7-816d-39abf18b37a7', '5062f13e-a94c-406a-91f9-83c681e5c73f', 25, 'Round 2', NULL, NULL, 'Winner M7', 'Winner M9', '2027-01-08T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('b4057b2d-f36c-4393-b408-cf6a0b19a8bb', '5062f13e-a94c-406a-91f9-83c681e5c73f', 26, 'Round 2', NULL, NULL, 'Winner M18', 'Winner M5', '2027-01-09T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('be54cede-5bf3-4adb-8009-61a4868c7575', '5062f13e-a94c-406a-91f9-83c681e5c73f', 27, 'Quarter-final', NULL, NULL, 'Winner M19', 'Winner M20', '2027-01-10T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('36419b7c-72cd-4f91-9be2-5a021022a3f8', '5062f13e-a94c-406a-91f9-83c681e5c73f', 28, 'Quarter-final', NULL, NULL, 'Winner M21', 'Winner M23', '2027-01-11T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('c194ead9-6495-4a52-acd2-015669e2fefd', '5062f13e-a94c-406a-91f9-83c681e5c73f', 29, 'Quarter-final', NULL, NULL, 'Winner M22', 'Winner M24', '2027-01-12T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('4d32a6b6-f2ed-4796-9c8f-9e401c2c4b03', '5062f13e-a94c-406a-91f9-83c681e5c73f', 30, 'Quarter-final', NULL, NULL, 'Winner M26', 'Winner M25', '2027-01-13T14:00', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('e9695c54-fd78-4a20-a06c-d0fdc9bda3a8', '5062f13e-a94c-406a-91f9-83c681e5c73f', 31, 'Semi-final', NULL, NULL, 'Winner M29', 'Winner M27', '2027-01-16T13:30', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('ce600085-8746-43dd-ab1f-38501fdbb6e4', '5062f13e-a94c-406a-91f9-83c681e5c73f', 32, 'Semi-final', NULL, NULL, 'Winner M30', 'Winner M28', '2027-01-17T13:30', 'scheduled', 'Fixture import (poster)');
INSERT OR IGNORE INTO sports_matches (id, tournament_id, match_no, round, home_team_id, away_team_id, home_label, away_label, kickoff, status, updated_by)
VALUES ('1b985191-f96b-46b8-bd84-ff95e62ccd9b', '5062f13e-a94c-406a-91f9-83c681e5c73f', 33, 'Final', NULL, NULL, 'Winner M31', 'Winner M32', '2027-01-26', 'scheduled', 'Fixture import (poster)');

SELECT (SELECT COUNT(*) FROM sports_teams WHERE tournament_id = '5062f13e-a94c-406a-91f9-83c681e5c73f') AS teams, (SELECT COUNT(*) FROM sports_matches WHERE tournament_id = '5062f13e-a94c-406a-91f9-83c681e5c73f') AS matches;
