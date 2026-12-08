CREATE TABLE "attachments" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "attachments_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "attendances" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"session_id" text GENERATED ALWAYS AS (body #>> '{sessionId}') STORED,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "attendances_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "attribute_changes" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"membership_id" text GENERATED ALWAYS AS (body #>> '{membershipId}') STORED,
	CONSTRAINT "attribute_changes_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "availabilities" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "availabilities_scope_check" CHECK (scope IS NOT DISTINCT FROM ('p:' || player_id))
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"venue_id" text GENERATED ALWAYS AS (body #>> '{venueId}') STORED,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "bookings_scope_check" CHECK (scope IS NOT DISTINCT FROM ('v:' || venue_id))
);
--> statement-breakpoint
CREATE TABLE "clubs" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	CONSTRAINT "clubs_scope_check" CHECK (scope IS NOT DISTINCT FROM ('c:' || key))
);
--> statement-breakpoint
CREATE TABLE "competition_log" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"competition_id" text GENERATED ALWAYS AS (body #>> '{competitionId}') STORED,
	CONSTRAINT "competition_log_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "competition_polls" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"competition_id" text GENERATED ALWAYS AS (body #>> '{competitionId}') STORED,
	CONSTRAINT "competition_polls_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "competitions" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"slug" text GENERATED ALWAYS AS (body #>> '{slug}') STORED,
	"deleted_by" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "competitions_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id)),
	CONSTRAINT "competitions_tombstone_check" CHECK ((deleted_by IS NULL) = (deleted_at IS NULL))
);
--> statement-breakpoint
CREATE TABLE "group_invitations" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "group_invitations_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "groups" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{id}') STORED,
	"deleted_by" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "groups_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id)),
	CONSTRAINT "groups_tombstone_check" CHECK ((deleted_by IS NULL) = (deleted_at IS NULL))
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "invites_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "ledger" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"kind" text GENERATED ALWAYS AS (body #>> '{kind}') STORED,
	"amount" bigint GENERATED ALWAYS AS ((body #>> '{amount}')::bigint) STORED,
	CONSTRAINT "ledger_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id)),
	CONSTRAINT "ledger_amount_positive" CHECK (amount IS NULL OR amount > 0),
	CONSTRAINT "ledger_amount_unless_reversal" CHECK ((kind = 'reversal') = (amount IS NULL))
);
--> statement-breakpoint
CREATE TABLE "match_events" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"match_id" text GENERATED ALWAYS AS (body #>> '{matchId}') STORED,
	CONSTRAINT "match_events_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"session_id" text GENERATED ALWAYS AS (body #>> '{context,sessionId}') STORED,
	"competition_id" text GENERATED ALWAYS AS (body #>> '{context,competitionId}') STORED,
	CONSTRAINT "matches_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id)),
	CONSTRAINT "matches_one_context" CHECK ((session_id IS NULL) <> (competition_id IS NULL))
);
--> statement-breakpoint
CREATE TABLE "media" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "media_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "media_files" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{owner,groupId}') STORED,
	"venue_id" text GENERATED ALWAYS AS (body #>> '{owner,venueId}') STORED,
	CONSTRAINT "media_files_scope_check" CHECK (scope IS NOT DISTINCT FROM (COALESCE('g:' || group_id, 'v:' || venue_id)))
);
--> statement-breakpoint
CREATE TABLE "media_notes" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"media_id" text GENERATED ALWAYS AS (body #>> '{mediaId}') STORED,
	CONSTRAINT "media_notes_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "memberships_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "next_matches" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"session_id" text GENERATED ALWAYS AS (body #>> '{sessionId}') STORED,
	CONSTRAINT "next_matches_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "notices_seen" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"competition_id" text GENERATED ALWAYS AS (body #>> '{competitionId}') STORED,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "notices_seen_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "open_calls" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "open_calls_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "overrides" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "overrides_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "photos_scope_check" CHECK (scope IS NOT DISTINCT FROM ('p:' || player_id))
);
--> statement-breakpoint
CREATE TABLE "players" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"code" text GENERATED ALWAYS AS (body #>> '{code}') STORED,
	CONSTRAINT "players_scope_check" CHECK (scope IS NOT DISTINCT FROM ('p:' || key))
);
--> statement-breakpoint
CREATE TABLE "polls" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"session_id" text GENERATED ALWAYS AS (body #>> '{sessionId}') STORED,
	CONSTRAINT "polls_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "pools" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "pools_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "processed_commands" (
	"command_id" text PRIMARY KEY,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "removed_memberships" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "reviews_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "rulings" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"competition_id" text GENERATED ALWAYS AS (body #>> '{competitionId}') STORED,
	CONSTRAINT "rulings_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "series" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "series_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"slug" text GENERATED ALWAYS AS (body #>> '{slug}') STORED,
	"deleted_by" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "sessions_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id)),
	CONSTRAINT "sessions_tombstone_check" CHECK ((deleted_by IS NULL) = (deleted_at IS NULL))
);
--> statement-breakpoint
CREATE TABLE "tallies" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"session_id" text GENERATED ALWAYS AS (body #>> '{sessionId}') STORED,
	CONSTRAINT "tallies_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "team_drafts" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"session_id" text GENERATED ALWAYS AS (body #>> '{context,sessionId}') STORED,
	"competition_id" text GENERATED ALWAYS AS (body #>> '{context,competitionId}') STORED,
	"deleted_by" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "team_drafts_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id)),
	CONSTRAINT "team_drafts_tombstone_check" CHECK ((deleted_by IS NULL) = (deleted_at IS NULL))
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"session_id" text GENERATED ALWAYS AS (body #>> '{sessionId}') STORED,
	CONSTRAINT "teams_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "ties" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	CONSTRAINT "ties_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
CREATE TABLE "venue_changes" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"venue_id" text GENERATED ALWAYS AS (body #>> '{venueId}') STORED,
	CONSTRAINT "venue_changes_scope_check" CHECK (scope IS NOT DISTINCT FROM ('v:' || venue_id))
);
--> statement-breakpoint
CREATE TABLE "venue_media" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"venue_id" text GENERATED ALWAYS AS (body #>> '{venueId}') STORED,
	CONSTRAINT "venue_media_scope_check" CHECK (scope IS NOT DISTINCT FROM ('v:' || venue_id))
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"deleted_by" text,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "venues_scope_check" CHECK (scope IS NOT DISTINCT FROM ('v:' || key)),
	CONSTRAINT "venues_tombstone_check" CHECK ((deleted_by IS NULL) = (deleted_at IS NULL))
);
--> statement-breakpoint
CREATE TABLE "vouches" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "vouches_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
ALTER TABLE "store_changes" ADD COLUMN "keys" text;--> statement-breakpoint
ALTER TABLE "store_changes" ADD COLUMN "scopes" text[];--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "engine" text DEFAULT 'rows' NOT NULL;--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "typed_seq" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "rows_current" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "attendances_answer_once" ON "attendances" (session_id,player_id) WHERE NOT gone;--> statement-breakpoint
CREATE UNIQUE INDEX "competitions_slug" ON "competitions" (slug) WHERE NOT gone AND slug IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_person_once" ON "memberships" (group_id,player_id) WHERE NOT gone;--> statement-breakpoint
CREATE UNIQUE INDEX "players_code" ON "players" (code) WHERE NOT gone AND code IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_slug" ON "sessions" (slug) WHERE NOT gone AND slug IS NOT NULL;--> statement-breakpoint
ALTER TABLE "store_meta" ADD CONSTRAINT "store_meta_engine_check" CHECK ("engine" IN ('rows', 'typed')) NOT VALID;