# Release plan: from what production runs to `staging` and the held branches

Written 2026-12-11 for the owner to approve **one release at a time**. Nothing in this document has been run. Every push to `main`, every export, every Neon branch and every query on production waits for the owner's word, given for that release.

## Where things stand

- **Production** runs `73e808bf` (pushed 2026-12-09). Its rows are of shape 4 (it reads shape 4 and writes shape 1).
- **Local `main`** (`b05445ef`) holds 104 commits that never shipped: waves 20 to 24. The owner decided on 2026-12-10 that they go out as two releases: everything except the "part twos", then the part twos.
- **`staging`** (`ce7fb29e` today) holds local `main` plus wave 25 and the Person and Player work up to P3a.
- **Held branches** wait for releases before them: `claude/w25-stored-overall-write` (the stored overall, write half) and `claude/w25-person-p3b` (Person and Player P3b). P3c and P3d are designed (design 6.3 on the P3b branch) but not built.

## The releases, in order

"Shape" is `rowShape` (reads / writes) in `apps/api/src/store.ts`. The release refuses itself when its writes are above the reads of the release it replaces. "Wait" is how long the release should be live and healthy before the next one goes.

| # | Release | Built from | Shape | SQL migrations | Row upgrades | Export and Neon branch | Wait before next |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Local `main` without the part twos | To build: `b05445ef` with four merges reverted | 6 / 1 | `payment_claims` (the first ever) | `20261210_identity_unverified` (C23.6) | Yes, both | 48 h |
| 2 | The part twos | To build: release 1 with the four reverts reverted (same tree as `b05445ef`) | 6 / 6 | none | `20261209_billing_unset` | Yes, both | 24 h |
| 3 | Person and Player P1: the migration | `45a8638c` | 6 / 6 | `person_player`, `validate_person_player_check`, `person_player_indexes` (concurrent) | none | Yes, both | 1 h, healthy |
| 4 | P1: the readers, with `e1f21579` (`linkedAt`) | `e1f21579` | 7 / 6 | none | none | Export | 24 h |
| 5 | Person and Player P2 | `382c0252` | 7 / 7 | none | `20261211_person_player` | Yes, both | 72 h |
| 6 | Person and Player P3a | `45d29759` | 7 / 7 | none | `20261211_person_player_second` | Yes, both | 24 h |
| 7 | C25.4 read half (sessions learn a duration) | To build: release 6 plus `e730bfdc` cherry-picked | 8 / 7 | none | none | Export | 24 h |
| 8 | The rest of C25.4 (a start and a duration) | `01380c09` | 8 / 8 | none | `20261211_session_duration` | Yes, both | 24 h |
| 9 | Positions by drag; read rules; named queries | `fc2db3a3` | 8 / 8 | none | none | Export | 24 h |
| 10 | Stored overall, read half | `b57d5e0e` | 9 / 8 | none | none | Export | 24 h |
| 11 | Stage B core: reading by subject | `58389ef4` | 9 / 8 | `subjects`, `subject_indexes` (concurrent) | none | Yes, both | 24 h |
| 12 | The rest of `staging` | `staging` at the time | 9 / 8 | none today | none today | Export | 24 h |
| 13 | Stored overall, write half (held) | `claude/w25-stored-overall-write`, merged with `staging` | 9 / 9 | none | `20261211_stored_overall` | Yes, both | 72 h |
| 14 | Person and Player P3b (held) | `claude/w25-person-p3b`, merged with `staging` | 9 / 9 | `person_id_backfill` | `20261212_person_player_settled` | Yes, both | 7 days |
| 15 | P3c: stop writing what only the old shape read | not built | - | none | none | Export | 7 days |
| 16 | P3d: the old tables go | not built | - | drops `memberships`, `removed_memberships`, `auth_user.player_id` | none | Yes, both | - |

Sixteen releases. Each one is a single push to `main`, which makes two Vercel production deployments (the API, then the web app). The free plan allows about 100 deployments a day, so the quota is not the limit; the waits are. A release that fails and is pushed again costs another two.

Release order is forced by three things:

