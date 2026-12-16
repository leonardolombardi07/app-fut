# C22.8 part 2: the handlers leave `@repo/mocks`, and writes load per scope

The plan for the rest of stage F of `docs/design/data-loading.md` (decision 11, section 11): where the command handlers live, what each declares that it reads, and how the API stops holding every row. Part 1 (`commandPermissions`, enforced by `allow`) is done. Steps 1 to 7 are built: the declarations, the guard (observing), the probes and facts, `scope_heads`, the scoped runner with its copies, its shadow (`SCOPED_SHADOW`) and its switch (`SCOPED_WRITES`), both off by default. Step 8's move is done (the handlers live in `@repo/rules`); its split by area is next.

## 1. Why

Until the switch, every API instance holds every row in one whole-store cache (`typed-store.ts`) and runs `@repo/mocks`' handlers over it, guessing locks from the input. Memory and a cold start grow with every group, and every command scanned whole tables (tombstones, memberships, a championship's events), so a goal in one group cost time proportional to every group.

What holds throughout and is kept:

- No handler changes a row it was handed; append-only resources only get new rows (backend.md, "Typed store").
- Versions are the guarantee and locks the fairness: a stale read can never overwrite a newer row.
- Every row has a stored scope (`g:`, `k:`, `s:`, `p:`, `v:`, `c:`) and its subjects by `placementOf`.
- Handlers are synchronous and pure over the `Db` seam; all I/O is before and after them.

## 2. The target

A command declares, from its input alone, what it reads; the API resolves that in SQL, takes exactly those locks, checks its copy of each group against the group's version (reading again only what moved), runs the same handler on a view holding only what was declared, and stores the difference version-checked as today. A cold instance loads nothing; its first command loads one group's core and one day.

### Where things live

| What | Where |
|---|---|
| Pure rules (`can`, the ledger, `placementOf`, `trustProfileOf`, ...) | `@repo/domain`, unchanged |
| `commandPermissions` and `commandScopes`: one entry per command, `satisfies Record<CommandName, ...>` | `@repo/domain`, beside the contract (the browser may use them too) |
| The handlers, their helpers, the runner and the scope guard | A package of the API's rules, `@repo/rules`, that the API and the mock both import (decision 13), with the store's shape (`store-shape.ts`) |
| Resolve, load, per-group copies, locks, store | `apps/api` |
| Seed, personas, the MSW handlers, provider simulators, the browser file store | `@repo/mocks` (the crude in-memory `Db` moved with the handlers, which run over it) |

`@repo/mocks` keeps no rule code: `createMockBackend` runs the handlers, runner and guard from the one place they live over its in-memory `Db`, through the same guard with the same declarations. So mock and API cannot drift, and a declaration too narrow fails in `pnpm dev` before it reaches the API.

### The declaration

`ScopeAsk` in `packages/domain/src/command-scopes.ts` (the code states the shape). Rules:

- **From the input alone.** A declaration never reads a row; a `ScopeRef` (a group, a row by resource and key, a membership) is resolved by the loader through the row's parents.
- **Who acts is never declared**: every command reads the actor's Person and Players.
- **Any row whose key is in the input is read by key, fresh**, whatever its scope.
- **Group parts are cached; everything else is read fresh** inside the write's transaction (people, venues, probes, facts).
- **A write scope is the read scope** unless `writes` says otherwise; a put outside it throws.

### The copy, and the group's version

- **One copy per stored scope per instance**, least recently used dropped past a bound. A copy is a cache, never a source: every stored row keeps its `version` check, so a wrong copy costs a retry, never a lost write.
- **Checked against `scope_heads`**: each stored scope's last write, written in the statement that already writes the change row and `subject_heads`. A copy is used only when `scopes_seq` is at the store's head, the copy was read at or after `scopes_floor`, and the scope's head has not moved past it; behind, it is brought up by the keys `store_changes` names, else read whole.
- **A write the heads did not see is never "nothing changed"**: the previous build during a release, the rows engine, a sync or an import raise `scopes_floor`, and every copy before it is stale. A new epoch or typed generation drops every copy.
- **A copy is never changed once held**: a refresh builds new rows, so a command still reading the old one sees one moment of the scope.

