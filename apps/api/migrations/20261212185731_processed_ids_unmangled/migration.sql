-- Applied command ids, stored as they are asked for (C22.8, owner decision 4
-- of 2026-12-13: an id is remembered for ever, and read by key). Until the
-- release before this one, `pgArray` built array literals with
-- JSON.stringify, whose escape for the U+001F that joins a caller and their
-- command id (`processedKey` in @repo/mocks) Postgres read as a plain `u`:
-- every caller's id was stored as `<actor>u001f<command id>`. A lookup by the
-- real key never found them, so a resent command ran its handler again and
-- was stopped only by this table's key (retried, then a server error), not
-- acknowledged. This turns each stored id back into the key it stands for,
-- keeping its time. No real id holds `u001f`: actor ids are entity ids and
-- command ids are UUIDs. It runs after the release that stores ids whole, so
-- no mangled id is written after it. Written to run again: the insert skips
-- a key already there, and the delete finds nothing the second time.
-- Undone by: restore (the mangled form is never read again).
INSERT INTO "processed_commands" ("command_id", "at")
SELECT replace("command_id", 'u001f', chr(31)), "at" FROM "processed_commands"
WHERE "command_id" LIKE '%u001f%'
ON CONFLICT ("command_id") DO NOTHING;
--> statement-breakpoint
DELETE FROM "processed_commands" WHERE "command_id" LIKE '%u001f%';
