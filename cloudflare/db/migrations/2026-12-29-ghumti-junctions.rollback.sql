-- Undo 2026-12-29-ghumti-junctions.sql.
DROP INDEX IF EXISTS ghumti_reports_junction;
ALTER TABLE ghumti_reports DROP COLUMN traffic;
ALTER TABLE ghumti_reports DROP COLUMN junction;
