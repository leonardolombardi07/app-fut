# Backend: design and working agreement

The design of the real backend and what is decided. `docs/architecture.md` stays the source of
truth for the app (who reads what is its section 10); running it day to day is
`docs/operations.md`; what is open is `docs/roadmap.md`. A session that changes the backend
updates this file in the same commit. Past logs, proofs and measurements are in git
(`git log -p -- docs/backend.md`).

## What must hold (the owner's requirements)

1. **Production ready.** Nothing is built as a demo. An interim part is named as one here, sits
   behind a stable seam, and has a written way out.
2. **Observability first.** Every request, command, failure and slow step is recorded with ids
   that join the browser, the server and the database. "It failed around 20:10" must lead to the
   exact request in one search.
3. **Trunk-based, with previews.** Short-lived branches; every pull request gets its own
   deployment with its own database. Unfinished work ships dark, behind configuration.
4. **Agent ready.** The API is the product: named commands and queries with schemas and
   descriptions a model can read, an identity model that says who acts and through what, an
   audit trail, idempotency, and a preview of an action before doing it.
5. **Light on the machine.** One session builds at a time. No Docker. No dev server left running.
6. **The backend is its own app**, because other frontends will come (a native app, agents). The
   web app is one client: no database access, no rules, the backend only over HTTP.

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
        |                          |- rules: the handlers of @repo/mocks, run per command
        v                          '- contract: @repo/domain (commands, queries, wire)
   Postgres (Neon, Sao Paulo; a branch per preview; PGlite file in local development)
