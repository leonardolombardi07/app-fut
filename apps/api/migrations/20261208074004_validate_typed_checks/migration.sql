-- Hand-written: the checks and foreign keys added NOT VALID by earlier files,
-- validated apart, under locks that let reads and writes go on (docs/backend.md,
-- "Migrations and rollback"). A row that breaks one fails this file and nothing
-- else. Every row written since they were added was already checked: this
-- checks the rows that were there before (none, on a store never moved).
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
--> statement-breakpoint
ALTER TABLE "memberships" VALIDATE CONSTRAINT "memberships_group_id_fk";
--> statement-breakpoint
ALTER TABLE "memberships" VALIDATE CONSTRAINT "memberships_player_id_fk";
--> statement-breakpoint
ALTER TABLE "sessions" VALIDATE CONSTRAINT "sessions_group_id_fk";
--> statement-breakpoint
ALTER TABLE "competitions" VALIDATE CONSTRAINT "competitions_group_id_fk";
--> statement-breakpoint
ALTER TABLE "attendances" VALIDATE CONSTRAINT "attendances_session_id_fk";
--> statement-breakpoint
ALTER TABLE "attendances" VALIDATE CONSTRAINT "attendances_player_id_fk";
--> statement-breakpoint
ALTER TABLE "teams" VALIDATE CONSTRAINT "teams_session_id_fk";
--> statement-breakpoint
ALTER TABLE "tallies" VALIDATE CONSTRAINT "tallies_session_id_fk";
--> statement-breakpoint
ALTER TABLE "matches" VALIDATE CONSTRAINT "matches_session_id_fk";
--> statement-breakpoint
ALTER TABLE "matches" VALIDATE CONSTRAINT "matches_competition_id_fk";
--> statement-breakpoint
ALTER TABLE "match_events" VALIDATE CONSTRAINT "match_events_match_id_fk";
--> statement-breakpoint
ALTER TABLE "rulings" VALIDATE CONSTRAINT "rulings_competition_id_fk";
--> statement-breakpoint
ALTER TABLE "competition_log" VALIDATE CONSTRAINT "competition_log_competition_id_fk";
--> statement-breakpoint
ALTER TABLE "ledger" VALIDATE CONSTRAINT "ledger_group_id_fk";
--> statement-breakpoint
ALTER TABLE "media_notes" VALIDATE CONSTRAINT "media_notes_media_id_fk";
--> statement-breakpoint
ALTER TABLE "venue_changes" VALIDATE CONSTRAINT "venue_changes_venue_id_fk";
--> statement-breakpoint
ALTER TABLE "bookings" VALIDATE CONSTRAINT "bookings_venue_id_fk";
--> statement-breakpoint
ALTER TABLE "attribute_changes" VALIDATE CONSTRAINT "attribute_changes_group_id_fk";
