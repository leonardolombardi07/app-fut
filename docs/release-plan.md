# Release plan: what the next releases carry

How a release runs and rolls back is in `docs/operations.md` ("Deploying", "Rolling back"). This
file holds only the releases still to come, and the read-only SQL every release reads before and
after.

## Baseline read-only SQL (before and after)

```sql
-- The store: which engine serves, how far it got, the highest row shape written.
SELECT engine, seq, typed_seq, shape, epoch, importing FROM store_meta WHERE id = 1;
-- Row upgrades already applied.
SELECT name, applied_at, seq FROM store_upgrades ORDER BY applied_at, name;
-- Migrations already applied.
SELECT name, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at, name;
-- No index left invalid by a failed concurrent build (must return nothing).
SELECT indexrelid::regclass AS invalid_index FROM pg_index WHERE NOT indisvalid;
-- How big the tables are (informs concurrent index builds).
SELECT relname, n_live_tup FROM pg_stat_user_tables ORDER BY n_live_tup DESC LIMIT 15;
```

A release's own checks name what to count beyond this (`scripts/rehearse/report.mjs`).

Both steps below are settings on the API, already in the build that production runs: no new build,
no migration, no change to the data. A setting reaches the API only with a new deployment: an
ordinary "Release" run on `main` (Vercel's "Redeploy" refuses prebuilt deployments). During that
deployment old and new instances write side by side, which both ways allow.

## Next releases

### Shadow: the scoped runner plans beside the old one (C22.8 step 6)

- **What it does:** each arriving command is stored by the old runner as today and also planned
  by the scoped runner in the same transaction, under a savepoint always rolled back
  (`apps/api/src/shadow.ts`). What differed is kept as one `store_events` row of kind `shadow`
  (no actor, id or input). Never on yet in production.
- **On:** `SCOPED_SHADOW=1` in the API's Production variables, then a "Release" run.
- **Optional before:** `scripts/rehearse.ps1` on a Neon copy of production with
  `SCOPED_SHADOW=1`, a walk through the app (a day, payments, a vote), `backend.mjs shadow` clean.
- **Verify:** `node apps/api/scripts/backend.mjs shadow` shows `seen` and `applied` growing and
  `same` equal to `seen` (a `scope` count alone is expected). The API's write times rise by about two
  fifths and no more (measured on PGlite); more than that, or any time-out, is reason to turn it off.
- **The gate for the switch:** on for at least 7 days and until each group has had one whole
  match day on it (created, answered, played, finished, charged, its poll closed), with no
  difference but `scope` and write times within the bound above. A money or trust command that
  real use did not apply is covered by the driven runs, not waited for.
- **Roll back:** unset `SCOPED_SHADOW` and run "Release" again, or roll the API back.

### Switch: the scoped runner stores (C22.8 step 7)

- **When:** its own release, after the shadow's gate.
- **What it does:** `SCOPED_WRITES=1` sends each command and its dry run through the scoped runner,
  and closes past-deadline polls the same way. Uploads, the operator's changes, row upgrades and
  replays stay on the old way. Both ways take the same locks and store through the same plan, so
  instances on either way write side by side. The scoped runner's guard is strict: a read outside
  a command's declaration fails the command (a 500 and a `scope.outside` line); the old runner only
  observes.
- **On:** `SCOPED_WRITES=1` in the API's Production variables, and unset `SCOPED_SHADOW` at the
  same time (with the switch on, an instance shadows nothing; the shadow would only slow the old
  instances during the deploy). Then a "Release" run.
- **Verify:** the write log lines carry `engine: scoped`, `attempts` mostly 1 and `retried` rare
  (a `scope` retry is expected on a command that makes a new group); write times as before or
  better; `backend.mjs health` and Sentry clean for a day. The reads still load the whole store,
  so a cold start does not shrink yet.
- **Roll back:** unset `SCOPED_WRITES` and run "Release" again; or Instant Rollback of the API.
