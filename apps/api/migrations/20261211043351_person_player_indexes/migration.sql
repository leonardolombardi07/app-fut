-- migrate:no-transaction
-- Person and Player, P1 (docs/design/person-player.md): what the database
-- enforces of the new shape, on tables that already hold rows. Rule 6:
-- CONCURRENTLY, in a file of its own, written to run again; not declared to
-- Drizzle Kit (as store_commands_command_id), which cannot make them so.
-- One account per Person: a second account cannot be the same Person.
-- One Player per group and Person: a Person is seen once by each group.
-- Undone by: DROP INDEX CONCURRENTLY IF EXISTS of each, in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "auth_user_person";
--> statement-breakpoint
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "auth_user_person" ON "auth_user" ("person_id");
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "players_person_once";
--> statement-breakpoint
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "players_person_once" ON "players" ((body #>> '{groupId}'), (body #>> '{personId}')) WHERE NOT gone AND (body #>> '{personId}') IS NOT NULL;