1. **The row-shape guard.** A release may write only what the release it replaces reads. So every "learn" release (reads rises) goes live before its "write" release (writes rises). These are 1 before 2, 4 before 5, 7 before 8, and 10 before 13.
2. **Migrations before readers.** The Person and Player migration ships alone (3) before the code that reads the new columns (4).
3. **Rollback targets.** A release that removes something (P3a, P3b, P3c, P3d) only goes once the release before it can no longer be rolled back to.

## How a release runs

`.github/workflows/release.yml` runs on every push to `main`, one at a time and never cancelled (`docs/operations.md`, "Deploying"):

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

Release 1 is the **first real run** of this workflow (C23.2 made it strict and it has never run on GitHub). Watch these steps by name:

- "Everything the release needs is set";
- `shape.ok` with the base equal to production's commit;
- "Which migrations are new to production";
- "The new web app must draw its home page".

## The same for every release

### Before

1. **The owner's word** for this release, after reading its section below.
2. **Build the release commit, if the table says "to build".** Then run `pnpm check` on it and `SHAPE_BASE=<the commit production runs> pnpm db:check` from `apps/api`. For a release that is an existing commit, check out that commit and run the same two commands.
3. **Production is healthy.** From `apps/api`, with the production variables of `docs/operations.md`, run `node scripts/backend.mjs health --expect current`.
4. **Read-only checks.** These are the baseline queries below plus the release's own. The owner runs them, or gives the word for them to be run, on the production database in Neon's SQL editor. They only read.
5. **An export**, where the table says so:
   ```powershell
   node scripts/backend.mjs export --out "$HOME\app-fut-exports\before-release-<n>.ndjson"
   ```
   It is the copy no vendor holds. Keep it with the earlier ones.
6. **A Neon branch**, where the table says "both". The release makes `pre-release/<commit>` itself when it carries a migration or a row upgrade. Name it in the release notes. Make one by hand (`before-release-<n>`) only if the owner wants a second copy.
7. **Push once:** `git push origin <release commit>:main`. A release after release 2 is a `--no-ff` merge of the commit named in the table into `main`. After merging, check that `git diff <commit> main` prints nothing (the built releases say what to compare instead).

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

The per-release queries read the typed tables (`players`, `memberships`, `groups`, `people` and so on, each with `key`, `gone` and a `body` in JSON). If the first query says `engine = 'rows'`, stop and ask for the queries in the `store_rows` form first.

### After

1. The workflow run is green, and its summary names the migrations and upgrades it ran.
2. `node scripts/backend.mjs health --expect current --commit <release commit>` passes.
3. The site loads, signed in, on a phone and on a computer. The owner opens the screens named in the release's section.
4. Sentry shows no new error in the first hour.
5. The baseline SQL again: the migrations and upgrades listed, `shape` as expected, no invalid index. Then the release's own "after" queries.

### Rolling back (`docs/operations.md`, "Rolling back")

- **The web app misbehaves:** Instant Rollback in the web project (`vercel rollback`). The API of this release serves the web app before it.
- **The API misbehaves:** roll back the web app first, then the API. Never the API alone while this release's web app is promoted.
- **A migration failed:** nothing to do. It left nothing, and the release stopped before deploying. Fix it in a new commit.
- **A migration or row upgrade was wrong:** a fix forward, or a restore from `pre-release/<commit>` (kept 7 days) or from the export (`docs/operations.md`, "Restoring").
- **Writes answer 503 `outdated` after a rollback:** the rollback went below the shape the store now holds. Roll forward again.

A rollback never touches the database.

## Each release

### Release 1: local `main` without the part twos

