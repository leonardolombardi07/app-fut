-- Hand-written: the checks added NOT VALID by earlier files, validated apart,
-- under a lock that lets reads and writes go on (docs/backend.md, "Migrations
-- and rollback"). A row that breaks one fails this file and nothing else.
ALTER TABLE "store_meta" VALIDATE CONSTRAINT "store_meta_engine_check";
--> statement-breakpoint
ALTER TABLE "competition_log" VALIDATE CONSTRAINT "competition_log_scope_check";
--> statement-breakpoint
ALTER TABLE "competition_polls" VALIDATE CONSTRAINT "competition_polls_scope_check";
--> statement-breakpoint
ALTER TABLE "competitions" VALIDATE CONSTRAINT "competitions_scope_check";
--> statement-breakpoint
ALTER TABLE "match_events" VALIDATE CONSTRAINT "match_events_scope_check";
--> statement-breakpoint
ALTER TABLE "matches" VALIDATE CONSTRAINT "matches_scope_check";
--> statement-breakpoint
ALTER TABLE "notices_seen" VALIDATE CONSTRAINT "notices_seen_scope_check";
--> statement-breakpoint
ALTER TABLE "rulings" VALIDATE CONSTRAINT "rulings_scope_check";
--> statement-breakpoint
ALTER TABLE "series" VALIDATE CONSTRAINT "series_scope_check";
--> statement-breakpoint
ALTER TABLE "team_drafts" VALIDATE CONSTRAINT "team_drafts_scope_check";
