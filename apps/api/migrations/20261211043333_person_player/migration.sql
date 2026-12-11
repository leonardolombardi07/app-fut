-- Person and Player, P1 (backlog C24.14; docs/design/person-player.md, section 6):
-- the tables learn the new shape, nothing writes it yet. Only adds (rule 1):
-- a new empty table, a nullable column, and a players scope check that accepts
-- every row the old one did and also a Player of P2's shape (one that says its
-- group). The check is added NOT VALID and validated in the next file, under a
-- lock that lets reads and writes go on. It is dropped and added in one
-- statement: never a moment without one (hence the ignore comment below:
-- ban-drop-constraint assumes the guarantee goes).
-- Undone by: nothing to undo for the release before (it ignores all of it); a
-- wrong check is replaced by a later migration; else restore.
CREATE TABLE "people" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"code" text GENERATED ALWAYS AS (body #>> '{code}') STORED,
	CONSTRAINT "people_scope_check" CHECK (scope IS NOT DISTINCT FROM ('p:' || key))
);
--> statement-breakpoint
ALTER TABLE "auth_user" ADD COLUMN "person_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "people_code" ON "people" (code) WHERE NOT gone AND code IS NOT NULL;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "players" DROP CONSTRAINT "players_scope_check", ADD CONSTRAINT "players_scope_check" CHECK (scope IS NOT DISTINCT FROM (COALESCE('g:' || (body #>> '{groupId}'), 'p:' || key))) NOT VALID;
