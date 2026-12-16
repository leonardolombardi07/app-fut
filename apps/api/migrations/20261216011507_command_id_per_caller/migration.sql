-- migrate:no-transaction
-- A command id is its caller's (C26.2; the money and trust suite, "keeps a
-- command id its caller's"): another caller's same id is a command of its own.
-- The log keeps each caller's id once, so two instances that both took one
-- caller's id for new still cannot both log it. A link guest has no actor:
-- such an id is kept once, as the rules key it by the bare id; an expression
-- rather than NULLS NOT DISTINCT, which needs Postgres 15.
-- The old index on the id alone goes in a later release, once this one exists (rule 1).
-- Rule 6: CONCURRENTLY, in a file of its own, written to run again; not
-- declared to Drizzle Kit, which cannot make it so.
-- Undone by: DROP INDEX CONCURRENTLY IF EXISTS "store_commands_actor_command_id",
-- in a later file, after the old index is made again.
DROP INDEX CONCURRENTLY IF EXISTS "store_commands_actor_command_id";
--> statement-breakpoint
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "store_commands_actor_command_id" ON "store_commands" ((COALESCE("actor", '')), "command_id");