- **What it carries:** everything on local `main` (waves 20 to 24) except the four "part twos". That includes:
  - scoped reads (C20.7);
  - the stepped-flow bottom nav and the "?" help;
  - the Descobrir feed paged from the API;
  - the seed photos and mock backend out of real builds (C23.1, C23.11);
  - time-ordered ids (C22.1);
  - the strict release pipeline (C23.2);
  - simulated identity checks refused (C23.6);
  - Sentry in the code (C23.8, C24.12) and browser source maps (C24.18);
  - the hired keeper's page (C21.20);
  - C20.10 release one (a minor's `adultFrom` is read);
  - the uptime check and the prototype build check;
  - unfinished areas hidden (C23.7);
  - the money and trust suite (C23.9);
  - team drafts and open calls scoped (C21.22, C21.21);
  - a taken id refused (C23.12) and rate limits (C23.3);
  - files to S3 (C23.4, its settings already set);
  - C21.19 release one (readers learn `withheld`);
  - the career of someone who left (C21.18, C24.17);
  - age ignored (C24.2) and the invite fixes (C24.9, C24.4, C24.11);
  - the generic legal texts (C24.19);
  - the upload queue (C24.10);
  - "I paid" claims (C24.8).
- **To build:** a branch `release/1` from `b05445ef`, reverting the four part-two merges:
  - `845adb71`, C20.10 release two (commands write `adultFrom`);
  - `884b21d6`, C21.17 release two (`removeMember` writes `leftAt`);
  - `8cdffcea`, C21.19 release two (`publicRows` sends `withheld`);
  - `b0a71de2`, C20.4 release two (`billing: unset` written, with its upgrade).

  `claude/w24-age-ignored-release-1` did this once on an older local `main`; it must be done again on today's. `rowShape` must come out at reads 6 and writes 1, and `upgrades.ts` must hold only `20261210_identity_unverified`. Then run `pnpm check` and `SHAPE_BASE=73e808bf pnpm db:check`, and look at it with `pnpm local`.
- **Migration:** `20261211030150_payment_claims` (a new table). It is the first migration production ever runs, so Squawk and the rehearsal run for real for the first time.
- **Row upgrade:** `20261210_identity_unverified`. It sets every stored "identity verified" back to false. Follow the C23.6 release-day steps in `docs/operations.md`, "Operator commands": export, then `backend.mjs simulated --file` on the export.
- **Read-only checks before:**
  ```sql
  SELECT to_regclass('public.payment_claims');            -- NULL: not there yet
  SELECT key FROM players
   WHERE NOT gone AND body #>> '{account,identityVerified}' = 'true';  -- who the upgrade resets
  SELECT body->>'billing' AS billing, count(*) FROM memberships WHERE NOT gone GROUP BY 1;
  ```
- **Export and branch:** a manual export was already taken on 2026-12-11 (seq 87, 639 rows). Take a fresh one, since production has been written since.
- **Verify after:**
  - `payment_claims` exists, and the first query above now returns a name;
  - no player is identity-verified;
  - `backend.mjs simulated` on the live store lists no identity;
  - the owner opens the group, a pelada, the caixa, Descobrir, the invite page and the legal pages, and makes one upload.
- **Roll back:** the web app, then the API, to `73e808bf`. Production's build reads shape 4, and release 1 writes shape 1, so it stays writable. The reset identity flags are not set back by a rollback; restore them from `pre-release/<commit>` only if they were wrong to reset.
- **Wait:** 48 hours. Release 2's C21.19 part two must only ship once release 1 is the oldest release anyone could roll back to, and every open tab has reloaded onto release 1.

### Release 2: the part twos

- **What it carries:**
  - C20.10 release two: `writes` reaches 6, and nothing writes `adultFrom` any more since C24.2;
  - C21.17 release two: `removeMember` writes `leftAt`;
  - C21.19 release two: public rows send `withheld`;
  - C20.4 release two: how a member pays may be "not set", with its row upgrade.
- **To build:** `release/2`, from `release/1`, reverting the four revert commits. `git diff b05445ef release/2` must print nothing.
- **Row upgrade:** `20261209_billing_unset`.
- **Read-only checks before:** the billing count of release 1 (the upgrade's input), and:
  ```sql
  SELECT count(*) FROM removed_memberships WHERE NOT gone;
  ```
- **Verify after:**
  - the billing count again (as the upgrade intends);
  - `store_meta.shape` is 6;
  - the owner removes and restores a test member, then opens a public championship page signed out.
- **Roll back:** to release 1, which reads shape 6 and so stays writable. Never further back without a restore.
- **Wait:** 24 hours.

### Release 3: Person and Player P1, the migration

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
- **Wait:** an hour of health, then release 4. It may go the same day.

### Release 4: P1's readers, with the Player's `linkedAt`

- **What it carries:**
  - the contract learns the Person and the Player's new parts, and every reader reads both shapes (`ad8e337a`);
  - the Player learns `linkedAt` (`e1f21579`, which must ship with these readers);
  - riding with them: C25.8 (dependency fixes), C25.1 (base UI), C25.6 (teams board), C25.2 (players table speed), C25.3 part one (add player), C25.5 (pelada overview), C25.10 (phone toolbars).
- **Built from:** `e1f21579`.
- **Read-only checks:** the baseline.
- **Verify after:**
  - `shape` is still 6, since nothing writes the new shape yet;
  - the owner opens the players list, a player, the teams board, a pelada overview and the add-player sheet.
- **Roll back:** to release 3.
- **Wait:** 24 hours. P2's rollback target must be this release, live everywhere.

### Release 5: Person and Player P2, the contract writes

- **What it carries:**
  - the row upgrade that turns each player row into its group's Player and each account holder into a Person;
  - the new commands (link, unlink, `updatePlayer`, `updatePerson` and others);
  - the web app reading the viewer's Player per group;
  - riding with it: C25.9 (API reads share catch-ups) and C25.11 (championship wording).
- **Built from:** `382c0252`.
- **Row upgrade:** `20261211_person_player`. It fails, writing nothing, if the count of design 6.2 finds what its rule cannot resolve.
- **Read-only checks before** (design 6.2; production's count on 2026-12-11 was two live groups sharing one account holder):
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
- **Roll back:** the web app, then the API, to release 4. P1 reads the new shape, so it stays writable. Anything it writes in the old shape is folded by P3a's second fold. A wrong upgrade means restoring from `pre-release/<commit>`.
- **Wait:** 72 hours. P3a only goes once nobody would roll back to P1.

### Release 6: Person and Player P3a, the web lets go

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
- **Roll back:** to release 5.
- **Wait:** 24 hours.

### Release 7: sessions learn a duration (C25.4, read half)

- **What it carries:** the contract and the API learn a session's `durationMinutes` (reads 8). Nothing writes it yet.
- **To build:** `release/7` from `main` after release 6, with `e730bfdc` cherry-picked. That commit was cut before P2 and P3a, so it cannot ship as itself. It touches only `apps/api/src/store.ts` and `packages/domain/src/session.ts`. Check that `git diff 45d29759 release/7` shows only those two files.
- **Read-only checks:** the baseline.
- **Verify after:** health, and the owner opens a pelada.
- **Roll back:** to release 6.
- **Wait:** 24 hours.

### Release 8: a pelada is a start and a duration (the rest of C25.4)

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
  - the same query shows no `old_times` and every session with a duration;
  - `shape` is 8;
  - the owner opens a past pelada and a coming one, and the venue agenda.
- **Roll back:** to release 7, which reads shape 8.
- **Wait:** 24 hours.

### Release 9: positions by drag, the read rules and named queries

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
- **Roll back:** to release 8.
- **Wait:** 24 hours.

### Release 10: the stored overall, read half

- **What it carries:** attributes may carry a stored `overall` (reads 9). Nothing writes it yet. It ships alone.
- **Built from:** `b57d5e0e`.
- **Read-only checks:** the baseline.
- **Verify after:** health; the players table and a player's card look as before.
- **Roll back:** to release 9.
- **Wait:** 24 hours. It must be live before release 13.

### Release 11: stage B core, reading by subject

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
- **Roll back:** the web app, then the API, to release 10. The new tables stay unread. An invalid index is dropped and the release is run again.
- **Wait:** 24 hours.

### Release 12: the rest of `staging`

- **What it carries, today:**
  - C24.3 (the invite page shows who is going);
  - C22.5 part one (served history pages and their filters, poll backoff);
  - C24.21 (a player hired through a call reads that day; a feed leak fixed);
  - C22.3 batches 1 and 2 (`groupForm`, `myGroups` and `groupMoney` by subject, ETags);
  - C22.4 part one (the signals port, off: `SIGNALS` is unset, so production publishes nothing);
  - C24.22 (pelada and championship pages act as the viewer's Player in the page's group).

  Anything merged into `staging` after today rides here. Before this release, the coordinator lists what came in and checks it for a migration, a row upgrade or a shape change. Any of those gets its own release.
- **Built from:** `staging` at the time.
- **Read-only checks:** the baseline.
- **Verify after:** the owner opens an invite page, Você, Descobrir, the caixa and a pelada.
- **Roll back:** to release 11.
- **Wait:** 24 hours.

### Release 13: the stored overall, write half (held branch)

- **What it carries:** each player's overall is stored as its own number (C25.3, 2.3), and writes rise to 9.
- **Built from:** `claude/w25-stored-overall-write` (`c5fd8077` today), merged with `staging` only after release 10 is live, then re-checked.
- **Row upgrade:** `20261211_stored_overall`. It stores each player's computed overall at their position, so nothing visibly changes.
- **Read-only checks before:**
  ```sql
  SELECT count(*) FILTER (WHERE body #> '{attributes}' IS NOT NULL) AS with_attributes,
         count(*) FILTER (WHERE body #> '{attributes,overall}' IS NOT NULL) AS with_overall
    FROM players WHERE NOT gone;
  ```
- **Verify after:**
  - `with_overall` equals `with_attributes`;
  - `shape` is 9;
  - the owner compares a few players' overalls with a screenshot taken before.
- **Roll back:** to release 12, which reads shape 9.
- **Wait:** 72 hours.

### Release 14: Person and Player P3b, the API lets go (held branch)

- **What it carries:**
  - a migration fills `auth_user.person_id` from `player_id` where it is empty;
  - `memberships` and the archive are no longer served;
  - `updateMember`, `updatePlayerDetails`, `setPlayerCode` and `addExistingPlayer` are gone;
  - handlers read member Players only, and the API reads `person_id` alone;
  - an upgrade refuses the release if any Player lacks a group or a standing.

  The branch's hand-over is `w25-person-p3b-C24.16.md`, and its PGlite proof ran in release order.
- **Built from:** `claude/w25-person-p3b` (`642e8694` today), merged with `staging` again and the proof run again. If `staging` gained a migration, its backfill folder is renamed and re-parented after it.
- **Migration:** `20261211150000_person_id_backfill`.
- **Row upgrade:** `20261212_person_player_settled`.
- **Read-only checks before** (all expected 0):
  ```sql
  SELECT count(*) FROM memberships WHERE NOT gone;
  SELECT count(*) FROM removed_memberships WHERE NOT gone;
  SELECT count(*) FROM players WHERE NOT gone AND (body->>'groupId' IS NULL OR body->'standing' IS NULL);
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
- **Verify after:**
  - `SELECT count(*) FROM auth_user WHERE player_id IS NOT NULL AND person_id IS NULL;` is 0;
  - the upgrade is listed;
  - the owner signs in and out, edits a member and removes and restores one;
  - Sentry shows no 404 on `/memberships`.
- **Roll back:** to release 13. P3a reads either column and still answers the old paths.
- **Wait:** 7 days, the life of its `pre-release` branch. P3c goes only when nobody would roll back to P3a.

### Release 15: P3c, stop writing the old shape (not built)

- **What it carries:** a Player's `account` becomes optional and read nowhere, then is no longer written; `auth_user.player_id` is no longer written.
- **Build it** only once release 14 is live, as design 6.3 on the P3b branch says.
- **Checks:** the baseline. Its own queries are written when it is built.
- **Roll back:** to release 14.
- **Wait:** 7 days.

### Release 16: P3d, the old tables go (not built)

- **What it carries:** the drops of `memberships`, `removed_memberships` and `auth_user.player_id`, alone. Also the end of the fold code and of the `memberships` resource name.
- **Build it** only once release 15 is no longer a rollback target, with its rehearsal on a copy of production.
- **Way back:** restore (from `pre-release/<commit>` or the export). A drop cannot be rolled back.

## For the owner to decide

1. **Release 1 is large.** It carries the first migration, the first run of the strict pipeline and C23.6's identity reset together. The roadmap once had C23.6 "alone". Splitting it off would be one more release cut from the same history.
2. **The waits above are proposals.** 48 h, 24 h, 72 h and 7 days are chosen so each "learn" release, and each release before a removal, has served every open tab and is a safe place to roll back to.
3. **Production's store engine** (`rows` or `typed`) decides which form of the SQL checks applies. The first baseline query answers it.
4. **`staging` keeps moving.** Releases 12 to 14 are re-checked against it when their turn comes, and anything new with a migration, a row upgrade or a shape change gets its own row in this table.
