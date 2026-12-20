-- Publishes the Pradhan Cup Season 2 Match 1 report (Barnesbeg United 4-3 Newar Dhura Lamahas).
-- Author: Adhar limbu (same account as the Pradhan Cup preview article). No photo.
-- Safe to run twice: the second run changes nothing.
INSERT OR IGNORE INTO articles (id, slug, title, side_header, content, genre, status, location_district, location_area,
  submitter_id, submitter_name, author_name, kind, tags, submitted_at, published_at)
VALUES ('530fed18-1b42-4ee5-a5fa-82bc39d65fe4', 'chogel-tamang-hat-trick-barnesbeg-united-beat-newar-dhura-lamahas-4-3-mxw6tyde', 'Chogel Tamang hat-trick as Barnesbeg United edge Newar Dhura Lamahas 4–3 in Pradhan Cup opener', 'Seven goals on opening day at Limbu Busty. Barnesbeg United go through to Round 2, and Chogel Tamang is named Man of the Match.',
'DARJEELING, 21 December 2026. Pradhan Cup Season 2 got off to a high-scoring start on Sunday. Barnesbeg United beat Newar Dhura Lamahas 4–3 in the opening match at the Limbu Busty Second Division Play Ground.

Chogel Tamang was the star of the afternoon. He scored three of Barnesbeg United''s four goals and was named Man of the Match.

## A seven-goal opener

The match kicked off at 1:30 pm. Newar Dhura Lamahas scored three times, but Barnesbeg United held on for a one-goal win.

The two sides took the opening-day slot that the fixture list had given to Karki Dhura FC and Newar Dhura FC.

## Barnesbeg United into Round 2

The win sends Barnesbeg United into Round 2. They will play Match 15 on Saturday, 6 February, at 1:30 pm. Their opponents will be the winners of Match 4, between Blackhorse Lama Gau and Panda Seven (Tukvar) on Saturday, 2 January.

Newar Dhura Lamahas are out of the tournament.

## Champions up next

The tournament continues on Saturday, 26 December, when defending champions Limbu Busty FC take on Singla Sirubari FC at 1:30 pm. On Sunday, 27 December, Lamahas NDS play Mali Dhura FC.

## Match details

| Item | Details |
| --- | --- |
| Match | Pradhan Cup Season 2, Round 1, Match 1 |
| Date | Sunday, 20 December 2026, 1:30 pm |
| Venue | Limbu Busty Second Division Play Ground, Darjeeling |
| Result | Barnesbeg United 4–3 Newar Dhura Lamahas |
| Hat-trick | Chogel Tamang (Barnesbeg United) |
| Man of the Match | Chogel Tamang (Barnesbeg United) |
| Next for the winners | Match 15, Saturday, 6 February 2027, against the winners of Match 4 |

Every Pradhan Cup score, scorer and the full bracket are on the live tournament page: khabardarjeeling.in/sports/pradhan-cup-season-2',
'Sports', 'published', 'Darjeeling', 'Limbu Busty, Darjeeling',
'6a24809f001ecd662d61', 'Adhar limbu', 'Adhar limbu', 'story', '[]', '2026-12-20T18:37:00.000Z', '2026-12-20T18:37:00.000Z');

SELECT slug, title, status, genre, length(content) AS characters FROM articles WHERE id = '530fed18-1b42-4ee5-a5fa-82bc39d65fe4';
