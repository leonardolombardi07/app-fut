# Backend: design and working agreement

How `apps/api` is built and run in development. The app's rules are `docs/architecture.md` (who
reads what is its section 10); running production is `docs/operations.md`; what is open is
`docs/roadmap.md`. A session that changes the backend updates this file in the same commit.

## What must hold (the owner's requirements)

1. **Production ready.** Nothing is a demo. An interim part is named as one here, sits behind a
   stable seam, and has a written way out.
2. **Observability first.** Ids join the browser, the server and the database: "it failed around
   20:10" leads to the exact request in one search.
3. **Trunk-based, with previews.** Every pull request gets its own deployment and database.
   Unfinished work ships dark, behind configuration.
4. **Agent ready.** Named commands and queries a model can read, an identity model that says who
   acts and through what, an audit trail, idempotency, and a preview of an action before doing it.
5. **Light on the machine.** One session builds at a time. No Docker. No dev server left running.
6. **The backend is its own app**, because other frontends will come. The web app is one client:
   no database access, no rules, the API only over HTTP.

## Shape

```
browser (TanStack DB collections, optimistic commands)                agents (MCP with an OAuth token)
        |  same origin: /api/*, /sair, /entrar/pronto                    |  /api/mcp
        v                                                                |  (the API's own address,
   apps/web (pages; its server forwards, routes/api/$.ts)                |   or through the web app)
        |  API_URL + FORWARD_SECRET + the visitor's address               |
        |  and, for /c, /p and /og: named queries (lib/api-link/ask.ts)  |
        v                                                                v
   apps/api (Hono; app.ts)  ->  http, session, store, public-view, admin, auth, mcp
        |                          |- rules: the handlers of @repo/rules, run per command
        v                          '- contract: @repo/domain (commands, queries, wire)
   Postgres (Neon, Sao Paulo; a branch per preview; PGlite file in local development)
```

- **API** (`apps/api`): a Hono app (`src/app.ts`) serving `/api`, loading each handler on demand.
  Two thin entries, `src/node.ts` and `src/vercel.ts` (a Node function in `gru1`, built by
  `scripts/build.mjs`); no host's API anywhere else. It imports nothing from `apps/web`.
- **Web app**: pages only; lint refuses a database driver, Drizzle, Better Auth's server or an MCP
  server there. The prototype build (`VITE_PROTOTYPE` unset) never calls the API.
- **Store** (`store.ts`): each command run by its handler and stored as a diff in one transaction,
  with a command log and a change feed ("Typed store"). `backend.mjs export` is the lossless way
  out and `import` the way in (`transfer.ts`).
- **Who acts**: `actorOf(request)` answers the session's player ("Sign-in"); on `/api/mcp` an
  OAuth token ("Agents").
- **A person's own data** (LGPD access): `GET /api/account/data` is one JSON file: the account
  (never a token or a session id), their own subject whole, and in each group, day and
  championship the rows about them as the subjects send them to them (`ownRows` in `@repo/rules`),
  so never what the app would not show them. A row naming them only as who did something is the
  group's; a file they uploaded is theirs. Their commands by name and time only.
- **Realtime**: signals ("Signals") tell a page which subjects moved; the page asks "since".
- **Public reads** (`public-view.ts`): a visitor without a session reads one championship, only
  what its public page shows.

## The backend as its own app

- **The paths stay** (`/api/v1`, `/api/admin`, `/api/health`, `/api/auth`, `/api/mcp`). A browser
  calls the web app's origin, which passes `/api/*` on: cookies stay first-party, no CORS, and a
  preview's web talks to that preview's API. A native app or an agent calls the API's own
  address. On `/api/v1` a bearer token signs nobody in.
- **One forward, the same everywhere** (`lib/api-link/forward.ts`), in `pnpm dev`, a local build
  and on Vercel. No Vite proxy and no CDN rewrite (Vercel does not document what an external
  rewrite does with several `Set-Cookie`, bodies or `Range`). It passes everything through,
  unbuffered, and never follows a redirect. With `API_URL` unset or the API down: 503
  `unavailable`. One request id runs across the hops.
- **The caller's address, decided in one place: `apps/api/src/caller.ts`.** The API believes the
  visitor's address the web app sends only with `FORWARD_SECRET`; no caller chooses its address.
  `/api/health`'s `forward` says how requests come, and the release requires `vouched`: an
  unshared secret breaks nothing else, it only puts every visitor in one rate-limit count.
- **`AUTH_URL` is required, and is the web app's address**; the API has no other way to know it.
- **Public pages ask by HTTP** (`lib/api-link/ask.ts`) with an 8 s timeout, so with the API down
  a public page shows its error. Those queries are marked `forPages` and not offered to agents.
- **What a build fixes is one value, `__BUILD__`** (`apps/api/src/build.ts`): the commit, the
  migrations it expects, and whether it is a development build (which logs sign-in links instead
  of emailing them).

**Where the API runs: a second Vercel project, as a named interim.** `docs/architecture.md`
section 14 names containers. The API is a plain Node app, so moving is a change of deploy, made
when the worker (queue, scheduled jobs) is built, which Vercel cannot run.

### Version skew

**The version-skew rule**: the API of release N serves the web app of release N-1, between the two
promotions of a release, for every page loaded before it, and after a web rollback. So the API
only adds: a release never removes or renames a path, query, command, response field, cookie or
header that the web app before it uses, and a new input is optional. What the web app stopped
using goes once no build that uses it can reach the API: 30 days after the release that stopped
using it, since a device's outbox sends what an older build queued. Until then it is marked
`@deprecated Remove after <that day>: <why it stays>`; lint holds the form, bans the web app from
using a marked thing and warns once the day has passed (`scripts/eslint-deprecated.mjs`). A query
offered to agents only adds, never renamed or removed, since an agent has no build that updates: the
pages ask their own copy (`OnPage` in `queries.ts`, typed so the web app reaches page queries only),
which changes with them. A command follows the 30-day rule for agents too, since an agent reads the
catalog afresh for each task: until its day, its description (`command-docs.ts`, what
`find_commands` and `describe_command` show) starts "Deprecated: use X", naming what replaces it and
the day it goes. The API
is promoted first and rolled back last (`docs/operations.md`, "Deploying"). Stored rows follow
rule 2 of "Migrations and rollback".

