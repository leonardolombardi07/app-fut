-- The typed store's keys and history (docs/backend.md, "Typed store"), by hand:
-- Drizzle Kit declares neither a deferrable foreign key nor a trigger.
--
-- Foreign keys are checked at commit, since a handler may put a child before
-- its parent. They are NOT VALID only because the tables are new and empty:
-- every row ever stored is checked when written. Rows are never deleted (a
-- removal sets `gone`), so a key never blocks a removal.
--
-- Undone by: a later migration dropping them (the previous build writes none
-- of these tables, so nothing depends on them).

ALTER TABLE "memberships" ADD CONSTRAINT "memberships_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "groups" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "players" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "attribute_changes" ADD CONSTRAINT "attribute_changes_membership_id_fk" FOREIGN KEY ("membership_id") REFERENCES "memberships" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "groups" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "groups" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "sessions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "players" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "sessions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "tallies" ADD CONSTRAINT "tallies_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "sessions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "sessions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "competitions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "match_events" ADD CONSTRAINT "match_events_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "matches" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "rulings" ADD CONSTRAINT "rulings_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "competitions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "competition_log" ADD CONSTRAINT "competition_log_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "competitions" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "ledger" ADD CONSTRAINT "ledger_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "groups" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "media_notes" ADD CONSTRAINT "media_notes_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "media" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "venue_changes" ADD CONSTRAINT "venue_changes_venue_id_fk" FOREIGN KEY ("venue_id") REFERENCES "venues" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_venue_id_fk" FOREIGN KEY ("venue_id") REFERENCES "venues" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
--> statement-breakpoint
-- Append-only in the database: history is added to, never changed or deleted.
-- The one way through is `SET LOCAL app.rewrite = '<why>'` in the same
-- transaction (row upgrades, the move, a corrective migration).
CREATE FUNCTION "append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF COALESCE(current_setting('app.rewrite', true), '') <> '' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  -- An abandoned import empties the log it loaded: while one is marked, every row came from it.
  IF TG_TABLE_NAME = 'store_commands' AND TG_OP = 'DELETE'
     AND EXISTS (SELECT 1 FROM store_meta WHERE id = 1 AND importing IS NOT NULL) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION '% is append-only: % refused', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'P0A01', HINT = 'Add a row instead (a void, a reversal), or set app.rewrite in a row upgrade';
END
$$;
--> statement-breakpoint
CREATE TRIGGER "match_events_append_only" BEFORE UPDATE OR DELETE ON "match_events" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "match_events_no_truncate" BEFORE TRUNCATE ON "match_events" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "tallies_append_only" BEFORE UPDATE OR DELETE ON "tallies" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "tallies_no_truncate" BEFORE TRUNCATE ON "tallies" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "ledger_append_only" BEFORE UPDATE OR DELETE ON "ledger" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "ledger_no_truncate" BEFORE TRUNCATE ON "ledger" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "attribute_changes_append_only" BEFORE UPDATE OR DELETE ON "attribute_changes" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "attribute_changes_no_truncate" BEFORE TRUNCATE ON "attribute_changes" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "rulings_append_only" BEFORE UPDATE OR DELETE ON "rulings" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "rulings_no_truncate" BEFORE TRUNCATE ON "rulings" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "competition_log_append_only" BEFORE UPDATE OR DELETE ON "competition_log" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "competition_log_no_truncate" BEFORE TRUNCATE ON "competition_log" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "overrides_append_only" BEFORE UPDATE OR DELETE ON "overrides" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "overrides_no_truncate" BEFORE TRUNCATE ON "overrides" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "store_commands_append_only" BEFORE UPDATE OR DELETE ON "store_commands" FOR EACH ROW EXECUTE FUNCTION "append_only"();
--> statement-breakpoint
CREATE TRIGGER "store_commands_no_truncate" BEFORE TRUNCATE ON "store_commands" FOR EACH STATEMENT EXECUTE FUNCTION "append_only"();