### Reaching outside fails loudly

| The handler does | The guard answers |
|---|---|
| `get` a row in a loaded part or fetched by key | The row |
| `get` misses a key the loader looked for | `undefined`: known absent |
| `get` misses a key nobody looked for | Throws `OutsideScope` |
| `rows(resource)` declared as scanned in a part loaded whole | Those rows only |
| `rows` of anything else; `put` or `remove` outside the entry | Throws `OutsideScope` |

`OutsideScope` is a bug, never a refusal: `500`, nothing stored, the command id not applied, one `scope.outside` log line. A missing row may never read as "does not exist": that is why per-scope loading was rejected in package 7 (backend.md), and this table is the answer. The guard has two modes: `observe` (answers as today and reports) and `strict` (throws, and `rows` answers only inside the declared parts). It is strict inside the scoped runner; the old runner and the prototype observe (decision 14). The prototype goes strict after a pass of `/dev` with the console watched: the suite does not drive every command.

### What it does not change

The contract, any input, any refusal, the rows written, `store_changes`, subjects, signals, replay (`minted` ids), the `effect` digest of confirmed-first commands. Handlers stay synchronous.

## 3. The scope vocabulary

The kinds are the subjects' (data-loading.md section 14): a group's `core`, a `game` (one day or championship), a group's `history` in three parts (`money`, `media`, `record`: no command needs all of it, and `record` is the part that grows without bound), `whole` for the few commands that rewrite a group (the fold), venues, other people, probes and facts. Most commands need only a group's core and at most one day or championship: the match day never loads history.

### The hard cases

Reads that crossed groups, venues or persons, and how the narrow read gives the same answer. The letters are used in the code.

| | What | Answered by |
|---|---|---|
| a | An address is free (`createSession`, `setSessionAddress`, `createCompetition`, `setCompetitionAddress`, `startSeason`) | Probe `addressFree`, under the `a:addresses` lock, on an index covering former addresses |
| b | A code is free | Probe `codeFree` |
| c | A new id is free | Read by key (the input names it); a membership through its Player (`players_by_membership`) |
| d | Is it deleted | The tombstones of the ids the input names and of their parents (`keyedHidden`) |
| e | A venue or court is in use (`deleteVenue`, `removeCourt`) | Probe `venueInUse`: yes or no, never rows |
| f | Who may edit a venue | Probe `venueReach`: the groups the actor runs, the clubs they manage |
| g | Courts a group gives back or asks for | Probe `courtsHeld`: bookings by purpose; the `v:` locks are known only after it |
| h | An outsider's network card (`applyToCall`) | Fact `networkCard`: one person across groups, never a group's rows |
| i | A person meets a group | The actor, the other person by key, the group's core; both scopes locked |
| j | A Player folded into another (`linkPlayer`, `mergePlayers`, `answerGroupInvitation`) | `whole`: the one honest whole-group write; rare |
| k | May they vote (`castVote`, `submitBallot`) | Probe `hiredDays`: the day's open calls, not the whole reader |
| n | A league's next season (`startSeason`, `createSeries`) | Probe `seriesCups`; those championships admitted as read whole, never written |
| o | The runner settles a championship | The championship is declared, so it is loaded whole and only it is scanned |
| q | Where a match is (`setMatchPlace`) | The venues the session names, by key |
| r | Who may be a party in the caixa | Fact `attendees` |
| s | The entry policy (`answerSession`, `applyToCall`) | Fact `trustProfile` |
| u | Uploads (not commands, same cache) | Entries of the same shape through the same loader, or the cache cannot go |

## 4. The way there

Each step keeps `pnpm check` green and changes no behaviour: the same input gives the same refusal or the same rows.

