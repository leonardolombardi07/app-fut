# Backend: plan and working agreement

The design of the real backend, what is decided, and what was built and proven ("Status").
Written on 2026-12-07; production has run on it since 2026-12-08. `docs/architecture.md` stays the
source of truth for the app as it is; running it day to day is `docs/operations.md`; what is open
is `docs/roadmap.md`. Every session that lands a piece of the backend updates this file.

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

- **Contract** (`packages/domain/src/contract.ts`): every command and resource, with Zod schemas.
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
- **Store** (`store.ts`): the contract's rows in Postgres, each command run by the prototype's
  handler and stored as a diff in one transaction, with a command log and a change feed. Two
  engines behind the same exports: `typed` (a table per resource, per-scope locks), which
  production started on, and `rows` (one table, one lock), kept current until release N+1 stops writing it and N+2 drops it
  ("Typed store"). Scoped reads are off (`READ_SCOPE`). `backend.mjs export` (paged
  `GET /api/admin/export`) is the lossless way out, and `import` the way in (`transfer.ts`).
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

## The backend as its own app (decided 2026-12-07, built by package 8)

"Shape" above is what exists since package 8. Packages 1 to 6 had put the server inside
`apps/web`, against `docs/architecture.md` sections 3 and 4; the owner asked for it to be
decoupled, and package 8 returned to them.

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

What the move must not lose:

- **Two deployables can disagree.** Health (`current`, `behind`, `ahead`) and the row-shape
  check belong to the API. A release is: migrate, the API, the API says `current`, then the web
  app; a rollback covers both (`docs/operations.md`, "Deploying").
- **One request id across the hops** (browser to API, the web app's server to API), or
  requirement 2 breaks.
- **Whatever sits between the browser and the API passes everything through**: `Set-Cookie`, the
  host the auth layer sees (the sign-in link and Google's redirect are on the web app's address),
  uploads, ranges, and the agent endpoint's stream, unbuffered.
- **No server code in the browser's files**, and none in the web app's server build either.

**Where the API runs (the owner, 2026-12-07): a second Vercel project, as a named interim.**
`docs/architecture.md` section 14 says Docker containers on AWS ECS Fargate in sa-east-1 and rejects
serverless functions; the owner chose Vercel for now ("Alright, lets go with Vercel") because
previews and the release pipeline carry over and nothing long-running exists yet. The way out: the
API is a plain Node app with no host's API in its code, so moving is a change of deploy, and it
moves to containers when the worker (queue, scheduled jobs) is built, which Vercel cannot run.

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
| `scope.ts` (`readerOf`, `visibleTo`, `mayReadFile`, `feedScopes`) | who reads which rows, files and changes, with `READ_SCOPE=on` (off today) | the field-level rules of architecture.md section 10 |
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
kind of mistake. Facts were checked that day against the vendors' own pages. Package 3 built it;
"Status" says what has been seen and what has never run.

### Four things change, each with its own way forward and back

| What changes | Forward | Back |
| --- | --- | --- |
| Code | a deployment | Vercel Instant Rollback: seconds, and it touches no database, so it is safe only under rules 1 and 2 |
| Table shape (DDL) | a versioned SQL migration, generated from the schema, reviewed, committed | a failed file leaves nothing (it runs in a transaction); a wrong one is corrected by a new migration; the branch taken before every production run is the fallback |
| Row shape (the contract's JSON rows: today the most frequent change, since every contract field lives in the row's JSON) | a contract change spread over two releases, and row upgrades through the write path | the same two-release rule; never a script that edits `store_rows` behind the store |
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
  column dropped or renamed in one step). Configured in `.squawk.toml`. **Never run**: no pull
  request has carried a migration yet, so its version, flags and the rules it raises on these
  files are unchecked.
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
  `pnpm install` and the builds never see one. The rehearsal has **never run**.
- **Preview deployment** (`preview.yml`): its own Neon branch `preview/pr-N`, made and migrated
  by the workflow, which then builds with `VITE_PROTOTYPE=0` and deploys to Vercel with that
  branch's address; deleted when the pull request closes. It is cut from a `preview` branch
  that holds seed data only (`seed-preview.yml` rebuilds it): previews are opened by more
  people than production data should reach (there are minors in it). The workflow makes the
  branch instead of Neon's Vercel integration, which parents previews from the project's
  default branch (`production`).
