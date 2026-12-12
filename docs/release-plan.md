# Release plan: from what production runs to `staging` and the held branches

Written 2026-12-11 for the owner to approve **one release at a time**. Nothing in this document has been run. Every push to `main`, every export, every Neon branch and every query on production waits for the owner's word, given for that release.

## What staging carries today

`staging` (`5da21de2`, 2026-12-12) holds every release below up to 16: a release of it today is cut into these, in order, each at a commit that already exists on `staging`. Each row is detailed in "The releases, in order" and "Each release".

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
11. C25.4 read half: release 10 plus `e730bfdc` cherry-picked (the one release that is built, not cut).
12. The rest of C25.4 (`01380c09`).
13. Positions by drag, read rules, named queries (`fc2db3a3`).
14. Stored overall, read half (`b57d5e0e`).
15. Stage B core, reading by subject (`58389ef4`).
16. The rest of `staging`: shape 11 / 8. It now carries C25.15 A (day polls close, row upgrade `20261211_polls_closed`, reads 10) and the C25.14 learn half (groups read a time zone, reads 11), with the migration `subject_heads_by_version`. Nothing else on `staging` has added a migration, a row upgrade or a shape change. The log of links (`claude/w25-link-players-screens`, the row "Links" below) is built on the final Person and Player model and ships after release 20, with its own two migrations.

Then the held branches, in this order, each merged with `staging` when its turn comes and re-checked:

- C25.15 B, a poll stores its deadline: `claude/w25-poll-close-write` (writes 10).
- Release 17, the stored overall write half: `claude/w25-stored-overall-write` (11 / 10 once merged with `staging`).
- The C25.14 write half, a group sets its time zone: `claude/w25-group-zone-write` (11 / 11, row upgrade `20261211_group_time_zone`).
- Release 18, Person and Player P3b: `claude/w25-person-p3b-2`, merged on top of the zone write half (at least 11 / 11).
- P3c: built (`claude/w25-person-p3c`). P3d: built (`claude/w25-person-p3d`). The membership tables drop one release after P3d (P3e, release 21, design section 10d).

The rehearsal ran this order (B, then 17, then the zone write half) with release 16 cut earlier, before the zone learn half; the learn half rode in 17 there instead. Release 18 is being rerun on top of the zone write half.

## Open before release (from the local rehearsal, 2026-12-12)

The whole chain, production through release 18, was rehearsed on a local PGlite copy of production's shape (`scripts/rehearse.ps1`; results and steps in `docs/design/notes/w25-release-rehearsal.md`). Releases 1 to 17 ran clean. Four questions stay open:

1. **Release 18 stops on someone with an account and no group.** P2 (release 9) makes their Person but leaves their old groupless Player row, and `20261212_person_player_settled` refuses it ("player ... has no group"), writing nothing. The seed has such a person on purpose (a newcomer on their first day); production very likely has some. **Decided by the owner on 2026-12-12: drop it** (release 18 below), accepting that a rollback to 17 leaves such a person unable to answer a call or show a card until the roll forward. **Production today:** 0 such accounts (2 accounts, both with a live membership).
2. **Release 12 leaves sessions without a duration, as it should (settled).** `20261211_session_duration` rewrites only sessions holding one of the old times (`endsAt`, `startedAt`, `endedAt`). Production's 7 sessions hold none of them and no `durationMinutes`: the upgrade skips all 7 and they keep a start with no duration, which every reader accepts ("duration unsaid"; a poll's deadline counts from the start). The plan's "every session with a duration" was wrong and now reads "no `old_times`". The rehearsal data already has this case: 23 of its 24 sessions are like production's.
3. **Production's store engine** (decision 3 below): answered, **`typed`** (2026-12-12). The SQL checks in this plan, written for the typed tables, apply as they are. A store seeded or imported locally starts on `rows`; the rehearsal moved it to `typed` first, as production is.
4. **The C25.14 zone learn half must go live before its write half.** The write half (`claude/w25-group-zone-write`, shape 11 / 11, row upgrade `20261211_group_time_zone`) refuses itself after release 17 as built in the rehearsal (writes 11 over reads 10): "writes 11 is above the reads 10 of the release it replaces". Rolled back to that release 17 the store is not writable (stored 11, reads 10). The learn half (`182bbea8` on `staging`, reads 11) must be live first. Taken from `staging` today it rides with release 16; the rehearsal carried it inside release 17 (11 / 10) and every check passed (below, "Not yet placed").

