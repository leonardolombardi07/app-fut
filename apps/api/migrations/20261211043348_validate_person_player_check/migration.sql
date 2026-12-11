-- Hand-written: the players scope check the previous file added NOT VALID,
-- validated apart under a lock that lets reads and writes go on (as
-- 20261208074004_validate_typed_checks). Every row there already meets it: it
-- accepts every row the check it replaced did.
-- Undone by: nothing to undo (a validation changes no row).
ALTER TABLE "players" VALIDATE CONSTRAINT "players_scope_check";
