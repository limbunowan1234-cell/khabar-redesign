-- Road Pulse on /ghumti (merged in from Darjeeling Pulse): a one-tap
-- traffic report names a junction (lib/ghumtiPulse.ts JUNCTIONS) and a
-- traffic level. Both are NULL on detailed reports and on reports from the
-- Android app, which keep working unchanged.
ALTER TABLE ghumti_reports ADD COLUMN junction TEXT;
ALTER TABLE ghumti_reports ADD COLUMN traffic TEXT;   -- clear | slow | jam | blocked
CREATE INDEX ghumti_reports_junction ON ghumti_reports (junction, created_at);
