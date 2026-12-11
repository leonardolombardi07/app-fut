-- migrate:no-transaction
-- The poll by subject (docs/design/data-loading.md sections 7 and 17): the
-- change feed answers the subjects whose version moved after the device's
-- cursor, read from subject_heads by version. Rule 6: CONCURRENTLY, in a file
-- of its own, written to run again; not declared to Drizzle Kit, which cannot
-- make it so. Undone by: DROP INDEX CONCURRENTLY IF EXISTS
-- "subject_heads_by_version", in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "subject_heads_by_version";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "subject_heads_by_version" ON "subject_heads" ("version");
