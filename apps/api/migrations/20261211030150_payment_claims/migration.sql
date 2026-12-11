-- Payment claims (C24.8): a player saying they paid the pot, kept apart from
-- the ledger until an organizer confirms it (architecture.md section 20).
-- Only adds a table: the build before this one never reads it, so rolling the
-- API back leaves the claims here untouched until it moves forward again.
--
-- Undone by: a later migration dropping the table (nothing else refers to it).
--
-- The keys are by hand, like 20261208060405_typed_store_keys: Drizzle Kit
-- declares no deferrable key. NOT VALID only skips rows already there (none,
-- the table is new); every row written is checked at commit.
CREATE TABLE "payment_claims" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	CONSTRAINT "payment_claims_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
ALTER TABLE "payment_claims" ADD CONSTRAINT "payment_claims_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "groups" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "payment_claims" ADD CONSTRAINT "payment_claims_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "players" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
