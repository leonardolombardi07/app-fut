-- migrate:no-transaction
-- The probes' indexes (C22.8 part 2, decision 17; docs/design/notes/w25-handlers-move.md,
-- section 8, "Decision 17: the probes measured"). Each serves a question a
-- frequent command asks about every group, which the scoped runner answers
-- with a query instead of the instance's copy: an address is free (by an id,
-- case aside, or a former address; the address itself has `sessions_slug` and
-- `competitions_slug`), a membership held on its Player, one person's answers
-- across groups (an outsider's network card), the bookings a day holds.
-- Measured on PGlite at ten and a hundred times today's data. Rule 6:
-- CONCURRENTLY, in a file of its own, written to run again; not declared to
-- Drizzle Kit, which cannot make it so. Undone by: DROP INDEX CONCURRENTLY
-- IF EXISTS each, in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "sessions_by_lower_id";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "sessions_by_lower_id" ON "sessions" (lower("key")) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "competitions_by_lower_id";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "competitions_by_lower_id" ON "competitions" (lower("key")) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "sessions_by_former_address";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "sessions_by_former_address" ON "sessions" USING gin ((body -> 'formerSlugs') jsonb_path_ops) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "competitions_by_former_address";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "competitions_by_former_address" ON "competitions" USING gin ((body -> 'formerSlugs') jsonb_path_ops) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "players_by_membership";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "players_by_membership" ON "players" ((body ->> 'membershipId')) WHERE NOT gone AND (body ->> 'membershipId') IS NOT NULL;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "attendances_by_player";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "attendances_by_player" ON "attendances" ("player_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "bookings_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "bookings_by_session" ON "bookings" ((body #>> '{purpose,sessionId}')) WHERE NOT gone;
