# Backend: plan and working agreement

Status of the real backend, what is decided, and how the work is split. Written on 2026-12-07.
`docs/architecture.md` stays the source of truth for the app as it is; this file is about getting
from the browser prototype to a production backend, and is updated by every session that lands a
piece of it.

## What must hold (the owner's requirements)

1. **Production ready.** Nothing is built as a demo. Where a part is an interim step it is named as
   one here, sits behind a stable seam, and has a written way out.
2. **Observability first.** Anything that happens can be found afterwards: every request, command,
   failure and slow step is recorded with ids that join the browser, the server and the database.
   A report from a person ("it failed around 20:10") must lead to the exact request in one search.
3. **Trunk-based, with previews.** `main` is the trunk and always deployable. Work lands through
   short-lived branches. Every pull request gets its own deployment with its own database.
   Unfinished work ships dark, behind configuration, never on a long-lived branch.
4. **Agent ready.** The app will also be driven by AI agents (a Claude or ChatGPT plugin, a chat
   interface) instead of the screens. The API is therefore the product: named commands and named
   queries with schemas and descriptions a model can read, an identity model that says who acts and
   through what, an audit trail, idempotency, and a way to preview an action before doing it.
5. **Light on the machine.** One session builds at a time. No Docker. No dev server left running.
6. **The backend is its own app.** Added by the owner on 2026-12-07: the backend is separate from
   the web app, in this monorepo, because other frontends will come (a native app, agents). The
   web app is one client among them: it holds no database access and no rules, and reaches the
   backend only over HTTP. See "The backend as its own app".

## Shape