## Where things stand

- **Production** runs `73e808bf` (pushed 2026-12-09). It reads shape 4 and writes shape 1; its stored rows are of shape 1.
- **Production's counts** (read-only, 2026-12-12, on the owner's word):
  - engine `typed`, stored shape 1, rows current; 13 migrations applied, no row upgrade recorded; no `people` table (production is before P2, release 9);
  - 2 accounts, both with `player_id` and a live membership, so no account without a group;
  - 3 groups, none with `timeZone` (the C25.14 write half fills all 3);
  - 85 players, none carrying `groupId`; 87 memberships; 0 removed memberships;
  - polls: 0 open, 0 to close (C25.15 A's `20261211_polls_closed` will close none);
  - 7 sessions: none with `endsAt`, `startedAt`, `endedAt` or `durationMinutes` (release 12's upgrade changes none, open question 2).
- **Local `main`** (`b05445ef`) holds 104 commits that never shipped: waves 20 to 24. The owner decided on 2026-12-10 that they go out as two releases: everything except the "part twos", then the part twos. Release one cannot be built cleanly: reverting the four part-two merges on today's local `main` conflicts in nine files (`public-view.ts`, `group.ts`, `account.ts`, `store.ts`, `upgrades.ts`, a money and trust test and two docs), so it would be new hand-written code that never ran. This plan therefore ships local `main` as **six releases cut at its own merge commits**, in the order they were merged. Every cut is a commit that already exists, each part two lands after its part one, and no code is reverted. This replaces the two-release decision, for the owner to confirm.
- **`staging`** (`5da21de2` today) holds local `main` plus wave 25, the Person and Player work up to P3a, C25.15 A and the C25.14 learn half ("What staging carries today" above).
- **Held branches** wait for releases before them: `claude/w25-poll-close-write` (C25.15 B), `claude/w25-stored-overall-write` (the stored overall, write half), `claude/w25-group-zone-write` (the C25.14 write half) and `claude/w25-person-p3b-2` (Person and Player P3b). P3c is built on `claude/w25-person-p3c` and P3d on `claude/w25-person-p3d`, on top of it; they join the queue after P3b. P3e (one migration) is built once P3d is live.

## The releases, in order

"Shape" is `rowShape` (reads / writes) in `apps/api/src/store.ts`. The release refuses itself when its writes are above the reads of the release it replaces. "Wait" is how long the release should be live and healthy before the next one goes.

| # | Release | Built from | Shape | SQL migrations | Row upgrades | Export and Neon branch | Wait before next |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Waves 20 and 21: scoped reads, the feed, billing part two | `b0a71de2` | 5 / 4 | none | `20261209_billing_unset` | Yes, both | 24 h |
| 2 | Seed photos out, time-ordered ids, the strict release pipeline | `d63095cf` | 5 / 4 | none | none | Export | 1 h, healthy |
| 3 | Simulated identity checks refused (C23.6), alone | `27a13bd3` | 5 / 4 | none | `20261210_identity_unverified` | Yes, both | 24 h |
| 4 | Mock out of builds, Sentry code, hired keeper, C20.10 read half | `34a8ac39` | 6 / 4 | none | none | Export | 24 h |
| 5 | Wave 23 and the part twos of C20.10 and C21.17, C21.19 read half | `f2281164` | 6 / 6 | none | none | Export | 48 h |
| 6 | C21.19 part two, the career, wave 24 | `b05445ef` (local `main`) | 6 / 6 | `payment_claims` (the first ever) | none | Yes, both | 24 h |
| 7 | Person and Player P1: the migration | `45a8638c` | 6 / 6 | `person_player`, `validate_person_player_check`, `person_player_indexes` (concurrent) | none | Yes, both | 1 h, healthy |
| 8 | P1: the readers, with `e1f21579` (`linkedAt`) | `e1f21579` | 7 / 6 | none | none | Export | 24 h |
| 9 | Person and Player P2 | `382c0252` | 7 / 7 | none | `20261211_person_player` | Yes, both | 72 h |
| 10 | Person and Player P3a | `45d29759` | 7 / 7 | none | `20261211_person_player_second` | Yes, both | 24 h |
| 11 | C25.4 read half (sessions learn a duration) | To build: release 10 plus `e730bfdc` cherry-picked | 8 / 7 | none | none | Export | 24 h |
| 12 | The rest of C25.4 (a start and a duration) | `01380c09` | 8 / 8 | none | `20261211_session_duration` | Yes, both | 24 h |
| 13 | Positions by drag; read rules; named queries | `fc2db3a3` | 8 / 8 | none | none | Export | 24 h |
| 14 | Stored overall, read half | `b57d5e0e` | 9 / 8 | none | none | Export | 24 h |
| 15 | Stage B core: reading by subject | `58389ef4` | 9 / 8 | `subjects`, `subject_indexes` (concurrent) | none | Yes, both | 24 h |
| 16 | The rest of `staging`, with C25.15 A and the C25.14 learn half | `staging` at the time | 11 / 8 | `subject_heads_by_version` | `20261211_polls_closed` | Yes, both | 24 h |
| 17 | Stored overall, write half (held) | `claude/w25-stored-overall-write`, merged with `staging` | 11 / 10 | none | `20261211_stored_overall` | Yes, both | 72 h |
| 18 | Person and Player P3b (held) | `claude/w25-person-p3b-2`, merged on top of the C25.14 write half | 11 / 11 | `person_id_backfill` | `20261212_person_player_settled` | Yes, both | 7 days |
| 19 | P3c: stop writing what only the old shape read | `claude/w25-person-p3c`, merged on top of release 18 | 12 / 11 | `20261212084546_auth_user_player_index` (drops an index) | none | Yes, both | 7 days |
| 20 | P3d: the Player forgets `account`; `auth_user.player_id` goes | `claude/w25-person-p3d`, merged on top of release 19 | 12 / 12 | `20261212092203_auth_user_player_id` (drops a column) | none (the fold's entries refuse a store of the old shape) | Yes, both | 7 days |
| Links | C24.15 screens: linking, undoing and joining Players, the log of links (held) | `claude/w25-link-players-screens`, merged with `staging` | unchanged | `player_links`, `player_links_indexes` (concurrent) | none | Yes, both | 24 h |
| 21 | P3e: the membership tables go | to build: one migration, on top of release 20 | 12 / 12 | drops `memberships`, `removed_memberships` | none | Yes, both | - |

Twenty releases. Each one is a single push to `main`, which makes two Vercel production deployments (the API, then the web app). The free plan allows about 100 deployments a day, so the quota is not the limit; the waits are. A release that fails and is pushed again costs another two.

Release order is forced by three things:

1. **The row-shape guard.** A release may write only what the release it replaces reads. So every "learn" release (reads rises) goes live before its "write" release (writes rises). These are production before 1, 1 before 5 (C21.17), 4 before 5 (C20.10), 8 before 9, 11 before 12, and 14 before 17. C21.19 has no shape number, but its part two (release 6) also waits for its read half (release 5).
2. **Migrations before readers.** The Person and Player migration ships alone (7) before the code that reads the new columns (8).
3. **Rollback targets.** A release that removes something (P3a, P3b, P3c, P3d, P3e) only goes once the release before it can no longer be rolled back to.

## The dress rehearsal on a copy of production (before release 1)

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
- **Before it runs:** the step table in `scripts/rehearse.ps1` must name the commits this plan
  will ship. Today it names the 2026-12-12 rehearsal's commits.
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

`.github/workflows/release.yml` runs when the owner starts it on `main` ("Run workflow"; from the release that carries that trigger, 2026-12-11; that release itself runs on its push), one at a time and never cancelled (`docs/operations.md`, "Deploying"):

1. It refuses to start if any of its secrets is missing.
2. It lints, builds, type-checks and runs the money and trust suite.
3. It asks the live API which commit production runs, then runs `pnpm db:check` against it: the migration chain, and the row-shape guard above.
4. For migrations production lacks, it runs Squawk and a rehearsal on a one-day copy of production (`rehearsal/main-<run>`, deleted afterwards).
5. If the release carries a migration or changes `upgrades.ts`, it makes a Neon branch `pre-release/<commit>` and keeps it for 7 days. That branch is the way back.
6. It **migrates production before the deploy**.
7. It deploys the API without its public address, then **runs the row upgrades through the new API** (`migrate.mjs upgrade`). A throwing upgrade writes nothing and stops the release, with nothing promoted.
8. It checks the new API's health (`current`, this commit, nothing pending), then promotes the API.
9. It builds the web app, checks that the build holds nothing of the prototype, sends source maps to Sentry, deploys and checks the home page, then promotes the web app.
10. If anything fails after a promotion, it rolls back the web app first and then the API. The database stays migrated.

A push runs the workflow file of the commit pushed. Release 1 still carries the workflow from before C23.2, which checks less (no fail-closed start, no page check). From release 2 on, the workflow is the strict one described above, and release 2 is its first real run (its section names the steps to watch).

## The same for every release

### Before

1. **The owner's word** for this release, after reading its section below.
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

- **The web app misbehaves:** Instant Rollback in the web project (`vercel rollback`). The API of this release serves the web app before it.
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
- **Wait:** 24 hours.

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
- **Wait:** an hour of health.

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
- **Wait:** 24 hours.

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
- **Wait:** 24 hours.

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
- **Wait:** 48 hours. C21.19's part two (release 6) must only ship once this release is the oldest anyone could roll back to, and every open tab has reloaded onto it.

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
- **Wait:** 24 hours.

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
- **Wait:** an hour of health, then release 8. It may go the same day.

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
- **Wait:** 24 hours. P2's rollback target must be this release, live everywhere.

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
- **Wait:** 72 hours. P3a only goes once nobody would roll back to P1.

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
- **Wait:** 24 hours.

### Release 11: sessions learn a duration (C25.4, read half)

- **What it carries:** the contract and the API learn a session's `durationMinutes` (reads 8). Nothing writes it yet.
- **To build:** `release/11` from `main` after release 10, with `e730bfdc` cherry-picked. That commit was cut before P2 and P3a, so it cannot ship as itself. It touches only `apps/api/src/store.ts` and `packages/domain/src/session.ts`. Check that `git diff 45d29759 release/11` shows only those two files. The commit that ships must stay on `main`: release 12's `db:check` compares with it (`SHAPE_BASE`), and compared with `45d29759` instead it fails.
- **Read-only checks:** the baseline.
- **Verify after:** health, and the owner opens a pelada.
- **Roll back:** to release 10.
- **Wait:** 24 hours.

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
- **Wait:** 24 hours.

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
- **Wait:** 24 hours.

### Release 14: the stored overall, read half

- **What it carries:** attributes may carry a stored `overall` (reads 9). Nothing writes it yet. It ships alone.
- **Built from:** `b57d5e0e`.
- **Read-only checks:** the baseline.
- **Verify after:** health; the players table and a player's card look as before.
- **Roll back:** to release 13.
- **Wait:** 24 hours. It must be live before release 17.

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
- **Wait:** 24 hours.

### Release 16: the rest of `staging`

- **What it carries, today:**
  - C24.3 (the invite page shows who is going);
  - C22.5 part one (served history pages and their filters, poll backoff);
  - C24.21 (a player hired through a call reads that day; a feed leak fixed);
  - C22.3 batches 1 and 2 (`groupForm`, `myGroups` and `groupMoney` by subject, ETags);
  - C22.4 part one (the signals port, off: `SIGNALS` is unset, so production publishes nothing);
  - C24.22 (pelada and championship pages act as the viewer's Player in the page's group).
  - C24.23 (every page outside the sidebar's group reads as the viewer there; championship media for members) and C22.5's history pages read as the reader.

  Anything merged into `staging` after today rides here. Before this release, the coordinator lists what came in and checks it for a migration, a row upgrade or a shape change. Any of those gets its own release.
- **Built from:** `staging` at the time.
- **Migration:** `20261211230000_subject_heads_by_version`. It came in after this plan was written; the rehearsal ran it cleanly.
- **Read-only checks:** the baseline.
- **Verify after:**
  - the migration is listed and no index is invalid;
  - the owner opens an invite page, Você, Descobrir, the caixa and a pelada.
- **Roll back:** to release 15.
- **Wait:** 24 hours.

### Release 17: the stored overall, write half (held branch)

- **What it carries:** each player's overall is stored as its own number (C25.3, 2.3), and writes rise to 9.
- **Built from:** `claude/w25-stored-overall-write` (`c5fd8077` today), merged with `staging` only after release 14 is live, then re-checked.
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
  - `shape` is 9, or 10 when C25.15 B went before it (as in the rehearsal);
  - the owner compares a few players' overalls with a screenshot taken before.
- **Roll back:** to release 16, which reads shape 9.
- **Wait:** 72 hours.

### Release 18: Person and Player P3b, the API lets go (held branch)

- **What it carries:**
  - a migration fills `auth_user.person_id` from `player_id` where it is empty;
  - `memberships` and the archive are no longer served;
  - `updateMember`, `updatePlayerDetails`, `setPlayerCode` and `addExistingPlayer` are gone;
  - handlers read member Players only, and the API reads `person_id` alone;
  - an upgrade drops the groupless Player P2 left beside an account in no group (it shares its Person's id and nothing names it), and refuses the release if any other Player lacks a group or a standing.
  - the network knows a Person (`networkSubjectOf`): an account with a Person and no Player (every sign-up from P3b, and whoever the drop leaves so) answers calls, gets a card and is vouched for.

  The rehearsal's finding 1 (`w25-release-rehearsal.md`) is why the drop exists. Rehearsed from `after-r17` (`w25-p3b-settle-C24.16.md`): the count read 1 / 1 / 0 / 0 before and 0 after, the upgrade wrote 1 row, `health` current. **Rolled back to 17**, someone dropped signs in and edits their contact and availability, but cannot answer a call and has no card: as anyone who signed up on 17 itself, whose sign-up also writes a Person only. Rolling forward restores it. Rehearsed again on 17 with the zone write half (`89872cf9`), with the same counts and the same rollback.

  **Decided by the owner on 2026-12-12:** drop the groupless Player, and accept that rollback limit: after a rollback of release 18 such a person signs in and saves their contact, but answering a call is refused and their card is missing until release 18 is back. Still open: the read-only count of such people in production (the `loose_players` check above), on the owner's word.

  The branch's hand-over is `w25-person-p3b-C24.16.md`, and its PGlite proof ran in release order.
- **Built from:** `claude/w25-person-p3b-2` (`8f2338ea` today), merged with `staging` again and the proof run again. If `staging` gained a migration, its backfill folder is renamed and re-parented after it.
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
- **Wait:** 7 days, the life of its `pre-release` branch. P3c goes only when nobody would roll back to P3a.

### Release 19: P3c, stop writing the old shape (built on a branch)

- **What it carries:**
  - who has an account, and whether they verified who they are, is read from the Person alone (`accountFactsOf`): the entry policy, the network card, the trust profile, search, joining, the claim link, the web's profile and guest badge. A Player's own `account` becomes optional (row shape 12, `reads`) and is read nowhere; it is still written, because release 18 reads it;
  - `auth_user.player_id` is no longer written (sign-up, claim, rebind, the export and the import) and no longer declared to the running build, so nothing it sends names the column release 20 drops;
  - its unique index `auth_user_player` goes (migration `20261212084546_auth_user_player_index`): an account that gave its Person up keeps a stale value, which must not refuse release 18 when it writes the column again after a rollback. One account per Person stays (`auth_user_person`).
- **Built from:** `claude/w25-person-p3c`, cut from `claude/w25-person-p3b-2`; merged into `staging` after release 18's branch, and released only once release 18 is no longer a rollback target.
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
- **Roll back:** to release 18. It reads `person_id` alone and a Player's `account`, which P3c still writes; the index is gone, so its writes of `player_id` are never refused.
- **Wait:** 7 days and the observation interval. Release 20 goes only when nobody would roll back to 18.

### Release 20: P3d, the Player forgets `account` (built on a branch)

- **What it carries:**
  - the Player stops writing and knowing `account` (row shape 12, `writes`): who someone is, verified or not, is their Person's alone, served or stored. A card that withholds who someone is says so by its `withheld` age band (`isGuest`);
  - `memberships` leaves the contract's resources, and the membership archive leaves the store: nothing reads, writes or loads either. The web keeps its memberships, derived from the Players;
  - the fold goes (`planFold`, `planSettle`). Its row upgrades keep their names, as every shipped entry does, and now only check: on a store of the new shape they change nothing; one that still holds a Player of the shape before P3b is refused, writing nothing (bring it forward through release 19 first);
  - the seed is written in the new shape (`seed-people.ts`): a Player of each group and a Person for each account, never a membership row. Proved equal, row for row and in order, to what the fold made of the old seed (two dates, and the suite's fixture both ways), `account` aside;
  - `auth_user.player_id` is dropped. Release 19, which this replaces, already declares `auth_user` without it.
- **Built from:** `claude/w25-person-p3d`, on top of `claude/w25-person-p3c`; merged into `staging` after it, and released only once release 19 is no longer a rollback target.
- **Before (decision 1, 2026-12-12):** release 19 live for its observation interval with no finding, and a snapshot of production taken just before (the `pre-release` branch and the export).
- **Migration:** `20261212092203_auth_user_player_id` (`ALTER TABLE auth_user DROP COLUMN player_id`, a catalog change, Squawk's `ban-drop-column` waived in the file with its reason). Proved on a throwaway PGlite carrying release 19's migrations and two accounts (one with a stale `player_id`): applied, a second run applied nothing, the column is gone, both accounts keep their `person_id`, and a second account for one Person is still refused (`auth_user_person`).
- **Row upgrade:** none new. The fold's entries refuse a Player without its group or standing (proved on the seed: nothing changes; with one such Player added, each refuses).
- **Read-only checks before** (all expected 0):
  ```sql
  -- An account with no Person: it could no longer act.
  SELECT count(*) FROM auth_user u
   WHERE NOT EXISTS (SELECT 1 FROM people p WHERE p.key = u.person_id AND NOT p.gone);
  -- A Player of the shape before P3b: the release would refuse to start.
  SELECT count(*) FROM players WHERE NOT gone AND (body->>'groupId' IS NULL OR body->'standing' IS NULL);
  -- A membership row or an archived one still live: nothing reads them since release 18.
  SELECT (SELECT count(*) FROM memberships WHERE NOT gone) + (SELECT count(*) FROM removed_memberships WHERE NOT gone);
  ```
- **Verify after:** the baseline; sign up, sign in and out, a claim link made and used, the export; `scripts/rehearse/report.mjs` `p3dAfter` reads `player_id_column` 0 and `account_without_person` 0. A Player keeps an `account` key until it is written again (`players_still_with_account` only falls).
- **Roll back:** to release 19, which reads none of what went: it never names `player_id`, reads no Player's `account` and treats it as optional. Past it, restore.
- **Wait:** 7 days and the observation interval. Release 21 goes only when nobody would roll back to 19.

### Release 21: P3e, the membership tables go (to build)

- **What it carries:** one migration dropping `memberships` and `removed_memberships`, and their declarations for Drizzle Kit (`retiredMemberships`, `removedTable`). Nothing else.
- **Why not with release 20:** release 19 still loads both tables (every stored resource, and the archive), so dropping them with release 20 would break release 19 between the migration and the deploy, and on a rollback to it (design section 10d).
- **Before (decision 1):** release 20 live for its observation interval, a snapshot just before; the third read-only check of release 20 still 0.
- **Way back:** restore. A drop cannot be rolled back.

## Not yet placed: for the owner to place

### C22.8 part 2, step 4: the scopes' heads and the probes' indexes (held)

- **What it carries:** each typed write also keeps `scope_heads` (each stored scope's last write) and `store_meta.scopes_seq` / `scopes_floor`, in the statement that already writes the subjects' heads. Nothing reads them yet. Beside it, the indexes the scoped runner's probes ask for (decision 17, measured at ten and a hundred times today's data: `docs/design/notes/w25-handlers-move.md` section 8).
- **Built from:** `claude/w25-c22-8-scope-heads`, merged with `staging` at the time and re-checked. It also carries steps 1 to 3 of C22.8 part 2 (the scope declarations, the guard observing, the probes from memory), which change no answer.
- **Shape:** unchanged.
- **Migrations:**
  - `20261212110847_scope_heads`: one table and two `store_meta` columns with constant defaults, in a transaction. The build writes them, so it ships with them, the migration first, as release 15 did.
  - `20261212110853_probe_indexes`: seven indexes built `CONCURRENTLY`, no transaction, written to run again.
- **Row upgrade:** none.
- **Read-only checks before:**
  ```sql
  SELECT to_regclass('public.scope_heads');   -- NULL
  ```
  Also the sizes of `sessions`, `competitions`, `players`, `attendances` and `bookings` from the baseline, since the concurrent builds follow them.
- **Verify after:**
  - both migrations are listed and no index is invalid;
  - after the first write, `SELECT scopes_seq = seq FROM store_meta WHERE id = 1` is true, and `scope_heads` has a row for the group written;
  - no `scope.outside` line in the logs other than those already listed in the note.
- **Roll back:** the web app, then the API, to the release before. The table, the columns and the indexes stay, unread.
- **Wait:** 24 hours.

### C25.15 A: day polls close by themselves, and learn a stored deadline

- **What it carries:**
  - polls close 48 hours after their day ends, or at their stored `closesAt` once B writes one;
  - organizers may close them earlier (`closePoll`);
  - votes past the deadline are refused;
  - a request closes the overdue polls of its reader's own groups, at most once a minute per reader (`apps/api/src/polls.ts`).
- **Built from:** `claude/w25-poll-close`, merged with `staging` at the time.
- **Shape:** 10 / 8. It reads `closesAt` (shape 10) but writes none.
- **Migrations:** none.
- **Row upgrade:** `20261211_polls_closed`. Every open poll of a finished day closes at release, with the votes it holds (the owner, 2026-12-11). A day still inside its 48 hours at release loses the rest of its vote.
- **Order:** after release 12, whose row upgrade gives every day its duration. Before it, a day with only the old end time would get a deadline counted from its start, 48 hours early. It can ride with release 16 or follow it.
- **Read-only checks before:**
  ```sql
  SELECT count(*) FILTER (WHERE p.body->>'status' = 'open') AS open,
         count(*) FILTER (WHERE p.body->>'status' = 'open' AND s.body->>'status' = 'finished') AS to_close
    FROM polls p JOIN sessions s ON s.key = p.session_id WHERE NOT p.gone;
  ```
- **Verify after:**
  - `to_close` is 0, and `open` counts only polls of days not finished;
  - `shape` reads 10;
  - the owner opens the resenha of the last pelada and sees "Votação encerrada", with its best of the day counted in the group's numbers.
- **Roll back:** to the release before. Closed polls stay closed: the release before reads them as it always did, and nothing reopens a poll.
- **Wait:** 24 hours.

### C25.15 B: a poll stores its deadline (held branch, only after A is live)

- **What it carries:** `finishSession` stores the poll's `closesAt`: 48 hours after the later of the day's end and the finish, so a day finished days late still gets its 48 hours of votes. Writes rise to 10. A deadline once stored does not move with the day's times.
- **Built from:** `claude/w25-poll-close-write`, merged with `staging` only after A is live, then re-checked. It is not merged into `staging` before then.
- **Migrations:** none. **Row upgrade:** none. Polls opened before it have no `closesAt` and keep the deadline derived from their day.
- **Read-only checks before:** `shape` on the live API reads 10.
- **Verify after:**
  - `shape` is 10 / 10;
  - a pelada finished after this release has a poll whose `closesAt` is 48 hours after its finish or its end, whichever is later.
- **Roll back:** to A, which reads `closesAt`.
- **Wait:** 24 hours.

### C25.14: a group sets its time zone, write half (held branch)

- **What it carries:** an organizer sets the group's time zone (`setGroupTimeZone`); writes rise to 11.
- **Built from:** `claude/w25-group-zone-write` (`1b6971bf` today), merged after the write halves of shapes 9 and 10 (release 17 and C25.15 B), then re-checked.
- **Order:** after a release that reads shape 11. The learn half (`182bbea8`) is on `staging`, so it rides with release 16 (11 / 8); release 17 merged with `staging` is then 11 / 10. Before P3b (release 18), whose branch must then be merged on top of it.
- **Migrations:** none. **Row upgrade:** `20261211_group_time_zone`: every group without a zone gets `America/Sao_Paulo`, the zone it was already read in, so nothing visibly changes.
- **Read-only checks before:**
  ```sql
  SELECT count(*) AS groups, count(*) FILTER (WHERE body ? 'timeZone') AS with_time_zone FROM groups WHERE NOT gone;
  ```
- **Verify after:**
  - `with_time_zone` equals `groups`;
  - `shape` is 11 / 11;
  - the owner opens the caixa and a pelada and sees the same days and times as before.
- **Roll back:** to the release before, which reads 11 and stays writable.
- **Rehearsed** (2026-12-12): release 17 with the learn half (`9c2c5808`, shape 11 / 10, over B) then this release (`89872cf9`): 4 of 4 groups filled, health current, rollback writable.
- **Wait:** 24 hours.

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

## For the owner to decide

1. **Six releases instead of two for local `main`.** The two-release plan needs the four part twos reverted, which conflicts in nine files. Cutting at the existing merges needs no new code, keeps C23.6 alone as the roadmap first said, and puts each part two after its part one. Releases 1 and 2, and 4 and 5, could be joined if fewer pushes matter more.
2. **The waits above are proposals.** 48 h, 24 h, 72 h and 7 days are chosen so each "learn" release, and each release before a removal, has served every open tab and is a safe place to roll back to.
3. **Production's store engine** (`rows` or `typed`) decides which form of the SQL checks applies. Answered 2026-12-12: `typed`.
4. **`staging` keeps moving.** Releases 12 to 14 are re-checked against it when their turn comes, and anything new with a migration, a row upgrade or a shape change gets its own row in this table.