## Migrations and rollback

### Four things change, each with its own way forward and back

| What changes | Forward | Back |
| --- | --- | --- |
| Code | a deployment | Vercel Instant Rollback: seconds, touches no database, so safe only under rules 1 and 2 |
| Table shape (DDL) | a versioned SQL migration, generated from the schema, reviewed, committed | a failed file leaves nothing (one transaction); a wrong one is corrected by a new migration; the branch taken before every production run is the fallback |
| Row shape (the contract's JSON rows; the most frequent change) | a contract change over two releases, and row upgrades through the write path | the same two-release rule; never a script that edits rows behind the store |
| Data (a bug wrote wrong rows, a table was lost) | - | Neon restore to a moment, then the commands after it re-sent from the log; the export as the copy no vendor holds |

### Tools

- **Drizzle Kit** owns table shape. Tables are declared in `apps/api/src/schema.ts` (read by Kit
  only); `pnpm db:generate` writes one folder per migration into `apps/api/migrations`, and
  `drizzle-kit check` refuses two branches whose migrations do not commute. Kit's files keep LF
  line ends (`.gitattributes`): a file's hash is part of its record.
- **One migrator**, `apps/api/scripts/migrate.mjs`, for every environment. It connects through
  `DATABASE_URL_UNPOOLED` (session locks and `SET` do not survive the pooler), holds an advisory
  lock so two runs never overlap, sets `lock_timeout` and `statement_timeout` so a migration
  fails instead of blocking the app, runs one transaction per file, and refuses to go on when an
  applied file has changed. `status` changes nothing; `upgrade` runs the row upgrades (rule 3).
- **Squawk** (`.squawk.toml`) lints every new migration in `pnpm db:check`, in CI and in the
  release. Its excluded rules argue with two decisions made here: rows are documents in `jsonb`,
  and ids are text made by the caller.
- **No down files.** A down script runs only in an emergency, untested. A failed migration leaves
  nothing; expand and contract keeps the previous release working; the branch and the restore
  cover the rest.
- Rejected: Atlas (linting, `migrate down` and drift detection are paid); pgroll (0.x, needs
  `search_path` in every transaction behind Neon's pooler).

### Rules

1. **Expand, then contract.** A production migration only adds: the release before it must keep
   working on the new tables, because Instant Rollback puts it back in seconds without asking the
   database. What takes away (a drop, the end of a rename, `NOT NULL`) ships in a later release,
   once the release that needed the old shape is no longer one to roll back to.
2. **The same for rows.** `stored()` in `store.ts` parses every row a command touches through the
   running build's contract: a key the build does not know is dropped, a missing required key is
   a 500. So a new contract field is optional or has a default until every row has it; a field
   ships in two releases, first the one that knows it, then the one that writes it (else a
   rollback silently strips it from every row it rewrites); a removal goes the other way round,
   stop writing, then stop knowing. A guard makes a mistake loud: a build carries two numbers
   (`rowShape` in `store.ts`), `reads` (the newest row shape it understands, raised by the release
   that learns a field) and `writes` (the shape its commands produce, raised by the release that
   starts writing it). `store_meta.shape` is the newest shape ever written; every write raises it
   to the build's `writes` in its own transaction. A build whose `reads` is below the store's
   `shape` answers writes with 503 `outdated` and still reads. So rolling back to a release that
   already knows the field stays writable, and rolling back past it is refused instead of
   stripping. Both numbers are raised by hand, in the pull request that changes the contract.
   `pnpm db:check` (`scripts/shape-check.mjs`, in CI and the release) fails a commit whose
   `writes` is above the `reads` of the release it replaces, since that release's row upgrades
   run before it is promoted and would turn the build still serving read-only. In a pull request
   the base is the target branch; in the release, the commit production reports, and the release
   fails when that is unknown.
3. **Row upgrades go through the store.** Filling or reshaping a field in old rows is an entry in
   `upgrades.ts` (`{ name, run }`), code of the release. It runs in the deployed build after the
   deploy and before promotion (`migrate.mjs upgrade`, calling `POST /api/admin/upgrades`): under
   the write lock, with a `seq`, in the change feed, so warm instances and open browsers learn of
   it, and recorded in `store_upgrades` in the same transaction, so it runs once. It is still
   written to be run twice without harm. Health lists the ones not yet run, and the release does
   not promote while any is pending.
4. **A migration file never changes once on `main`**, nor once any shared database (a preview,
   `dev`, production) has applied it. A mistake is a new file. Before that, a file may be
   rewritten only while every database that applied it is a throwaway.
5. **Every pull request with a migration says how it is undone** (which later migration, or
   "restore") and passes the rehearsal before review.
6. **What cannot run in a transaction** (`CREATE INDEX CONCURRENTLY`) is a file of its own whose
   first line is `-- migrate:no-transaction` (`drizzle-kit generate --custom`). The migrator runs
   it statement by statement in autocommit, with no statement timeout, and records it after the
   last one; a failure in the middle leaves what ran, so every statement is written to run again
   (`IF NOT EXISTS`, and a `DROP INDEX CONCURRENTLY IF EXISTS` first, since a failed concurrent
   build leaves an invalid index). `CONCURRENTLY` in a file without the marker is refused before
   anything runs. After such a file the migrator fails, naming them, if any index is invalid
   (`status` lists them too), and before each statement it checks that its connection still holds
   the lock.

### The store must notice a restore

The instance cache moves only forward (`catchUp` reads `seq > cache.seq`). A restore moves the
store back while warm instances remember a later one, and their next write would be a diff
against rows that no longer exist. So `store_meta` has an `epoch`; every catch-up reads it with
the rows; a different epoch, or a head `seq` below the cache's, drops the cache and loads again.
The operator changes the epoch (`backend.mjs epoch`, `POST /api/admin/epoch`: a new random value,
under the write lock). The change feed's answer carries the epoch, and a browser that sees it
change reads everything again; a cursor ahead of the store is answered "everything changed". An
import ends with a new epoch too.

**A restore brings the old epoch back with the data**, so the epoch alone protects nothing until
someone changes it: an instance that read `seq` 95 of the lost timeline, a restore to 80 and
writes that carry the head to 96 leave it with the same epoch and a head past its cache. Three
things close it:

- **The epoch changes straight after the restore**, before anything is written or sent again,
  and once more when the replay is done. `replay` enforces the first: the export of the replaced
  branch carries the lost timeline's epoch, and the script and the server (`409 sameEpoch`)
  refuse to send a command again into a store that still has it.
- **An instance checks the timeline itself.** It remembers when the write it last read was stored
  (`store_changes.at` at its `seq`) and reads that again, in the same statement, on every
  catch-up; the same `seq` written on another timeline has another instant, and the instance
  drops what it read. This holds whatever the operator did or forgot.
- **Open pages** are told by the epoch only, which is why it is changed at once and again at the
  end.

### Pipeline

The steps of a release, a rollback, a restore and a preview are in `docs/operations.md`
("Deploying", "Rolling back", "Restoring", "Previews"). What is decided here:

- **Pull request** (`ci.yml`): `drizzle-kit check`, the row-shape check, and for new migrations: a
  changed or deleted old file fails it (rule 4), Squawk, and a **rehearsal** on a branch of
  `production` that expires in a day. Its summary names files, timings, the failing statement's
  number and SQLSTATE, never an error's text, which can quote a row of production. Secrets are
  given per step, so `pnpm install` and the builds never see one, and a step running the pull
  request's own scripts holds the rehearsal copy's address, never `NEON_API_KEY`.
- **Preview** (`preview.yml`): its own Neon branch, cut from a `preview` branch of seed data only:
  previews reach more people than production data should (there are minors in it).
- **Release** (`release.yml`, started by hand on `main`): one job, never two at once, never
  cancelled. Whether it carries a migration or a row upgrade is judged against the commit
  production reports on `/api/health`, and an unknown one fails the release. The pull request's
  migration checks run again against that commit before anything is migrated (on GitHub's free
  plan nothing stops a push that skipped a pull request). Vercel's own deploy of `main` is off,
  so no release goes out ahead of its migration.
- **Behind and ahead.** A build knows the migrations it expects (by folder name, as a set). A
  database behind its build makes it answer 503 `behind`; one ahead is normal, between "migrate"
  and "deploy" and after every Instant Rollback.

### What a replay cannot bring back

Anything that is not a command. People added by the operator, accounts, sessions and claim links
made after the moment, and uploaded files are not in `store_commands`; they are in the kept
branch, and are re-made by hand or copied from it. The export carries accounts and agent grants,
never a session or a token (`docs/operations.md`, "Export and import"). Nor is a row upgrade: a
replay onto a store that has not run one runs the commands on the old shape. Run the upgrades on
the replayed store before serving it.

## Typed store

Production serves the `typed` engine (a table per resource) and keeps `store_rows`, the old `rows`
engine's one table, current beside it until the releases in "What later releases remove". The
design rests on what the handlers do: no handler changes a row it was handed; append-only
resources only get new rows; a command writes inside one scope, except the few that also write a
person or a venue (the lock check below catches them).

### What stays and what changes

- **The handlers run unchanged** over the `Db` seam, on a copy-on-write view of what the API read;
  the API stores the difference. `store_meta.engine` says which engine serves.
- **One table per resource** (`typed-schema.ts`), each with `key`, `scope` (whose it is: `g:`,
  `p:`, `v:`, `c:`, or `k:`/`s:` for a championship or league of no group; the lock and read key),
  `group_id`, `version` (raised by every write), `gone`, and `body` (`jsonb`, the contract's row,
  parsed by its schema before every write).
- **Columns only where the database enforces something**, each a stored generated column of
  `body` so it cannot drift: foreign ids, and the ledger's `kind` and `amount` (`bigint`
  centavos). Everything else stays JSON: the contract changes every week and its rows have their
  own discipline (rules 2 and 3); a column per field would make each change DDL that rewrites
  tables.
- **Constraints**: foreign keys `DEFERRABLE INITIALLY DEFERRED` (a handler may put a child before
  its parent); unique among rows not `gone`; `ledger.amount` above zero and absent exactly on a
  reversal. Rows are never deleted (a removal sets `gone`), but the move and an import copy only
  rows not removed, so **no key may point at a row that can be removed**. A constraint the data
  breaks is dropped from the release and said so, never loosened in code.
- **Append-only in the database**: a trigger refuses `UPDATE` and `DELETE` on the append-only
  tables and `store_commands`. The one way through is `SET LOCAL app.rewrite = '<why>'` in the
  same transaction, used only by row upgrades, the move and corrective migrations, and written
  into the write's log line.

### Locks: per scope, and versions as the guarantee

- Every typed write takes the global lock **shared**, then each scope's advisory lock
  **exclusive**, sorted. The move, row upgrades, the epoch and imports take the global lock
  exclusive.
- **The scopes are guessed, then checked.** The guess is the group or venue of every row the input
  names; people are left out (else one organizer's writes to two groups would wait on each
  other). If the handler writes a scope not held, the transaction runs again holding it; a third
  attempt takes the global lock exclusive. One lock order, so no deadlock from them; Postgres's
  own `40P01` is answered by running again.
- **Versions are the guarantee, locks the fairness.** A row is written only if its `version` is
  the one the handler read (an insert only if the key is free); otherwise the command runs again.
  What spans groups is a unique constraint or, for an address, one lock every address write holds.
- **The head is taken last.** `store_meta.seq` (the change feed's cursor) is raised as the last
  statement before commit, so commits happen in `seq` order. Not a sequence: it hands out numbers
  in start order, and a reader would skip a slower write.
- **Idempotency in the database**: `processed_commands` and a unique `store_commands.command_id`.
  A command id is remembered for ever; a repeat answers 204.
- **One order: a connection, then the guard.** Every path opens its transaction before waiting for
  the instance cache's guard (the other order hung an instance). A wait over
  `STORE_GUARD_TIMEOUT_MS` answers 503 `unavailable`.

### Reading

- **Each instance holds every row**, caught up per request through the change feed; memory grows
  with the data. Loading per scope is the open C22.8: the scoped runner (`scoped-runner.ts`) is
  built, its shadow (`SCOPED_SHADOW=1`) and its switch (`SCOPED_WRITES=1`) both off by default
  (`docs/release-plan.md`, "Shadow" and "Switch").
- **The read rules on every request** (architecture.md section 10): pure in `@repo/domain`
  `read-rules.ts`, applied by `@repo/rules` `list-as-read.ts` to every list, file and the change
  feed. Deny by default. Named queries answer the same rules: an id the asker may not read is
  left out as an unknown one. The operator reads everything, through `/api/admin` only.

### Reading by subject

Every screen reads a subject, a page of history or a named query; whole lists answer `404`. Design:
`docs/design/data-loading.md`.

- **From Postgres, never from the instance's copy.** `POST /api/v1/subjects`, a page of history
  and the cut of a command batch's `wrote` each run in one `REPEATABLE READ, READ ONLY`
  transaction, a few statements whatever is asked.
- **Named queries** that name their subjects (`reads`) answer from one snapshot with an `ETag`, and
  `x-reads` names what they read, so a page asks again only when that moves.
- **The same code decides in the mock and the API**: which rows a subject holds, who may open it
  and which rows and fields travel live in `@repo/rules` `subjects.ts`, over the mock's memory or
  the SQL snapshot of `apps/api` `subjects.ts`; the money and trust suite holds them. What a
  subject's rows name (players, venues, groups) travels beside it, cut like any row.
- **Every typed write keeps the versions** in its own transaction (`subject_heads`,
  `subject_changes`, `scope_heads`), worked out from the rows written, never from the command's
  name.
- **The log knows when it missed a write.** Anything that moves the head without keeping the log
  raises a floor (`subjects_floor`, `scopes_floor`): a device holding less reads its subjects
  whole.
- **A command batch** (`POST /api/v1/commands`) runs each command in order, each refused on its
  own, and answers what each wrote, cut for the sender; sent again, applied ones answer as repeats.
- **The log keeps 30 days**: `backend.mjs prune`, daily by `subjects-prune.yml`.

### Signals

The `signals` port (`src/signals.ts`), publishing to AWS AppSync Events in production. After a
release, and the way back to the poll: `docs/operations.md`, "Signals: after a release, and going
back".

- **What travels**: `{ subject, version, origin }` per subject a committed write moved, nothing
  else.
- **Channels**: one per group, one per person, one per day (for a player hired from outside), one
  per published championship (heard signed out too). `channelsOfSubject` in `@repo/domain` decides.
  A channel's name at the vendor is a digest, hiding the id.
- **Published after commit**, never awaited and never failing the request. A dry run, a refusal and
  a repeat publish nothing; a write needing more than 40 publishes publishes none.
- **Tokens: the API is the issuer** (`GET /api/v1/signals`): a JWT for exactly the reader's
  channels, 15 minutes, signed with `SIGNALS_KEY`, checked by the vendor against the keys served
  under `/api/signals`. No vendor key signs a token, so the vendor can be swapped. Runner-up:
  Azure Web PubSub.
- **Accepted: a token outlives a removal by up to 15 minutes** (the vendor checks it only at
  connect and subscribe): which subjects moved, never a row.
- **The poll tells the same** (`GET /api/v1/changes?since=` answers `moved`, cut by the reader's
  channels); it is the fallback, every 60 s while the socket is open, every 13 minutes on a page at rest
  (`docs/design/data-loading.md`, section 17). `fake` runs in-process for
  local runs (refused in production); the prototype's tabs use a `BroadcastChannel`.

### Moving the data, and going back

Production started on `typed`. The move of a store still on `rows`, and `move --back`, are
`docs/operations.md`, "Moving to the typed store". While on `typed`, every write also writes
`store_rows` in the same transaction, which is what keeps `move --back` safe. Writes the typed
tables missed (an import) are taken in at the next catch-up (`syncTyped`). `backend.mjs verify`
compares both sides in one snapshot, and only once the typed tables have caught up: behind, it
compares nothing and says so on its first and last lines.

### What later releases remove

- **N+1** (after at least a week on `typed` everywhere): the mirror in `typedWrite` and with it
  `move --back`; its first write sets `rows_current = false`. **That write is the point of no
  return**: before it, `move --back` and a rollback lose nothing; after it, the way back is a
  restore. `rowShape.writes` rises above what the builds before it read, so they refuse writes
  instead of writing to a store they no longer see (rule 2). The export and import move to the
  typed tables, and `verify` compares the export.
- **N+2**: the `rows` engine and everything only it needs (`syncTyped`, the move, the engine
  switch, `store_meta.engine`, `typed_seq`, `rows_current`), and, by a contracting migration,
  `store_rows` and `store_changes.resources`.

Rejected: the handlers rewritten per aggregate on SQL (the rules written twice); a column for every
field; `SERIALIZABLE` (the handlers read from memory, so Postgres cannot see the reads); a lock per
championship; row-level security; loading a scope's rows without the scoped runner's checks (a
missing row is a wrong answer, not an error).

Never confirmed by the owner one by one: body-first tables, every row in each instance until the
scoped runner, the lock guess leaving people out, N+1 not before a week on `typed`.

## Agents

An agent never has rights of its own: it acts as the person it was given a credential for, with
exactly their permissions, logged as theirs through the agent channel (`channel.ts`).

- **Commands describe themselves** (`packages/domain/src/command-docs.ts`): a description for a
  model and the flags `money`, `trust`, `destructive`, `undoneBy`. Apart from `contract.ts` so the
  browser never loads it; OpenAPI carries them.
- **Named queries** (`packages/domain/src/queries.ts`) answer as the caller: a group they are not
  in does not exist for them (`notFound`, never `forbidden`, so ids cannot be probed), and an
  answer is parsed through its output schema, so a field outside it cannot leave. A championship
  match's id is a capability (accepted: it returns only what the public page shows).
- **Dry run** (`?dryRun=1`): the command under the same lock and rules, storing nothing; it answers
  the refusal or the effect, money shown as the caller's `ledgerAccess` allows.
- **Confirmation** (`confirm.ts`): a command flagged `money`, `trust` or `destructive` is applied
  through the agent channel only with the confirmation its dry run returned, which binds the
  person, the exact input and the effect for five minutes; an effect that changed meanwhile is
  refused (409). It is not the person's approval (the same model receives and spends it): the
  human steps are the connector's approval of a destructive tool and the `sensitive` scope. A yes
  per action (elicitation) is open. The web channel (the session cookie on `/api/v1`) needs none:
  the screens confirm. Unflagged on purpose: the organizers' rating edits (undone by another edit)
  and `markPresence` (charges are `finishSession`'s).
- **MCP endpoint** `/api/mcp` (`mcp.ts`): stateless, built from the contract. A few tools, not one
  per command (a model chooses worse from 150 and pays for every definition each turn): each named
  query, the pelada-day commands, and `find_commands`, `describe_command`, `preview_command`,
  `run_command` for the rest. The Origin must be the app's own or absent. A bearer token never
  falls back to a cookie; without either, 401 with the OAuth challenge (a connector starts its
  sign-in only on a real 401).
- **OAuth for agents** (`oauth.ts`, `oauth-http.ts`): the API is an OAuth 2.1 authorization server
  for its own MCP endpoint, with Better Auth's provider, pinned; no token crypto of our own.
  - **Tokens** are opaque, hashed and checked on every call, so revoking is immediate. A token
    must name this API's MCP endpoint as its audience. Refresh tokens rotate, and a rotated one
    used again revokes the family. Access tokens end with the browser session they came from.
  - **Scopes** follow the command flags: `read`, `write`, `sensitive` (money, trust or destructive,
    still behind each confirmation), `offline_access`. `sensitive` comes by step-up, as its own
    switch the person can turn off.
  - **Clients**: a Client ID Metadata Document (fetched with private addresses refused) or dynamic
    registration; PKCE required. New clients are bounded per address and per host, never in one
    total (anyone could spend it and shut every connector out).
  - **Who may grant**: a signed-in person whose player is not a minor (`isMinorOn`), checked at
    consent and on every token check. Guests may grant, with their role's permissions.
  - **Consent** at `/conectar`, a `POST` from that page only, bound to the signed-in person;
    `/conectar` and `/entrar` are never framed. `/entrar` lists connected assistants;
    "Desconectar" deletes the consent and every token the client holds for that account.
  - Shut: the provider's OpenID Connect parts, introspection, and its client and consent
    management endpoints. Request lines never carry a token, a code or a verifier.

## Sign-in

The owner's setup is `docs/operations.md`, "Sign-in". Better Auth, pinned, runs on the `Database`
seam through Drizzle's `pg-proxy`; its tables are in `auth-schema.ts`, made by `migrate.mjs` (its
CLI is never run). Ways in: a link by email, Google, and any OpenID Connect provider
(`declaredProviders`); a way without its secrets is neither shown nor accepted.

- **An account meets a player** by saying a name (a new player) or by a claim link (an existing
  one), never by an email. A claim the store refuses spends the link; one that failed or met a
  busy store gives it back.
- **One person, one account.** Google joins an existing account only when it vouches for the same
  email; the OpenID Connect provider only for `OIDC_LINK_DOMAINS`; an unverified email neither
  joins nor makes one. Better Auth's own linking endpoints, `get-session`, ID-token sign-in and
  its GET verify route are shut. Provider tokens are not kept.
- **Claim links** are hashed, single use, 7 days. Made by the operator or by an organizer of the
  guest's **home group** (its earliest membership, so a group made later cannot take a guest
  over). Always refused for a minor. Refused for a player that already has an account, unless the
  operator passes `--rebind`, which ends the old account's sessions and moves its agent grants.
- **Emailed links** last 10 minutes, stored hashed, spent only by our own POST after a button, so
  a mail scanner spends nothing and no other site can sign a visitor in. Asking answers the same
  for any address. Capped per address and per caller (`auth.ts`) and for the deployment
  (`AUTH_EMAILS_PER_HOUR`, `_PER_DAY`); these limits are closed when they cannot count.
- **Sessions** last 60 days from sign-in, never extended by use; each is listed on `/entrar` and
  can be ended. Cookies are `HttpOnly`, `SameSite=Lax`, and `__Secure-` on https. Origin is
  checked on every write to `/api/auth` and `/api/account`; `/sair` refuses a cross-site request
  and clears the cookies even when the server's sign-out fails.
- **A read answered 401 sends to sign-in** and back; a write's 401 never leaves the page (the
  outbox keeps it).