- **`main`** (`release.yml`): one job, never two at once and never cancelled: check; when the
  release carries a migration or a row upgrade (judged against the commit production reports
  on `/api/health`, not against the push before; unknown counts as yes), a branch of
  `production` named for the commit,
  expiring in 7 days (the state before it, to inspect or restore from; only then, because a
  project holds 10 branches); migrate `production`; build and deploy without giving it the
  address (`vercel deploy --prebuilt --prod --skip-domain`); run its row upgrades; ask its
  `/api/health`, which must say `current`, be this commit, have no upgrade pending and be
  writable, or the job fails with production untouched; promote; ask the public address the
  same, and roll back if it does not answer so. Vercel's own deploy of `main` is off, so no
  release goes out ahead of its migration. The rollback steps have **never run**.
- Every job that needs a secret skips with a notice naming what is not set.
- **A database behind its build** (a migration the build expects is not applied) makes the build
  answer 503 `behind` instead of running on tables that are not there; it asks again at most
  every 2 s and serves as soon as the migration is there. **A database ahead of its build** is
  normal, the state between "migrate" and "deploy" and after every Instant Rollback: the build
  serves, and health says `ahead`, which is not a failure. The build knows what it expects
  because the names of the migration folders are compiled into it (`__BUILD__`,
  `apps/api/src/build.ts`); the comparison is by name, as a set.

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
export carries accounts and agent grants, never a session or a token (`docs/operations.md`,
"Export and import"). The typed store shrinks that list.

Restoring on Neon, as it really goes (seen on the `dev` branch): the kept branch has no compute
until one is added (`neon branches add-compute`), so it cannot be read before that; and the
kept branch becomes the **parent** of the restored one, so it cannot be deleted while the
restored branch lives. Every restore therefore spends one of the project's 10 branches for
good, until the branch is reset or recreated from an export. On Windows the CLI's `^self` is
eaten by the shell: name the branch itself (`production@<time>`).

### What it costs and what the owner decides

- Neon's Free plan keeps **6 hours** of history (1 GB of changes) and one manual snapshot; Launch
  keeps up to **7 days**; Scale 30. Both Free and Launch allow 10 branches a project.
  `production` is on Free, by the owner's choice for now, with real people's data in it: six
  hours is shorter than a night.
- A scheduled export to object storage is the backup outside Neon: `.github/workflows/export.yml`
  runs it nightly once the owner has chosen a bucket (any S3-compatible one) and set its secrets.
  No bucket is chosen, so it skips, and the only copy outside Neon is one made by hand.

## Typed store (package 7)

