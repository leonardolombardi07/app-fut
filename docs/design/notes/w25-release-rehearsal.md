# W25: the release plan, rehearsed on this machine

`docs/release-plan.md` was run on this machine from what production runs today (73e808bf) through
release 18 (P3b). Each release got its own migrations and row upgrades, in the plan's order, on one
local PGlite folder. No real database was named or read: no Neon, no production, nothing pushed.
The branch `claude/w25-rehearsal` is staging e6678ee5 with three branches merged in:

1. B (`claude/w25-poll-close-write`, 7cc7d10b);
2. the stored overall's write half (`claude/w25-stored-overall-write`, e4c67f11);
3. the P3b refresh (`claude/w25-person-p3b-2` at 8f2338ea, giving 1b99b29d).

`pnpm check` passed on 1b99b29d. That was P3b's first full check: 84 + 153 money and trust tests,
546 s. Never merge this branch into staging.

## Result

| Release | Result |
| --- | --- |
| prod through r17 | Ran in order. Every migration passed on a copy first, then on the folder. Every row upgrade applied. `health` said `current` and writable. The API of the release before still served the new data (`ahead` or `current`, writable). |
| r17z (C25.14 zone write half) | Refused by `db:check` over r17 as first built (writes 11 over reads 10; rolled back, that r17 was not writable). With the learn half `182bbea8` inside r17 (`9c2c5808`, 11 / 10), r17 and r17z (`89872cf9`) ran clean from B: 4 of 4 groups got `America/Sao_Paulo`, health current, rollback writable (finding 12). |
| r18 (P3b) | First run: **stopped.** `person_id_backfill` migrates. Then `20261212_person_player_settled` refuses and writes nothing, with "player player-nina has no group". The release cannot finish (finding 1). Fixed in P3b (the drop the owner confirmed), then rehearsed again from `after-r17z` (below). |
| r18 to r21 (P3b to P3e, with 20b and the log of links) | Ran clean in the whole chain from `prod`; readings in "P3e and the probe" below. |

## How to run it

