-- migrate:no-transaction
-- Reading by subject (docs/design/data-loading.md section 14): one indexed
-- query per resource of a subject, inside one read-only snapshot. Rule 6:
-- CONCURRENTLY, in a file of its own, written to run again; not declared to
-- Drizzle Kit, which cannot make them so. Every index is partial on NOT gone,
-- as every subject query is. A group's core: group_id. A day or a
-- championship: session_id or competition_id, and a match event or a media
-- note through its parent (match_id, media_id), a media item by its
-- context. Someone's own: personId or player_id. A group's history: its date
-- then key, newest first, byte order (as the mock compares), which also
-- serves group_id alone. The tombstones a read hides by: deleted_at.
-- Undone by: DROP INDEX CONCURRENTLY IF EXISTS of each, in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "players_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "players_by_group" ON "players" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "players_by_person";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "players_by_person" ON "players" ((body #>> '{personId}')) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "invites_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "invites_by_group" ON "invites" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "group_invitations_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "group_invitations_by_group" ON "group_invitations" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "group_invitations_by_player";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "group_invitations_by_player" ON "group_invitations" ("player_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "ties_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "ties_by_group" ON "ties" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "pools_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "pools_by_group" ON "pools" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "series_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "series_by_group" ON "series" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "vouches_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "vouches_by_group" ON "vouches" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "bookings_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "bookings_by_group" ON "bookings" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "open_calls_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "open_calls_by_group" ON "open_calls" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "competitions_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "competitions_by_group" ON "competitions" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "memberships_by_player";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "memberships_by_player" ON "memberships" ("player_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "availabilities_by_player";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "availabilities_by_player" ON "availabilities" ("player_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "photos_by_player";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "photos_by_player" ON "photos" ("player_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "photos_by_person";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "photos_by_person" ON "photos" ((body #>> '{personId}')) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "teams_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "teams_by_session" ON "teams" ("session_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "next_matches_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "next_matches_by_session" ON "next_matches" ("session_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "team_drafts_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "team_drafts_by_session" ON "team_drafts" ("session_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "team_drafts_by_competition";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "team_drafts_by_competition" ON "team_drafts" ("competition_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "tallies_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "tallies_by_session" ON "tallies" ("session_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "polls_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "polls_by_session" ON "polls" ("session_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "matches_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "matches_by_session" ON "matches" ("session_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "matches_by_competition";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "matches_by_competition" ON "matches" ("competition_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "match_events_by_match";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "match_events_by_match" ON "match_events" ("match_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "media_by_session";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "media_by_session" ON "media" ((body #>> '{context,sessionId}')) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "media_by_competition";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "media_by_competition" ON "media" ((body #>> '{context,competitionId}')) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "media_notes_by_media";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "media_notes_by_media" ON "media_notes" ("media_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "media_files_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "media_files_by_group" ON "media_files" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "media_notes_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "media_notes_by_group" ON "media_notes" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "rulings_by_competition";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "rulings_by_competition" ON "rulings" ("competition_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "competition_log_by_competition";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "competition_log_by_competition" ON "competition_log" ("competition_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "notices_seen_by_competition";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "notices_seen_by_competition" ON "notices_seen" ("competition_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "competition_polls_by_competition";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "competition_polls_by_competition" ON "competition_polls" ("competition_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "sessions_history";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "sessions_history" ON "sessions" ("group_id", (COALESCE(body #>> '{startsAt}', '') COLLATE "C") DESC, (key COLLATE "C") DESC) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "ledger_history";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "ledger_history" ON "ledger" ("group_id", (COALESCE(body #>> '{at}', '') COLLATE "C") DESC, (key COLLATE "C") DESC) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "payment_claims_history";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "payment_claims_history" ON "payment_claims" ("group_id", (COALESCE(body #>> '{at}', '') COLLATE "C") DESC, (key COLLATE "C") DESC) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "attachments_history";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "attachments_history" ON "attachments" ("group_id", (COALESCE(body #>> '{at}', '') COLLATE "C") DESC, (key COLLATE "C") DESC) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "attribute_changes_history";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "attribute_changes_history" ON "attribute_changes" ("group_id", (COALESCE(body #>> '{at}', '') COLLATE "C") DESC, (key COLLATE "C") DESC) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "reviews_history";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "reviews_history" ON "reviews" ("group_id", (COALESCE(body #>> '{at}', '') COLLATE "C") DESC, (key COLLATE "C") DESC) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "overrides_history";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "overrides_history" ON "overrides" ("group_id", (COALESCE(body #>> '{at}', '') COLLATE "C") DESC, (key COLLATE "C") DESC) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "media_history";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "media_history" ON "media" ("group_id", (COALESCE(body #>> '{addedAt}', '') COLLATE "C") DESC, (key COLLATE "C") DESC) WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "groups_deleted";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "groups_deleted" ON "groups" ("key") WHERE deleted_at IS NOT NULL;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "sessions_deleted";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "sessions_deleted" ON "sessions" ("key") WHERE deleted_at IS NOT NULL;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "competitions_deleted";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "competitions_deleted" ON "competitions" ("key") WHERE deleted_at IS NOT NULL;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "venues_deleted";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "venues_deleted" ON "venues" ("key") WHERE deleted_at IS NOT NULL;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "team_drafts_deleted";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "team_drafts_deleted" ON "team_drafts" ("key") WHERE deleted_at IS NOT NULL;
