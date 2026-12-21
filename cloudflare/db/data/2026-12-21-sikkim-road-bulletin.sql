-- Sikkim road bulletin of 20 December 2026 (Sikkim Police Control Room, Communications Branch, Gangtok)
-- for the road status page. Adds or refreshes six Sikkim roads, marks JN/RN Road clear on the
-- Nathula entry, and notes NH-10 clear. Safe to run more than once.

INSERT INTO road_status (id, name, status, summary, details, diversion, next_date, source, link_url, active)
VALUES ('road-sk-thangu-gurudongmar', 'Thangu–Gurudongmar (North Sikkim, Mangan district)', 'closed', 'Blocked by snow and black ice, according to the Sikkim Police road bulletin of December 20.',
 'Sikkim Police listed the Thangu–Gurudongmar stretch as blocked because of snow and black ice. On the same day, Lachen–Thangu was open only to 4x4 and snow chain-fitted vehicles, Chungthang–Lachen was clear for light vehicles, and Mangan–Dikchu was clear for all vehicles. The bulletin reported clear weather and a normal Teesta water level.',
 NULL, 'Reopening depends on snow clearance and weather', 'Sikkim Police Control Room, Communications Branch, Gangtok (road bulletin of Dec 20, 2026, as shared by Northeast WebShots)', NULL, 1)
ON CONFLICT(id) DO UPDATE SET name = excluded.name, status = excluded.status, summary = excluded.summary,
 details = excluded.details, diversion = excluded.diversion, next_date = excluded.next_date,
 source = excluded.source, active = 1, updated_at = datetime('now');

INSERT INTO road_status (id, name, status, summary, details, diversion, next_date, source, link_url, active)
VALUES ('road-sk-linzey-pakyong', 'Assam Linzey–Pakyong road (Pakyong district)', 'closed', 'Closed near Bipasana Meditation Centre after a retaining wall collapsed, according to the Sikkim Police road bulletin of December 20.',
 'Sikkim Police reported the Assam Linzey–Pakyong road closed near Bipasana Meditation Centre because a retaining wall had collapsed. It was also listed as closed in the December 18 bulletin. All other roads in Pakyong district were listed as clear.',
 NULL, 'Reopening date not announced', 'Sikkim Police Control Room, Communications Branch, Gangtok (road bulletin of Dec 20, 2026, as shared by Northeast WebShots)', NULL, 1)
ON CONFLICT(id) DO UPDATE SET name = excluded.name, status = excluded.status, summary = excluded.summary,
 details = excluded.details, diversion = excluded.diversion, next_date = excluded.next_date,
 source = excluded.source, active = 1, updated_at = datetime('now');

INSERT INTO road_status (id, name, status, summary, details, diversion, next_date, source, link_url, active)
VALUES ('road-sk-ravangla-yangang', 'Ravangla–Yangang road (Namchi district)', 'closed', 'Blocked at Gogunay, according to the Sikkim Police road bulletin of December 20.',
 'Sikkim Police listed the Ravangla–Yangang road as blocked at Gogunay, as it was in the December 18 bulletin. The bulletin did not give a reason or a diversion.',
 NULL, 'Reopening date not announced', 'Sikkim Police Control Room, Communications Branch, Gangtok (road bulletin of Dec 20, 2026, as shared by Northeast WebShots)', NULL, 1)
ON CONFLICT(id) DO UPDATE SET name = excluded.name, status = excluded.status, summary = excluded.summary,
 details = excluded.details, diversion = excluded.diversion, next_date = excluded.next_date,
 source = excluded.source, active = 1, updated_at = datetime('now');

INSERT INTO road_status (id, name, status, summary, details, diversion, next_date, source, link_url, active)
VALUES ('road-sk-lachen-thangu', 'Lachen–Thangu (North Sikkim, Mangan district)', 'restricted', 'Open only for 4x4 and snow chain-fitted vehicles, according to the Sikkim Police road bulletin of December 20.',
 'Sikkim Police said Lachen–Thangu was open only for 4x4 vehicles and vehicles fitted with snow chains. Chungthang–Lachen, the road up to Lachen, was clear for light vehicles, and Mangan–Dikchu was clear for all types of vehicles. Thangu–Gurudongmar, beyond Thangu, was blocked.',
 NULL, NULL, 'Sikkim Police Control Room, Communications Branch, Gangtok (road bulletin of Dec 20, 2026, as shared by Northeast WebShots)', NULL, 1)
