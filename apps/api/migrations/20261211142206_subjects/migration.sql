-- Reading by subject, stage B (backlog C22.3; docs/design/data-loading.md,
-- sections 4 and 14; docs/backend.md, "Reading by subject"). Only adds
-- (rule 1): two new empty tables, the subjects' versions and their log, and
-- two store_meta columns with constant defaults (no rewrite). The previous
-- build ignores all of it; the next write raises the floor past what it
-- missed, so there is no backfill. The index on the log is made with the
-- table, still empty.
-- Undone by: nothing to undo for the release before (it ignores all of it);
-- dropped by a later migration if reading by subject is ever abandoned.
CREATE TABLE "subject_changes" (
	"subject" text,
	"seq" bigint,
	"resource" text,
	"key" text,
	"gone" boolean NOT NULL,
	CONSTRAINT "subject_changes_pkey" PRIMARY KEY("subject","seq","resource","key")
);
--> statement-breakpoint
CREATE TABLE "subject_heads" (
	"subject" text PRIMARY KEY,
	"version" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "subjects_floor" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "subjects_seq" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "subject_changes_seq" ON "subject_changes" ("seq");