| # | Step | State |
|---|---|---|
| 1 | `commandScopes` in `@repo/domain` | Done |
| 2 | The guard, observing (`scope-watch.ts` in the API, the console in the prototype) | Done |
| 3 | The wide helpers behind probes, the suite passing unedited | Done |
| 4 | `scope_heads` | Done |
| 5 | The scoped runner and its copies, beside the old one | Done |
| 6 | The shadow (`SCOPED_SHADOW`) | Built; never on in production |
| 7 | The switch (`SCOPED_WRITES`); the old path stays in the build for one release (version skew) | Built, off by default; release "Switch" in `docs/release-plan.md` |
| 8 | **The handlers change home**, by rename, with no line edited, to `@repo/rules` (decision 13). `backend.ts` moves whole, in a quiet hour, the coordinator rebasing what is open the same day; split by area afterwards, one zero-edit pull request per area, the ledger last and alone (decision 16). One writer at a time on the file. Touches `packages/mocks`, `packages/rules`, `apps/api` and the release scan; the specs that drive handlers stay in `packages/mocks/money-trust/`, only their imports changing (they need the mock's seed, below) | The move is done (2026-12-16, `claude/c22-8-step8-handlers`): the API runs no code from `@repo/mocks` but the admin seed, and the prototype runs the same files. The web takes the rules from `@repo/rules` (piece 2). The split by area: `handlers/shared.ts` and the areas `media`, `venues`, `groups`, `sessions`, `matches`, `championships`, `calls` are out of `backend.ts` (pieces 3 to 10); **next**, votes, reviews and trust, the ledger last |
| 9 | **The cache goes**: `cache`, `loadAll`, `catchUp`, `guessScopes`, `scopeOf`, the whole-store `Overlay`; uploads use the loader | Done when 9a to 9g are on, stage E has removed the lists, and release N+2 the rows engine. Only then do memory and cold start fall |
| 10 | Docs in the commit of each step: architecture.md sections 5 and 10, backend.md "Typed store" and "Reading", `AGENTS.md` ("Where code lives"), the roadmap and backlog | With each step |

Money and trust are touched by file moves in step 8: the suite must pass with only its imports edited.

As built (the move):

- **By `git mv`, only imports edited.** 22 files went from `packages/mocks/src` to `packages/rules/src`; inside them only import paths changed. The one edit that is not a rename: the store's shape (`Seed`) left `seed.ts` for `store-shape.ts`, since the in-memory `Db` needs it and the rules never import the mock.
- **The suite stays in `packages/mocks/money-trust/`**, its imports pointing at `@repo/rules`: two specs drive the seed scenario (`createSeed`, `seedIds`), which is the mock's, and `@repo/rules` may not import `@repo/mocks`. `seed-people.ts` stays with the seed for the same reason.
- **The admin seed is the accepted exception**: the API loads `@repo/mocks/seed` and `@repo/mocks/ids` by dynamic import, only with `SEED_ALLOWED`; nothing else of the API reaches `@repo/mocks`.
- The web takes the rules from `@repo/rules` itself (piece 2): `startMockServer` loads `@repo/mocks` (seed, ids, MSW) and `@repo/rules` (the `Db`, the handlers, the subject log) on demand, and `@repo/mocks` re-exports nothing of the rules. The release's scan (`scripts/prototype-left-out.mjs`) looks for `packages/rules/src/` as it does for `packages/mocks/src/`.
- **The split by area** (pieces 3 to 12): each area's handlers go to `packages/rules/src/handlers/<area>.ts` with the helpers only that area uses, and `backend.ts` spreads them back into the one typed `handlers`. What two or more areas use is in `handlers/shared.ts`, moved first, so no area imports `backend.ts` or another area. Lines move as they were, with their comments: only `export`, import lines and each area's wrapper are new. Each piece is proven declaration by declaration (each one and each handler entry, by name, equal to the base but for `export`) and by the API's flat bundle before and after. A command in two areas would no longer fail to compile (the later spread wins); `satisfies Handlers` still refuses a key that is no command.

### What else reads the cache

Step 7 switches only `execute` and `preview` (and the polls' close); everything below still reads the whole-store cache, so a switched instance still loads the whole store at its first read. The inventory runs from the cache out: `typedRead`, `typedWrite` and `syncTyped` in `typed-store.ts`, reached through `read` and `write` in `store.ts`.

| Request | Where | Reads instead |
|---|---|---|
| The poll, `/changes`, and `/signals` | `http.ts` | Done (9a, 9b): the reader in one SQL statement (`listenerOf`, on index `open_calls_by_accepted`), changes and moved in one statement (`changesAndMoved`); `/signals` with no vendor reads nothing |
| Closing polls past their deadline | `polls.ts` | Built (9c): `closeDue(..., 'scoped')`, used with `SCOPED_WRITES` |
| The lists | `http.ts` `list` | Nothing: removed at stage E |
| Plain named queries, and every query asked signed out | `http.ts` `runQuery`, `agent.ts`, MCP | By subject or their own SQL, the public pages first (9d) |
| Reading a file | `http.ts`, `files.ts` | The SQL reader and the file's row (9e) |
| Dry runs | `store.ts` `preview`, `agent.ts`, MCP `preview_command` | The scoped runner (switched with step 7) |
| Uploads and photo copies | `files.ts`, `store.ts` `upload` | Declared scopes through the loader (9f) |
| Other writes outside `execute` | `store.ts` `operate`, `runUpgrades`, `replay` | Scoped writes; upgrades in their own SQL (9f) |
| Account and trust checks | `account.ts`, the minors' checks in `channel.ts` and `oauth-http.ts` | A Player or Person by key; the group's scope for the claim link and offer (9g, each with a PGlite proof against the cache, since they are trust) |
| Operator reads | `admin.ts`, `simulated.ts` | Their own SQL (9g) |
| The rows engine's sync | `health.ts`, `syncTyped` | Nothing: goes at release N+2 |

- **9a.** Listening in SQL: built, switched on (`from: 'sql'`); the cache path stays callable for proofs, and the rows engine always reads it.
- **9b.** One statement for what changed and what moved: built.
- **9c.** Closing polls as a scoped write: built; in one transaction it reads the reader's groups, takes their locks under the shared global lock, reads only their open polls and days, and runs the same `closeDuePolls`.
- **9d.** Named queries without the cache, the public ones first (`championshipPage`, `invite`, `sessionAt`, `joinPreview`, `linkOffer`); agreed with C22.5. Open.
- **9e.** Files in SQL. Open.
- **9f.** Uploads, `operate` and the admin replay through the scoped runner (dry runs switch with step 7). Open.
- **9g.** Account and trust checks, and operator reads, in SQL. Open.
- The cache loads in one `UNION ALL` statement (`readWhole(db, 'one')`), and applied command ids are never read whole: each write reads its own two ids by key. **Rejected:** pruning `processed_commands`; a command id is remembered for ever.

## 5. What must be proven, on throwaway PGlite only

Never against Neon, never with a migration run from an agent's session. Each is a script on a PGlite folder made for it and deleted after (scripts not committed). Any change to `scoped-load.ts` or the scoped runner runs them again:

1. **Same rows:** a captured command log replayed through the old and the scoped runner gives the same answers, rows, write reports, money effects, change feed, subjects and `typedDigest`.
2. **Every command:** what the capture leaves out is driven by hand, so every contract name is applied on both runners.
3. **Loud means loud:** an entry narrowed on purpose gives `500`, a `scope.outside` line, nothing stored, the id not applied; restored, it applies once.
4. **A stale copy is noticed:** two instances' copies alternating on one store, and with the head check off a retry but nothing lost.
5. **A write the heads did not see** (previous build, sync, move, new epoch) drops every copy.
6. **The crossings**, by name, with two groups, two venues and two people.
7. **Replay** reproduces (`backend.mjs replay`, same minted ids) and the confirmed-first `effect` is the same through both runners.
8. **Locks:** both ways ask for the same locks in the same order (PGlite has one connection, so contention itself is not exercised).

## 6. Decisions

- **13.** The handlers go to a package of the API's rules, `@repo/rules`, that the API and the mock both import. Rejected: `apps/api/src/commands` imported by `@repo/mocks`, which needs a lint exception to "packages import no app" and one 12,000-line rename, since both import arrows cannot exist together.
- **14.** Loud everywhere, money included, but only after observing and the shadow. Rejected: a quiet refusal ("Not a player of this group"), which a person would believe and nobody would be told.
- **15.** The three heavy readers ask named facts instead of loading a group's record (section 8, "Facts").
- **16.** `backend.ts` moves whole in a quiet hour, then is split by area.
- **17.** `scope_heads` is taken; each probe gets the indexes its measurement asks for (section 8).

## 7. The switches: safety and rollback

The runbook for both is `docs/release-plan.md`, "Shadow" and "Switch" (setting, verify, gate, roll back); the variables are in `docs/backend.md`.

- **`SCOPED_SHADOW=1`**, read on each write: after the old runner plans, the scoped runner plans the same arrival in the same transaction under `SAVEPOINT scoped_shadow`, always rolled back; nothing it does is stored or reaches the person. Unset, the build is the one before. Roll back: unset it.
- **`SCOPED_WRITES=1`**, read on each write, reaches the API with a redeploy: commands and dry runs go through `scopedWrite`. Both ways take the same locks (`takeLocks`) and store through the same `storePlan`, which moves `scope_heads` and the change feed, so old and new instances write side by side during any deploy. No stored shape changes. Roll back: unset it and redeploy, or Instant Rollback of the API.
- With `SCOPED_WRITES` on, that instance shadows nothing; unset `SCOPED_SHADOW` with the switch.
- Inside the scoped runner the guard is strict (`scoped-runner.ts`): with `SCOPED_WRITES=1` a read outside a declaration is a `500` and a `scope.outside` line, never a quiet answer. The old runner and the prototype only observe (`scope-watch.ts`).

## 8. As built

The mechanism, where the code alone does not say why.

### `scope_heads`

One row per stored scope, its last write's sequence number, written in the statement that already writes the change row and `subject_heads` (no extra round trip). Two `store_meta` columns, as for subjects: `scopes_seq` (the last write the heads hold) and `scopes_floor` (the highest write they missed); one column could say "behind" but not since when. No backfill: a scope with no row reads as not held. Its migration ships before the code that writes it, in one release.

### Probes

`Probes` (`packages/rules/src/probes.ts`): questions about the whole store, answered by `memoryProbes` in the mock and `sql-probes.ts` in the API. A probe reads in SQL every live row that can bear on it (a superset) and the same code answers over those rows alone: the SQL never re-derives a rule. Rows a probe returns are admitted read only (except the bookings `releaseCourts` changes); a yes-or-no probe admits nothing.

### Facts: the three heavy readers ask by name (decision 15)

`Facts = { trustProfile, attendees, networkCard }` (`packages/rules/src/facts.ts`). A fact returns an answer, never rows, so the guard admits nothing and a command cannot write through one; `ScopeAsk.facts` declares which a command may ask. Each is computed with the same `@repo/domain` function (`trustProfileOf`, `networkCardOf`) over a narrow query (`memoryFacts`, `sql-facts.ts`). `trustProfile` and `attendees` of a group are kept while the group's `scope_heads` row has not moved (not "until history moves": they count open days and a vouch); the account is read by key each time; `networkCard` is never kept. `reviewPlayer` stays on `record`.

### The scoped runner

- **Ask, then run again.** Handlers are synchronous, so the runner hands them ports that answer only from what it loaded. An unanswered ask (a probe, a fact, a key nobody loaded) throws `Need`; the runner answers it in SQL in the same transaction and runs the command again on a fresh copy with the same clock and minted ids, at most 24 times. A key never asked reads as absent and the pass goes on, so one pass learns every key it reads; a pass that missed anything is thrown away with its answer.
- **Never a quiet fallback.** Over a partial copy, `memoryProbes` and `memoryFacts` would answer wrong without a sound (an address free, no games), so `createMockBackend({ ports })` takes the runner's ports and nothing falls back to memory.
- **An extent is a whole stored scope**, never cut to the guard's view: the guard cuts reads, the load never does.
- **One statement per pass** (`UNION ALL`), after the start statement that also reads the heads of the locked and own scopes. Warm, it makes the old runner's round trips.
- **The lock guess** locks what the input's rows place, the groups of `core` and `whole`, a membership's group, and `writes` (`me`, `people`, `address`). A person named only to be read is never locked.

### Decision 17: the probes measured

Measured on PGlite at ten and a hundred times production's size: at ten times nothing needs an index. Seven indexes cut the frequent commands' scans at a hundred times (migration `20261212110853_probe_indexes`): addresses and former addresses ([a]), a membership on its Player ([c]), an outsider's attendances ([h]), a day's bookings ([g]). Left scanning, rare and under 12 ms at a hundred times: venue or court in use ([e]), a league's championships ([n]), the clubs one manages ([f]), one person's vouches. Measure again past fifty times today.

### Step 6: the shadow (2026-12-12)

- **Where:** inside `typedWrite`'s transaction, after the old runner planned and before `storePlan`, under the savepoint. Never a second `scopedWrite`: it would take its own locks while the real write holds them and wait on itself. Only arrivals: no dry run, replay or upgrade.
- **Compared** (`shadowKinds`): the answer, `repeated`, the plan's rows and readers, the money effect, ids taken, and `scope` (a scope written that the scoped runner would not have locked: counted, but not a difference, since both runners retry on it). A read outside the declaration is `outside`, any other failure `failed`; both are counted, never thrown.
- **Kept:** after commit, one `store_events` row of kind `shadow`: the command's name, status, `same` or the kinds that differed, how the old runner ended it. No actor, id, input or message. Written after commit, never a counter upserted in the command's transaction (it would serialise every writer), bounded at 2 s and never thrown; 30 days.
- **Report:** `GET /api/admin/shadow?days=7`, `node apps/api/scripts/backend.mjs shadow [--days n]`: per command, how each ended, the money and trust commands with no applied run, and `clean`.
- **Cost:** 7 statements more per old write (18.1 off, 25.6 on), about half again at any round trip.

### Step 7: the switch (2026-12-15, `claude/c22-8-switch`)

Uploads, the operator's changes, upgrades and replays stay on `typedWrite`; a store still on `store_rows` is written by the rows engine, switch or not. Every way in (a command, a batch's commands, an offline resend, the account's, the erasure job's and the agent's commands) reaches `execute` through `applyCommand` and switches together.

Proven on throwaway PGlite against today's rules: 173 of the contract's 174 commands applied alike on both runners, every money and trust command among them, with the same answers, rows, money effects, change feed and subjects; two instances on different paths over one store (confirmed-first halves on different paths, resends); every instance switched with its reads equal to the tables; the erasure job and the polls' close alike.

Measured, statements per `registerPayment` (the milliseconds on this machine are not isolated; read the statements for Neon):

- Warm: 12 old, 13 scoped. With the shadow on, 19 old.
- A new instance's first command: 53 old, 14 scoped; at 100 groups, 1,596 ms of work old against 209 scoped, the scoped way not growing with the store.
- A group the instance has not held costs its load once (233 ms of work at 100 groups).
- Writes only: reads still go through the whole-store cache until steps 9c to 9g, so the switch alone does not shrink a cold start.

Found, outside this row (both runners alike, so production today):

- **`changeStages` is likely refused on the API for every championship with stages**: it compares `JSON.stringify` of the stored stages and the input, and Postgres `jsonb` reorders keys. A compare that ignores key order fixes it.
- **`postAvailability` and `personWithCode` carry mock-only behaviour** (a client-sent code) that the API runs too; to settle when step 8 moves them.
- **Two callers with one command id**: the suite treats each caller's id as its own command, but `store_commands.command_id` is unique, so the second fails (500). Harmless (ids are random UUIDs), but a gap between the rule and the store.
