# C22.8 part 2: the handlers leave `@repo/mocks`, and writes load per scope

A design note, written 2026-12-12 from `origin/staging`. No code changed. Part 1 (the command-to-permission map, `commandPermissions`, enforced by `allow`) is done. This note covers the rest of stage F of `docs/design/data-loading.md` (decision 11, section 11): where the command handlers live, what each one declares that it reads, and how the API stops holding every row.

Read from code, not from memory of it: `packages/mocks/src/backend.ts` (7,160 lines; `handlers` is lines 2224 to 5908), `standing.ts`, `deletions.ts`, `fold.ts`, `apps/api/src/typed-store.ts`, `store.ts`, `eslint.config.js`. Section 3's table comes from a script that walked every handler's calls to `ctx.db` through its helpers; the cross-scope helpers were then read by hand. The script is not in the repo; step 2 of section 4 replaces it with a recorder that runs in the product.

## 1. How it works today

### The journey of one command

Ana taps "gol" on the board. `POST /api/v1/commands/recordGoal` reaches `store.ts` `execute`, which calls `typedWrite` (`typed-store.ts`):

1. **Guess the locks.** `guessScopes` walks every string in the input and looks each up in `cache.scopeOf`, a map of every key in the store to its scope. It takes the global lock shared and the guessed scopes exclusive.
2. **Catch the copy up.** `catchUp` reads `store_changes` since the instance's `cache.seq` and re-reads the rows those writes name. An instance with nothing (`cache.seq === 0`) runs `loadAll`: every table, whole.
3. **Run the mock's handler.** An `Overlay` (copy-on-write over the cache) is handed to `createMockBackend` as its `Db`; `backend.execute(name, body, actor)` is exactly what the prototype runs in the browser. The handler is synchronous and reads whatever it likes.
4. **Store the difference.** The rows the handler put or removed are written, each only if its `version` is still the one read. If a written row's scope was not held, or a version moved, the transaction rolls back and the command runs again (a third attempt takes the global lock exclusive).

Reads (`typedRead`: the lists, the untagged named queries, the upload checks) answer from the same cache. The subject reads of stage B do not: they are SQL.

### On what copy

One `cache` per API instance: every row of every resource, every tombstone, every applied command id, and `scopeOf` for every key. Nothing in it is per group.

### What that costs

| Cost | Number | Source |
|---|---|---|
| Memory per instance | heap +32 MB (353 MB resident) at today's size; +104 MB (459 MB) at ten times | data-loading.md section 12, PGlite, 2026-12-11 |
| A fresh instance's first answer | every list 3.2 s; 10.5 s at ten times (14.4 s at a 20 ms round trip) | same |
| A named query still on the cache, cold | `groupMoney` 1.9 s, because it loads every row first | same |
| Growth | 0.6 to 1 MB and 2,500 to 4,000 rows per group per year; 100 groups for a year is about 100 MB held by every instance | data-loading.md section 2, arithmetic |
| Work per command, unmeasured | every command scans whole tables (below) | read from code |

Three things every command does today, whatever it is about:

- `execute` calls `hiddenOf(db)`: all tombstones, then every session, competition, match and media row in the store, to learn whether the input names something deleted.
- `allow` (and `actingIn`, `standingOf`) calls `playerIn` and `membershipsOf`: every player and every membership in the store, filtered to one group.
- `run` calls `competitionsTouched`, and for a championship `settleCompetition`, which scans every match event and ruling in the store to find one championship's.

So a goal in one group costs time proportional to every group. That is invisible with one group and is the second reason, after memory, that this is due "before a tenth group exists or a cold start passes 5 s".

### What already holds, and is kept

- No handler changes a row it was handed; append-only resources only get new rows (backend.md, "Typed store").
- Versions are the guarantee and locks the fairness: a stale read can never overwrite a newer row.
- Every row has a stored scope (`g:`, `k:`, `s:`, `p:`, `v:`, `c:`) and every row's subjects are computed by `placementOf` (`@repo/domain` `subjects.ts`). `subject_heads` holds each subject's version, kept by every typed write.
- Handlers are synchronous and pure over the `Db` seam. All I/O is before and after them.

## 2. The target

### The same journey afterwards

Ana taps "gol". The API:

1. **Asks the declaration.** `commandScopes.recordGoal(input)` answers, from the input alone: "the match `M`'s day or championship, and its group's core".
2. **Resolves and checks, in one statement.** `M` -> `day:S` -> `g:G`; whether `M`, `S` or `G` is deleted; Ana's own rows; the version of group `G` and of the subjects asked.
3. **Takes exactly the locks it needs.** The scopes are known before the handler runs. No guess, no "ran outside, run again".
4. **Checks its copy of group `G`.** Same version: no row is read. Moved: the subjects whose heads moved are read again. Not held: `core:G` and `day:S` are loaded (about 45 rows for a day today).
5. **Runs the same handler**, on a view that holds only what was declared. A read outside it throws.
6. **Stores the difference** as today, version-checked.

A cold instance loads nothing. Its first command loads one group's core and one day. Memory is the groups recently written to, evicted least recently used.

### Where things live

