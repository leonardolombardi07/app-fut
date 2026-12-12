-- Person and Player P3e (docs/design/person-player.md, section 6.3): the
-- contract half of the membership tables (docs/backend.md, rule 1). A member's
-- standing is their Player's since P2; nothing has read or written either table
-- since P3d, and the releases after it (20b, the log of links) do not declare them, so
-- it runs on the database as it is after this file. They wait one release past
-- P3d because P3c, P3d's own rollback target, still loads them.
-- Undone by: restore (rule 5): the rows are lost, and P3c, the last build that
-- read them, is no longer a rollback target once P3e ships.
-- squawk-ignore ban-drop-table
DROP TABLE "memberships";--> statement-breakpoint
-- squawk-ignore ban-drop-table
DROP TABLE "removed_memberships";
