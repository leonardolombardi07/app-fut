-- migrate:no-transaction
-- Reading the log of links by subject (data-loading.md section 14): a
-- group's core by group_id, someone's own by person_id. Rule 6: CONCURRENTLY,
-- in a file of its own, written to run again, partial on NOT gone as every
-- subject query is. The table is new, so each takes no time.
-- Undone by: DROP INDEX CONCURRENTLY IF EXISTS of each, in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "player_links_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "player_links_by_group" ON "player_links" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "player_links_by_person";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "player_links_by_person" ON "player_links" ("person_id") WHERE NOT gone;
