-- migrate:no-transaction
-- C30.15 write release: a post that someone is free names its Person as
-- `personId` in its body, so `player_id` (generated from `playerId`) is empty
-- on every post this release writes. A person's own subject finds their posts
-- by `(body #>> '{personId}') = $1 OR player_id = $1` (`subjects.ts`); this
-- indexes the first arm as `availabilities_by_player` indexes the second.
-- Rule 6: CONCURRENTLY, in a file of its own, written to run again, partial
-- on NOT gone as every subject query is. No column is added, so the table is
-- not rewritten.
-- Undone by: DROP INDEX CONCURRENTLY IF EXISTS "availabilities_by_person", in
-- a later file; the release before never reads it.
DROP INDEX CONCURRENTLY IF EXISTS "availabilities_by_person";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "availabilities_by_person" ON "availabilities" ((body #>> '{personId}')) WHERE NOT gone;