- **Return after sign-in** takes a path on this site only, never `/api`, `/sair` or a sign-in
  page. A claim link's secret never goes in a cookie.
- **Age** is asked at sign-up and kept; age is ignored for now (architecture.md section 6), so
  nobody is refused or treated as a minor.

## Public addresses and link previews

- A championship and a pelada may have an address (`slug`, rules in `@repo/domain` `address.ts`);
  the id always works. **An address once used is its owner's for good**: it redirects to the
  current one.
- A stranger at `/p/{id}`, an unknown address or a deleted pelada gets the same generic page; only
  the chosen address shows the pelada's name, and a stranger never learns the id.
- Previews are rendered by the web app's server (`docs/design/link-previews.md`), their addresses
  from `VITE_SITE_URL`, never `x-forwarded-host`. Only `VITE_SITE_URL`'s host is indexed.

## Rate limits

The API limits how often one account, or one address when nobody is signed in, sends each kind of
request; what is over gets **429** `limited` with `Retry-After`, and nothing is done for it. The
web app shows `failure.limited` and never retries; the change feed goes quiet for `Retry-After`.

**Counts live in the Postgres the API already has** (`store_limits`, `limit.ts`): a fixed window
per minute, one upsert per counted request, keyed by account or by a keyed hash of the address.
Functions share no memory, so the count must be shared. Commands, uploads, queries and claims
count before reading the body. **A limiter that cannot count lets the request through** and logs
`limit.failed`: it guards capacity, and a broken table must not take the app down. Sign-in's own
limits stay closed.

