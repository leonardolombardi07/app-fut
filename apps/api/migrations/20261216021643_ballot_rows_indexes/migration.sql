-- migrate:no-transaction
-- Reading ballot rows (C30.11): a day's by session_id and a championship's by
-- competition_id (data-loading.md section 14), and a poll's by poll_id, the
-- fold of `ballotsOf`. Rule 6: CONCURRENTLY, in a file of its own, written to
-- run again, partial on NOT gone as every subject query is. The table is new,
-- so each takes no time.
-- Undone by: DROP INDEX CONCURRENTLY IF EXISTS of each, in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "ballots_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "ballots_by_session" ON "ballots" ("session_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "ballots_by_competition";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "ballots_by_competition" ON "ballots" ("competition_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "ballots_by_poll";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "ballots_by_poll" ON "ballots" ("poll_id") WHERE NOT gone;
