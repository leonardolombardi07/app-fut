-- The log of links (owner's decisions 7 and 8, 2026-12-12;
-- docs/design/person-player.md section 2.3): each time a person takes one of
-- a group's Players, stops being one, or two of its Players become one. Only
-- adds a table: the build before this one never reads it, so rolling the API
-- back leaves the lines here untouched until it moves forward again (the
-- commands that write them are refused by no older build: it writes none).
--
-- Undone by: a later migration dropping the table (nothing else refers to it).
--
-- The keys and the append-only guard are by hand, like
-- 20261208060405_typed_store_keys: Drizzle Kit declares no deferrable key and
-- no trigger. NOT VALID only skips rows already there (none, the table is
-- new); every row written is checked at commit. A join rewrites a line's
-- Player under `app.rewrite = 'merge'`, as it does the ledger's.
CREATE TABLE "player_links" (
	"key" text PRIMARY KEY,
	"scope" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"gone" boolean DEFAULT false NOT NULL,
	"body" jsonb NOT NULL,
	"group_id" text GENERATED ALWAYS AS (body #>> '{groupId}') STORED,
	"player_id" text GENERATED ALWAYS AS (body #>> '{playerId}') STORED,
	"person_id" text GENERATED ALWAYS AS (body #>> '{personId}') STORED,
	CONSTRAINT "player_links_scope_check" CHECK (scope IS NOT DISTINCT FROM ('g:' || group_id))
);
--> statement-breakpoint
ALTER TABLE "player_links" ADD CONSTRAINT "player_links_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "groups" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "player_links" ADD CONSTRAINT "player_links_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "players" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "player_links" ADD CONSTRAINT "player_links_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "people" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
CREATE TRIGGER "player_links_append_only" BEFORE UPDATE OR DELETE ON "player_links" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "player_links_no_truncate" BEFORE TRUNCATE ON "player_links" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
