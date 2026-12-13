# Release plan: from what production runs to `staging`

Written 2026-12-11 and rewritten 2026-12-12 for the owner. The owner approves the release day as a whole (decision 1, "Release day" below), then each release that drops data on its own word. Nothing in this document has been run on production. Every push to `main`, every export, every Neon branch and every query on production waits for the owner's word.

## What staging carries today

`staging` (`9d0dbd16`, 2026-12-12) holds every release below except the last: no branch is held any more. Each release is a merge commit already on `staging`, in the order the merges landed. Release 11 is the exception: it is built from release 10 with `e730bfdc` cherry-picked. Each row is detailed in "The releases, in order" and "Each release".

1. Waves 20 and 21, billing part two (`b0a71de2`).
2. Seed photos out, time-ordered ids, the strict pipeline (`d63095cf`).
3. Simulated identity checks refused, C23.6, alone (`27a13bd3`).
4. Mock out of builds, Sentry, hired keeper, C20.10 read half (`34a8ac39`).
5. Wave 23, the part twos of C20.10 and C21.17, C21.19 read half (`f2281164`).
6. C21.19 part two, the career, wave 24 (`b05445ef`).
7. Person and Player P1, the migration (`45a8638c`).
8. P1's readers (`e1f21579`).
9. Person and Player P2 (`382c0252`).
10. Person and Player P3a (`45d29759`).
11. C25.4 read half: release 10 plus `e730bfdc` cherry-picked.
12. The rest of C25.4 (`01380c09`).
13. Positions by drag, read rules, named queries (`fc2db3a3`).
14. Stored overall, read half (`b57d5e0e`).
15. Stage B core, reading by subject (`58389ef4`).
16. Everything up to the write chain (`59f29c84`, 11 / 8). It carries:
    - C25.15 A, day polls close (`20261211_polls_closed`);
    - the C25.14 learn half (reads 11);
    - the migration `subject_heads_by_version`;
    - C25.16, pages across groups on each group's clock;
    - the caixa view fix.
16b. C25.15 B, a poll stores its deadline (`0ddeb215`, 11 / 10).
17. Stored overall, write half, with the wave 26 review documents (`2717f5e3`, 11 / 10, `20261211_stored_overall`).
17b. The C25.14 write half, a group sets its time zone (`d5d1af41`, 11 / 11, `20261211_group_time_zone`).
18. Person and Player P3b, with the dress rehearsal's tool (`74747581`, 11 / 11, `person_id_backfill`, `20261212_person_player_settled`).
19. P3c (`dedc8211`, 12 / 11, drops an index).
20. P3d (`11d70aa5`, 12 / 12, drops `auth_user.player_id`).
20b. The rest of `staging` (`9d0dbd16`, 12 / 12). It carries:
    - the light branch check;
    - decision 9b (an overall from the first rating);
    - zone decisions 10 to 12;
    - D2 pieces 4 and 5;
    - C22.8 part 2, steps 1 to 4, with the migrations `scope_heads` and `probe_indexes`;
    - the facts step.
21. P3e, the membership tables go (`claude/w25-person-p3e`, not on `staging` yet, one migration).

16b, 17b and 20b keep lettered numbers so the notes and the rehearsal's steps still match (`B`, `r17z`; the rehearsal named 20b `r21`). Every other number is as before.

**Rehearsed** 2026-12-12 at these cuts, from production's shape through 20b, on a throwaway PGlite folder (`scripts/rehearse.ps1`, steps `B`, `r17z` and `r19` to `r21`; `docs/design/notes/w25-release-rehearsal.md`, "At staging's cuts"). Every check passed:
- `shape.ok` at each step;
- every migration rehearsed on a copy, then applied; no invalid index;
- each row upgrade applied once;
- `health` current after each step, and each rollback to the step before still served.

The counts: release 16 closed 2 of 2 overdue polls; 17 stored 80 overalls; 17b gave 4 of 4 groups `America/Sao_Paulo`; 18 dropped 1 groupless Player (`loose_players` 1 to 0); 20 dropped `auth_user.player_id` with no account left without a Person; 20b applied `scope_heads` and `probe_indexes`.

## Open before release

Nothing is open from the local rehearsal: its four questions are settled.

1. **Release 18 drops a Person's groupless Player.** Decided by the owner on 2026-12-12 (release 18 below). Production has no such account today (2 accounts, both with a live membership).
2. **Release 12 leaves sessions without a duration, as it should.** `20261211_session_duration` rewrites only sessions holding an old time. Production's 7 sessions hold none and keep a start with no duration, which every reader accepts.
3. **Production's store engine** is `typed` (2026-12-12). The SQL checks here apply as written.
4. **The zone learn half goes live before its write half.** It does, by the cuts: release 16 (`59f29c84`) reads 11, so 17b writes 11 over 11. The rehearsal ran it in that order.

What is open is for the owner, in "For the owner to decide": how long the observation interval is, and the gap that staging's order leaves between 17 and 17b and their fixes in 20b.

## Where things stand