ON CONFLICT(id) DO UPDATE SET name = excluded.name, status = excluded.status, summary = excluded.summary,
 details = excluded.details, diversion = excluded.diversion, next_date = excluded.next_date,
 source = excluded.source, active = 1, updated_at = datetime('now');

INSERT INTO road_status (id, name, status, summary, details, diversion, next_date, source, link_url, active)
VALUES ('road-sk-lachung-zeropoint', 'Lachung–Yumthang–Zero Point (North Sikkim, Mangan district)', 'restricted', 'Open for one-way traffic up to Yumesamdong (Zero Point), according to the Sikkim Police road bulletin of December 20.',
 'On December 18 Sikkim Police listed Lachung–Yumthang as blocked from Yakshey and Yumthang–Zero Point as blocked by continuous snowfall. By December 20, Lachung–Yumthang was clear for one-way traffic, and Yumthang–Zero Point was clear up to Yumesamdong (Zero Point), also for one-way traffic.',
 NULL, NULL, 'Sikkim Police Control Room, Communications Branch, Gangtok (road bulletin of Dec 20, 2026, as shared by Northeast WebShots)', NULL, 1)
ON CONFLICT(id) DO UPDATE SET name = excluded.name, status = excluded.status, summary = excluded.summary,
 details = excluded.details, diversion = excluded.diversion, next_date = excluded.next_date,
 source = excluded.source, active = 1, updated_at = datetime('now');

INSERT INTO road_status (id, name, status, summary, details, diversion, next_date, source, link_url, active)
VALUES ('road-sk-phongla-bermoik', 'Phongla–Bermoik road (Namchi district)', 'restricted', 'Clear for light motor vehicles (LMV) only, according to the Sikkim Police road bulletin of December 20.',
 'Sikkim Police listed the Phongla–Bermoik road as clear for light motor vehicles only.',
 NULL, NULL, 'Sikkim Police Control Room, Communications Branch, Gangtok (road bulletin of Dec 20, 2026, as shared by Northeast WebShots)', NULL, 1)
ON CONFLICT(id) DO UPDATE SET name = excluded.name, status = excluded.status, summary = excluded.summary,
 details = excluded.details, diversion = excluded.diversion, next_date = excluded.next_date,
 source = excluded.source, active = 1, updated_at = datetime('now');

UPDATE road_status SET status = 'open',
 summary = 'JN Road and RN Road were listed as clear by Sikkim Police on December 20. Check with your tour operator whether Tsomgo and Nathula permits have resumed.',
 details = 'Update, December 20: Sikkim Police''s road bulletin listed JN Road and RN Road as clear, and all roads in Gangtok district as clear or jeepable. The bulletin does not say whether Tsomgo and Nathula tourist permits have resumed. Earlier: ' || details,
 diversion = NULL,
 next_date = 'Entry fees for tourist vehicles take effect January 1, 2027',
 source = source || '; Sikkim Police road bulletin (Dec 20, 2026)',
 updated_at = datetime('now')
WHERE id = 'd7101cca-cf3e-4b29-a1df-e25c2609aa72' AND instr(details, 'Update, December 20:') = 0;

UPDATE road_status SET details = details || ' Sikkim Police''s road bulletin of December 20 listed NH-10 as clear.',
 source = source || '; Sikkim Police road bulletin (Dec 20, 2026)', updated_at = datetime('now')
WHERE id = 'road-nh10' AND instr(details, 'bulletin of December 20 listed NH-10') = 0;

SELECT name, status FROM road_status WHERE active = 1 ORDER BY CASE status WHEN 'closed' THEN 0 WHEN 'restricted' THEN 1 WHEN 'open' THEN 2 ELSE 3 END, updated_at DESC;
