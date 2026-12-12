-- migrate:no-transaction
-- Person and Player P3c (docs/design/person-player.md, section 6.3): no build
-- reads `auth_user.player_id` since P3b, and P3c stops writing it. An account
-- that gives its Person up (a rebind) keeps a stale value there, so the unique
-- index would refuse P3b, the release before, when it writes the column for
-- the account that takes that Person. One account per Person stays, by
-- `auth_user_person`. Rule 6: CONCURRENTLY, in a file of its own, written to
-- run again. P3d drops the column.
-- Undone by: CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "auth_user_player" ON "auth_user" ("player_id"), in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "auth_user_player";
