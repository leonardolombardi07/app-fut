-- Hand-written. Person and Player P3b (docs/design/person-player.md, section
-- 6.3): every account that acts names its Person, so the API reads
-- `auth_user.person_id` alone. Before P3a a sign-up wrote `player_id` only;
-- the actor was COALESCE(person_id, player_id), so the value set here is the
-- one already read: nobody's actor changes. Runs before P3b is deployed,
-- while P3a, which writes both, still serves. Skips an account whose
-- `player_id` another account holds as its Person (the unique
-- `auth_user_person` would refuse it); a read-only count before the release
-- finds none.
-- Undone by: nothing to undo (P3a reads either column; the values are the ones it read).
UPDATE "auth_user" AS u SET "person_id" = u."player_id"
WHERE u."person_id" IS NULL
  AND u."player_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "auth_user" AS o WHERE o."person_id" = u."player_id");