```

- **Contract** (`packages/domain/src/contract.ts`): every command and resource, with Zod schemas;
  the API for the web client and for agents alike.
- **API** (`apps/api`, `@repo/api`): a Hono app (`src/app.ts`) that serves every path under
  `/api` and loads each handler on demand. Two thin entries: `src/node.ts` (`PORT` or 3001) and
  `src/vercel.ts` (a Node function on Fluid compute, region `gru1`, written as Vercel's Build
  Output by `scripts/build.mjs`). No host's API in any other module. It holds the migrations and
  their scripts and imports nothing from `apps/web` (lint refuses it).
- **Web app** (`apps/web`): pages only; lint refuses a database driver, Drizzle, Better Auth's
  server or an MCP server there. It reaches the API only through `src/lib/api-link`: `forward.ts`
  passes `/api/*`, `/sair` and `/entrar/pronto` on as they came, and `ask.ts` asks named queries
  for the pages it renders on its server (`/c/{address}`, `/p/{address}`, `/og/...`). The
  prototype build (`VITE_PROTOTYPE` unset) never calls the API.
- **Store** (`store.ts`): the contract's rows in Postgres, each command run by the prototype's
  handler and stored as a diff in one transaction, with a command log and a change feed. The
  `typed` engine serves (a table per resource, per-scope locks); the `rows` engine's table is
  kept current beside it until release N+1 ("Typed store"). `backend.mjs export` is the lossless
  way out and `import` the way in (`transfer.ts`).
- **Sign-in** (`auth.ts`, `account.ts`, `session.ts`): Better Auth in the same Postgres. Ways in:
  a link by email, Google, and any OpenID Connect provider, one declared list
  (`declaredProviders`); a way without its secrets is neither shown nor accepted. An account meets
  a player by saying a name (a new player) or by a claim link (an existing one, `claimProfile`);
  never by an email. A claim the store does not take leaves the account unbound: refused, the
  link is spent; failed or busy, the link is given back and the page says to try again. A
  rebind's move stands whatever the store answers. **Their own data** (C29.5, LGPD access):
  `GET /api/account/data` is one JSON file of the account (never a token or a session's id),
  their own subject whole, and in each group, day and championship the rows about them, each as
  the subjects send it to them (`ownRows` in `@repo/mocks`), so it never holds what the app would
  not show them; a row that names them only as who did something is the group's, while a file they uploaded is theirs. Their commands
  by name and time only. `actorOf(request)` answers the session's player; on `/api/mcp` an OAuth
  access token instead ("Agents").
- **Realtime**: signals ("Signals") tell a page which subjects moved; the page asks "since". The
  change feed (`GET /api/v1/changes?since=`) is the fallback poll.
- **Public reads** (`public-view.ts`): a visitor without a session reads one championship, and
  only what its public page shows.

## The backend as its own app

- **The paths stay** (`/api/v1`, `/api/admin`, `/api/health`, `/api/auth`, `/api/mcp`). A
  browser calls the web app's origin, which passes `/api/*` on: cookies stay first-party, no
  CORS, and a preview's web talks to that preview's API. A client that is not a browser on that
  origin (a native app, an agent) calls the API's own address. On `/api/v1` a bearer token signs
  nobody in.
- **Two deployables can disagree.** Health (`current`, `behind`, `ahead`) and the row-shape check
  belong to the API. A release is: migrate, the API, the API says `current`, then the web app; a
  rollback covers both (`docs/operations.md`, "Deploying").
- **One request id across the hops** (browser to API, the web app's server to API), or
  requirement 2 breaks.
- **Whatever sits between the browser and the API passes everything through**: `Set-Cookie`, the
  host the auth layer sees, uploads, ranges, and the agent endpoint's stream, unbuffered.
- **No server code in the browser's files**, and none in the web app's server build.
- **One forward, the same everywhere** (`routes/api/$.ts`, `lib/api-link/forward.ts`): `fetch`
  in `pnpm dev`, a local production build and on Vercel alike. No Vite proxy and no CDN rewrite
  (Vercel does not document what an external rewrite does with several `Set-Cookie`, bodies or
  `Range`). It keeps every header but the hop's own, sends `x-forwarded-host` and
  `x-forwarded-proto`, asks for no compression, never follows a redirect, streams both bodies,
  and adds `x-web-commit`. With `API_URL` unset or the API not answering: 503 `unavailable`.
- **The caller's address, decided in one place: `apps/api/src/caller.ts`.** The web app's server
  sends the visitor's address (`getRequestIP()`, on Vercel the first `x-forwarded-for` entry set
  by its edge) as `x-visitor-address`, with `x-forward-secret` = `FORWARD_SECRET`. The API
  believes it only with that secret (constant-time compare); without it, on Vercel (`VERCEL=1`),
  it takes Vercel's `x-real-ip` for a caller of the API's own address (an agent); otherwise none.
  `withCaller` strips those headers before any handler and sets `x-caller-address`, the one
  header Better Auth and `limit.ts` read. No caller can choose its address. How the request came
  (`vouched`, `refused`, `noAddress`, `direct`) is `/api/health`'s `forward`, and the release
  gate requires `vouched`: an unshared secret fails nothing else, it only puts every visitor in
  one count. The web app's own page queries are marked `x-page-query`, believed only when
  vouched, and counted apart (`pages`) so crawlers rendering previews keep theirs.
- **`AUTH_URL` is required, and is the web app's address.** The API has no other way to know it.
  A preview's API is given its web preview's alias by `preview.yml`.
- **Public pages ask by HTTP** (`ask.ts`): the visitor's cookie, one request id per render, and
  an 8 s timeout, so with the API down a public page shows its error. Those queries are marked
  `forPages` and not offered to agents.
- **What a build fixes is one value, `__BUILD__`, in `apps/api/src/build.ts`**: the commit, the
  migrations the build expects, and whether it is a development build (`build:development`, which
  logs sign-in links instead of emailing them). `scripts/build.mjs` writes it. Messages come from
  `@repo/i18n/pt-BR/*` directly (`src/messages.ts`).
- **The version-skew rule**: the API of release N serves the web app of release N-1, between the
  two promotions of a release, for every page loaded before it, and after a web rollback. So the
  API only adds: a release never removes or renames a path, query, command, response field,
  cookie or header that the web app before it uses, and a new input is optional. What the web
  app stopped using goes one release later. The API is promoted first and rolled back last
  (`docs/operations.md`, "Deploying").

**Where the API runs: a second Vercel project, as a named interim.** `docs/architecture.md`
section 14 names containers on AWS ECS Fargate in sa-east-1; Vercel was chosen for now because
previews and the release pipeline carry over and nothing long-running exists yet. The way out:
the API is a plain Node app with no host's API in its code, so moving is a change of deploy. It
moves to containers when the worker (queue, scheduled jobs) is built, which Vercel cannot run.

## Seams that stay

| Seam | Today | Later |
| --- | --- | --- |
| `Database` in `sql.ts` | `postgres` driver; PGlite for a `pglite://` URL | same |
| `execute` / `read` / `changesSince` in `store.ts` | `typed` serving, `rows` kept current (`store_meta.engine`), both running the prototype's handlers | `typed` only (N+2); handlers per aggregate |
| `@repo/mocks` `list-as-read.ts` and `row-scope.ts` over `@repo/domain` `read-rules.ts` | the four read rules, on every request | the remaining field cuts of architecture.md section 10 |
| `actorOf(request)` in `session.ts` | session cookie; on `/api/mcp` an OAuth access token (`agentGrantOf`, `channel.ts`) | same |
| `app.ts` and its two entries | Hono on Node; a Vercel function | the same app in a container |
| `forward.ts` and `ask.ts` | the web app's only ways to the API | same |
| `caller.ts` | the caller's address, believed with `FORWARD_SECRET` | same, with the container's proxy |
| `sendEmail` in `email.ts` | Resend over HTTP; the log in a development build | same |
| `declaredProviders()` in `auth.ts` | Google, one OpenID Connect provider | one entry per provider |
| the `signals` port (`apps/api/src/signals.ts`) and `lib/data/live-socket.ts` | AppSync Events; the poll as fallback | same, or another vendor behind the port |
| `@repo/domain/wire` | cookie and header names shared by browser, web server and API | same |
| `migrate.mjs` + `apps/api/migrations` | the only way a table changes | same |
| `upgrades.ts` | the only way stored rows are reshaped | same |
| the export format (`transfer.ts`) | NDJSON: meta, rows, commands, sessions, files | same |
| `s3.ts` and `files.ts` | files in S3 when `FILES_S3_*` is set, signed by hand; else bytes in Postgres ("Files") | credentials from a role; a CDN in front |

## Migrations and rollback

### Four things change, each with its own way forward and back

| What changes | Forward | Back |
| --- | --- | --- |
| Code | a deployment | Vercel Instant Rollback: seconds, and it touches no database, so it is safe only under rules 1 and 2 |
| Table shape (DDL) | a versioned SQL migration, generated from the schema, reviewed, committed | a failed file leaves nothing (it runs in a transaction); a wrong one is corrected by a new migration; the branch taken before every production run is the fallback |
| Row shape (the contract's JSON rows: the most frequent change, since every contract field lives in the row's JSON) | a contract change spread over two releases, and row upgrades through the write path | the same two-release rule; never a script that edits rows behind the store |
| Data (a bug wrote wrong rows, a table was lost) | - | Neon instant restore to a moment, then the commands after it re-sent from the log; the export as the copy no vendor holds |

### Tools

- **Drizzle Kit** owns table shape. The tables are declared once in `apps/api/src/schema.ts`
  (read by Kit only, never by the server); `pnpm db:generate` writes one folder per migration
  into `apps/api/migrations`, and `drizzle-kit check` refuses two branches whose migrations do
  not commute. Both Drizzle packages are pinned to one exact v1 version (no shared journal file,
  so two pull requests do not conflict). Kit's files keep LF line ends (`.gitattributes`),
  because a file's hash is part of its record.
- **One migrator**, `apps/api/scripts/migrate.mjs`, for every environment, recording in
  Drizzle's own table. It connects through `DATABASE_URL_UNPOOLED` (session locks and `SET` do
  not survive the pooler), holds an advisory lock so two runs never overlap, sets `lock_timeout`
  and `statement_timeout` so a migration fails instead of blocking the app, runs one transaction
  per file, refuses to go on when a file already applied has changed, and does nothing when no
  database is configured. `status` changes nothing; `upgrade` asks the deployed build to run its
  row upgrades (rule 3).
- **Squawk** (`.squawk.toml`, `apps/api/scripts/squawk.mjs`, pinned `squawk-cli`) lints every new
  migration in `pnpm db:check`, in CI and again in the release, for what locks or rewrites a
  table. **Neon** gives a copy of production to rehearse on, a branch per preview and restore of
  a branch to a moment. **GitHub Actions** is the only thing that migrates production, in a
  concurrency group that is never cancelled.
- **No down files.** A down script runs only in an emergency and was never run before it.
  Postgres makes a failed migration leave nothing; expand and contract keeps the previous release
  working; the branch and the restore cover the rest.
- Rejected: Atlas (linting, `migrate down` and drift detection are paid; its Drizzle provider
  needs a scratch database); pgroll (0.x, and it needs `search_path` in every transaction behind
  Neon's pooler).

### Rules

1. **Expand, then contract.** A production migration only adds: the release before it must keep
   working on the new tables, because Instant Rollback puts that release back in seconds without
   asking the database. What takes away (a drop, the end of a rename, `NOT NULL`) ships in a
   later release, once the release that needed the old shape is no longer one to roll back to.
2. **The same for rows.** `stored()` in `store.ts` parses every row a command touches through the
   running build's contract: a key that build does not know is dropped, a required key the row
   lacks is a 500. Therefore: a new contract field is optional or has a default until every row
   has it; a field ships in two releases, first the one that knows it, then the one that writes
   it (else a rollback silently strips it from every row it rewrites); a removal goes the other
   way round, stop writing, then stop knowing. A guard makes a mistake loud instead of silent.
   A build carries two numbers (`rowShape` in `store.ts`): `reads`, the newest row shape it
   understands, raised by the release that learns a field; and `writes`, the shape its commands
   produce, raised by the release that starts writing it. `store_meta.shape` is the newest shape
   ever written: every write raises it to the build's `writes` in its own transaction. A build
   whose `reads` is below the store's `shape` answers writes with 503 `outdated` and still reads.
   So rolling back to a release that already knows the field stays writable, and rolling back
   past it is refused instead of stripping. Both numbers are raised by hand, in the pull request
   that changes the contract. The order is checked: `pnpm db:check` (`scripts/shape-check.mjs`,
   in CI and in the release job) fails a commit whose `writes` is above the `reads` of the release
   it replaces, because that release's row upgrades run before it is promoted and would turn the
   build still serving read-only. In a pull request the base is the target branch; in the release
   job, the commit production reports, and the release fails when that is unknown.
3. **Row upgrades go through the store.** Filling a new field in old rows, or reshaping them, is
   an entry in `upgrades.ts` (`{ name, run }`), code of the release. It runs in the deployed
   build, after the deploy and before the release is promoted (`migrate.mjs upgrade`, which calls
   `POST /api/admin/upgrades`): under the write lock, with a `seq`, in the change feed, so warm
   instances and open browsers learn of it, and recorded in `store_upgrades` in the same
   transaction, so it runs once. It is still written to be run twice without harm. Health lists
   the ones not yet run, and the release job does not promote while any is pending.
4. **A migration file never changes once on `main`**, nor once any shared database (a preview,
   `dev`, production) has applied it. A mistake is a new file. Before that, a file may be
   rewritten only while every database that applied it is a throwaway that gets deleted.
5. **Every pull request with a migration says how it is undone** (which later migration, or
   "restore") and passes the rehearsal below before review.
6. **What cannot run in a transaction** (`CREATE INDEX CONCURRENTLY`) is a migration file of its
   own whose first line is `-- migrate:no-transaction` (made with `drizzle-kit generate
   --custom`). The migrator runs it statement by statement in autocommit, with no statement
   timeout, and records it after the last one; a failure in the middle leaves what ran, so every
   statement in such a file is written to run again (`IF NOT EXISTS`, and a `DROP INDEX
   CONCURRENTLY IF EXISTS` first, since a failed concurrent build leaves an invalid index).
   `CONCURRENTLY` in a file without the marker is refused before anything runs. After such a
   file the migrator looks for invalid indexes and fails, naming them, instead of recording
   success over one that `IF NOT EXISTS` took for done (`status` lists them too); and before each
   of its statements it checks that the connection is still the one holding the lock.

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

The steps of a release, a rollback and a restore are in `docs/operations.md` ("Deploying",
"Rolling back", "Restoring"). What is decided here:

- **Pull request** (`ci.yml`): `drizzle-kit check`, the row-shape check, and for one that adds
  migration files: a changed or deleted old file fails it (rule 4), Squawk on the new ones, and a
  **rehearsal** on a branch of `production` that expires in a day. Its summary
  (`scripts/migrate-summary.mjs`) names files, timings, the failing statement's number and its
  SQLSTATE, never an error's text, which can quote a row of production. Secrets are given per
  step in every workflow, so `pnpm install` and the builds never see one, and a step that runs the
  pull request's own scripts holds the rehearsal copy's address, never `NEON_API_KEY`. A pull
  request's job that needs a secret skips with a notice naming what is not set; the release fails
  instead, naming it.
- **Preview** (`preview.yml`): its own Neon branch, cut from a `preview` branch that holds seed
  data only: previews are opened by more people than production data should reach (there are
  minors in it). The workflow makes the branch instead of Neon's Vercel integration, which parents
  previews from the default branch (`production`).
- **Release** (`release.yml`, started by hand on `main`): one job, never two at once and never
  cancelled. Whether a release carries a migration or a row upgrade is judged against the commit
  production reports on `/api/health`, not against the push before; only then is the pre-release
  branch taken, because a project holds 10 branches. An unknown production commit fails the
  release at the row-shape check. The pull request's migration checks (a changed file, Squawk,
  the rehearsal) run again against that commit before anything is migrated: on GitHub's free
  plan no branch protection stops a push that skipped a pull request. After the deploy the web
  app's home page is loaded, not only `/api/health` (`backend.mjs page`). Vercel's own deploy of
  `main` is off, so no release goes out ahead of its migration.
- **Behind and ahead.** A build knows the migrations it expects (their folder names are compiled
  into `__BUILD__`); the comparison is by name, as a set. A database behind its build makes it
  answer 503 `behind` (it asks again at most every 2 s); one ahead of its build is normal, the
  state between "migrate" and "deploy" and after every Instant Rollback.

### What a replay cannot bring back

Anything that is not a command. People added by the operator, accounts, sessions and claim links
made after the moment, and uploaded files are not in `store_commands`; they are in the kept
branch, and are re-made by hand or copied from it. The export carries accounts and agent grants,
never a session or a token (`docs/operations.md`, "Export and import"). Nor is a row upgrade: a
replay onto a store that has not run one runs the commands on the old shape. Run the upgrades on
the replayed store before serving it.

How far back Neon can restore, and the nightly export (`export.yml`): `docs/operations.md`,
"Restoring" and "Export and import".

## Typed store (package 7)

Production runs release N of three: N serves `typed` and keeps `store_rows` current beside it,
N+1 stops writing `store_rows`, N+2 removes it ("What later releases remove"). The design rests on what the handlers do: no handler changes a row it was handed; append-only
resources only ever get new rows; a command writes inside one scope, except the few that also
write a person or a venue (the lock check below catches them).

### What stays and what changes

- **The handlers stay**, over the same `Db` seam: `@repo/domain` stays pure and `@repo/mocks`
  keeps serving the prototype. The API runs them on a copy-on-write view of what it read and
  stores the difference.
- **Two engines behind `store.ts`'s exports**: `rows` (one table, `store_rows`, one lock) and
  `typed` (`typed-store.ts`). `store_meta.engine` says which serves (production: `typed`); each
  engine's head query reads it, and a request that meets the other engine is run again by it.
- **One table per resource** (snake_case: `players`, `match_events`, ...). Every one has `key`
  (the contract's `rowKey`), `scope` (`g:<group>`, `p:<player>`, `v:<venue>`, `c:<club>`, and
  `k:<competition>` or `s:<series>` for a championship or league with no group: whose it is, the
  lock and read key), `group_id`, `version` (raised by every write), `gone`, and `body` (`jsonb`,
  the contract's row, parsed by the contract's schema before every write). Tombstones
  (architecture.md section 8) are columns of what can be deleted; applied command ids are in
  `processed_commands`. The list is `typed-schema.ts`.
- **Columns only where the database enforces something**, each a stored generated column of
  `body` so it cannot drift: foreign ids, and the ledger's `kind` and `amount` (`bigint`
  centavos). Rows that reach their group through a parent get `group_id` and `scope` from the
  store (`scopeOfRow`, `@repo/mocks` `row-scope.ts`), checked by `backend.mjs verify`.
- **Constraints**: foreign keys from child to parent, all `DEFERRABLE INITIALLY DEFERRED` (a
  handler may put a child before its parent); unique among rows not `gone` (a person once per
  group, a person's answer once per pelada, codes, addresses); `ledger.amount` above zero and
  absent exactly on a reversal. Rows are never deleted (a removal sets `gone`), but the move and
  an import copy only rows not removed, so **no key may point at a row that can be removed**. The
  address rule is wider than the unique indexes (case, across peladas and championships, former
  addresses): it is kept by a lock, below. A constraint the data breaks is dropped from the
  release and said so, never loosened in the code.
- **Append-only in the database**: a trigger refuses `UPDATE` and `DELETE` on `match_events`,
  `tallies`, `ledger`, `attribute_changes`, `rulings`, `competition_log`, `overrides` and
  `store_commands`. The one way through is `SET LOCAL app.rewrite = '<why>'` in the same
  transaction, used only by row upgrades, the move and corrective migrations, and written into
  the write's log line.
- **Everything else in a row stays JSON** (lineups, settings, stages, splits): the contract
  changes every week and its rows have their own discipline (rules 2 and 3); a column per field
  would turn each contract change into DDL that rewrites tables. A field promoted to a column
  later is a stored generated column (rewrites its table under a lock) or, on a large table, a
  plain column, a backfill in batches and a `NOT VALID` check validated apart.

### Locks: per scope, and versions as the guarantee

- Every typed write takes the global lock (`writeLock`) **shared**, then the advisory lock of each
  scope it writes, **exclusive**, sorted, in the two-integer form (`1`, a 32-bit hash of the
  scope). The `rows` engine, the move, row upgrades, the epoch and imports take the global lock
  exclusive, so they exclude every typed write and each other.
- **The scopes are guessed, then checked.** The guess is the group or venue of every row the
  input names by id; people it names are left out (a payer or a scorer is only named, and locking
  them would make one organizer's writes to two groups wait on each other). After the handler
  ran, if a row it writes has a scope not held, the transaction rolls back and runs again holding
  both. Locks are never upgraded in place. A third attempt takes the global lock exclusive.
- **Deadlocks** cannot come from the advisory locks (one order: global, then scopes sorted), and
  rows are written sorted by table and key. Postgres's own `40P01` is answered by running again.
- **Versions are the guarantee, locks the fairness.** A row is written only if its `version` is
  the one the handler read (an insert only if the key is free); otherwise the command rolls back
  and runs again from the new rows. What spans groups is a unique constraint (a code, a person
  once per group, a command id) or, for an address, one lock every address write holds
  (`a:addresses`); the unique indexes on `slug` stay as a backstop.
- **The head is taken last.** `store_meta.seq` (the change feed's cursor) is raised by one
  `UPDATE` as the last statements before commit, so commits happen in `seq` order, which
  `seq > cursor` needs. A sequence was rejected: it hands out numbers in start order, and a
  reader would skip a slower write.
- **Idempotency in the database**: `processed_commands` keyed by command id, and a unique index
  on `store_commands.command_id`. Of two instances that both think an id is new, one stores, the
  other fails, runs again, sees it applied and answers 204. A command id is remembered for ever;
  each write looks its own ids up by key (`lookUpApplied`).
- **The instance cache** is guarded only while it catches up and while a handler runs, not while
  waiting for locks or writing, so one instance runs writes to two groups at once. Catching up
  applies a row only if its `version` is newer. Reads that arrive together share one catch-up
  (`cacheWaitMs` in the request line); a read never joins a catch-up that asked before it
  arrived, so it sees every write committed before it came.
- **One order: a connection, then the guard.** Every path that reads the database opens its
  transaction first and only then waits for the guard (the other order hung an instance once).
  A wait over `STORE_GUARD_TIMEOUT_MS` (15 s) answers 503 `unavailable` and logs
  `store.guardTimeout`. Long work (a cold load, the sync, the move) does not count against it.
- **Changes outside a keyed write raise a generation** (`store_meta.typed_generation`): the sync,
  the move and `move --back` rewrite tables without naming keys; an instance whose cache was
  filled under another generation reads everything again.

### Reading

- **Each instance holds every row**, caught up per request through the change feed
  (`store_changes.keys`; a cold instance loads every table). Memory grows with the data. Loading
  per scope is the open C22.8 (a scoped runner, `scoped-runner.ts`; its shadow, `SCOPED_SHADOW=1`,
  has never been on; `docs/release-plan.md`, "Shadow" and "Switch").
- **The four read rules on every request** (architecture.md section 10, "Who reads what", is the
  rule). They are pure in `@repo/domain` `read-rules.ts`; `@repo/mocks` `list-as-read.ts` gathers
  the facts they ask and applies them to every list, every file and the change feed, on both
  engines. Deny by default; no switch. The request line says `reader: member:<groups>`. The
  operator reads everything, through `/api/admin` only.
- The named queries answer the same rules (`@repo/mocks` `queries.ts`), from the same reader
  (`readerOf`): an id the asker may not read is left out as an unknown one.
- **The change feed** tells a person only of writes to their groups or to rows others read
  (`store_changes.scopes`, plus `*` for rows people outside a group read and `to:<player>` for a
  row told to one person). A removal is told to the audience the row had before it went. A write
  by the previous build has no scopes and is told to everyone, by resource name only.

### Reading by subject

Every screen reads a subject, a page of history or a named query. Whole lists
(`GET /api/v1/{resource}` without `subject`) are no longer answered: `404`
(`docs/operations.md`, "The old lists"). Plan: `docs/design/data-loading.md`.

- **From Postgres, never from the instance's copy.** `POST /api/v1/subjects`, a page of history
  (`GET /api/v1/{resource}?subject=history:<group>`) and the cut of a command batch's `wrote` each
  run in one `REPEATABLE READ, READ ONLY` transaction, one statement per step for every subject
  asked: about ten statements whatever it asks. Typed engine only (`503` otherwise).
- **Named queries read by subject** where the registry names their subjects (`reads`): answered
  from one snapshot with an `ETag` (`304` before any row is read on a match), and `x-reads` names
  the subjects and heads read (`*` past 2 KB), so a page asks again only when one of them moves.
- **A page of history can be narrowed** by the filters `historyFilterPaths` (`@repo/domain`
  `subjects.ts`) allows per resource, and the ledger by a day range (`from=`, `to=`, read in
  `zone=`, Sao Paulo when absent), cut as the caixa cuts it. Filters must all match; one the
  resource does not take, or one given twice, is refused `400`. A filter only narrows what the
  reader may see. The web reads pages through `useHistoryPages`.
- **The same code decides in the mock and the API.** Which rows a subject holds, who may open it,
  which rows and fields travel, the `access` digest and what is named live in `@repo/mocks`
  `subjects.ts` over a source (the mock's memory, or the SQL snapshot in `apps/api` `subjects.ts`);
  the money and trust suite holds them. The API's half is only the queries.
- **What a subject's rows name travels beside it** (`named`, `namedResources`): the players,
  people, photos, venues, groups and leagues its rows name, fetched by key and cut like any row
  (a group reads as its face outside it).
- **Every typed write keeps the versions** in its own transaction, after it takes the head, in
  the same statement: `subject_heads` and `subject_changes` (for "since"), worked out from the
  rows written, never from the command's name; and each stored scope's head (`scope_heads`, for
  the scoped runner; nothing else reads it).
- **The log knows when it missed a write.** `store_meta.subjects_seq` is the last write that kept
  it. Anything else that moves the head (the previous build, the rows engine, a bulk rewrite)
  leaves it behind, and the next write or read raises the floor (`subjects_floor`) to the head: a
  device holding less reads its subjects whole. A version is never reported below the floor.
  `scopes_seq` and `scopes_floor` work the same way.
- **A command batch** (`POST /api/v1/commands`) runs each command as `POST /commands/{name}`
  would, in order, each refused on its own, and answers what each wrote, cut for the sender. A
  store failure stops the batch; sent again, the commands already applied answer as repeats with
  an empty `wrote` ("ask since"). Each entry counts against `commands`.
- **The log keeps 30 days.** `POST /api/admin/subjects/prune` (`backend.mjs prune`) drops what is
  older and raises the floor; `subjects-prune.yml` calls it daily once `SUBJECTS_PRUNE` is `on`.

### Signals

The `signals` port (`src/signals.ts`; plan: `docs/design/data-loading.md` section 7). Production
publishes to AWS AppSync Events (`SIGNALS=appsync`); checks after a release and the way back to
the poll: `docs/operations.md`, "Signals: after a release, and going back".

- **What travels**: `{ subject, version, origin }` per subject a committed write moved, nothing
  else. `origin` is the page that wrote (`x-client-id`).
- **Channels**: one per group, one per person (`me:` and `calls:<person>`), one per day (for a
  player hired from outside, who may not hear the group's; a day's signal goes to both), and one
  per published championship (`public:<championship>`, which anyone on its page may hear, signed
  out included: `GET /api/v1/signals?public=`). `channelsOfSubject` in `@repo/domain` decides. A
  channel's name at the vendor is a digest (`/signals/g/<40 hex>`), safe for any id and hiding it.
  The `public:` and `calls:` keys reach the poll only for a client that sends `feed=2`, so an
  older build never meets a key it cannot parse.
- **Published after commit**, from `write` in `store.ts`: one publish per channel (five signals at
  most each), after the answer (`waitUntil`), never awaited and never failing the request. A dry
  run, a refusal and a repeated command id publish nothing. A write needing more than 40 publishes
  (an operator's change, an upgrade, a replay) publishes none (`skipped`): the poll covers it.
  Each publish logs `signals.publish`; a failure is a `warn` and costs one turn of the poll.
- **Tokens: the API is the issuer.** `GET /api/v1/signals` answers the vendor's address, the
  channels and a JWT (ES256, 15 minutes, `aud` `app-fut-signals`, `channels` = exactly those
  names) signed with `SIGNALS_KEY`. The vendor checks it against
  `<issuer>/.well-known/openid-configuration` and `<issuer>/jwks`, served under `/api/signals`
  (issuer `AUTH_URL` + `/api/signals`). No vendor key signs a token, so the vendor can be
  swapped. A key is rotated by setting the old public JWK as `SIGNALS_KEY_PREVIOUS` for a day.
- **Accepted: a token outlives a removal by up to 15 minutes.** The vendor checks a token only at
  connect and subscribe, so someone removed from a group keeps hearing which of its subjects
  moved until the token expires: never a row (rows come only through the API, which checks on
  every request). The app's own client renews at once when its own subject moves; only a client
  changed on purpose keeps listening. Shorter tokens or a revocation the vendor lacks are not
  worth it for what the channel carries.
- **The poll tells the same**: `GET /api/v1/changes?since=` answers `moved` (each subject and head
  whose version moved, cut by the reader's channels, the token's own rule), from `subject_heads`
  by version. A cursor ahead of the store or more than 1,000 moved answer `everything`.
- **AppSync**: pages subscribe only, with our token (OpenID Connect); the API publishes with the
  namespace's API key; an `onSubscribe` handler allows exactly the channels the token names
  (`signals/appsync-events.yaml`). Runner-up if AppSync fails us: Azure Web PubSub.
- **Adapters**: `appsync`, `fake` (in-process, for local runs; refused in production), none. The
  prototype answers `{ vendor: 'none' }` and its tabs hear each other through a
  `BroadcastChannel`.
- **The web's socket** (`lib/data/live-socket.ts`): connects with the token, subscribes to exactly
  its channels, and on each signal not its own asks the change feed at once (signals within 60 ms
  are one ask). Every new token is a new connection (a token's end does not close an open one);
  a phone's browser drops the socket in the background, so the page reconnects when it returns
  and asks "since". While it is open the poll is the 60 s fallback.
- **Not yet**: publishing from an outbox worker (none exists), and Expo.

### Moving the data, and going back

Production started on `typed` (set up empty), so it had nothing to move. The operator's steps
for a store still on `rows`: `docs/operations.md`, "Moving to the typed store".

- **The move** (`backend.mjs move`) runs in one transaction under the global lock: it copies every
  `store_rows` row into the typed tables through `ingest`, compares a digest of both sides, and
  only if they match sets `engine = typed`; otherwise it stores nothing and says what differed.
- **While on `typed` in release N**, every write also writes `store_rows` as the `rows` engine
  would, in the same transaction. So `move --back` is always safe, and so is an Instant Rollback
  to a build that reads only `store_rows`.
- **Writes the typed tables missed** (the previous build serving, an import) are taken in at the
  next catch-up, under the global lock (`syncTyped`). A sync that fails answers 503 `unavailable`
  for 30 s at the same `seq`, logs `store.syncFailed`, and health shows `engine.sync` `ok: false`.
- `backend.mjs verify` compares both sides in one snapshot and checks every row's `scope`;
  `backend.mjs store` shows the engine and the gap. The export reads `store_rows` and the import
  loads it, so old exports import.

### What later releases remove (written down by package 7)

Not done yet:

- **N+1** (after at least a week on `typed` everywhere): the mirror in `typedWrite` and with it
  `move --back`; its first write sets `rows_current = false`. **That write is the point of no
  return**: before it, `move --back` and a rollback lose nothing; after it, the way back is a
  restore. `rowShape.writes` rises above what the builds before it read, so they refuse writes
  instead of writing to a store they no longer see (rule 2). The export and import move to the
  typed tables, and `verify` compares the export.
- **N+2**: the `rows` engine in `store.ts` and everything only it needs (`syncTyped`, the move,
  the engine switch, `store_meta.engine`, `typed_seq`, `rows_current`), and, by a contracting
  migration, `store_rows` and `store_changes.resources`.

Rejected: rewriting the handlers per aggregate on SQL now (the rules written twice, and the
prototype would stop running the API's rules); a column for every field; `SERIALIZABLE` (the
handlers read from memory, so Postgres cannot see the reads); a sequence for `seq`; a lock per
championship; row-level security; loading a scope's rows per command without the scoped runner's
checks (a missing row is a wrong answer, not an error).

### For the owner to confirm

The choices above are in force as built and were never confirmed by the owner one by one:
body-first tables (columns only where the database enforces something), the move in the database
with the export as the copy outside, every row in each instance until the scoped runner, the lock
guess leaving people out, and N+1 not before a week on `typed`. One open bug: `search` cuts its list before
sorting it (`@repo/mocks` `queries.ts`), so past its limit which matches it returns depends on
load order; `groupTies`, `groupOverview`'s championships and `playerProfile`'s groups are also
unsorted.

## Agents

The app may be used through a model (a Claude or ChatGPT connector, a chat of our own) instead of
its screens. An agent never has rights of its own: it acts as the person it was given a
credential for, with exactly that person's permissions, and what it does is logged as theirs,
through the agent channel.

- **Commands describe themselves.** `packages/domain/src/command-docs.ts` gives every command a
  description for a model (what it does, who may, what refuses it, which ids the caller makes)
  and its flags: `money`, `trust`, `destructive`, `undoneBy`. It is apart from `contract.ts` so
  the browser never loads it; `satisfies Record<CommandName, CommandDoc>` makes an entry
  mandatory. OpenAPI carries them as the description and `x-money`, `x-trust`, `x-destructive`,
  `x-needs-confirmation`, `x-undone-by`.
- **Named queries** (`packages/domain/src/queries.ts` is the list; answered by
  `packages/mocks/src/queries.ts`). Each answers as the caller: a group they are not in does not
  exist for them (`notFound`, never `forbidden`, so ids cannot be probed). An answer is parsed
  through its output schema, so a field outside it cannot leave. `match` and `championship` are
  public: without a session they read through the public page's whitelist. A championship
  match's id is therefore a capability (accepted: all it returns is on the public page anyway).
  A query marked `forPages` is not offered to agents. REST: `POST /api/v1/queries/{name}` with
  `{ input }`, or `GET` with `?input=<json>`; the typed client is `createQueryClient` (apart from
  `createApiClient`, so the app does not load the schemas).
- **Dry run.** `POST /api/v1/commands/{name}?dryRun=1` runs the command under the same lock and
  rules and stores nothing (no seq, no change, no log entry, the command id still unused). It
  answers `CommandPreview`: accepted or the refusal, and the effect (counts per resource,
  deletions and restores, ledger entries and every position that moves, before and after), money
  shown as the caller's `ledgerAccess` allows. The prototype answers no dry run.
- **Confirmation** (`apps/api/src/confirm.ts`). A command flagged `money`, `trust` or
  `destructive` is applied through the agent channel only with the confirmation its dry run
  returned: `base64url([effectDigest, expiresAt])` and an HMAC-SHA256 over the actor, the command
  name, a SHA-256 of the whole body (keys sorted), the effect digest and the expiry. It binds the
  person, the command, the exact input and command id, and the effect shown, for five minutes;
  the server keeps nothing. Applying checks all of that, then under the write lock refuses an
  effect whose digest changed (409: dry-run again). A command id already applied is answered as
  applied, so a model whose answer was lost is not pushed to run it again under a new id. The
  digest covers counts and amounts, never ids or instants. The secret is `AGENT_CONFIRM_SECRET`,
  else derived from an `ADMIN_TOKEN` of 32 characters or more (a shorter one logs
  `admin.tokenShort` once); otherwise such commands are refused. Some flags hold for some inputs only (`flaggedWhen`).
  - **What a confirmation is not.** It proves a dry run of exactly this happened for this person
    in the last five minutes, not the person's approval: the same model receives it and spends
    it, so text the agent reads can lead it to preview and run. The human steps are the
    connector's own approval of a tool marked destructive (`run_command` is) and the `sensitive`
    scope (below). A yes per action (elicitation) is open, not built.
  - **Who it binds.** The session cookie on `/api/v1/commands` is the web channel and needs no
    confirmation: the screens confirm what needs it. On `/api/mcp` a cookie still stands in for
    the person, and confirmations are required there as with a token.
- **Channel** (`apps/api/src/channel.ts`): `web`, `operator` or `agent` with the client's name, in
  `store_commands.channel` and `client`, the request line and `backend.mjs commands` and `find`.
  An MCP client that names itself only in `initialize` is named by its User-Agent.
- **MCP endpoint** `/api/mcp` (`apps/api/src/mcp.ts`): Streamable HTTP, stateless, built per
  request from the contract. A few tools, not one per command (a model chooses worse from 150 and
  pays for every definition on every turn): each named query is a read-only tool; the pelada-day
  commands have their own and need no confirmation (`create_session` sets no court cost); every
  other command goes through `find_commands`, `describe_command`, `preview_command` (the dry run,
  which returns the confirmation) and `run_command` (destructive hint, idempotent by
  `commandId`). Refusals come back as `isError` with the contract's code, message and a next
  step. The Origin must be the app's own or absent. Counted as `mcp` ("Rate limits").
- **Unflagged on purpose**: `setAttributes`, `saveAttributes`, `setPlaystyles` (organizers'
  ratings, undone by another edit) and `markPresence` (charges are `finishSession`'s);
  `start_session_match` stays a direct tool even with `keepAsTeams`.
- **Identity.** On `/api/mcp`, `Authorization: Bearer` goes to `agentGrantOf`: the person behind
  an active OAuth access token, its client and scopes. A bearer request never falls back to the
  cookie beside it. Without either, `/api/mcp` answers 401 with the challenge below whenever
  sign-in is configured (a connector starts its sign-in only on a real 401).
- **OAuth for agents** (`apps/api/src/oauth.ts`, `oauth-http.ts`). The API is an OAuth 2.1
  authorization server for its own MCP endpoint, as the MCP authorization specification asks,
  with Better Auth's provider, pinned exactly; no token crypto of our own.
  - **Issuer and addresses.** The issuer is `AUTH_URL` + `/api/auth` (sign-in and consent are the
    web app's pages, its cookie first-party there). A connector's user types `<site>/api/mcp`.
    With `API_PUBLIC_URL` set, the API's own `/api/mcp` is a second resource that gets tokens for
    that address only. The metadata is served on both origins.
  - **Discovery and step-up.** Without a good token: 401 with a challenge naming the metadata. A
    token lacking a scope: 403 `insufficient_scope` naming what the grant has, what the call
    lacks, and `offline_access` when the grant had it.
  - **Clients.** A Client ID Metadata Document (fetched with private addresses refused and no
    redirect followed) or dynamic registration; PKCE (S256) required of both. New clients are
    bounded per address and per host; nothing counts everyone together (anyone could spend it and
    shut every connector out), so the hour's total is logged instead (`oauth.registrations`).
  - **Sweep.** A client nobody consented to and that holds no token is deleted a day after it was
    made, and tokens a day after they expire (a rotated refresh token is kept until then, so its
    replay still revokes the family), by the first OAuth request of a minute. When a worker
    exists, this is its job. A failure logs `oauth.sweep` and never fails the request.
  - **Tokens.** Opaque, stored hashed and checked on every call, so revoking is immediate; access
    for an hour. A token must name this API's MCP endpoint as its audience (`resource`): an
    authorize request without it is refused, and a token for the other address is 401. Refresh
    tokens rotate; a rotated one used again revokes the family. Only `offline_access` gets one.
    Access tokens end with the browser session they came from (signing out, or "Encerrar" in the
    device list: `endAgentTokens`); a refresh token outlives it until the person disconnects or
    30 days without use. A player moving to another account (`--rebind`) takes its grants along.
  - **Scopes**, from `command-docs.ts`'s flags: `read` (named queries, `find_commands`,
    `describe_command`, `preview_command` of a plain command), `write` (commands that need no
    confirmation, and the pelada-day tools), `sensitive` (money, trust or destructive commands,
    each still behind its confirmation; previewing one needs it too, so no confirmation reaches a
    client that may not spend it), `offline_access`. Enforced by the tool before it runs and
    inside `applyCommand` by the command's flags. A connector first asks for `read write`;
    `sensitive` comes by step-up and is its own switch, with a warning: off when asked in a first
    request, on (with a line saying so) when an already allowed client asks for more. The person
    can turn each off.
  - **Who may grant.** A signed-in person with a player who is not a minor (`isMinorOn`), checked
    at consent and on every token check; while age is ignored, anyone with a player. Guests may
    grant; the agent then has their role's permissions.
  - **Consent** at `/conectar` (web, real build only): the client's name and the host that vouches
    for it ("not verified" otherwise), the redirect (only a registered one), what it may do, and
    which account. The answer is a `POST` from that page only (Origin checked), bound to the
    signed-in person and the provider's signed copy of the request. Not signed in:
    `/conectar/entrar` keeps the request in a cookie and sends the person through `/entrar`.
    `/conectar` and the `/entrar` pages are never framed (`frame-ancestors 'none'`,
    `X-Frame-Options: DENY`).
  - **Taking it back.** `/entrar` lists the connected assistants; "Desconectar" deletes the
    consent and every token the client holds for that account. A client can revoke its own
    tokens (RFC 7009).
  - **The web app passes on** only `/.well-known/oauth-protected-resource*` and
    `/.well-known/oauth-authorization-server*`, and only when it has an API.
  - **Shut.** The provider's OpenID Connect parts, introspection, and its client and consent
    management endpoints (`unusedOauthPaths`).
  - **Logged.** The command log keeps channel `agent` and the client as the person saw it named;
    request lines never carry a token, a code or a verifier.

## Sign-in

The ways in and the account-to-player rule are in "Shape"; the owner's setup and invite-only
sign-up in `docs/operations.md`, "Sign-in". Better Auth is pinned exactly and runs on the
`Database` seam through Drizzle's `pg-proxy`; its tables and ours are in `auth-schema.ts`, made
by `migrate.mjs` (its CLI is never run).

- **One person, one account.** Google joins an existing account only when it vouches for the same
  email; the OpenID Connect provider only for `OIDC_LINK_DOMAINS`, otherwise it only makes new
  accounts; an unverified email neither joins nor makes one. Better Auth's own linking endpoints,
  `get-session`, ID-token sign-in and its GET verify route are shut. Provider tokens are not kept.
- **Claim links** are hashed, single use, 7 days. Made by the operator, or by an organizer
  (`roster.edit`) of the guest's **home group** (the group of its earliest membership, so a group
  made later cannot take a guest over). Always refused for a minor. Refused for a player that
  already has an account, unless the operator passes `--rebind`, which ends the old account's
  sessions. Age band and (for an organizer's link) account kind are checked again at use.
- **Emailed links** last 10 minutes, stored hashed, spent atomically and only by our own POST
  (`/api/account/verify`, Origin checked) after a button, so a mail scanner spends nothing and no
  other site can sign a visitor in. Asking answers the same for any address. Limits: 1 a minute,
  5 an hour and 10 a day per address, 5 asks a minute per caller, 30 an hour per connection, and
  a total for the deployment (`AUTH_EMAILS_PER_HOUR`, `_PER_DAY`); 20 provider callbacks and 10
  provider starts a minute per caller. These are closed when they cannot count.
- **Sessions** last 60 days from sign-in and are never extended by use; each is listed on
  `/entrar` and can be ended. Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` with the
  `__Secure-` prefix on https. Origin is checked on every write to `/api/auth` and
  `/api/account`; `/sair` refuses a cross-site request and clears the cookies even when the
  server's sign-out fails.
- **A read answered 401 sends to sign-in** (`apiFetch`): any read (a `GET`, a subject or a named
  query) means the session is gone, so the web sends the person to `/entrar` and back once signed
  in (an open championship's page reloads as a visitor instead). A write's 401 never leaves the
  page: the outbox keeps it.
- **Return after sign-in**: `return-to` (15 minutes) takes a path on this site only, at most 512
  characters, never `/api`, `/sair` or a sign-in page (a claim link excepted). A claim link's
  secret never goes in a cookie: it waits in `localStorage` for the same quarter of an hour. The
  link in the address bar always wins over a kept secret.
- **Age** is asked at sign-up as a whole birth date and kept; age is ignored for now
  (architecture.md section 6), so nobody is refused or treated as a minor. The date records an
  age band (`signUpAgeOf`) that no rule reads.

## Public addresses and link previews

- A championship and a pelada may have an address (`slug`): `/c/{id or slug}`, `/p/{id or slug}`;
  the id always works. Rules in `@repo/domain` `address.ts`: 3 to 40 lowercase letters, digits
  and single hyphens, not reserved, never shaped like or equal to an id, unique across both,
  deleted ones included. Creating anything refuses an id that is already someone's address.
- **An address once used is its owner's for good** (`formerSlugs`): it redirects (307) to the
  current one and never expires.
- A stranger at `/p/{id}`, an unknown address or a deleted pelada gets the same generic page; only
  the chosen address shows the pelada's name, and a stranger never learns the id.
- Previews are rendered by the web app's server (`apps/web/src/lib/link-preview`, designed in
  [design/link-previews.md](design/link-previews.md)): `og:`, Twitter and canonical tags (absolute
  from `VITE_SITE_URL`, else the request's origin, never `x-forwarded-host`) and JSON-LD on
  indexable pages. A page a stranger may not read has its kind's share card (`cards.ts`,
  `public/og`, drawn by `node apps/web/scripts/share-cards.ts`; `pnpm check` refuses stale ones).
  A published championship has its own picture at `/og/c/{id}/{version}.png` and a named pelada
  with a chosen address at `/og/p/{address}/{version}.png`, the version a hash of what is drawn,
  asked of the API as no one. A kept picture is served for a minute after the API last confirmed
  it is still shown, the CDN keeps it an hour; another version's address answers the current
  picture for five minutes; the picture itself is `immutable`.
- `robots.txt` and `sitemap.xml` are routes. Only `VITE_SITE_URL`'s host is indexed (only `/api/`
  closed there; private pages say `noindex`); any other host is closed to search engines.

## Rate limits

The API limits how often one account, or one address when nobody is signed in, sends each kind of
request, and answers what is over **429** with the code **`limited`** and `Retry-After` in
seconds. Nothing is done for a limited request.

**Where the counts live: the Postgres the API already has**, table `store_limits`. A fixed window
per minute: one upsert per counted request (`INSERT ... ON CONFLICT DO UPDATE ... RETURNING
count`), keyed `{kind}:{account}` or `{kind}:ip:{hash}`, the address kept only as a keyed hash.
Functions share no memory across instances, so the count must be shared. Old windows are deleted
off the request's path.

Rejected:

- **An in-memory count per instance**: no limit at all under load, when it matters.
- **Vercel's firewall rules alone**: count only by IP or JA4 below Enterprise, one rule per
  project on Hobby, counters per region, and only the web project's edge sees the visitor. Kept as
  the coarse outer layer, by address on the web project, if ever needed (below). Vercel's DDoS
  mitigation already stands in front of both projects.
- **Vercel's Rate Limiting SDK**: one dashboard rule per kind, counters per region, usage-priced.
  Worth another look on a paid plan with one region.
- **Redis (Upstash)**: a new account and a new failure to watch. The limiter is one function
  (`overLimit`), so moving there changes one file; worth it once the upsert shows in `db.slow`.
- **Vercel's Runtime Cache**: per region, evicted when full, no increment.
- **Counting inside the command's write transaction**: a flood would still queue on the lock, and
  a refused command would roll its count back.
- **A token bucket**: a read and a write per request; a fixed window's double budget at a
  minute's edge is absorbed by the budgets.

**Cost per request.** One statement. Reads and the change feed count while they read
(`countedRead` in `http.ts`): no added wait. Commands, uploads, queries and claims count before
reading the body, so a refused one costs no parsing and no lock. A caller found over is
remembered by the instance until its window ends.

**A limiter that cannot count lets the request through** and logs `limit.failed` once a minute per
instance: it guards capacity, and a broken table must not take the app down. Sign-in's own limits
stay closed.

**The budgets a minute** (`defaultBudgets` in `limit.ts`), sized from a match day: a scorer logs a
goal, an assist and a card in seconds, and every phone watching hears of it.

| Kind | What | Account | Address | Why that much |
| --- | --- | --- | --- | --- |
| `commands` | `POST /commands/*` (each batch entry) | 180 | 60 | The busiest minute from the screens (30 arrivals, moving players) is about 60; three times that. Nobody signed out may write. |
| `subjects` | `POST /subjects`, history pages | 300 | 1200 | One request opens what a screen reads; each signal heard is one "since". |
| `feed` | `GET /changes` | 300 | 1200 | A signed-in tab polls at most every 1.5 s while visible (40 a minute): four tabs, 160. A visitor's tab every 5 s (12): 50 behind one address, 600. |
| `uploads` | upload tickets, `PUT /files`, `/photos`, `/media` | 30 | 10 | A batch of photos picked at once. |
| `queries` | named queries, dry runs | 600 | 300 | Mounted queries are asked again as their subjects move: 40 changes a minute x 3 queries x 3 devices = 360, plus about ten a screen opened. |
| `pages` | named queries the web app's server asks while rendering (`isPageQuery`) | 300 | 300 | A chat app's crawler fetches many previews from few addresses. |
| `mcp` | `/api/mcp` | 120 | 30 | An agent's calls. |
| `claims` | claim links looked at or taken, emailed links spent | 10 | 10 | A person opens one link; a secret has about 190 bits, so this only stops a script. |
| `exports` | `GET /api/account/data`, a person's own data | 2 | 6 | One file reads everything of theirs at once; a person needs it rarely. |
| sign-in | asking for an emailed link, a provider's start and callback | | | Better Auth's limits and the email caps ("Sign-in"), not under `RATE_LIMITS`. |

**Looking someone up by their code** (`codes-limit.ts`) has an hourly budget of its own:
`findPeople` with a code and `inviteToGroup` with a code spend it when they **find nobody**,
through any channel; a hit costs nothing. **10 misses an hour per account and 20 per group**, the
group's spent only by its own organizers, so nobody else can use it up. A code is the only key to
someone outside the groups the asker shares: at 10 an hour, guessing one of a million live codes
among 32^8 takes years per account, while an organizer adding a team by code spends only their
typos. Over it, `limited` with `Retry-After`. Kept in `store_limits` as `w:hour:codes:{account}`
and `w:hour:codes:g:{group}`. `RATE_LIMIT_CODES=<account>,<group>` tunes it. Name searches are not
counted: they only find people the asker already shares a group with.

Not counted: reading a file's bytes (a roster shows dozens of faces, and the answer is
`immutable`). Telemetry has its own limits (`telemetry.ts`). OAuth's endpoints count per address
("Agents").

**Configuration** (read per request): `RATE_LIMITS=off` counts nothing of the kinds above (OAuth's
and sign-in's limits stay); `RATE_LIMIT_<KIND>=<account>,<address>` overrides one kind. A
malformed value is ignored with one `limit.config` warning per instance. On by default
everywhere, `pnpm local` included.

**The web app.** A 429 is the failure notice `failure.limited` for what a person asked for and is
never retried. The change feed goes quiet for `Retry-After` seconds (at most 5 minutes) and hears
what changed at its next ask.

**If one address ever floods**: a Vercel firewall rule on the **web** project, by IP, on
`/api/v1/*`, logged first, at ten times the address budgets, is the owner's to add.

## Files

Files go to **AWS S3 in sa-east-1**, behind configuration: with no `FILES_S3_*` variables the
bytes stay in Postgres (`store_files`). Uploads go **straight from the browser to S3**, past the
4.5 MB request limit of a Vercel function. Production uploads to S3; moving the older files out of
Postgres is the open part of C23.4 (`docs/operations.md`).

### What there is

Three kinds, each with its own checks in `@repo/mocks` (`backend.ts`):

- `attachments`, under `/files`: 5 MB at most; jpeg, png, webp or pdf; a group's file.
- `photos`, under `/photos`: 512 KB at most; webp or jpeg; a minor's photo is refused.
- `mediaFiles`, under `/media`: images up to 8 MB, videos up to 250 MB.

A file is read with `GET /api/v1/{files|photos|media}/{id}`. It needs a session and `mayReadFile`
(the reader reads the row that describes it). The answer is cached `private, max-age=31536000,
immutable`, and media answers `Range`. The old upload, a `PUT` of the bytes to the same path,
stays ("Version skew").

### Signing: SigV4 by hand, not the AWS SDK

`apps/api/src/s3.ts` signs with `node:crypto` in about 350 lines: a presigned PUT and GET, and the
header-signed HEAD, ranged GET, PUT and `DELETE ?tagging`. Why not the SDK: it adds about 600 KB
minified and 70 to 124 ms of import to every cold start of the one function; its presigner adds a
checksum header to a presigned PUT that breaks a browser's upload, and leaves `content-type`
unsigned; and we need four operations on one bucket. The SDK is not a dependency.

Credentials sit behind a seam, `credentials: () => Promise<S3Credentials>`: static keys from the
environment today; a role can replace them without changing a caller.

### Uploading

The object key is `objects/{id}`, the file's id (UUIDv7 made by the caller, so the kinds never
collide).

1. **Ask for a ticket.** `POST /api/v1/uploads` takes an `UploadDeclaration` (a union on `kind`:
   `file`, `photo`, `media`). The API runs `admitUpload`, the same checks as the old `PUT`, and
   writes nothing. It answers `{direct: {method: 'PUT', url, headers}}`: a URL signed for **15
   minutes** covering the exact `content-length`, the `content-type`, `if-none-match: *` (never
   overwrite), `x-amz-meta-uploader: <account's player>` and `x-amz-tagging: pending=1`. Change
   any and S3 refuses with 403. The ticket counts as `uploads`.
2. **Send the bytes.** The browser PUTs to S3 with those headers, by XHR for progress
   (`apps/web/src/lib/data/direct-upload.ts`), retrying twice on a network failure or a 5xx. A
   412 means the object is already there, which counts as sent.
3. **Confirm.** `POST /api/v1/uploads/confirm` takes the same declaration and counts as
   `commands`. The API, in order: runs `admitUpload` again (a membership may have changed); a
   HEAD (the object must exist: 404 `notFound`); the object's `uploader` is the actor (403
   `forbidden`); its size and type equal the declaration (400 `invalid`); its first 16 bytes match
   the type's magic number (400 `invalid`); removes the `pending` tag; and only then
   `recordUpload` writes the row. The same confirm twice writes nothing new. So a failure anywhere
   leaves at most an object without a row, which the lifecycle rule removes, never a row whose
   object will expire.
4. **Orphans.** A lifecycle rule expires objects tagged `pending=1` after **1 day**.

With S3 off, the ticket answers `{direct: null}` and counts nothing; the client (`@repo/api-client`,
`put`) then sends the old `PUT`, and does the same on a 404 from an API too old to know `/uploads`.
The mock always answers `{direct: null}`. **The old `PUT` with S3 on** (`putThrough`) runs the
same checks, writes the object server-side with the pending tag, then follows the same path; it
still meets the 4.5 MB limit. Not built: multipart or resumable uploads (a 250 MB video goes in one
PUT, retried whole).

### Reading

Postgres is looked at first: a file whose bytes are still in `store_files` is served from there.
When the row exists and the bytes do not, the answer is a **302 to a presigned GET**
(`redirectToStored`).

- The URL's signing time is the start of the current UTC day and it lasts 2 days, so everyone
  asking on the same day gets the same URL and the browser's cache works.
- The redirect is cached `private, max-age=<time left minus one hour>`; the URL asks S3 for
  `response-cache-control=private, max-age=31536000, immutable`; S3 answers `Range` itself.
- The bucket stays private. Anyone holding a URL can read the file until it expires (at most 2
  days): sharing a URL is the same leak as sharing the bytes.

No CDN for now; a private CloudFront distribution with signed cookies is the next step if transfer
costs or latency call for it.

The poster share reads photos with `fetch` and draws them from a blob (`poster.ts`), so the canvas
can be exported. That request follows the redirect to S3 with `Origin: null`, so the bucket's CORS
allows `GET` and `HEAD` from **any** origin (a read still needs a signed URL); `PUT` only from the
app's origins. The poster asks with `cache: 'reload'`, because a copy an `<img>` left in the cache
carries no CORS headers.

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

### Configuration

The variables are `FILES_S3_*` (`.env.example`): Vercel reserves `AWS_*` names. Bucket and both
keys set = S3 on; any unset = bytes in Postgres. `FILES_S3_ENDPOINT` points at the local stand-in
(`apps/api/scripts/s3-stand-in.mjs`) and is ignored in production.

**Credentials and the read window.** A presigned URL stops working when the credentials that
signed it expire. An IAM user's keys do not; a role's temporary credentials last at most the
session, shorter than the 2-day read window. Moving to a role means shortening the window to
match, or presigning with a user's key.

**Rolling back** to an API without S3 support makes files only in S3 answer 404, as unsetting the
variables does. Roll forward instead, or keep the Postgres bytes until a rollback is no longer
possible.

**When the file store fails** (a network error, a timeout, a 5xx or 403 from S3), the request
answers 503 `unavailable` and the request line has `error`. **Never turn S3 off once files are in
it**: those files answer 404 until it is back on.

### Moving the existing files

`node scripts/backend.mjs files copy|prune [--apply]` calls `POST /api/admin/files/move` 20 files at a time. Both are **dry runs** unless `--apply` is
given. Production runs it through the "Files" workflow (`files.yml`), so nobody handles the admin token; the steps are `docs/operations.md`, "Files in S3".

- **`copy`** writes each `store_files` row's bytes to `objects/{id}` with `If-None-Match: *`
  (never overwrites) and the uploader `moved`, then HEADs it back. Running it again says "already
  there". Reads are still served from Postgres.
- **`prune`** deletes a `store_files` row only when the store holds an object of the same size.
  After that, reads go through the redirect.

During the move, reads look in Postgres first, then S3: a file is in one or both, never in
neither.

**Export.** `transfer.ts` exports only `store_files`, so files in S3 are not in an export. Their
backup is the bucket's versioning; a nightly copy of the bucket is the owner's to decide.

### Version skew

All changes are additions (two paths, the `UploadDeclaration` and `UploadTicket` schemas). A new
web app with an old API gets 404 on `/uploads` and falls back to the `PUT`; an old web app with a
new API keeps using the `PUT` (`putThrough` with S3 on); `GET` answers the bytes or a redirect,
which a browser follows. Nothing has to be released on its own.

### Proof

The signer is checked against the AWS SigV4 test suite and the SDK's own `S3RequestPresigner` and
`SignatureV4` (identical signatures), from a scratch folder; the stand-in checks SigV4 by code
written apart from `s3.ts`. New uploads to the real bucket were confirmed in production.

### For the owner to confirm

- **Keys or a role.** Static keys of an IAM user today; a role through Vercel's OIDC needs code
  not built and a shorter read window ("Credentials and the read window").
- Not built: re-encoding, scanning, transcoding, posters, removing objects nothing refers to,
  multipart uploads. Only the magic number is checked.

## Rules for sessions

`AGENTS.md` binds. Beside it:

- After a build, nothing in `apps/web/.output` may contain `pg_advisory_xact_lock`, `store_rows`
  or Better Auth's server. A new page path that must reach the API is one more route file calling
  `forward` (`/api/*` is all forwarded already).
- Neon: work on a child branch. `production` is migrated or changed only on the owner's word.
- Secrets never enter the repository or the chat: they live in `.env.local` at the root of the
  main checkout (ignored) and in the deployment's settings. A session in a worktree reads that
  file by path and never prints it.
- One heavy job at a time; check memory before a production build (`vite build` takes about
  2 GB); no server left running.
- A contract change follows rule 2 of "Migrations and rollback".

## Configuration

`.env.example` at the root names the variables the project reads, what each does and where it is
set, with the secrets and variables GitHub Actions needs; who sets what in production is
`docs/operations.md` and `docs/owner-setup.md`. The web project holds no database address,
`ADMIN_TOKEN` or `AUTH_SECRET`. Nobody sets the build's identity by hand: the web build compiles
in `VITE_BUILD_COMMIT` and the API's build `__BUILD__`. Variables `.env.example` does not list
yet:

| Variable | Where | Meaning |
| --- | --- | --- |
| `SIGN_UP`, `FOUNDERS` | API | `SIGN_UP=invite` or unset: an account becomes a player only through a claim link (`invite.ts`); `open` (local runs, the rehearsal, previews) lets anyone; `FOUNDERS`: the player ids that may create a group meanwhile (unset: nobody). Read per request. |
| `SIGNALS` | API | `appsync`, `fake` (this process only; refused in production), unset = none (pages poll) ("Signals"). |
| `SIGNALS_KEY`, `SIGNALS_KEY_PREVIOUS` | API | The private EC P-256 JWK tokens are signed with (`scripts/signals-key.mjs`; a secret), and the previous key's public JWK for a day after a rotation. |
| `SIGNALS_ISSUER` | API | Unset = `AUTH_URL` + `/api/signals`. Set only for a trial. |
| `SIGNALS_APPSYNC_HTTP`, `_REALTIME`, `_API_KEY`, `_NAMESPACE` | API | The Event API's two domains, its publishing key (a secret) and the namespace (unset = `signals`). |
| `STORE_GUARD_TIMEOUT_MS` | API | The wait for an instance's cache before 503 `unavailable`. Unset = 15000. |
| `SCOPED_SHADOW` | API | `1` runs the scoped runner in shadow (C22.8). |
| `ERASURES`, `VITE_SHOW_ERASURES` | API, web build | `on` opens account erasure and `forgetPlayer`; turned on only by `docs/owner-setup.md` item 15. |
| `RATE_LIMIT_SUBJECTS`, `RATE_LIMIT_CODES` | API | The `subjects` kind's budget, and the code lookups' hourly misses `<account>,<group>` ("Rate limits"). |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_WEB_PROJECT` | GitHub Actions | The web build's source maps to Sentry (`docs/operations.md`, "Errors to Sentry"); without them the upload is skipped. |
| `WEB_URL` | operator's scripts | The web app's origin for the claim links `backend.mjs` prints when the API does not name it; same as `--web`. |

## Status

What is in production and where: `docs/operations.md`, "Where things are"; what is open:
`docs/roadmap.md`. Release-side steps never run are in `docs/operations.md`, "Limits worth
knowing".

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
- `refuseTakenIds` (`@repo/mocks`): a command that makes a player or a membership refuses an id
  that is already a row's.
- The `postgres` pool's `max` is 5.

### For the owner to confirm (OAuth for agents)

As built: guests may grant, with their role's permissions; `sensitive` is its own scope, off on a
first consent and on (with a line saying so) when a connected client asks for more; anonymous
`/api/mcp` answers 401 when sign-in is configured; `offline_access` lets a grant outlive the
browser session (30 days unused); an unverified client's name is shown as it gave it. No grants
for minors is confirmed.

## Running it locally

`pnpm local` (`scripts/local.ps1`) does all of it: it builds the development API, migrates a
PGlite folder (`apps/api/.data`), starts the API on 3301, sets the store up as production's was
(an empty store starts on the typed tables, which subject and history reads need; a folder seeded
on `rows` before 2026-12-12 gets there with `-Reset` or `backend.mjs move`), seeds the sample data
the first time and prints the organizer's claim link, opens a small window that shows the sign-in
links the API "emails", and starts the web app on http://localhost:3300 with `API_URL` and
`VITE_PROTOTYPE=0` (so the unfinished areas are hidden; set `VITE_SHOW_*` in the shell first to see
one). `-Reset` throws the local data away first, `-As <playerId>` prints a link that makes you that
player. Ctrl+C stops everything. Sign-in there is by the emailed link, read from that window; there
is no Google button unless `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set and the Google
client lists that port's return address.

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
