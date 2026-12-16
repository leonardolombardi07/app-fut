-- Hand-written: the availabilities scope check the previous file added NOT
-- VALID, validated apart under a lock that lets reads and writes go on (as
-- 20261211043348_validate_person_player_check). Every row already meets it:
-- each stored row says `playerId`, which the check reads when `personId` is absent.
-- Undone by: nothing to undo (a validation changes no row).
ALTER TABLE "availabilities" VALIDATE CONSTRAINT "availabilities_scope_check";