Release N of three, running in production, which started on `typed` (a store set up empty).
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
- **One table per resource** (named after the resources in snake_case: `players`,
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
  (about 3 s from a laptop to Neon, mostly round trips; "Status", package 7) and is never refused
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
  ever served a shared database without it (the typed migrations had been applied only by
  throwaways), so no instance anywhere holds a cache from before one. Without it, a warm instance served
  rows from before a sync and refused writes to them (500), and after move, back and move
  again its stale version 1 passed the version check and overwrote a newer row (reproduced
  before the fix).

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
    ("Status", package 7), but nine web screens still read rows outside the caller's groups through
    the lists and would go blank: the network feed (`descobrir`), goalkeeper offers
    (`goleiro`), a public championship opened by a signed-in non-member (`/c/$address`: the
    public header is sent only when signed out), the invite link (`/i/$inviteId`: `invites` are
    the group's), network cards, finding a person by code (`people.ts`), a venue's agenda and
    activity, and a career after leaving a group. Each moves to a named query or a read by id;
    then `READ_SCOPE=on` in every environment, and the switch goes in a later release. This is
    required before a second group or open sign-up.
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
  `rows_current = false`; `rowShape.writes` rises above what the build before N reads (the
  code is at `{ reads: 3, writes: 1 }`, `store.ts`: `reads` took 2 for usual days and 3 for the
  goal limit, so later releases raise `writes` to 2 and then 3); the export's `rows`
  part and the import read and write the typed tables (`ingest`), and `verify` compares the
  export instead of `store_rows`.
- **N+2**: the `rows` engine in `store.ts` (`rowsWrite`, `rowsRead`, its `catchUp`, `dbOver`,
  the `UseTyped` switch and the dispatch), `syncTyped` and the behind detection,
  `rowsDigest`, `moveToTyped`, `store_meta.engine`, `typed_seq` and `rows_current`, and, by a
  contracting migration, the tables `store_rows` and the column `store_changes.resources`
  (replaced by `keys`).

### Seen from outside

- **Paths, contract and wire format** did not change with this package, nor did the row shape.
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
   Also unsorted, so their order differs between engines: `groupTies`, `groupOverview`'s
   championships and `playerProfile`'s groups.
10. The Neon proof used a fresh database on a child branch of `dev` with the seed. Moving real
    data was never run: production started on `typed` and had nothing to move.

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
    confirm ("Status").
  - **Who may grant.** A signed-in person with a player who is not a minor. No agent grants for
    a teen account (`ageBand: 'teen'`): refused at consent and again on every token check, so a
    grant made before an account became a minor's stops too. Guests may grant; the agent then
    has exactly their role's permissions. No grants for minors is confirmed; guests granting is
    the owner's to confirm ("Status").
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

## Sign-in

The ways in and the account-to-player rule are in "Shape"; the variables in "Configuration"; the
owner's setup and invite-only sign-up in `docs/operations.md`, "Sign-in". Better Auth is pinned
exactly and runs on the `Database` seam through Drizzle's `pg-proxy`; its tables and ours are in
`auth-schema.ts`, made by `migrate.mjs` (its CLI is never run).

- **One person, one account.** Google joins an existing account only when it vouches for the same
  email; the OpenID Connect provider only for `OIDC_LINK_DOMAINS`, otherwise it only makes new
  accounts; an unverified email neither joins nor makes one. Better Auth's own linking endpoints,
  `get-session`, ID-token sign-in and its GET verify route are shut. Provider tokens are not kept.
- **Claim links** are hashed, single use, 7 days. Made by the operator, or by an organizer
  (`roster.edit`) of the guest's **home group** (the group of its earliest membership, so a group
  made later cannot take a guest over; if the home group removes them, the next earliest takes
  its place). Always refused for a minor. Refused for a player that already has an account,
  unless the operator passes `--rebind`, which ends the old account's sessions. Age band and (for an
  organizer's link) account kind are checked again at use. Taking one runs `claimProfile`.
- **Emailed links** last 10 minutes, stored hashed, spent atomically and only by our own POST
  (`/api/account/verify`, Origin checked) after a button, so a mail scanner spends nothing and no
  other site can sign a visitor in. Asking answers the same for any address. Limits: 1 a minute,
  5 an hour and 10 a day per address, 5 asks a minute per caller, a total for the deployment; 20
  provider callbacks and 10 provider starts a minute per caller.
- **Sessions** last 60 days from sign-in and are never extended by use; each is listed on
  `/entrar` and can be ended. Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` with the
  `__Secure-` prefix on https. Origin is checked on every write to `/api/auth` and
  `/api/account`; `/sair` refuses a cross-site request and clears the cookies even when the
  server's sign-out fails.
- **Return after sign-in**: `return-to` (15 minutes) takes a path on this site only, at most 512
  characters, never `/api`, `/sair` or a sign-in page (a claim link excepted). A claim link's
  secret never goes in a cookie: it waits in `localStorage` for the same quarter of an hour.
- **Age** is asked at sign-up (the owner, 2026-12-08), as a whole birth date: 18 or more is an
  adult, whose date is kept; 12 to 17 a minor (`ageBand: 'teen'`), whose date is not kept; under
  12 refused (LGPD art. 14: no parent's consent can be taken yet). Rules: `signUpAgeOf`,
  `player.ts`. Nothing checks the date someone types about themself.

## Public addresses and link previews

- A championship and a pelada may have an address (`slug`, `setCompetitionAddress`,
  `setSessionAddress`): `/c/{id or slug}`, `/p/{id or slug}`;
  the id always works. Rules in `@repo/domain` (`address.ts`): 3 to 40 lowercase letters, digits
  and single hyphens, not reserved, never shaped like or equal to an id, unique across both,
  deleted ones included. A new season does not inherit it. The other way round too: creating a
  championship, a pelada or a season refuses an id that is already someone's address. A
  cancelled pelada's address can be removed, and only removed.
- **An address once used is its owner's for good** (`formerSlugs`): it redirects (307, since it
  may be taken back) to the current one. Former addresses never expire.
- A stranger at `/p/{id}`, an unknown address or a deleted pelada gets the same generic page;
  only the chosen address shows the pelada's name, and a stranger never learns the id.
- Previews are rendered by the web app's server (`apps/web/src/lib/link-preview`): `og:`, Twitter
  and canonical tags (absolute from `VITE_SITE_URL`, else the request's origin, never
  `x-forwarded-host`), and for a championship a 1200x630 picture at
  `/og/c/{id}/{version}.png`, the version a hash of what is drawn (`layoutVersion` in
  `preview.ts`: bump it when the drawing changes). A kept picture is served for one minute
  after the API last confirmed the championship is still shown. Another version answers 302 to
  the current one; the picture itself is `immutable` for a year and kept in memory (64 per
  instance).

## Work packages

All are built ("Status"). Each was one session on its own short-lived branch, cut from the branch named in its brief, ending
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
7. **Typed store** (Fable). Tables per resource, constraints, per-scope locks, scoped reads.
8. **The API as its own app** (Fable). The server moves out of `apps/web` into `apps/api` (see
   "The backend as its own app"), before package 7.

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
- A push to `main` is a production release (`AGENTS.md`).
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

One entry per package or milestone: what was built (its design is in the sections above), what
was proven, what was never run, and what is left for the owner. The step-by-step log is in git
(`git log -p -- docs/backend.md`, last full version at commit `252f6e8`).

### Never run, as of 2026-12-08

- The release workflow's rollback steps, and so a rollback or an Instant Rollback for real.
- Squawk and the migration rehearsal (no pull request has carried a migration): watch the first.
- The nightly export (no bucket) and an uptime check.
- A real Claude or ChatGPT connector on `/api/mcp` (only the MCP SDK's client).
- Email sign-in with a real Resend account (no sending domain).
- The typed store's releases N+1 and N+2, and `move` on real data.
- A chat app (WhatsApp) fetching a shared link; real-time across two real devices.
- A visitor's "every other list is empty": sampled on nine lists, not all thirty-two.
- A person who signs in with Google first and later by email (matters once email is on).
- `/api/account/verify` calls Better Auth directly, so Better Auth's limiter does not count it:
  what protects a link is its secret (about 190 bits) and the API's own limits.

### Package 1, core wiring (2026-12-07)

- **Built**: the client of the real API (`apps/web/src/lib/data`: `real-api.ts`; `signals.ts`
  polls the change feed every 1.5 s signed in, 5 s as a visitor, not while hidden; `send.ts`
  retries a lost answer under one command id), the `/app` guard, `/entrar`, `/sair`, PGlite for a
  `pglite://` address.
- **Proven** on a production build with PGlite: first run on an empty database, a championship
  played end to end, a second client told of each change and the writer not, a visitor reading
  one championship and writing nothing, a repeated command id and a refused command storing
  nothing, a killed server losing nothing.
- **Open**: `/dev` and `/i/...` still exist in a real build; the server ignores `?w=` on a photo;
  a visitor's `players` include whoever the championship's rows name, organizers who recorded
  events among them (names only). The pause of polling in a hidden tab was never exercised.

### Package 2, observability (2026-12-07)

- **Built**: how to use it is `docs/operations.md` (request line, `store_events`, health,
  `backend.mjs find`, browser reports).
- **Proven**: a refusal's code in the UI found by `find`; a real 500 kept with its stack; no
  name, token, body or connection string in any line; telemetry bounds (429, 400).
- **Open**: a command that timed out on the client (20 s) shows no code. Never exercised: an
  error-boundary report, `sendBeacon` on closing a tab, the failure notice at 360, 768 and 1920.

### Package 3, migrations, environments, CI and previews (2026-12-07, reviewed)

- **Built**: "Migrations and rollback", the five workflows, `.squawk.toml`, `.env.example`.
- **Bug found on Neon**: `json_to_recordset($1::json)` works on PGlite and fails on the
  `postgres` driver, which JSON-encodes a parameter cast to `json`; every command would have
  failed in production. A JSON parameter goes as `($1::text)::json`.
- **Review** found a data-corruption path (a warm instance writing against the timeline a restore
  had dropped) and six smaller defects; fixed ("The store must notice a restore", the replay's
  `sameEpoch` and `idMismatch` refusals, the import marker, invalid indexes, redacted rehearsal
  output).
- **Proven** on PGlite and Neon: the first migration equal to the old `createTables`; two
  migrators at once; a failing and a no-transaction file; lock and statement timeouts; a photo,
  export, import and export identical; row shape `outdated`; health `ahead` and `behind`; a row
  upgrade run once; a restore and replay with the same ids, warm instances included.
- **Never run**: an older build against a newer database (`ahead` was produced by hand); the
  browser's reaction to a new epoch; a handler whose id count changed between builds; an import
  crashing inside a piece.
- `dev` was deleted and made again from `production` after the restores and holds no data of
  its own.

### Package 4, custom addresses and link previews (2026-12-07, reviewed)

- **Built**: "Public addresses and link previews"; the setting on a championship's rules and a
  pelada's settings.
- **Proven** on a production build with PGlite: set in the UI and opened signed out; the tags and
  the picture (about 1.1 s cold, 7 ms after); the visitor API under an address returning that
  championship and no player, group, membership or session; refusals; old addresses redirecting;
  return to `/p/...` after sign-in, hostile paths refused.
- **Never exercised**: a signed-in non-member opening `/p/...` in the browser; the whole sign-in
  return in one browser.
- **Open**: a pelada's address belongs to one day, so a weekly pelada needs a new one each week
  (an address for the group's series is the likely next step); until reads are scoped the browser
  checks membership too before going on from `/p/...`.

### Package 5, agent access (2026-12-07, reviewed)

- **Built**: "Agents"; migration `agents` (`store_commands.channel`, `client`, `store_limits`).
- **Review fixes**: a dry run showed every party's money; a thrown tool error went unrecorded; an
  import dropped `channel` and `client`; a retried confirmed command answered 409; missing
  money, trust and destructive flags; an address taken from headers anyone can set; a
  confirmation key derived from a short `ADMIN_TOKEN`.
- **Decided there**: `setAttributes`, `saveAttributes`, `setPlaystyles` (organizers' ratings,
  undone by another edit) and `markPresence` (charges are `finishSession`'s) stay unflagged;
  `start_session_match` stays a direct tool even with `keepAsTeams`, which moves lineups but
  deletes no team.
- **Proven** with the MCP SDK client on PGlite and Neon as an organizer, a member and nobody
  (scoping, dry runs, confirmations, rate limits, money visibility).
- **Never provoked**: a tool that throws; an MCP call while a store is importing or `outdated`; a
  short token refusing confirmations; an effect changing between dry run and confirmation;
  concurrent agents on the `postgres` driver. Not exercised: a minor shown to an organizer, and
  minors in a public championship (the whitelist is package 1's, unchanged).
- **Open**: the visitor's championship page reads the whitelisted lists, not the `championship`
  query (one whitelist, a follow-up); a 2025-era MCP client is named by its User-Agent;
  elicitation per sensitive action is not built; `pnpm --filter @repo/api-client generate` writes
  `openapi.json` but exits 1 on a stale test (tests are off).

### Package 6, real sign-in (2026-12-07 to 08, reviewed)

- **Built**: "Sign-in"; Resend over HTTP (`sendEmail`, `email.ts`); accounts in the export
  (format 2), never sessions or tokens; the screens `/entrar`, `/entrar/confirmar`,
  `/entrar/perfil`, `/entrar/vincular`.
- **Review** (1 high, 3 medium, 9 low) answered: home-group claim links, links spent only by our
  POST, OIDC joining only listed domains, a deployment-wide email total. Also `addPlayers`
  refuses a taken id.
- **Proven** with stand-ins for Resend and an OIDC provider on PGlite and a Neon branch: the whole
  flow, claim links and `--rebind`, limits, cookies, hostile returns, age bands, no address or
  secret in any log, an export's people signing in again as the same player.
- **Never exercised**: the development email adapter under `pnpm dev`; two browsers racing for
  one claim link; `AUTH_COOKIE_DOMAIN`; the daily email total; `/sair` when Better Auth's
  sign-out fails.
- **Open**: bot protection on asking for a link (a challenge vendor is the owner's choice);
  children's accounts with a parent's consent and guardian links; a minor turning 18 stays
  `teen`; `store_sessions` is no longer used but stays until its own migration (the export still
  carries it); Google accepts no wildcard return address, so it is off on previews; the first
  script grew by about 1.2 KB gzip.

### Package 8, the API as its own app (2026-12-08, reviewed)

- **Built**: "The backend as its own app"; `championship` gained `address`, `formerAddress`,
  `timeZone`, `venueName`, and `sessionAt` is new.
- **Review fixes**: a wrong `FORWARD_SECRET` silently put every visitor in one count (now
  `forward` in health and the release gate); link previews spent the visitor's rate limit; the
  forward's timeouts and logs; the web functions' region in the build; an unreadable API answer
  read as "not found"; a 413 that left its body unread poisoned the web app's connection pool (the 413 now says
  `connection: close`: keep it);
  `joinByInvite` could overwrite any player's row by naming its id, and other commands could take
  a removed membership's id (`refuseTakenIds`).
- **Proven** with production builds of both apps on PGlite and Neon, everything through the web
  origin (several `Set-Cookie`, uploads, `Range`, request ids, share pictures, API down), and
  the Vercel function loading on its own. The API bundle is about 13 MB.
- **Known limit**: a preview's database address is plain text in its deployment's settings
  (`docs/operations.md`, "Limits worth knowing").
- **Never exercised**: the 8 s timeout of `ask.ts`; a long-lived stream through the forward;
  the API-down page in a browser.

### OAuth for agents (2026-12-08, reviewed)

- **Built**: "Agents", "OAuth for agents"; migration `oauth_agents` (seven `auth_oauth_*`
  tables); export format 3 carries grants (clients and consents, never a token); `/conectar`.
- **Bugs found**: the web forward's server `fetch` says `sec-fetch-mode: cors`, so the provider
  answered a browser with JSON (stripped on authorize); Better Auth's Drizzle adapter JSON-encoded
  `jsonb` twice on the `postgres` driver (written as `($1::text)::jsonb`).
- **Review fixes**: a global registration cap anyone could fill; no sweep of spent tokens and
  unused clients; step-up losing `offline_access` and looping; a token with no `resource`;
  import of a client whose user comes later; framing of `/conectar` and `/entrar`.
- **Proven** with a stand-in MCP client (the SDK's own discovery, registration and PKCE): 65
  checks on PGlite and Neon and the consent flow in the browser before the review; 66 on PGlite
  after its fixes.
- **Never run**: a real connector; a Client ID Metadata Document; `API_PUBLIC_URL`; the Allow
  button's last redirect; the step-up notice and anti-framing headers in a browser.
- **For the owner to confirm**: guests may grant, with their role's permissions; `sensitive` is
  its own scope, off on a first consent and on (with a line saying so) when a connected client
  asks for more; anonymous `/api/mcp` answers 401 when sign-in is configured; `offline_access`
  lets a grant outlive the browser session (30 days unused); an unverified client's name is shown
  as it gave it. (No grants for minors is confirmed.)

### Package 7, typed store (2026-12-08, reviewed twice)

- **Built**: "Typed store", release N; scoped reads off.
- **Proven** on PGlite: every list and named query the same on both engines, refusals for
  strangers, moves back and forth with `verify` the same, imports (one abandoned half way), a
  build on `rows` writing while the store is `typed` and N catching up, an open championship (its
  games cannot be operated: the handlers refuse, "This competition has no organizer").
- **Proven** on Neon (a child of `dev`, from a laptop, so every statement pays the round trip;
  next to the database a write's four extra statements cost about 4 ms):

  | | `rows` | `typed` |
  | --- | --- | --- |
  | one write alone, p50 / p95 | 166 / 193 ms (6 statements) | 243 / 287 ms (10 statements) |
  | 20 at once, 10 per group | 2,756 ms | 2,079 ms |
  | 20 at once, one group | 3,101 ms | 4,075 ms |
  | a group's lock held 3 s: write to the other group / to it | - | 248 ms / 3,145 ms |
  | one command id sent 8 times at once | applied once | applied once |

  A move of 1,453 rows took 2.8 s. The first request on about 60,000 rows (37 MB) took 2.7 to
  3.8 s and none was refused; the next read 150 ms. Two processes on one database: no stale or
  lost write after sync and move, no hang, one winner for one address, a stuck lock answered 503
  at the guard timeout.
- **Reviews** found and fixed: caches stale after a sync or a move (`typed_generation`), a
  removed member breaking the move, a self-deadlock between the connection and the cache's guard,
  removals told to the wrong readers, the guard timing out during long work, a failing sync
  retried by every request, foreign keys left unvalidated. The last round of fixes was not read
  by a third reviewer.
- The typed migrations were edited in place before any shared database applied them; they are
  frozen now (rule 4). The `postgres` pool's `max` is 5.
- **Never run**: the full both-engines comparison on Neon since the open-championship change
  (PGlite only); timings from Vercel next to the database; more than two instances; production's
  real size; the move and sync on a large store; an Instant Rollback.
- **Open**: nine screens before `READ_SCOPE=on` ("Reading"); release N+1 after a week on `typed`,
  then N+2; the field-level read rules; loading per scope. The decisions under "For the owner to
  confirm".

### Production on the real API (2026-12-08)

- `https://app-fut-beta.vercel.app` (web) and `https://app-fut-api.vercel.app` (API), Neon
  `production` on Free, Google only, invite only (`SIGN_UP=invite`, `FOUNDERS`;
  `apps/api/src/invite.ts`). Decided and set up as `docs/operations.md` says.
- **The first release** (`release.yml`, `1530924`): pre-release branch, all 13 migrations, API then
  web, every health step passed, `forward: vouched`. The first attempt started before the values
  were set and skipped, as designed. Previews and their seed run too (pull requests 3, 4 and 5: the per-deployment `--env`, the
  alias and `--cwd apps/api` all work; pull request 3's preview ran both functions in `gru1`).
  Read back from Vercel that day: every Production variable of the API's project and the web's
  `API_URL` and `FORWARD_SECRET` are Sensitive, so `vercel pull` hands the release build no
  secret; the web project holds no database address or `ADMIN_TOKEN`. Not read back: the region
  the production functions run in.
- **The data**: Fut Macacos only (478 rows, 54 people, 7 days, 14 matches, 33 photos). Made by
  seeding a local store, exporting, cutting the file to that group and adding the photo files,
  rehearsed into an empty store, then `import`. `SEED_ALLOWED` was never set in production.
- **The store started on `typed`** (a store set up empty does), so there was no move; `verify`
  after the import: the same. `store_rows` is kept current. `READ_SCOPE` is unset.
- **Rehearsed locally before**: Google alone on the sign-in page; an account with no player got
  the invite page and 401 on every read; a claim link opened the app as that person.
- **Sign-out inside the app** shipped the same day (pull request 5).
- **Found, open** (`docs/roadmap.md`): a blank page for a group address that does not exist; the
  sign-in page still mentions email; Google is in "Testing".
- **Seen by the owner on production** that day: signing in with Google, the claim of their own
  profile, the group loading, the photos.
- **Not confirmed**: `FOUNDERS` by use (Sensitive, so unreadable; it was last changed before the
  API was deployed: the first `createGroup` in production tells).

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