- **Production** runs `73e808bf` (pushed 2026-12-09). It reads shape 4 and writes shape 1; its stored rows are of shape 1.
- **Production's counts** (read-only, 2026-12-12, on the owner's word):
  - engine `typed`, stored shape 1, rows current; 13 migrations applied, no row upgrade recorded; no `people` table (production is before P2, release 9);
  - 2 accounts, both with `player_id` and a live membership, so no account without a group;
  - 3 groups, none with `timeZone` (17b fills all 3);
  - 85 players, none carrying `groupId`; 87 memberships; 0 removed memberships;
  - polls: 0 open, 0 to close (release 16's `20261211_polls_closed` will close none);
  - 7 sessions: none with `endsAt`, `startedAt`, `endedAt` or `durationMinutes` (release 12's upgrade changes none).
- **Local `main`** (`b05445ef`) holds 104 commits that never shipped: waves 20 to 24. They go out as releases 1 to 6, cut at local `main`'s own merge commits in the order they were merged. The owner's earlier plan of two releases would need the four part-two merges reverted, which conflicts in nine files and would ship hand-written code that never ran. Here every cut already exists, each part two lands after its part one, and nothing is reverted. This replaces the two-release decision, for the owner to confirm.
- **`staging`** (`9d0dbd16`) holds local `main`, wave 25 and everything listed above up to release 20b.
- **P3e** (release 21) is on `claude/w25-person-p3e`. It joins `staging` after 20b and ships after release 20's observation interval.

## The releases, in order

"Shape" is `rowShape` (reads / writes) in `apps/api/src/store.ts`. A release refuses itself when its writes are above the reads of the release it replaces. "Next" is when the next release may go (decision 1): "same day" once this one is healthy, or "interval": the observation interval (proposed 7 days, the life of a `pre-release` branch) and a snapshot before the next release, which drops data.

| # | Release | Built from | Shape | SQL migrations | Row upgrades | Export and Neon branch | Next |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Waves 20 and 21: scoped reads, the feed, billing part two | `b0a71de2` | 5 / 4 | none | `20261209_billing_unset` | Yes, both | same day |
| 2 | Seed photos out, time-ordered ids, the strict release pipeline | `d63095cf` | 5 / 4 | none | none | Export | same day |
| 3 | Simulated identity checks refused (C23.6), alone | `27a13bd3` | 5 / 4 | none | `20261210_identity_unverified` | Yes, both | same day |
| 4 | Mock out of builds, Sentry code, hired keeper, C20.10 read half | `34a8ac39` | 6 / 4 | none | none | Export | same day |
| 5 | Wave 23 and the part twos of C20.10 and C21.17, C21.19 read half | `f2281164` | 6 / 6 | none | none | Export | same day |
| 6 | C21.19 part two, the career, wave 24 | `b05445ef` (local `main`) | 6 / 6 | `payment_claims` (the first ever) | none | Yes, both | same day |
| 7 | Person and Player P1: the migration | `45a8638c` | 6 / 6 | `person_player`, `validate_person_player_check`, `person_player_indexes` (concurrent) | none | Yes, both | same day |
| 8 | P1: the readers, with `e1f21579` (`linkedAt`) | `e1f21579` | 7 / 6 | none | none | Export | same day |
| 9 | Person and Player P2 | `382c0252` | 7 / 7 | none | `20261211_person_player` | Yes, both | same day |
| 10 | Person and Player P3a | `45d29759` | 7 / 7 | none | `20261211_person_player_second` | Yes, both | same day |
| 11 | C25.4 read half (sessions learn a duration) | To build: release 10 plus `e730bfdc` cherry-picked | 8 / 7 | none | none | Export | same day |
| 12 | The rest of C25.4 (a start and a duration) | `01380c09` | 8 / 8 | none | `20261211_session_duration` | Yes, both | same day |
| 13 | Positions by drag; read rules; named queries | `fc2db3a3` | 8 / 8 | none | none | Export | same day |
| 14 | Stored overall, read half | `b57d5e0e` | 9 / 8 | none | none | Export | same day |
| 15 | Stage B core: reading by subject | `58389ef4` | 9 / 8 | `subjects`, `subject_indexes` (concurrent) | none | Yes, both | same day |
| 16 | Up to the write chain: C25.15 A, the C25.14 learn half, C25.16 | `59f29c84` | 11 / 8 | `subject_heads_by_version` | `20261211_polls_closed` | Yes, both | same day |
| 16b | C25.15 B: a poll stores its deadline | `0ddeb215` | 11 / 10 | none | none | Export | same day |
| 17 | Stored overall, write half | `2717f5e3` | 11 / 10 | none | `20261211_stored_overall` | Yes, both | same day |
| 17b | C25.14 write half: a group sets its time zone | `d5d1af41` | 11 / 11 | none | `20261211_group_time_zone` | Yes, both | interval |
| 18 | Person and Player P3b | `74747581` | 11 / 11 | `person_id_backfill` | `20261212_person_player_settled` | Yes, both | interval |
| 19 | P3c: stop writing what only the old shape read | `dedc8211` | 12 / 11 | `20261212084546_auth_user_player_index` (drops an index) | none | Yes, both | interval |
| 20 | P3d: the Player forgets `account`; `auth_user.player_id` goes | `11d70aa5` | 12 / 12 | `20261212092203_auth_user_player_id` (drops a column) | none (the fold's entries refuse a store of the old shape) | Yes, both | same day |
| 20b | The rest of `staging`: 9b, zone decisions 10 to 12, C22.8 steps 1 to 4, D2 pieces 4 and 5 | `9d0dbd16` | 12 / 12 | `scope_heads`, `probe_indexes` (concurrent) | none | Yes, both | interval |
| Links | C24.15 screens: linking, undoing and joining Players, the log of links | `staging` after 20b (merged from `claude/w25-link-players-screens`) | unchanged | `player_links`, `player_links_indexes` (concurrent) | none | Yes, both | 24 h |
| 21 | P3e: the membership tables go | `claude/w25-person-p3e`, merged into `staging` after 20b and the log of links | 12 / 12 | `membership_tables` (drops two tables) | none | Yes, both | - |
| Reader | C22.8 step 9a: the poll's reader finds hired calls by index | `staging` after 21 | unchanged | `reader_calls_index` (concurrent) | none | Yes, both | same day |
| Ids | Applied command ids read by key, stored whole | `staging` after 21 | unchanged | none | none | Yes, both | same day |
| Shadow | C22.8 step 6: the scoped runner plans every arrival beside the old one, storing nothing; `SCOPED_SHADOW=1` set in production | `staging` after Ids | unchanged | none | none | Export | a clean week |
| Switch | C22.8 step 7: `execute` uses the scoped runner | To build after the shadow's clean week | unchanged | none | none | Yes, both | - |

Twenty-eight releases. Each one is a single push to `main`, which makes two Vercel production deployments (the API, then the web app). The free plan allows about 100 deployments a day. Release day itself is releases 1 to 17b: 19 releases, 38 deployments. Each failed release pushed again costs two more, so about 30 retries fit before the quota stops the day. A release stopped by the quota waits up to 24 hours: the day then stops where it is, on a release that is live and healthy.

Release order is forced by three things:

1. **The row-shape guard.** A release may write only what the release it replaces reads. So every "learn" release (reads rises) goes live before its "write" release (writes rises):
   - production before 1; 1 before 5 (C21.17); 4 before 5 (C20.10);
   - 8 before 9; 11 before 12; 14 before 17; 16 before 16b and 17b (reads 11); 19 before 20 (reads 12).

   C21.19 has no shape number, but its part two (release 6) also waits for its read half (release 5).
2. **Migrations before readers.** The Person and Player migration ships alone (7) before the code that reads the new columns (8).
3. **Drops after an interval (decision 1).** A release that drops data (18, 19, 20, 21) goes only after the release before it has been live for the observation interval with no finding, and after a snapshot taken just before it. Everything else goes the same day.

## Release day (decision 1)

The owner decided on 2026-12-12 how the releases go out:

1. **A dress rehearsal first, on a copy of production** (the next section). It needs the owner's word: the owner makes the Neon branch. It runs the same cuts as this plan. If it fails, there is no release day until the cause is fixed and a new copy passes.
2. **Release day: releases 1 to 17b, in order, the same day.** Each goes once the one before is healthy:
   - the workflow run is green;
   - `health --expect current` passes on its commit;
   - the baseline SQL and the release's own "after" queries match;
   - the owner has opened the screens its section names.

   The exports and Neon branches of the table are taken as each release says. A release that fails stops the day there: roll back to the release before (it reads everything after it, by the shape guard) and fix forward on another day.
3. **Release 18, after an interval.** It drops the groupless Player P2 left beside an account. It goes once 17b has been live for the observation interval with no finding. Just before it, a snapshot: an export, and the `pre-release/<commit>` branch the workflow makes for its migration and upgrade.
4. **Release 19 the same way, then release 20.** 19 drops an index, 20 a column. Each waits for the interval after the one before, with a snapshot just before.
5. **Release 20b the same day as 20**, once 20 is healthy: it drops nothing. Its two migrations add a table and indexes.
6. **Release 21 (P3e)** after 20b's interval, with a snapshot: its migration drops the two membership tables, and only a restore brings them back.

**What the same day gives up.** The earlier plan's waits kept a learn release live for a day or more, so that open tabs reloaded onto it before its write release went. On one day that margin is gone: a tab opened before a learn release may stay open through its write release. The pairs are:
- releases 5 and 6, `withheld`;
- releases 8 and 9, the Person;
- releases 11 and 12, a duration;
- releases 14 and 17, the stored overall.

Whether such a tab fails was never tested. The decision accepts the risk, and a reload clears it. Rolling back on release day goes one release at a time, web app first, since each release is live for minutes, not days.

## The dress rehearsal on a copy of production (before release day)

Decision 1 (2026-12-12): before release day, the whole chain runs on a real copy of production.
It uses `scripts/rehearse.ps1 -Copy`, with the owner's steps in `docs/owner-setup.md`, item 9.

- **What it is.** The owner makes a Neon branch `rehearsal/dress-<date>` from `production` and
  resets its role's password, since a branch keeps its parent's passwords on the Free plan. The
  script runs the local rehearsal's chain on it: the same steps, checks, rollback checks and
  report. The address is read from `REHEARSAL_DATABASE_URL`, set at a masked prompt, and is
  never printed or written.
- **What it refuses, before any write:**
  - a host that is not `*.neon.tech`, or a pooled endpoint;
  - an endpoint other than `-Endpoint`, or equal to production's, which is recorded ahead of
    the run in `scripts/rehearse/production.json` (it refuses while that is empty);
  - a host already named by the window's database variables;
  - a branch not named `rehearsal/...`;
  - a confirmation that differs from the branch name.
- **It stops before any write** on a copy that is not production as this plan last read it:
  - engine, shape, 13 migrations, no row upgrade;
  - the counts under "Where things stand", kept in `scripts/rehearse/production.json`.

  Production moves as people use it. On the day, read the counts again with the report's
  `production` query and update that file and this section in one commit.
- **Before it runs:** the step table in `scripts/rehearse.ps1` names the commits this plan
  ships: `staging`'s cuts through release 18 (2026-12-12). The rows for 19 to 21 come with the
  P3e branch.
- **What stays different from release day.**
  - It runs the API's development build on the machine, against the branch's direct endpoint
    only.
  - No Vercel, no pooler, no `pre-release/<commit>` branch, no export bucket.
  - The second copy that `release.yml` migrates first is skipped: the branch itself is the
    copy.
- **Proven on this machine** (2026-12-12), through a PGlite socket server standing in for
  Postgres (`docs/design/notes/w25-release-rehearsal.md`, "The dress rehearsal"):
  - a copy without production's counts stopped before any write;
  - prod through release 16 passed every check.

  Never proven against Neon: TLS, wake-up, volumes and timings (owner-setup.md item 9, "What
  only your run proves").

## How a release runs

`.github/workflows/release.yml` runs when the owner starts it on `main` ("Run workflow"), one at a time and never cancelled (`docs/operations.md`, "Deploying"). Releases 1 to 15 carry the workflow that a push starts. From release 16 (`59f29c84`), the first cut whose workflow has only the "Run workflow" trigger, a push releases nothing, the push of release 16 included: GitHub runs the workflow file of the commit pushed. So release 16 and every one after it is pushed, then started by hand.

1. It refuses to start if any of its secrets is missing.
2. It lints, builds, type-checks and runs the money and trust suite.
3. It asks the live API which commit production runs, then runs `pnpm db:check` against it: the migration chain, and the row-shape guard above.
4. For migrations production lacks, it runs Squawk. For a release with a migration or a changed `upgrades.ts`, it rehearses the release on a one-day copy of production (`rehearsal/main-<run>`, deleted afterwards): the migrations, this commit's API on the copy, its row upgrades and health, and the invariants (ledger, centavos, members, no dangling Player) before and after.
5. If the release carries a migration or changes `upgrades.ts`, it makes a Neon branch `pre-release/<commit>` and keeps it for 7 days. That branch is the way back. Only one is kept (earlier ones are deleted), and a rerun of the same commit keeps its own.
6. It **migrates production before the deploy**.
7. It deploys the API without its public address, then **runs the row upgrades through the new API** (`migrate.mjs upgrade`). A throwing upgrade writes nothing and stops the release, with nothing promoted.
8. It checks the new API's health (`current`, this commit, nothing pending), then promotes the API.
9. It builds the web app, checks that the build holds nothing of the prototype, sends source maps to Sentry, deploys and checks the home page, then promotes the web app.
10. If anything fails after a promotion, it rolls back the web app first and then the API, to the deployments it noted before migrating. The database stays migrated.

A release production cannot take in one step goes as **two hops** with a `via` commit (`docs/operations.md`, "Two hops in one release"): production to `via` with its upgrades, then this commit, in one run, the store closed meanwhile (`release-window.mjs`: no account changes its player, production's build is refused on every store write, so it answers with errors and loses nothing; the owner accepted the errors on 2026-12-12). It never rolls back by itself. Before it, the candidate can be tried by hand on a copy of production (`copy.yml`, "A copy of production to try").

A push runs the workflow file of the commit pushed. Release 1 still carries the workflow from before C23.2, which checks less (no fail-closed start, no page check). From release 2 on, the workflow is the strict one described above, and release 2 is its first real run (its section names the steps to watch).

## The same for every release

### Before

1. **The owner's word**, after reading the release's section below: once for release day (releases 1 to 17b), then for each release after it.
2. **Build the release commit, if the table says "to build".** Then run `pnpm check` on it and `SHAPE_BASE=<the commit production runs> pnpm db:check` from `apps/api`. For a release that is an existing commit, check out that commit and run the same two commands. Most cuts were never checked on their own (one merge on local `main` says so); a cut that fails becomes a built release: a branch from it with the fix, checked again.
3. **Production is healthy.** From `apps/api`, with the production variables of `docs/operations.md`, run `node scripts/backend.mjs health --expect current`.
4. **Read-only checks.** These are the baseline queries below plus the release's own. The owner runs them, or gives the word for them to be run, on the production database in Neon's SQL editor. They only read.
5. **An export**, where the table says so:
   ```powershell
   node scripts/backend.mjs export --out "$HOME\app-fut-exports\before-release-<n>.ndjson"
   ```
   It is the copy no vendor holds. Keep it with the earlier ones.
6. **A Neon branch**, where the table says "both". The release makes `pre-release/<commit>` itself when it carries a migration or a row upgrade. Name it in the release notes. Make one by hand (`before-release-<n>`) only if the owner wants a second copy.
7. **Push once.** Releases 1 to 6 are fast-forwards: `git push origin <commit>:main`. From release 7 on, `main` holds a commit `staging` does not have (release 11's cherry-pick), so each release is a `--no-ff` merge of the commit named in the table into `main`, then pushed. After merging, check that `git diff <commit> main` prints nothing (the built releases say what to compare instead).

### Baseline read-only SQL (before and after every release)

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

The per-release queries read the typed tables (`players`, `memberships`, `groups`, `people` and so on, each with `key`, `gone` and a `body` in JSON). If the first query says `engine = 'rows'`, stop and ask for the queries in the `store_rows` form first. Every query here was run on a throwaway PGlite database: the baseline and the queries of releases 1 to 7 on production's 13 migrations, and all of them on every migration up to P3b's. Queries naming `people` or `auth_user.person_id` only work once release 7 has run.

### After

1. The workflow run is green, and its summary names the migrations and upgrades it ran.
2. `node scripts/backend.mjs health --expect current --commit <release commit>` passes.
3. The site loads, signed in, on a phone and on a computer. The owner opens the screens named in the release's section.
4. Sentry shows no new error in the first hour.
5. The baseline SQL again: the migrations and upgrades listed, `shape` as expected, no invalid index. Then the release's own "after" queries.

`store_meta.shape` is the highest shape written, so it moves with the first write after the deploy, not with the deploy. Read every "`shape` is N" below as "at most N, and N after the first write".

### Rolling back (`docs/operations.md`, "Rolling back")

- **The web app misbehaves:** promote the web project's deployment before (`vercel promote <deployment>`, always naming the deployment). The API of this release serves the web app before it.
- **The API misbehaves:** roll back the web app first, then the API. Never the API alone while this release's web app is promoted.
- **A migration failed:** nothing to do. It left nothing, and the release stopped before deploying. Fix it in a new commit.
- **A migration or row upgrade was wrong:** a fix forward, or a restore from `pre-release/<commit>` (kept 7 days) or from the export (`docs/operations.md`, "Restoring").
- **Writes answer 503 `outdated` after a rollback:** the rollback went below the shape the store now holds. Roll forward again.

A rollback never touches the database.

## Each release

### Release 1: waves 20 and 21, with billing part two

- **What it carries:**
  - scoped reads (C20.7: the invite page, a keeper's job, a public championship for a signed-in non-member);
  - C21.17 read half (a removed membership's `leftAt` is read: reads 5);
  - the bottom nav hidden under stepped flows, and the "?" help sweep;
  - the Descobrir feed paged from the API;
  - the design notes folded into the architecture record;
  - the preview-quota workflow change (pull request 26);
  - C20.4 release two: how a member pays may be "not set", with its row upgrade. Production already reads shape 4, so writes 4 is allowed.
- **Built from:** `b0a71de2`.
- **Row upgrade:** `20261209_billing_unset`.
- **Read-only checks before:**
  ```sql
  SELECT body->>'billing' AS billing, count(*) FROM memberships WHERE NOT gone GROUP BY 1;
  ```
- **Verify after:**
  - the same total, with no `dropIn` left: every stored `dropIn` is one nobody set, and the upgrade makes it "not set" (the rehearsal moved all 65);
  - `store_meta.shape` is 4;
  - the owner opens the invite page, Descobrir, a stepped flow on a phone, and a member's billing.
- **Roll back:** to `73e808bf`, which reads shape 4.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 2: the seed photos out, time-ordered ids, the strict pipeline

- **What it carries:**
  - C23.1: the seed photos out of real builds;
  - C22.1: time-ordered ids, and an invite's code;
  - C23.2: the release pipeline refuses what it cannot check.
- **Built from:** `d63095cf`.
- **Read-only checks:** the baseline.
- **This is the first run of the strict workflow** (C23.2 has never run on GitHub). Watch these steps by name:
  - "Everything the release needs is set";
  - `shape.ok` with the base equal to production's commit;
  - "Which migrations are new to production";
  - "The new web app must draw its home page".

  The rollback steps it would take on a false page-check failure have never run either.
- **Verify after:** health; the owner creates an invite and opens it.
- **Roll back:** to release 1.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 3: simulated identity checks refused (C23.6), alone

- **What it carries:** a payer's own Pix and simulated identity checks no longer count (C23.6).
- **Built from:** `27a13bd3`.
- **Row upgrade:** `20261210_identity_unverified`. It sets every stored "identity verified" back to false. Follow the C23.6 release-day steps in `docs/operations.md`, "Operator commands": export, then `backend.mjs simulated --file` on the export. The export must be taken **before** the release, from release 2: taken after the upgrade it has no verified identity left, and `simulated --file` shows nothing.
- **Read-only checks before:**
  ```sql
  SELECT key FROM players
   WHERE NOT gone AND body #>> '{account,identityVerified}' = 'true';  -- who the upgrade resets
  ```
- **Export:** one was taken on 2026-12-11 (seq 87, 639 rows). Take a fresh one, since production has been written since.
- **Verify after:**
  - the query above returns nothing;
  - `backend.mjs simulated` on the live store lists no identity;
  - each Pix that should not count is reversed by an organizer (`reverse-pix`, as `docs/operations.md` says), never edited.
- **Roll back:** to release 2. The reset flags are not set back by a rollback; restore them from `pre-release/<commit>` only if they were wrong to reset.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 4: the mock out of builds, Sentry, the hired keeper, C20.10 read half

- **What it carries:**
  - C23.11: the mock backend and its seed out of real builds;
  - C23.8: Sentry in the code;
  - C21.20: the pelada page for a keeper hired from outside;
  - C20.10 release one: a minor's `adultFrom` is read (reads 6).
- **Built from:** `34a8ac39`.
- **Read-only checks:** the baseline.
- **Verify after:** health; Sentry receives the release; the owner opens a pelada as its keeper.
- **Roll back:** to release 3.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 5: wave 23, the part twos of C20.10 and C21.17, C21.19 read half

- **What it carries:**
  - C20.10 release two: `writes` reaches 6; since C24.2 (release 6) nothing writes `adultFrom`;
  - the uptime check, and the build check that a real build holds nothing of the prototype;
  - C23.7: unfinished areas hidden;
  - C23.9: the money and trust suite, now run by the release;
  - C21.22 and C21.21: team drafts and open calls scoped;
  - C23.12: a taken id is refused; the goalkeeper leftovers; C23.3: rate limits;
  - C21.17 release two: `removeMember` writes `leftAt`;
  - C23.4: files to S3 (its settings are already set);
  - C21.19 release one: readers learn `withheld`.
- **Built from:** `f2281164`.
- **Read-only checks before:**
  ```sql
  SELECT count(*) FROM removed_memberships WHERE NOT gone;
  ```
- **Verify after:**
  - `store_meta.shape` is 6;
  - the owner removes and restores a test member, makes one upload, and opens the teams board and an open call.
- **Roll back:** to release 4, which reads shape 6.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 6: C21.19 part two, the career, wave 24 (all of local `main`)

- **What it carries:**
  - C21.19 release two: public rows send `withheld`;
  - C21.18 and C24.17: the career of someone who left;
  - the Person and Player design (documents only);
  - C24.2: age is ignored;
  - C24.9, C24.4 and C24.11: the invite fixes;
  - C24.12: Sentry gets the account id only; C24.18: browser source maps;
  - C24.19: the generic legal texts;
  - C24.10: the upload queue;
  - C24.8: "I paid" claims.
- **Built from:** `b05445ef`.
- **Migration:** `20261211030150_payment_claims` (a new table). It is the first migration production ever runs, so Squawk and the rehearsal run for real for the first time.
- **Read-only checks before:**
  ```sql
  SELECT to_regclass('public.payment_claims');            -- NULL: not there yet
  ```
- **Verify after:**
  - `payment_claims` exists;
  - the owner opens a public championship page signed out, the legal pages and the caixa, and a member says they paid.
- **Roll back:** to release 5. The new table stays unread.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 7: Person and Player P1, the migration

- **What it carries:** local `main` plus three migration files and the decision to stage the work (`6f4908ca`). No code reads the new parts yet.
- **Built from:** `45a8638c`.
- **Migrations:**
  - `20261211043333_person_player`: the `people` table, `auth_user.person_id`, and a players scope check added `NOT VALID`;
  - `20261211043348_validate_person_player_check`: validates that check, while reads and writes go on;
  - `20261211043351_person_player_indexes`: two unique indexes, built `CONCURRENTLY`, no transaction.
- **Read-only checks before:**
  ```sql
  SELECT to_regclass('public.people');                    -- NULL
  SELECT count(*) FROM information_schema.columns
   WHERE table_name = 'auth_user' AND column_name = 'person_id';   -- 0
  -- Every players row must already satisfy the new check (else the validation fails): 0.
  SELECT count(*) FROM players
   WHERE scope IS DISTINCT FROM COALESCE('g:' || (body #>> '{groupId}'), 'p:' || key);
  ```
- **Verify after:**
  - the three migrations are listed;
  - no invalid index;
  - `people` exists and is empty;
  - health is `current`.
- **Roll back:** nothing in the code changed. If an index was left invalid, `pnpm db:status` names it; drop it (`DROP INDEX CONCURRENTLY IF EXISTS <name>`) and release again.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 8: P1's readers, with the Player's `linkedAt`

- **What it carries:**
  - the contract learns the Person and the Player's new parts, and every reader reads both shapes (`ad8e337a`);
  - the Player learns `linkedAt` (`e1f21579`, which must ship with these readers);
  - riding with them: C25.8 (dependency fixes), C25.1 (base UI), C25.6 (teams board), C25.2 (players table speed), C25.3 part one (add player), C25.5 (pelada overview), C25.10 (phone toolbars).
- **Built from:** `e1f21579`.
- **Read-only checks:** the baseline.
- **Verify after:**
  - `shape` is still 6, since nothing writes the new shape yet;
  - the owner opens the players list, a player, the teams board, a pelada overview and the add-player sheet.
- **Roll back:** to release 7.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 9: Person and Player P2, the contract writes

- **What it carries:**
  - the row upgrade that turns each player row into its group's Player and each account holder into a Person;
  - the new commands (link, unlink, `updatePlayer`, `updatePerson` and others);
  - the web app reading the viewer's Player per group;
  - riding with it: C25.9 (API reads share catch-ups) and C25.11 (championship wording).
- **Built from:** `382c0252`.
- **Row upgrade:** `20261211_person_player`. It fails, writing nothing, if the count of design 6.2 finds what its rule cannot resolve.
- **Read-only checks before** (design 6.2; production's count on 2026-12-11 was two live groups sharing one account holder). The queries below cover the person in two live groups and whether they have an account. The upgrade's other refusals (a group's rows naming someone with no membership there, a row whose scope is not one group, a derived id already taken) are checked by the upgrade itself, which fails closed: it writes nothing and the release stops before promotion. The workflow rehearses migrations, not row upgrades, so the export and `pre-release/<commit>` are the safety net:
  ```sql
  -- Live groups.
  SELECT key, body->>'name' AS name FROM groups WHERE NOT gone AND deleted_at IS NULL;
  -- Players in more than one live group, and whether they have an account.
  -- Expect exactly one row: the shared organizer, with an account.
  SELECT m.body->>'playerId' AS player,
         array_agg(DISTINCT m.body->>'groupId') AS groups,
         EXISTS (SELECT 1 FROM auth_user u WHERE u.player_id = m.body->>'playerId') AS has_account
    FROM memberships m JOIN groups g ON g.key = m.body->>'groupId'
   WHERE NOT m.gone AND NOT g.gone AND g.deleted_at IS NULL
   GROUP BY 1 HAVING count(DISTINCT m.body->>'groupId') > 1;
  -- Accounts and what they name.
  SELECT count(*) AS accounts, count(player_id) AS with_player, count(person_id) AS with_person FROM auth_user;
  SELECT count(*) FROM people;                            -- 0 before P2
  ```
- **Verify after:**
  - `store_upgrades` lists `20261211_person_player`;
  - `shape` is 7;
  - `people` holds one row per account holder;
  - `SELECT count(*) FROM players WHERE NOT gone AND body->>'groupId' IS NULL;` is 0;
  - the shared organizer has a Player in Idish Fut;
  - the owner signs in, opens both groups, their own profile and the caixa, and edits a member's billing.
- **Roll back:** the web app, then the API, to release 8. P1 reads the new shape, so it stays writable. Anything it writes in the old shape is folded by P3a's second fold. A wrong upgrade means restoring from `pre-release/<commit>`.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 10: Person and Player P3a, the web lets go

- **What it carries:**
  - the web app reads memberships from the Players and sends only the new commands;
  - the second fold, for anything P1 wrote during a rollback;
  - `auth_user.person_id` written with `player_id` on every sign-up and claim;
  - riding with it: C25.7 (game day), C25.12 (a label's "?" on a phone), the C25.11 follow-up.
- **Built from:** `45d29759`.
- **Row upgrade:** `20261211_person_player_second`. It changes nothing unless a rollback wrote old rows.
- **Read-only checks before:** the P2 "after" queries, plus:
  ```sql
  SELECT count(*) FROM memberships WHERE NOT gone;        -- what the second fold will take
  ```
- **Verify after:**
  - the upgrade is listed;
  - the network tab shows no `/memberships` request;
  - the owner opens a game day, the players list and the member editor.
- **Roll back:** to release 9.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 11: sessions learn a duration (C25.4, read half)

- **What it carries:** the contract and the API learn a session's `durationMinutes` (reads 8). Nothing writes it yet.
- **To build:** `release/11` from `main` after release 10, with `e730bfdc` cherry-picked. That commit was cut before P2 and P3a, so it cannot ship as itself. It touches only `apps/api/src/store.ts` and `packages/domain/src/session.ts`. Check that `git diff 45d29759 release/11` shows only those two files. The commit that ships must stay on `main`: release 12's `db:check` compares with it (`SHAPE_BASE`), and compared with `45d29759` instead it fails.
- **Read-only checks:** the baseline.
- **Verify after:** health, and the owner opens a pelada.
- **Roll back:** to release 10.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 12: a pelada is a start and a duration (the rest of C25.4)

- **What it carries:**
  - `setSessionTiming`;
  - create and settings forms with a start and a duration;
  - players per team following the pitch;
  - settings tab icons;
  - writes rise to 8.
- **Built from:** `01380c09`.
- **Row upgrade:** `20261211_session_duration`. It folds `endsAt`, `startedAt` and `endedAt` into a start and a duration.
- **Read-only checks before:**
  ```sql
  SELECT count(*) AS total,
         count(*) FILTER (WHERE body ? 'endsAt' OR body ? 'startedAt' OR body ? 'endedAt') AS old_times,
         count(*) FILTER (WHERE body ? 'durationMinutes') AS with_duration
    FROM sessions WHERE NOT gone;
  ```
- **Verify after:**
  - the same query shows no `old_times` (a session that never had an end keeps no duration: production's 7 today);
  - `shape` is 8;
  - the owner opens a past pelada and a coming one, and the venue agenda.
- **Roll back:** to release 11, which reads shape 8.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 13: positions by drag, the read rules and named queries

- **What it carries:**
  - C25.13: positions by drag in every view;
  - C24.6: four read rules, deny by default, `READ_SCOPE` gone. This changes who sees what, so it rides without any data change;
  - C24.20: named queries obey the read rules.
- **Built from:** `fc2db3a3`.
- **Read-only checks:** the baseline.
- **Verify after:** the owner checks four journeys:
  - a member opens their group;
  - a non-member opens a public championship;
  - someone signed out opens the landing page and a public page;
  - an organizer opens the caixa.
- **Roll back:** to release 12.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 14: the stored overall, read half

- **What it carries:** attributes may carry a stored `overall` (reads 9). Nothing writes it yet. It ships alone.
- **Built from:** `b57d5e0e`.
- **Read-only checks:** the baseline.
- **Verify after:** health; the players table and a player's card look as before.
- **Roll back:** to release 13.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 15: stage B core, reading by subject

- **What it carries:**
  - C22.3 core: `POST /api/v1/subjects`, versions and the subject log, and the daily prune;
  - riding with it: C24.5 (an organizer opens the pelada tabs to an outside keeper).
- **Built from:** `58389ef4`.
- **Migrations:**
  - `20261211142206_subjects`: two tables and two `store_meta` columns, in a transaction;
  - `20261211142216_subject_indexes`: partial indexes built `CONCURRENTLY`, no transaction, written to run again.
- **Read-only checks before:**
  ```sql
  SELECT to_regclass('public.subject_changes'), to_regclass('public.subject_heads');   -- both NULL
  ```
  Also the table sizes from the baseline, since the concurrent build time follows them.
- **Verify after:**
  - both migrations are listed and no index is invalid;
  - `SELECT subjects_floor, subjects_seq FROM store_meta WHERE id = 1;` returns values;
  - the owner opens the group and a pelada.
- **Roll back:** the web app, then the API, to release 14. The new tables stay unread. An invalid index is dropped and the release is run again.
- **Next:** the next release, the same day, once this one is healthy (decision 1).

### Release 16: everything up to the write chain

- **What it carries:**
  - C24.3 (the invite page shows who is going);
  - C22.5 part one (served history pages and their filters, poll backoff);
  - C24.21 (a player hired through a call reads that day; a feed leak fixed);
  - C22.3 batches 1 and 2 (`groupForm`, `myGroups` and `groupMoney` by subject, ETags);
  - C22.4 part one (the signals port, off: `SIGNALS` is unset, so production publishes nothing);
  - C24.22 (pelada and championship pages act as the viewer's Player in the page's group);
  - C24.23 (every page outside the sidebar's group reads as the viewer there; championship media for members) and C22.5's history pages read as the reader;
  - C25.15 A: day polls close by themselves 48 hours after their day ends, organizers may close them earlier (`closePoll`), votes past the deadline are refused, and a request closes the overdue polls of its reader's own groups, at most once a minute per reader (`apps/api/src/polls.ts`). It reads a stored `closesAt` (shape 10) but writes none;
  - the C25.14 learn half: groups read a time zone (reads 11);
  - C25.16 (pages across groups on each group's clock) and the caixa view fix.
- **Built from:** `59f29c84`.
- **Migration:** `20261211230000_subject_heads_by_version`.
- **Row upgrade:** `20261211_polls_closed`. Every open poll of a finished day closes at release, with the votes it holds (the owner, 2026-12-11). A day still inside its 48 hours at release loses the rest of its vote. It comes after release 12, whose upgrade gives every day its duration.
- **Read-only checks before:**
  ```sql
  SELECT count(*) FILTER (WHERE p.body->>'status' = 'open') AS open,
         count(*) FILTER (WHERE p.body->>'status' = 'open' AND s.body->>'status' = 'finished') AS to_close
    FROM polls p JOIN sessions s ON s.key = p.session_id WHERE NOT p.gone;
  ```
- **Verify after:**
  - the migration is listed and no index is invalid;
  - `to_close` is 0, and `open` counts only polls of days not finished;
  - `shape` is at most 8;
  - the owner opens an invite page, Você, Descobrir, the caixa, a pelada and the resenha of the last pelada ("Votação encerrada").
- **Roll back:** to release 15. Closed polls stay closed: release 15 reads them as it always did, and nothing reopens a poll.
- **Next:** release 16b, the same day, once this one is healthy (decision 1).

### Release 16b: a poll stores its deadline (C25.15 B)

- **What it carries:** `finishSession` stores the poll's `closesAt`: 48 hours after the later of the day's end and the finish, so a day finished days late still gets its 48 hours of votes. Writes rise to 10. A deadline once stored does not move with the day's times.
- **Built from:** `0ddeb215`.
- **Migrations:** none. **Row upgrade:** none. Polls opened before it have no `closesAt` and keep the deadline derived from their day.
- **Read-only checks:** the baseline.
- **Verify after:** a pelada finished after this release has a poll whose `closesAt` is 48 hours after its finish or its end, whichever is later; `shape` is 10 after that write.
- **Roll back:** to release 16, which reads `closesAt`.
- **Next:** release 17, the same day, once this one is healthy (decision 1).

### Release 17: the stored overall, write half

- **What it carries:** each player's overall is stored as its own number (C25.3, 2.3). That is shape 9, inside the writes of 10 that release 16b already has. It also carries the wave 26 review documents.
- **Built from:** `2717f5e3`.
- **Row upgrade:** `20261211_stored_overall`. It stores each player's computed overall at their position, so nothing visibly changes.
- **Read-only checks before:**
  ```sql
  -- Empty attributes ({}) get no overall, so they are not counted.
  SELECT count(*) FILTER (WHERE body #> '{attributes}' IS NOT NULL AND body #> '{attributes}' <> '{}'::jsonb) AS with_attributes,
         count(*) FILTER (WHERE body #> '{attributes,overall}' IS NOT NULL) AS with_overall
    FROM players WHERE NOT gone;
  ```
- **Verify after:**
  - `with_overall` equals `with_attributes`;
  - `shape` is 10;
  - the owner compares a few players' overalls with a screenshot taken before.
- **Roll back:** to release 16b, which reads shape 11.
- **Next:** release 17b, the same day, once this one is healthy (decision 1).

### Release 17b: a group sets its time zone (C25.14 write half)

- **What it carries:** an organizer sets the group's time zone (`setGroupTimeZone`, in the group's settings); writes rise to 11.
- **Built from:** `d5d1af41`.
- **Migrations:** none. **Row upgrade:** `20261211_group_time_zone`: every group without a zone gets `America/Sao_Paulo`, the zone it was already read in, so nothing visibly changes.
- **Read-only checks before:**
  ```sql
  SELECT count(*) AS groups, count(*) FILTER (WHERE body ? 'timeZone') AS with_time_zone FROM groups WHERE NOT gone;
  ```
- **Verify after:**
  - `with_time_zone` equals `groups`;
  - `shape` is 11;
  - the owner opens the caixa and a pelada and sees the same days and times as before.
- **Until 20b:** a zone changed here moves the group's scheduled days by the change of offset. A 09:00 day reads 08:00 after a move to Manaus. Its fix, decision 12, ships in 20b ("For the owner to decide").
- **Roll back:** to release 17, which reads 11 and stays writable.
- **Next:** the observation interval, then release 18 with a snapshot just before (decision 1).

### Release 18: Person and Player P3b, the API lets go

- **What it carries:**
  - a migration fills `auth_user.person_id` from `player_id` where it is empty;
  - `memberships` and the archive are no longer served;
  - `updateMember`, `updatePlayerDetails`, `setPlayerCode` and `addExistingPlayer` are gone;
  - handlers read member Players only, and the API reads `person_id` alone;
  - an upgrade drops the groupless Player P2 left beside an account in no group (it shares its Person's id and nothing names it), and refuses the release if any other Player lacks a group or a standing.
  - the network knows a Person (`networkSubjectOf`): an account with a Person and no Player (every sign-up from P3b, and whoever the drop leaves so) answers calls, gets a card and is vouched for.

  The rehearsal's finding 1 (`w25-release-rehearsal.md`) is why the drop exists. Rehearsed from `after-r17` (`w25-p3b-settle-C24.16.md`): the count read 1 / 1 / 0 / 0 before and 0 after, the upgrade wrote 1 row, `health` current. **Rolled back to 17**, someone dropped signs in and edits their contact and availability, but cannot answer a call and has no card: as anyone who signed up on 17 itself, whose sign-up also writes a Person only. Rolling forward restores it. Rehearsed again on 17 with the zone write half (`89872cf9`), with the same counts and the same rollback.

  **Decided by the owner on 2026-12-12:** drop the groupless Player, and accept that rollback limit: after a rollback of release 18 such a person signs in and saves their contact, but answering a call is refused and their card is missing until release 18 is back. Production's counts (2026-12-12) leave none: both accounts have a live membership. The `loose_players` check below reads it again on the day.

  The branch's hand-over is `w25-person-p3b-C24.16.md`, and its PGlite proof ran in release order.
- **Built from:** `74747581`. It also carries the dress rehearsal's tool (`scripts/rehearse.ps1 -Copy`), which never runs in production.
- **Migration:** `20261211235000_person_id_backfill` (renamed so it follows release 16's migration).
- **Row upgrade:** `20261212_person_player_settled`.
- **Read-only checks before** (all expected 0):
  ```sql
  SELECT count(*) FROM memberships WHERE NOT gone;
  SELECT count(*) FROM removed_memberships WHERE NOT gone;
  -- A Player with a group but no standing: P2 should leave none.
  SELECT count(*) FROM players WHERE NOT gone AND body->>'groupId' IS NOT NULL AND body->'standing' IS NULL;
  -- An account whose player_id another account holds as its Person: the backfill skips it.
  SELECT u.id FROM auth_user u
   WHERE u.person_id IS NULL AND u.player_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM auth_user o WHERE o.person_id = u.player_id);
  -- An account whose player_id names no live Person: P3b would refuse its every command.
  SELECT u.id FROM auth_user u
   WHERE COALESCE(u.person_id, u.player_id) IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM people p
                      WHERE p.key = COALESCE(u.person_id, u.player_id) AND NOT p.gone);
  ```
  The Players without a group (`loose_players`): `droppable` the upgrade drops; `named` and `without_own_person` must be 0, or it refuses. `named` looks for the id anywhere in a group's row, so it also counts a call application or group invitation naming the Person, which the upgrade does not (it is never under: a positive is a row to look at, not yet a refusal). Its tables are `resourceNames` outside a group's (`outside` in `fold.ts`) and the archive, as of this release.
  ```sql
WITH loose AS (
  SELECT p.key,
         COALESCE(p.body->>'personId' = p.key, false)
           AND EXISTS (SELECT 1 FROM people pe WHERE pe.key = p.key AND NOT pe.gone) AS own_person
    FROM players p
   WHERE NOT p.gone AND p.body->>'groupId' IS NULL
), named AS (
  SELECT l.key FROM loose l
   WHERE EXISTS (SELECT 1 FROM players o WHERE NOT o.gone AND o.key <> l.key
                   AND jsonb_path_exists(o.body::jsonb - 'personId', '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM groups r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM memberships r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM attribute_changes r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM invites r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM sessions r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM attendances r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM teams r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM next_matches r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM team_drafts r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM tallies r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM ties r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM matches r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM match_events r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM ledger r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM payment_claims r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM attachments r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM media_files r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM media r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM media_notes r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM pools r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM competitions r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM rulings r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM competition_log r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM notices_seen r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM series r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM polls r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM competition_polls r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM vouches r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM open_calls r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM reviews r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM overrides r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM group_invitations r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
    OR EXISTS (SELECT 1 FROM removed_memberships r WHERE NOT r.gone AND jsonb_path_exists(r.body::jsonb, '$.** ? (@ == $id)', jsonb_build_object('id', l.key)))
)
SELECT count(*)::int AS loose_players,
       count(*) FILTER (WHERE own_person AND key NOT IN (SELECT key FROM named))::int AS droppable,
       count(*) FILTER (WHERE key IN (SELECT key FROM named))::int AS named,
       count(*) FILTER (WHERE NOT own_person)::int AS without_own_person
  FROM loose;
  ```
- **Verify after:**
  - `SELECT count(*) FROM auth_user WHERE player_id IS NOT NULL AND person_id IS NULL;` is 0;
  - `SELECT count(*) FROM players WHERE NOT gone AND body->>'groupId' IS NULL;` is 0;
  - someone whose groupless Player was dropped signs in and sees their profile;
  - the upgrade is listed;
  - the owner signs in and out, edits a member and removes and restores one;
  - Sentry shows no 404 on `/memberships`.
- **Roll back:** to release 17. P3a reads either column and still answers the old paths.
- **Next:** the observation interval, then release 19 with a snapshot just before (decision 1).

### Release 19: P3c, stop writing the old shape

- **What it carries:**
  - who has an account, and whether they verified who they are, is read from the Person alone (`accountFactsOf`): the entry policy, the network card, the trust profile, search, joining, the claim link, the web's profile and guest badge. A Player's own `account` becomes optional (row shape 12, `reads`) and is read nowhere; it is still written, because release 18 reads it;
  - `auth_user.player_id` is no longer written (sign-up, claim, rebind, the export and the import) and no longer declared to the running build, so nothing it sends names the column release 20 drops;
  - its unique index `auth_user_player` goes (migration `20261212084546_auth_user_player_index`): an account that gave its Person up keeps a stale value, which must not refuse release 18 when it writes the column again after a rollback. One account per Person stays (`auth_user_person`).
- **Built from:** `dedc8211`.
- **Before (decision 1, 2026-12-12):** release 18 live for its observation interval with no finding, and a snapshot of production taken just before (the `pre-release` branch and the export).
- **Migration:** `20261212084546_auth_user_player_index` (no transaction: `DROP INDEX CONCURRENTLY IF EXISTS`, written to run again). Proved on a throwaway PGlite: applied, then a second run applied nothing; an account keeping a stale `player_id` no longer refuses another account taking that value, and a second account for one Person is still refused.
- **Row upgrade:** none.
- **Read-only checks before** (all expected 0):
  ```sql
  -- A Player that says verified while its Person does not: P3c would stop counting it.
  SELECT count(*) FROM players pl
   WHERE NOT pl.gone AND (pl.body->'account'->>'identityVerified')::boolean
     AND NOT EXISTS (SELECT 1 FROM people pe WHERE pe.key = pl.body->>'personId' AND NOT pe.gone
                       AND (pe.body->>'identityVerified')::boolean);
  -- A Player that says claimed with no Person behind it: P3c reads it as a guest.
  SELECT count(*) FROM players WHERE NOT gone
     AND body->'account'->>'kind' = 'claimed' AND body->>'personId' IS NULL;
  -- An account that acts with no Person: refused since release 18.
  SELECT count(*) FROM auth_user WHERE person_id IS NULL AND player_id IS NOT NULL;
  ```
- **Verify after:** the baseline; someone signs up, signs in and out; a claim link is made and used; the export runs; `SELECT indexname FROM pg_indexes WHERE indexname = 'auth_user_player'` is empty.
- **Roll back:** to release 18. It reads `person_id` alone and a Player's `account`, which P3c still writes; the index is gone, so its writes of `player_id` are never refused. Rehearsed (release 21 below): release 18 on this release's data serves and is writable, and the account probe passes on it.
- **Next:** the observation interval, then release 20 with a snapshot just before (decision 1).

### Release 20: P3d, the Player forgets `account`

- **What it carries:**
  - the Player stops writing and knowing `account` (row shape 12, `writes`): who someone is, verified or not, is their Person's alone, served or stored. A card that withholds who someone is says so by its `withheld` age band (`isGuest`);
  - `memberships` leaves the contract's resources, and the membership archive leaves the store: nothing reads, writes or loads either. The web keeps its memberships, derived from the Players;
  - the fold goes (`planFold`, `planSettle`). Its row upgrades keep their names, as every shipped entry does, and now only check: on a store of the new shape they change nothing; one that still holds a Player of the shape before P3b is refused, writing nothing (bring it forward through release 19 first);
  - the seed is written in the new shape (`seed-people.ts`): a Player of each group and a Person for each account, never a membership row. Proved equal, row for row and in order, to what the fold made of the old seed (two dates, and the suite's fixture both ways), `account` aside;
  - `auth_user.player_id` is dropped. Release 19, which this replaces, already declares `auth_user` without it.
- **Built from:** `11d70aa5`.
- **Before (decision 1, 2026-12-12):** release 19 live for its observation interval with no finding, and a snapshot of production taken just before (the `pre-release` branch and the export).
- **Migration:** `20261212092203_auth_user_player_id` (`ALTER TABLE auth_user DROP COLUMN player_id`, a catalog change, Squawk's `ban-drop-column` waived in the file with its reason). Proved on a throwaway PGlite carrying release 19's migrations and two accounts (one with a stale `player_id`): applied, a second run applied nothing, the column is gone, both accounts keep their `person_id`, and a second account for one Person is still refused (`auth_user_person`).
- **Row upgrade:** none new. The fold's entries refuse a Player without its group or standing (proved on the seed: nothing changes; with one such Player added, each refuses).
- **Read-only checks before** (all expected 0):
  ```sql
  -- An account naming a Person that is missing or gone: it could no longer act. (An account
  -- with no Person yet, someone who signed up and made no profile, is not a fault.)
  SELECT count(*) FROM auth_user u
   WHERE u.person_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM people p WHERE p.key = u.person_id AND NOT p.gone);
  -- An account still linked only by the column this release drops: past it, the link is lost.
  SELECT count(*) FROM auth_user WHERE player_id IS NOT NULL AND person_id IS NULL;
  -- A Player of the shape before P3b: the release would refuse to start.
  SELECT count(*) FROM players WHERE NOT gone AND (body->>'groupId' IS NULL OR body->'standing' IS NULL);
  -- A membership row or an archived one still live: nothing reads them since release 18.
  SELECT (SELECT count(*) FROM memberships WHERE NOT gone) + (SELECT count(*) FROM removed_memberships WHERE NOT gone);
  ```
- **Verify after:** the baseline; sign up, sign in and out, a claim link made and used, the export; `scripts/rehearse/report.mjs` `p3dAfter` reads `player_id_column` 0 and `account_dangling` 0. A Player keeps an `account` key until it is written again (`players_still_with_account` only falls). An account with no Person is not a fault: someone who signed up and made no profile yet may read, and acts once they make one.
- **Roll back:** to release 19, which reads none of what went: it never names `player_id`, reads no Player's `account` and treats it as optional. **Rehearsed** (release 21 below): P3c's build on the database this release migrated (`player_id` gone) serves and is writable. On it the organizer, an account from before the chain, read their account and wrote. They read the players' list, which held a guest Player this release had rewritten without `account`, and rewrote it. The accounts signed up earlier read themselves, and someone new signed up, which inserts an `auth_user` row with no `player_id`. Past release 19, restore.
- **Next:** release 20b, the same day, once this one is healthy. Release 21 waits for the observation interval after 20b.

### Release 20b: the rest of `staging`

- **What it carries:**
  - decision 9b: a player has an overall from their first rating (the typical one, stored), so no screen shows a derived overall in place of a stored one;
  - C25.14 decisions 10 to 12: a career's period cuts each day on its own calendar; a championship is on its own clock everywhere; a group's new zone keeps each scheduled day at the time it was set for;
  - D2 pieces 4 and 5 (the subject store and the durable outbox beside the old layer) and TanStack DB pinned at rc.1.8;
  - C22.8 part 2, steps 1 to 4: the scope declarations and the guard observing, the probes answered from memory, and `scope_heads`, kept by every typed write in the statement that already writes the subjects' heads (nothing reads it yet); the heavy readers ask named facts;
  - the light branch check (`pnpm check:branch`) and the route-tree guard in CI.
- **Built from:** `9d0dbd16`.
- **Shape:** unchanged, 12 / 12.
- **Migrations:**
  - `20261212110847_scope_heads`: one table and two `store_meta` columns with constant defaults, in a transaction. The build writes them, so it ships with them, the migration first, as release 15 did.
  - `20261212110853_probe_indexes`: seven indexes built `CONCURRENTLY`, no transaction, written to run again. They follow the scoped runner's probes (decision 17, measured at ten and a hundred times today's data: `docs/design/notes/w25-handlers-move.md` section 8).
- **Row upgrade:** none.
- **Read-only checks before:**
  ```sql
  SELECT to_regclass('public.scope_heads');   -- NULL
  ```
  Also the sizes of `sessions`, `competitions`, `players`, `attendances` and `bookings` from the baseline, since the concurrent builds follow them.
- **Verify after:**
  - both migrations are listed and no index is invalid;
  - after the first write, `SELECT scopes_seq = seq FROM store_meta WHERE id = 1` is true, and `scope_heads` has a row for the group written;
  - no `scope.outside` line in the logs other than those already listed in the note;
  - the owner rates a new player, opens a championship's page and the career of a player.
- **Roll back:** the web app, then the API, to release 20. The table, the columns and the indexes stay, unread.
- **Next:** the observation interval, then release 21 with a snapshot just before (decision 1).

### Release 21: P3e, the membership tables go

- **What it carries:** one migration dropping `memberships` and `removed_memberships`, and their declarations for Drizzle Kit. Nothing else: no contract, row or screen changes.
- **Why not with release 20:** release 19 still loads both tables (every stored resource, and the archive), so dropping them with release 20 would break release 19 between the migration and the deploy, and on a rollback to it (design section 10d).
- **Built from:** `claude/w25-person-p3e`, merged into `staging` after 20b and the log of links.
- **Before (decision 1):** release 20b live for the observation interval and the log of links healthy, a snapshot just before (the `pre-release` branch and the export).
- **Migration:** `20261212130720_membership_tables` (two `DROP TABLE`, Squawk's `ban-drop-table` waived in the file with its reason), chained after the log of links' `player_links_indexes`.
- **Row upgrade:** none.
- **Read-only checks before** (all expected 0): release 20's last check (no live row in either table); `p3dAfter` `account_dangling` 0.
- **Verify after:** the baseline; `p3eAfter` reads 0 / 0; an account signs in, writes and signs up (`scripts/rehearse/probe.mjs` on a copy; on production, by hand).
- **Roll back:** to the release before (the log of links, after 20b), which declares neither table and reads neither (rehearsed: serves, writable, the account probe passes). Past it, restore: a drop cannot be rolled back.
- **Rehearsed** on PGlite, 18, 19, 20, 20b, the log of links and 21 in order, with the account probe (`scripts/rehearse/probe.mjs`) on every release and every rollback: on each, the accounts signed in earlier read themselves, the organizer writes (their contact, and a guest Player read back through the players' list), and someone new signs up. Readings in `docs/design/notes/w25-release-rehearsal.md`, "P3e and the probe".

### C24.15 screens: linking, undoing and joining Players, and the log of links

- **What it carries:**
  - the owner's four answers of 2026-12-12 to `docs/design/notes/w25-link-players.md`;
  - a new append-only table, `player_links`: one line per link, undoing and join, read by the group's organizers and by the person a line names;
  - two named queries: the offer's summary, for the invitee alone, and the join's preview, for organizers;
  - the photo copy (`POST /api/v1/photos/{id}/copy`);
  - the screens.
- **Built from:** `claude/w25-link-players-screens`, which carries `staging` up to P3d (release 20); merged with `staging` when its turn comes.
- **Shape:** unchanged from release 20 (12 / 12). The table is new and only this release's code reads or writes it.
- **Migrations:**
  - `20261212112532_player_links`: the table, deferred keys to `groups`, `players` and `people`, added `NOT VALID`, and the append-only triggers.
  - `20261212112543_player_links_indexes`: two indexes, built concurrently.
  - Both only add, and both are dated after P3d's `20261212092203_auth_user_player_id`. They were proven on a throwaway PGlite on 2026-12-12, after all the migrations before them, never on a real database.
- **Row upgrade:** none. Links made before this release have no line: the log starts at the release.
- **Order:**
  - after release 20 (P3d): its code reads the Player as P3d leaves it (no `account`, no membership rows);
  - after C22.8 step 4 ("Not yet placed" below), wherever the owner places it: the branch carries that code (the scope guard, the probes, the writes that keep `scope_heads`), and its folders come after `20261212110847_scope_heads` and `20261212110853_probe_indexes`, its Drizzle snapshot chained on theirs;
  - independent of P3e (release 21), which only drops the membership tables; either may go first, and the branch merged second re-runs `pnpm db:check` against the other's Drizzle snapshot;
  - the migration goes before the code, as every migration does. The release before it ignores the table, so it stays a rollback target.
- **Read-only checks before:** none beyond the baseline.
- **Verify after:**
  - `SELECT count(*) FROM player_links` answers (0 right after the release);
  - an organizer's link, undoing or join on staging writes one line, and `UPDATE player_links` is refused;
  - the owner opens an invitation that offers a profile on Você and sees the group, the name, the days and the balance.
- **Roll back:**
  - to the release before; the table stays, unread;
  - drop it only with a later migration, if the log is ever abandoned.
- **Wait:** 24 hours.

### Reader: the poll's reader finds hired calls by index (C22.8 step 9a)

- **What it carries:** the poll and `/signals` read their reader from SQL (step 9a, switched on by owner decision 3 of 2026-12-13), and the statement asks for a person's hired calls through an indexed expression: the accepted applicants' ids of an open call. Without the index the statement reads every open call; with it, only the calls that hired one of the person's selves. The statement gives the same answers with or without the index, so the code may ship before the index or after it.
- **Built from:** `staging` after release 21, which holds the migration folder last.
- **Shape:** unchanged.
- **Migration:** `20261212183300_reader_calls_index`: one GIN index, `open_calls_by_accepted`, built `CONCURRENTLY`, no transaction, written to run again (owner decision 5 of 2026-12-13). Players by Person needs none: `players_by_person` (release 15's `subject_indexes`) already serves the reader. Proven on a throwaway PGlite only, never on a real database: every migration in order, `status` with no invalid index, the file run twice; on the seed and on 100 cloned groups with answers written on every call after the index was built, the old and new statements found the same calls for all 2,283 ids, with and without sequential scans, and the reader's plan reads `open_calls` through the index (`docs/design/notes/w25-handlers-move.md`, step 9a).
- **Row upgrade:** none.
- **Read-only checks before:** the size of `open_calls` from the baseline, since the concurrent build follows it.
- **Verify after:** the migration is listed and no index is invalid; a signed-in device's poll answers.
- **Roll back:** the code to the release before; the index stays, unread. Drop it only with a later `DROP INDEX CONCURRENTLY IF EXISTS` file.
- **Wait:** none beyond the baseline.

### Ids: applied command ids read by key, stored whole

- **What it carries:** owner decision 4 of 2026-12-13. A command id is remembered for ever, and no instance reads them all: each write reads its own two keys (the caller's key and the bare id) in one indexed statement, and the cache never holds them, so a cold instance's load no longer grows with every command ever applied. Ids are already stored whole: the fix to `pgArray` (C26.2) went out in the release candidate of 2026-12-12, with the per-caller ids, so production never stored one mangled. A lookup still asks both forms (`storedForms`), for previews and local stores written before the fix.
- **Built from:** `staging` after release 21.
- **Shape:** unchanged.
- **Migration:** none (proven on PGlite: 40 worlds written by the code before the fix, every applied command resent cold, all acknowledged, no table moved).
- **Verify after:** a command sent twice from the app answers the second time without a second effect; `SELECT count(*) FROM processed_commands WHERE command_id LIKE '%u001f%'` is 0.
- **Roll back:** to the release before. Ids stored whole stay; the old code finds them while warm and through the key as before.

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

## For the owner to decide

1. **Six releases instead of two for local `main`.** The two-release plan needs the four part twos reverted, which conflicts in nine files. Cutting at the existing merges needs no new code, keeps C23.6 alone as the roadmap first said, and puts each part two after its part one. Releases 1 and 2, and 4 and 5, could be joined if fewer pushes matter more.
2. **The observation interval.** Proposed: 7 days, the life of a `pre-release` branch, so the snapshot the workflow makes is still there for as long as a finding could send production back.
3. **Staging's order puts fixes behind the drops.** Releases 17 and 17b ship on release day. Their follow-ups are in 20b, which waits behind the intervals of 18, 19 and 20 (three weeks at 7 days):
   - decision 9b: until 20b, a player first rated in "Geral fica" mode gets the overall computed from that first rating stored, so the order of the first moves decides it, not the typical overall;
   - decision 12: until 20b, an organizer who changes the group's time zone (17b's setting) moves its scheduled days by the change of offset;
   - decision 11: until 20b, a championship's pages show its group's clock.

   Production's 3 groups are all on São Paulo's clock, and nobody needs to change it. The choices:
   - accept the gap;
   - hold 17b's setting until 20b;
   - ship those commits earlier as a built release. That is code which never ran in that order, so it needs its own check and rehearsal.
4. **`staging` keeps moving.** Anything merged after `9d0dbd16` with a migration, a row upgrade or a shape change gets its own row here, after 20b; the rest rides with 20b only if the owner moves its cut.
