-- Ballots as rows (C30.11, learn release): a poll that keeps its ballots as
-- rows stores one per voter here, apart from the poll, placed by its day or
-- championship as a match is. Only adds a table: no build before this one
-- reads or writes it, and this build writes a ballot row only for a poll that
-- already keeps its ballots as rows (none, until the release that raises
-- rowShape.writes to 16 makes them). Rolling the API back leaves the table
-- untouched until it moves forward again.
--
-- Undone by: a later migration dropping the table (nothing else refers to it).
--
-- The keys are by hand, like 20261208060405_typed_store_keys: Drizzle Kit
-- declares no deferrable key. NOT VALID only skips rows already there (none,
-- the table is new); every row written is checked at commit.
CREATE TABLE "ballots" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text,
	"session_id" text GENERATED ALWAYS AS (body #>> '{context,sessionId}') STORED,
	"competition_id" text GENERATED ALWAYS AS (body #>> '{context,competitionId}') STORED,
	"poll_id" text GENERATED ALWAYS AS (body #>> '{pollId}') STORED,
	CONSTRAINT "ballots_scope_check" CHECK (scope IS NOT DISTINCT FROM (COALESCE('g:' || group_id, 'k:' || competition_id)))
);
--> statement-breakpoint
ALTER TABLE "ballots" ADD CONSTRAINT "ballots_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "sessions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "ballots" ADD CONSTRAINT "ballots_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "competitions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