```
browser (TanStack DB collections, optimistic commands)                agents (MCP; bearer token later)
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

- **Contract** (`packages/domain/src/contract.ts`): 153 commands and 39 resources with Zod schemas.
  It is the API for the web client and for agents alike. Final.
- **API** (`apps/api`, the `@repo/api` package): a Hono app (`src/app.ts`) that serves every
  path under `/api` itself and loads each handler on demand. Two thin entries: `src/node.ts`
  (`@hono/node-server`, `PORT` or 3001) and `src/vercel.ts` (a Node function on Fluid compute,
  region `gru1`, written as Vercel's Build Output by `scripts/build.mjs`). No host's API in any
  other module. It holds the migrations and their scripts, and imports nothing from `apps/web`
  (lint refuses it).
- **Web app** (`apps/web`): pages only. Its server has no database driver, no Drizzle, no Better
  Auth server and no MCP server (lint refuses them). It reaches the API in two ways, both in
  `src/lib/api-link`: `forward.ts` passes `/api/*` (`routes/api/$.ts`), `/sair` and
  `/entrar/pronto` on as they came, and `ask.ts` asks named queries for the pages it renders
  on its server (`/c/{address}`, `/p/{address}`, `/og/c/{id}/{version}.png`, in
  `src/lib/link-preview`). The prototype build (`VITE_PROTOTYPE` unset) never calls the API.
- **Store** (`store.ts`): **interim**. Contract rows as JSON text in one table, one lock for all
  writes, each command run by the prototype's handler on a private copy and stored as a diff in one
  transaction, with a command log and a change feed. Correct for a few groups; replaced by typed
  tables, per-scope locks and scoped reads (architecture.md section 8) without changing the
  contract: package 7, "Typed store" (scoped reads behind `READ_SCOPE=on`). `backend.mjs export` (paged `GET /api/admin/export`) is the lossless way out, and
  `import` the way in (`transfer.ts`).
- **Sign-in** (`auth.ts`, `account.ts`, `session.ts`): Better Auth in the same Postgres, its
  tables in `auth-schema.ts`. Ways in: a link by email, Google, and any OpenID Connect provider,
  one declared list (`declaredProviders`); a way without its secrets is neither shown nor
  accepted. An account meets a player by saying a name (a new player) or by a claim link an
  organizer or the operator made (an existing one, through `claimProfile`); never by an email.
  `actorOf(request)` reads the session and answers its player. On `/api/mcp` an agent signs in
  with an OAuth access token instead (`agentGrantOf`, "Agents").
- **Realtime**: **interim**. The client polls `GET /api/v1/changes?since=` (resource names, never
  data) and reads the changed lists again. Replaced by synced shapes (Electric) for members.
- **Public reads** (`public-view.ts`): a visitor without a session reads one championship, named in
  `x-public-competition`, and only what its public page shows. This is the first server projection;
  the named queries below generalize it.

## The backend as its own app (decided 2026-12-07, built by package 8 the same night)

"Shape" above is what exists since package 8. Packages 1 to 6 put the
server inside `apps/web` (`src/lib/server`, reached from route files). That departed from
`docs/architecture.md` sections 3 and 4, which name `apps/api` (Hono) as a standalone service
and list "an API inside the web app" as rejected. The owner asked on 2026-12-07 for the backend to
be decoupled from the web app, in the monorepo but separate. Package 8 returns to it.

What the move makes true:

- **`apps/api`** holds everything that was in `apps/web/src/lib/server`, as a Hono app with
  a plain Node entry and no host's own API in its code: the contract's paths, admin, health, auth,
  the agent endpoint, the store, the migrations and their scripts (`migrate.mjs`, `backend.mjs`,
  `shape-check.mjs`, `drizzle.config.ts`), with its own build, type-check and lint. It imports
  `@repo/domain` and `@repo/mocks` (the handlers, until the typed store) and nothing from
  `apps/web`. The worker, when it comes, is a second entry of the same code.
- **`apps/web`** is a frontend only: no database driver, no auth library's server side, no
  `lib/server`. Its own server (rendering `/c/{address}` and `/p/{address}`, the share image)
  asks the API over HTTP through the named queries, like any other client, and passes on the
  visitor's cookie and the request id.
- **What both sides agree on beside the contract** (`wire.ts`: cookie and header names, the
  change feed's path) moves to a package both import.
- **The paths stay** (`/api/v1`, `/api/admin`, `/api/health`, `/api/auth`, `/api/mcp`). A
  browser keeps calling the web app's origin, which passes `/api/*` on to the API: cookies stay
  first-party, there is no CORS, and a preview's web talks to that preview's API. A client that
  is not a browser on that origin (a native app, an agent) calls the API's own address. An
  agent's credential is an OAuth access token on `/api/mcp` only (`agentGrantOf` in
  `apps/api/src/channel.ts`, "Agents"); on `/api/v1` a bearer token signs nobody in.
- **The prototype needs no API process**: `pnpm dev` and `pnpm check` with `VITE_PROTOTYPE`
  unset work with `apps/web` alone, as today.

What the move must not lose (each one is a line of package 8's brief):

- **Two deployables can disagree.** Health (`current`, `behind`, `ahead`) and the row-shape
  check belong to the API. A release is: migrate, the API, the API says `current`, then the web
  app; a rollback covers both. `release.yml`, `preview.yml` and the switch-over steps in
  `docs/operations.md` assume one Vercel project and are rewritten.
- **One request id across the hops** (browser to API, the web app's server to API), or
  requirement 2 breaks.
- **Whatever sits between the browser and the API passes everything through**: `Set-Cookie`, the
  host the auth layer sees (the sign-in link and Google's redirect are on the web app's address),
  uploads, ranges, and the agent endpoint's stream, unbuffered.
- **No server code in the browser's files**, as now, and none in the web app's server build
  either.

**Where the API runs (the owner, 2026-12-07): a second Vercel project, as a named interim.**
`docs/architecture.md` section 14 says Docker containers on AWS ECS Fargate in sa-east-1 and rejects
serverless functions; the owner chose Vercel for now ("Alright, lets go with Vercel") because
previews and the release pipeline carry over and nothing long-running exists yet. The way out: the
API is a plain Node app with no host's API in its code, so moving is a change of deploy, and it
moves to containers when the worker (queue, scheduled jobs) is built, which Vercel cannot run.
Package 8 updates section 14 to say so and rewrites the workflows for two Vercel projects.

What package 8 decided on the way:

- **One forward, the same everywhere.** The web app's own server route (`routes/api/$.ts`,
  `lib/api-link/forward.ts`) passes `/api/*` on with `fetch`: in `pnpm dev`, in a local
  production build and on Vercel alike. No Vite proxy and no CDN rewrite: Vercel's docs do not
  say what an external rewrite does with several `Set-Cookie`, request bodies or `Range`, and a
  forward of our own does what we test. It keeps every header but the hop's own, sends
  `x-forwarded-host` and `x-forwarded-proto` (so the API sees the address people used), asks
  for no compression (Node's `fetch` would unpack it and keep the header), never follows a
  redirect, streams both bodies, and adds `x-web-commit` to the answer. With `API_URL` unset, or
  the API not answering, it answers 503 `unavailable`. Its cost is one function call more per
  request (the web app's, in the same region).
- **The caller's address, decided in one place: `apps/api/src/caller.ts`.** The web app's
  server sends the visitor's address (`getRequestIP()`, which on Vercel is the first
  `x-forwarded-for` entry, set by Vercel's edge) as `x-visitor-address`, with `x-forward-secret`
  = `FORWARD_SECRET`. The API believes it only with that secret (compared in constant time);
  without it, on Vercel (`VERCEL=1`), the address Vercel's edge gives the API (`x-real-ip`), for
  a caller of the API's own address (an agent); otherwise none. `withCaller` takes those headers
  off every request before any handler sees it and sets `x-caller-address`, the one header
  Better Auth (`ipAddressHeaders`) and `limit.ts` read. No caller can choose its address.
  It also records how the request came (`vouched`, `refused`, `noAddress`, `direct`), which
  `/api/health` reports as `forward` and the release gate requires to be `vouched`: a secret
  the two sides do not share fails nothing else, it only puts every visitor in one count. The
  web app's own page queries (`ask.ts`) are marked `x-page-query`, believed only when vouched,
  and counted apart (`page:`, 300 a minute) so crawlers rendering link previews keep theirs.
  `AUTH_IP_HEADERS` and `AUTH_TRUSTED_PROXIES` are gone.
- **`AUTH_URL` is required, and is the web app's address.** The API has no other way to know
  it, and the `VERCEL_URL` fallback would have been the API's own. A preview's API is given its
  web preview's alias by `preview.yml`.
- **Public pages ask by HTTP.** `championship` gained `address`, `formerAddress`, `timeZone` and
  `venueName`, and a new public query `sessionAt(address)` answers `member` (with the session's
  id), `moved` (the address it has now) or `visitor` (its name only when the address is its own
  chosen one), with `sessionLanding`'s old privacy rules. Both are marked `forPages` and are not
  offered to agents. The web app's server sends the visitor's cookie, one request id per render,
  and stops waiting after 8 s: with the API down a public page shows its error instead of hanging.
- **`wire.ts` is `@repo/domain/wire`**, still importable by the first script (no Node API in it;
  `returnCookieText` takes `secure` from its caller).
- **What a build fixes is one value, `__BUILD__`, in `apps/api/src/build.ts`**: the commit, the
  migrations the build expects, and whether it is a development build (`build:development`, which
  writes sign-in links to the log instead of emailing them). `scripts/build.mjs` writes it.
  Messages come from `@repo/i18n/pt-BR/*` directly (`src/messages.ts`), not through Vite.
- **The web app has no health of its own.** `/api/health` asked through it proves both apps, and
  its `x-web-commit` says which web build answered (`backend.mjs health --web-commit`).
- **The version-skew rule**: the API of release N serves the web app of release N-1. The API
  only adds (paths, queries, commands, response fields, cookies, headers); a new input is
  optional; what the web app stopped using goes one release later. The API is promoted first and
  rolled back last (`docs/operations.md`, "Deploying").

## Seams that stay

| Seam | Today | Later |
| --- | --- | --- |
| `Database` in `sql.ts` (`query`, `transaction`) | `postgres` driver; PGlite for a `pglite://` URL | same |
| `execute` / `read` / `changesSince` in `store.ts` | two engines behind them (`store_meta.engine`): `rows` (`store_rows`) and `typed` (`typed-store.ts`, a table per resource), both running the prototype's handlers | `typed` only (release N+2); handlers per aggregate |
| `scope.ts` (`readerOf`, `visibleTo`, `mayReadFile`, `feedScopes`) | who reads which rows, files and changes, with `READ_SCOPE=on` (off in release N) | the field-level rules of architecture.md section 10 |
| `actorOf(request)` in `session.ts` | Better Auth session cookie; on `/api/mcp`, an agent's OAuth access token through `agentGrantOf` (`channel.ts`) | the same |
| `app.ts` and its two entries (`node.ts`, `vercel.ts`) | Hono on Node; a Vercel function | the same app in a container |
| `forward.ts` and `ask.ts` in `apps/web/src/lib/api-link` | the web app's only ways to the API | same |
| `caller.ts` | the caller's address, believed from the web app with `FORWARD_SECRET` | same, with the container's proxy |
| `sendEmail` in `email.ts` | Resend over HTTP; the log in a development build | same |
| `declaredProviders()` in `auth.ts` | Google, one OpenID Connect provider from the environment | one entry per provider |
| `subscribe` in `lib/data/signals.ts` | polling the change feed | sync engine |
| `@repo/domain/wire` | cookie and header names shared by the browser, the web app's server and the API | same |
| `migrate.mjs` + `apps/api/migrations` | the only way a table changes | same; Drizzle's query builder joins with the typed store |
| `upgrades.ts` | the only way stored rows are reshaped | same |
| the export format (`transfer.ts`, `exportFormat`) | NDJSON: meta, rows, commands, sessions, files | the way data moves into the typed store |

## Migrations and rollback

Added on 2026-12-07 at the owner's request: the best tools there are, and a way back from every
kind of mistake. Facts were checked that day against the vendors' own pages. Package 3 built it
and ran it on PGlite and on a Neon branch; this section says what was built, and "Status" says
what was seen. The GitHub Actions side is written and has never run: it is marked **not yet
run** where that matters.

### Four things change, each with its own way forward and back

| What changes | Forward | Back |
| --- | --- | --- |
| Code | a deployment | Vercel Instant Rollback: seconds, and it touches no database, so it is safe only under rules 1 and 2 |
| Table shape (DDL) | a versioned SQL migration, generated from the schema, reviewed, committed | a failed file leaves nothing (it runs in a transaction); a wrong one is corrected by a new migration; the branch taken before every production run is the fallback |
| Row shape (the contract's JSON rows: today the most frequent change, since every contract field lives in `store_rows.data`) | a contract change spread over two releases, and row upgrades through the write path | the same two-release rule; never a script that edits `store_rows` behind the store |
| Data (a bug wrote wrong rows, a table was lost) | - | Neon instant restore to a moment, then the commands after it re-sent from the log; the export as the copy no vendor holds |

### Tools

- **Drizzle Kit** owns table shape. The tables are declared once in TypeScript (`schema.ts` in
  `apps/api/src`); `drizzle-kit generate` writes one folder per migration (SQL plus a
  snapshot) into `apps/api/migrations`, `generate --custom` an empty one for SQL written by hand,
  `drizzle-kit check` refuses two branches whose migrations do not commute. The v1 line is used,
  pinned to an exact version (its folder format has no shared journal file, so two pull requests
  do not conflict). Queries stay on the `Database` seam; Drizzle's query builder arrives with the
  typed store (package 7). It is `1.0.0-rc.6` of both packages, and `schema.ts` is read by Kit
  only, never by the server. The first migration is exactly what `createTables` made (compared
  on PGlite, catalog entry by entry); Kit's files are kept with LF line ends (`.gitattributes`),
  because a file's hash is part of its record.
- **One migrator**, `apps/api/scripts/migrate.mjs`, for every environment. It reads the files
  with Drizzle's reader and records them in Drizzle's table (`drizzle.__drizzle_migrations`), so
  Kit and the migrator agree; the applying is its own, because Drizzle's migrator runs every
  pending file in one transaction, takes no lock and sets no timeouts. It connects through
  `DATABASE_URL_UNPOOLED` (session locks and `SET` do not survive the pooler), takes
  `pg_advisory_lock` so two runs can never overlap (the second waits up to `MIGRATE_LOCK_WAIT`,
  600 s, then finds nothing to do), sets `lock_timeout` (5 s) and `statement_timeout` (60 s) so a
  migration waits behind nobody for long and fails instead of blocking the app, runs one
  transaction per file, prints one JSON line per file applied, refuses to go on when a file
  already applied has changed, and does nothing when no database is configured (the prototype
  deployment). The same files apply to a `pglite://` folder (with no server open on it: PGlite
  is one process). `status` changes nothing; `upgrade` asks the deployed build to run its row
  upgrades (rule 3).
- **Squawk** lints every new migration file in CI and fails the pull request on what locks or
  rewrites a table (an index built without `CONCURRENTLY`, a constraint without `NOT VALID`, a
  column dropped or renamed in one step). Configured in `.squawk.toml`. **Not yet run**: it
  could not be downloaded on the machine that built this, so its version, flags and the rules
  it raises on these files are unchecked until the first pull request with a migration.
- **Neon** gives what no migration tool does: a copy of production in seconds to rehearse on, a
  schema diff between branches posted on the pull request, a branch per preview, and instant
  restore of a branch to any moment in its history window.
- **GitHub Actions** is the only thing that migrates production, in a concurrency group that is
  never cancelled.
- **No down files.** Drizzle has none, and a down script is code that runs only in an emergency
  and was never run before it. Postgres makes a failed migration leave nothing; expand and
  contract makes the previous release keep working; the branch and the restore cover the rest.
- **Set aside, with the reason**: Atlas (the strongest linting, computed `migrate down`, drift
  detection and pre-migration checks, but all of those are Pro: 9 USD per developer and 59 USD
  per project a month; its Drizzle provider needs a scratch database, which without Docker means
  one more Neon branch) - looked at again when DDL becomes frequent (package 7). pgroll (versioned
  views that make a schema change reversible until completed, but it is 0.x and needs
  `search_path` set in every transaction behind Neon's pooler) - looked at again at its 1.0.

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
   produce, raised by the release that starts writing it. `store_meta.shape` is the newest
   shape ever written: every write raises it to the build's `writes` in its own transaction
   (no migration, so it rises exactly when the first such row exists). A build whose `reads`
   is below the store's `shape` answers writes with 503 `outdated` and still reads. So rolling
   back to a release that already knows the field stays fully writable, and rolling back past
   it is refused instead of stripping. Both numbers are raised by hand, in the pull request
   that changes the contract. The two-release order is checked, not trusted: `pnpm db:check`
   (`scripts/shape-check.mjs`, in CI and in the release job) fails a commit whose `writes` is
   above the `reads` of the release it replaces, because that release's row upgrades run
   before it is promoted and would turn the build still serving read-only. In a pull request
   the base is the target branch; in the release job, the commit production reports.
3. **Row upgrades go through the store.** Filling a new field in old rows, or reshaping them, is
   an entry in `upgrades.ts` (`{ name, run }`), code of the release. It runs in the deployed
   build, after the deploy and before the release is promoted (`migrate.mjs upgrade`, which
   calls `POST /api/admin/upgrades`): under the write lock, with a `seq`, in the change feed, so
   warm instances and open browsers learn of it, and recorded in `store_upgrades` in the same
   transaction, so it runs once. It is still written to be run twice without harm. Health
   lists the ones not yet run, and the release job does not promote while any is pending.
4. **A migration file never changes once on `main`**, nor once any shared database (a preview,
   `dev`, production) has applied it. A mistake is a new file. Before that, a file may be
   rewritten only while every database that applied it is a throwaway that gets deleted.
5. **Every pull request with a migration says how it is undone** (which later migration, or
   "restore") and passes the rehearsal below before review.
6. **What cannot run in a transaction** (`CREATE INDEX CONCURRENTLY`) is a migration file of its
   own whose first line is `-- migrate:no-transaction` (made with `drizzle-kit generate
   --custom`). The migrator runs it statement by statement in autocommit, with no statement
   timeout, and records it after the last one; a failure in the middle leaves what ran, so
   every statement in such a file is written to run again (`IF NOT EXISTS`, and a `DROP INDEX
   CONCURRENTLY IF EXISTS` first, since a failed concurrent build leaves an invalid index).
   `CONCURRENTLY` in a file without the marker is refused before anything runs. After such a
   file the migrator looks for invalid indexes and fails, naming them, instead of recording
   success over one that `IF NOT EXISTS` took for done (`status` lists them too); and before
   each of its statements it checks that the connection is still the one holding the lock.

### The store must notice a restore

The instance cache moves only forward (`catchUp` reads `seq > cache.seq`). A restore moves the
store back while warm instances remember a later one, and their next write would be a diff
against rows that no longer exist. So `store_meta` gets an `epoch`; every catch-up reads it with
the rows; a different epoch, or a head `seq` below the cache's, drops the cache and loads again.
The epoch is changed by the operator (`backend.mjs epoch`, `POST /api/admin/epoch`: a new
random value, set under the write lock). The change feed's answer carries the epoch, and a
browser that sees it change reads every list again (`signals.ts`); a cursor ahead of the store
is answered "everything changed" as before. An import ends with a new epoch too.

**A restore brings the old epoch back with the data**, so the epoch alone protects nothing
until someone changes it: an instance that read `seq` 95 of the lost timeline, a restore to 80
and writes that carry the head to 96 leave it with the same epoch and a head past its cache,
and its next write would be a diff against the lost timeline (the review of package 3 found
this). Three things close it:

- **The epoch changes straight after the restore**, before anything is written or sent again,
  and once more when the replay is done. `replay` enforces the first: the export of the
  replaced branch carries the lost timeline's epoch, and the script and the server
  (`409 sameEpoch`) refuse to send a command again into a store that still has it.
- **An instance checks the timeline itself.** It remembers when the write it last read was
  stored (`store_changes.at` at its `seq`) and reads that again, in the same statement, on every
  catch-up; the same `seq` written on another timeline has another instant, and the instance
  drops what it read. This holds whatever the operator did or forgot, for any write, not only
  a replay.
- **Open pages** are told by the epoch only, which is why it is changed at once and again at
  the end.

### Pipeline

- **Local**: PGlite. `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:status`, `pnpm db:check`,
  `pnpm db:upgrade`. `createTables` and the DDL of `setup` are gone; `setup` only makes sure of
  the store's one row and clears old events.
- **Pull request** (`.github/workflows/ci.yml`): `pnpm check`'s parts; `drizzle-kit check`; for
  a pull request that adds migration files: a changed or deleted old file fails it (rule 4),
  Squawk on the new ones, and a **rehearsal**: a branch of `production` that expires in a day,
  the migrator run on it (real data, real sizes, real timings), a summary and the schema diff
  posted on the pull request, the branch deleted. The summary (`scripts/migrate-summary.mjs`)
  names files, timings, the failing statement's number and its SQLSTATE, never an error's
  text, which can quote a row of production. Secrets are given per step in every workflow, so
  `pnpm install` and the builds never see one. **Not yet run.**
- **Preview deployment** (`preview.yml`): its own Neon branch `preview/pr-N`, made and migrated
  by the workflow, which then builds with `VITE_PROTOTYPE=0` and deploys to Vercel with that
  branch's address; deleted when the pull request closes. It is cut from a `preview` branch
  that holds seed data only (`seed-preview.yml` rebuilds it): previews are opened by more
  people than production data should reach (there are minors in it). The workflow makes the
  branch instead of Neon's Vercel integration, which parents previews from the project's
  default branch (`production`). **Not yet run.**
- **`main`** (`release.yml`): one job, never two at once and never cancelled: check; when the
  release carries a migration or a row upgrade (judged against the commit production reports
  on `/api/health`, not against the push before; unknown counts as yes), a branch of
  `production` named for the commit,
  expiring in 7 days (the state before it, to inspect or restore from; only then, because a
  project holds 10 branches); migrate `production`; build and deploy without giving it the
  address (`vercel deploy --prebuilt --prod --skip-domain`); run its row upgrades; ask its
  `/api/health`, which must say `current`, be this commit, have no upgrade pending and be
  writable, or the job fails with production untouched; promote; ask the public address the
  same, and roll back if it does not answer so. Vercel's own deploy of `main` is turned off at
  the switch-over (`docs/operations.md`), so no release goes out ahead of its migration.
  **Not yet run**; the fallback, should the Vercel CLI flow not hold, is the migrator in the
  Vercel build under the same lock.
- Every job that needs a secret skips with a notice naming what is not set, so the workflows
  are safe to merge before the switch-over.
- **A database behind its build** (a migration the build expects is not applied) makes the build
  answer 503 `behind` instead of running on tables that are not there; it asks again at most
  every 2 s and serves as soon as the migration is there. **A database ahead of its build** is
  normal, the state between "migrate" and "deploy" and after every Instant Rollback: the build
  serves, and health says `ahead`, which is not a failure. The build knows what it expects
  because the names of the migration folders are compiled into it (`VITE_BUILD_MIGRATIONS`,
  set in `vite.config.ts`); the comparison is by name, as a set.

### When something goes wrong

| What happened | Do |
| --- | --- |
| A release misbehaves | Instant Rollback. Rules 1 and 2 make it safe. |
| A migration failed | Nothing was applied. Fix it in a new commit. |
| A migration applied and was wrong | A new migration forward. If rows were damaged, restore. |
| Rows are wrong (a bug, a bad command) | Restore `production` to the minute before (seconds; Neon keeps the replaced state as a branch); change the epoch at once, before any write; export the kept branch; `backend.mjs replay` sends again the commands after that minute that should stand, each as its actor, at its time, with the ids the server made for it the first time (`minted`), and a command id is applied once; change the epoch once more. A replay is refused while the store still has the lost timeline's epoch, and a command that asks for another number of ids than the log has stores nothing and stops the replay. The steps are in `docs/operations.md`. |
| The database provider is gone | The export (rows, the command log, uploads, sessions), loaded into any migrated Postgres with `backend.mjs import`. |

What a replay cannot bring back: anything that is not a command. People added by the operator,
accounts, sessions and claim links made after the moment, and uploaded photos are not in
`store_commands`; they are in the kept branch, and are re-made by hand or copied from it. The
auth tables are not in the export yet (see package 6 in "Status"). The typed store shrinks that
list.

Restoring on Neon, as it really goes (seen on the `dev` branch): the kept branch has no compute
until one is added (`neon branches add-compute`), so it cannot be read before that; and the
kept branch becomes the **parent** of the restored one, so it cannot be deleted while the
restored branch lives. Every restore therefore spends one of the project's 10 branches for
good, until the branch is reset or recreated from an export. On Windows the CLI's `^self` is
eaten by the shell: name the branch itself (`production@<time>`).

### What it costs and what the owner decides

- Neon's Free plan keeps **6 hours** of history (1 GB of changes) and one manual snapshot; Launch
  keeps up to **7 days**; Scale 30. Both Free and Launch allow 10 branches a project. Before real
  people's data is in `production`, move to Launch: six hours is shorter than a night.
- A scheduled export to object storage is the backup outside Neon: `.github/workflows/export.yml`
  runs it nightly once the owner has chosen a bucket (any S3-compatible one) and set its secrets.
  Until then it skips, and the only copy outside Neon is one made by hand.
- No database holds data worth keeping today (`production` was never set up, local folders are
  disposable), so there is no baseline to take: the first migration starts from nothing.

## Typed store (package 7)

Designed on 2026-12-08 before any code, from a measured run: the seed plus a month of two groups'
peladas, money, ratings, a championship game, a venue and a booking (33 commands, 300 applied)
through the handlers, every write logged with its owner. What it showed, and what the design rests
on: no handler changes a row it was handed; append-only resources only ever get new rows; a command
writes inside one group, except `addPlayers` and `updateMember` (the group and a person),
`setContact` and `setPlayerCode` (a person) and `createVenue` and `requestBooking` (a venue).

### What stays and what changes

- **The handlers stay**, over the same `Db` seam, unchanged: `@repo/domain` stays pure and
  `@repo/mocks` keeps serving the prototype. The API runs them on a copy-on-write view of what it
  read (only the rows a handler puts or removes are copied) and stores the difference.
- **Two engines behind `store.ts`'s exports** (`execute`, `read`, `preview`, `upload`, `operate`,
  `runUpgrades`, `replay`, `changeEpoch`, `changesSince`): `rows`, today's code, untouched; and
  `typed`, new (`typed-store.ts`). `store_meta.engine` says which one serves; each engine's head
  query reads it, and a request that meets the other engine is run again by it.
- **One table per resource** (39, named after the resources in snake_case: `players`,
  `match_events`, ...). Every one has: `key` (the contract's `rowKey`, primary key), `scope`
  (`g:<group>`, `p:<player>`, `v:<venue>`, `c:<club>`, and `k:<competition>` or `s:<series>` for
  a championship or league with no group: whose it is, the lock and read key),
  `group_id`, `version` (raised by every write), `gone`, and `body` (`jsonb`, the contract's row,
  parsed by the contract's schema before every write). The tombstones of section 8 are columns
  of the five things that can be deleted (`deleted_by`, `deleted_at` on `sessions`,
  `competitions`, `groups`, `venues`, `team_drafts`), as architecture.md section 8 asks; removed
  memberships are kept in `removed_memberships`; applied command ids in `processed_commands`.
- **Columns where the database enforces something**, and only there, each a stored generated
  column of `body` so it cannot drift from it: `group_id` (where the row says it), `session_id`,
  `competition_id`, `match_id`, `player_id`, `venue_id`, `membership_id`, `media_id` where the
  row has them; on `ledger` also `kind` and `amount` (`bigint` centavos). Rows that reach their
  group through a parent (an event through its match) get `group_id` and `scope` from the store,
  written by one function (`scopeOfRow`) and checked by `verify`.
- **Constraints**: foreign keys from child to parent (`memberships` to `groups` and `players`,
  `sessions` and `competitions` to `groups`, `attendances`, `teams`, `tallies` and session
  `matches` to `sessions`, championship `matches`, `rulings` and `competition_log` to
  `competitions`, `match_events` to `matches`, `ledger` and `attribute_changes` to `groups`,
  `media_notes` to `media`, `venue_changes` and `bookings` to `venues`), all
  `DEFERRABLE INITIALLY DEFERRED`, since a handler may put a child before its parent. Rows are
  never deleted (a removal sets `gone`), so a foreign key never blocks a removal on `typed`;
  but the move and an import copy only rows not removed, so **no key may point at a row that
  can be removed**. Four resources are ever removed (`memberships`, kept apart in
  `removed_memberships`; `nextMatches`, `teams`, `ties`), and only `attribute_changes` pointed
  at one (its membership): it keys to its group instead (`typed_generation` migration).
  Unique, among rows not `gone`: a person once per group (`memberships`), a person's answer
  once per pelada (`attendances`), `players.code`, `sessions.slug`, `competitions.slug`. The
  address rule is wider than those indexes (case aside, across peladas and championships,
  former addresses included): it is kept by a lock, below. Checks: `ledger.amount`
  above zero, and absent exactly on a reversal. Each one is checked against the data by the move
  below; one the data breaks is dropped from the release and named in Status, never loosened in
  the code.
- **Append-only in the database**: a trigger refuses `UPDATE` and `DELETE` on `match_events`,
  `tallies`, `ledger`, `attribute_changes`, `rulings`, `competition_log`, `overrides` and
  `store_commands`. The one way through is `SET LOCAL app.rewrite = '<why>'` in the same
  transaction, used only by row upgrades (rule 3), the move and corrective migrations, and
  written into the log line of the write.
- **What stays JSON, and why**: everything else in a row (lineups, settings, stages, splits).
  The contract changes every week, and its rows already have their own discipline (row shapes,
  rule 2, upgrades, rule 3); a column for every field would turn each contract change into DDL
  that rewrites tables. The cost, named: a field promoted to a column later is a migration that
  adds a stored generated column, which rewrites its table under a lock; on a large table it is
  instead a plain column, a backfill in batches, and a `NOT VALID` check validated apart. This
  departs from the brief's "columns, JSON as the exception" and from architecture.md section 8
  ("not from the mock store's layout") in degree: the owner confirms it below.
- **Money** stays integer centavos everywhere: the contract's `Centavos` is parsed on every write,
  and the ledger's `amount` is a `bigint` column the database checks.

### Locks: per scope, and versions as the guarantee

- Every typed write takes the old global lock (`writeLock`) **shared**, then the advisory lock of
  each scope it writes, **exclusive**, sorted, in the two-integer form (`1`, a 32-bit hash of the
  scope), so a scope never collides with the global lock. The `rows` engine, the move, row upgrades,
  the epoch and imports take the global lock exclusive, so they exclude every typed write and each
  other, and a mixed deploy (the previous build still writing) stays serial.
- **The scopes are guessed, then checked.** The guess is the group or venue of every row the
  input names by id (a membership, a pelada, a match: whatever its ids are); people it names are
  left out, since a payer or a scorer is only named, and locking them would make one organizer's
  writes to two groups wait on each other (a command that does write a person runs again with
  them, as below); after the handler ran, every row it
  writes has its scope, and if one is not held the transaction rolls back and runs again holding
  both. Locks are never upgraded in place. A third attempt takes the global lock exclusive.
- **Deadlocks** cannot come from the advisory locks (one order: global, then scopes sorted) and
  row locks are taken in one order too (rows written sorted by table and key). Postgres's own
  detection (`40P01`) is still answered by running the command again.
- **Versions are the guarantee, locks the fairness.** A row is written only if its `version` is
  the one the handler read (`UPDATE ... WHERE key = $ AND version = $`; an insert only if the key
  is free). A row someone else changed meanwhile rolls the command back and runs it again from the
  new rows. So a wrong guess or a row read outside the held scopes cannot lose a write; what spans
  groups is a unique constraint (a code, a person once per group, a command id) or, for an
  address, one lock every address write holds (`a:addresses`): a write that adds a pelada or a
  championship or changes an address takes it (guessed from a `slug` in the input, else found
  after the run and run again), so two such writes never overlap and the second's check sees
  the first. The per-table unique indexes on `slug` stay as a backstop.
- **The head is taken last.** `store_meta.seq` (the change feed's cursor) is raised by one
  `UPDATE` as the last statements before commit, so two groups wait on each other only for that
  tail (the row lock on `store_meta` until commit), never for a handler. Commits therefore happen
  in `seq` order, which `seq > cursor` needs. A sequence was rejected: it hands out numbers in
  start order, not commit order, and a reader would skip a slower write.
- **Idempotency in the database**: `processed_commands` has the command id as its key, and a
  unique index on `store_commands.command_id` (built `CONCURRENTLY`, rule 6). Two instances that
  both think a command id is new: one stores, the other's insert fails, runs again, sees it
  applied and answers 204 without a second effect.
- Within one instance, the cache is guarded only while it catches up and while a handler runs
  (synchronous), not while waiting for locks or writing, so one instance runs writes to two
  groups at once. Catching up applies a row only if its `version` is newer than the one held.
- **One order: a connection, then the guard.** Every path (writes, reads, the sync, the move)
  opens its transaction first and only then waits for the cache's guard; none asks for a
  connection while holding the guard. The other order hung an instance for good once every
  connection was held by a write waiting for the guard (one on PGlite, five with the pool at
  five). A wait for the guard over 15 s (`STORE_GUARD_TIMEOUT_MS`) fails the request with 503
  `unavailable` and `store.guardTimeout` logged, instead of hanging every later request.
- **Long work does not count against that wait.** Loading every table (a cold instance), the
  sync and the move mark themselves as long work: on the same instance, a request that arrives
  once it has started waits for it *before* taking a connection, and a guard wait that began
  earlier (requests that arrived together with the first, each already holding a connection)
  keeps waiting instead of timing out. So a first request after a deploy waits for the load
  (about 3 s from a laptop to Neon, mostly round trips; Status stage 6) and is never refused
  for it, with the guard at 1 s too; only a holder that is not long work (a handler, a
  catch-up of a few rows) stuck past the limit answers 503. Other instances do not know of
  another's long work: during a move their writes wait for the global lock holding a
  connection each, for as long as the move takes (2.2 s on Neon for the seed).
- **Changes outside a keyed write raise a generation.** The sync, the move and `move --back`
  rewrite the typed tables without a change row naming the keys, and the move numbers every row
  from version 1 again. Each raises `store_meta.typed_generation`; an instance whose cache was
  filled under another generation drops it and reads everything again, and so does one that
  meets a change row with no keys (the previous build's). Numbering from 1 again is safe only
  because every build that serves typed tables also reads the generation: no build without it
  ever served a shared database (the typed migrations were applied only by throwaways, Status
  stage 6), so no instance anywhere holds a cache from before one. Without it, a warm instance served
  rows from before a sync and refused writes to them (500), and after move, back and move
  again its stale version 1 passed the version check and overwrote a newer row (proven, Status
  stage 5).

### Reading

- **Each instance still holds every row**, caught up per request. The typed engine catches up
  through the change feed: `store_changes.keys` lists the rows each write changed, and only those
  are read again; a cold instance loads every table without reading the feed. Holding everything is this release's ceiling (memory grows with the data); the
  way past it is to load per scope, which needs each command to say what it reads, a contract
  change of its own (named in "for the owner to confirm").
- **Scoped reads, in one place** (`scope.ts`), applied to every list (`GET /api/v1/{resource}`),
  every file (`GET files|photos|media/{id}`), and the change feed, for both engines:
  - **Off in release N, behind `READ_SCOPE=on`.** Lists, files and the change feed are scoped
    only when the API runs with `READ_SCOPE=on`; unset, they answer as before (every row to any
    signed-in person) and the request line says `reader: member`. The rules are built and proven
    (Status, stage 4), but nine web screens still read rows outside the caller's groups through
    the lists and would go blank: the network feed (`descobrir`), goalkeeper offers
    (`goleiro`), a public championship opened by a signed-in non-member (`/c/$address`: the
    public header is sent only when signed out), the invite link (`/i/$inviteId`: `invites` are
    the group's), network cards, finding a person by code (`people.ts`), a venue's agenda and
    activity, and a career after leaving a group. Each moves to a named query or a read by id;
    then `READ_SCOPE=on` in every environment, and the switch goes in a later release.
  - a **signed-in person** sees the rows of the groups they are a member of (`ties` only with
    `ties.view` there); `players` and `groups` that a row they see names (teammates, removed
    members of past matches, an opponent, the group of an open call or of an invitation to
    them), themselves, and the photos of the players they see; the venue directory (`venues`,
    `venueChanges`, `clubs`, `venueMedia`), `bookings` and `openCalls`, as before, because
    the agenda and the network need other groups' rows; `availabilities` only their own, or all
    if they may manage calls somewhere; `groupInvitations` their own, or their group's if they
    manage its roster; a file only if they see its row;
  - an **open championship or league** (no group: scope `k:<competition>` or `s:<series>`) is
    every signed-in person's, as its public page is a visitor's;
  - a **visitor** sees what `publicRows` gives one public championship, as before;
  - the **operator** reads everything, through `/api/admin` only.
  - The named queries were already scoped (`@repo/mocks` `queries.ts`) and are unchanged.
  - The change feed tells a person only of writes to their groups or to rows others read
    (`store_changes.scopes`: the rows' scopes, plus `*` for `groups` and `openCalls`, which
    people outside the group read, and `to:<player>` for a `groupInvitations` or `memberships`
    row, told to that person only, so the invitee and the member hear of it). A removal is told to the same audience as
    the row had before it went: deleting a group tells everyone (`*`, its former members included; names of resources only), removing
    a member tells that person, though they are no longer in the group. Every scope
    but a group's and a `to:` is told to everyone, by resource name only. A write by the previous build has
    none and is told to everyone.
  - Left for later (field-level rules of architecture.md section 10, today enforced by screens
    only): a reviewer's id, contact audiences, birth dates and minors' details, `players.code`
    to its owner only, ballots, the caixa's `visibility`, booking prices and notes, call
    applications. Each is a rule on a row already visible, added in `scope.ts`.

### Moving the data, and going back

The data model's source of truth through this release stays `store_rows`, so that the previous
build keeps working at every step:

1. **Release N** (this package) migrates only by adding: the typed tables, `store_meta.engine`
   (`rows`), `typed_seq` and `rows_current`, `store_changes.keys` and `scopes`, and the
   unique index. The previous build ignores all of it. N serves on `rows` exactly as before.
2. **The move** (`backend.mjs move`, `POST /api/admin/store/move`): under the global lock,
   empties the typed tables, copies every row of `store_rows` into them through the same
   function the catch-up loads with (`ingest` in `typed-store.ts`), compares a digest of both
   sides (the contract's row with sorted keys, over every resource, the processed ids, removed
   memberships and tombstones), and only if they match sets `engine = typed` and
   `typed_seq = seq`, in one transaction. A mismatch stores nothing and answers both digests
   with the counts per resource; a copy that fails for any other reason stores nothing and
   answers `reason: failed` with what failed and which row: the SQLSTATE and constraint when
   the database refused it (a key, a check), `code: app` when the copy did (a row whose parent
   is not there: `attendances orphan: No group for sessions session-nowhere`). The export taken just before is the copy outside the database. In-database
   rather than through an export file, because a copy in one transaction cannot be half done
   and needs no second database or address change; the file is the fallback.
3. **While on `typed`**, every write also writes `store_rows` exactly as the `rows` engine
   would (rows, the processed ids, removed memberships and tombstones, `store_changes.resources`
   in its old form), in the same transaction. So `move --back` (`engine = rows`) is always
   safe in N, and so is an Instant Rollback to the previous build, which reads and writes
   `store_rows` only.
4. **Writes the typed tables missed** (the previous build serving during a deploy or after a
   rollback raises `seq` without raising `typed_seq`) are found by the typed engine at its next
   catch-up: it takes the global lock exclusive and applies the rows of `store_rows` written
   after `typed_seq` (removals included), with no operator step. Health shows the gap. A sync
   that fails (a row the typed tables refuse) is not tried again by every request: for 30 s
   at the same `seq` an instance answers 503 `unavailable` without asking for the lock, logs
   `store.syncFailed` once per try with the row that failed, and health shows `engine.sync`
   with `ok: false` and the message. The runbook says what the operator does
   (operations.md, "Moving to the typed store").
5. **Release N+1** stops writing `store_rows` (the typed tables become the truth), sets
   `rows_current = false` at its first write (N refuses `move --back` from then on), and takes
   the row shape up (`writes: 2`, with N's `reads: 2`) so the build before N refuses writes
   instead of writing to a store it no longer sees. Its previous build is N, which works on
   `typed`. **The point of no return is N+1's first write**: before it, `move --back` and a
   rollback to the previous build lose nothing; after it, the way back is a restore.
6. **Release N+2** drops `store_rows`, the `rows` engine, the mirror and `typed_seq`, and makes
   the import load the typed tables directly.

The export keeps format 2 and, in N, keeps reading `store_rows`, which N keeps current on
either engine; the import keeps loading `store_rows`, and the typed tables take the imported
rows in at the next request (step 4). So old exports import, and a restore into an empty store
set up on `typed` gives the same digest (proven, see Status). N+2 moves both onto the typed
tables. `backend.mjs verify` compares both sides in one snapshot and checks that every row's
`scope` is the one its body gives now (`group_id` follows `scope` by the tables' checks);
`backend.mjs store` shows the engine and the gap.

### What later releases remove (written down by package 7)

Nothing of the generic store is removed in N: `store_rows` is the truth until N+1's first write,
and the previous build reads only it. Exactly this goes later:

- **N+1** (after at least a week on `typed` everywhere): the mirror in `typedWrite` (the
  `INSERT INTO store_rows` and the `_processed`, `_removed`, `_deleted` rows it writes), and
  with it `move --back` (`moveBack`, `POST /api/admin/store/back`); its first write sets
  `rows_current = false`; `rowShape.writes` rises above what the build before N reads (main
  has since taken `reads: 2` for usual days, so N+1 writes at least 2 and reads what N writes); the export's `rows`
  part and the import read and write the typed tables (`ingest`), and `verify` compares the
  export instead of `store_rows`.
- **N+2**: the `rows` engine in `store.ts` (`rowsWrite`, `rowsRead`, its `catchUp`, `dbOver`,
  the `UseTyped` switch and the dispatch), `syncTyped` and the behind detection,
  `rowsDigest`, `moveToTyped`, `store_meta.engine`, `typed_seq` and `rows_current`, and, by a
  contracting migration, the tables `store_rows` and the column `store_changes.resources`
  (replaced by `keys`).

### Seen from outside

- **Paths, contract and wire format** do not change; the row shape stays 1.
- **Health** adds `engine`: the engine, `seq`, `typedSeq`, the gap (`behind`), and whether
  `store_rows` is still current (`rowsCurrent`); `current`, pending upgrades and writability mean what they meant.
- **Every command's line** adds the scopes it held, the lock wait (global and scopes), the wait
  for the head, the attempts and why one was run again (`version`, `scope`, `unique`,
  `deadlock`); a query's line adds the reader's kind and how many groups it saw; a statement
  over 250 ms writes a `warn` line with its first words and duration.
- **Previews and local folders** set up empty start on `typed`.

### Considered and rejected

- **Rewriting the handlers per aggregate on SQL**: 5,800 lines of rules to write twice, and the
  prototype would no longer run the API's rules. Later, per command, behind the same seam.
- **A column for every field**: see "What stays JSON".
- **Loading only a scope's rows per command now**: handlers scan whole tables; which rows each
  reads is not declared, and a missing row is a wrong answer, not an error.
- **`SERIALIZABLE` isolation**: the handlers read from memory, not from the transaction, so
  Postgres could not see the reads it would have to check.
- **A sequence for `seq`**, **a lock per championship** (a championship belongs to a group and
  is written with it), **row-level security** (architecture.md section 8 rejects it for clients;
  the API is the one door), **pgroll** and **Atlas** (as before).

### For the owner to confirm

1. Body-first tables: columns only where the database enforces something; the rest JSON.
2. The move in the database, with the export as the copy outside, instead of through a file.
3. Each instance still holds every row this release; per-scope loading is a later package that
   needs commands to declare what they read.
4. The field-level read rules listed under "Reading" stay with the screens for now.
5. The point of no return is N+1's first write; N+1 should not ship before a week on `typed`.
6. Scoped reads ship off (`READ_SCOPE`), until the nine screens listed under "Reading" read
   another way; turning them on before that blanks those screens.
7. A store set up empty (`backend.mjs setup` on a new preview or production database) starts on
   `typed`, with nothing to move.
8. The lock guess leaves people (`p:`) out, so one person's writes to two groups do not queue;
   a write that does change a person is caught by the check after the run and run again with
   that scope held.
9. `search` cuts its list before sorting it, so on either engine which matches it returns past
   its limit depends on load order. The fix is in `@repo/mocks` `queries.ts` (sort, then cut).
10. The Neon proof used a fresh database on a child branch of `dev` with the seed, not `dev`'s
    own data: the move of real data is first run on `dev` (`docs/operations.md`).

## Agents

The app may be used through a model (a Claude or ChatGPT connector, a chat of our own) instead of
its screens. An agent never has rights of its own: it acts as the person it was given a
credential for, with exactly that person's permissions, and what it does is logged as theirs,
through the agent channel.

- **Commands describe themselves.** `packages/domain/src/command-docs.ts` gives every command a
  description for a model (what it does, who may, what refuses it, which ids the caller makes) and
  its flags: `money`, `trust`, `destructive`, `undoneBy`. It is kept apart from `contract.ts` so the
  browser never loads it; `satisfies Record<CommandName, CommandDoc>` makes an entry mandatory.
  OpenAPI carries them as the description and `x-money`, `x-trust`, `x-destructive`,
  `x-needs-confirmation`, `x-undone-by`.
- **Named queries** (`packages/domain/src/queries.ts`, answered by `packages/mocks/src/queries.ts`
  over the stored rows): `whoAmI`, `groupOverview`, `groupPlayers`, `groupSessions`, `sessionDay`,
  `match`, `championship`, `playerProfile`, `groupMoney`, `groupTies`, `search`. Each answers as
  the caller: a group they are not in does not exist for them (`notFound`, never `forbidden`, so
  ids cannot be probed), money as `ledgerAccess` allows, ties only with `ties.view`. Minors: `search`
  finds them only for organizers of a shared group (or themselves); `groupPlayers`, `sessionDay`,
  `match` and `playerProfile` name them to any member or guest of their group, as the web app does.
  `match` and `championship` are public: without a session they read through the same whitelist
  as the visitor lists (`public-view.ts`, now in the domain). A championship match's id is
  therefore a capability: `match` answers it without a session and returns its `competitionId`,
  which opens the public championship. Accepted: everything it returns is inside the whitelist
  that championship's public page shows anyway. The queries' scoping is the design, not yet a
  boundary: the resource lists (`GET /api/v1/{resource}`) still answer every row to any signed-in
  caller unless the API runs with `READ_SCOPE=on` (package 7, "Typed store", "Reading"). REST:
  `POST /api/v1/queries/{name}` with `{ input }`, or `GET` with `?input=<json>`; the typed client
  is `createQueryClient` (apart from `createApiClient`, so the app does not load the schemas).
- **Dry run.** `POST /api/v1/commands/{name}?dryRun=1` runs the command under the same lock and
  rules against the rows as they are and stores nothing: no seq, no change, no log entry, the
  command id still unused. It answers `CommandPreview`: accepted or the refusal, and the effect
  (counts per resource, deletions and restores, ledger entries and every position that moves, in
  centavos, before and after). Money is shown as the caller's `ledgerAccess` allows: everyone's
  positions, or the pot's and their own, or their own only (the digest a confirmation signs stays
  over the whole effect). The prototype answers no dry run.
- **Confirmation** (`apps/api/src/confirm.ts`). A command flagged `money`, `trust` or
  `destructive` is applied through the agent channel only with the confirmation its dry run
  returned: `base64url([effectDigest, expiresAt])` and an HMAC-SHA256 over the actor, the command
  name, a SHA-256 of the whole body (keys sorted, so the command id too), the effect digest and the
  expiry. It is bound to the person (not the client), the command, the exact input and command id,
  and the effect that was shown, for five minutes. The server keeps nothing for it. Applying checks
  all of that, then under the write lock refuses an effect whose digest changed since the dry run
  (409: dry-run again). A command id already applied changes nothing and is answered as applied,
  like any retry, so a model whose answer was lost is not pushed to run it again under a new id.
  The digest covers counts and amounts, never ids or instants. The secret is
  `AGENT_CONFIRM_SECRET`, else derived from an `ADMIN_TOKEN` of 32 characters or more (every
  confirmation lets its holder test guesses of the key offline); otherwise such commands are
  refused. Some flags hold for some inputs only (`flaggedWhen` in `command-docs.ts`):
  `createSession` with a court cost of 0 and `saveTally` that takes nothing back need none.
  - **What a confirmation is not.** It proves that a dry run of exactly this command, input and
    effect happened for this person in the last five minutes. It is not the person's approval:
    the same model receives it and spends it in two consecutive calls, so text the agent reads
    (a nickname, a description, a note) can lead it to preview and run. The human step is the
    connector's own approval of a tool marked destructive (`run_command` is). OAuth for agents
    adds a person's yes per client, given once on our own page (`/conectar`), and the
    `sensitive` scope: without it a money, trust or destructive command is refused before any
    dry run, so a client the person allowed only `read` and `write` cannot be talked into one.
    It still does not add a yes per action: once `sensitive` is granted, the model previews and
    runs such a command on its own, as before. Elicitation (the server asking the person through
    the client before each one) stays open, not built.
  - **Who it binds.** The session cookie on `/api/v1/commands` is the web channel and needs no
    confirmation: the app's screens confirm what needs it. On `/api/mcp` a cookie still stands
    in for the person (a page of the app's own origin, or a local tool), and confirmations are
    required there as with a token. Over REST a bearer signs nobody in: agents' tokens are for
    `/api/mcp` only (their audience), so `/api/v1` answers a bearer as nobody.
- **Channel** (`apps/api/src/channel.ts`): `web`, `operator` or `agent` with the
  client's name, kept in `store_commands.channel` and `client`, on the request line (`channel`,
  `client`, `query`, `tool`, `dryRun`) and in `backend.mjs commands` and `find`. A 2026-07-28 MCP
  client names itself in every request; a 2025 client only in `initialize`, which a stateless
  server never keeps, so it is named by its User-Agent.
- **MCP endpoint** `/api/mcp` (`apps/api/src/mcp.ts`): Streamable HTTP, stateless (any
  instance answers any request), JSON responses, both protocol eras, built per request from the
  contract. Twenty-one tools, not one per command: a model chooses worse from 150 and pays for every
  definition on every turn. Each named query is a read-only tool; the commands a pelada day is run
  with (`create_session`, `answer_session`, `mark_presence`, `start_session_match`, `record_goal`,
  `finish_match`, none needing a confirmation; `create_session` sets no court cost, which is
  money) have their own; every other command goes through
  `find_commands` and `describe_command` (read-only; the latter gives the input's JSON Schema),
  `preview_command` (the dry run, read-only, returns the confirmation) and `run_command`
  (destructive hint, idempotent by `commandId`). Without a person only `match` and `championship`
  are offered. Refusals come back as `isError` with the contract's code, its message and a next
  step; an error thrown inside a tool is answered with the request's code and logged and kept as
  a failure. The Origin must be the app's own or absent. Requests are limited per minute in
  `store_limits` (shared by instances; `limit.ts`), on `/api/mcp` and on named queries and dry
  runs over REST: 120 for a person, 30 for an address (kept as a hash, taken as the host vouches
  for it: `x-real-ip` on Vercel; elsewhere every anonymous caller shares one count).
- **Identity.** On `/api/mcp`, `Authorization: Bearer` goes to `agentGrantOf`
  (`channel.ts`): the person behind an active OAuth access token, its client and its scopes. A
  bearer request never falls back to the cookie beside it. Without either, `/api/mcp` answers
  401 with the challenge below whenever sign-in is configured (it used to offer the two public
  tools to anyone; a connector only starts its sign-in on a real 401). Without sign-in
  configured, the anonymous public tools stay.
- **OAuth for agents** (`apps/api/src/oauth.ts`, `oauth-http.ts`; decided 2026-12-08). The API
  is an OAuth 2.1 authorization server for its own MCP endpoint, as the MCP authorization
  specification (2026-07-28) asks, with Better Auth's provider
  (`@better-auth/oauth-provider`, and `@better-auth/cimd`), pinned exactly; no token crypto of
  our own.
  - **Issuer and addresses.** The issuer is `AUTH_URL` + `/api/auth` (the web origin: sign-in
    and consent are its pages, its cookie is first-party there, and the person sees that address
    when they allow a connector). A connector's user types `<site>/api/mcp`. The API's own
    address works too when `API_PUBLIC_URL` is set: its `/api/mcp` is a second resource
    identifier, sends the person to the same pages, and gets tokens for that address only.
    Metadata: `/.well-known/oauth-protected-resource/api/mcp` (RFC 9728) and
    `/.well-known/oauth-authorization-server/api/auth` (RFC 8414), on both origins (the web app
    passes `/.well-known/*` on); the bare paths answer too, for older clients.
  - **Discovery.** `/api/mcp` without a good token answers 401 with
    `WWW-Authenticate: Bearer resource_metadata="...", scope="read write"`; a token that lacks a
    scope a call needs gets 403 `insufficient_scope` naming the scopes to ask for (step-up):
    what the grant has, what the call lacks, and `offline_access` when the grant had it, so a
    client asking for exactly those keeps its refresh token.
  - **Clients.** A Client ID Metadata Document (an `https` URL as `client_id`; what the
    specification prefers and what Claude and ChatGPT try first), fetched by the provider with
    private addresses refused and no redirect followed; or dynamic registration (RFC 7591,
    deprecated by the specification, kept for older clients). PKCE (S256) is required of both.
    A metadata document's client is public; a registered one is public only when it asks for
    `token_endpoint_auth_method: none`, else the provider issues it a secret and it
    authenticates with `client_secret_basic` (the default of RFC 7591), PKCE still required.
    New clients are bounded: 30 registrations an hour per address (`store_limits`); 20 unknown
    metadata documents an hour per address of the browser that brings them (a request with no
    address is not counted), and 50 clients made in a day from one host's documents (counted
    from the client rows, which only a valid document on that host creates, so nobody else
    can spend a real connector's budget). Fetching again for a known client is not counted. Nothing counts everyone together as a limit (anyone could spend it and shut every
    connector out): the hour's total of registrations is logged instead, one `warn` line
    `oauth.registrations` each time it passes a multiple of 600 (docs/operations.md).
  - **Sweep.** A client of either kind that nobody consented to and that holds no token is
    deleted a day after it was made; access and refresh tokens a day after they expire (a
    rotated or revoked refresh token is kept until then, so its replay still revokes the
    family). At most 1000 rows a table a run, at most once a minute across every instance (the
    first OAuth request of a minute, counted in `store_limits`), run on registration,
    authorize and the token endpoint, whatever the registrations do. There is no worker yet:
    when there is one, this is its job (every few minutes) and the call on requests goes.
    A failure is an `error` line `oauth.sweep` and never fails the request.
  - **Tokens.** Opaque, stored hashed (`auth_oauth_access_token`, `auth_oauth_refresh_token`),
    prefixed `ag_at_` and `ag_rt_` for secret scanners; access for an hour; checked on every call
    by hash, so revoking is immediate. A token must name this API's MCP endpoint as its audience
    (RFC 8707 `resource`). An authorize request without `resource` is refused at once (400
    `invalid_target`), so no token naming nothing is issued and a client cannot loop through
    sign-in; a token for the other address is 401 `invalid_token`. Refresh tokens rotate; a rotated one used
    again revokes the family. Only `offline_access` gets a refresh token. A token is tied to
    the browser session it was given from: when that session ends (signing out at `/sair`, or
    "Encerrar" in the device list, which deletes the session itself and so ends the tokens
    first: `endAgentTokens` in `account.ts`), its access tokens end with it. Without
    `offline_access` that is the end of the grant's use until the person is back. With it, the
    refresh token outlives the session and the client keeps working until the person
    disconnects it, or 30 days without use. A player moving to another account (`--rebind`)
    takes every grant of the account it left with it.
  - **Scopes**, from `command-docs.ts`'s flags: `read` (named queries, `find_commands`,
    `describe_command`, `preview_command` of a plain command), `write` (commands that need no
    confirmation, and the pelada-day tools), `sensitive` (commands flagged money, trust or
    destructive, still each behind its dry-run confirmation; `preview_command` of one needs it
    too, so no confirmation is ever handed to a client that may not spend it). `offline_access`:
    a refresh token. Enforced twice: by the tool before it runs (403 `insufficient_scope`, or a
    tool error naming the missing scope) and inside `applyCommand` by the command's flags. A
    connector first asks for `read write`; `sensitive` comes by step-up when a call needs it,
    and the person sees it as its own switch, with a warning. Asked for in a first request it
    starts off; asked for in a step-up (the account already allowed this client, and the
    client now asks for more; the page cannot know why, though a step-up challenge is the
    usual cause) everything asked starts on, with a line saying the assistant already
    connected now asks for more and that what it asked is on, so Allow grants what was asked
    and the call is not challenged again. The person can still turn each off. The owner's to
    confirm (Status).
  - **Who may grant.** A signed-in person with a player who is not a minor. No agent grants for
    a teen account (`ageBand: 'teen'`): refused at consent and again on every token check, so a
    grant made before an account became a minor's stops too. Guests may grant; the agent then
    has exactly their role's permissions. Both are the owner's to confirm (Status).
  - **Consent** at `/conectar` (web, real build only): who asks (the client's name, and the
    host that vouches for it when its id is a metadata document's address; "not verified"
    otherwise), where the person goes back to (only a registered redirect), what it may do, and
    which account. The answer is a `POST` from that page only (Origin checked like
    `account.ts`), bound to the signed-in person and to the provider's signed copy of the
    request. Not signed in: `/conectar/entrar` keeps the request in a cookie of its own and
    sends the person through `/entrar`, then back to authorize. `/conectar` and the `/entrar`
    pages answer `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY`
    (route `headers`, `noFraming`): never framed by another site. Not reachable today (the
    cookie is `SameSite=Lax`, so a framed page is signed out); defence in depth.
  - **Taking it back.** `/entrar` lists the connected assistants; "Desconectar" deletes the
    consent and every token the client holds for that account. The client can also revoke its
    own tokens (RFC 7009).
  - **The web app passes on** `/.well-known/oauth-protected-resource*` and
    `/.well-known/oauth-authorization-server*` only, and only when it has an API; anything else
    there is a 404, as before (the prototype included).
  - **Shut.** The provider's OpenID Connect parts (`openid`, `userinfo`, `id_token`,
    end-session), introspection, and its client and consent management endpoints are disabled
    (`unusedOauthPaths`); nothing here needs them.
  - **Logged.** The command log keeps channel `agent` and the client as the person saw it named
    (its name and host); request lines never carry a token, a code or a verifier.

## Work packages

Each is one session on its own short-lived branch, cut from the branch named in its brief, ending
in `pnpm check` green and a note in "Status" below. Models: Fable 5.2 (medium) where a wrong design
is expensive, Opus 5.5 (medium) elsewhere. One session runs at a time.

1. **Core wiring and verification** (Fable). Client side of the real API: fetch wrapper (client id,
   public championship header, change cursor), polling `subscribe`, retry with one command id,
   viewer from the cookie, `/app` guard, `/entrar` page. PGlite adapter for local development.
   Verified end to end on a production build with two browser sessions and a visitor.
2. **Observability** (Opus). One structured event per request and per command; request and trace
   ids returned to the client and shown with a failure; error and performance reporting from the
   browser and the server; a health endpoint; an operator's view of the command log.
3. **Migrations, environments, CI and previews** (Fable: a mistake here loses data). Everything in
   "Migrations and rollback" above: the Drizzle schema and first migration, the one migrator, the
   row-shape guard and the epoch in the store, Squawk, the rehearsal and the production job in
   GitHub Actions, a Neon branch per preview on seed data, `/api/health` reporting the migration,
   the export completed (uploads, sessions) and scheduled; `.env.example`; the `postgres` driver
   proven on a Neon branch that is never `production`; `docs/operations.md` (deploy, roll back,
   restore, export).
4. **Custom addresses and link previews** (Opus). `slug` on a championship and on a pelada
   (contract, handlers, wrappers, settings UI, messages); `/c/{slug}`; the championship's name and
   dates in the page's `og:` tags, rendered on the server; then a generated share image.
5. **Agent access** (Fable). Descriptions on commands; named queries in the contract (server
   projections that also serve public pages); `dryRun` for commands; who-acts-through-what in the
   command log; an MCP endpoint generated from the contract; scopes and confirmation for money.
6. **Real sign-in** (Fable). Better Auth in the same Postgres: sessions, link sign-in, guests that
   claim, OAuth for agents; replaces `session.ts` behind `actorOf`. The owner's decision
   (2026-12-07): "lets use e-mail link and Google (extensible to other providers) as well"; no
   phone code.
7. **Typed store** (Fable, later). Tables per aggregate, constraints, per-scope locks, scoped
   reads; data moved through the export.
8. **The API as its own app** (Fable). The server moves out of `apps/web` into `apps/api` (see
   "The backend as its own app"). Before package 7, as the only session writing server code while
   it runs. The owner decided on 2026-12-07 that packages 5 and 6 are not merged into `main` until
   this is done: package 8 is built on a branch that holds both, and the three reach `main` together.

## Rules for sessions

- Read `AGENTS.md` first; it binds. No tests are run or written. Finish with `pnpm check`.
- One heavy job at a time: never run two builds, never leave `pnpm dev` or a server running, no
  Docker. Check memory before a production build (`vite build` takes about 2 GB).
- Server code lives in `apps/api` and nowhere else; `apps/web` reaches it only over HTTP
  (`lib/api-link`). After a build, nothing in `apps/web/.output` may contain
  `pg_advisory_xact_lock`, `store_rows` or Better Auth's server. A new path the web app passes
  on needs nothing (`/api/*` is all forwarded); a new page path that must reach the API is one
  more route file calling `forward`.
- The API only adds between releases (the version-skew rule, "The backend as its own app").
- The prototype (`pnpm dev`, `pnpm check`, `VITE_PROTOTYPE` unset) needs no API process; keep it so.
- Secrets never enter the repository or the chat: they live in `.env.local` at the root of the
  main checkout (ignored; where Neon's CLI writes them) and in the deployment's settings. A
  session in a worktree reads that file by path and never prints it. `.env.example` names every
  variable.
- A contract change follows rule 2 of "Migrations and rollback": a new field is optional or has a
  default, and the release that knows a field ships before the release that writes it.
- Neon: work on a child branch. `production` is migrated or changed only on the owner's word.
- New text goes in `@repo/i18n`; new screens in `apps/web/src/lib/screens.ts`; a contract change is
  followed by `pnpm --filter @repo/api-client generate`.
- Update "Status" here, and `docs/roadmap.md`, in the same commit as the work.

## Configuration

| Variable | Where | Meaning |
| --- | --- | --- |
| `VITE_PROTOTYPE` | web build | `0` = talk to the real API. Unset = prototype in the browser. |
| `API_URL` | web server | The API's address (`http://localhost:3001` locally). Unset = `/api/*`, `/sair`, `/entrar/pronto` and the public pages' data answer 503. A preview's build writes it into its function (`vite.config.ts`). |
| `FORWARD_SECRET` | web server and API, the same value | Proves the web app's server to the API, which then believes the visitor's address it sends. At least 32 random characters, one per environment. Unset on either side = every caller through the web app shares one per-address limit. |
| `API_BYPASS_SECRET` | web server, previews | The API project's "Protection Bypass for Automation", so a web preview reaches its API preview. |
| `PORT` | API (Node entry) | The port of `node dist/node.mjs`. Unset = 3001. |
| `DATABASE_URL` | API | Postgres (pooled endpoint), or `pglite://./.data/pglite` for a local folder. Unset = the API answers 503; there is no fallback. |
| `DATABASE_URL_UNPOOLED` | migrator | The same database without the pooler: migrations need session locks and `SET`, which the pooler does not keep. Never used to serve requests. |
| `ADMIN_TOKEN` | API, operator's scripts | Bearer token of `/api/admin/*`. Unset = those paths answer 503. At least 32 characters: a shorter one is not used to sign agents' confirmations. |
| `AGENT_CONFIRM_SECRET` | API | Signs agents' confirmations ("Agents"). Unset = derived from `ADMIN_TOKEN` when that has 32 characters or more; otherwise confirmations are refused. Changing it voids the confirmations in flight (five minutes). |
| `READ_SCOPE` | API | `on` scopes lists, files and the change feed to what the person may see ("Typed store", "Reading"). Unset = every row to any signed-in person, as before package 7. Off until the screens listed there read another way. |
| `STORE_GUARD_TIMEOUT_MS` | API | How long a request waits for an instance's cache before answering 503 `unavailable` (`store.guardTimeout`). Unset = 15000. Time spent waiting for long work (a cold load, a sync, a move) does not count. |
| `SEED_ALLOWED` | API | `1` lets `backend.mjs seed` fill an empty store with the sample data. Previews and local only, never production. |
| `AUTH_SECRET` | API | Signs sessions, hashes link secrets and addresses' counters. At least 32 random characters, one per environment. Unset = no way in is offered or accepted (`/api/auth/*` answers 503 `noSignIn`). |
| `AUTH_URL` | API | The web app's public origin (`https://...`), never the API's own: emailed links and providers' return addresses are built on it, it is the OAuth issuer for agents (`AUTH_URL/api/auth`), its pages may write to `/api/auth`, `/api/account` and `/api/mcp`, and an `https` one makes the cookies `Secure` with the `__Secure-` prefix. Required: unset = no way in. A preview's API is given its web preview's alias (`preview.yml`). |
| `API_PUBLIC_URL` | API | The API's own public origin, when connectors may be given it directly (`https://api.example.com`). Set = its `/api/mcp` is a second address tokens may be issued for ("Agents", OAuth). Unset = connectors use `AUTH_URL`'s `/api/mcp` only. |
| `AUTH_TRUSTED_ORIGINS` | API | More origins, comma-separated, whose pages may write to `/api/auth` and `/api/account`. `AUTH_URL`'s origin is always trusted. |
| `AUTH_EMAILS_PER_HOUR`, `AUTH_EMAILS_PER_DAY` | API | The most sign-in emails the deployment sends in an hour and in a day, to every address together: `500` and `2000` unless set. Past it every ask gets the same answer as before and nothing is sent; a `warn` line `auth.emailCap` says so. Each address alone: 1 a minute, 5 an hour, 10 a day. |
| `AUTH_COOKIE_DOMAIN` | API | A domain to share the session cookie across subdomains. Unset = the cookie stays on the host that set it. |
| `RESEND_API_KEY`, `EMAIL_FROM` | API | Resend, for sign-in emails; `EMAIL_FROM` on a domain verified there. Either unset = the email way in is hidden and refused (503 `noEmail`), except in a development build of the API (`build:development`), which writes the link to its log. |
| `RESEND_API_URL` | API | Another address for Resend's API, for a rehearsal against a stand-in. Ignored when `VERCEL_ENV=production`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | API | Both set = the Google button. Its return address is `$AUTH_URL/api/auth/callback/google`. |
| `OIDC_ID`, `OIDC_NAME`, `OIDC_DISCOVERY_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | API | All set = one more provider, any OpenID Connect one, named `OIDC_NAME`; return address `$AUTH_URL/api/auth/callback/$OIDC_ID`. A second one is a second entry in `declaredProviders()`. |
| `OIDC_LINK_DOMAINS` | API | Email domains, comma-separated (`example.com`), for which the OpenID Connect provider may join an account that already exists with the same verified address. Unset = it only makes new accounts: an address that already has one is refused (`/entrar?erro=conta`). Google always joins. |
| `MIGRATE_LOCK_TIMEOUT`, `MIGRATE_STATEMENT_TIMEOUT`, `MIGRATE_LOCK_WAIT` | migrator | `5s`, `60s`, and `600` seconds waiting for another migrator, unless set. |
| `MIGRATE_REDACT` | migrator | `1` leaves a failure's text out of its lines and keeps the SQLSTATE: set by the rehearsal. |
| `SHAPE_BASE` | `pnpm db:check` | The git ref whose `rowShape` this checkout is compared with. Unset = `origin/main`. |
| `APP_URL` | operator's scripts | The deployment `backend.mjs` and `migrate.mjs upgrade` talk to: the API's address, or the web app's, which passes `/api` on. |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | operator's scripts | Lets them reach a deployment behind Vercel's protection (a preview, a release not yet promoted). |
| `VITE_SITE_URL` | web build | The site's origin, for absolute links in previews. |
| `VERCEL_GIT_COMMIT_SHA`, `VERCEL_DEPLOYMENT_ID`, `VERCEL_REGION`, `VERCEL_ENV`, `VERCEL` | builds and the API, set by Vercel | Read into every log line and `/api/health` (`docs/operations.md`); `VERCEL=1` lets `caller.ts` believe Vercel's `x-real-ip`. Off Vercel the commit comes from `git`. |

`.env.example` at the root names every one, with the secrets and variables GitHub Actions needs.
Neither is set by hand: the web build compiles in `VITE_BUILD_COMMIT` (`vite.config.ts`), and
the API's build compiles in `__BUILD__` (commit, expected migrations, development or not;
`apps/api/scripts/build.mjs`, read only in `apps/api/src/build.ts`). The web project holds no
database address, `ADMIN_TOKEN` or `AUTH_SECRET`.

## Status

- 2026-12-07: server core written (`sql`, `schema`, `store`, `session`, `public-view`, `http`,
  `admin`, the three routes, `lib/data/wire.ts`), **not yet run**. Client still talks only to the
  prototype. Next: package 1.
- 2026-12-07: **package 1 done.** A build with `VITE_PROTOTYPE=0` runs on the real API end to end;
  the default build is still the prototype.
  - Client (`apps/web/src/lib/data`): `real-api.ts` (the fetch with the client id, the visitor's
    championship header, the change cursor, and what a 401 does), `signals.ts` polls the change
    feed (1.5 s signed in, 5 s a visitor, not while hidden), `send.ts` retries a lost answer under
    one command id, `persona.ts` reads the viewer from the cookie. `/app` sends someone signed out
    to `/entrar`; `/sair` clears the session.
  - Local database: `DATABASE_URL=pglite://<folder>` opens PGlite, a development dependency loaded
    at run time from `node_modules` and kept out of the server bundle. Nothing else selects it.
  - Operator: `apps/web/scripts/backend.mjs` (`setup`, `person`, `people`, `link`, `export`).
  - Fixed in the core: it did not pass `pnpm check` as received (lint errors in `http`,
    `public-view`, `sql` and `store`, two type errors in `store.ts`); the API answers 503 before anything else when there is no store (a request
    without a session used to get 401 first); the change feed no longer hides the operator's
    changes from a caller that sends no client id.
  - Verified on a production build with PGlite: first run on an empty database (venue, group),
    a second person invited as admin by real commands, a championship created, a game started,
    scored and finished in the browser; a second client told of each change by the feed and the
    writer not (no list is read again after an optimistic command); a visitor reads one
    championship and nothing else, and writes nothing; a repeated command id and a refused
    command store nothing; a killed server loses nothing; `export` returns every row.
  - Also seen: the default build still runs as the prototype (production build and dev server),
    and a command answered 500 once is sent again under the same id and lands once.
  - **Not exercised**: uploads; the pause of polling while the tab is hidden; the visitor's
    "every other list is empty" was sampled on nine lists, not all thirty-two.
  - **Open**: the `postgres` driver path has never run (no Neon URL yet). `export` leaves out
    uploaded bytes (`store_files`) and sessions. `/dev` and `/i/...` still exist in a real build
    (the app no longer links to them). The server ignores `?w=` on a photo and sends it whole.
    A visitor's `players` include whoever the championship's rows
    name, organizers who recorded events among them (names only). `/sair` forgets the session in
    the browser but the sign-in link stays good until real sign-in replaces it. Next: package 2.
- 2026-12-07: **package 2 done** (observability). How to use it: `docs/operations.md`.
  - Server: `observe.ts` wraps `/api/v1/*`, `/api/admin/*`, `/api/health`, `/entrar/{token}` and
    `/sair`: a context in `AsyncLocalStorage` (`context.ts`; request id from a sane `x-request-id`,
    trace id from `traceparent`), one wide JSON line per request on stdout (route as a pattern,
    actor, client, command, outcome, seq, rows, db time and count, lock wait, deployment), and
    `x-request-id` plus `server-timing` on every answer. `sql.ts` times every statement,
    `store.ts` the lock wait, rows and seq. Refused commands and uploads, 5xx and unknown sign-in
    links go to `store_events` (30 days, pruned hourly per instance), with `request_id` and
    `duration_ms` added to `store_commands`. `GET /api/health`. `admin.ts` and `backend.mjs`:
    `commands`, `events`, `find <code>` with time (`--around 20:10`), person, command, request
    and kind filters, `--json`.
  - Client (real build only): `apiFetch` sends a request id per request; `ApiRequestError`
    carries the id back (also for a fetch that never got an answer); the failure notice shows
    "Código" and its first 8 characters. `lib/telemetry`: a listener stub in the first script,
    and a reporter loaded when idle that batches errors (uncaught, rejections, error boundaries)
    and one web-vitals event per page to `POST /api/v1/telemetry` (bounded and rate-limited).
  - Verified on a production build with PGlite: a refusal made in the UI (an invite by a person
    code that changed meanwhile) showed "Código b3630255"; `find b3630255` returned the request,
    command, command id, actor (by name), 404 `notFound` and its message. Applied commands listed
    with request id and duration; their stdout lines carry every field and no name, token, body
    or connection string. Errors thrown and rejected in the browser console arrived as
    `client.error` with route `/app/grupo/$groupId/jogadores/` and the build commit; vitals
    arrived on navigation. The telemetry endpoint answered 429 past 30 reports per client and 400
    to a malformed batch. `/api/health` 200 with seq; 503 `unconfigured` with `DATABASE_URL` unset
    (and `unreachable` before `setup`). `.output/public` has neither `pg_advisory_xact_lock` nor
    `store_rows`. First script (gzip, root preloads): prototype 237,743 -> 238,004 B (+261),
    real 237,794 -> 238,248 B (+454). The default build still runs on the mock service worker and
    never loads the reporter. `pnpm check` green.
    A real 500 (a table renamed away under a running server) answered `{failed:true}` with its
    request id; `find` returned it as `error` with the Postgres message and stack, and its line
    reported no `changeSeq` (the write rolled back; fixed in the second commit, it used to). A
    sign-in link that is not one was kept as `refused` `unknownLink` on `/entrar/{token}`, the
    token nowhere in the row or the log. With dummy `VERCEL_DEPLOYMENT_ID`, `VERCEL_REGION` and
    `VERCEL_ENV` they appeared in the lines and in `/api/health`, whose 200 carries
    `cache-control: public, max-age=5, s-maxage=5`. A request id sent by the caller is kept.
  - **Not exercised**: the `postgres` driver path (the context reaches its transactions through
    `AsyncLocalStorage.bind`); an error-boundary report (same path as the console errors);
    `sendBeacon` on closing a tab (vitals were seen sent on navigation); the notice with its code
    at 360, 768 and 1920 wide (seen only at the pane's width, about 1024).
  - **Open**: run `setup` once on any existing database before deploying this (new columns in
    `store_commands`; package 3 turns this into migrations). The client rate limit trusts the
    client id the browser sends; the per-everyone and per-instance caps bound a flood. A command
    that timed out on the client (20 s) shows no code. Next: package 3.
- 2026-12-07: packages 1 and 2 are merged into `main` (`pnpm check` green on each merge), not
  pushed. "Migrations and rollback" added to this plan and folded into package 3, which now runs
  before package 4 so that the first contract change (`slug`) lands under its rules.
- 2026-12-07: **package 3 done** (migrations, the store's own safety, the driver on Neon, CI
  files). How to operate it: `docs/operations.md`. Branch `claude/objective-dirac-d532a1`, not
  pushed.
  - Built: Drizzle Kit and ORM `1.0.0-rc.6`; `schema.ts` as Drizzle declarations; two migrations
    (`first_store`, exactly the old `createTables`; `epoch_shape_upgrades`); `migrate.mjs`;
    `migrations.ts` (behind and ahead), `upgrades.ts`, `transfer.ts` (export and import); in
    `store.ts` the row-shape guard, the epoch, `runUpgrades`, `replay`, `changeEpoch`; health
    with `current`, `ahead`, `behind`; `backend.mjs health`, `seed`, `export`, `import`,
    `upgrades`, `replay`, `epoch`; the five workflows, `.squawk.toml`, `.env.example`.
  - **A real bug found by the first run on Neon**: `json_to_recordset($1::json)` works on PGlite
    and fails on the `postgres` driver, which JSON-encodes a parameter cast to `json` (the
    database then sees a JSON string, "cannot call json_to_recordset on a scalar"). Every command
    would have failed in production. A JSON parameter now goes as `($1::text)::json`.
  - Seen on PGlite: old `createTables` and migration 1 give the same catalog (87 entries, no
    difference); migrate twice (2 files, then 0); the main flow; export, import, export again
    identical; a failing migration and a no-transaction file.
  - Seen on Neon (branch `dev`, through the `postgres` driver, a production build with
    `VITE_PROTOTYPE=0`): migrate; health `current`; `setup`; the seed (1347 rows); a person made
    by the operator; a venue, a group, a championship with six games whose ids the server made,
    players placed, a game started, three goals, finished. Another client's feed named
    `matches`, `matchEvents`, `competitions`, `competitionLog`; the writer's named nothing; the
    feed carries the epoch. A repeated command id landed once; a refused command (404) stored
    nothing and `find <code>` returned it. A row upgrade ran once through `migrate.mjs upgrade`
    (one row, a `seq`, `players` in the feed), the second run did nothing, and without a token
    it is skipped. The request lines carry `dbMs`, `dbQueries`, `lockWaitMs`, the actor and
    `changeSeq`: the request context reaches the driver's transactions. No connection string or
    token in any log.
  - Seen on Neon, on a second short-lived branch (deleted): a photo uploaded; export (1389 rows,
    13 commands, 3 sessions, 1 file) imported into the empty branch and exported again: the
    same 1408 records; the same session cookie and the photo work there; a second import 409.
    A store one row shape ahead of the build: write 503 `outdated`, read 200, health
    `rows.writable: false`. A migration failing at its second statement: exit 1, the table of
    its first statement absent, nothing recorded. `CONCURRENTLY` in a transactional file refused
    before running; the same in a marked file applied. A database with migrations the build
    does not know: health 200 `ahead`, a command 204. A migration record removed: a new
    instance answers 503 `behind` on health, the API and admin; put back, the same instance
    serves within 2.5 s; and migrating under a warm `behind` instance brings it to `current`.
  - Seen on Neon, two migrators at once: the first applied three files (one sleeping 4 s), the
    second printed `migrate.waiting` and then applied 0. With `MIGRATE_LOCK_WAIT=1` the second
    exits 1 naming the lock and the first is unharmed. `MIGRATE_STATEMENT_TIMEOUT=1s` cancels a
    slow file and leaves nothing.
  - Seen on Neon, restore: `dev` restored to a moment before a "bad" command with a server warm;
    the kept branch given a compute and exported; `replay --after <seq> --skip <bad>` applied
    the six commands that should stand with the ids they had the first time (the games' ids
    identical), a second replay changed nothing; before `epoch` the warm instance still showed
    the bad goal and not a new one; after it, the right state, writes working, no error logged,
    and a feed asked from the old cursor carries the new epoch.
  - `.output/public` has neither `pg_advisory_xact_lock` nor `store_rows`. First script (gzip,
    root preloads, 23 files, four builds with only `signals.ts` differing, which gained the
    epoch check): prototype 229,355 -> 229,345 B, real 229,611 -> 229,607 B. It did not grow.
    (Package 2's figures above were taken with another script and are not comparable.)
  - **Not exercised**: Squawk (the download was refused on this machine); every workflow, and so
    the Vercel CLI flow (build, deploy without the address, promote, roll back), the rehearsal,
    the schema diff comment, the preview and its seed, the scheduled export; an older *build*
    against a newer database (`ahead` was produced by adding migrations the build does not know,
    not by building package 2); the browser's reaction to a new epoch (the server side was
    seen); `production`, which was never touched and has no tables.
  - **Open, for the owner**: the switch-over steps in `docs/operations.md` (secrets, turning
    off Vercel's deploy of `main`, the `preview` branch, the Launch plan, a bucket for the
    export). `/api/health` says `current` where it said `ok`: point any check at the status
    code. A replay brings back commands only, not operator changes, sessions or uploads made
    after the moment. Each restore keeps one branch for good. `dev` was deleted and made again
    from `production` at the end (its restore parents could not be deleted otherwise) and
    migrated; it holds no data. Next: package 4.
- 2026-12-07: **package 3, after its review** (one data-corruption path and six smaller defects).
  - Changed: (1) the stale-cache path after a restore is closed three ways, as "The store must
    notice a restore" now says: `catchUp` checks the timeline by the instant of the write it
    last read; `replay` is refused (script and server, `409 sameEpoch`) while the store has
    the lost timeline's epoch; the restore steps change the epoch straight after the restore
    and again at the end. (2) A replayed command that asks for another number of ids than the
    log has throws inside its transaction (`409 idMismatch`), stores nothing, and the replay
    stops. (3) The rehearsal posts a summary only (`migrate-summary.mjs`, and
    `MIGRATE_REDACT=1` leaves error text out of the migrator's own lines); every workflow gives
    its secrets to the steps that use them. (4) `pnpm db:check` also runs
    `shape-check.mjs`. (5) An import marks the store (`store_meta.importing`, a third
    migration, `import_marker`), takes the write lock for every piece, holds every other write
    off with 503 `importing` until it finishes, resumes when the same file is run again, and
    can be given up with `import --abandon`; health shows `importing`. (6) After a
    no-transaction file the migrator fails on invalid indexes, and checks the lock's
    connection before each statement. (7) The release job takes its base from the commit
    production reports.
  - Seen on Neon `dev`, the case from the review: a warm instance read the whole lost timeline
    (`seq` 11); `dev` restored to `seq` 4, epoch unchanged. `replay` exited 1 ("still has the
    epoch of the export") and the server answered 409 `sameEpoch`, nothing stored. Eight
    ordinary writes through a second instance took the head to 12, past what the warm one had
    read, epoch still the old one. The warm instance's first request since before the restore
    was the lost "bad" command sent again under its own command id: 404 `notFound` (the game
    does not exist in the restored store), where the lost timeline's memory would have answered
    204 "already applied". It then wrote; both instances list the same players, no row of the
    lost timeline came back, the bad goal is not shown. After `epoch`: the championship's
    command sent with 0 and with 2 ids where the log has 1: 409 `idMismatch` both times, head
    unchanged, no championship. Then the replay (6 applied, the bad one skipped; a second run
    all "unchanged"), `epoch` again: the games have the ids they had, the warm instance shows
    the good goal only, a feed from the old cursor carries a third epoch, and the warm
    instance logged no error.
  - Seen on Neon (a short-lived branch under `dev`, deleted): a unique index built
    concurrently over duplicates fails at statement 1 with SQLSTATE 23505; `status` lists the
    invalid index; a second run fails with "Invalid indexes are left" and records nothing;
    after `DROP INDEX CONCURRENTLY` and the duplicates removed it applies. With
    `MIGRATE_REDACT=1` the failure line has the code and not the text.
  - Seen on PGlite: an import begun and left after one piece: a write answers 503 `importing`,
    health `importing: true`, `writable: false`; a piece under another import's name 409; the
    same file run again finishes, and writes work. With another import under way the file is
    refused; `import --abandon` empties it; the import then runs and an export of the result
    has the same records. `shape-check` fails `{2,2}` over a base of `{1,1}`, passes `{2,1}`,
    and fails a base that cannot be read.
  - **Not exercised**: the workflows, still (the new steps included: the base taken from
    `/api/health`, the summary comment); `shape-check` in CI's checkout; a real handler whose
    id count changed between two builds (the mismatch was produced by sending a shortened and
    a lengthened list); an import that crashed in the middle of a piece (pieces are single
    transactions; it was stopped between pieces).
  - **Open, about secrets in the release build**: the workflows give their own secrets only to
    the steps that use them, and the Build steps get none. But `vercel build` reads what
    `vercel pull` wrote, the project's variables as Vercel lets them be read back; whether
    that includes `DATABASE_URL` and `ADMIN_TOKEN` depends on their being marked Sensitive in
    Vercel (switch-over step 4 now says so). Unverified: neither command has run. Also
    untested: `vercel build` without `--token` after a `pull`.
  - **Open**: between a restore and the first `epoch`, open pages still show the lost timeline
    (servers no longer act on it); that window is the operator's to keep short. The summary
    hides a failed rehearsal's error text by design: to read it, run the migrator against a
    branch one may read. `dev` was again deleted and made from `production`, migrated (three
    migrations), empty.
- 2026-12-07: **package 4 done** (custom addresses and link previews), on its own branch, not
  merged.
  - Contract: optional `slug` on `Competition` and on `Session` (a pelada is one day), set by
    `setCompetitionAddress` and `setSessionAddress` (`null` removes it), whoever may edit the
    settings. Rules in `@repo/domain` (`address.ts`, `slugProblem`): 3 to 40 lowercase letters,
    digits and single hyphens; not a reserved word (the app's first path segments and common
    words); never shaped like an id or equal to any id in the store; unique across championships
    and peladas, deleted ones included. Shape, reserved and id-shaped answer 400 `invalid`, taken
    409 `conflict`. Creating a championship, a pelada or a season refuses an id that is already
    someone's address; a new season does not inherit the address. No new table.
  - Addresses: `/c/{id}` and `/c/{slug}`, the id looked up first (`public-view` `competitionAt`,
    same whitelist; the slug is removed from the visitor's rows before the id scan). `/p/{id}` or
    `/p/{slug}` for a pelada: on the server a member with a session gets 307 to
    `/app/pelada/{id}`; anyone else a page with its name and the brand, `noindex`, and in the
    browser `/entrar`. The id address always works. (The first version freed an old address at
    once; the review below replaced that.)
  - UI: "Link do campeonato" in the championship's rules and "Link da pelada" in the pelada's
    settings: the address, a copy button, and a sheet to choose it (typed text made into an
    address as you type, the problem shown before saving, confirmed first, failures as a toast).
  - Previews: `pageHead` takes `shared` (title, description, path, image) for `og:`, Twitter and
    the canonical link, all absolute from `VITE_SITE_URL`; the canonical uses the slug. The route
    loaders reach `lib/server/preview.ts` only behind `import.meta.env.SSR` and the real build, so
    the browser bundle drops them. The picture: `/og/c/{id}/{version}.png`, 1200x630, celebration
    register, drawn by satori and `@resvg/resvg-wasm` (no native binary), fonts and wasm inlined
    into the server by `vite/server-bytes.ts` (`?bytes`, refused in the client build). The version
    is a hash of what is drawn; another version answers 302 to the current one; the picture is
    `immutable` for a year and kept in memory (64 per instance). Every other page keeps `/og.png`.
  - Verified on a production build with `VITE_PROTOTYPE=0` and PGlite: an address set in the UI
    and opened signed out (the table rendered); its HTML carries title, description (dates,
    venue, tagline), `og:url`, `og:image` with width, height and alt, `twitter:card
    summary_large_image` and the canonical. The picture 200 `image/png`, 1200x630, 44 kB (50 kB
    with a 58-character name), about 1.1 s cold and 7 ms after; changing the dates changed its
    version and the old one answered 302. After changing the address the old one answered the
    generic head and "Campeonato não encontrado", and the visitor API under it returned no rows;
    under the new one 1 championship, 6 matches, 1 venue (no contact, staff or rates), and 0
    players, groups, memberships and sessions. Refused by command: `admin` and `entrar`
    (reserved), an id (id-shaped), `Copa-X` and `ab` (shape), a pelada address equal to a
    championship's (taken), a championship's id as a pelada address (id-shaped); the sheet showed
    the same before saving. Pelada: set in the UI; a link fetch got its name, `/og.png` and
    `noindex` with no id in the HTML; a member was sent to the pelada by address and by id;
    signed out in the browser went to `/entrar`. `.output/public` has neither
    `pg_advisory_xact_lock` nor `store_rows`, nor satori or resvg. First script (gzip, root
    preloads): real 229,216 -> 229,601 B (+385), prototype 228,955 -> 229,289 B (+334). Prototype
    build: the address set in the rules, `/c/{slug}` loaded, `/p/session-next` opened the pelada,
    and its pages keep the generic preview. The championship's setting seen at 360, 768, 1280 and
    1920 (the host part of the link shows only where its card is wide); the pelada's, inside its
    settings sheet, at 360 (a bottom sheet over a bottom sheet) and 1280, an address saved there.
    `pnpm check` green; the changed files pass Prettier.
  - **Review fixes** (same day, from the review of this package):
    - An address once used belongs to its championship or pelada for good: the ones it leaves are
      kept on the row as `formerSlugs` (optional), taken for everyone else (also as a new id),
      and lead to it (`rowAt`, `readdressed` in `address.ts`). Removing an address keeps it the
      same way; the same row may take one back. `/c/{old}` answers 307 to the address it has now
      or to `/c/{id}` (not 301: it may take the old one back); `/p/{old}` sends a member into the
      pelada and a stranger to `/p/{current}`, or, with no current address, to the generic page
      (never to `/p/{id}`: a stranger does not learn the id). The browser does the same on a
      move within the app. The text before saving now says the old address keeps leading here.
    - `/p/{id}` without being a member, an address that is not one (and, by the same code path, a deleted
      pelada) answer alike: 200, the generic "Pelada" page, no name; only the chosen address shows the name. The
      help behind "?" says anyone who has or guesses that link sees the pelada's name and nothing
      else; the championship's says an address makes the page findable by guessing and that
      removing it does not make the championship private.
    - A cancelled pelada's address can be removed (only removed): the handler allows `null`, and
      the cancelled day's settings show the address with "Remover endereço" alone.
    - Without `VITE_SITE_URL` the absolute links (`og:url`, `og:image`, the canonical) use the
      request's own origin on the server (`getRequestUrl`, not trusting `x-forwarded-host`) and
      the page's in the browser, through `createIsomorphicFn` in `head.ts`.
    - The hub's tab links pass `competitionId` again (three were `address`, working only by
      inheriting the current match's param). The other `address` params all go to `/c/$address`.
    - Coming back after sign-in: `/p/...` opened signed out sets `return-to` (15 minutes, a
      `/p/{id or address}` path only, `returnPath` in `wire.ts`); `/entrar/{token}` goes there
      instead of `/app` and clears it.
    - Verified on a production build with `VITE_PROTOTYPE=0`, PGlite and no `VITE_SITE_URL`: the
      championship moved to a new address; the old one (any case) answered 307 to it; another
      championship and the pelada were refused it (409 `taken`); after removing, both old
      addresses answered 307 to `/c/{id}` and were still refused to others; the championship took
      one back (200) and the other then led to it. The visitor API under an old address returned
      that championship, and nothing under an unknown one. Pelada: its old address 307 to the new
      one for a stranger; `/p/{id}` and `/p/nao-existe` gave the same page (byte for byte but the
      address and timestamps), 200, "Pelada", no name; the chosen address showed the name; a member
      was sent in by id, address and old address; with the address removed, both old ones showed
      the generic page to a stranger. Previews carried `http://localhost:3187`, a different
      `Host` gave its own origin, and `X-Forwarded-Host: evil.test` was ignored. The sign-in
      link went to `/p/racha-de-quinta` with the cookie, to `/app` without it or with
      `//evil.test/...`, `https://evil.test` or `/app/voce`, and cleared it each time; in the
      browser, `/p/...` signed out set it and went to `/entrar`. Cancelled pelada: a new address
      409, removing 204. No server errors; `.output/public` still clean. First script (gzip, root
      preloads): real 229,601 -> 229,705 B (+104), prototype 229,289 -> 229,331 B (+42); against
      the base before package 4, +489 and +376. Prototype build: the new help and text seen, an
      address changed and the old one redirected in the browser, the pelada sheet refused the
      championship's old address before saving, and a cancelled pelada's address removed (at 360
      a bottom sheet). `pnpm check` green.
  - **Not exercised**: the `postgres` driver path; a real chat app fetching the link (WhatsApp);
    a side panel beside the setting (the rules page and the pelada open only modal sheets; the row
    lays out by its own container); a signed-in person who is not a member opening `/p/...` in
    the browser; the whole sign-in return in one browser (its two halves were seen apart, so the
    sign-in link never entered the browser or this log).
  - **Open**: a signed-in person reads every pelada in the store (package 1's lists are not
    scoped yet), so the browser checks membership too before going on from `/p/...`; the
    server's check is the one that counts once reads are scoped (package 7). The row-shape number
    is settled at merge: no build older than this one has run against a real store. A pelada's
    address belongs to one day, so a weekly pelada needs a new one each week: an address for the
    group's series is the likely next step. Former addresses never expire, so the namespace only
    grows. The picture's layout version is in `preview.ts` (`layoutVersion`): bump it when the
    drawing changes. Real sign-in (package 6) should keep the return to `/p/...`. Next: package 5.
- 2026-12-07: packages 3 and 4 are merged into `main`, package 3 first (`pnpm check` and
  `pnpm db:check` green on the result), not pushed. Each was reviewed by a second reader before
  the merge and fixed on its branch (the entries above include those fixes). The row shape stays
  `{ reads: 1, writes: 1 }`: no build older than this one has ever run against a real store, so
  shape 1 is the contract with `slug` and `formerSlugs` in it. The next contract field is the
  first to follow rule 2 in two releases. Packages 3 and 4 were proven apart, never together:
  the first run of the merged build on Neon `dev` should set an address and open its link.
- 2026-12-07: package 5, agent access (branch `claude/backend-agents-6ae01a`, not merged, not
  pushed). What is built is in "Agents" above; migration `20261207224531_agents` adds
  `store_commands.channel`, `client` and `store_limits` (expand only; the row shape is unchanged).
  - **Proven** on a production build (`VITE_PROTOTYPE=0`), first on PGlite, then on a Neon branch
    `dev-agents` from `production` (created, migrated, seeded, deleted): 41 checks each, all
    passed, driven with the MCP SDK client (2.4.0) as an organizer (2026-07-28 era), a plain member
    (2025 era) and nobody. 21 tools, 14 read-only, 2 for nobody; `who_am_i`, `group_overview`; a
    dry run of `createSession` left seq and the reading cache unchanged, and its command id then
    applied; four answers, a presence, a match started and a goal (score 1-0); the member refused
    `createSession` and `group_ties` (`forbidden`); `registerPayment` refused without a
    confirmation, previewed (the payer and the pot moving 2000), refused with another amount and
    for the member, applied, and its confirmation then refused (409, changed in the review
    below); the member got `notFound`
    for another group, its players, its pelada and a player only in it, and search never showed
    that player; nobody got `notFound` for a private match and read two public championships; REST
    queries (POST and GET) and a REST dry run with a confirmation answered; a bearer that stands
    for nobody got 401 with a valid cookie beside it; `backend.mjs commands` showed
    `agent:proof-organizer/1.0.0`; nobody's 30 a minute answered 429 with `Retry-After`. First
    script (gzip, root preloads, real build): 229,671 -> 229,650 B. `.output/public` has no
    `pg_advisory_xact_lock`, `store_rows`, MCP SDK code or command description. `pnpm check` and
    `pnpm db:check` green. Then on PGlite only: `backend.mjs find` and the export carry the
    channel and client; an agent's refused command is kept in `store_events` (a 2025-era answer
    is a stream the tool is still writing, so `/api/mcp` reads it whole before the request line
    is written: before that, its outcome was lost); the seed's one minor (in none of the
    organizer's groups) is found by neither person; prototype first script 229,341 -> 229,340 B.
    The mock backend's chunk (loaded only by the prototype) grew about 7 KB gzip with the queries.
  - **Review** (same day). Fixed:
    - A dry run showed every party's money to anyone allowed to preview: it now shows money as
      `ledgerAccess` allows (the confirmation still signs the whole effect).
    - An error thrown inside an MCP tool reached the SDK unrecorded: it is caught, logged as
      `error` and kept in `store_events`, and answered with a generic message and the request
      id; a store being imported or newer than the build answers "try again in a minute".
    - Importing an export dropped `channel` and `client`: kept now.
    - A retry of a confirmed command (same `commandId`) answered 409: it is answered as applied;
      409 only for an effect that changed.
    - Flags added (`command-docs.ts`): money `createSession` (only with a court cost);
      destructive `changeTeams`, `amendEvent`, `amendKick`, `saveTally` (only with
      `retracted: true`), `changeCompetitionSettings`, `updateSession`; trust `setVenueStaff`,
      `updatePlayerDetails`. Left unflagged: `setAttributes`, `saveAttributes`, `setPlaystyles`
      (organizers' ratings, append-only, undone by another edit, neither membership nor money)
      and `markPresence` (charges are made by `finishSession`, which is flagged and shows them).
      The direct tools keep none that needs a confirmation: `create_session` sets no court cost;
      `answer_session`, `mark_presence`, `start_session_match`, `record_goal`, `finish_match`.
      `start_session_match` with `keepAsTeams` rewrites the two teams' lineups and takes their
      players out of the session's other teams (one can end up empty), yet it stays direct: it
      is how every match of a day starts, it deletes no team or draft (what makes
      `changeTeams` destructive), and the board shows the result and moves it back by hand.
    - The rate limit took the address from headers anyone can set: it takes only what the host
      vouches for (`limit.ts`), and covers REST queries and dry runs too.
    - The confirmation key was derived from any `ADMIN_TOKEN`: only from one of 32 characters
      or more.
    - Docs: what a confirmation is not, who it binds, minors as the queries really show them,
      a championship match's id as a capability (accepted), the lists still unscoped.

    Seen on PGlite, production build: the 41 checks, adjusted (44: a court cost offers a
    confirmation; a retry with the same id and confirmation answered applied, seq unchanged,
    logged once), all passed. New, 11 of 11: with visibility `own` a member's dry run of their
    own expense shows only their position while the organizer's shows three, and the member
    applies it with that confirmation; the member's own payment to the pot shows only their
    position under `own` and theirs and the pot's under `spending` (2 of 2);
    a person's REST queries answer 429 after 100 more in the minute (120 with what came before), and
    a REST dry run and `/api/mcp` in that minute answer 429 too. An export of 40 agent commands
    imported into a fresh migrated PGlite store kept all 40 with their clients. `pnpm check` and
    `pnpm db:check` green. Not provoked (the paths are written): a tool that throws, a store
    being imported or newer than the build during an MCP call, and a short `ADMIN_TOKEN`
    refusing confirmations (the proofs' token is long).
  - **Not exercised**: a real Claude or ChatGPT connector (only the SDK client); a minor shown to an organizer; concurrent agents
    on the `postgres` driver; an effect changing between a dry run and its confirmation (the 409
    path is written, not provoked); minors in a public championship (the whitelist is package
    1's, unchanged).
  - **Open**: `pnpm --filter @repo/api-client generate` writes `openapi.json` but exits 1 on the
    stale path-count test (tests are off; not updated). The visitor's championship page still
    reads the whitelisted lists, not the `championship` query: both go through one whitelist, and
    moving the page is a follow-up. A 2025-era client is named by its User-Agent. Who may connect
    an agent, and to what, comes with OAuth (package 6): it should issue grants per client, and
    could narrow them (read-only, no money) below the person's role. The person's own approval
    of a flagged command is not built: today it is the connector's approval of `run_command`
    (a destructive tool); with OAuth, grants per client and elicitation should add it. Until a
    bearer credential exists, REST callers are all the web channel and need no confirmation.
    Before merging: if the deployed `ADMIN_TOKEN` is under 32 characters, set
    `AGENT_CONFIRM_SECRET`, or every flagged command an agent sends is refused.
  - **Queries against `preview.ts`**, for when the web app's server calls the API instead of
    importing it (package 8). They do not cover it yet:
    - `competitionPage`: `championship` gives the id, name, `startsAt` and `endsAt`. It lacks the
      current address (`slug`), the "moved" answer for a former address (today it answers the
      championship itself, through `rowAt`), the time zone (to write the dates and decide
      whole days) and the venue's name. Adding `address`, `formerAddress`, `timeZone` and
      `venueName` to its output would cover the page and the share image.
    - `sessionLanding`: no query answers it. It needs a public `sessionAt(address)` that answers
      `member` with the id (as the caller), `moved` with the address it has now, or `visitor`
      with the name only when the address is its own chosen one, and the same answer for an id,
      an unknown address and one the caller may not open.
  - **Crossings for package 8** (between `apps/web/src/lib/server` and the rest of the web app):
    - Server code into web code. `@/lib/data/wire` (allowed: `admin.ts`, `http.ts`, `observe.ts`,
      `session.ts`); `@/lib/build` in `observe.ts` (package 2; `mcp.ts` reads the build define
      itself instead); `@/lib/head`, `@/lib/messages`, `@/lib/punctuation` in `preview.ts`;
      `@/components/icons/logo-geometry` and `@/lib/messages` in `share-image.tsx`. The last two
      files are the page previews and belong with the web app, fed by queries.
    - Web code into server code, all dynamic imports from route files: `routes/api/v1/$.ts`
      (`http`), `routes/api/admin/$.ts` (`admin`), `routes/api/health.ts` (`health`),
      `routes/api/mcp.ts` (`mcp`, new, a thin mount), `routes/entrar/$token.ts` (`session`,
      `context`, `observe`), `routes/sair.ts` (`observe`), `routes/c/$address/index.tsx` and
      `routes/p/$address/index.tsx` (`preview`), `routes/og/c/$id/$file.ts` (`observe`,
      `preview`). `lib/head.ts` names `preview.ts` in a comment only. No crossing new in package
      5 but `routes/api/mcp.ts`.
    - npm packages added to `apps/web/package.json` for the server: `@modelcontextprotocol/server`
      2.4.0 (dependency) and `@modelcontextprotocol/client` 2.4.0 (devDependency, for proofs only;
      nothing imports it).
    - What `/api/mcp` asks of its host: a Web `Request` in, a `Response` out (`createMcpHandler`'s
      `fetch`), so it mounts as is on Hono. Stateless, no session or memory between requests; the
      rate limit is in Postgres. Every answer is JSON and read whole before it is returned (a
      2025-era answer is a stream, buffered so the request line sees the outcome), so nothing
      needs streaming, SSE or a long-lived connection; GET and DELETE answer 405. The longest
      call is one write under the store's lock, so the platform's function timeout is enough. The
      SDK refuses a body over 4 MiB. The rate limit's address comes from `addressOf` in
      `limit.ts`, which trusts only what the host vouches for (`x-real-ip` on Vercel): on Hono or
      another host, say there how the caller's address arrives, or every anonymous caller shares
      one count. The Origin check trusts the request's own origin and
      `VITE_SITE_URL`: on another host, set the site's origin explicitly (a server variable
      rather than a `VITE_` one). The build commit comes from `import.meta.env.VITE_BUILD_COMMIT`,
      which a Hono build must define too.
- 2026-12-07: **package 6 (real sign-in), built and proven on branch
  `claude/backend-signin-da8492`, not merged.**
  - Built: Better Auth 1.7.29 (pinned exactly with `@better-auth/core` and
    `@better-auth/drizzle-adapter`) on the `Database` seam through Drizzle's `pg-proxy`, so PGlite
    and `postgres` both work and neither is bundled for it. Its tables and two of ours
    (`auth_claims`, `auth_email_sends`) are in `auth-schema.ts`, made by the migration
    `20261207223410_sign_in` through `migrate.mjs`; Better Auth's CLI is never run.
    - **Ways in**: an emailed link, Google, and one OpenID Connect provider from the environment
      (`declaredProviders()`; another is one more entry). A way without its secrets is neither
      shown nor accepted; with no `AUTH_SECRET` there is no way in; with no email provider in a
      production build the email way is hidden and answers 503 `noEmail`.
    - **One person, one account**: Google joins an existing account only when it vouches for
      the same email (`email_verified`); the OpenID Connect provider joins only for the domains in
      `OIDC_LINK_DOMAINS` and otherwise only makes new accounts; an unverified email neither joins
      nor makes an account, and Better Auth's own linking endpoints, `get-session` and sign-in
      with an ID token are refused.
      Provider tokens are not kept (nulled on write): nothing here calls a provider's API.
    - **Account to player**: never by email. A new account either says its name
      (`/entrar/perfil`, which puts a claimed Player, an adult or a minor as its birth date
      says: below) or opens a claim link
      (`/entrar/vincular#secret`). **Who may make one**: an organizer (`roster.edit`) of the
      guest's *home group*, the group of its earliest membership (`joinedAt`): the one that added
      it, or where it has been longest; a group someone made later and added the guest to does
      not qualify while an earlier membership stands. If the home group's organizers remove the
      guest, the next earliest group becomes home (restoring the membership brings back its old
      `joinedAt`, and with it the home); an outsider cannot cause that. Or the operator. Hashed, single use, 7 days, refused for a minor (403) and for a
      player that already has an account (409, unless the operator passes `--rebind`, which also
      ends the old account's sessions). When it is used, the age band and (for an organizer's
      link) the account kind are checked again before the link is spent. The operator's links
      refuse minors too, when made and when used. Taking it runs `claimProfile` as that player.
      No contract command was added.
    - **The operator's links** became those claim links: `person`, `link` and `seed` print one;
      no operator-made session remains.
    - **Email**: `sendEmail` in `email.ts`; Resend over HTTP (one `fetch` from a Node function,
      no SDK, no SMTP connection; good deliverability and a free tier that covers this), text from
      `@repo/i18n` (`signIn.email.*`). The development adapter writes the link to the log only in a
      dev build. The emailed link opens a page with one button, so a mail scanner does not spend
      it; its secret is in the fragment. Only that page spends it, with a POST to
      `/api/account/verify` whose Origin is checked; Better Auth's GET verify route is shut, so no
      other site can sign a visitor in to an account of its choosing. The name page and the claim
      page show the signed-in address with "Usar outra conta" (`/sair?para=entrar`).
    - **Safety**: links last 10 minutes, are stored hashed and are spent atomically. Asking answers
      the same for any address; one email a minute, five an hour and ten a day per address
      (counted by an HMAC of it), and a total for the deployment (`AUTH_EMAILS_PER_HOUR`,
      `AUTH_EMAILS_PER_DAY`, 500 and 2000) counted under one lock, a refusal kept as a `signIn`
      event (`totalLimited`) and a `warn` line; five asks a minute per caller (by
      `AUTH_IP_HEADERS` and `AUTH_TRUSTED_PROXIES`), 20 callbacks and 10 provider starts a minute
      (Better Auth's limiter in the database). `/api/account/verify` calls Better Auth directly,
      so its limiter does not count it: a link's secret is 32 random letters and digits (about
      190 bits), so guessing is not a way in. Cookies HttpOnly, SameSite=Lax, Secure and
      `__Secure-` on https. Origin checked on every write to `/api/auth` and `/api/account`;
      `/sair` refuses a cross-site request, and clears the session cookies itself (and keeps
      `signOutFailed`) when Better Auth's sign-out fails. Sessions last 60 days from sign-in and
      are never extended by use (`disableSessionRefresh`: the seam that reads them cannot set a
      cookie); they are listed with their device
      on `/entrar` and end there one by one or all others. Logs and `store_events` keep
      `signIn` asked / succeeded / failed with the request id, the provider and the player, and
      `account` events (claim link made, claimed, rebound, player created, sessions ended):
      never an address or a secret.
    - **Return**: `/app` and `/p/...` signed out remember the page in `return-to` (`Secure` on
      https); `returnPath` takes any path on this site but `/api`, `/sair` and the sign-in pages (a
      claim link excepted), at most 512 characters, one leading `/`. A claim link's secret never
      goes in it: while its person signs in it waits in the browser's `localStorage` for the same
      quarter of an hour, and is forgotten once used.
    - **Export**: `backend.mjs export` and `import` carry the accounts (export format 2): each
      user with its player and the ids of its provider accounts, never a token. Better Auth's
      sessions, pending links and claim links are left out: everyone signs in again.
    - **Screens**: `/entrar` (email field, provider buttons, "check your email" with asking again
      after 60 s, the failure notices, and signed in: the account's sessions and signing out),
      `/entrar/confirmar`, `/entrar/perfil`, `/entrar/vincular` (one route, `$passo`), all in
      `screens.ts`; the prototype build sends each to `/app`.
  - **Seen** (production build, `VITE_PROTOTYPE=0`, a stand-in for Resend's API and a stand-in
    OpenID Connect provider on localhost; the server code of the commit that adds this entry): a
    proof script over HTTP, 47 checks plus 6 for `--rebind` on Neon branch `dev-signin` (made from
    `production` with the CLI, migrated, used, deleted; `production` and `dev` untouched), and
    the same with two cookie checks added (48 plus 6) on PGlite with the final build, all
    passing; on Neon also an expired link (its row aged in the database: back to
    `/entrar?erro=link`, no session):
    - a new address asks, gets one email, the page spends nothing, the button signs in and lands
      on `/entrar/perfil`; a name makes the player; the same link again fails;
    - a second device goes straight to `/app` as the same player; the owner sees two sessions;
      `/sair` clears both cookies and the replayed session cookie is refused (401) while the
      other device stays in; a cross-site `/sair` signs nobody out; ending another device by id
      takes it out at once;
    - the seed organizer claimed through the operator's link; an organizer made a link for a
      guest; a non-organizer got 404; a minor 403; the guest, signed out, signed in and came back
      to the claim, which made his account that player (`claimProfile` ran); a second link for a
      claimed player 409; with `--rebind` the player moved and the old account's sessions ended;
    - a known and an unknown address got the same answer (200 `{"status":true}`); a second ask
      for one address within a minute sent nothing; the sixth ask in a minute from one caller got
      429; 23 provider callbacks in a minute from one caller: 20 answered, then 429, while another
      caller still got through;
    - `return-to` `/app/voce` returned there; `//evil.test/x`, `/\evil.test`, `https://evil.test`,
      `/api/admin/export` and `/entrar/pronto` went to `/app`;
    - signed out, `/api/v1/players` 401 and `/app/voce` went to `/entrar`;
    - the provider: return address `$AUTH_URL/api/auth/callback/stub`; a verified same email
      joined the existing account; an unverified one was refused (`/entrar?erro=conta`) and made
      nothing; a new verified one made an account and asked for a name;
    - cookies read from the raw `Set-Cookie`: `HttpOnly; SameSite=Lax` on http, and with an https
      `AUTH_URL` `__Secure-better-auth.session_token=...; HttpOnly; Secure; SameSite=Lax`;
    - no email provider: `ways.email` false, an ask 503 `noEmail`; no `AUTH_SECRET`: no ways, an
      ask 503 `noSignIn`; a cross-origin ask 403;
    - every emailed secret (42) and address (36) searched for in every server log: none found;
      `store_events` on Neon: `signIn` 21 asked, 9 succeeded, 6 failed, and the `account`
      events, none holding an address or a token;
    - Google with dummy secrets: listed; its start goes to `accounts.google.com/o/oauth2/v2/auth`
      with `redirect_uri=http://localhost:3187/api/auth/callback/google`, `prompt=select_account`
      and PKCE (S256); without them, absent;
    - in the browser pane: `/app/voce` signed out to `/entrar` at 360, 768, 1280 and 1920; the
      email form to "check your email"; the confirm page, the name page, landing on `/app/voce`;
      the sessions on `/entrar`; a claim link signed out through sign-in to "Este e voce?" and
      into the group; the organizer's "Link de vinculo" at 360 and 1280; an unknown step shows
      "not found"; the prototype build sends `/entrar`, `/entrar/confirmar`, `/entrar/perfil` and
      `/entrar/vincular` to `/app`, and holds no claim-link code (its request is not in the
      bundle);
    - `.output/public` in both modes holds no `pg_advisory_xact_lock`, `store_rows` or auth
      server code (only the confirm page's `/api/auth/magic-link/verify` address).
    - First script (gzip, root preloads), against `eb8eb77`: prototype 229,341 -> 230,501 B
      (+1,160), real 229,671 -> 230,885 B (+1,214). **Over the budget of a few hundred bytes.**
      The modules in it are the same but for the `$passo` route record and the `erro` search
      schema; the rest is code in modules already there: the route tree, `returnPath` and the
      cookie helpers in `wire.ts`, the `/app` guard, three page titles in `meta.ts`. Folding three
      step routes into one saved 44 B.
  - **Not exercised**: the four widths for every view (only signed-out `/entrar` was seen at
    360, 768, 1280 and 1920; "check your email", confirm, name, claim and the sessions list at
    one or two widths each), a side panel open beside them (they are full pages),
    real Google (no client yet), real Resend (no account), a Vercel preview,
    the development email adapter under `pnpm dev`, two browsers racing for one claim link (the
    claim row is updated before the account is locked, in one transaction), and a person who
    signs in with Google first and later by email (the same rule as above, through the stand-in
    only).
  - **Open**:
    - OAuth for agents. Better Auth offers `@better-auth/oauth-provider` (an OAuth 2.1
      authorization server, with device authorization), `@better-auth/mcp` on top of it for an
      MCP endpoint, the `bearer` plugin for tokens instead of cookies, `@better-auth/api-key`,
      and the `deviceAuthorization` plugin. Package 5 owns `/api/mcp`; this is where they meet.
    - `store_sessions` is no longer read or written but stays (dropping it is a migration of its
      own, and the export still carries it).
    - Bot protection on asking for a link (`POST /api/auth/sign-in/magic-link`): today only the
      per-caller, per-address and total limits stand between a script and the sending quota. A
      challenge (Vercel BotID, Turnstile) is the owner's choice of vendor.
    - Children under 12: sign-up stops them (below); an account for a child, made with a
      parent's consent, and guardian links are the owner's next decision. Also open: a minor
      whose 18th birthday passes stays `teen` (the band is set at sign-up and nothing moves it
      yet), and nothing checks a date someone types about themself.
    - Previews: Google accepts no wildcard return addresses, so Google is off on previews unless
      each one is added; the email way works on previews once Resend is set for them.
    - The first script grew by about 1.2 KB gzip (above).
  - **Sign-up asks the age** (the owner's decision of 2026-12-08: "Tell users to tell their age on
    the sign up process"). The name step (`/entrar/perfil`) asks the whole birth date (a native
    date field; required; why it is asked behind a "?"). `signUpAgeOf` in `@repo/domain`
    (`player.ts`) reads it on the day: 18 or more (`adultAge`, the age `shownAge` already used)
    an adult, whose date is kept in `Player.birthDate`; 12 to 17 a minor, `ageBand: 'teen'`,
    whose date is not kept (a minor's age is never shown); under 12 (`youngestSignUpAge`)
    refused, 403 `child`, on a page that says a child needs a parent's consent (LGPD, art. 14),
    which the app cannot take yet, with a way out; a date ahead of today, over 110 years back,
    impossible, or less than a whole day, 400. No contract field was added: `birthDate` and
    `ageBand` are the Player's own. A minor made this way is the domain's minor, so every rule
    keyed on `ageBand` applies (never found, no photo, contact or shown age, reviewed only by
    organizers, never in third-party analytics, no claim link).
    - **Seen** (PGlite, real build, merged branch): a date 18 years ago today made an adult with
      that date; one day short of 18, a minor with no date; 12 today, a minor; one day short of
      12, 403 `child` and no player; missing, `2001-02-30`, `1990`, tomorrow, 111 years back and
      `12/05/1990` each 400 with no player; the minor's operator link 403 and its `setContact`
      403 "Not asked of a minor". The 65 + 6 proofs again with a date in every profile, all
      passing. In the browser pane at 375: the field, its "?", the "missing" error, and a child's
      date reaching the stop page.
  - **Ready for the move to `apps/api`** (package 8): everything about where sign-in runs and
    whom it trusts is read once, in `authConfig()` in `auth.ts`: the public address
    (`AUTH_URL`, where emailed links and providers' returns land: the web app's address even when
    the API runs elsewhere behind it), the trusted origins (`AUTH_TRUSTED_ORIGINS` beside it),
    the cookie's domain (`AUTH_COOKIE_DOMAIN`; unset keeps it host-only, as a browser calling the
    web app's origin needs), and the mount path (`/api/auth`, a constant there that moves with
    its route). `actorOf(request)` asks Better Auth with the request's headers, so a bearer token
    (its `bearer` plugin, or an OAuth access token for agents) can be read there beside the
    cookie without a change to its callers. Seen after this change, on PGlite with the real
    build: the 48 + 6 proofs again, all passing; with `AUTH_TRUSTED_ORIGINS` set, a write from
    that origin went through and one from another origin got 403 on `/api/auth` and
    `/api/account`. `AUTH_COOKIE_DOMAIN` was not exercised.
  - **Web routes that do server work today**, each a thin mount with a dynamic import; after the
    move they become calls to the API (or plain forwards of `/api/*`):
    - `/sair` (`routes/sair.ts` -> `handleSignOut`): ends the session and clears the session and
      `viewer` cookies; `?para=entrar` goes back to `/entrar` (switching accounts);
    - `/entrar/pronto` (`routes/entrar/pronto.ts` -> `handleLanding`): reads `return-to`, sets
      `viewer`, clears `return-to`, redirects;
    - `/api/auth/*` and `/api/account/*`: wholly the server's already.
    The screens under `/entrar` and the claim-link button reach the server by HTTP only
    (`-shared/account-api.ts`, `claim-link.tsx`).
  - **Crossings for package 8**:
    - From web code into `lib/server`: only the dynamic imports in route files:
      `routes/api/{v1,admin,auth,account}/$.ts`, `routes/api/health.ts`, `routes/sair.ts`,
      `routes/entrar/pronto.ts`, `routes/c/$address/index.tsx` and `routes/p/$address/index.tsx`
      (`preview`), `routes/og/c/$id/$file.ts` (`observe`, `preview`). Package 6 added the auth,
      account, `/sair` and `/entrar/pronto` ones.
    - From `lib/server` into `@/...` other than `@/lib/data/wire`: `auth.ts` -> `@/lib/messages`
      (the sign-in email's text, which also relies on the web build's `messages-by-area` plugin
      to load the `signIn` area; package 6); from before: `observe.ts` -> `@/lib/build`,
      `preview.ts` -> `@/lib/head`, `@/lib/messages`, `@/lib/punctuation`, `share-image.tsx` ->
      `@/components/icons/logo-geometry`, `@/lib/messages`. The API will need its own way to read
      `@repo/i18n` messages.
    - Vite-only reads in server code: `import.meta.env.DEV` in `email.ts` (the development email
      adapter; package 6), `import.meta.env.VITE_BUILD_MIGRATIONS` in `migrations.ts` (before).
    - npm dependencies in `apps/web/package.json` that belong to the server, added by package 6:
      `better-auth`, `@better-auth/core`, `@better-auth/drizzle-adapter` (1.7.29, exact).
    - Who the caller is, for the per-caller limits: `AUTH_IP_HEADERS` and `AUTH_TRUSTED_PROXIES`,
      read in `authConfig()` only. Today Vercel's edge sets `x-forwarded-for` to the one caller's
      address in front of the web app. Behind the web app's forward, the API sees a chain (caller,
      then the web app) or the web app's address alone: `AUTH_TRUSTED_PROXIES` must name the web
      app's egress, or every caller shares one limit.
    - The preview's branch alias (`VERCEL_BRANCH_URL`) is a trusted origin in `authConfig()`:
      the API on a preview must be told the web app's aliases the same way.
  - **Review answered** (an independent reader's findings, 1 HIGH, 3 MEDIUM, 9 LOW; commit
    `15aebca`, then `main` merged in `cfd772c`). A new migration, `20261208004846_email_sends_at`
    (an index on `auth_email_sends.at`), must run before this deploys, or the API answers
    `behind`. What changed is in the bullets above; in short:
    1. claim links only from an organizer of the guest's home group or the operator;
    2. links spent only by our POST (Origin checked), the signed-in address shown with a switch;
    3. the OIDC provider joins only for `OIDC_LINK_DOMAINS`;
    4. a deployment-wide email total per hour and day, 10 a day per address, refusals kept;
    5. IP headers and trusted proxies from config (Crossings);
    6. the claim secret out of every cookie, `return-to` `Secure` on https;
    7. age band and account kind checked again at use; the operator's `claimFor` refuses minors;
    8. `get-session` and ID-token sign-in refused;
    9. the claim corrected: sessions are not extended by use;
    10. `erro=sessao`; 11. `/sair` clears cookies on failure and keeps `signOutFailed`, a
    malformed session id is 400; 12. the preview's branch alias trusted; 13. accounts in the
    export. Outside the diff, `addPlayers` refuses a taken player or membership id (409).
    - **Seen** on PGlite with the real build, stand-ins for Resend and an OIDC provider; every
      run below was made both before the merge and again on the merged build (`cfd772c`), all
      passing: the proof script, 65 checks plus 6 for `--rebind`. New
      ones: a guest member of a group made his own group and added another guest of it
      (`createGroup`, `addExistingPlayer` both accepted), then was refused a claim link for that
      guest (404) while the guest's organizer got one; `GET /api/auth/magic-link/verify` 404, the
      POST from another origin 403, a wrong token 200 to `/entrar?erro=link` with no session;
      the OIDC stand-in with a verified equal address outside the listed domains refused
      (`/entrar?erro=conta`, no session) and inside them joined (same player); `get-session` 404,
      an ID token 400, `DELETE /api/account/sessions/%` and `%25` 400, signed-out
      `/entrar/pronto` to `/entrar?erro=sessao`; `addPlayers` with a taken id 409 and the
      player unchanged. A link made for an adult guest, the profile then turned teen in the
      database (server stopped): its preview and its use 403 `minor`, the operator's link 403,
      and the link's row still unused. An export with 8 accounts (2 provider accounts, no token
      field) loaded into an empty store: an imported person signed in by email and one by the
      provider, each the same player as before. With `AUTH_EMAILS_PER_HOUR=4` and one email
      already sent, five asks from five callers sent three, all five answered the same 200, two
      `signIn` events `totalLimited` and two `auth.emailCap` warn lines. No emailed secret (36)
      or address (29) in any server log. In the browser pane: the confirm button signs in and
      the name page names the address; at 375 the claim page names it, "Usar outra conta" signs
      out to `/entrar` with the secret in storage and `return-to` holding only the path, a
      second address signs in and comes back to the claim, confirming it lands on `/app/voce`
      and forgets the secret; the name and claim pages at 768, 1280 and 1920 too (merged
      build). A returning person's sign-in through `/api/account/verify` keeps a `signIn`
      `succeeded` event with the player as actor (2 of 2; the other 9 were new accounts).
    - **Not exercised**: `/sair` when Better Auth's sign-out fails (no way to make it fail from
      outside), `AUTH_TRUSTED_PROXIES` and `AUTH_IP_HEADERS` set to other values (with neither,
      a one-address header was limited per address: five asks then 429, and a two-address
      header fell into the one shared bucket, as Better Auth's source says), the daily
      totals (only the hourly one was lowered), the preview's branch alias (no preview), `Secure`
      on `return-to` (no https run; every caller writes it from the page, where the default reads
      the page's protocol), and the first script after these changes (not measured again: most
      of the client change is in the sign-in step pages, which load on their own route, but
      `wire.ts`, which is in the first script, gained a few bytes).

- 2026-12-08: **package 8 (the API as its own app), built and proven** on branch
  `claude/magical-wu-1d3d71`, which holds packages 5 and 6 merged (`f9bb473`, `5621306`): the
  three reach `main` together. Not pushed, not deployed.
  - **Built**: everything in "The backend as its own app" above. `apps/api` (Hono) with a Node
    and a Vercel entry; every server file moved with `git mv`; `apps/web` keeps two seams
    (`lib/api-link/forward.ts`, `ask.ts`) and no server package (lint refuses them, and
    `apps/web` in `apps/api`, each proven with a probe file); `wire.ts` is `@repo/domain/wire`;
    `championship` gained `address`, `formerAddress`, `timeZone`, `venueName`, and `sessionAt`
    is new (public, `forPages`, not offered to agents); workflows for two Vercel projects;
    `docs/operations.md` rewritten. `caller.ts` reads an IPv4 address written as IPv6
    (`::ffff:1.2.3.4`, what Node's server gives) as itself, so both forms are one caller.
  - **Seen** on PGlite, production builds of both apps (API on 3401, web on 3400, stand-ins
    for Resend and an OIDC provider), every request through the web app's origin, each test
    client on its own loopback address with a forged `x-forwarded-for`: package 6's proof 65,
    13 (`age`) and 6 (`rebind`) of the same counts, all passing, the per-caller limit
    included (the sixth ask 429, the forged header ignored); package 5's MCP proof 44 of 44
    through the web app and 44 of 44 at the API's own address; package 8's own 27 of 27:
    `/api/health` through the web app `current` with `x-web-commit`, `/sair` with four
    `Set-Cookie` and its redirect passed as is and the old session 401 after it, the viewer
    cookie `Secure` when `x-forwarded-proto` is https and not otherwise, a 300 KB upload stored
    and read back identical, `Range` 206 with the right bytes and a suffix range, the browser's
    request id on the API's line, a rendered `/c` page's own request id on its
    `championship` query's line, `/c/{address}` signed out and in with its `og:` tags, the
    share image a PNG cached for ever, an old version 302 to the current one, an unknown one
    404, a moved championship and a moved pelada 307 to their new addresses, `/p/{address}`
    with the name only for a visitor, nothing of it at `/p/{id}`, a member sent to
    `/app/pelada/{id}`, `/entrar/pronto` signed out to `/entrar?erro=sessao`. A stand-in in the
    API's place saw what the forward sends: path and query, a 123 KB body whole, cookie,
    `Range` and request id as sent, `x-forwarded-host` and `-proto`, the real visitor address
    and the real secret where the client forged both, no compression asked (`identity`; with
    `Range` the fetch standard adds a second `identity`), two `Set-Cookie` back as two, a
    302 passed back unfollowed. API stopped: `/c` and `/p` answer an error page (500) in
    about 5 ms, the share image, `/api/health` and `/sair` 503 `unavailable`, `/` still 200.
    The prototype build with no `API_URL` serves `/`, `/app`, `/c/...` and `/p/...` (200) and
    only `/api/*` answers 503. A Neon branch `dev-api` cut from `production` (deleted after),
    migrated by `migrate.mjs` (six files), seeded through the web app: package 8's 27 of 27 and
    the MCP proof 44 of 44, 131 request lines, none an error. In the browser pane at 360:
    `/entrar`, the emailed link, a name and a birth date, `/app/voce`, a new group created
    (`createGroup`), the championship's public page; at 1280 the same through the OIDC
    stand-in, a group created, the public page; no console error. Package 5's review proof
    (dry-run money as each caller may see it, one limit per person across REST and MCP)
    11 of 11 at the API's own address. An export through the API (1,354 rows, 6 commands, 2
    accounts) imported into another, empty one: `current` at the same `seq`. The Vercel
    function copied out of the repository (`.vercel/output/functions/index.func` alone) loads
    and serves: `unconfigured` without a database, `unreachable` with a `postgres://` one that
    does not answer, no missing module (PGlite is left out of the bundle on purpose: it is for
    local folders only). A web build with Nitro's Vercel preset and `API_URL` set writes it into
    `__server.func/.vc-config.json` `environment`, and that output has no server code either.
    `pnpm install --frozen-lockfile` at the end: up to date.
  - First script (gzip, root preloads), against `5621306`: prototype 230,541 -> 230,506 B
    (-35), real 230,922 -> 230,909 B (-13), 23 files each. `apps/web/.output` (server and
    public) holds no `pg_advisory_xact_lock`, `store_rows`, `better-auth`, `drizzle-orm`,
    PGlite, the MCP SDK or the `postgres` driver. The API bundle is about 13 MB (`dist`).
  - `pnpm check` and `pnpm db:check` pass (their own output: exit 0, drizzle-kit
    "Everything's fine", `shape.ok` against `origin/main`, whose store is still in `apps/web`).
    `openapi.json` regenerated; the generator's run ends on the stale test (AGENTS.md).
  - **Not exercised**: anything on Vercel (the Build Output, `gru1`, Fluid compute, the
    function's `API_URL`, `x-real-ip`, Deployment Protection's bypass, `vercel deploy
    --prebuilt --env`, the preview alias, promote and rollback): the workflows have never run;
    an https run (the `Secure` cookies were seen only through `x-forwarded-proto`); Google; a
    long-lived stream through the forward (MCP is stateless here); the `teen` and `cap` modes
    of package 6's proof (`teen` needs the database edited with the server stopped; `cap`
    needs a restart with other limits, and `limit.ts` did change: it now takes the address from
    `caller.ts`, which the per-caller 429 above exercised, but the deployment-wide cap was not);
    the 8 s timeout of `ask.ts` (a stopped API refuses at once, so only the fast failure was
    seen, and the API-down page only over HTTP, a 500 with the app's shell, not looked at in a
    browser); the web pages at 768 and 1920.
  - **Review of package 8** (2026-12-08, an independent read of `2477861..49e3de3`: four
    important findings, six minor, one question). Each was checked against the code first; all
    held, and all are fixed:
    1. A `FORWARD_SECRET` the API does not believe put every visitor in one count, silently.
       `caller.ts` now decides how the request came (`direct`, `vouched` only with the right
       secret **and** a valid address, `refused`, `noAddress`), `/api/health` says it as
       `forward` (never cached when asked through the web app), and `backend.mjs health
       --web-commit` (the release and preview gate) asks with a query of its own (`?fresh=`,
       so no answer the CDN kept for a direct caller stands in) and fails unless it is
       `vouched`. A wrong secret writes `caller.forwardRefused` (at most once a minute per
       instance: the API's address is public), a web secret under 32 characters is not sent
       and writes `forward.secretRefused`; neither line holds a value.
    2. Link previews spent the visitor's anonymous 30 a minute. The web app's own page queries
       (`ask.ts`) carry `x-page-query` (`pageQueryHeader` in `wire.ts`), believed only beside a
       vouched forward, and count apart: `page:` per caller, 300 a minute. The forward strips the
       header from what a browser sends, so a browser cannot claim the page budget. The share
       picture now looks in its cache first: its key is the address (`{id}/{version}.png`), which
       names one drawing for ever, so a kept picture is right for it; whether the championship
       is still shown is the API's to say, so a kept picture is served without asking for one
       minute after the API last confirmed it (a crawler fetching it again costs one query a
       minute; a championship taken down stops within that minute).
    3. The forward passes the visitor's `request.signal` (the visitor leaving ends the call to
       the API, and is not logged) and gives the API 15 s to start answering (2 min with a body
       to send first); after the headers nothing is cut, so streams and exports run on. A
       failed forward writes `forward.failed` and answers 503 with the request id in the header
       and the body (one is made when the browser sent none, and passed to the API too). `ask.ts`
       writes `ask.unreachable` for `/c`, `/p` and the picture alike (logged where it is
       thrown, so once).
    4. The web functions' region was only a dashboard setting in `docs/operations.md`. It is
       now `regions: ['gru1']` in the Nitro config (`vite.config.ts`), beside the API's. How the
       web project is set today on Vercel could not be checked from here (no Vercel access in
       this session); a function's own region is expected to win over the project's (to check on
       the first deployment).
    5. `ask.ts` parses the answer with `safeParse`, and a body that is not JSON is caught too:
       both are `refused` with 502 (never read as "not found") and write `ask.unreadable`.
    6. Telemetry reads the body under a 32,000-byte cap whatever `content-length` says (the
       forward drops it). Found while proving it: a 413 that leaves the body unread made the
       API close that connection, and the web app's pool sent its next request on it ("other
       side closed", a 503 for an unrelated command). The 413 now says `connection: close`.
    7. A preview opened at its deployment address cannot sign in. Documented ("open the
       alias", `docs/operations.md`, Previews) rather than trusted: the deployment address is
       known only after the API preview is deployed, and sign-in links lead to the alias anyway.
    8. `ask.ts` sends only `cookie`, `traceparent` and `user-agent` of the page's request (the
       API reads nothing else on a query); the forward still passes everything on.
    9. `preview.yml` runs the pull request's own `migrate.mjs` in a step of its own that holds
       the branch's address and not `NEON_API_KEY`. The database address given with `vercel
       deploy --env` stays plain text in the preview deployment's settings: written down as a
       known limit (`docs/operations.md`), not fixed.
    10. "a native app or an agent calls the API with a bearer token" now says the token is a
        seam that signs nobody in until OAuth for agents; the seams table and the diagram too.
    - **`addPlayers` and removed members**: the "id is taken" check did not see a removed
      membership (kept apart, in the archive `restoreMember` reads), so a caller could take its
      id and `restoreMember` would then put the old one back over the new. Fixed with
      `refuseTakenIds`, and the same check added where it was missing: `createGroup` (also the
      group id), `joinByInvite` (which could overwrite **any player's row**, one with an
      account included, by naming its id: a signed-in person with an invite link),
      `addExistingPlayer`, `inviteToGroup` and its answer, and a championship's guest
      (`ensureGuest`). A separate commit.
    - **Seen** on PGlite with production builds (the real web build, `VITE_PROTOTYPE=0`):
      the review's proof 16 of 16 (health `vouched` and `no-store` through the web app,
      `direct` and cached at the API, `refused` and the warning line for a forged secret,
      `noAddress`; 40 renders of `/c` from one address all with the championship's preview;
      a browser sending `x-page-query` itself limited at 30 of 35; the picture asking the API
      once and then not at all for five more fetches; a 200 KB streamed telemetry body 413;
      a removed member's id refused, the member still restorable; `joinByInvite` naming
      `player-leo` refused and the player unchanged). A stand-in in the API's place, 12 of 12:
      no answer, 503 after 15.2 s with the request id in header and body; an answer streaming
      for 20 s whole; a visitor leaving after 2 s, nothing logged and the stand-in's connection
      closed; `/c` given an unreadable answer, 200 with the generic preview and
      `ask.unreadable`; the picture with no answer, 503 after 8.2 s and `ask.unreachable`. The
      gate through three web apps on one API: the right secret passes, a different one fails
      (`forward is refused`), a short one fails (`forward is direct`) with
      `forward.secretRefused` in the web's log. A Vercel-preset web build: its one function,
      `__server.func`, has `regions: ["gru1"]`.
    - **Checked again after the fixes**: package 8's proof 27 of 27 (upload, `Range`, `/sair`'s
      several `Set-Cookie`, request ids), the MCP proof 44 of 44 through the web app, package
      6's proof 65 of 65 on an empty store (Better Auth's per-caller limit through the new
      `caller.ts`), the echo stand-in 12 of 12 (a forged `x-page-query` does not arrive), on a
      fresh PGlite store with the real web build. The gate names each state's own cause
      (`refused`: the secrets differ; `noAddress`: no visitor address; `direct`: the web app
      sent none). What `vouched` vouches for: `getRequestIP()` with no options reads the
      socket's address, which Nitro's Vercel entry (`vercel.node.mjs`) defines as the first
      `x-forwarded-for` entry, the one Vercel's edge sets: the visitor's. Only telemetry cancels
      a request body; everywhere else an unread body is left for Node to discard after the
      answer, which keeps the connection, so a refused upload does not poison the pool. The
      share picture's own 503 carries the request id of its `ask.unreachable` line (seen).
    - **Not exercised**: the workflow change (it has never run; a masked step output passing a
      connection string to the next step is what the earlier version relied on too); the
      region and the gate's `?fresh=` on Vercel's CDN; how the web project is set there today.

- 2026-12-08: **packages 5, 6 and 8 merged into `main` together** (`ee52127`, from
  `claude/magical-wu-1d3d71`, which held all three), on the owner's word, after an independent
  review of each. On `main` after the merge: `pnpm install --frozen-lockfile`, `pnpm check`
  (9 of 9 tasks) and `pnpm db:check` (`shape.ok`) pass. Not pushed. Still never run: the two
  Vercel projects, the GitHub workflows, Google sign-in, Resend, a real agent connector, and
  the merged build on Neon `dev`. Next: the owner's switch-over steps, then OAuth for agents
  and package 7.

- 2026-12-08: **OAuth for agents** (branch `claude/backend-oauth-agents-a460e3`, from
  `6a1a46e`; "Agents" has the design). Better Auth's provider 1.7.29 with `@better-auth/cimd`,
  pinned exactly (with `@better-auth/utils` 0.5.1, so one `@better-auth/core` resolves).
  - **Built.** `oauth.ts` (the provider's options, the scopes, a server-only token check),
    `oauth-http.ts` (the two metadata documents, the challenge, limits, who may consent),
    `agentGrantOf` and the agent channel with client and scopes (`channel.ts`), scopes checked
    in `mcp.ts` and again in `applyCommand` (`agent.ts`), the connected list, revoke and the
    sign-in bridge (`account.ts`), seven `auth_oauth_*` tables in `auth-schema.ts` and one
    migration (`20261208060028_oauth_agents`, additive). Web: `/conectar` (consent),
    `/conectar/entrar` and `/.well-known/*` (passed on), the list on `/entrar`.
  - **`transfer.ts`**, the only store-side file touched: `exportFormat` 3; an account record
    carries `grants` (its consents, each with its client's row; never a token), imported with
    `json_populate_recordset` and `ON CONFLICT DO NOTHING`, a consent always given to the
    account it came with. `store.ts` and `schema.ts` are untouched.
  - **Found on the way.** The web app's forward is a server `fetch`, which says
    `sec-fetch-mode: cors`, so the provider answered a person's browser with JSON instead of a
    redirect; an authorize `GET` now reaches it without that header (`handedOn`). And Better
    Auth's Drizzle adapter writes JSON text into `jsonb`, which the `postgres` driver encoded a
    second time (a JSON string in the column, so registration failed on Neon while PGlite
    passed): the columns are a `jsonb` type written as `($1::text)::jsonb`.
  - **Seen.** A script (a stand-in MCP client: the SDK's own discovery, DCR, PKCE and
    `finishAuth`, plus raw HTTP for the refusals), 65 checks, on production builds of both
    apps (`build:development` for the API, which logs emailed links), on the code of this
    commit: through the web origin and directly at the API on PGlite, and through the web
    origin on a Neon child of `dev` (cut, migrated, seeded, deleted), 65 of 65 each. An
    earlier version of the script (54 checks, before the step-up and sign-out cases) also
    passed directly on Neon. It covers discovery (401 and its challenge, both
    metadata documents, no OpenID discovery); registration; a signed-out person sent through
    `/entrar` and brought back; consent learning who asks, refusing an unregistered return
    address, a foreign or missing Origin, no session, a tampered query; the code for a token
    with `iss`; a spent code refused and its tokens revoked; tools listed, a read and a write
    applied (logged as channel `agent` with the client); a sensitive command and its preview
    403 `insufficient_scope`; a bearer on `/api/v1` signing nobody in; a token refused at the
    other address; refresh rotation, a replayed refresh revoking the family; a read-only
    grant refusing a write; the person listing and disconnecting, the next call 401
    `invalid_token`, its refresh refused; RFC 7009 revocation by the client; a token without
    `resource` refused; a foreign `resource`, a wrong or foreign redirect URI and a missing
    PKCE refused; a loopback redirect on another port accepted; step-up (asking again with
    `sensitive` shows consent again; the preview then gives a confirmation; `run_command` is
    refused without it and applied with it; still one grant row; disconnecting ends every
    token and the next request needs a new yes); signing out at `/sair` without
    `offline_access` ending the token, with it ending the access token while the refresh
    token still works, and the same for "Encerrar" in the device list (which first left the
    access token alive: found by this case, fixed); a minor refused; registration capped. Export, import into an empty store, export again: the same grants. No token,
    code or verifier in any log line. In the browser pane: a connection request signed out,
    the email link, a name, back on `/conectar` (360, 768 and 1920; 1280 again on the final
    build, `sensitive` off by default), the list on `/entrar` at 1280 and 360, disconnecting
    emptying it.
  - **Never run.** A real Claude or ChatGPT connector (needs a deploy); a Client ID Metadata
    Document (the provider refuses private addresses, so only a public `https` client can
    try it); `API_PUBLIC_URL` on Vercel; the Allow button's last step (it sends the browser to
    the client's address; the script proved the request it makes).
  - **For the owner to confirm.** No agent grants for a minor's account (refused at consent
    and on every call); guests may grant, with their role's permissions; `sensitive` is a
    scope of its own, asked for by step-up, off on a first request's consent page until the
    person turns it on but on (with a line saying so) when an already connected client asks
    for more (review fixes, below), and still needs each action's confirmation;
    anonymous `/api/mcp` now answers 401 when sign-in is configured (the two public tools are
    no longer offered without a person); `offline_access` lets a grant outlive the browser
    session (30 days unused); an unverified client's name is shown as it gave it, beside the
    host it returns to.
  - `pnpm db:check`: Drizzle "Everything's fine"; the shape check passes against this
    branch's base and fails against today's `main`, whose `rowShape.reads` moved to 2 after
    this branch was cut (wave 18): it passes once this branch takes `main` in.
    `git merge-tree` with `main`: no conflict; `main` added no migration and did not touch
    `transfer.ts`, so `exportFormat` 3 is free.
  - **Review fixes** (an independent review of `80a9732..32f9319`; one important finding, six
    minor, each checked against the code first; all held):
    - Registration had a total over everyone (600 an hour, 3000 a day) that anyone could fill
      and so shut every connector out. Now counted per address only; the total is a logged
      line (`oauth.registrations`), not a wall.
    - Nothing deleted spent tokens, unused clients went only on one registration in ten, and
      clients made from metadata documents (an anonymous authorize can make one) were outside
      every cap. Now: a sweep at most once a minute on OAuth traffic (the worker's job once
      there is one), an index on `auth_oauth_refresh_token.expires_at` (added to this branch's
      one migration, still unmerged: the migrator records a migration by its file's hash, so a
      database that applied the old bytes, none kept, must be made again), and new
      metadata-document clients bounded per address and by the clients made per host. The connected list's "last used" also reads refresh tokens, since spent access
      tokens now go.
    - Step-up lost `offline_access` (the grant's scopes were filtered to the three agent
      scopes) and could loop (`sensitive` started off on the consent page). The challenge keeps
      `offline_access` when the grant had it; the agent-request answer gains `granted` (what
      this account already allowed the client), and on a step-up the page starts what was asked
      on and says so (the page cannot know a call needed it: any connected client may ask
      again for more). This changes a default near money and trust: the owner's to confirm.
    - An authorize request without `resource` got a token naming nothing, then a 401 challenge
      at `/api/mcp`, so the client looped through sign-in. Refused at authorize now (400
      `invalid_target`). That closes it for every token: the code exchange falls back to the
      authorize request's `resource` and a refresh to its token's (the provider's
      `checkVerificationValue` and refresh grant).
    - Import inserted a client with its `user_id`, which may name an account in a later page:
      the foreign key would abort the import. Imported without it (null; no way this app
      registers sets it).
    - `frame-ancestors 'none'` and `X-Frame-Options: DENY` on `/conectar` and `/entrar`.
    - This document said OAuth for agents was open, that `agentGrantOf` answered nobody, and
      that both ways to register made public clients.
    - `main` merged in (`afcbff2`: wave 18 and 19, the dev-server fix in
      `apps/web/vite/server-bytes.ts`, the workflow fixes): no conflict.
    - **Seen.** `pnpm check` passes; `pnpm db:check` is fine and its shape check now passes
      against `main`; `pnpm db:generate` finds no change (the migration's snapshot matches the
      schema). The proof script, 66 checks, on a fresh PGlite store with a development build
      of the API alone (`AUTH_URL` its own address; the two web routes it meets,
      `/conectar/entrar` and `/sair`, mapped to the API endpoints they forward to): 66 of 66,
      among them the step-up challenge keeping `offline_access`, the consent page learning
      what was already granted, and authorize without `resource` answering 400
      `invalid_target`. No error line, no token in the log. The sweep, with the API stopped,
      every token aged past expiry and every client two days back, then one token request in
      a fresh minute: 5 access and 6 refresh tokens and 24 unconsented clients deleted, the 6
      consented clients and their consents kept.
    - **Not run.** The web app (so the `frame-ancestors` headers and the step-up notice on
      `/conectar` have not been seen in a browser; the route `headers` are applied to
      client-only matches, by the router's code); a real metadata document (private addresses
      are refused, so the new gate has not been hit); the `oauth.registrations` line (600 an
      hour); an import whose client's owner comes in a later page; Neon.

- 2026-12-08: **package 7, stage 1** (branch `claude/backend-typed-store-cc6ebd`, not merged):
  the design ("Typed store") and its tables. Migrations `typed_store` (39 resource tables,
  `removed_memberships`, `processed_commands`; `store_meta.engine`, `typed_seq`,
  `rows_current`; `store_changes.keys`, `scopes`), `typed_store_keys` (18 deferred foreign
  keys, the append-only triggers on seven histories and `store_commands`) and
  `command_id_unique` (no transaction, `CONCURRENTLY`). All only add; nothing reads or writes
  them yet, so the running build is unchanged. Applied on PGlite; `drizzle-kit check` and the
  shape check pass. Next: the typed engine behind `store.ts`.

- 2026-12-08: **package 7, stage 2**: the typed engine (`typed-store.ts`) behind `store.ts`
  (`write` and `read` dispatch on `store_meta.engine`), scoped reads (`scope.ts`: lists, files,
  the change feed), the operator's `store`, `verify`, `move` and `move --back`
  (`backend.mjs`, `/api/admin/store*`), health's `engine` block, the request line's `engine`,
  `scopes`, lock and head waits, `attempts`, `retried`, `syncedRows`, `reader`, and a
  `db.slow` line for any statement over 250 ms; `postgres` `max` 2 to 5. A store set up empty
  starts typed. Proven on PGlite with a scripted season (scratch, not kept): the seed and 162
  commands on `rows`, the move (1,605 rows, 0.4 s, digests equal), 94 more on `typed`, back
  and forth again. Every list and named query of six people (the organizer, two members, a guest,
  a member of the other group only, a stranger) is the same item for item on both
  engines; ten answers that never sorted (`search`, `groupTies`, `groupOverview`'s
  championships, `playerProfile`'s groups) come in another order, as they already could on
  `rows` (it loads with no order). A stranger and another group's member see no row of the
  group, no overview, no file (404), and the change feed names them only shared resources
  (`memberships`, `players`, `venues`, `venueChanges`, changed by their own or shared writes); a visitor reads nothing
  without a public championship. A command id sent twice is applied once. An export taken
  on `rows` and one taken on `typed` each import into a fresh store with the same digest.
  Typed writes: 8 of 96 ran twice (a new row's scope cannot be guessed before), p50 6 ms.
  Not yet: the concurrency proof on Neon, the runbook, removing anything.

- 2026-12-08: **package 7, stage 3, proven on Neon**: a child branch of `dev`
  (`p7-typed-store-proof`, a role and a database of its own on it, deleted afterwards; `dev`
  and `production` untouched), the nine migrations applied by `migrate.mjs`, the seed, the
  proof server on a laptop in Rio (so every statement pays a round trip to `sa-east-1`;
  `gru1` sits next to Neon). Payments (`registerPayment`), `rows` then `typed` after `move`
  (1,453 rows, 2.8 s from the laptop, `verify` the same before and after):

  | | `rows` | `typed` |
  | --- | --- | --- |
  | one write alone, p50 / p95 | 166 / 193 ms (6 statements) | 243 / 287 ms (10 statements) |
  | 20 at once, 10 per group: wall time | 2,756 ms | 2,079 ms |
  | 20 at once, one group: wall time | 3,101 ms | 4,075 ms |
  | a group's lock held 3 s: a write to the other group / to it | - | 248 ms / 3,145 ms |
  | one command id sent 8 times at once | 1 applied, 8 answered 204 | 1 applied, 8 answered 204 |

  Different groups no longer wait on each other; one group stays serial, and on `typed` each
  write costs four more round trips (the locks, the keyed catch-up, the mirror kept for going
  back), which next to Neon is about 4 ms. A first measurement locked every person an input
  named (`p:<player>`), so one organizer's writes to two groups would have queued: the guess now
  leaves people out (stage 2's PGlite proof was run again after it, the same). Plans of the
  hot reads (`EXPLAIN ANALYZE`, 164 changes, 250 events, 238 ledger rows): the catch-up's head
  and feed use `store_changes_pkey` (0.14 ms), rows named by the feed `ledger_pkey`
  (0.07 ms), a member's change feed the same index with the scope filter (0.08 ms), a cold
  instance a sequential scan per table (0.28 ms for `match_events`). `db.slow` lines appeared
  only for statements that waited on a held lock and for the first migration check. Not
  proven: many instances at once (one server ran), a deploy that overlaps a build on `rows`
  in a real environment (the catch-up from `store_rows` was proven only after an import).

- 2026-12-08: **package 7, stage 4, open championships and the read switch**: a championship or
  league created without a group (`createCompetition` with no `groupId`) had no scope, so on
  `typed` it answered 500; it now has its own (`k:<competition>`, `s:<series>`, migration
  `open_championship_scopes` rewrites the nine scope checks) and every signed-in person sees it.
  `import --abandon` may now delete `store_commands` while an import is in progress (the
  append-only trigger refused it). Scoped reads ship off, behind `READ_SCOPE=on` ("Typed store",
  "Reading", for the nine screens that need another read first). The PGlite proofs were run
  again on the ten migrations, with `READ_SCOPE=on`: every list and named query the same on
  both engines (order aside), the refusals as in stage 2, a command id sent twice applied once;
  a pre-N build writing 93 commands while the store is on `typed`, then N catching up 180 rows
  and `verify` the same; on a store set up empty: `typed`, the seed, an upload (the organizer
  reads it, a stranger gets 404), an open championship (seen by its creator and by others,
  `verify` the same), a dry run storing nothing, an agent's money command refused without its
  confirmation and applied once with it, and a visitor reading the same on both engines; an
  import stopped half way, abandoned, and run again to the same digest. An open championship's
  log row is written under `k:` and read by others; its games cannot be operated at all (the
  handlers refuse with 403, "This competition has no organizer"), so no game, event or ruling
  under `k:` has been written. With `READ_SCOPE` unset, the same season reads every row for
  every person, as before, and both engines still agree. Not rerun on Neon: the tenth migration
  and the trigger change ran on PGlite only. `typed_store_keys` was edited in place after stage
  1, safe only because no kept database applied it.

- 2026-12-08: **package 7, stage 5, after review**: an outside review (by reading) of stages 1-4
  found three critical faults; each was reproduced first, then fixed and run again. The
  reproduction loads the API twice into one process over one PGlite (two instances with their
  own caches; scratch, not kept):
  - *Stale caches after a sync or a move.* The previous build's write, then instance A's sync:
    instance B still served the old player and its write to that player answered 500. Move,
    back, a write on `rows`, move again: B's write passed the version check on its stale
    version 1 and the write between was lost. Fixed by `store_meta.typed_generation` (raised by
    the sync, the move and `move --back`; an instance under another generation, or meeting a
    change row with no keys, reads everything again). Run again: B sees the sync and its write
    lands; nothing is lost; `verify` the same.
  - *A removed member with attribute changes.* The move failed at commit on
    `attribute_changes_membership_id_fk` with an opaque 500, and after an import onto empty
    typed tables every request answered 500. Of the four resources ever removed, only
    memberships had a key pointing at them; `attribute_changes` now keys to its group. A move
    the database refuses answers `reason: failed` with the code and constraint (stage 6: any
    failure, with the row; shown here with a
    session whose group is not there: `23503 sessions_group_id_fk`, still on `rows`). Run
    again: the move succeeds and reads after the import answer 200.
  - *A self-deadlock.* One write and one read at once hung on the second try (PGlite, one
    connection). Every path now takes a connection, then the cache's guard; a guard held past
    15 s fails with `store.guardTimeout`. Run again: ten pairs, none hung.
  - Also fixed: the change feed tells readers outside a row's group of writes (`*` for
    `groups` and `openCalls`, `p:<invitee>` for an invitation: proven, the invitee is told;
    removals were still told to the row's own group only, fixed in stage 6); a cold
    instance no longer joins the whole feed; who is in the reader's groups is worked out once
    per request; addresses are kept by the `a:addresses` lock (both groups' address writes held
    it; a taken address is refused 409 across instances); `verify` checks every row's scope;
    the nine rewritten scope checks and the engine check are added `NOT VALID` and validated
    in `validate_typed_checks`; health catches the typed tables up when behind and says
    whether that worked (proven: `sync: { ok: true, rows: 2 }`, writable), and is false on
    `writable` while they stay behind.
  - Judged otherwise: health on a database migrated but not set up did not answer 503 (the
    first migration inserts the `store_meta` row; `engine: null` is now handled anyway);
    `namedIds` was already worked out at most once per request (a per-instance index kept
    across requests is left for when lists are scoped by default); a second move still numbers
    rows from 1, which is harmless now that every cache filled before it is dropped before use
    (a write catches up only after the global lock, which the move holds alone) and because no
    build without the generation ever served a shared database (stage 6).
  - The stage 4 PGlite proofs ran again on these twelve migrations, all as before. **Never
    run with more than one instance on real Postgres**: the two instances shared one PGlite
    connection, so their transactions never overlapped; the pool-of-five deadlock, a real
    address race, the guard timeout and two Node processes on one database are unproven, and
    the Neon numbers are still stage 3's.

- 2026-12-08: **package 7, stage 6, second review** (of `52b83fe`): six findings, each checked
  first; all six held and are fixed. Then the first run with **two API processes on one real
  Postgres** (a Neon child branch of `dev`, deleted afterwards; the processes on a laptop, so
  every statement pays a round trip to São Paulo).
  1. *Removals told to the wrong readers.* A tombstone took only the row's own scopes, so a
     removed member and outsiders who read a deleted group never heard. Tombstones now take
     the same audience as puts (`audienceOf`: `*` for `groups` and `openCalls`, `to:<player>`
     for `groupInvitations` and `memberships`). A person was named `p:` in stage 5, but `p:` is
     a row's scope and told to everyone, so every membership write anywhere reached every
     reader; `to:` is told only to that person (`feedScopes`). Proven (twins on PGlite): the
     removed member is told `memberships` and an outsider of that group nothing; the invitee
     is told; after a group is deleted, a former member and an outsider are told.
  2. *The guard timeout against long work.* A cold load or a move longer than 15 s would have
     failed every request queued behind it, each holding a connection. Long work (the load, the
     sync, the move) now makes later requests wait before taking a connection, and a guard wait
     re-arms while long work runs. Cold load measured on Neon with the seed's bulkiest tables
     copied 60 times (about 60,000 typed rows, 37 MB): six first requests at once on a fresh
     process all answered (200 200 200 204 200 200) in 2.8-3.8 s; one first read on the other
     process 2.7-3.0 s; the next read 150-160 ms. With the guard at 1 s, the same: no 503. The
     split, from the request line: 44 statements, 2.1 s of database time of 2.7 s, with a round
     trip near 45 ms (health's 4 statements took 183 ms); so most of it is round trips, which
     the seed's size would pay too (no 1x run was timed), and about 0.6 s is taking the rows
     in. A first request after a deploy on a store that size waits about 3 s from a laptop
     (from Vercel, next to the database, expected less, not measured), and is never refused for
     it. The requests that arrived together each held a connection while they waited (they
     came before the load was marked); only later ones wait without one.
  3. *Failures without a SQLSTATE.* The move now answers `reason: failed` for any error, with
     `code: app` and the message, and `ingest` names the resource and row in every error
     (proven: `attendances orphan: No group for sessions session-nowhere`).
  4. *A failing sync after an import.* Every request took the exclusive lock to try again, and
     so did every health probe. Now a failed sync is tried at most every 30 s per instance at
     the same `seq`; meanwhile requests answer 503 `unavailable` at once without the lock
     (7, 2, 2 ms) and health reports `engine.sync: { ok: false, message }` and
     `writable: false`. `move --back` serves again from `store_rows` (proven: reads 200). The
     runbook says what the operator does (operations.md, "Moving to the typed store").
  5. *Foreign keys left `NOT VALID`.* `validate_typed_checks` now validates all 18 (the 17 of
     `typed_store_keys` and `attribute_changes_group_id_fk`) besides the 10 checks: 28
     statements, each under `SHARE UPDATE EXCLUSIVE`, so writes go on. Applied on the Neon
     branch with the other eleven migrations.
  6. *Migration files rewritten after they were written* (`typed_store`, about 466 lines, and
     nine lines of `open_championship_scopes`; and in this stage `validate_typed_checks`, item
     5): no shared database applied them. None of the
     six typed migrations is on any pushed branch (checked against every remote branch on
     2026-12-08; this branch was never pushed), so no preview, `dev` or production ran them;
     the only databases that did are PGlite folders and two Neon child branches (stage 3's and
     this stage's), both deleted. **From the merge on, all of them are frozen** (rule 4 of
     "Migrations and rollback" now says so for any file a shared database has applied).
  - Two processes, one database (P1 and P2, pool of five each, `READ_SCOPE=on`):
    - (a) Both warm; a write by the previous build (engine set to `rows`), then P1 reads and
      syncs: P2 serves the synced row; P2 writes the same row (204, 350 ms), P1 sees it. Back,
      a write on `rows`, move again (2.2 s): P2's write to the same row lands (204), both see
      both writes; `verify` the same. Nothing stale, nothing lost.
    - (b) Five writes to five groups and two reads at once on P1, ten rounds: all 204/200,
      550-650 ms a round. No hang.
    - (c) The same new address claimed by P1 and P2 at the same moment, six tries: each time
      one 204 and one 409, and one row holds it.
    - (d) Another session holding `store_changes` exclusively for 9 s, P2's guard at 3 s: the
      read behind the stuck write answered 503 `unavailable` at 3.1 s (`store.guardTimeout`
      logged), the write 204 once the lock went, the next read 200 in 90 ms.
  - Docs corrected: the feed text (removals), "a refused move answers failed" (now any
    failure, with the row), and why a second move numbering from 1 is harmless.
  - **Still never run**: the API on Vercel next to the database (all timings above include a
    laptop's round trips); more than two instances; a store of production's real size (the 60×
    copy repeats the seed's shape); the move and the sync on that larger store; an Instant
    Rollback for real; the stage 4 proofs on Neon (PGlite only since stage 3).

- 2026-12-08: **the workflow fixes, OAuth for agents and package 7 merged into `main`**
  (`a015e07` from `ci/lint-memory`, `529c1be` from `claude/backend-oauth-agents-a460e3`,
  `bfc7df7` from `claude/backend-typed-store-cc6ebd`), on the owner's word. OAuth was reviewed
  independently and its fixes read; the typed store was reviewed twice, and its last round of
  fixes is the session's own report (the entries above), not read by a third reviewer. Only
  this document and the roadmap conflicted. On `main` after the merge:
  `pnpm install --frozen-lockfile`, `pnpm lint`, `turbo run build typecheck` (9 of 9 tasks, one
  at a time: the machine was short of memory) and `pnpm db:check` (`shape.ok`) pass. Not
  pushed. The store still runs on the `rows` engine with `READ_SCOPE` off: the move to `typed`
  is its own step ("Typed store"), first on Neon `dev`, on the owner's word. Still never run:
  the three together on a deployment, a real agent connector, the release to production.

- 2026-12-08: **production is live on the real API** (`1530924`, the owner's word at each
  step). `https://app-fut-beta.vercel.app` (web) and `https://app-fut-api.vercel.app` (API),
  Neon `production` on the Free plan, Google only, invite only (`SIGN_UP=invite`,
  `FOUNDERS`: pull request 4, `apps/api/src/invite.ts`).
  - **The first release** (`release.yml`, run 48103710766, second attempt: the first started
    before the values were set and skipped, as designed): pre-release branch, six migrations,
    API deployed and promoted, web built, deployed and promoted, every health step passed.
    Afterwards both addresses answered `current` for the commit and the web address
    `forward: vouched`. The rollback steps did not run and have still never run.
  - **The data**: the real group only (Fut Macacos, from `createMacacosSeed`: 478 rows, 54
    people, 7 days, 14 matches) and its 33 photos as files. Made by seeding a throwaway local
    store, exporting, cutting the file down to that group (no row kept names anything left
    out; the invented organizer's membership dropped) and adding the photo files; rehearsed
    into an empty local store first; loaded with `import`. `SEED_ALLOWED` was never set.
  - **The store started on `typed`**, as a store set up empty does ("Moving to the typed
    store"): there was no move to make. `verify` after the import: `The same.`;
    `store_rows` is kept current. `READ_SCOPE` is unset.
  - **Rehearsed locally before** (the pull request's build, PGlite, the owner signing in):
    the sign-in page drew Google alone; Google accepted the client; an account with no player
    got the invite page and `401` on every read; an operator's claim link showed the profile
    and confirming it opened the app as that person.
  - **Found**: a group address that does not exist renders a blank page instead of "not
    found"; the sign-in page's description still mentions email with the email way off; Google
    is in "Testing", so each person invited must first be listed as a test user there, until
    the app has a privacy policy page and is published.
  - **Not run**: the owner's first sign-in on production (the claim link is made); the photos
    seen in a browser on the real API; `FOUNDERS` (its value is Sensitive and unreadable
    back: the first `createGroup` in production tells); a real agent connector; a rollback;
    the nightly export (no bucket yet).

## Running it locally

Two processes: the API on PGlite, then the web app pointed at it. Any long random
`ADMIN_TOKEN`, `AUTH_SECRET` and `FORWARD_SECRET`; ports 3001 and 3000 here (PowerShell).

1. **The API**, from `apps/api`. PGlite is one process, so migrate **before** starting it (or
   stop it first), with the same `DATABASE_URL`:

   ```
   pnpm build:development        # or `pnpm build`: a development build logs emailed links
   $env:DATABASE_URL = 'pglite://./.data/pglite'; node scripts/migrate.mjs
   $env:PORT = '3001'; $env:ADMIN_TOKEN = '<token>'; $env:AUTH_SECRET = '<long random>'
   $env:AUTH_URL = 'http://localhost:3000'; $env:FORWARD_SECRET = '<long random>'
   node dist/node.mjs
   ```

   `AUTH_URL` is the web app's address: links and return addresses point there.

2. **The web app**, from `apps/web`, in a second terminal:

   ```
   $env:API_URL = 'http://localhost:3001'; $env:FORWARD_SECRET = '<the same>'
   $env:VITE_PROTOTYPE = '0'; pnpm dev
   ```

   or a production build: `pnpm build`, then `$env:PORT = '3000'; node .output/server/index.mjs`
   with the same `API_URL` and `FORWARD_SECRET` (and `VITE_PROTOTYPE` only at build time).

The prototype needs neither: `pnpm dev` with `VITE_PROTOTYPE` unset runs `apps/web` alone.

A production build of the API has no email without `RESEND_API_KEY` and `EMAIL_FROM`, so
locally the ways in are a claim link and any provider configured; a development build writes
emailed links to its log instead.

In a third terminal, from `apps/api`, with the same `ADMIN_TOKEN`:

```
$env:APP_URL = 'http://localhost:3001'     # or the web app's, which passes /api on
node scripts/backend.mjs health               # 503 `behind` until the migrations are applied
node scripts/backend.mjs setup
node scripts/backend.mjs person Ana Silva     # prints her claim link
node scripts/backend.mjs people
node scripts/backend.mjs link <playerId>      # a new claim link for someone without an account
node scripts/backend.mjs link <playerId> --rebind   # moves a player to whoever opens it
node scripts/backend.mjs export --out backup.ndjson
```

A claim link (`/entrar/vincular#...`, single use, 7 days) asks whoever opens it to sign in, then
makes their account that player. `.data/` (in `apps/api`) is ignored by git; deleting the
folder starts over. Stop both servers when done. After changing `schema.ts`: `pnpm db:generate` (from the
root), read the SQL it wrote, `pnpm db:migrate`.