**The budgets** (`defaultBudgets` in `limit.ts`) are sized from a match day. An address is shared
by everyone behind a carrier NAT or a field's Wi-Fi, so what a visitor reads gets more by address
than by account:

- `commands`: the busiest minute from the screens (30 arrivals, moving players) is about 60;
  three times that. Nobody signed out may write.
- `feed`: a signed-in tab polls at most every 1.5 s while visible (40 a minute), four tabs 160; a
  visitor's tab every 5 s (12), 50 behind one address 600.
- `subjects`: one request per screen opened, one "since" per signal heard.
- `queries`: mounted queries are asked again as their subjects move: 40 changes a minute x 3
  queries x 3 devices = 360, plus about ten a screen opened.
- `pages`: the web app's server rendering previews; a chat app's crawler fetches many from few
  addresses.
- `claims`: a person opens one link; a secret has about 190 bits, so this only stops a script.
- `uploads` (a batch of photos), `mcp` (an agent's calls), `exports` (a person's own data, rarely).

**Looking someone up by their code** (`codes-limit.ts`) spends an hourly budget per account and
per group only when it **finds nobody**: a code is the only key to someone outside the asker's
groups, so guessing one takes years per account while an organizer spends only typos. Name
searches are not counted: they only find people already sharing a group.

Not counted: a file's bytes (`immutable`). `RATE_LIMITS=off` and `RATE_LIMIT_<KIND>` tune it
(`.env.example`); on by default everywhere, `pnpm local` included.

