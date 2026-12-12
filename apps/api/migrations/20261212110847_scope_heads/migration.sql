-- The scopes' heads (C22.8 part 2, step 4; docs/design/notes/w25-handlers-move.md,
-- section 8). Only adds (rule 1): one new empty table, each stored scope's
-- last write, and two store_meta columns with constant defaults (no
-- rewrite). The previous build ignores all of it; the next write raises
-- scopes_floor past what it missed, so there is no backfill. Nothing reads it
-- yet: the scoped runner will.
-- Undone by: nothing to undo for the release before (it ignores all of it);
-- dropped by a later migration if the scoped runner is ever abandoned.
CREATE TABLE "scope_heads" (
	"scope" text PRIMARY KEY,
	"seq" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "scopes_floor" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "scopes_seq" bigint DEFAULT 0 NOT NULL;