-- Applications as rows (C30.12, learn release): a call that keeps its
-- applications as rows stores one per person on it here, apart from the
-- call, in the call's group. Only adds a table: no build before this one
-- reads or writes it, and this build writes an application row only for a
-- call that already keeps them as rows (none, until the release that raises
-- rowShape.writes to 17 makes them). Rolling the API back leaves the table
-- untouched until it moves forward again.
--
-- Undone by: a later migration dropping the table (nothing else refers to it).
--
-- The keys are by hand, like 20261216021624_ballot_rows: Drizzle Kit
-- declares no deferrable key. NOT VALID only skips rows already there (none,
-- the table is new); every row written is checked at commit.
CREATE TABLE "call_applications" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"call_id" text GENERATED ALWAYS AS (body #>> '{callId}') STORED,
	"applicant_id" text GENERATED ALWAYS AS (body #>> '{applicantId}') STORED,
	"status" text GENERATED ALWAYS AS (body #>> '{status}') STORED,
	CONSTRAINT "call_applications_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
ALTER TABLE "call_applications" ADD CONSTRAINT "call_applications_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "groups" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "call_applications" ADD CONSTRAINT "call_applications_call_id_fk" FOREIGN KEY ("call_id") REFERENCES "open_calls" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