Rejected: a count per instance (no limit under load); Vercel's firewall or Rate Limiting SDK alone
(per region, by IP only below Enterprise); Redis (a new account; `overLimit` is one function, so
moving there is one file, worth it once the upsert shows in `db.slow`); counting inside the
command's transaction (a flood would still queue on the lock). If one address ever floods: a
Vercel firewall rule on the **web** project, by IP, on `/api/v1/*`, is the owner's to add.

## Files

Files go to **AWS S3 in sa-east-1** when `FILES_S3_*` is set, else their bytes stay in Postgres
(`store_files`). Uploads go **straight from the browser to S3**, past a Vercel function's 4.5 MB
request limit. Three kinds with their own checks (`@repo/rules` `backend.ts`): `attachments`,
`photos` (a minor's is refused) and `mediaFiles`. A read needs a session and `mayReadFile` (the
reader reads the row that describes it).

**Signing by hand, not the AWS SDK** (`s3.ts`, SigV4 with `node:crypto`): the SDK adds about
600 KB to every cold start, its presigner breaks a browser's presigned PUT and leaves
`content-type` unsigned, and only four operations on one bucket are needed. Credentials sit behind
a seam (`credentials()`), so a role can replace static keys without changing a caller.

### Uploading

1. **Ticket.** `POST /api/v1/uploads` runs `admitUpload` and answers a PUT URL to `objects/{id}`
   signed for 15 minutes over the exact size, type, `if-none-match: *` (never overwrite), the
   uploader and the tag `pending=1`.
