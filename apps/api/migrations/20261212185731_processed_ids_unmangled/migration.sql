-- Applied command ids, stored as they are asked for (C22.8, owner decision 4
-- of 2026-12-13: an id is remembered for ever, and read by key). Until the
-- release before this one, `pgArray` built array literals with
-- JSON.stringify, whose escape for the U+001F that joins a caller and their
-- command id (`processedKey` in @repo/mocks) Postgres read as a plain `u`:
-- every caller's id was stored as `<actor>u001f<command id>`. Since that
-- release a lookup asks both forms (`storedForms`), so this is cleanup: each
-- stored id whose part before the first `u001f` is a known actor (a Player or
-- a Person, removed ones included) becomes the key it stands for, keeping its
-- time. Only that first `u001f` is turned back: a command id is any text.
-- Written to run again: the insert skips a key already there, and the delete
-- finds nothing the second time. Undone by: restore (both forms are read).
INSERT INTO "processed_commands" ("command_id", "at")
SELECT split_part("command_id", 'u001f', 1) || chr(31) || substr("command_id", length(split_part("command_id", 'u001f', 1)) + 6), "at"
FROM "processed_commands"
WHERE "command_id" LIKE '%u001f%'
  AND split_part("command_id", 'u001f', 1) IN (SELECT "key" FROM "players" UNION SELECT "key" FROM "people")
ON CONFLICT ("command_id") DO NOTHING;
--> statement-breakpoint
DELETE FROM "processed_commands"
WHERE "command_id" LIKE '%u001f%'
  AND split_part("command_id", 'u001f', 1) IN (SELECT "key" FROM "players" UNION SELECT "key" FROM "people");
