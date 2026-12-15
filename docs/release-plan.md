# Release plan: what the next releases carry

How a release runs, rolls back and is rehearsed is in `docs/operations.md` ("Deploying", "Rolling back").
This file holds only releases still to come, and the read-only SQL every release reads before and after.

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

The data lives in typed tables (`players`, `people`, `groups` and so on), each row a `key`, `gone` and a
JSON `body`. A release's own checks name what to count beyond this (`scripts/rehearse/report.mjs`).

## Next releases

### Shadow: the scoped runner plans beside the old one (C22.8 step 6)

- **What it carries:** owner decision 4 of 2026-12-13. Each command that arrives is stored by the old runner as today, and is also planned by the scoped runner inside the same transaction, under the same locks, with the same clock and ids, under a savepoint that is always rolled back (`shadow.ts`). The two are compared: the answer, whether the id was found applied, the rows planned, the money effect, how many ids were taken, and whether the scoped runner would have locked every scope written; a read outside a command's declaration or any other failure of the scoped run is counted too, and never reaches the person. After the command commits, one `store_events` row of kind `shadow` keeps the command's name, its status, how the old runner ended it (applied, resent or only answered) and what differed, each from a fixed set: no actor, no id, no input. Only arrivals are shadowed: no dry run, replay or row upgrade.
- **Built from:** `staging` after Ids. It needs Ids first: before it, a warm resend is found applied by the old runner and missed by the scoped one, a false `repeated`.
- **Shape and migration:** unchanged; none.
- **Switched on by:** `SCOPED_SHADOW=1` in the API's production environment, set by the owner with the release (unset, the build behaves as the one before). Read on each write: unsetting it turns the shadow off with no new release.
- **Verify after:** `node apps/api/scripts/backend.mjs shadow` lists commands with `seen` and `applied` growing and `same` equal to `seen` (a `scope` count alone is expected: the scoped runner takes a new scope's lock and runs again, as the old one does); the API's write times rise by about two fifths and no more (measured on PGlite: 18.1 statements a command off, 25.6 on; 292 to 415 ms a command at 5 ms a round trip, 575 to 814 ms at 20 ms; `docs/design/notes/w25-handlers-move.md`). More than that, or any time-out, is reason to unset `SCOPED_SHADOW`.
- **Watch for a week:** `backend.mjs shadow --days 7` each day. Any difference (every kind but `scope`) is a finding for the scoped runner, fixed in a new build, and the week starts again. A money or trust command counts once it was applied, not only refused or resent. Those not applied in production by the end are driven by hand on a preview against a copy of production with `SCOPED_SHADOW=1`, never on production; that preview's own `backend.mjs shadow` must show each of them applied with no difference. The two reports together are the gate.
- **Roll back:** unset `SCOPED_SHADOW`, or back to the release before.

### Switch: the scoped runner stores (C22.8 step 7)

- **When:** its own release, after a week in which production's `backend.mjs shadow --days 7` shows no difference that counts, and every money and trust command (the contract's `money` and `trust` flags) was applied at least once there or on the preview of the Shadow release.
- **What it carries:** `execute` uses the scoped runner and the guard throws; the old path stays in the build for one release (the version-skew rule). To be built then; this row holds its place.
- **Roll back:** Instant Rollback of the API: no stored shape changes.