2. **Bytes.** The browser PUTs to S3 (`direct-upload.ts`); a 412 means already there.
3. **Confirm.** `POST /api/v1/uploads/confirm`: `admitUpload` again, the object exists, its uploader
   is the actor, size, type and magic number match, the `pending` tag goes, and only then the row
   is written. So a failure leaves at most an object without a row, never a row whose object
   will expire.
4. **Orphans.** A lifecycle rule expires objects tagged `pending=1` after 1 day.

With S3 off, the ticket answers `{direct: null}` and the client sends the old `PUT` (also on a 404
from an API too old to know `/uploads`). The old `PUT` with S3 on (`putThrough`) writes the object
itself and follows the same path. Not built: multipart or resumable uploads.

### Reading

A file whose bytes are still in `store_files` is served from Postgres; otherwise a **302 to a
presigned GET**, signed at the start of the UTC day for 2 days so one day's readers share a URL
and the browser's cache. The bucket stays private, but anyone holding a URL can read the file
until it expires: sharing a URL is the same leak as sharing the bytes.

The poster share fetches photos to draw them (`poster.ts`), reaching S3 with `Origin: null`, so the
bucket's CORS allows `GET` and `HEAD` from **any** origin (a read still needs a signed URL) and
`PUT` only from the app's origins. It asks with `cache: 'reload'`: an `<img>`'s cached copy carries
no CORS headers.

