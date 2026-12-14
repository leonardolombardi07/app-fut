-- The way back from reading by subject (piece 9; docs/operations.md, the
-- rollback rows). Only adds (rule 1): one nullable store_meta column, no
-- default (no rewrite), set when a page reads by subject, at most every ten
-- minutes. `move --back` refuses within a day of it unless the web build
-- that reads by subject was rolled back first. The previous build ignores it;
-- nothing is backfilled: null means no page has read by subject.
-- Undone by: nothing to undo for the release before (it ignores it); dropped
-- by a later migration once going back to store_rows is no longer possible.
ALTER TABLE "store_meta" ADD COLUMN "subjects_read_at" timestamp with time zone;