Since C27.22 (owner decision 62, 2026-12-14) the script rehearses one release: what production runs now, then the candidate. The chain of the earlier plan (`prod` at `73e808bf` through `r21`, and `-Candidate`'s two hops through `dedc8211`) is in git history up to `d7ec62da`; the readings below are from it. When to run it is in `docs/operations.md`, "Deploying": every release that changes the database.

```powershell
.\scripts\rehearse.ps1 -Candidate <sha> -Data "$env:TEMP\app-fut-rehearsal"
```

- **Production's commit** is what its API's public address reports (`https://app-fut-api.vercel.app/api/health`, the commit `release.yml` reads), unless `-Production <sha>` names it. It must be a commit of this history and an ancestor of the candidate; unknown stops the run. Nothing in the script names a commit, so nothing goes stale with the next release.
- **The candidate** defaults to this checkout's `HEAD`. The script prints whether it adds a migration, changes `upgrades.ts` or changes `rowShape`.

It checks out each step's commit in a worktree of its own (`-Steps`, never this one), installs when the lockfile changed, and builds the API (`build:development`, which writes sign-in links to its log). Then:

1. **`prod`**: production's migrations on an empty folder; its API; the fixture imported, moved to the typed engine and verified; production's row upgrades (a fixture older than production's build is brought forward here); `health --expect current --commit <production>`.
2. **`release`**: `db:check` with `SHAPE_BASE` set to production's commit; the plan's queries (`-Checks`), before; the migrations on a copy, then on the folder; its API; its row upgrades; `health --expect current --commit <candidate>`. Then:
   - the probe (`scripts/rehearse/probe.mjs`): the organizer reads themself and writes, someone new signs up;
   - the game pages (`scripts/rehearse/game-pages.mjs`), below;
   - the queries after, and no invalid index;
   - the rollback: production's build on what the release left must serve (`current`, or `ahead` when the release migrated) and be writable, and the probe runs on it too.
3. A snapshot of the folder after each step, in `<Data>\after-<step>`.

`release.yml` does the migrations, upgrades and health on a one-day Neon copy too, but signs no one in and asks no page; the probe, the game pages and the rollback are what only this run checks.

**The game pages.** `game-pages.mjs` reads every game of the fixture's championships with app-minted ids, as the organizer and as a member who joins Quinta by its open invite: the `cup:` subject (games and events), each game's media and reviews by its id, the championship's media, and the reader's own reviews (`reviewer=`), as the review card does. A championship with a game played must show events. Any refusal fails the step, and so does reaching no game id longer than 100 characters. It failed on `164e7ead` (24 refusals of the 115-character league ids) and passed on `3c7ad5ad` (C27.20b).

Other modes:

- `-From release` runs the candidate again on what the `prod` step left.
- `-Look` pauses after each step with the app up at http://127.0.0.1:3400.
- `-Show release` serves a step again on a copy of its snapshot. `-Stop` ends it.
- `-Checks a,b` adds the plan's read-only queries (`scripts/rehearse/report.mjs`) before and after the candidate. The baseline (`meta`, `upgrades`, `migrations`, `invalid`) is always read.

On a machine shared with other sessions, run the whole script under the heavy lock, since it
installs and builds:

```bash
bash "<notes>/heavy-lock.sh" run "<session>: release rehearsal" -- env NODE_OPTIONS=--max-old-space-size=6144 powershell -NoProfile -File scripts/rehearse.ps1 -Candidate <sha> -Data "$TEMP/app-fut-rehearsal" > rehearse.log 2>&1
```

Two limits:

- Ports 3400 and 3401 are the defaults for the web app and the API (`-WebPort`, `-ApiPort`).
- Each `-Show` needs a new sign-in. Use `/entrar` with `organizer@rehearsal.test`. The link is in
  `<Data>\logs\show-<id>.api.log`.

The script clears every database, Neon, Vercel, Sentry, storage, email and auth variable. It
refuses any store that is not `pglite://` and writes its own secrets into `<Data>\secrets.json`.
Reading production's commit is one anonymous `GET` of its public health address; nothing else
leaves the machine.

### The fixture

The starting data is `scripts/rehearse/production-shape.ndjson`, exported by production's own build (`backend.mjs export`). It holds:

- the sample data;
- `organizer@rehearsal.test` signed in and claimed player-leo;
- a member removed;
- a pelada started and finished, which wrote an open poll and a court entry;
- two championships made through production's API with the ids the app mints (C27.20): "Copa do Dono", a league of four in Quinta with rosters (one game finished with goals, one in play, one won by walkover, three not started; its game ids are 115 characters long), and "Mata-mata do Dono", a knockout of four (two semifinals, not started).

It holds no session, link or token, and no account or command a rehearsal's probes made.

**How it moves with production.** A later build imports an older export (`transfer.ts` accepts any row shape it reads) and its row upgrades bring the rows forward, so the fixture keeps working as production moves. After a release that changed the database ships, write it again as the new production exports it, and commit the change:

```powershell
.\scripts\rehearse.ps1 -To prod -Refresh -Data "$env:TEMP\app-fut-rehearsal"
```

**Proven 2026-12-14** (C27.22): `-Production f849ab12 -Candidate 56d36e37` (staging's tip, docs only, so nothing migrated) passed every check in 38 s warm: 2 championships, 16 game reads, longest id 115, production's build rolled back and writable. `-ProductionHealth` pointed at a local f849ab12 API read `f849ab12b591` and resolved it; `-To prod -Refresh` re-exported the fixture identical but for the meta line's time and epoch.

`-Refresh` exports the `prod` step's store into the fixture after production's row upgrades and before any probe. It refuses with `-Copy`, `-Seed`, `-From` or `-Show`.

**History.** It was first exported by `73e808bf` after the test writes above (the championships through `scripts/rehearse/championship-shape.mjs`, with fixed ids, command ids and times). On 2026-12-14 (C27.22) it was carried across the two hops production took (`73e808bf`, `dedc8211`, `f849ab12`, with no probe) and exported by `f849ab12`. To make the championships again on some build: run its migrations on an empty folder, start its API (a development build), import the fixture, run `championship-shape.mjs <api url> <web url> <api log>`, and export.

## What each release showed

- **prod.** The fixture imports at shape 1 with:
  - 65 `dropIn` billing rows;
  - 6 verified identities;
  - 1 removed membership;
  - 1 session with the old times;
  - 2 open polls;
  - 1 account with its player;
  - player-leo shared across 4 groups.

  On screen, signed in as the organizer, these all drew:
  - the group home;
  - the game day;
  - the players table;
  - Descobrir;
  - the caixa.
- **r01.**
  - `billing_unset` changed 65 rows (`dropIn` to unset). Shape 4.
  - The prod API rolled back onto this data and was current and writable.
  - The players table, Descobrir and the caixa drew.
- **r02.** Passed.
- **r03.** `identity_unverified` changed 6 rows (6 verified to 0).
  - `simulated --file` was run on an export taken *before* the release (finding 6). It listed
    "Identity marked verified: 6".
  - Live it showed 0 and 1 own-payer Pix still counting.
- **r04.** Passed.
- **r05.** One removed membership. Shape stayed 4 until a write, then reached 6 (finding 5).
  `restoreMember` and `removeMember` through r05's app answered 204.
- **r06.** `payment_claims` was created on the copy and on the folder.
- **r07.** Three migrations: `people`, `person_id`, and `scope_mismatch` 0.
- **r08.** Passed.
- **r09.** `person_player` changed 241 rows.
  - `people` went from 0 to 53.
  - The shared rows emptied.
  - `players_without_group` went from 81 to **1**, where the plan expects 0. The one left is
    player-nina (finding 1).
  - On screen, the shared organizer opened his second group (Fut Macacos) as himself.
- **r10.** The second fold changed 0 rows. Memberships: 0.
- **r11.** Built as 45d29759 plus a cherry-pick of e730bfdc, giving 3770fc93. The diff was only
  `apps/api/src/store.ts` and `packages/domain/src/session.ts`, as the plan says.
- **r12.** `session_duration` changed 1 row; the sessions with old times went from 1 to 0. Only
  0 of 24 sessions have a duration (finding 3).
- **r13.** Passed.
- **r14.** Passed.
- **r15.** The `subjects` and `subject_indexes` migrations ran. `subjects_floor` 0.
- **r16.** One migration the plan does not list ran (finding 2). `polls_closed` closed 2 polls.
  Reads 10.
- **B.** Writes 10. `closesAt` was set on 0 of 13 polls, because none finished since.
- **r17.** `stored_overall` changed 80 rows. 83 players have attributes and 80 have an overall
  (finding 4). On screen:
  - The 10 Dec resenha says "Votação encerrada", with the day's best.
  - The players table shows each overall.
  - The caixa draws.
- **r18.** The migration ran; the upgrade refused (finding 1). `health` lists the upgrade as
  pending. Rolled back, r17's API says `ahead` and writable on that data.

## Findings

1. **Release 18 cannot finish where someone has an account and no group.**
   - The seed has such a person on purpose: Nina, a "newcomer", "what the app is to someone on
     their first day".
   - Production has none today (2026-12-12: 2 accounts, both with a live membership). The owner
     confirmed the drop anyway.
   - P2 (r09) makes her Person but leaves her old groupless Player row. `storedPlayerProblem` then
     refuses it in `20261212_person_player_settled`, which writes nothing.
   - Before the release, the plan's own read-only query shows it: `loose_players` 1 in
     `p3bBefore`.
   - **P3b needs a decision before release 18:**
     - the settled upgrade (or P2's) drops a groupless Player whose Person exists;
     - or the check allows it.

   Until then release 18 stops safely: nothing written, the previous API still serving. It does
   not finish.
2. **Release 16 carries a migration the plan does not list:**
   `20261211230000_subject_heads_by_version`. It applied cleanly. Add it to release 16's list and
   to its checks.
3. **Release 12: "every session with a duration" does not hold, and should not.** 0 of 24 sessions
   on this data have one. The upgrade only rewrites sessions with the old times; a session with a
   start alone keeps no duration, which readers accept. Production's 7 sessions are all of that
   kind, so the upgrade changes none there; 23 of the fixture's 24 are too, so the case is
   covered. The plan's line now reads "no `old_times`".
4. **Release 17: "with attributes = with overall" is off by three here.** The three are players
   whose attributes are an empty `{}`, which get no overall:
   - player-leo in two groups;
   - player-vini.

   This is probably right. The plan's query should count non-empty attributes.
5. **The stored shape reaches a release's number only after its first write.** `store_meta.shape`
   moves on a write, not on deploy. Read the plan's "shape is N" as "at most N, N after the first
   write". The script asserts that.
6. **The C23.6 export must be taken before release 3,** on the release before. Taken after
   `identity_unverified`, `simulated --file` has nothing left to show. Say so in release 3's
   steps.
7. **Release 1's "same count" means the `dropIn` rows move to unset,** not that the count stays.
   Reword it.
8. **B before 17: the shape reaches 10, not 9.** The plan says 9 for 17 alone.
9. **The store engine: production is `typed`** (answered 2026-12-12). A store seeded or imported
   locally starts on `rows`, where every typed-table query reads empty; the rehearsal moved it to
   typed, as production is.
10. **Release 11's built commit must exist on `main`** before release 12. Release 12's `db:check`
    compares with it (`SHAPE_BASE`). Compared with 45d29759 instead, it fails.
11. **Rollbacks held everywhere.** Each release's previous API ran healthy and writable on the
    data the release left.
12. **The C25.14 learn half needs a release before its write half.** None of r16, B or r17 as first
    built read shape 11, so the write half refused itself. Fixed in the rehearsal by building r17
    with `182bbea8` (11 / 10). P3b must now be merged on top of r17z.

## How this differs from production

Production's read-only counts (2026-12-12, on the owner's word) beside the fixture: engine typed,
stored shape 1, 13 migrations, no row upgrade, no `people` table; 2 accounts (none without a
group); 3 groups (none with a time zone); 85 players (none with `groupId`); 87 memberships, 0
removed; 0 open polls; 7 sessions, none with old times or a duration.


- PGlite instead of Neon, so no Squawk and no Neon branch.
- `build:development` builds, run with Node, instead of Vercel.
- The fixture instead of real data. Counts are the fixture's.
- Screens were checked in the browser pane at 1024 wide only: prod, r01, r09 and r17.
- Vite listens on IPv6 `localhost` only, so the script serves on `127.0.0.1`.

## The dress rehearsal (`-Copy`)

Decision 1 (2026-12-12): before release day, the same chain runs on a real copy of production. It
uses `.\scripts\rehearse.ps1 -Copy`, with the owner's steps in `docs/owner-setup.md`, item 9.

### The design

- **The address comes from one place.** The script reads it from `REHEARSAL_DATABASE_URL` only,
  set at a masked prompt.
  - It is never a parameter, which would reach the shell's history, and never a file.
  - Each step gets it as `DATABASE_URL` and `DATABASE_URL_UNPOOLED` in its environment.
  - The report opens it by the variable's name (`env:DATABASE_URL_UNPOOLED`), so the address is
    never on a command line.
  - Every printed line and every log under `<Data>\logs` is masked: the whole address, its user
    and password part, and the password, raw and decoded. A `finally` masks the logs and stops
    our processes on any exit.
  - The address is kept out of what runs third-party code: `pnpm install` (about twenty
    lockfiles' install scripts), the builds and the web dev server run with no database variable.
  - The window is left as found. Run as `.\scripts\rehearse.ps1`, the script shares the owner's
    PowerShell session. Every variable it clears or sets is put back on any exit, so a retry in
    the same window finds `REHEARSAL_DATABASE_URL` and no copy's address in `DATABASE_URL`. This
    holds in the PGlite mode too, which before left its own variables set.
  - The owner resets the role's password on the branch before copying its address. Neon gives a
    child of an unprotected branch (every branch on the Free plan) its parent's passwords, so the
    copy's address would otherwise carry production's.
- **It positively refuses production.** `docs/operations.md` records no production host, so a
  check that asked for one on the same run would rest on one reading of Neon's console. If the
  owner read the wrong row, the address, `-Endpoint` and that value would agree. Production's
  count check cannot catch it either: production matches its own counts. So:
  - Production's endpoint is recorded ahead of the run, in a reviewed commit, in
    `scripts/rehearse/production.json` (`productionEndpoint`). The script refuses while it is
    empty, and refuses a copy on it.
  - The copy's endpoint is named on the run with `-Endpoint` and must be the address's.
  - The host must be `*.neon.tech` and not pooled (`-pooler`).
  - No `DATABASE_URL`, `DATABASE_URL_UNPOOLED` or `PGHOST` already set in the window may name
    the same compute. A pooled address (`ep-x-pooler.`) counts as its direct host.
  - The branch must be called `rehearsal/...`, and the owner types its name again.
  - A target on this machine (`127.0.0.1`, `localhost`, `::1`) skips the endpoint and branch-name
    checks and may pass `-Expect`. A local server cannot be production.
- **It stops before the first write.** The copy must be production as the plan last read it:
  - the engine, the shape, the 13 migrations, no row upgrade, no invalid index;
  - the counts under "Where things stand" (`production.json`, the report's `production` query);
  - no migration production's build would apply (`migrate.mjs status`: nothing pending, changed
    or unknown).
- **Each report query runs in a `READ ONLY` transaction.** A write through it was refused on the
  proof server.
- **What differs from the PGlite chain:**
  - it always starts at `prod`: a branch is used once, and after a failure a new one is made;
  - it does not seed, import or move;
  - it keeps no snapshots (the branch is the copy);
  - it skips the second "migrations on a copy" (`release.yml` has its own one-day branch for
    that);
  - `-Show`, `-Serve`, `-Seed` and `-Engine rows` are refused;
  - Neon's `channel_binding` is dropped from the address and `sslmode=require` is kept.

### Proven on this machine (2026-12-12)

The stand-in for the Neon branch was a PGlite socket server, `@electric-sql/pglite-socket` 0.3.3,
installed in a scratch folder outside the repository and never a dependency. It ran on a copy of
this rehearsal's `after-prod` snapshot, at `postgres://...@127.0.0.1:5433` with
`--max-connections 8`. So every step talked to it through the `postgres` package, as it will to
Neon: the migrator, the API (pool of 5) and the report.

| Run | Target counts | Result |
| --- | --- | --- |
| A | `production.json` (production's real counts) | Stopped after building prod, on 10 mismatches (groups 4 not 3, players 81 not 85, and so on). The copy's baseline and counts read identical before and after: nothing was written. |
| B | `-Expect`, the fixture's own counts | prod through r16: 96 checks passed, none failed. |

Run B in detail:

- every SQL migration of r06, r07, r15 and r16 was applied on the server;
- the six row upgrades through r16 were applied, ending at shape 8 with 20 migrations;
- the r03 export was taken before the release;
- every rollback API answered `current` or `ahead`, writable;
- `polls_closed` closed the fixture's 2 open polls, as in the PGlite run.

The password appeared in no line and no log of either run.

A second hold, on the final script:

- **Two copy attempts in one PowerShell session**, as the owner runs it (`.\scripts\rehearse.ps1`
  in his window), with production's counts. Each stopped at the count check, on the same
  mismatches, with nothing written.
  - After each: `REHEARSAL_DATABASE_URL` was still set, so the retry needed no new prompt.
  - `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and `ADMIN_TOKEN` were unset again.
  - A variable the window held before (`AWS_REGION`) was put back.
- **The PGlite mode** (no `-Copy`), prod through r01 on a fresh folder, every check passed. That
  covers the import, the move, the renamed migration copy and the `finally`.
- A pooled address of the copy's own compute in the window's `DATABASE_URL` was refused as the
  same host.

The proof found three bugs. Fixes 1 and 2 came after run A and before run B; the second hold
repeated run A's stop with all three in place:

1. `migrate.mjs status` always prints the word `pending` (`"pending":[]`), so the copy's
   migration check read it as a missing migration. The JSON line is now parsed.
2. PowerShell names ignore case: the old local variable `$copy` was the new `-Copy` switch. That
   broke the copy mode, and would also have broken `-Show` and the local migration copy. They
   are renamed.
3. The proof server ignores a read-only startup setting. That is why the report now uses
   `READ ONLY` transactions.

The PGlite chain still rehearses migrations on a copy at every step: its "pending" test always
matches. That is harmless (a copy with nothing to apply) and left as it was.

### Not proven until the owner runs it on Neon

- The guards against real Neon addresses. They were exercised with made-up `*.neon.tech`
  addresses and refused each case: no address, not Neon, pooled, the window's own host, a wrong
  endpoint, production's endpoint, none recorded, a bad branch name, `-Expect` on Neon, a start
  after prod, a wrong confirmation. Nothing was written and no folder was made.
- Neon's TLS and its connection string as the `postgres` package reads them; a compute waking up
  mid-run; Neon's Postgres version; real volumes and timings, concurrent index builds included.
- B, r17, r17z and r18 on the copy: run B stopped at r16 to spare the shared machine. They ran
  in the PGlite chain.
- `-Look` in copy mode, and Ctrl+C at its prompt. The `finally` was checked on `exit`, not on
  Ctrl+C.
- The step table still names this rehearsal's commits. It must be refreshed to release day's
  commits before the run.

## At staging's cuts (2026-12-12, after the write chain)

Once the chain was on `staging` (`9d0dbd16`), steps 16 to 18 were moved to `staging`'s own merges (`e5a92931`): `r16` `59f29c84`, `B` `0ddeb215`, `r17` `2717f5e3`, `r17z` `d5d1af41`, `r18` `74747581`. The whole chain ran from `prod` on a fresh folder. Three rows were added for this run only and not committed, since the P3e branch brings its own rows for 19 to 21:

```powershell
  @{ Id = 'r19'; Commit = 'dedc8211'; Checks = @('accountsNew') },
  @{ Id = 'r20'; Commit = '11d70aa5'; Checks = @('p3dAfter') },
  @{ Id = 'r21'; Commit = '9d0dbd16'; Checks = @('p3dAfter') }
```

Here `r21` is release 20b of `docs/release-plan.md` (the rest of `staging`), not P3e.

The run took 8 minutes and every check passed (no `FAIL`), with these readings:

- **r16:** polls 2 open, 2 to close, then 0 and 0. The rollback to r15 serves, `ahead` (the migration `subject_heads_by_version` is unknown to r15).
- **B:** 13 polls, none with `closesAt`, as expected: none was finished during the run.
- **r17:** 80 overalls stored, of the 83 attribute rows; this matches the earlier run.
- **r17z:** 4 of 4 groups on `America/Sao_Paulo`.
- **r18:** `loose_players` 1 to 0, `player_without_person` 1 to 0.
- **r19:** 1 account with its Person.
- **r20:** `player_id_column` 1 to 0, `account_without_person` 0.
- **r21:** `scope_heads` and `probe_indexes` applied, on a copy first. Health is `current` (reads 12, writes 12, stored 11), with 25 migrations and 9 upgrades.

## P3e and the probe (2026-12-12)

The steps after `r18` now sit on `staging`'s cuts: `r19` `dedc8211`, `r20` `11d70aa5`, `r20b` `e2300d90`, `links` `ea3efb2a` (the log of links), and `r21` (P3e merged with `staging`). The whole chain ran from `prod` on a fresh folder, and every check passed: 190 of them. That includes the account probe on every release and every rollback from `r18` on.

- **r19, r20:** `p3cAfter` 0. `player_id_column` went from 1 to 0 at `r20`, with `account_dangling` 0 throughout.
- **r20 rolled back to r19:** P3c's build ran on data without `player_id`. It served, and the organizer wrote. It read the players' list, which held a guest that P3d had rewritten without `account` (`players_still_with_account` 83 to 82), and rewrote that guest. The earlier accounts read themselves, and someone new signed up.
- **r20b:** `scopeHeads` shows the table, 1 head, and `scopes_seq = seq`.
- **links:** `player_links` answers with 0 lines; before the step it is absent, as expected.
- **r21:** `p3eAfter` went from 1 / 1 to 0 / 0. The rollback to `links` serves and is writable, and the probe passes on it.

