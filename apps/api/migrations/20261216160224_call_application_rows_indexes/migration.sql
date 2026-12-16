-- migrate:no-transaction
-- Reading application rows (C30.12): a group's core by group_id, as every
-- core table is read; a call's by call_id, the fold of
-- `applicationsOf`, and a hired reader's by applicant_id among the accepted
-- (`hired` in subjects.ts), as `open_calls_by_accepted` finds an array
-- call's. Rule 6: CONCURRENTLY, in a file of its own, written to run again,
-- partial on NOT gone as every subject query is. The table is new, so each
-- takes no time.
-- Undone by: DROP INDEX CONCURRENTLY IF EXISTS of each, in a later file.
DROP INDEX CONCURRENTLY IF EXISTS "call_applications_by_group";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "call_applications_by_group" ON "call_applications" ("group_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "call_applications_by_call";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "call_applications_by_call" ON "call_applications" ("call_id") WHERE NOT gone;
--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "call_applications_by_accepted";
--> statement-breakpoint
CREATE INDEX CONCURRENTLY IF NOT EXISTS "call_applications_by_accepted" ON "call_applications" ("applicant_id") WHERE NOT gone AND status = 'accepted';
