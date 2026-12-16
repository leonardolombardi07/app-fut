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
- **Not on yet (found 2026-12-15).** `SCOPED_SHADOW` was never among the API project's settings and production's `store_events` holds no `shadow` row: there is no production evidence. The proofs below are all driven, on throwaway PGlite.
- **The gate, proposed (C22.8, 2026-12-15).** Production holds 3 groups and little traffic, so a week of real use cannot apply most commands; the driven runs already apply them. What each side gives:
  - *Given by the driven runs* (`docs/design/notes/w25-handlers-move.md`, "Step 7"): every contract command but one (`changeStages`, refused on both runners by a bug of its own) applied with the same answer, rows, money effect, change feed and subjects on both runners; every money and trust command (the contract's flags) among them; two instances on different paths over one store, and every instance switched with its reads equal to the tables after each write; confirmed-first commands whose two halves land on different paths; resends; the erasure job; the polls' close.
  - *Only real use gives:* production's own rows (written by older builds and upgrades, not by the fixture); the inputs the deployed app really sends (the `changeStages` bug is one such: a key order no driver had); Neon's round trips and two requests at once (PGlite has one connection, so locks were never contended); and the time a write really takes.
  - *Needed from real use:* the shadow on for at least 7 days and until each of the 3 groups has had one whole match day on it (a day created, answered, played, finished and charged, its poll closed), with no difference that counts (every kind but `scope`) and the API's write times within the bounds above. A week, not more: the weekly cycle is what real use adds, and a second week of the same 3 groups adds no new kind of write. A money or trust command real use did not apply is covered by the driven runs, not waited for.
  - *Before the shadow, optional:* the rehearsal on a Neon copy of production (`scripts/rehearse.ps1`) with `SCOPED_SHADOW=1` and a walk through the app there (a day, payments, a vote), `backend.mjs shadow` clean: production's rows and Neon's round trips without touching production.
- **Roll back:** unset `SCOPED_SHADOW`, or back to the release before.

### Switch: the scoped runner stores (C22.8 step 7)

- **When:** its own release, after the shadow's week above. Built 2026-12-15 (`claude/c22-8-switch`).
- **What it carries:** `SCOPED_WRITES=1` (API setting, read on each write, off by default) sends a command and its dry run (`execute`, `preview`) through the scoped runner instead of the old one, and closes the polls past their deadline the same way (`closeDue(..., 'scoped')`). Uploads, the operator's changes, row upgrades and replays stay on the old way. A store still on `store_rows` is written by the rows engine as before, switch or not. The old way stays in the build, unchanged: both ways take the same locks (`takeLocks`: one shared global lock and the scopes' locks, sorted) and store through the same `storePlan`, which moves `scope_heads` and the change feed, so an instance on either way writes beside an instance on the other, and each instance's cache or copies catch up from the feed. The scope guard still only observes (decision 14): a read outside a declaration is not refused.
- **Shape and migration:** unchanged; none. Turning it off needs no change to the data.
- **The shadow once it is on:** silent on that instance. It hangs off the old way's write, so with `SCOPED_WRITES=1` no command is shadowed and no `shadow` row is written; instances still on the old way (during a deploy) keep shadowing while `SCOPED_SHADOW=1`. Unset `SCOPED_SHADOW` with the switch: it would only cost the old instances time.
- **Switched on by:** `SCOPED_WRITES=1` in the API's production settings and a redeploy of the API, by the owner, after the shadow's gate (no new build: a setting reaches the API only with a deploy). During each redeploy, on and off alike, old and new instances write side by side, which is what the two-instance proof covers.
- **Verify after:** the write log lines carry `engine: scoped` with `attempts` mostly 1 and `retried` rare (a `scope` retry is expected on a command that makes a new group); write times as measured below or better; `backend.mjs health` and Sentry clean for a day.
- **Measured (PGlite, "Step 7" in `docs/design/notes/w25-handlers-move.md`):** warm, the two ways cost the same (12 statements a command against 13). A new instance's first command takes 14 statements on the scoped way against 53 on the old one, and the scoped way's does not grow with the store (at 100 groups: 209 ms of work against 1,596). That is the write alone: the reads (queries, the account, `/signals`, files) still read the whole-store cache, so a switched instance still loads the whole store at its first read, and catches it up from the change feed at each read after a write. The switch does not shrink a cold start yet; moving the reads is steps 9c to 9g. The scoped way loads each group the first time an instance writes to it. The shadow adds 7 statements to each old write while it is on: about half again at any round trip.
- **Roll back:** unset `SCOPED_WRITES` and redeploy the API (no new build, no data change); or Instant Rollback of the API.

