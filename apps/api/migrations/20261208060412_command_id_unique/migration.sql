-- migrate:no-transaction
-- A command id is applied once, in the database (docs/backend.md, "Typed
-- store"): two instances that both took an id for new cannot both log it.
-- Rule 6: CONCURRENTLY, in a file of its own, written to run again.
-- Undone by: DROP INDEX CONCURRENTLY IF EXISTS "store_commands_command_id".
DROP INDEX CONCURRENTLY IF EXISTS "store_commands_command_id";
--> statement-breakpoint
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "store_commands_command_id" ON "store_commands" ("command_id");
