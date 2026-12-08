ALTER TABLE "store_meta" ADD COLUMN "typed_generation" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Hand-written. A removed membership leaves `memberships` (it is kept in
-- `removed_memberships`), and the move and an import copy only what is not
-- removed, so an attribute change could not keep a key to its membership:
-- it keys to its group instead, which is never removed (docs/backend.md,
-- "Typed store", "Keys"). Undone by: nothing; the previous build reads neither.
ALTER TABLE "attribute_changes" DROP CONSTRAINT "attribute_changes_membership_id_fk";
--> statement-breakpoint
ALTER TABLE "attribute_changes" ADD CONSTRAINT "attribute_changes_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "groups" ("key") DEFERRABLE INITIALLY DEFERRED NOT VALID;