### Bucket settings (the owner's)

Bucket `app-fut-files` (its name goes in `FILES_S3_BUCKET`), region `sa-east-1`. Set up as below
(`docs/owner-setup.md`, item 3); a custom domain is added to the CORS rule's PUT origins.

1. **Block all public access**: all four settings on.
2. **Object ownership**: bucket owner enforced (ACLs off).
3. **Default encryption**: SSE-S3 (AES256).
4. **Versioning**: on, with noncurrent versions expiring after 30 days. This is the only backup of
   what is in S3: the export does not carry S3 objects.
5. **Lifecycle**: expire current objects tagged `pending` = `1` after 1 day; abort incomplete
   multipart uploads after 1 day.
6. **CORS**: the JSON below.

```sh
B=app-fut-files; R=sa-east-1
aws s3api create-bucket --bucket $B --region $R --create-bucket-configuration LocationConstraint=$R
aws s3api put-public-access-block --bucket $B --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-ownership-controls --bucket $B \
  --ownership-controls 'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'
aws s3api put-bucket-encryption --bucket $B --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3api put-bucket-versioning --bucket $B --versioning-configuration Status=Enabled
aws s3api put-bucket-lifecycle-configuration --bucket $B --lifecycle-configuration '{"Rules":[
  {"ID":"pending","Status":"Enabled","Filter":{"Tag":{"Key":"pending","Value":"1"}},
   "Expiration":{"Days":1}},
  {"ID":"housekeeping","Status":"Enabled","Filter":{"Prefix":""},
   "AbortIncompleteMultipartUpload":{"DaysAfterInitiation":1},
   "NoncurrentVersionExpiration":{"NoncurrentDays":30}}]}'
aws s3api put-bucket-cors --bucket $B --cors-configuration '{"CORSRules":[
  {"AllowedOrigins":["https://app-fut-beta.vercel.app"],
   "AllowedMethods":["PUT"],
   "AllowedHeaders":["content-type","if-none-match","x-amz-meta-uploader","x-amz-tagging"],
   "ExposeHeaders":["ETag"],
   "MaxAgeSeconds":3600},
  {"AllowedOrigins":["*"],
   "AllowedMethods":["GET","HEAD"],
   "AllowedHeaders":["range"],
   "ExposeHeaders":["ETag","Content-Range","Accept-Ranges","Content-Length"],
   "MaxAgeSeconds":3600}]}'
```

### IAM policy (least privilege)

The API's user (or role) gets only the policy below.

