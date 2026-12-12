-- migrate:no-transaction
-- The open calls that accepted a Player, by that Player (C22.8 step 9a, owner
-- decision 5 of 2026-12-13; docs/design/notes/w25-handlers-move.md, "What
-- else reads the cache"). The reader the poll and `/signals` read in one
-- statement (`readerRows` in `subjects.ts`) asks for the calls that hired
-- any of a person's selves; without this it reads every open call. The
-- expression is the one the statement asks with: the accepted applicants'
-- ids as a JSON array, matched by `?|`. Players by Person already has
-- `players_by_person` (`subject_indexes`). Rule 6: CONCURRENTLY, in a file of
-- its own, written to run again; not declared to Drizzle Kit, which cannot
-- make it so. Undone by: DROP INDEX CONCURRENTLY IF EXISTS, in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "open_calls_by_accepted";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "open_calls_by_accepted" ON "open_calls" USING gin ((jsonb_path_query_array(body, '$.applications[*] ? (@.status == "accepted").playerId'))) WHERE NOT gone;