| What | Where | Why |
|---|---|---|
| Pure rules: `can`, `evaluateEntry`, the ledger, `championshipOf`, `reconcile`, `trustProfileOf`, `placementOf`, ... | `@repo/domain`, unchanged | architecture.md section 3 |
| `commandPermissions` (part 1) and `commandScopes` (new): one entry per command, `satisfies Record<CommandName, ...>` | `@repo/domain`, beside the contract | Both are facts about a command that the browser may also use (the outbox, a prefetch); neither needs a database |
| The handlers, their helpers, the runner (`run`: tombstones, settle, championship history) and the scope guard | `apps/api/src/commands/`, importing `@repo/domain` only (lint-fenced: no driver, no `node:`, no Hono) | The owner's decision of 2026-12-09. See open question 1: this collides with a lint rule, and there is an alternative |
| Resolve, load, per-group copies, locks, store | `apps/api` (`typed-store.ts`'s successor) | Server only |
| Seed, personas, the crude `Db` (`db.ts`), the MSW handlers (`http.ts`), provider simulators, the mock subject log, the browser file store | `@repo/mocks` | What a mock is |

**What `@repo/mocks` keeps for the web's mock build: no rule code at all.** `createMockBackend` becomes a shell: it takes the handlers, the runner and the guard from the one place they live and runs them over its in-memory `Db`. The mock runs every command through the *same guard with the same declarations*, with its whole memory standing in for "loaded". So:

- mock and API cannot drift, because there is one copy of every handler and every declaration;
- a declaration that is too narrow fails in `pnpm dev`, on the developer's screen, before it reaches the API.

### The declaration

In the vocabulary the reads already use (subjects), plus what subjects do not cover. A sketch of the shape, not final names:

```ts
/* What a command reads, from its input alone. Pure; lives beside the contract. */
type ScopeAsk = {
  /* The actor's own rows: Person, their Players in every group, memberships, availabilities. */
  me?: true
  /* Group parts. `of` is a group id, or an id the loader resolves to one. */
  core?: Ref
  day?: Ref /* a session, or a match, poll, attendance or draft of one */
  cup?: Ref /* a competition, or a match, ruling or draft of one */
  history?: { of: Ref; parts: readonly ('money' | 'media' | 'record')[] }
  /* Rows of other scopes, read by key, fresh, never cached. */
  venues?: readonly VenueId[]
  people?: readonly PlayerId[]
  /* Questions about the whole store, each answered by an index. */
  probes?: readonly Probe[] /* idFree, addressFree, codeFree, venueInUse, courtsHeldFor, ... */
}
```

Rules:

- **From the input alone.** A declaration never reads a row. What the input cannot say directly (a match's day) is a `Ref` the loader resolves in SQL through the generated columns that exist (`session_id`, `competition_id`, `match_id`, `group_id`).
- **A write scope is the read scope** unless the entry says otherwise. A put outside it throws, where today it means "run again with more locks".
- **Group parts are cached; everything else is read fresh** inside the write's transaction: person rows, venue rows, named rows and probes are by key or by index, a handful of rows.
- **Named rows travel as they do for reads**: the Players, people and venues that loaded rows name (`idsNamedBy`) are fetched with them.

### The copy, and the group's version

- **One copy per group per instance**, made of the parts loaded so far (`core`, some `day:`, some `cup:`, parts of `history`), each with the version it was read at. Least recently used groups are dropped past a memory bound.
- **Checked against the group's version**: a new `scope_heads` table, one row per stored scope, the sequence number of the last write that touched it, written in the statement that already writes the change row and `subject_heads`. Under the group's lock, "my copy is at the head" means no row of the group changed; that is the common case and costs no read. When it moved, `subject_heads` says which parts to read again (`subject_changes` gives the rows; below its floor, the part whole).
- **A write the log did not see is never "nothing changed"**, the same rule as subjects: the previous build during a release, the rows engine, the sync and the move leave `scope_heads` behind `store_meta.seq`; every copy is then stale until a write that keeps it has passed. A new epoch or `typed_generation` drops every copy.
- The row `version` check on every stored row stays. The copy is an optimisation; it is never the guarantee.

`scope_heads` is one additive table and one `store_meta` column, no backfill (a scope with no row reads as "not held"). It is a migration, so it ships alone and on the owner's word. Without it the same check is `subject_heads` for every held part, which is exact only if every row of a group sits in a subject the copy holds; the table makes it exact by construction.

### Reaching outside fails loudly

| The handler does | The guard answers |
|---|---|
| `get(resource, key)`, the row is in a loaded part or was fetched by key | The row |
| `get` misses, and the loader looked for that key (an id in the input, an id a loaded row names, a new id's `idFree` probe) | `undefined`: known absent |
| `get` misses on a key nobody looked for | Throws `OutsideScope` |
| `rows(resource)`, the entry declares that resource as scanned in a part that is loaded whole | Those rows only |
| `rows(resource)` for anything else | Throws `OutsideScope` |
| `put` or `remove` a row whose scope or subject is outside the entry | Throws `OutsideScope` |

`OutsideScope` is a bug, never a refusal: `500`, nothing stored, the command id not marked applied, one log line (`scope.outside`: command, resource, key) and an alert. It is the same stance as part 1's `allow`. A missing row may never read as "does not exist": that was the reason per-scope loading was rejected in package 7 (backend.md), and this table is the answer to it.

### What it does not change

The contract, any command's input, any refusal, the rows written, `store_changes`, subjects, signals, replay (`minted` ids), the `effect` digest of confirmed-first commands. Handlers stay synchronous.

## 3. The scope vocabulary, and all 170 commands

### Kinds

| Kind | Rows | Stored scope | Cached |
|---|---|---|---|
| `me` | the actor's Person, their Players in every group, live and archived memberships, availabilities, photos | `p:` and the Players' `g:` | No |
| `core:G` | the group, its Players and memberships, invites, invitations, ties, pools, series, vouches, open calls, its competitions' rows, its sessions not yet finished | `g:G` | Yes |
| `day:S` | the session, attendances, teams, next match, drafts, matches, their events, tallies, polls | `g:G` | Yes |
| `cup:K` | the competition, its matches and events, rulings, log, notices seen, polls, drafts | `g:G`, or `k:K` when no group hosts it | Yes |
| `history:G` / `money` | the whole ledger, payment claims; attachments by id | `g:G` | Yes |
| `history:G` / `media` | media, notes and files of the group | `g:G` | Yes |
| `history:G` / `record` | every session, attendance, match, event and tally of the group | `g:G` | Yes |
| `venue:V` | the venue, its changes, media, bookings, its clubs | `v:V`, `c:` | No |
| probes | a question about the whole store, by index | - | No |

`core`, `day`, `cup` and `me` are exactly the subjects of data-loading.md section 14; `history` is cut in three because no handler needs all of it and one (`record`) is the only part that grows without bound.

### Every command, by the widest thing it reads

Every command also reads `me` (who acts) and the tombstones of what its input names; those are left out of the table. "+" marks what a command reads beyond its row's kind. Letters point at the hard cases below.

| Reads | n | Commands |
|---|---|---|
| **`me` only** | 7 | `updatePerson`, `setContact`, `verifyIdentity`, `postAvailability`, `withdrawAvailability`; + probe `codeFree` [b]: `setPersonCode`, `setPlayerCode` |
| **`core:G`** | 25 | `setEntryPolicy`, `setKeeperView`, `setGroupRotation`, `setGroupFees`, `removeGroupSlot`, `setMainSlot`, `setLedgerSettings`, `setTie`, `setPlaystyles`, `setAttributes`, `saveAttributes`, `updateMember`, `removeMember`, `restoreMember`, `unlinkPlayer`, `revokeInvite`, `vouchFor`, `closeCall`, `withdrawGroupInvitation`, `addExistingPlayer`, `restoreGroup`; + a media file by key: `setGroupIdentity`; + a venue by key: `setGroupSlot`; + a session by key: `createInvite`; + probes `idFree`, `addressFree` [a] and a venue: `createSession` |
| **`core:G` + `day:S`** | 18 | `updateSession`, `setSessionTiming`, `setSessionTimes`, `renameSession`, `setSessionDescription`, `setSessionRules`, `saveTally`, `markPresence`, `startSession`, `changeTeams`, `planNextMatch`, `restoreSession`; + venues by key: `setSessionPlaces`, `startSessionMatch`, `recordMatch`; + probe `addressFree` [a]: `setSessionAddress`; reads far wider than it needs [k]: `castVote`, `submitBallot` |
| **`core:G` + the match's `day:S` or `cup:K`**, resolved from a match, draft or call id | 37 | `startMatch`, `finishMatch`, `restoreMatch`, `reopenMatch`, `discardMatch`, `resetGame`, `setMatchColours`, `setMatchTimes`, `swapMatchSides`, `setMatchGoalLimit`, `correctLineups`, `recordGoal`, `recordOwnGoal`, `recordMoment`, `recordSubstitution`, `recordCard`, `voidEvent`, `amendEvent`, `recordDecider`, `recordPeriod`, `recordClock`, `recordShootout`, `recordKick`, `amendKick`, `claimGoal`, `confirmClaim`, `rejectClaim`, `recordWalkover`, `abandonMatch`, `createTeamDraft`, `createCompetitionTeamDraft`, `changeTeamDraft`, `renameTeamDraft`, `removeTeamDraft`, `restoreTeamDraft`, `openCall`; reads every venue [q]: `setMatchPlace`. In a championship the runner settles it afterwards [o], so the cup is read whole |
| **`core:G` + `cup:K`** (`cup:K` alone for an open championship) | 19 | `changeCompetitionPlayers`, `changeCompetitionTeams`, `scheduleCompetitionMatch`, `planMatches`, `issueRuling`, `changeStages`, `changeCompetitionSettings`, `setCompetitionDates`, `updateCompetition`, `setCompetitionDescription`, `submitCompetitionBallot`, `closeCompetitionVote`, `setCompetitionPlaces`, `markNoticesSeen`, `restoreCompetition`; + probes [a]: `createCompetition`, `setCompetitionAddress`; several cups at once [n]: `createSeries`, `startSeason` |
| **`core:G` + `money`** | 15 | by key only: `refusePaymentClaim`, `withdrawPaymentClaim`; + everyone who ever played in the group [r]: `registerPayment`, `claimPayment`, `confirmPaymentClaim`, `addCharge`, `recordExpense`, `createPool`, `editPool`; `reverseEntry`, `chargeMonthly`; + `day:S`: `chargeDropIns`, `splitCourt`, `setSessionCourtCost`, `finishSession` |
| **`core:G` + `media`** | 8 | `removeMedia`, `restoreMedia`, `addMediaNote`, `editMediaNote`, `removeMediaNote`, `restoreMediaNote`; + a match and its events in its day or cup: `addMedia`, `editMedia` |
| **`core:G` + `record`** | 4 | `answerSession` (+ `day:S`, `money`: the entry policy, [s]), `reviewPlayer` (+ `cup:K` when about a championship), `mergePlayers` (rewrites the group, [j]); one review by key: `withdrawReview` |
| **A person and a group** (`p:` and `g:` together) | 14 | `createGroup`, `addPlayers`, `updatePlayerDetails`, `updatePlayer`, `claimProfile`, `joinByInvite` (+ `day:S`), `inviteToGroup`, `inviteToCall` (+ another person's availabilities [l]), `withdrawApplication` (+ `day:S`), `decideApplication`, `answerInvitation` (+ `day:S` or `cup:K`); + `record`: `applyToCall` [h], `linkPlayer`, `answerGroupInvitation` [j] |
| **`venue:V`** (and the groups the actor runs, [f]) | 16 | `createVenue`, `editVenue`, `setCourt`, `setVenueStaff`, `removeVenueStaff`, `setCourtRate`, `removeCourtRate`, `addClubManager`, `removeClubManager`, `decideBooking`, `cancelBooking`, `addVenueMedia`, `editVenueMedia`, `removeVenueMedia`, `restoreVenueMedia`, `restoreVenue` |
| **A venue and every group, or a group and every venue** | 7 | venue -> groups [e]: `removeCourt`, `deleteVenue`; group -> venues [g]: `requestBooking`, `cancelSession`, `deleteSession`, `deleteCompetition`, `deleteGroup` |

Total 170. 99 of them (rows 2 to 5) need only a group's core and at most one day or championship: the match day never loads history.

### The hard cases

Each is a read that crosses groups, venues or persons today. "Fix" is how the declared, narrow read gives the same answer.

| | What | Commands | Reads today | Fix |
|---|---|---|---|---|
| a | **An address is free** (`slugsInUse`, `refuseIdThatIsAnAddress`) | `createSession`, `setSessionAddress`, `createCompetition`, `setCompetitionAddress`, `startSeason` | every session and competition of every group | Probe `addressFree`, under the `a:addresses` lock that already exists; needs an index that covers `formerSlugs` |
| b | **A code is free** (`personWithCode`) | `setPersonCode`, `setPlayerCode` | every person and player | Probe `codeFree`; `players.code` is unique already |
| c | **A new id is free** (`refuseTakenId`, `refuseTakenIds`) | most commands that create a row | one `get` per id; for a membership id also the archive and every player | Probe `idFree`: primary-key lookups, part of the resolve statement |
| d | **Is it deleted** (`namesHidden(input, hiddenOf(db))` in `execute`) | all 170 | all tombstones and every session, competition, match and media row | The resolve statement reads the tombstones of the ids the input names and of their parents |
| e | **A venue or court is in use** | `removeCourt`, `deleteVenue` | every session, competition, match, group and booking | Probe `venueInUse(venue, court?)`. A venue command reading every group is real: the answer is a yes or no, never rows |
| f | **Who may edit a venue** (`reachOf`) | most venue commands, `requestBooking`, `deleteVenue`, `removeCourt` | every membership and player (the groups the actor is admin of), every club | `me` already holds the actor's memberships; the groups by key; the clubs the actor manages by index |
| g | **A group lets go of courts** (`releaseCourts`), **and asks for one** | `cancelSession`, `deleteSession`, `deleteCompetition`, `deleteGroup`, `requestBooking`, `cancelBooking` | every booking | Bookings by purpose (session, competition, group) and by court; the write is to `v:` scopes found by that read, so the locks are known only after the resolve |
| h | **An outsider's network card** (`callDecision`) | `applyToCall` | every attendance, session and vouch | The applicant's own attendances and vouches by `player_id`, and those sessions by key: one person across groups, never a group's rows |
| i | **A person meets a group** | the 14 of the person-and-group row | `p:` and `g:` rows together; `reachedPerson` reads both people's memberships in every group | `me`, `people: [the other]`, `core:G`. Both scopes are locked; this is the case package 7 handles by running again |
| j | **A Player is folded into another** (`repointGroup`, `meetOnADay`) | `linkPlayer`, `mergePlayers`, `answerGroupInvitation` | every resource, filtered to the group; rewrites every row that names the id, append-only logs included (`app.rewrite = 'merge'`) | `core` + every part of the group. The one honest "whole group" write; rare |
| k | **May they vote** (`votesOnDay` -> `readerOf`) | `castVote`, `submitBallot` | builds the whole `Reader`: every membership, player, open call and group | It needs one fact: is this day one the actor was hired for. `me` + the group's open calls (in `core`). The helper is narrowed, same answer |
| l | **Has the invitee said they are free** | `inviteToCall` | every availability | `people: [invitee]`: that person's availabilities by `player_id` |
| m | **Naming a manager** | `addClubManager` | the club, and that the person exists | the club by key, `people: [them]` |
| n | **A league's next season** | `startSeason`, `createSeries` | every competition; each of last season's cups whole | Competitions by series (an index on the row's `series.seriesId`), then each as `cup:K`; they are one group's |
| o | **The runner settles a championship** after any command that names a competition, a championship's match or a team call | every cup-side command | every match event and ruling in the store | The cup is in the declaration, so it is loaded whole; `settleCompetition` then scans only it |
| q | **Where a match is** (`placeOfMatch(match, session, rows('venues'))`) | `setMatchPlace` | every venue | the venues the session names, by key |
| r | **Who may be a party in the caixa** (`knownParties`) | the seven marked [r] | every session and attendance of the group | Honest today: `record` (attendances only). Asks for one fact, "ever played here"; see open question 3 |
| s | **The entry policy** (`trustProfile`) | `answerSession`, `applyToCall` (a member) | the group's every session, match, event, tally, attendance, vouch and ledger entry | `record` + `money`. The hottest heavy command: every "vou" reads a group's whole record. Open question 3 |
| u | **Uploads** (`admitAttachment`, `admitPhoto`, `admitMedia`, `recordUpload`) | not commands, but they run on the same cache | the group's core, or a person | They get entries of the same shape and go through the same loader, or the cache cannot be deleted |

Found on the way, to be decided when its step comes, not here: `addExistingPlayer` passes its gate and then always refuses `notFound`; `postAvailability` and `personWithCode` carry "mock only" behaviour (a client-sent code) that the API runs too.

## 4. The way there

Each step is one or a few pull requests into `staging`, keeps `pnpm check` green (which runs the money-and-trust suite), and changes no behaviour: the same input gives the same refusal or the same rows. "Suite" says whether the step touches `packages/*/money-trust`.

| # | Step | Touches | Suite | Done when |
|---|---|---|---|---|
| 1 | **`commandScopes` in `@repo/domain`**: the `ScopeAsk` type and all 170 entries, from section 3. Nothing reads it | `packages/domain` (one new file, one export) | A new spec beside `command-permissions.spec.ts`: every command has an entry; every caixa command declares `money`; no match-day command declares `history` | It compiles; `satisfies` fails without an entry |
| 2 | **The guard, observing.** `run` wraps `ctx.db` once. Every read is answered as today, and also checked against the entry. In the prototype (`pnpm dev`) a read outside throws; in the API it writes one `scope.outside` log line and carries on | `backend.ts` (`run` and `Context` only: about 20 lines), one new file for the guard | None | Dev, a replay on PGlite and a week of production logs show no `scope.outside` |
| 3 | **The wide helpers are narrowed, one per pull request**, each behind a small `probes` port on `Context`, answered from memory for now: [d] tombstones by named id, [k] `votesOnDay`, [a] addresses, [b] codes, [e] venue in use, [g] courts held, [q] the match's venues, [f] `reachOf`, [o] the runner's scans | `backend.ts`, small hunks | Must pass **unedited**: that is the proof nothing changed. [k], [s]-adjacent and [g] are covered by `trust-commands.spec.ts` and `ledger-commands.spec.ts` | Step 2's log stays empty with the narrow helpers |
| 4 | **`scope_heads`**: the migration, and the typed write keeps it. Nothing reads it | `apps/api` (a migration, `typed-store.ts`'s `recordChanges`) | None | `verify` shows every scope's head equals its newest write. Ships alone, watched, on the owner's word |
| 5 | **The scoped runner, beside the old one**: resolve, probes in SQL, per-group copies, eviction, the guard enforcing. `execute` does not use it | `apps/api` (new files only) | A new spec: the money and trust scripts give the same rows through both runners | Section 5's proofs pass on PGlite |
| 6 | **Shadow in production.** After the real write is planned, the scoped runner plans the same arrival inside the same transaction, under a savepoint rolled back, and the two are compared; what differed is counted by command name, the real one is stored (as built: "Step 6: the shadow", below) | `typed-store.ts`, `scoped-runner.ts`, `shadow.ts` | None | Its own release turns it on (owner decision 4); a week with no difference, and every money and trust command seen at least once (the rest driven by hand on a preview) |
| 7 | **The switch**, its own later release after the shadow's clean week (owner decision 4). `execute` uses the scoped runner; the guard throws. The old path stays in the build for one release (the version-skew rule) | `store.ts`, `typed-store.ts` | Runs through the scoped runner | The numbers of section 5, item 7, in production. The way back is Instant Rollback of the API: no stored shape changed |
| 8 | **The handlers change home**, by rename, with no line edited (open question 1 decides where to) | `packages/mocks`, `apps/api`, `eslint.config.js`, root `package.json` | The specs that drive handlers move with them; only their imports and the script's filter change | The API no longer runs code from `@repo/mocks`; the prototype runs the same files |
| 9 | **The cache goes**: `cache`, `loadAll`, `catchUp`, `guessScopes`, `scopeOf`, the whole-store `Overlay`; the uploads' checks use the loader | `apps/api` | None | No reader of the cache is left (after stage E removes the lists, and release N+2 the rows engine). A cold instance's first answer loads one group |
| 10 | **Docs**, in the commit of each step: architecture.md sections 5 and 10, backend.md "Typed store" and "Reading", `AGENTS.md` ("Where code lives", "A contract change touches"), the roadmap and backlog rows | `docs` | - | - |

Notes on the order:

- **Steps 1 to 3 are the cheap, early ones**, and they already give "reaching outside fails loudly" to every developer. They can start as soon as C20.10 and C22.6 are off `backend.ts`.
- **`backend.ts` is never split in this plan.** Many branches touch it; a rename (step 8) merges through git's rename detection, a split does not. Splitting by area is worth doing later, when it is quiet, one zero-edit pull request per area, the ledger last and alone. See open question 4.
- **The gain arrives in two halves.** Step 7 ends the per-command scans and the lock guessing. Memory and cold start only fall at step 9, because the lists and the untagged queries read the same cache until stage E.
- **Money and trust are touched by behaviour in steps 3, 5, 6 and 7**, and by file moves in step 8. In step 3 the suite must not be edited.

### What else reads the cache (2026-12-12)

This is the one list of the cache's readers: the performance review's table ("For C22.8: what still reads the whole-store cache") was merged into it on 2026-12-12, with its line references. Step 7 switches only `execute`, and the web's switch (data-loading.md section 17, piece 9) stops the lists and `preloadAll` but not the requests below, so a cold instance would still load the whole store for them. The performance review (docs/reviews/2026-12-12-performance.md, finding 1) found this was missing from the plan. The inventory runs from the cache out: `typedRead`, `typedWrite` and `syncTyped` in `typed-store.ts`, reached through `read` and `write` in `store.ts`.

| Request | Where | Reads instead | Covered by piece 9 |
|---|---|---|---|
| The poll, `/changes`: the reader it cuts by, the days and cups of what moved, the page's championship | `http.ts` `feed`, `listenerOf`, `movedFor`, `publicChannelOf` | The reader in one statement (`listenerOf` in `subjects.ts`), the moved days and cups by key, the championships an address may name | No: the poll stays |
| `/signals` | `http.ts` `signals` | Nothing when there is no vendor; otherwise as the poll | No |
| Closing polls past their deadline | `polls.ts` `closeDuePollsSoon` (`operate`) | A scoped write over the reader's groups. `anyDue` is SQL already | No |
| The lists, member and visitor | `http.ts` `list` | Nothing: removed at stage E | The web stops asking; agents and old pages keep them until stage E |
| 25 plain named queries (`whoAmI`, `groupOverview`, `sessionDay`, `match`, `championship`, `playerProfile`, `search`, `invite`, `sessionAt`, `joinPreview`, `linkOffer`, `myCalls`, `keeperJob` and others), and every query asked signed out | `http.ts` (`runQuery`), `agent.ts` `runQuery`, MCP | By subject, as the 13 tagged ones are, or their own SQL; the public pages first, since a cold visitor pays for them | In part: screens move to named answers, but these answers still come from the cache |
| Reading a file | `http.ts` (`mayReadFile` over `readerOf`), `files.ts` `redirectToStored` (the row exists, `files.ts:278` in the review) | The SQL reader, and the file's row with the rows it names (as `sql-probes.ts` reads); a key read | No |
| Dry runs | `store.ts` `preview`, `agent.ts` `dryRun` and `moneyFor` (`?dry=1`, `agent.ts:80`), MCP `preview_command` (`mcp.ts:390`) | The scoped runner, planning without storing, as the shadow (step 6) does | No |
| Uploads and photo copies | `files.ts` `admitted`, `copyThrough` (`admitUpload` and `admitPhotoCopy`, `files.ts:110` and `:310` in the review); `store.ts` `upload` (7 callers) | Declared scopes through the loader (step 9 named it) | No |
| Other writes outside `execute` | `store.ts` `operate` (admin seed and people, `account.ts` linking), `runUpgrades`, `replay` (admin) | Scoped writes with a declared scope; upgrades in their own SQL | No |
| Account and trust checks | `account.ts` (`accountOfPlayer`, `claimableNow`, `claimLinkFor`, `claimPreview`, `linkOfferOf`, `useClaim`; lines 179-329 in the review); the minors' checks in `channel.ts` (`:108`) and `oauth-http.ts` (`:292`) | A Player or Person by key; the group's members and money through its scope for the claim link and the offer | No |
| Operator reads | `admin.ts` (seed count, people, links; lines 287-403), `simulated.ts` (count, reverse; lines 88-123) | Their own SQL | No |
| The rows engine's sync | `health.ts`, `typed-store.ts` `syncTyped` | Nothing: goes at release N+2 | - |

Steps to add before 9. Each is small and independent of piece 9 unless marked otherwise:

- **9a. Listening in SQL.** The poll and `/signals` learn who listens without the cache, and `/signals` with no vendor reads nothing.
  - *Built 2026-12-12, beside the old path; switched on 2026-12-13* (owner decision 3, `docs/design/notes/owner-decisions-2026-12-13.md`): the two route calls pass `from: 'sql'`. The cache path stays callable for the proofs, and the rows engine always reads it. The reader is now one statement for the subject reads too (it was two).
  - *Proof (PGlite, scripts not committed).* Every captured world was replayed (186 worlds, 774 commands). After each command, every actor in it was asked both ways: 8,201 readers, 32,804 `/changes` answers and 8,201 `/signals` answers (since the last command, feed 1 and 2, with and without a championship's page), plus 1,055 addresses (ids, addresses and former addresses in either case, and an unknown one). There were 0 differences. A Person with three Players, one of them in a deleted group, and that group's other members also matched: 25 actors, 0 differences.
  - *Measured* on a fresh process (a cold instance), as player-leo, with vendor `fake`, on the demo seed (1,324 rows) and on 100 cloned groups (78,024 rows), at 0 / 5 / 20 ms a round trip:

| Store | Request | From the cache | From SQL |
|---|---|---|---|
| Seed | First `/signals` | 496 / 939 / 1,576 ms, 46 statements | 134 / 163 / 131 ms, 1 statement |
| 100 groups | First `/signals` | 3,056 / 3,651 / 4,224 ms, 46 statements | 168 / 152 / 153 ms, 1 statement |
| 100 groups | First poll, with no vendor | 4,270 / 3,959 / 4,494 ms, 51 statements | 116 / 184 / 176 ms, 3 statements |
| 100 groups | Warm poll | 9 / 125 / 243 ms, 8 statements | 24 / 69 / 101 ms, 3 statements |
| Any | `/signals` with no vendor | 46 statements before this change | 0 statements, both ways |

  - *Cost and fix.* At 0 ms a round trip the SQL poll spends about 20 ms more at 100 groups: the reader's statement scans `players` by `personId` and `open_calls` by accepted application, and neither has an index. The subject reads already pay the same scan. Two expression indexes would remove it, but they are a migration, so they wait for the owner's word.
  - *The index (2026-12-13, owner decision 5).* The plan at 100 groups shows that only the calls scan: `players` by Person already goes through `players_by_person` (`subject_indexes`), so one index was built, not two. The statement now asks for the accepted applicants' ids as one expression (`acceptedApplicants` in `subjects.ts`), which `open_calls_by_accepted` indexes (migration `20261212183300_reader_calls_index`, `CONCURRENTLY`, in `docs/release-plan.md` as release "Reader"). Proven on PGlite only: the migrations in order with no invalid index, the file run twice; 2,283 ids (681 with hired calls, on answers written after the index) found the same calls by the old and new statements, with and without sequential scans; the 9a listening proof over every captured world, 0 differences. The reader's plan reads `open_calls` by a bitmap index scan instead of a sequential scan; at 506 calls the statement takes 4 to 5 ms either way on PGlite, and the gain grows with the calls.
- **9b. One statement for what changed and what moved.** `changesSince` and `movedBetween` become one statement (review finding 6). With 9a, a warm poll is then 2 statements, plus 1 when a day or a cup moved.
  - *Built 2026-12-12* as `changesAndMoved` in `store.ts`, used by the poll when it reads from SQL; the cache path keeps the two reads. `movedFor` keeps its rules (nothing without a cursor or channels, `everything` past the head or past `movedLimit`).
  - *Proof.* The 9a listening proof again, over every captured world: 32,804 `/changes` answers from SQL against the cache, 0 differences.
  - *Measured* at 100 groups, from SQL, at 0 / 5 / 20 ms a round trip: warm poll 28 / 43 / 86 ms and 2 statements (it was 24 / 69 / 101 ms and 3); first poll 133 / 171 / 179 ms, 2 statements.
- **9c. Closing polls as a scoped write.** It does not need step 7: it is no contract command, so it does not go through `execute`.
  - *Built 2026-12-12* as `closeDue(actor, at, 'scoped')` in `polls.ts`, beside the operator write (still the default). In one transaction it reads the reader's groups (`listenerIn`), takes those groups' locks under the shared global lock, reads only their open polls and those polls' days, and runs the same `closeDuePolls` over them. The plan is stored by `storePlan`, as any scoped write is, and a plan outside the held scopes runs again. The rows engine always operates.
  - *Suite.* `subjects.spec.ts` proves, for every persona before and at the deadline, that `closeDuePolls` over what the scoped close reads (`closeReads`) picks exactly the polls it picks over the whole store. No rule changed.
  - *Proof (PGlite).* Every captured world was replayed into one store and copied byte for byte. 60 days later, each actor in turn closed their groups' polls by the operator write on one copy and by the scoped write on the other: 185 worlds, 1,773 actors, 40 polls closed, the same count, the same tables (`typedDigest`) and the same change feed and subject heads after every close, 0 differences.
  - *Measured* on a fresh process at 100 groups, the first close at 0 / 5 / 20 ms a round trip: 3,518 / 4,446 / 5,028 ms and 54 statements by the operator write; 289 / 354 / 632 ms and 10 statements scoped.
- **9d. Named queries without the cache**, the public ones first: `championshipPage`, `invite`, `sessionAt`, `joinPreview`, `linkOffer`. It overlaps piece 9 and C22.5, so it is agreed with them.
- **9e. Files in SQL.**
- **9f. Writes outside `execute` through the scoped runner**: dry runs, uploads, `operate`, the admin replay. This needs step 7. Upgrades use their own SQL.
- **9g. Account and trust checks, and operator reads, in SQL.** The claim checks and the minors' checks are trust, so each comes with a PGlite proof against the cache.
- **The review's other two fixes:**
  - *Load the cache in one `UNION ALL` statement.* This cuts the 46 statements a cold instance spends on whatever still reads the cache until step 9. It is small and changes no answer.
    - *Built 2026-12-12* as `readWhole(db, 'one')` in `typed-store.ts`, beside `'each'`, which `loadAll` still uses (`wholeLoad`). Since the applied ids are read by key (below), neither way reads `processed_commands`.
    - *Proof.* Both ways read the same rows and ids (as built then, before ids by key) in all 185 replayed worlds (6,371 rows, 598 ids) and in both stores below.
    - *Measured* on a fresh process, at 0 / 5 / 20 ms a round trip. On the seed (1,322 rows): 562 / 881 / 1,428 ms and 42 statements become 393 / 404 / 299 ms and 1. At 100 groups (78,022 rows): 1,762 / 2,978 / 2,869 ms become 1,571 / 1,674 / 2,285 ms. Past the round trips, the time is the rows themselves.
  - *Prune `processed_commands`: decided against* (owner decision 4 of 2026-12-13, `owner-decisions-2026-12-13.md`). A command id is remembered for ever. The cold load's cost is fixed instead by never reading the table whole: each write reads its own two ids (the caller's key and the bare id) by key, in the statement that already reads the head (`catchUp`'s `asked`), so a command pays no round trip for them; the cache never holds them, and an id a write did not read throws (`IdsNeeded`) and is read before planning again.
    - *A bug found on the way.* `pgArray` built array literals with `JSON.stringify`, whose `\u001f` Postgres reads as `u001f`, so every caller's applied id was stored mangled. A cold instance never recognised a resent command: it ran the handler again, the table's key refused the insert, and after the retries the request failed instead of answering 204 (no second effect, thanks to the key). Fixed in `pgArray` on its own (C26.2, `claude/w26-applied-id-fix`), in the release candidate of 2026-12-12 that first carries the per-caller ids, so production never stored one mangled and no migration is needed. Every lookup asks both forms (`storedForms`), in the typed engine and in the scoped runner, for previews and local stores written before the fix.
    - *Proof (PGlite).* Every captured world replayed by the old and the new code: the same first answer for all 774 commands; then every command sent again, warm and after a new epoch (a cold instance): the new code acknowledged all 610 applied resends both times, the old code 610 warm and 16 cold (the bug). On 40 worlds the old code wrote (95 mangled ids), with no migration: all 103 commands applied there, resent cold, acknowledged with no table moving.
    - *Measured* on a fresh process at 100 groups, with 1,000,000 applied ids, three runs: the cold load 4.8 to 5.1 s and 172 MB of heap before, 2.3 to 2.4 s and 88 MB after (the same as with no ids); a write 4 statements both ways.

Step 9's "done when" then holds once 9a to 9g are switched on, stage E has removed the lists, and release N+2 has removed the rows engine.

## 5. What must be proven first, on throwaway PGlite only

Never against Neon, never with a migration run from an agent's session. Each is a script or a spec that fails loudly, on a PGlite folder made for it and deleted after.

1. **Same rows.** A command log replayed through the old runner and the scoped runner ends in the same `typedDigest`, row for row. Logs: the seed's scenario scripts; the money and trust fixtures; and the nightly export loaded into PGlite by the owner (the export is the only production data this needs, and it is a file).
2. **Every command was in it.** The replay prints which of the 170 names ran. The ones that did not are driven by hand and listed.
3. **Loud means loud.** With one entry narrowed on purpose: `500`, a `scope.outside` line, no row written, the command id not applied; with the entry fixed, the same request applies once.
4. **A stale copy is noticed.** Two runners over one database, writing to one group in turn: the second's copy is seen as behind `scope_heads`, read again, and nothing is lost. And with the version check alone (the head check switched off): still nothing lost, only a retry.
5. **A write the heads did not see.** The previous build's write (no `scope_heads` row), a sync, a move, a new epoch: every copy is dropped; none answers "unchanged".
6. **The crossings**, each by name, with two groups, two venues and two people: `createGroup`, `addPlayers`, `joinByInvite`, `answerGroupInvitation` with a link (the fold, with the append-only rewrite), `applyToCall` from outside, `requestBooking`, `cancelSession` freeing a court, `deleteVenue` in use, `removeCourt` in use, `startSeason`, an address and a code taken in another group.
7. **The numbers**, at today's size, ten times, and 100 synthetic groups, with the 5 ms and 20 ms round trips stage B used: a fresh instance's first command (target under 300 ms); statements per command (target: no more than today plus two); heap per held group; heap flat while writing to 100 groups in turn (eviction works); the wait for the head, unchanged.
8. **Locks.** With scopes known up front: no deadlock under two groups, a person and a venue written from both sides; the address lock still serialises two address writes.
9. **Replay still reproduces** (`backend.mjs replay`, the same minted ids) and a confirmed-first command's `effect` digest is the same through both runners.
10. **The migration**, if step 4 is taken: applied and rolled forward on a copy, with the previous build writing beside it.

## 6. Risks and open questions for the owner

### 1. "The handlers live in `apps/api`" collides with a lint rule

The prototype runs the handlers in the browser, and it must keep running the *same* ones or it drifts. Today it can because they sit in a package. `eslint.config.js` refuses a package importing an app (`appImports`, "share through a package"), and Turborepo refuses a cycle, so the API could not import anything from `@repo/mocks` once `@repo/mocks` imports the API.

| | A. `apps/api/src/commands`, and `@repo/mocks` imports `@repo/api/commands` | B. A package of the API's rules (say `@repo/rules`) that the API and the mock both import |
|---|---|---|
| The decision's letter | Kept | Bent: the folder is `packages/`, the owner is the API |
| Lint | One named exception to "packages import no app", for that one entry | None |
| Step 8 | One pull request renaming everything the API takes from `@repo/mocks` at once (handlers, `queries.ts`, `subjects.ts`, `standing.ts`, `fold.ts`: about 12,000 lines), since both arrows cannot exist together | File by file, small, in any order |
| The web's prototype bundle | Carries code from `apps/api`, through the mock | Carries a package |

**Recommendation: B.** It gives what the decision was for (no rule lives in a package called "mocks", one copy, the API is the authority and holds everything that touches a database), with no exception to a rule the repo enforces and no large flip. Everything else in this note is the same under A. If the letter matters more, A works and the note's steps hold; step 8 is then one big rename.

### 2. A wrong declaration fails a person's action

Carla, the treasurer, registers a payment from a visitor who played once in March. Suppose `registerPayment`'s entry forgot that "who may be a party" looks at past attendances.

- **Loud (proposed):** she sees "could not save, try again"; nothing is stored; we get an alert naming the command and the row; the fix is one line in `commandScopes`.
- **Quiet (rejected):** the handler does not find the visitor and refuses with "Not a player of this group". Carla believes it. Nobody is told.

The cost of loud is that a bug in our map becomes her failed tap. **Recommendation: loud everywhere, money included, but only after** step 2's week of observing, step 6's week of shadow, and every money and trust command having been seen in shadow at least once. No command is enforced before it was observed clean.

### 3. Three heavy readers: load the group's record, or ask for a fact

Bruno taps "vou" for Thursday. To apply the entry policy the handler reads his games, his show-up rate and his debt, from the group's every session, match, event, tally and attendance and its whole ledger. The caixa's commands read every attendance to know who ever played. With this design the first "vou" on a cold instance loads the group's whole record (after a year: about 3,000 rows, 1 MB); the next ones find it held and cost one version check.

The alternative is that such a handler asks for a *fact* ("Bruno's trust profile", "everyone who ever played here") that the loader computes with the same `@repo/domain` function from a narrow query, remembered until the history version moves, as the named queries already do. Then "vou" loads about 50 rows always. But it changes the handlers' shape, so it cannot be a no-behaviour-change step.

(Decided otherwise: decision 15, facts by name; section 8, "Facts".) **Recommendation was: ship with `record`**, the same code and the same answers, and reopen facts by name when a cold "vou" passes 300 ms or a group's record passes 5 MB. The declarations do not change when that day comes; three helpers do.

### 4. `backend.ts` and the branches in flight

Steps 2 and 3 edit small parts of a file most branches touch; step 8 moves it. **Recommendation:** never split it as part of C22.8; move it whole, so branches merge through the rename; the coordinator lands step 8 in a quiet hour and rebases what is open the same day. Split by area afterwards if wanted. One writer at a time on the file for steps 3 and 8, as for the contract.

### 5. Two migrations, and when the gain shows

- `scope_heads` (step 4) and the indexes the probes need (an address's former names, a venue's use inside `places` and `slots`, bookings by purpose, a competition's series) are migrations: additive, built `CONCURRENTLY`, each shipped alone on the owner's word. **Recommendation:** take `scope_heads`; for the probes, add an index only where the command is frequent (addresses) and let the rare ones (`deleteVenue`, `removeCourt`, `startSeason`) scan their table until it is measured slow.
- Memory and cold start do not fall until the cache has no reader, which is after stage E and release N+2. **Recommendation:** run steps 1 to 7 now-ish regardless, since they end the per-command scans and prove the declarations while there is one group; let step 9 follow stage E.

## 7. In one page

- Today every API instance holds every row and runs `@repo/mocks`' handlers on it; every command scans tables of every group.
- Target: each command declares what it reads in the subjects' vocabulary; the API loads that, per group, checked against the group's version; a read outside throws.
- 99 of 170 commands need a group's core and at most one day or championship. 21 cross a person and a group or a venue and a group. Three helpers read a group's whole record.
- The mock keeps no rules and runs the same handlers under the same guard.
- Ten steps, none changing behaviour; the guard observes before it enforces; a shadow week before the switch.

## 8. As built (2026-12-12, while the owner was away)

The owner's decisions of 2026-12-12: 13 (option B: a package of the API's rules, `@repo/rules`), 14 (loud everywhere, money included, only after the observing and shadow periods), 15 (the three heavy readers read named facts, as their own step after the no-behaviour-change ones), 16 (`backend.ts` moves whole in a quiet hour, then is split by area), 17 (`scope_heads` is taken; every probe is measured at ten times today's data and gets every index the measurement asks for).

### Steps 1 and 2: the declarations and the guard

- **`commandScopes`** (`packages/domain/src/command-scopes.ts`): one entry per command (170), a function of the parsed input. The shape moved from section 2's sketch:
  - `me` is not a field: every command reads who acts, so the guard always holds the actor's Person and Players.
  - A `ScopeRef` is a group id or any row by resource and key (`{ row: 'matches', id }`); the loader resolves it through the row's parents. So `day` and `cup` are one field, `game`: a match, draft, poll, call or attendance resolves to its day or its championship.
  - `whole` names the groups read and written whole: `linkPlayer`, `mergePlayers`, `answerGroupInvitation` (the fold, [j]), `deleteGroup` and `restoreGroup`.
  - `people` takes ids or refs (a membership's Player): a group command that edits a Player of P1's shape (no group) writes a person's scope.
  - Any row whose key is in the input is read by key, fresh, whatever its scope. That covers [c] (a new id is free) and every venue, photo or session an input names, so they are not declared.
  - A ledger command naming a championship declares it: the runner settles every championship an input names ([o]), today's behaviour.
- **The guard** (`packages/rules/src/scope-guard.ts`, `guardStore`): wraps the store `run` hands the handler and the runner. Inside is the actor's own subjects, keys the input names, named rows (Players, people, photos, venues) that a row read names, and the declared parts by `placementOf`. Writes are checked by stored scope (the lock): the row's group, championship, venue or person must be one the entry holds.
  - `observe`: answers as today. It tells `get` misses on keys nobody looked for, `rows` of a resource no declared part holds, writes outside, the whole tombstone list, another person's archive. It does no work per row: a `get` hit outside is told only in `strict`, because an observing scan answers whole and the guard cannot tell a key the scan gave from one the handler should not have had.
  - `strict`: throws `OutsideScope`, and `rows` answers only what is inside the declared parts, as the scoped loader will. A declaration too narrow for a scan shows as a different answer, so the money and trust suite in strict mode is the proof that the declarations hold for what it drives.
- **Where it runs.** The API (both engines) observes, one `scope.outside` line per finding (`apps/api/src/scope-watch.ts`); no alert while observing. The prototype observes and tells the console. The suite's fixture passes no guard: step 3's proof is that it passes unedited. Strict is a second pass run by hand (the fixture given `scopeGuard: { mode: 'strict' }`, nothing committed), until step 5's spec runs the suite through both runners.
- **What strict found on the suite before any narrowing:** a membership of P2's shape (held on its Player) had to resolve to its group (the loader reads `players.membership_id`), and `castVote`/`submitBallot` read every tombstone through `readerOf` ([k]). Nothing else: the suite's commands read inside their declarations.
- **Not proven by this step:** commands the suite does not drive (venues, bookings, most of the match day, media). A clean observing log cannot prove a scan's declaration; step 5's dual run and step 6's shadow do.

### After P3 (2026-12-12): a membership is its Player

P3b to P3d took away the `memberships` resource, the membership archive and `updatePlayerDetails`, `setPlayerCode`, `updateMember` and `addExistingPlayer`. The declarations follow: a membership command names its membership with a `{ membership }` ref, which resolves to the Player that holds it (by key or `players.membership_id`, indexed by `players_by_membership`), in the group or gone from it; the guard no longer watches an archive. An outsider's network card now covers their Person and every Player linked to them, so the [h] probe takes that set of ids.

### Step 3: the wide helpers behind probes

- **The port** (`packages/rules/src/probes.ts`, `Probes`): eight questions about the whole store, each answered today by `memoryProbes` (`packages/mocks/src/memory-probes.ts`) with exactly the scan its helper made, over the store unwatched. The scoped loader will answer each with an indexed query (decision 17 measures them).
  - [a] `addressUsers(address)`: the sessions and championships whose id, address or former address it is, case aside; `slugsInUse` and `refuseIdThatIsAnAddress` ask it instead of scanning both tables.
  - [b] `codeHolders(code)`: the people and Players holding a code (`personWithCode`).
  - [e] `venueInUse(venue)`, `courtInUse(court)`: yes or no, never rows (`deleteVenue`, `removeCourt`).
  - [f] `venueReach(actor)`: the groups the actor runs and the clubs they manage (`reachOf`).
  - [g] `bookingsFor({ sessions, competitions, group })`: what `releaseCourts` gives back.
  - [h] `networkOf(player)`: one person's attendances, those days and the vouches for them (`callDecision` for an outsider); the facts step replaced it with the card itself.
  - [n] `seriesCups(series)`: a league's championships (`startSeason`).
- **Rows a probe returns are read by key**: the guard admits them, read only, except the bookings `releaseCourts` changes (admitted to be written). A yes-or-no probe admits nothing.
- **Narrowed without a probe**:
  - [d] `execute` checks the input against `keyedHidden(db)` (`deletions.ts`): each id asked with the tombstones of what it is and of its parents, the same answer as `hiddenOf` without reading every tombstone and every row.
  - [k] `votesOnDay` asks only the day's own open calls and `hiredDays` of them, with `keyedHidden`, instead of building the whole `Reader`.
  - [q] `setMatchPlace` passes no venues: a session's match never reads them.
- **Proof**: the money and trust suite passes unedited (182 of 182). Its strict pass, by hand, now passes whole (it failed three [k] tests before), and its observing pass logs nothing.
- **Not done here**: the prototype keeps observing rather than throwing. The suite does not drive venues, bookings, most of the match day or media, so a strict prototype could break `pnpm dev` for every other branch on a declaration nothing has checked. It goes strict after a pass of `/dev` with the console watched.

### Step 4: `scope_heads`

- **The table** `scope_heads (scope text primary key, seq bigint)`: each stored scope's head, the sequence number of the last write that changed a row of it. It is written in the one statement that already writes the change row, `subject_heads` and the subject log (`recordChanges`), so a write costs no extra round trip.
- **Two `store_meta` columns, not one**: `scopes_seq` (the last write the heads hold) and `scopes_floor` (the highest write they missed), as `subjects_seq` and `subjects_floor` do. A write that finds `scopes_seq` behind the head (the previous build during a release, the rows engine, a sync, an import) raises the floor to it; the move and the sync set it to the head. A copy of a scope read at or after the floor, whose head has not moved past it, is unchanged; anything else is read again. One column could only say "behind", not since when.
- **No backfill**: a scope with no row reads as "not held"; the first write after the release keeps the heads from there.
- **Shipped like stage B's tables**: the migration and the code that writes it go in one release, the migration first (`release.yml` migrates before it deploys), so a build that writes `scopes_seq` never meets a database without it. Previews and `pnpm local` migrate before they start. The release plan has its row.
- **Proven on PGlite only** (a folder made for it and deleted): after the seed, every scope a typed table holds has a head, and each head equals that scope's newest write in `store_changes`; a write to one group moves only `g:<group>`; after a write that kept no heads, the next write raises `scopes_floor` (and `subjects_floor`) to it and `scopes_seq` is the head again.
- Nothing reads it yet: the scoped runner (step 5) does.

### Facts: the three heavy readers ask by name (decision 15)

Bruno taps "vou" for Thursday. Before, the handler read his games, his show-up rate and his debt from the group's every session, match, event, tally and attendance and its whole ledger, so the command declared the group's `record` and `money`: a cold "vou" would load a year of the group. Now it asks one fact, `trustProfile(group, Bruno)`, and declares only that it asks it. Carla registers a payment from a visitor who played once in March: the caixa asked "who ever played here" by reading every attendance of the group; now it asks `attendees(group)`. Ana, from another group, applies to a call: her network card was built from every attendance, session and vouch of every group; now it is `networkCard(Ana, today)`, which finds her Person and every Player linked to it (P3) inside the fact.

- **The port** (`packages/rules/src/facts.ts`): `Facts = { trustProfile, attendees, networkCard }`; `networkCard` answers `unknown`, `minor` or the card (`NetworkFact`), so the handler keeps its two refusals. A fact returns an answer, never rows: the guard admits nothing and a command cannot write through one.
- **Declared like a probe**: `ScopeAsk.facts` names the facts a command may ask. The guard is told of each ask (`declaredFacts`) and reports (observe) or refuses (strict) one not declared.
- **Same answers**: `memoryFacts` in `@repo/mocks` is the helpers' own code moved behind the port, over the store unwatched; each fact is computed with the same `@repo/domain` function (`trustProfileOf`, `networkCardOf`). The suite's entry-policy, caixa and call specs pass unedited.
- **What each command now declares**:
  - `answerSession`: its day (`game`) and the `trustProfile` fact; no `record`, no `money`.
  - `applyToCall`: its call's day or championship and the `trustProfile` and `networkCard` facts.
  - The seven caixa commands of [r]: `money` and the `attendees` fact; no `record`.
- **Kept until the group moves, not the history**: the note's sketch said a fact is remembered "until the history version moves". It is not true of these: `attendees` counts answers to open days, and `trustProfile` counts the matches of unfinished days and a vouch (the group's core). So the scoped loader keeps `trustProfile` and `attendees` of a group while the group's `scope_heads` row (`g:<group>`, step 4) has not moved and the floor is below it, and computes them again otherwise. The account (phone, identity) is the Person's since P3 and is not kept: it is read by key each time, beside the kept counts. `networkCard` is a person across groups: never kept, one indexed query by its ids (`attendances_by_player`) each time.
- **The narrow queries** (step 5's SQL, measured under decision 17): `trustProfile` reads the group's sessions, those days' matches, events and tallies, the person's attendances in the group, the group's vouches for them and the group's ledger rows naming them; `attendees` is `SELECT DISTINCT player_id` over the attendances of the group's sessions; `networkCard` the person's attendances, those sessions by key, and the vouches for them.
- **Left on `record`**: `reviewPlayer` (whether two played together, and what a linked review is about) reads finished days; it is rare and stays on `record`.
- **Proven**: the suite unedited except `command-scopes.spec.ts` (its [r] and entry-policy assertions now ask for the facts and refuse `record` and `money`); strict and observe by hand, all pass and nothing outside; and with `answerSession`'s fact taken out, strict refuses 17 of the suite's tests with `fact trustProfile`, so the guard sees every ask.

### Step 5: the scoped runner, designed

The handlers are synchronous: `run`, `Probes` and `Facts` answer at once, and a scoped runner cannot await SQL in the middle of a command. Making them asynchronous would edit every handler in a file other branches are in, and step 8 must be a rename with no line edited, so the runner works around them:

- **Ask, then run again.** The runner hands the handlers ports that answer only from what it has already loaded. An ask it has no answer for (a probe, a fact, a `get` of a key nobody loaded) throws a sentinel naming the question; the runner answers it in SQL in the same transaction, remembers it, and runs the command again on a fresh copy, with the same `at` and the same minted ids (as `replay` holds them). `typedWrite`'s `Again` loop is the precedent. Most commands need one pass: what they read is in their declaration, loaded before the first run; a probe or fact whose arguments come from a row (`trustProfile`'s group from the session, `attendees`' from a claim) costs a second.
- **Never a quiet fallback.** `watched` builds `memoryProbes(ctx.db)` and `memoryFacts(ctx.db)`, and `probesOf` and `factsOf` fall back to them. Over a partial copy those would answer wrong without a sound: an address reads as free, a trust profile as no games. `createMockBackend` takes the runner's ports instead (a few lines in `watched` and `Context`), and in the scoped runner nothing falls back to memory: an unanswered ask throws.
- **The guard enforces** (`mode: 'strict'`) inside the runner only. A read outside the declaration is a bug there, `500` and no row written; the old runner stays the one `execute` uses (decision 14).
- **In two slices.**
  - First, no copy: each command loads its declared parts fresh, from the typed tables by scope (`g:`, `p:`, `v:`, `c:`) and by key, with SQL probes and facts. That is enough for proofs 1, 2, 3 and 6 of section 5 (the same rows as the old runner, every command seen, loud means loud, the crossings).
  - Then the copy per group, checked against `scope_heads` and evicted past a bound (proofs 4, 5 and 7). The copy is an optimisation; the row `version` check stays the guarantee.
- **Where**: new files in `apps/api` only (`scoped-runner.ts`, `sql-probes.ts`, `sql-facts.ts`), taking the guard and the ports from `@repo/rules`. The proofs are scripts on throwaway PGlite, never committed. The suite keeps running with no database.

Step 6 (the shadow) gives the scoped dry run the real run's `at` and minted ids, or every plan that creates a row would differ, and logs a difference without storing anything.

### Step 5, slice 1: as built

- **The core is in `@repo/mocks` (`scoped-run.ts`)**, beside `backend.ts`, and moves with it in step 8: the prototype and the API run the same loop. `ScopedCopy` holds what a run has read (rows by key, keys known absent, tombstones, command ids, and the answered extents, persons, memberships, probes and facts); a read of anything else throws `Need`, naming the question. `scopedPass` asks first for who acts, the command id and every key the input names (with the Players holding any of them as a membership), then for the extents the declaration reaches (`reachOf`), then runs the handler on a fresh overlay with the guard strict and the copy's ports. `runScoped` answers and runs again, with the same clock and ids, at most 24 times; a batch that teaches nothing throws. A key the copy was never asked reads as absent and the pass goes on, so one pass learns every key it reads; a pass that missed anything is thrown away, with its answer and its `scope.outside` lines. The plan then asks every written key not yet read, at once. Passes count how deep reads chain, not how many there are.
- **An extent is a whole stored scope**, never cut to the guard's `isInside`, so a handler's scan over it is whole: `g:` with the bookings the group asked for, `k:`, `v:`, `c:` with the venues the club runs, and a person (their Person, every Player that is them, their `p:` rows and the invitations to any of them). The guard cuts reads; the load never does.
- **The seam in `backend.ts`** is one option: `createMockBackend({ ports })`. With it, `watched` never builds `memoryProbes` or `memoryFacts`.
- **The API (`apps/api`)**: `scoped-runner.ts` (`scopedWrite`, the typed engine's contract: the same lock guess, head checks, `Again` on a scope written outside the locks, version checks and store), `scoped-load.ts` (every statement one `UNION ALL` over the tables, each row kept as stored with its version, removed rows too), `sql-probes.ts` and `sql-facts.ts`. A probe or fact reads in SQL every live row that can bear on it, a superset on decision 17's indexes, and the same `memoryProbes` and `memoryFacts` answer over those rows alone (`rowsDb`): the SQL never re-derives a rule. The plan reads the run's rows through a `Base` that throws `Need` for a row never read, and for a scan that must be whole (a group's ledger in the money effect, a person's Players in subject placement) unless that part was read whole: `typedWrite`'s `changesOf`, `effectOf` and `storePlan` serve both runners unchanged.
- **The money and trust suite runs both runners on every command**: the scoped core over a copy answered from the whole store (`memoryAnswers`), then the old runner given the ids it took; the same answer, rows, tombstones and command id, or the test fails.
- **Proofs on throwaway PGlite** (scripts not committed; results in the hand-over notes):
  - 1 and 2: every command the suite sends (recaptured 2026-12-12 with link players and the newer specs: 671 replayed in 186 worlds, 52 names), replayed per world on two fresh stores, the typed engine (through `typedWrite`) against `scopedWrite` given its clock and ids: the same answer and `typedDigest` after each command, the same write report (rows, made, repeated, skipped, the money `effect` and its digest, `wrote`, signals; 208 commands moved money), and the same change feed, subjects, scope heads, mirror and command log at the end. Every question the scoped run asked is answered again from the whole store before the command and compared.
  - 3: registerPayment's entry narrowed (its fact, then its group): a throw (`OutsideScope`, the HTTP layer's `500`), one `scope.outside` line, no row, the command id unapplied, no log line; restored, the same request applies once and, sent again, writes nothing.
  - 6: the crossings, on the demo seed: a group created with a slot at another group's venue, a Player added from another group, an invite link joined, an invitation answered with a link (the fold), a call applied to from outside, a court booked at a club's venue, a day cancelled freeing its court, a venue and a court in use, a new season, an address and a code taken elsewhere. They found one gap: `startSeason` reads last season's championships whole, which its input does not name, so the `seriesCups` probe admits the championships it answers as read whole (never written). Observing could not see it: it answers scans whole.

### Step 5, slice 2: the copies, as built

- **One copy per stored scope per instance** (`scoped-copies.ts`, `ScopeCopies`), its rows as read with their versions, least recently used dropped past a bound on rows (200,000 by default). A copy is a cache, never a source: every row a command writes is still checked by its version under the locks, so a wrong copy costs a retry, never a lost write. Even so it is used only when it is provably still the scope: `scopes_seq` at the store's head (the heads hold every write), the copy read at or after `scopes_floor` (the last write they missed), and the scope's head at or below the copy. Behind, the copy is brought up by the keys `store_changes` names for the scope since it was read; otherwise the scope is read whole. A new epoch or typed generation drops every copy.
- **A copy is never changed once held**: a refresh builds new rows (only the changed tables are copied) and keeps them unless a newer copy is held, so a command still reading the old one sees one moment of the scope.
- **Only a scope's own rows are copied.** What it takes from other scopes (a group's bookings at others' venues, a club's venues) is read every time.
- **A row that moves between stored scopes now counts for both** in the typed engine: the scope it leaves is locked, its head moves, and the change feed tells it (`RowWrite.left`). Before, a copy of the old scope would have kept the row, and a screen of it would not have dropped it.
- **A pass's questions are answered in one statement** (`Batch`: a `UNION ALL` whose rows carry the part that asked, a person's Players found once in a `WITH`), after one more for the heads of the scopes read through copies and the keys the log names for them; probes and facts keep their own. registerPayment went from 27 statements to 16, the old runner's being 12 once warm.
- **Proofs on throwaway PGlite** (scripts not committed; results in the hand-over notes):
  - 4: the crossings, and the full replay (671 commands in 186 worlds), with two instances' copies alternating on one store: the same answers, rows and write reports as the old runner, and every question answered as the whole store would (4,252); copies were used fresh 85 times and refreshed by key 234 times. With the head check switched off the same replay gives 145 different outcomes and 292 stale answers: the check is what keeps them out.
  - 5: a write that keeps no heads (the previous build, the rows engine), a sync or move (new generation) and a restore (new epoch): the next command read the group whole each time and answered the stored row; after a write that keeps heads, the copy is refreshed by key again.
  - 7: on 100 cloned groups (767 rows each, 78,020 rows in all), the first command on a fresh instance takes 657 / 489 / 741 ms at 0 / 5 / 20 ms a round trip, against the old runner's 4,479 / 3,709 / 5,575 ms, and stays flat as groups are added (10 groups: 199 / 376 / 598 ms); once warm, 147 / 428 / 599 ms against 74 / 254 / 475 ms, the old runner holding the whole store in memory. A held group costs about 790 KB of heap; writing to the 100 groups in turn three times under a bound of twelve groups' rows evicted 288 copies and kept the heap at 208 MB each round.

### Step 5, the warm path (2026-12-12)

- **The heads come with the head check.** The statement a run checks the store's head with (`readStart`) also reads the heads of the scopes it locked and of the own scopes (`p:`) of the person who acts and of every Player that is them, the log's keys since each copy held of those, and which Players are whose. A pass reads another head only for a scope it did not cover whose copy is held.
- **A person's own scopes come through the copies**, like a group's: what lies outside them (their Person, the Players that are them, the invitations to them) is read each time, in the pass's one statement.
- **The first pass asks what the second would**: the whole of each scope the command locked (its reach, nearly always) and the person part of the actor's other Players. Through current copies this costs no row; cold, it reads what the second pass would have.
- **The lock guess comes from the copies** when they hold any row the input names, as the typed engine guesses from its cache: a key no copy holds is taken as no row, and a write outside the scopes guessed comes back as `Again`, which guesses in SQL.
- **A fact over a group's own rows** (`attendees`, `trustProfile` when the Person was read) is answered from the rows held when the run read that group whole (`heldFact`), with the same code.
- **Warm, the scoped runner makes the old runner's round trips** (12 for registerPayment: the locks, the start, one read, the writes) and takes no longer: on 100 cloned groups, a warm command takes 18 / 208 / 385 ms at 0 / 5 / 20 ms a round trip against the old runner's 34 / 217 / 393 ms, and a group not yet held 208 / 362 / 550 ms (13 round trips) against the old runner's first command, 1,349 / 1,787 / 2,546 ms. The full replay (671 commands) stays at 0 differences with copies off and with two instances' copies; holding every group and its people costs about 830 KB of heap a group.
- **Proof 2, widened** (2026-12-12): a driver on the demo seed (scripts not committed) sends 120 commands that apply 108 of the 110 names the suite never sent: the match day, media, venues, clubs, bookings, competitions and series, group settings, and every removal with its restore. The two left, `addMedia` and `addVenueMedia`, need a file uploaded and unused, which is not a command. Replayed through both runners they found three declarations short: `deleteSession` and `deleteCompetition` read the group's money (refused while the caixa counts entries for them) and `decideBooking` writes a booking its group asked for; all three now declare it, with suite cases for the first two. The memory answers the suite drives the scoped runner with now give an extent's and a person's tombstones, as the SQL does. After the fixes: 0 differences on the 120, with and without copies.

### Decision 17: the probes measured

Each probe and fact as the scoped runner will ask it, on PGlite, the seed loaded ten and a hundred times with every id, address and code its own (the seed is the size of production's export: 274 answers, 81 Players, 24 days). Median of five, after one warm-up, in milliseconds; "seq" a scan of the table, "idx" an index.

| Probe | 10x | 10x, indexed | 100x | 100x, indexed |
|---|---|---|---|---|
| a addressUsers sessions | 0.67 seq | 1.2 seq | 6.56 seq | 1.1 idx |
| a addressUsers competitions | 0.85 seq | 0.82 seq | 4.84 seq | 2.09 idx |
| c membership held on its Player | 0.64 seq | 0.44 idx | 6.87 seq | 0.97 idx |
| b codeHolders players | 0.23 idx | 0.46 idx | 0.69 idx | 0.79 idx |
| b codeHolders people | 0.19 idx | 0.47 idx | 0.62 idx | 0.57 idx |
| e venueInUse sessions | 0.64 seq | 0.97 seq | 9.28 seq | 8.64 seq |
| e venueInUse competitions | 0.58 seq | 0.81 seq | 7.09 seq | 5.19 seq |
| e venueInUse matches | 0.45 seq | 0.37 idx | 8.26 seq | 0.7 idx |
| e venueInUse groups | 0.31 seq | 0.46 seq | 2.25 seq | 1.26 seq |
| e venueInUse bookings | 0.44 seq | 0.36 idx | 1.41 seq | 0.69 idx |
| e courtInUse sessions | 1.24 seq | 0.98 seq | 11.32 seq | 9.96 seq |
| e courtInUse matches | 0.6 seq | 0.87 seq | 11.59 seq | 8.65 seq |
| e courtInUse competitions | 0.81 seq | 1.54 seq | 6.55 seq | 5.64 seq |
| e courtInUse groups | 0.51 seq | 0.46 seq | 2.43 seq | 2.11 seq |
| e courtInUse bookings | 0.45 seq | 0.42 seq | 1.84 seq | 1.95 seq |
| g bookingsFor session | 0.23 seq | 0.33 idx | 2.04 seq | 0.37 idx |
| g bookingsFor group | 0.17 idx | 0.8 idx | 0.55 idx | 0.4 idx |
| h networkOf attendances | 0.31 idx | 0.65 idx | 8.36 seq | 0.55 idx |
| h networkOf vouches | 0.21 seq | 0.43 seq | 0.84 seq | 0.64 idx |
| n seriesCups | 0.56 seq | 0.68 idx | 3.29 seq | 0.49 idx |
| f venueReach clubs | 0.19 seq | 0.55 seq | 0.78 seq | 0.44 seq |
| fact attendees | 0.53 idx | 1.45 idx | 1.48 idx | 1.02 idx |
| fact trustProfile ledger | 0.23 idx | 0.51 idx | 0.61 idx | 0.36 idx |
| fact trustProfile events | 0.83 idx | 1.37 idx | 7.25 idx | 5.13 idx |

- **At ten times, nothing asks for an index**: every probe answers in 1.5 ms or less, scan or not.
- **At a hundred times**, the scans that read every group grow with the platform, not the group. Seven indexes, all used by the planner there, cut those of frequent commands by 3 to 15 times; they are `20261212110853_probe_indexes` (concurrent, its own file):
  - `sessions_by_lower_id`, `competitions_by_lower_id`, `sessions_by_former_address`, `competitions_by_former_address`: an address is free ([a]: `createSession`, `setSessionAddress`, `createCompetition`, `setCompetitionAddress`). The address itself already has `sessions_slug` and `competitions_slug`: addresses are lowercase by their schema.
  - `players_by_membership`: a membership held on its Player ([c], `refuseTakenIds` and every membership command since P2).
  - `attendances_by_player`: an outsider's network card ([h], `applyToCall`).
  - `bookings_by_session`: the courts a day gives back ([g], `cancelSession`, `deleteSession`).
- **Left scanning**, rare and under 12 ms at a hundred times: whether a venue or a court is in use ([e], `deleteVenue`, `removeCourt`: the answer is spread over JSON arrays of places and slots, and an index helped only the matches' part), a league's championships ([n], `startSeason`), the clubs one manages ([f]), the vouches for one person (0.8 ms). Measure again when the platform passes fifty times today.

### Step 6: the shadow (2026-12-12)

Owner decision 4 of 2026-12-13: the release that carries it turns the shadow on in production; the switch (step 7) is its own later release, after a week in which nothing differed and every money and trust command was seen. Both are rows in `docs/release-plan.md` ("Shadow", "Switch"). Built on the ids branch: before it, the old runner finds a warm resend applied and the scoped runner (asking by key) does not, a false difference.

- **Where it runs.** Inside `typedWrite`'s transaction, after the old runner planned and before `storePlan`, under `SAVEPOINT scoped_shadow`, always rolled back and released. Never a second `scopedWrite`: that would take its own locks while the real write holds them, and wait on itself. `shadowPlan` (`scoped-runner.ts`) guesses the scopes as the scoped runner would, checks the head through this instance's copies, and runs `runAndPlan` with the real run's clock and ids; it stores nothing. The cache guard is untouched: the shadow reads SQL and the copies only.
- **What is compared** (`shadowKinds`, a fixed set): the answer, whether the id was found applied (`repeated`), every part of the plan but its scopes (`rows`: the writes, the applied id, the mirror, the keys and the resources changed; `readers`: the subjects and the audience), the money effect, how many ids were taken, and whether every scope written was one the scoped runner would have locked (`scope`). Arrays are compared whatever their order. A read outside the declaration is `outside`, any other failure `failed`: both are the 500 the switch would answer, counted here and never thrown, and logged with the read's kind and resource or the error's name only.
- **`scope` is counted but is no difference**: the old runner also guesses its locks and runs again on `Again('scope')`, and a command that makes a new scope (a new group) always does; the scoped runner would do the same. Over the capture it is not only the creates: 76 applied runs of 10 commands planned a scope their declaration did not lock (`postAvailability` 30 of 30, `createCompetition` 20, `setPersonCode` 8, `withdrawAvailability` 7, `verifyIdentity` 3, `claimProfile`, `updatePerson` and `removeMember` 2 each, `setContact` and `addPlayers` 1). After the switch each of those runs twice. Before the switch, each declaration is widened to what its plan writes, or the extra run is accepted by name.
- **Only arrivals**: no dry run, replay or row upgrade.
- **What is kept**: after the command commits, one `store_events` row, kind `shadow`, with the command's name in `command` (only names the contract knows), its HTTP `status`, `same` or the kinds that differed in `code`, and how the old runner ended it in `detail` (`applied`, `repeated`, `answered`): only `applied` exercises a plan. No actor, id, input or message: counts only. Never a per-name counter upserted inside the command's transaction (it would serialise every writer on one row); written after commit through `recordEvent`, awaited as `observe` keeps its events (a frozen function would lose a write left running), bounded at 2 s and never thrown, and kept the 30 days the other events are. The plain `events` listing leaves them out.
- **The report**: `GET /api/admin/shadow?days=7` and `node apps/api/scripts/backend.mjs shadow [--days n]`: per command, seen, how each ended, same and each kind counted; the money and trust commands (the contract's `money` and `trust` flags) with no applied run in the window; and `clean`, true when no kind but `scope` was counted and every one of them was applied. It reads its own database: the commands driven by hand on a preview are read from the preview's report (`docs/release-plan.md`, "Shadow").
- **Off by default**: `SCOPED_SHADOW=1` turns it on, read on each write.
- **Proofs, on throwaway PGlite** (2026-12-12, scripts not committed; every command run at its captured time, so two runs off give the same digest):
  - *Off and on:* all 185 worlds (774 commands) give the same answers and the same digests.
  - *Over the capture:* 774 arrivals shadowed, 0 differences that count; `scope` on 76 applied runs (above). Refusals (170) and resends (774, 603 of them applied before) all record `same`.
  - *Retried:* each command's own key slipped into `processed_commands` after the shadow on its first attempt, so `storePlan` throws `Again('version')`: 598 writes ran the shadow twice and recorded one row each, with the same answers.
  - *Narrowed:* `addCharge` declared as its group's core alone: its 16 applied runs counted `outside`, every write the same.
  - *Forced error:* the statement after the savepoint failed in Postgres on every shadow: 147 `failed`, every write and answer the same.
  - *Cost* per command over 15 worlds (73 commands): 18.1 statements off, 25.6 on; 292 to 415 ms at 5 ms a round trip, 575 to 814 ms at 20 ms (PGlite's own time included).
  - *Found and fixed on the way:* the scoped loader's applied-id read had lost its placeholder's `# C22.8 part 2: the handlers leave `@repo/mocks`, and writes load per scope

A design note, written 2026-12-12 from `origin/staging`. No code changed. Part 1 (the command-to-permission map, `commandPermissions`, enforced by `allow`) is done. This note covers the rest of stage F of `docs/design/data-loading.md` (decision 11, section 11): where the command handlers live, what each one declares that it reads, and how the API stops holding every row.

Read from code, not from memory of it: `packages/mocks/src/backend.ts` (7,160 lines; `handlers` is lines 2224 to 5908), `standing.ts`, `deletions.ts`, `fold.ts`, `apps/api/src/typed-store.ts`, `store.ts`, `eslint.config.js`. Section 3's table comes from a script that walked every handler's calls to `ctx.db` through its helpers; the cross-scope helpers were then read by hand. The script is not in the repo; step 2 of section 4 replaces it with a recorder that runs in the product.

## 1. How it works today

### The journey of one command

Ana taps "gol" on the board. `POST /api/v1/commands/recordGoal` reaches `store.ts` `execute`, which calls `typedWrite` (`typed-store.ts`):

1. **Guess the locks.** `guessScopes` walks every string in the input and looks each up in `cache.scopeOf`, a map of every key in the store to its scope. It takes the global lock shared and the guessed scopes exclusive.
2. **Catch the copy up.** `catchUp` reads `store_changes` since the instance's `cache.seq` and re-reads the rows those writes name. An instance with nothing (`cache.seq === 0`) runs `loadAll`: every table, whole.
3. **Run the mock's handler.** An `Overlay` (copy-on-write over the cache) is handed to `createMockBackend` as its `Db`; `backend.execute(name, body, actor)` is exactly what the prototype runs in the browser. The handler is synchronous and reads whatever it likes.
4. **Store the difference.** The rows the handler put or removed are written, each only if its `version` is still the one read. If a written row's scope was not held, or a version moved, the transaction rolls back and the command runs again (a third attempt takes the global lock exclusive).

Reads (`typedRead`: the lists, the untagged named queries, the upload checks) answer from the same cache. The subject reads of stage B do not: they are SQL.

### On what copy

One `cache` per API instance: every row of every resource, every tombstone, every applied command id, and `scopeOf` for every key. Nothing in it is per group.

### What that costs

| Cost | Number | Source |
|---|---|---|
| Memory per instance | heap +32 MB (353 MB resident) at today's size; +104 MB (459 MB) at ten times | data-loading.md section 12, PGlite, 2026-12-11 |
| A fresh instance's first answer | every list 3.2 s; 10.5 s at ten times (14.4 s at a 20 ms round trip) | same |
| A named query still on the cache, cold | `groupMoney` 1.9 s, because it loads every row first | same |
| Growth | 0.6 to 1 MB and 2,500 to 4,000 rows per group per year; 100 groups for a year is about 100 MB held by every instance | data-loading.md section 2, arithmetic |
| Work per command, unmeasured | every command scans whole tables (below) | read from code |

Three things every command does today, whatever it is about:

- `execute` calls `hiddenOf(db)`: all tombstones, then every session, competition, match and media row in the store, to learn whether the input names something deleted.
- `allow` (and `actingIn`, `standingOf`) calls `playerIn` and `membershipsOf`: every player and every membership in the store, filtered to one group.
- `run` calls `competitionsTouched`, and for a championship `settleCompetition`, which scans every match event and ruling in the store to find one championship's.

So a goal in one group costs time proportional to every group. That is invisible with one group and is the second reason, after memory, that this is due "before a tenth group exists or a cold start passes 5 s".

### What already holds, and is kept

- No handler changes a row it was handed; append-only resources only get new rows (backend.md, "Typed store").
- Versions are the guarantee and locks the fairness: a stale read can never overwrite a newer row.
- Every row has a stored scope (`g:`, `k:`, `s:`, `p:`, `v:`, `c:`) and every row's subjects are computed by `placementOf` (`@repo/domain` `subjects.ts`). `subject_heads` holds each subject's version, kept by every typed write.
- Handlers are synchronous and pure over the `Db` seam. All I/O is before and after them.

## 2. The target

### The same journey afterwards

Ana taps "gol". The API:

1. **Asks the declaration.** `commandScopes.recordGoal(input)` answers, from the input alone: "the match `M`'s day or championship, and its group's core".
2. **Resolves and checks, in one statement.** `M` -> `day:S` -> `g:G`; whether `M`, `S` or `G` is deleted; Ana's own rows; the version of group `G` and of the subjects asked.
3. **Takes exactly the locks it needs.** The scopes are known before the handler runs. No guess, no "ran outside, run again".
4. **Checks its copy of group `G`.** Same version: no row is read. Moved: the subjects whose heads moved are read again. Not held: `core:G` and `day:S` are loaded (about 45 rows for a day today).
5. **Runs the same handler**, on a view that holds only what was declared. A read outside it throws.
6. **Stores the difference** as today, version-checked.

A cold instance loads nothing. Its first command loads one group's core and one day. Memory is the groups recently written to, evicted least recently used.

### Where things live

| What | Where | Why |
|---|---|---|
| Pure rules: `can`, `evaluateEntry`, the ledger, `championshipOf`, `reconcile`, `trustProfileOf`, `placementOf`, ... | `@repo/domain`, unchanged | architecture.md section 3 |
| `commandPermissions` (part 1) and `commandScopes` (new): one entry per command, `satisfies Record<CommandName, ...>` | `@repo/domain`, beside the contract | Both are facts about a command that the browser may also use (the outbox, a prefetch); neither needs a database |
| The handlers, their helpers, the runner (`run`: tombstones, settle, championship history) and the scope guard | `apps/api/src/commands/`, importing `@repo/domain` only (lint-fenced: no driver, no `node:`, no Hono) | The owner's decision of 2026-12-09. See open question 1: this collides with a lint rule, and there is an alternative |
| Resolve, load, per-group copies, locks, store | `apps/api` (`typed-store.ts`'s successor) | Server only |
| Seed, personas, the crude `Db` (`db.ts`), the MSW handlers (`http.ts`), provider simulators, the mock subject log, the browser file store | `@repo/mocks` | What a mock is |

**What `@repo/mocks` keeps for the web's mock build: no rule code at all.** `createMockBackend` becomes a shell: it takes the handlers, the runner and the guard from the one place they live and runs them over its in-memory `Db`. The mock runs every command through the *same guard with the same declarations*, with its whole memory standing in for "loaded". So:

- mock and API cannot drift, because there is one copy of every handler and every declaration;
- a declaration that is too narrow fails in `pnpm dev`, on the developer's screen, before it reaches the API.

### The declaration

In the vocabulary the reads already use (subjects), plus what subjects do not cover. A sketch of the shape, not final names:

```ts
/* What a command reads, from its input alone. Pure; lives beside the contract. */
type ScopeAsk = {
  /* The actor's own rows: Person, their Players in every group, memberships, availabilities. */
  me?: true
  /* Group parts. `of` is a group id, or an id the loader resolves to one. */
  core?: Ref
  day?: Ref /* a session, or a match, poll, attendance or draft of one */
  cup?: Ref /* a competition, or a match, ruling or draft of one */
  history?: { of: Ref; parts: readonly ('money' | 'media' | 'record')[] }
  /* Rows of other scopes, read by key, fresh, never cached. */
  venues?: readonly VenueId[]
  people?: readonly PlayerId[]
  /* Questions about the whole store, each answered by an index. */
  probes?: readonly Probe[] /* idFree, addressFree, codeFree, venueInUse, courtsHeldFor, ... */
}
```

Rules:

- **From the input alone.** A declaration never reads a row. What the input cannot say directly (a match's day) is a `Ref` the loader resolves in SQL through the generated columns that exist (`session_id`, `competition_id`, `match_id`, `group_id`).
- **A write scope is the read scope** unless the entry says otherwise. A put outside it throws, where today it means "run again with more locks".
- **Group parts are cached; everything else is read fresh** inside the write's transaction: person rows, venue rows, named rows and probes are by key or by index, a handful of rows.
- **Named rows travel as they do for reads**: the Players, people and venues that loaded rows name (`idsNamedBy`) are fetched with them.

### The copy, and the group's version

- **One copy per group per instance**, made of the parts loaded so far (`core`, some `day:`, some `cup:`, parts of `history`), each with the version it was read at. Least recently used groups are dropped past a memory bound.
- **Checked against the group's version**: a new `scope_heads` table, one row per stored scope, the sequence number of the last write that touched it, written in the statement that already writes the change row and `subject_heads`. Under the group's lock, "my copy is at the head" means no row of the group changed; that is the common case and costs no read. When it moved, `subject_heads` says which parts to read again (`subject_changes` gives the rows; below its floor, the part whole).
- **A write the log did not see is never "nothing changed"**, the same rule as subjects: the previous build during a release, the rows engine, the sync and the move leave `scope_heads` behind `store_meta.seq`; every copy is then stale until a write that keeps it has passed. A new epoch or `typed_generation` drops every copy.
- The row `version` check on every stored row stays. The copy is an optimisation; it is never the guarantee.

`scope_heads` is one additive table and one `store_meta` column, no backfill (a scope with no row reads as "not held"). It is a migration, so it ships alone and on the owner's word. Without it the same check is `subject_heads` for every held part, which is exact only if every row of a group sits in a subject the copy holds; the table makes it exact by construction.

### Reaching outside fails loudly

| The handler does | The guard answers |
|---|---|
| `get(resource, key)`, the row is in a loaded part or was fetched by key | The row |
| `get` misses, and the loader looked for that key (an id in the input, an id a loaded row names, a new id's `idFree` probe) | `undefined`: known absent |
| `get` misses on a key nobody looked for | Throws `OutsideScope` |
| `rows(resource)`, the entry declares that resource as scanned in a part that is loaded whole | Those rows only |
| `rows(resource)` for anything else | Throws `OutsideScope` |
| `put` or `remove` a row whose scope or subject is outside the entry | Throws `OutsideScope` |

`OutsideScope` is a bug, never a refusal: `500`, nothing stored, the command id not marked applied, one log line (`scope.outside`: command, resource, key) and an alert. It is the same stance as part 1's `allow`. A missing row may never read as "does not exist": that was the reason per-scope loading was rejected in package 7 (backend.md), and this table is the answer to it.

### What it does not change

The contract, any command's input, any refusal, the rows written, `store_changes`, subjects, signals, replay (`minted` ids), the `effect` digest of confirmed-first commands. Handlers stay synchronous.

## 3. The scope vocabulary, and all 170 commands

### Kinds

| Kind | Rows | Stored scope | Cached |
|---|---|---|---|
| `me` | the actor's Person, their Players in every group, live and archived memberships, availabilities, photos | `p:` and the Players' `g:` | No |
| `core:G` | the group, its Players and memberships, invites, invitations, ties, pools, series, vouches, open calls, its competitions' rows, its sessions not yet finished | `g:G` | Yes |
| `day:S` | the session, attendances, teams, next match, drafts, matches, their events, tallies, polls | `g:G` | Yes |
| `cup:K` | the competition, its matches and events, rulings, log, notices seen, polls, drafts | `g:G`, or `k:K` when no group hosts it | Yes |
| `history:G` / `money` | the whole ledger, payment claims; attachments by id | `g:G` | Yes |
| `history:G` / `media` | media, notes and files of the group | `g:G` | Yes |
| `history:G` / `record` | every session, attendance, match, event and tally of the group | `g:G` | Yes |
| `venue:V` | the venue, its changes, media, bookings, its clubs | `v:V`, `c:` | No |
| probes | a question about the whole store, by index | - | No |

`core`, `day`, `cup` and `me` are exactly the subjects of data-loading.md section 14; `history` is cut in three because no handler needs all of it and one (`record`) is the only part that grows without bound.

### Every command, by the widest thing it reads

Every command also reads `me` (who acts) and the tombstones of what its input names; those are left out of the table. "+" marks what a command reads beyond its row's kind. Letters point at the hard cases below.

| Reads | n | Commands |
|---|---|---|
| **`me` only** | 7 | `updatePerson`, `setContact`, `verifyIdentity`, `postAvailability`, `withdrawAvailability`; + probe `codeFree` [b]: `setPersonCode`, `setPlayerCode` |
| **`core:G`** | 25 | `setEntryPolicy`, `setKeeperView`, `setGroupRotation`, `setGroupFees`, `removeGroupSlot`, `setMainSlot`, `setLedgerSettings`, `setTie`, `setPlaystyles`, `setAttributes`, `saveAttributes`, `updateMember`, `removeMember`, `restoreMember`, `unlinkPlayer`, `revokeInvite`, `vouchFor`, `closeCall`, `withdrawGroupInvitation`, `addExistingPlayer`, `restoreGroup`; + a media file by key: `setGroupIdentity`; + a venue by key: `setGroupSlot`; + a session by key: `createInvite`; + probes `idFree`, `addressFree` [a] and a venue: `createSession` |
| **`core:G` + `day:S`** | 18 | `updateSession`, `setSessionTiming`, `setSessionTimes`, `renameSession`, `setSessionDescription`, `setSessionRules`, `saveTally`, `markPresence`, `startSession`, `changeTeams`, `planNextMatch`, `restoreSession`; + venues by key: `setSessionPlaces`, `startSessionMatch`, `recordMatch`; + probe `addressFree` [a]: `setSessionAddress`; reads far wider than it needs [k]: `castVote`, `submitBallot` |
| **`core:G` + the match's `day:S` or `cup:K`**, resolved from a match, draft or call id | 37 | `startMatch`, `finishMatch`, `restoreMatch`, `reopenMatch`, `discardMatch`, `resetGame`, `setMatchColours`, `setMatchTimes`, `swapMatchSides`, `setMatchGoalLimit`, `correctLineups`, `recordGoal`, `recordOwnGoal`, `recordMoment`, `recordSubstitution`, `recordCard`, `voidEvent`, `amendEvent`, `recordDecider`, `recordPeriod`, `recordClock`, `recordShootout`, `recordKick`, `amendKick`, `claimGoal`, `confirmClaim`, `rejectClaim`, `recordWalkover`, `abandonMatch`, `createTeamDraft`, `createCompetitionTeamDraft`, `changeTeamDraft`, `renameTeamDraft`, `removeTeamDraft`, `restoreTeamDraft`, `openCall`; reads every venue [q]: `setMatchPlace`. In a championship the runner settles it afterwards [o], so the cup is read whole |
| **`core:G` + `cup:K`** (`cup:K` alone for an open championship) | 19 | `changeCompetitionPlayers`, `changeCompetitionTeams`, `scheduleCompetitionMatch`, `planMatches`, `issueRuling`, `changeStages`, `changeCompetitionSettings`, `setCompetitionDates`, `updateCompetition`, `setCompetitionDescription`, `submitCompetitionBallot`, `closeCompetitionVote`, `setCompetitionPlaces`, `markNoticesSeen`, `restoreCompetition`; + probes [a]: `createCompetition`, `setCompetitionAddress`; several cups at once [n]: `createSeries`, `startSeason` |
| **`core:G` + `money`** | 15 | by key only: `refusePaymentClaim`, `withdrawPaymentClaim`; + everyone who ever played in the group [r]: `registerPayment`, `claimPayment`, `confirmPaymentClaim`, `addCharge`, `recordExpense`, `createPool`, `editPool`; `reverseEntry`, `chargeMonthly`; + `day:S`: `chargeDropIns`, `splitCourt`, `setSessionCourtCost`, `finishSession` |
| **`core:G` + `media`** | 8 | `removeMedia`, `restoreMedia`, `addMediaNote`, `editMediaNote`, `removeMediaNote`, `restoreMediaNote`; + a match and its events in its day or cup: `addMedia`, `editMedia` |
| **`core:G` + `record`** | 4 | `answerSession` (+ `day:S`, `money`: the entry policy, [s]), `reviewPlayer` (+ `cup:K` when about a championship), `mergePlayers` (rewrites the group, [j]); one review by key: `withdrawReview` |
| **A person and a group** (`p:` and `g:` together) | 14 | `createGroup`, `addPlayers`, `updatePlayerDetails`, `updatePlayer`, `claimProfile`, `joinByInvite` (+ `day:S`), `inviteToGroup`, `inviteToCall` (+ another person's availabilities [l]), `withdrawApplication` (+ `day:S`), `decideApplication`, `answerInvitation` (+ `day:S` or `cup:K`); + `record`: `applyToCall` [h], `linkPlayer`, `answerGroupInvitation` [j] |
| **`venue:V`** (and the groups the actor runs, [f]) | 16 | `createVenue`, `editVenue`, `setCourt`, `setVenueStaff`, `removeVenueStaff`, `setCourtRate`, `removeCourtRate`, `addClubManager`, `removeClubManager`, `decideBooking`, `cancelBooking`, `addVenueMedia`, `editVenueMedia`, `removeVenueMedia`, `restoreVenueMedia`, `restoreVenue` |
| **A venue and every group, or a group and every venue** | 7 | venue -> groups [e]: `removeCourt`, `deleteVenue`; group -> venues [g]: `requestBooking`, `cancelSession`, `deleteSession`, `deleteCompetition`, `deleteGroup` |

Total 170. 99 of them (rows 2 to 5) need only a group's core and at most one day or championship: the match day never loads history.

### The hard cases

Each is a read that crosses groups, venues or persons today. "Fix" is how the declared, narrow read gives the same answer.

| | What | Commands | Reads today | Fix |
|---|---|---|---|---|
| a | **An address is free** (`slugsInUse`, `refuseIdThatIsAnAddress`) | `createSession`, `setSessionAddress`, `createCompetition`, `setCompetitionAddress`, `startSeason` | every session and competition of every group | Probe `addressFree`, under the `a:addresses` lock that already exists; needs an index that covers `formerSlugs` |
| b | **A code is free** (`personWithCode`) | `setPersonCode`, `setPlayerCode` | every person and player | Probe `codeFree`; `players.code` is unique already |
| c | **A new id is free** (`refuseTakenId`, `refuseTakenIds`) | most commands that create a row | one `get` per id; for a membership id also the archive and every player | Probe `idFree`: primary-key lookups, part of the resolve statement |
| d | **Is it deleted** (`namesHidden(input, hiddenOf(db))` in `execute`) | all 170 | all tombstones and every session, competition, match and media row | The resolve statement reads the tombstones of the ids the input names and of their parents |
| e | **A venue or court is in use** | `removeCourt`, `deleteVenue` | every session, competition, match, group and booking | Probe `venueInUse(venue, court?)`. A venue command reading every group is real: the answer is a yes or no, never rows |
| f | **Who may edit a venue** (`reachOf`) | most venue commands, `requestBooking`, `deleteVenue`, `removeCourt` | every membership and player (the groups the actor is admin of), every club | `me` already holds the actor's memberships; the groups by key; the clubs the actor manages by index |
| g | **A group lets go of courts** (`releaseCourts`), **and asks for one** | `cancelSession`, `deleteSession`, `deleteCompetition`, `deleteGroup`, `requestBooking`, `cancelBooking` | every booking | Bookings by purpose (session, competition, group) and by court; the write is to `v:` scopes found by that read, so the locks are known only after the resolve |
| h | **An outsider's network card** (`callDecision`) | `applyToCall` | every attendance, session and vouch | The applicant's own attendances and vouches by `player_id`, and those sessions by key: one person across groups, never a group's rows |
| i | **A person meets a group** | the 14 of the person-and-group row | `p:` and `g:` rows together; `reachedPerson` reads both people's memberships in every group | `me`, `people: [the other]`, `core:G`. Both scopes are locked; this is the case package 7 handles by running again |
| j | **A Player is folded into another** (`repointGroup`, `meetOnADay`) | `linkPlayer`, `mergePlayers`, `answerGroupInvitation` | every resource, filtered to the group; rewrites every row that names the id, append-only logs included (`app.rewrite = 'merge'`) | `core` + every part of the group. The one honest "whole group" write; rare |
| k | **May they vote** (`votesOnDay` -> `readerOf`) | `castVote`, `submitBallot` | builds the whole `Reader`: every membership, player, open call and group | It needs one fact: is this day one the actor was hired for. `me` + the group's open calls (in `core`). The helper is narrowed, same answer |
| l | **Has the invitee said they are free** | `inviteToCall` | every availability | `people: [invitee]`: that person's availabilities by `player_id` |
| m | **Naming a manager** | `addClubManager` | the club, and that the person exists | the club by key, `people: [them]` |
| n | **A league's next season** | `startSeason`, `createSeries` | every competition; each of last season's cups whole | Competitions by series (an index on the row's `series.seriesId`), then each as `cup:K`; they are one group's |
| o | **The runner settles a championship** after any command that names a competition, a championship's match or a team call | every cup-side command | every match event and ruling in the store | The cup is in the declaration, so it is loaded whole; `settleCompetition` then scans only it |
| q | **Where a match is** (`placeOfMatch(match, session, rows('venues'))`) | `setMatchPlace` | every venue | the venues the session names, by key |
| r | **Who may be a party in the caixa** (`knownParties`) | the seven marked [r] | every session and attendance of the group | Honest today: `record` (attendances only). Asks for one fact, "ever played here"; see open question 3 |
| s | **The entry policy** (`trustProfile`) | `answerSession`, `applyToCall` (a member) | the group's every session, match, event, tally, attendance, vouch and ledger entry | `record` + `money`. The hottest heavy command: every "vou" reads a group's whole record. Open question 3 |
| u | **Uploads** (`admitAttachment`, `admitPhoto`, `admitMedia`, `recordUpload`) | not commands, but they run on the same cache | the group's core, or a person | They get entries of the same shape and go through the same loader, or the cache cannot be deleted |

Found on the way, to be decided when its step comes, not here: `addExistingPlayer` passes its gate and then always refuses `notFound`; `postAvailability` and `personWithCode` carry "mock only" behaviour (a client-sent code) that the API runs too.

## 4. The way there

Each step is one or a few pull requests into `staging`, keeps `pnpm check` green (which runs the money-and-trust suite), and changes no behaviour: the same input gives the same refusal or the same rows. "Suite" says whether the step touches `packages/*/money-trust`.

| # | Step | Touches | Suite | Done when |
|---|---|---|---|---|
| 1 | **`commandScopes` in `@repo/domain`**: the `ScopeAsk` type and all 170 entries, from section 3. Nothing reads it | `packages/domain` (one new file, one export) | A new spec beside `command-permissions.spec.ts`: every command has an entry; every caixa command declares `money`; no match-day command declares `history` | It compiles; `satisfies` fails without an entry |
| 2 | **The guard, observing.** `run` wraps `ctx.db` once. Every read is answered as today, and also checked against the entry. In the prototype (`pnpm dev`) a read outside throws; in the API it writes one `scope.outside` log line and carries on | `backend.ts` (`run` and `Context` only: about 20 lines), one new file for the guard | None | Dev, a replay on PGlite and a week of production logs show no `scope.outside` |
| 3 | **The wide helpers are narrowed, one per pull request**, each behind a small `probes` port on `Context`, answered from memory for now: [d] tombstones by named id, [k] `votesOnDay`, [a] addresses, [b] codes, [e] venue in use, [g] courts held, [q] the match's venues, [f] `reachOf`, [o] the runner's scans | `backend.ts`, small hunks | Must pass **unedited**: that is the proof nothing changed. [k], [s]-adjacent and [g] are covered by `trust-commands.spec.ts` and `ledger-commands.spec.ts` | Step 2's log stays empty with the narrow helpers |
| 4 | **`scope_heads`**: the migration, and the typed write keeps it. Nothing reads it | `apps/api` (a migration, `typed-store.ts`'s `recordChanges`) | None | `verify` shows every scope's head equals its newest write. Ships alone, watched, on the owner's word |
| 5 | **The scoped runner, beside the old one**: resolve, probes in SQL, per-group copies, eviction, the guard enforcing. `execute` does not use it | `apps/api` (new files only) | A new spec: the money and trust scripts give the same rows through both runners | Section 5's proofs pass on PGlite |
| 6 | **Shadow in production.** After the real write is planned, the scoped runner plans the same arrival inside the same transaction, under a savepoint rolled back, and the two are compared; what differed is counted by command name, the real one is stored (as built: "Step 6: the shadow", below) | `typed-store.ts`, `scoped-runner.ts`, `shadow.ts` | None | Its own release turns it on (owner decision 4); a week with no difference, and every money and trust command seen at least once (the rest driven by hand on a preview) |
| 7 | **The switch**, its own later release after the shadow's clean week (owner decision 4). `execute` uses the scoped runner; the guard throws. The old path stays in the build for one release (the version-skew rule) | `store.ts`, `typed-store.ts` | Runs through the scoped runner | The numbers of section 5, item 7, in production. The way back is Instant Rollback of the API: no stored shape changed |
| 8 | **The handlers change home**, by rename, with no line edited (open question 1 decides where to) | `packages/mocks`, `apps/api`, `eslint.config.js`, root `package.json` | The specs that drive handlers move with them; only their imports and the script's filter change | The API no longer runs code from `@repo/mocks`; the prototype runs the same files |
| 9 | **The cache goes**: `cache`, `loadAll`, `catchUp`, `guessScopes`, `scopeOf`, the whole-store `Overlay`; the uploads' checks use the loader | `apps/api` | None | No reader of the cache is left (after stage E removes the lists, and release N+2 the rows engine). A cold instance's first answer loads one group |
| 10 | **Docs**, in the commit of each step: architecture.md sections 5 and 10, backend.md "Typed store" and "Reading", `AGENTS.md` ("Where code lives", "A contract change touches"), the roadmap and backlog rows | `docs` | - | - |

Notes on the order:

- **Steps 1 to 3 are the cheap, early ones**, and they already give "reaching outside fails loudly" to every developer. They can start as soon as C20.10 and C22.6 are off `backend.ts`.
- **`backend.ts` is never split in this plan.** Many branches touch it; a rename (step 8) merges through git's rename detection, a split does not. Splitting by area is worth doing later, when it is quiet, one zero-edit pull request per area, the ledger last and alone. See open question 4.
- **The gain arrives in two halves.** Step 7 ends the per-command scans and the lock guessing. Memory and cold start only fall at step 9, because the lists and the untagged queries read the same cache until stage E.
- **Money and trust are touched by behaviour in steps 3, 5, 6 and 7**, and by file moves in step 8. In step 3 the suite must not be edited.

### What else reads the cache (2026-12-12)

Step 7 switches only `execute`, and the web's switch (data-loading.md section 17, piece 9) stops the lists and `preloadAll` but not the requests below, so a cold instance would still load the whole store for them. The performance review (docs/reviews/2026-12-12-performance.md, finding 1) found this was missing from the plan. The inventory runs from the cache out: `typedRead`, `typedWrite` and `syncTyped` in `typed-store.ts`, reached through `read` and `write` in `store.ts`.

| Request | Where | Reads instead | Covered by piece 9 |
|---|---|---|---|
| The poll, `/changes`: the reader it cuts by, the days and cups of what moved, the page's championship | `http.ts` `feed`, `listenerOf`, `movedFor`, `publicChannelOf` | The reader in one statement (`listenerOf` in `subjects.ts`), the moved days and cups by key, the championships an address may name | No: the poll stays |
| `/signals` | `http.ts` `signals` | Nothing when there is no vendor; otherwise as the poll | No |
| Closing polls past their deadline | `polls.ts` `closeDuePollsSoon` (`operate`) | A scoped write over the reader's groups. `anyDue` is SQL already | No |
| The lists, member and visitor | `http.ts` `list` | Nothing: removed at stage E | The web stops asking; agents and old pages keep them until stage E |
| 25 plain named queries (`whoAmI`, `groupOverview`, `sessionDay`, `match`, `championship`, `playerProfile`, `search`, `invite`, `sessionAt`, `joinPreview`, `linkOffer`, `myCalls`, `keeperJob` and others), and every query asked signed out | `http.ts` (`runQuery`), `agent.ts` `runQuery`, MCP | By subject, as the 13 tagged ones are, or their own SQL; the public pages first, since a cold visitor pays for them | In part: screens move to named answers, but these answers still come from the cache |
| Reading a file | `http.ts` (`mayReadFile` over `readerOf`), `files.ts` `redirectToStored` | The SQL reader, and the file's row with the rows it names (as `sql-probes.ts` reads); a key read | No |
| Dry runs | `store.ts` `preview`, `agent.ts` `dryRun` and `moneyFor` (`?dry=1`, MCP `preview_command`) | The scoped runner, planning without storing, as the shadow (step 6) does | No |
| Uploads and photo copies | `files.ts` `admitted`, `copyThrough`; `store.ts` `upload` (7 callers) | Declared scopes through the loader (step 9 named it) | No |
| Other writes outside `execute` | `store.ts` `operate` (admin seed and people, `account.ts` linking), `runUpgrades`, `replay` (admin) | Scoped writes with a declared scope; upgrades in their own SQL | No |
| Account and trust checks | `account.ts` (`accountOfPlayer`, `claimableNow`, `claimLinkFor`, `claimPreview`, `linkOfferOf`, `useClaim`); the minors' checks in `channel.ts` and `oauth-http.ts` | A Player or Person by key; the group's members and money through its scope for the claim link and the offer | No |
| Operator reads | `admin.ts` (seed count, people, links), `simulated.ts` (count, reverse) | Their own SQL | No |
| The rows engine's sync | `health.ts`, `typed-store.ts` `syncTyped` | Nothing: goes at release N+2 | - |

Steps to add before 9. Each is small and independent of piece 9 unless marked otherwise:

- **9a. Listening in SQL.** The poll and `/signals` learn who listens without the cache, and `/signals` with no vendor reads nothing.
  - *Built 2026-12-12, beside the old path.* The routes still read the cache, and the rows engine always does. Switching is passing `from: 'sql'` at the two route calls. The reader is now one statement for the subject reads too (it was two).
  - *Proof (PGlite, scripts not committed).* Every captured world was replayed (186 worlds, 774 commands). After each command, every actor in it was asked both ways: 8,201 readers, 32,804 `/changes` answers and 8,201 `/signals` answers (since the last command, feed 1 and 2, with and without a championship's page), plus 1,055 addresses (ids, addresses and former addresses in either case, and an unknown one). There were 0 differences. A Person with three Players, one of them in a deleted group, and that group's other members also matched: 25 actors, 0 differences.
  - *Measured* on a fresh process (a cold instance), as player-leo, with vendor `fake`, on the demo seed (1,324 rows) and on 100 cloned groups (78,024 rows), at 0 / 5 / 20 ms a round trip:

| Store | Request | From the cache | From SQL |
|---|---|---|---|
| Seed | First `/signals` | 496 / 939 / 1,576 ms, 46 statements | 134 / 163 / 131 ms, 1 statement |
| 100 groups | First `/signals` | 3,056 / 3,651 / 4,224 ms, 46 statements | 168 / 152 / 153 ms, 1 statement |
| 100 groups | First poll, with no vendor | 4,270 / 3,959 / 4,494 ms, 51 statements | 116 / 184 / 176 ms, 3 statements |
| 100 groups | Warm poll | 9 / 125 / 243 ms, 8 statements | 24 / 69 / 101 ms, 3 statements |
| Any | `/signals` with no vendor | 46 statements before this change | 0 statements, both ways |

  - *Cost and fix.* At 0 ms a round trip the SQL poll spends about 20 ms more at 100 groups: the reader's statement scans `players` by `personId` and `open_calls` by accepted application, and neither has an index. The subject reads already pay the same scan. Two expression indexes would remove it, but they are a migration, so they wait for the owner's word.
- **9b. One statement for what changed and what moved.** `changesSince` and `movedBetween` become one statement (review finding 6). With 9a, a warm poll is then 2 statements, plus 1 when a day or a cup moved.
- **9c. Closing polls as a scoped write.** This needs step 7.
- **9d. Named queries without the cache**, the public ones first: `championshipPage`, `invite`, `sessionAt`, `joinPreview`, `linkOffer`. It overlaps piece 9 and C22.5, so it is agreed with them.
- **9e. Files in SQL.**
- **9f. Writes outside `execute` through the scoped runner**: dry runs, uploads, `operate`, the admin replay. This needs step 7. Upgrades use their own SQL.
- **9g. Account and trust checks, and operator reads, in SQL.** The claim checks and the minors' checks are trust, so each comes with a PGlite proof against the cache.
- **The review's other two fixes:**
  - *Load the cache in one `UNION ALL` statement.* This cuts the 46 statements a cold instance spends on whatever still reads the cache until step 9. It is small and changes no answer.
  - *Prune `processed_commands`: decided against* (owner decision 4 of 2026-12-13, `owner-decisions-2026-12-13.md`). A command id is remembered for ever. The cold load's cost is fixed instead by never reading the table whole: each write reads its own two ids (the caller's key and the bare id) by key, in the statement that already reads the head (`catchUp`'s `asked`), so a command pays no round trip for them; the cache never holds them, and an id a write did not read throws (`IdsNeeded`) and is read before planning again.
    - *A bug found on the way.* `pgArray` built array literals with `JSON.stringify`, whose `\u001f` Postgres reads as `u001f`, so every caller's applied id was stored mangled. A cold instance never recognised a resent command: it ran the handler again, the table's key refused the insert, and after the retries the request failed instead of answering 204 (no second effect, thanks to the key). Fixed in `pgArray` on its own (C26.2, `claude/w26-applied-id-fix`), in the release candidate of 2026-12-12 that first carries the per-caller ids, so production never stored one mangled and no migration is needed. Every lookup asks both forms (`storedForms`), in the typed engine and in the scoped runner, for previews and local stores written before the fix.
    - *Proof (PGlite).* Every captured world replayed by the old and the new code: the same first answer for all 774 commands; then every command sent again, warm and after a new epoch (a cold instance): the new code acknowledged all 610 applied resends both times, the old code 610 warm and 16 cold (the bug). On 40 worlds the old code wrote (95 mangled ids), with no migration: all 103 commands applied there, resent cold, acknowledged with no table moving.
    - *Measured* on a fresh process at 100 groups, with 1,000,000 applied ids, three runs: the cold load 4.8 to 5.1 s and 172 MB of heap before, 2.3 to 2.4 s and 88 MB after (the same as with no ids); a write 4 statements both ways.

Step 9's "done when" then holds once 9a to 9g are switched on, stage E has removed the lists, and release N+2 has removed the rows engine.

## 5. What must be proven first, on throwaway PGlite only

Never against Neon, never with a migration run from an agent's session. Each is a script or a spec that fails loudly, on a PGlite folder made for it and deleted after.

1. **Same rows.** A command log replayed through the old runner and the scoped runner ends in the same `typedDigest`, row for row. Logs: the seed's scenario scripts; the money and trust fixtures; and the nightly export loaded into PGlite by the owner (the export is the only production data this needs, and it is a file).
2. **Every command was in it.** The replay prints which of the 170 names ran. The ones that did not are driven by hand and listed.
3. **Loud means loud.** With one entry narrowed on purpose: `500`, a `scope.outside` line, no row written, the command id not applied; with the entry fixed, the same request applies once.
4. **A stale copy is noticed.** Two runners over one database, writing to one group in turn: the second's copy is seen as behind `scope_heads`, read again, and nothing is lost. And with the version check alone (the head check switched off): still nothing lost, only a retry.
5. **A write the heads did not see.** The previous build's write (no `scope_heads` row), a sync, a move, a new epoch: every copy is dropped; none answers "unchanged".
6. **The crossings**, each by name, with two groups, two venues and two people: `createGroup`, `addPlayers`, `joinByInvite`, `answerGroupInvitation` with a link (the fold, with the append-only rewrite), `applyToCall` from outside, `requestBooking`, `cancelSession` freeing a court, `deleteVenue` in use, `removeCourt` in use, `startSeason`, an address and a code taken in another group.
7. **The numbers**, at today's size, ten times, and 100 synthetic groups, with the 5 ms and 20 ms round trips stage B used: a fresh instance's first command (target under 300 ms); statements per command (target: no more than today plus two); heap per held group; heap flat while writing to 100 groups in turn (eviction works); the wait for the head, unchanged.
8. **Locks.** With scopes known up front: no deadlock under two groups, a person and a venue written from both sides; the address lock still serialises two address writes.
9. **Replay still reproduces** (`backend.mjs replay`, the same minted ids) and a confirmed-first command's `effect` digest is the same through both runners.
10. **The migration**, if step 4 is taken: applied and rolled forward on a copy, with the previous build writing beside it.

## 6. Risks and open questions for the owner

### 1. "The handlers live in `apps/api`" collides with a lint rule

The prototype runs the handlers in the browser, and it must keep running the *same* ones or it drifts. Today it can because they sit in a package. `eslint.config.js` refuses a package importing an app (`appImports`, "share through a package"), and Turborepo refuses a cycle, so the API could not import anything from `@repo/mocks` once `@repo/mocks` imports the API.

| | A. `apps/api/src/commands`, and `@repo/mocks` imports `@repo/api/commands` | B. A package of the API's rules (say `@repo/rules`) that the API and the mock both import |
|---|---|---|
| The decision's letter | Kept | Bent: the folder is `packages/`, the owner is the API |
| Lint | One named exception to "packages import no app", for that one entry | None |
| Step 8 | One pull request renaming everything the API takes from `@repo/mocks` at once (handlers, `queries.ts`, `subjects.ts`, `standing.ts`, `fold.ts`: about 12,000 lines), since both arrows cannot exist together | File by file, small, in any order |
| The web's prototype bundle | Carries code from `apps/api`, through the mock | Carries a package |

**Recommendation: B.** It gives what the decision was for (no rule lives in a package called "mocks", one copy, the API is the authority and holds everything that touches a database), with no exception to a rule the repo enforces and no large flip. Everything else in this note is the same under A. If the letter matters more, A works and the note's steps hold; step 8 is then one big rename.

### 2. A wrong declaration fails a person's action

Carla, the treasurer, registers a payment from a visitor who played once in March. Suppose `registerPayment`'s entry forgot that "who may be a party" looks at past attendances.

- **Loud (proposed):** she sees "could not save, try again"; nothing is stored; we get an alert naming the command and the row; the fix is one line in `commandScopes`.
- **Quiet (rejected):** the handler does not find the visitor and refuses with "Not a player of this group". Carla believes it. Nobody is told.

The cost of loud is that a bug in our map becomes her failed tap. **Recommendation: loud everywhere, money included, but only after** step 2's week of observing, step 6's week of shadow, and every money and trust command having been seen in shadow at least once. No command is enforced before it was observed clean.

### 3. Three heavy readers: load the group's record, or ask for a fact

Bruno taps "vou" for Thursday. To apply the entry policy the handler reads his games, his show-up rate and his debt, from the group's every session, match, event, tally and attendance and its whole ledger. The caixa's commands read every attendance to know who ever played. With this design the first "vou" on a cold instance loads the group's whole record (after a year: about 3,000 rows, 1 MB); the next ones find it held and cost one version check.

The alternative is that such a handler asks for a *fact* ("Bruno's trust profile", "everyone who ever played here") that the loader computes with the same `@repo/domain` function from a narrow query, remembered until the history version moves, as the named queries already do. Then "vou" loads about 50 rows always. But it changes the handlers' shape, so it cannot be a no-behaviour-change step.

(Decided otherwise: decision 15, facts by name; section 8, "Facts".) **Recommendation was: ship with `record`**, the same code and the same answers, and reopen facts by name when a cold "vou" passes 300 ms or a group's record passes 5 MB. The declarations do not change when that day comes; three helpers do.

### 4. `backend.ts` and the branches in flight

Steps 2 and 3 edit small parts of a file most branches touch; step 8 moves it. **Recommendation:** never split it as part of C22.8; move it whole, so branches merge through the rename; the coordinator lands step 8 in a quiet hour and rebases what is open the same day. Split by area afterwards if wanted. One writer at a time on the file for steps 3 and 8, as for the contract.

### 5. Two migrations, and when the gain shows

- `scope_heads` (step 4) and the indexes the probes need (an address's former names, a venue's use inside `places` and `slots`, bookings by purpose, a competition's series) are migrations: additive, built `CONCURRENTLY`, each shipped alone on the owner's word. **Recommendation:** take `scope_heads`; for the probes, add an index only where the command is frequent (addresses) and let the rare ones (`deleteVenue`, `removeCourt`, `startSeason`) scan their table until it is measured slow.
- Memory and cold start do not fall until the cache has no reader, which is after stage E and release N+2. **Recommendation:** run steps 1 to 7 now-ish regardless, since they end the per-command scans and prove the declarations while there is one group; let step 9 follow stage E.

## 7. In one page

- Today every API instance holds every row and runs `@repo/mocks`' handlers on it; every command scans tables of every group.
- Target: each command declares what it reads in the subjects' vocabulary; the API loads that, per group, checked against the group's version; a read outside throws.
- 99 of 170 commands need a group's core and at most one day or championship. 21 cross a person and a group or a venue and a group. Three helpers read a group's whole record.
- The mock keeps no rules and runs the same handlers under the same guard.
- Ten steps, none changing behaviour; the guard observes before it enforces; a shadow week before the switch.

## 8. As built (2026-12-12, while the owner was away)

The owner's decisions of 2026-12-12: 13 (option B: a package of the API's rules, `@repo/rules`), 14 (loud everywhere, money included, only after the observing and shadow periods), 15 (the three heavy readers read named facts, as their own step after the no-behaviour-change ones), 16 (`backend.ts` moves whole in a quiet hour, then is split by area), 17 (`scope_heads` is taken; every probe is measured at ten times today's data and gets every index the measurement asks for).

### Steps 1 and 2: the declarations and the guard

- **`commandScopes`** (`packages/domain/src/command-scopes.ts`): one entry per command (170), a function of the parsed input. The shape moved from section 2's sketch:
  - `me` is not a field: every command reads who acts, so the guard always holds the actor's Person and Players.
  - A `ScopeRef` is a group id or any row by resource and key (`{ row: 'matches', id }`); the loader resolves it through the row's parents. So `day` and `cup` are one field, `game`: a match, draft, poll, call or attendance resolves to its day or its championship.
  - `whole` names the groups read and written whole: `linkPlayer`, `mergePlayers`, `answerGroupInvitation` (the fold, [j]), `deleteGroup` and `restoreGroup`.
  - `people` takes ids or refs (a membership's Player): a group command that edits a Player of P1's shape (no group) writes a person's scope.
  - Any row whose key is in the input is read by key, fresh, whatever its scope. That covers [c] (a new id is free) and every venue, photo or session an input names, so they are not declared.
  - A ledger command naming a championship declares it: the runner settles every championship an input names ([o]), today's behaviour.
- **The guard** (`packages/rules/src/scope-guard.ts`, `guardStore`): wraps the store `run` hands the handler and the runner. Inside is the actor's own subjects, keys the input names, named rows (Players, people, photos, venues) that a row read names, and the declared parts by `placementOf`. Writes are checked by stored scope (the lock): the row's group, championship, venue or person must be one the entry holds.
  - `observe`: answers as today. It tells `get` misses on keys nobody looked for, `rows` of a resource no declared part holds, writes outside, the whole tombstone list, another person's archive. It does no work per row: a `get` hit outside is told only in `strict`, because an observing scan answers whole and the guard cannot tell a key the scan gave from one the handler should not have had.
  - `strict`: throws `OutsideScope`, and `rows` answers only what is inside the declared parts, as the scoped loader will. A declaration too narrow for a scan shows as a different answer, so the money and trust suite in strict mode is the proof that the declarations hold for what it drives.
- **Where it runs.** The API (both engines) observes, one `scope.outside` line per finding (`apps/api/src/scope-watch.ts`); no alert while observing. The prototype observes and tells the console. The suite's fixture passes no guard: step 3's proof is that it passes unedited. Strict is a second pass run by hand (the fixture given `scopeGuard: { mode: 'strict' }`, nothing committed), until step 5's spec runs the suite through both runners.
- **What strict found on the suite before any narrowing:** a membership of P2's shape (held on its Player) had to resolve to its group (the loader reads `players.membership_id`), and `castVote`/`submitBallot` read every tombstone through `readerOf` ([k]). Nothing else: the suite's commands read inside their declarations.
- **Not proven by this step:** commands the suite does not drive (venues, bookings, most of the match day, media). A clean observing log cannot prove a scan's declaration; step 5's dual run and step 6's shadow do.

### After P3 (2026-12-12): a membership is its Player

P3b to P3d took away the `memberships` resource, the membership archive and `updatePlayerDetails`, `setPlayerCode`, `updateMember` and `addExistingPlayer`. The declarations follow: a membership command names its membership with a `{ membership }` ref, which resolves to the Player that holds it (by key or `players.membership_id`, indexed by `players_by_membership`), in the group or gone from it; the guard no longer watches an archive. An outsider's network card now covers their Person and every Player linked to them, so the [h] probe takes that set of ids.

### Step 3: the wide helpers behind probes

- **The port** (`packages/rules/src/probes.ts`, `Probes`): eight questions about the whole store, each answered today by `memoryProbes` (`packages/mocks/src/memory-probes.ts`) with exactly the scan its helper made, over the store unwatched. The scoped loader will answer each with an indexed query (decision 17 measures them).
  - [a] `addressUsers(address)`: the sessions and championships whose id, address or former address it is, case aside; `slugsInUse` and `refuseIdThatIsAnAddress` ask it instead of scanning both tables.
  - [b] `codeHolders(code)`: the people and Players holding a code (`personWithCode`).
  - [e] `venueInUse(venue)`, `courtInUse(court)`: yes or no, never rows (`deleteVenue`, `removeCourt`).
  - [f] `venueReach(actor)`: the groups the actor runs and the clubs they manage (`reachOf`).
  - [g] `bookingsFor({ sessions, competitions, group })`: what `releaseCourts` gives back.
  - [h] `networkOf(player)`: one person's attendances, those days and the vouches for them (`callDecision` for an outsider); the facts step replaced it with the card itself.
  - [n] `seriesCups(series)`: a league's championships (`startSeason`).
- **Rows a probe returns are read by key**: the guard admits them, read only, except the bookings `releaseCourts` changes (admitted to be written). A yes-or-no probe admits nothing.
- **Narrowed without a probe**:
  - [d] `execute` checks the input against `keyedHidden(db)` (`deletions.ts`): each id asked with the tombstones of what it is and of its parents, the same answer as `hiddenOf` without reading every tombstone and every row.
  - [k] `votesOnDay` asks only the day's own open calls and `hiredDays` of them, with `keyedHidden`, instead of building the whole `Reader`.
  - [q] `setMatchPlace` passes no venues: a session's match never reads them.
- **Proof**: the money and trust suite passes unedited (182 of 182). Its strict pass, by hand, now passes whole (it failed three [k] tests before), and its observing pass logs nothing.
- **Not done here**: the prototype keeps observing rather than throwing. The suite does not drive venues, bookings, most of the match day or media, so a strict prototype could break `pnpm dev` for every other branch on a declaration nothing has checked. It goes strict after a pass of `/dev` with the console watched.

### Step 4: `scope_heads`

- **The table** `scope_heads (scope text primary key, seq bigint)`: each stored scope's head, the sequence number of the last write that changed a row of it. It is written in the one statement that already writes the change row, `subject_heads` and the subject log (`recordChanges`), so a write costs no extra round trip.
- **Two `store_meta` columns, not one**: `scopes_seq` (the last write the heads hold) and `scopes_floor` (the highest write they missed), as `subjects_seq` and `subjects_floor` do. A write that finds `scopes_seq` behind the head (the previous build during a release, the rows engine, a sync, an import) raises the floor to it; the move and the sync set it to the head. A copy of a scope read at or after the floor, whose head has not moved past it, is unchanged; anything else is read again. One column could only say "behind", not since when.
- **No backfill**: a scope with no row reads as "not held"; the first write after the release keeps the heads from there.
- **Shipped like stage B's tables**: the migration and the code that writes it go in one release, the migration first (`release.yml` migrates before it deploys), so a build that writes `scopes_seq` never meets a database without it. Previews and `pnpm local` migrate before they start. The release plan has its row.
- **Proven on PGlite only** (a folder made for it and deleted): after the seed, every scope a typed table holds has a head, and each head equals that scope's newest write in `store_changes`; a write to one group moves only `g:<group>`; after a write that kept no heads, the next write raises `scopes_floor` (and `subjects_floor`) to it and `scopes_seq` is the head again.
- Nothing reads it yet: the scoped runner (step 5) does.

### Facts: the three heavy readers ask by name (decision 15)

Bruno taps "vou" for Thursday. Before, the handler read his games, his show-up rate and his debt from the group's every session, match, event, tally and attendance and its whole ledger, so the command declared the group's `record` and `money`: a cold "vou" would load a year of the group. Now it asks one fact, `trustProfile(group, Bruno)`, and declares only that it asks it. Carla registers a payment from a visitor who played once in March: the caixa asked "who ever played here" by reading every attendance of the group; now it asks `attendees(group)`. Ana, from another group, applies to a call: her network card was built from every attendance, session and vouch of every group; now it is `networkCard(Ana, today)`, which finds her Person and every Player linked to it (P3) inside the fact.

- **The port** (`packages/rules/src/facts.ts`): `Facts = { trustProfile, attendees, networkCard }`; `networkCard` answers `unknown`, `minor` or the card (`NetworkFact`), so the handler keeps its two refusals. A fact returns an answer, never rows: the guard admits nothing and a command cannot write through one.
- **Declared like a probe**: `ScopeAsk.facts` names the facts a command may ask. The guard is told of each ask (`declaredFacts`) and reports (observe) or refuses (strict) one not declared.
- **Same answers**: `memoryFacts` in `@repo/mocks` is the helpers' own code moved behind the port, over the store unwatched; each fact is computed with the same `@repo/domain` function (`trustProfileOf`, `networkCardOf`). The suite's entry-policy, caixa and call specs pass unedited.
- **What each command now declares**:
  - `answerSession`: its day (`game`) and the `trustProfile` fact; no `record`, no `money`.
  - `applyToCall`: its call's day or championship and the `trustProfile` and `networkCard` facts.
  - The seven caixa commands of [r]: `money` and the `attendees` fact; no `record`.
- **Kept until the group moves, not the history**: the note's sketch said a fact is remembered "until the history version moves". It is not true of these: `attendees` counts answers to open days, and `trustProfile` counts the matches of unfinished days and a vouch (the group's core). So the scoped loader keeps `trustProfile` and `attendees` of a group while the group's `scope_heads` row (`g:<group>`, step 4) has not moved and the floor is below it, and computes them again otherwise. The account (phone, identity) is the Person's since P3 and is not kept: it is read by key each time, beside the kept counts. `networkCard` is a person across groups: never kept, one indexed query by its ids (`attendances_by_player`) each time.
- **The narrow queries** (step 5's SQL, measured under decision 17): `trustProfile` reads the group's sessions, those days' matches, events and tallies, the person's attendances in the group, the group's vouches for them and the group's ledger rows naming them; `attendees` is `SELECT DISTINCT player_id` over the attendances of the group's sessions; `networkCard` the person's attendances, those sessions by key, and the vouches for them.
- **Left on `record`**: `reviewPlayer` (whether two played together, and what a linked review is about) reads finished days; it is rare and stays on `record`.
- **Proven**: the suite unedited except `command-scopes.spec.ts` (its [r] and entry-policy assertions now ask for the facts and refuse `record` and `money`); strict and observe by hand, all pass and nothing outside; and with `answerSession`'s fact taken out, strict refuses 17 of the suite's tests with `fact trustProfile`, so the guard sees every ask.

### Step 5: the scoped runner, designed

The handlers are synchronous: `run`, `Probes` and `Facts` answer at once, and a scoped runner cannot await SQL in the middle of a command. Making them asynchronous would edit every handler in a file other branches are in, and step 8 must be a rename with no line edited, so the runner works around them:

- **Ask, then run again.** The runner hands the handlers ports that answer only from what it has already loaded. An ask it has no answer for (a probe, a fact, a `get` of a key nobody loaded) throws a sentinel naming the question; the runner answers it in SQL in the same transaction, remembers it, and runs the command again on a fresh copy, with the same `at` and the same minted ids (as `replay` holds them). `typedWrite`'s `Again` loop is the precedent. Most commands need one pass: what they read is in their declaration, loaded before the first run; a probe or fact whose arguments come from a row (`trustProfile`'s group from the session, `attendees`' from a claim) costs a second.
- **Never a quiet fallback.** `watched` builds `memoryProbes(ctx.db)` and `memoryFacts(ctx.db)`, and `probesOf` and `factsOf` fall back to them. Over a partial copy those would answer wrong without a sound: an address reads as free, a trust profile as no games. `createMockBackend` takes the runner's ports instead (a few lines in `watched` and `Context`), and in the scoped runner nothing falls back to memory: an unanswered ask throws.
- **The guard enforces** (`mode: 'strict'`) inside the runner only. A read outside the declaration is a bug there, `500` and no row written; the old runner stays the one `execute` uses (decision 14).
- **In two slices.**
  - First, no copy: each command loads its declared parts fresh, from the typed tables by scope (`g:`, `p:`, `v:`, `c:`) and by key, with SQL probes and facts. That is enough for proofs 1, 2, 3 and 6 of section 5 (the same rows as the old runner, every command seen, loud means loud, the crossings).
  - Then the copy per group, checked against `scope_heads` and evicted past a bound (proofs 4, 5 and 7). The copy is an optimisation; the row `version` check stays the guarantee.
- **Where**: new files in `apps/api` only (`scoped-runner.ts`, `sql-probes.ts`, `sql-facts.ts`), taking the guard and the ports from `@repo/rules`. The proofs are scripts on throwaway PGlite, never committed. The suite keeps running with no database.

Step 6 (the shadow) gives the scoped dry run the real run's `at` and minted ids, or every plan that creates a row would differ, and logs a difference without storing anything.

### Step 5, slice 1: as built

- **The core is in `@repo/mocks` (`scoped-run.ts`)**, beside `backend.ts`, and moves with it in step 8: the prototype and the API run the same loop. `ScopedCopy` holds what a run has read (rows by key, keys known absent, tombstones, command ids, and the answered extents, persons, memberships, probes and facts); a read of anything else throws `Need`, naming the question. `scopedPass` asks first for who acts, the command id and every key the input names (with the Players holding any of them as a membership), then for the extents the declaration reaches (`reachOf`), then runs the handler on a fresh overlay with the guard strict and the copy's ports. `runScoped` answers and runs again, with the same clock and ids, at most 24 times; a batch that teaches nothing throws. A key the copy was never asked reads as absent and the pass goes on, so one pass learns every key it reads; a pass that missed anything is thrown away, with its answer and its `scope.outside` lines. The plan then asks every written key not yet read, at once. Passes count how deep reads chain, not how many there are.
- **An extent is a whole stored scope**, never cut to the guard's `isInside`, so a handler's scan over it is whole: `g:` with the bookings the group asked for, `k:`, `v:`, `c:` with the venues the club runs, and a person (their Person, every Player that is them, their `p:` rows and the invitations to any of them). The guard cuts reads; the load never does.
- **The seam in `backend.ts`** is one option: `createMockBackend({ ports })`. With it, `watched` never builds `memoryProbes` or `memoryFacts`.
- **The API (`apps/api`)**: `scoped-runner.ts` (`scopedWrite`, the typed engine's contract: the same lock guess, head checks, `Again` on a scope written outside the locks, version checks and store), `scoped-load.ts` (every statement one `UNION ALL` over the tables, each row kept as stored with its version, removed rows too), `sql-probes.ts` and `sql-facts.ts`. A probe or fact reads in SQL every live row that can bear on it, a superset on decision 17's indexes, and the same `memoryProbes` and `memoryFacts` answer over those rows alone (`rowsDb`): the SQL never re-derives a rule. The plan reads the run's rows through a `Base` that throws `Need` for a row never read, and for a scan that must be whole (a group's ledger in the money effect, a person's Players in subject placement) unless that part was read whole: `typedWrite`'s `changesOf`, `effectOf` and `storePlan` serve both runners unchanged.
- **The money and trust suite runs both runners on every command**: the scoped core over a copy answered from the whole store (`memoryAnswers`), then the old runner given the ids it took; the same answer, rows, tombstones and command id, or the test fails.
- **Proofs on throwaway PGlite** (scripts not committed; results in the hand-over notes):
  - 1 and 2: every command the suite sends (recaptured 2026-12-12 with link players and the newer specs: 671 replayed in 186 worlds, 52 names), replayed per world on two fresh stores, the typed engine (through `typedWrite`) against `scopedWrite` given its clock and ids: the same answer and `typedDigest` after each command, the same write report (rows, made, repeated, skipped, the money `effect` and its digest, `wrote`, signals; 208 commands moved money), and the same change feed, subjects, scope heads, mirror and command log at the end. Every question the scoped run asked is answered again from the whole store before the command and compared.
  - 3: registerPayment's entry narrowed (its fact, then its group): a throw (`OutsideScope`, the HTTP layer's `500`), one `scope.outside` line, no row, the command id unapplied, no log line; restored, the same request applies once and, sent again, writes nothing.
  - 6: the crossings, on the demo seed: a group created with a slot at another group's venue, a Player added from another group, an invite link joined, an invitation answered with a link (the fold), a call applied to from outside, a court booked at a club's venue, a day cancelled freeing its court, a venue and a court in use, a new season, an address and a code taken elsewhere. They found one gap: `startSeason` reads last season's championships whole, which its input does not name, so the `seriesCups` probe admits the championships it answers as read whole (never written). Observing could not see it: it answers scans whole.

### Step 5, slice 2: the copies, as built

- **One copy per stored scope per instance** (`scoped-copies.ts`, `ScopeCopies`), its rows as read with their versions, least recently used dropped past a bound on rows (200,000 by default). A copy is a cache, never a source: every row a command writes is still checked by its version under the locks, so a wrong copy costs a retry, never a lost write. Even so it is used only when it is provably still the scope: `scopes_seq` at the store's head (the heads hold every write), the copy read at or after `scopes_floor` (the last write they missed), and the scope's head at or below the copy. Behind, the copy is brought up by the keys `store_changes` names for the scope since it was read; otherwise the scope is read whole. A new epoch or typed generation drops every copy.
- **A copy is never changed once held**: a refresh builds new rows (only the changed tables are copied) and keeps them unless a newer copy is held, so a command still reading the old one sees one moment of the scope.
- **Only a scope's own rows are copied.** What it takes from other scopes (a group's bookings at others' venues, a club's venues) is read every time.
- **A row that moves between stored scopes now counts for both** in the typed engine: the scope it leaves is locked, its head moves, and the change feed tells it (`RowWrite.left`). Before, a copy of the old scope would have kept the row, and a screen of it would not have dropped it.
- **A pass's questions are answered in one statement** (`Batch`: a `UNION ALL` whose rows carry the part that asked, a person's Players found once in a `WITH`), after one more for the heads of the scopes read through copies and the keys the log names for them; probes and facts keep their own. registerPayment went from 27 statements to 16, the old runner's being 12 once warm.
- **Proofs on throwaway PGlite** (scripts not committed; results in the hand-over notes):
  - 4: the crossings, and the full replay (671 commands in 186 worlds), with two instances' copies alternating on one store: the same answers, rows and write reports as the old runner, and every question answered as the whole store would (4,252); copies were used fresh 85 times and refreshed by key 234 times. With the head check switched off the same replay gives 145 different outcomes and 292 stale answers: the check is what keeps them out.
  - 5: a write that keeps no heads (the previous build, the rows engine), a sync or move (new generation) and a restore (new epoch): the next command read the group whole each time and answered the stored row; after a write that keeps heads, the copy is refreshed by key again.
  - 7: on 100 cloned groups (767 rows each, 78,020 rows in all), the first command on a fresh instance takes 657 / 489 / 741 ms at 0 / 5 / 20 ms a round trip, against the old runner's 4,479 / 3,709 / 5,575 ms, and stays flat as groups are added (10 groups: 199 / 376 / 598 ms); once warm, 147 / 428 / 599 ms against 74 / 254 / 475 ms, the old runner holding the whole store in memory. A held group costs about 790 KB of heap; writing to the 100 groups in turn three times under a bound of twelve groups' rows evicted 288 copies and kept the heap at 208 MB each round.

### Step 5, the warm path (2026-12-12)

- **The heads come with the head check.** The statement a run checks the store's head with (`readStart`) also reads the heads of the scopes it locked and of the own scopes (`p:`) of the person who acts and of every Player that is them, the log's keys since each copy held of those, and which Players are whose. A pass reads another head only for a scope it did not cover whose copy is held.
- **A person's own scopes come through the copies**, like a group's: what lies outside them (their Person, the Players that are them, the invitations to them) is read each time, in the pass's one statement.
- **The first pass asks what the second would**: the whole of each scope the command locked (its reach, nearly always) and the person part of the actor's other Players. Through current copies this costs no row; cold, it reads what the second pass would have.
- **The lock guess comes from the copies** when they hold any row the input names, as the typed engine guesses from its cache: a key no copy holds is taken as no row, and a write outside the scopes guessed comes back as `Again`, which guesses in SQL.
- **A fact over a group's own rows** (`attendees`, `trustProfile` when the Person was read) is answered from the rows held when the run read that group whole (`heldFact`), with the same code.
- **Warm, the scoped runner makes the old runner's round trips** (12 for registerPayment: the locks, the start, one read, the writes) and takes no longer: on 100 cloned groups, a warm command takes 18 / 208 / 385 ms at 0 / 5 / 20 ms a round trip against the old runner's 34 / 217 / 393 ms, and a group not yet held 208 / 362 / 550 ms (13 round trips) against the old runner's first command, 1,349 / 1,787 / 2,546 ms. The full replay (671 commands) stays at 0 differences with copies off and with two instances' copies; holding every group and its people costs about 830 KB of heap a group.
- **Proof 2, widened** (2026-12-12): a driver on the demo seed (scripts not committed) sends 120 commands that apply 108 of the 110 names the suite never sent: the match day, media, venues, clubs, bookings, competitions and series, group settings, and every removal with its restore. The two left, `addMedia` and `addVenueMedia`, need a file uploaded and unused, which is not a command. Replayed through both runners they found three declarations short: `deleteSession` and `deleteCompetition` read the group's money (refused while the caixa counts entries for them) and `decideBooking` writes a booking its group asked for; all three now declare it, with suite cases for the first two. The memory answers the suite drives the scoped runner with now give an extent's and a person's tombstones, as the SQL does. After the fixes: 0 differences on the 120, with and without copies.

### Decision 17: the probes measured

Each probe and fact as the scoped runner will ask it, on PGlite, the seed loaded ten and a hundred times with every id, address and code its own (the seed is the size of production's export: 274 answers, 81 Players, 24 days). Median of five, after one warm-up, in milliseconds; "seq" a scan of the table, "idx" an index.

| Probe | 10x | 10x, indexed | 100x | 100x, indexed |
|---|---|---|---|---|
| a addressUsers sessions | 0.67 seq | 1.2 seq | 6.56 seq | 1.1 idx |
| a addressUsers competitions | 0.85 seq | 0.82 seq | 4.84 seq | 2.09 idx |
| c membership held on its Player | 0.64 seq | 0.44 idx | 6.87 seq | 0.97 idx |
| b codeHolders players | 0.23 idx | 0.46 idx | 0.69 idx | 0.79 idx |
| b codeHolders people | 0.19 idx | 0.47 idx | 0.62 idx | 0.57 idx |
| e venueInUse sessions | 0.64 seq | 0.97 seq | 9.28 seq | 8.64 seq |
| e venueInUse competitions | 0.58 seq | 0.81 seq | 7.09 seq | 5.19 seq |
| e venueInUse matches | 0.45 seq | 0.37 idx | 8.26 seq | 0.7 idx |
| e venueInUse groups | 0.31 seq | 0.46 seq | 2.25 seq | 1.26 seq |
| e venueInUse bookings | 0.44 seq | 0.36 idx | 1.41 seq | 0.69 idx |
| e courtInUse sessions | 1.24 seq | 0.98 seq | 11.32 seq | 9.96 seq |
| e courtInUse matches | 0.6 seq | 0.87 seq | 11.59 seq | 8.65 seq |
| e courtInUse competitions | 0.81 seq | 1.54 seq | 6.55 seq | 5.64 seq |
| e courtInUse groups | 0.51 seq | 0.46 seq | 2.43 seq | 2.11 seq |
| e courtInUse bookings | 0.45 seq | 0.42 seq | 1.84 seq | 1.95 seq |
| g bookingsFor session | 0.23 seq | 0.33 idx | 2.04 seq | 0.37 idx |
| g bookingsFor group | 0.17 idx | 0.8 idx | 0.55 idx | 0.4 idx |
| h networkOf attendances | 0.31 idx | 0.65 idx | 8.36 seq | 0.55 idx |
| h networkOf vouches | 0.21 seq | 0.43 seq | 0.84 seq | 0.64 idx |
| n seriesCups | 0.56 seq | 0.68 idx | 3.29 seq | 0.49 idx |
| f venueReach clubs | 0.19 seq | 0.55 seq | 0.78 seq | 0.44 seq |
| fact attendees | 0.53 idx | 1.45 idx | 1.48 idx | 1.02 idx |
| fact trustProfile ledger | 0.23 idx | 0.51 idx | 0.61 idx | 0.36 idx |
| fact trustProfile events | 0.83 idx | 1.37 idx | 7.25 idx | 5.13 idx |

- **At ten times, nothing asks for an index**: every probe answers in 1.5 ms or less, scan or not.
- **At a hundred times**, the scans that read every group grow with the platform, not the group. Seven indexes, all used by the planner there, cut those of frequent commands by 3 to 15 times; they are `20261212110853_probe_indexes` (concurrent, its own file):
  - `sessions_by_lower_id`, `competitions_by_lower_id`, `sessions_by_former_address`, `competitions_by_former_address`: an address is free ([a]: `createSession`, `setSessionAddress`, `createCompetition`, `setCompetitionAddress`). The address itself already has `sessions_slug` and `competitions_slug`: addresses are lowercase by their schema.
  - `players_by_membership`: a membership held on its Player ([c], `refuseTakenIds` and every membership command since P2).
  - `attendances_by_player`: an outsider's network card ([h], `applyToCall`).
  - `bookings_by_session`: the courts a day gives back ([g], `cancelSession`, `deleteSession`).
- **Left scanning**, rare and under 12 ms at a hundred times: whether a venue or a court is in use ([e], `deleteVenue`, `removeCourt`: the answer is spread over JSON arrays of places and slots, and an index helped only the matches' part), a league's championships ([n], `startSeason`), the clubs one manages ([f]), the vouches for one person (0.8 ms). Measure again when the platform passes fifty times today.

### Step 6: the shadow (2026-12-12)

Owner decision 4 of 2026-12-13: the release that carries it turns the shadow on in production; the switch (step 7) is its own later release, after a week in which nothing differed and every money and trust command was seen. Both are rows in `docs/release-plan.md` ("Shadow", "Switch"). Built on the ids branch: before it, the old runner finds a warm resend applied and the scoped runner (asking by key) does not, a false difference.

- **Where it runs.** Inside `typedWrite`'s transaction, after the old runner planned and before `storePlan`, under `SAVEPOINT scoped_shadow`, always rolled back and released. Never a second `scopedWrite`: that would take its own locks while the real write holds them, and wait on itself. `shadowPlan` (`scoped-runner.ts`) guesses the scopes as the scoped runner would, checks the head through this instance's copies, and runs `runAndPlan` with the real run's clock and ids; it stores nothing. The cache guard is untouched: the shadow reads SQL and the copies only.
- **What is compared** (`shadowKinds`, a fixed set): the answer, whether the id was found applied (`repeated`), every part of the plan but its scopes (`rows`: the writes, the applied id, the mirror, the keys and the resources changed; `readers`: the subjects and the audience), the money effect, how many ids were taken, and whether every scope written was one the scoped runner would have locked (`scope`). Arrays are compared whatever their order. A read outside the declaration is `outside`, any other failure `failed`: both are the 500 the switch would answer, counted here and never thrown, and logged with the read's kind and resource or the error's name only.
- **`scope` is counted but is no difference**: the old runner also guesses its locks and runs again on `Again('scope')`, and a command that makes a new scope (a new group) always does; the scoped runner would do the same. Over the capture it is not only the creates: 76 applied runs of 10 commands planned a scope their declaration did not lock (`postAvailability` 30 of 30, `createCompetition` 20, `setPersonCode` 8, `withdrawAvailability` 7, `verifyIdentity` 3, `claimProfile`, `updatePerson` and `removeMember` 2 each, `setContact` and `addPlayers` 1). After the switch each of those runs twice. Before the switch, each declaration is widened to what its plan writes, or the extra run is accepted by name.
- **Only arrivals**: no dry run, replay or row upgrade.
- **What is kept**: after the command commits, one `store_events` row, kind `shadow`, with the command's name in `command` (only names the contract knows), its HTTP `status`, `same` or the kinds that differed in `code`, and how the old runner ended it in `detail` (`applied`, `repeated`, `answered`): only `applied` exercises a plan. No actor, id, input or message: counts only. Never a per-name counter upserted inside the command's transaction (it would serialise every writer on one row); written after commit through `recordEvent`, awaited as `observe` keeps its events (a frozen function would lose a write left running), bounded at 2 s and never thrown, and kept the 30 days the other events are. The plain `events` listing leaves them out.
- **The report**: `GET /api/admin/shadow?days=7` and `node apps/api/scripts/backend.mjs shadow [--days n]`: per command, seen, how each ended, same and each kind counted; the money and trust commands (the contract's `money` and `trust` flags) with no applied run in the window; and `clean`, true when no kind but `scope` was counted and every one of them was applied. It reads its own database: the commands driven by hand on a preview are read from the preview's report (`docs/release-plan.md`, "Shadow").
- **Off by default**: `SCOPED_SHADOW=1` turns it on, read on each write.
 (C26.2 follow-up, `claude/w26-applied-id-fix` `c582cfb1`), and the scoped runner reported a caller's resend as not repeated (`repeatedIn` asked the bare id; now `wasApplied`). Any change to `scoped-load.ts` or the scoped runner runs these proofs again.