- **No `s3:DeleteObject`**: the API never deletes a file's bytes.
- `s3:ListBucket` makes a HEAD on a missing object answer 404, not 403 (the API treats a 403 as a
  fault, and `files copy` HEADs every file first). **No prefix condition**: a HEAD carries no
  `s3:prefix`, so a condition could withhold the 404. Listing reveals only file ids, in a bucket
  that holds nothing else.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "Objects",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:PutObjectTagging", "s3:DeleteObjectTagging"],
      "Resource": "arn:aws:s3:::app-fut-files/objects/*"
    },
    {
      "Sid": "MissingIs404",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::app-fut-files"
    }
  ]
}
```

Presigned URLs carry the signer's rights, so the browser's PUT and GET are bound by this policy as
well as by the signed headers.

### Running it

`FILES_S3_*` (`.env.example`; Vercel reserves `AWS_*`): bucket and both keys set = S3 on; any unset
= bytes in Postgres. `FILES_S3_ENDPOINT` points at the local stand-in
(`apps/api/scripts/s3-stand-in.mjs`) and is ignored in production.

**Credentials and the read window.** A presigned URL stops working when the credentials that
signed it expire. An IAM user's keys do not; a role's temporary credentials last at most the
session, shorter than the 2-day read window. Moving to a role (the owner's call) means shortening
the window to match, or presigning with a user's key.

**Never turn S3 off once files are in it**: those files answer 404 until it is back on. Rolling
back to an API without S3 support does the same: roll forward instead, or keep the Postgres bytes
until such a rollback is no longer possible. When S3 fails (a network error, a timeout, a 5xx or
403), the request answers 503 `unavailable`.

**Export.** `transfer.ts` exports only `store_files`, so files in S3 are not in an export; their
backup is the bucket's versioning.

### Moving the existing files

`node scripts/backend.mjs files copy|prune [--apply]` calls `POST /api/admin/files/move` 20 files
at a time; both are **dry runs** unless `--apply` is given. Production runs it through the "Files"
workflow (`files.yml`), so nobody handles the admin token; the steps are `docs/operations.md`,
"Files in S3".

- **`copy`** writes each `store_files` row's bytes to `objects/{id}` with `If-None-Match: *`
  (never overwrites) and the uploader `moved`, then HEADs it back. Running it again says "already
  there". Reads are still served from Postgres.
- **`prune`** deletes a `store_files` row only when the store holds an object of the same size.
  After that, reads go through the redirect.

During the move a file is in Postgres, S3 or both, never in neither.

### Proof

The signer matches the AWS SigV4 test suite and the SDK's own signer (identical signatures); the
stand-in checks SigV4 by code written apart from `s3.ts`.

## Rules for sessions

`AGENTS.md` binds. Beside it:

- After a build, nothing in `apps/web/.output` may contain `pg_advisory_xact_lock`, `store_rows`
  or Better Auth's server.
- Neon: work on a child branch. `production` is migrated or changed only on the owner's word.
- Secrets never enter the repository or the chat: they live in `.env.local` at the root of the
  main checkout (ignored) and in the deployment's settings. A session in a worktree reads that
  file by path and never prints it.

## Configuration

`.env.example` at the root names the variables, what each does and where it is set; who sets what
in production is `docs/operations.md` and `docs/owner-setup.md`. The web project holds no
database address, `ADMIN_TOKEN` or `AUTH_SECRET`. Not in `.env.example` yet:

- API: `SIGNALS` (`appsync`, `fake`, unset = pages poll), `SIGNALS_KEY` (made by
  `scripts/signals-key.mjs`; a secret), `SIGNALS_KEY_PREVIOUS` (the old public key, a day after a
  rotation), `SIGNALS_ISSUER` (a trial only), `SIGNALS_APPSYNC_HTTP`, `_REALTIME`, `_API_KEY` (a
  secret), `_NAMESPACE`; `STORE_GUARD_TIMEOUT_MS` (unset = 15000); `SCOPED_SHADOW`,
  `SCOPED_WRITES` (`1` turns on the scoped runner's shadow, or its switch: it stores, and a read
  outside a command's declared scopes fails with a 500 and a `scope.outside` log line); `RATE_LIMIT_SUBJECTS`,
  `RATE_LIMIT_EXPORTS`, `RATE_LIMIT_CODES` (`<account>,<group>`); `ERASURES`, with the web build's
  `VITE_SHOW_ERASURES` (`on` opens account erasure; only by `docs/owner-setup.md` item 15).
- GitHub Actions: `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_WEB_PROJECT` (source maps;
  `docs/operations.md`, "Errors to Sentry").
- The operator's scripts: `WEB_URL`, the web app's origin for printed claim links (as `--web`).

## Status

What is in production and where: `docs/operations.md`, "Where things are"; what is open:
`docs/roadmap.md`.

### Never run

- A real Claude or ChatGPT connector on `/api/mcp` (only the MCP SDK's client); a Client ID
  Metadata Document; `API_PUBLIC_URL`.
- Email sign-in with a real Resend account (no sending domain), and so a person who signs in with
  Google first and later by email.
- The typed store's releases N+1 and N+2; `move` on real data; more than two instances at
  production's size.
- An older build against a newer database (`ahead` was produced by hand); a browser's reaction to
  a new epoch; an import crashing inside a piece.

### Kept on purpose (each was a bug once)

- A JSON parameter goes to Postgres as `($1::text)::json` (or `::jsonb`): the `postgres` driver
  JSON-encodes a parameter cast to `json`, and PGlite does not show it.
- The API takes `sec-fetch-mode` off an authorize request (`oauth-http.ts`): the web forward's
  server `fetch` says `cors`, and the OAuth provider would answer a browser with JSON.
- A 413 says `connection: close`: one that left its body unread poisoned the web app's connection
  pool.
- `refuseTakenIds` (`@repo/rules`): a command that makes a player or a membership refuses an id
  that is already a row's.
- The `postgres` pool's `max` is 5.

### OAuth decisions for the owner to confirm

As built: guests may grant; `sensitive` off on a first consent and on (said so) when a connected
client asks for more; anonymous `/api/mcp` answers 401; `offline_access` outlives the browser
session (30 days unused); an unverified client's name shown as it gave it.

## Running it locally

`pnpm local` (`scripts/local.ps1`) does all of it: it builds the development API, migrates a
PGlite folder (`apps/api/.data`), starts the API on 3301, sets an empty store up on the typed
tables (an old folder still on `rows` gets there with `-Reset` or `backend.mjs move`), seeds the
sample data the first time and prints the organizer's claim link, opens a small window that shows
the sign-in links the API "emails", and starts the web app on http://localhost:3300 with `API_URL`
and `VITE_PROTOTYPE=0` (unfinished areas hidden; set `VITE_SHOW_*` in the shell first to see one).
`-Reset` throws the local data away first, `-As <playerId>` prints a link that makes you that
player. Ctrl+C stops everything. Sign-in is by the emailed link, read from that window; there is
no Google button unless `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set and the Google client
lists that port's return address.

The same by hand (PowerShell; any long random `ADMIN_TOKEN`, `AUTH_SECRET` and `FORWARD_SECRET`):

1. **The API**, from `apps/api`. PGlite is one process, so migrate **before** starting it (or stop
   it first), with the same `DATABASE_URL`:

   ```
   pnpm build:development        # or `pnpm build`: a development build logs emailed links
   $env:DATABASE_URL = 'pglite://./.data/pglite'; node scripts/migrate.mjs
   $env:PORT = '3301'; $env:ADMIN_TOKEN = '<token>'; $env:AUTH_SECRET = '<long random>'
   $env:AUTH_URL = 'http://localhost:3300'; $env:FORWARD_SECRET = '<long random>'
   node dist/node.mjs
   ```

   `AUTH_URL` is the web app's address: links and return addresses point there.

2. **The web app**, from `apps/web`, in a second terminal:

   ```
   $env:API_URL = 'http://localhost:3301'; $env:FORWARD_SECRET = '<the same>'
   $env:VITE_PROTOTYPE = '0'; pnpm dev --port 3300
   ```

   or a production build: `pnpm build`, then `$env:PORT = '3300'; node .output/server/index.mjs`
   with the same `API_URL` and `FORWARD_SECRET` (and `VITE_PROTOTYPE` only at build time).

A production build of the API has no email without `RESEND_API_KEY` and `EMAIL_FROM`, so there the
ways in are a claim link and any provider configured.
