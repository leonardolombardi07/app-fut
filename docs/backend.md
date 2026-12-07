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

## Shape

```
browser (TanStack DB collections, optimistic commands)        agents (MCP, OAuth)
        |  /api/v1/{resource}   /api/v1/commands/{name}   /api/v1/changes   |  /api/mcp
        v                                                                   v
   apps/web server routes  ->  apps/web/src/lib/server  (http, session, store, public-view, admin)
        |                          |- rules: the handlers of @repo/mocks, run per command
        v                          '- contract: @repo/domain (commands, resources, permissions)
   Postgres (Neon, Sao Paulo; a branch per preview; PGlite file in local development)
```

- **Contract** (`packages/domain/src/contract.ts`): 153 commands and 39 resources with Zod schemas.
  It is the API for the web client and for agents alike. Final.
- **Server** (`apps/web/src/lib/server`): reached only by dynamic import from route files
  (`routes/api/v1/$.ts`, `routes/api/admin/$.ts`, `routes/entrar/$token.ts`), so none of it reaches
  the browser. The prototype build (`VITE_PROTOTYPE` unset) never calls it.
- **Store** (`store.ts`): **interim**. Contract rows as JSON text in one table, one lock for all
  writes, each command run by the prototype's handler on a private copy and stored as a diff in one
  transaction, with a command log and a change feed. Correct for a few groups; replaced by typed
  tables, per-scope locks and scoped reads (architecture.md section 8) without changing the
  contract. `GET /api/admin/export` is the lossless way out.
- **Sessions** (`session.ts`): **interim**. Operator-made sign-in links, an opaque token in an
  HTTP-only cookie, only its hash stored. Replaced by Better Auth (phone code, guests that claim,
  OAuth for agents).
- **Realtime**: **interim**. The client polls `GET /api/v1/changes?since=` (resource names, never
  data) and reads the changed lists again. Replaced by synced shapes (Electric) for members.
- **Public reads** (`public-view.ts`): a visitor without a session reads one championship, named in
  `x-public-competition`, and only what its public page shows. This is the first server projection;
  the named queries below generalize it.

## Seams that stay

| Seam | Today | Later |
| --- | --- | --- |
| `Database` in `sql.ts` (`query`, `transaction`) | `postgres` driver; PGlite for a `pglite://` URL | same |
| `execute` / `read` / `changesSince` in `store.ts` | generic rows + prototype handlers | typed tables + handlers per aggregate |
| `actorOf(request)` in `session.ts` | sign-in link cookie | Better Auth session or OAuth token |
| `subscribe` in `lib/data/signals.ts` | polling the change feed | sync engine |
| `wire.ts` | cookie and header names shared by client and server | same |

## Migrations and rollback

Added on 2026-12-07 at the owner's request: the best tools there are, and a way back from every
kind of mistake. Facts were checked that day against the vendors' own pages. What is marked
**to prove** is decided in direction but has not run yet; package 3 proves it on a Neon branch
and corrects this section where reality differs.

### Four things change, each with its own way forward and back

| What changes | Forward | Back |
| --- | --- | --- |
| Code | a deployment | Vercel Instant Rollback: seconds, and it touches no database, so it is safe only under rules 1 and 2 |
| Table shape (DDL) | a versioned SQL migration, generated from the schema, reviewed, committed | a failed file leaves nothing (it runs in a transaction); a wrong one is corrected by a new migration; the branch taken before every production run is the fallback |
| Row shape (the contract's JSON rows: today the most frequent change, since every contract field lives in `store_rows.data`) | a contract change spread over two releases, and row upgrades through the write path | the same two-release rule; never a script that edits `store_rows` behind the store |
| Data (a bug wrote wrong rows, a table was lost) | - | Neon instant restore to a moment, then the commands after it re-sent from the log; the export as the copy no vendor holds |

### Tools

- **Drizzle Kit** owns table shape. The tables are declared once in TypeScript (the schema file in
  `apps/web/src/lib/server`); `drizzle-kit generate` writes one folder per migration (SQL plus a
  snapshot) into `apps/web/migrations`, `generate --custom` an empty one for SQL written by hand,
  `drizzle-kit check` refuses two branches whose migrations do not commute. The v1 line is used,
  pinned to an exact version (its folder format has no shared journal file, so two pull requests
  do not conflict). Queries stay on the `Database` seam; Drizzle's query builder arrives with the
  typed store (package 7). **To prove**: the v1 release candidate on PGlite and on Neon.
- **One migrator**, `apps/web/scripts/migrate.mjs`, for every environment. It wraps Drizzle's
  migrator, which takes no lock and has no timeouts: it connects through
  `DATABASE_URL_UNPOOLED` (session locks and `SET` do not survive the pooler), holds
  `pg_advisory_lock` so two runs can never overlap, sets `lock_timeout` (5 s) and
  `statement_timeout` so a migration waits behind nobody for long and fails instead of blocking
  the app, prints one JSON line per file applied, and does nothing when no database is
  configured (the prototype deployment). The same files apply to a `pglite://` folder.
- **Squawk** lints every new migration file in CI and fails the pull request on what locks or
  rewrites a table (an index built without `CONCURRENTLY`, a constraint without `NOT VALID`, a
  column dropped or renamed in one step).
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
   way round, stop writing, then stop knowing. A guard makes a mistake loud instead of silent:
   `store_meta` carries the row shape's number, each build carries the one it was built for, and
   a build older than the store answers writes with 503 instead of stripping. The number is
   raised by the release that starts writing a field, not by the one that learns it, so rolling
   back to a release that already knows the field stays fully writable.
3. **Row upgrades go through the store.** Filling a new field in old rows, or reshaping them, is a
   function run by the migrator through `operate` (`store.ts`): it takes the write lock, gets a
   `seq`, lands in the change feed, so warm instances and open browsers learn of it. It is
   written to be run twice without harm and is recorded like a migration.
4. **A migration file never changes once on `main`.** A mistake is a new file.
5. **Every pull request with a migration says how it is undone** (which later migration, or
   "restore") and passes the rehearsal below before review.
6. **What cannot run in a transaction** (`CREATE INDEX CONCURRENTLY`) is its own step, outside the
   transactional run. **To prove** with Drizzle's migrator.

### The store must notice a restore

The instance cache moves only forward (`catchUp` reads `seq > cache.seq`). A restore moves the
store back while warm instances remember a later one, and their next write would be a diff
against rows that no longer exist. So `store_meta` gets an `epoch`; every catch-up reads it with
the rows; a different epoch, or a head `seq` below the cache's, drops the cache and loads again.
The restore steps end by changing the epoch. Browsers already handle it: a cursor ahead of the
store is answered "everything changed".

### Pipeline

- **Local**: PGlite. `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:check`. `createTables` and
  the DDL of `setup` go away; the first migration is exactly today's tables.
- **Pull request** (CI): `pnpm check`; `drizzle-kit check`; Squawk; a **rehearsal**: a branch of
  `production` that expires in a day, the migrator run on it (real data, real sizes, real
  timings), the schema diff posted on the pull request, the branch deleted.
- **Preview deployment**: its own Neon branch, migrated in the Vercel build, deleted when the pull
  request closes. It is cut from a `preview` branch that holds seed data only: previews are
  opened by more people than production data should reach (there are minors in it). **To
  prove**: Neon's Vercel integration parents previews from the project's default branch, so
  either that default is the seed branch or the branch is made by Neon's GitHub Action.
- **`main`**: one job, never two at once: check; when the release carries a migration or a row
  upgrade, a branch of `production` named for the commit, expiring in 7 days (the state before
  it, to inspect or restore from; only then, because a project holds 10 branches); migrate
  `production`; deploy; ask `/api/health`, which reports the migration applied against the one the
  build expects; anything but "current" rolls the deployment back and fails the job. Vercel's
  own deploy of `main` is turned off, so no release goes out ahead of its migration. **To
  prove**; the fallback is the migrator in the Vercel build under the same lock.
- **A database behind its build** (a migration the build expects is not applied) makes the build
  answer 503 `behind` instead of running on tables that are not there. **A database ahead of its
  build** is normal, the state between "migrate" and "deploy" and after every Instant Rollback:
  the build serves, and health says `ahead`, which is not a failure.

### When something goes wrong

| What happened | Do |
| --- | --- |
| A release misbehaves | Instant Rollback. Rules 1 and 2 make it safe. |
| A migration failed | Nothing was applied. Fix it in a new commit. |
| A migration applied and was wrong | A new migration forward. If rows were damaged, restore. |
| Rows are wrong (a bug, a bad command) | Restore `production` to the minute before (seconds; Neon keeps the replaced state as a branch); read the commands after that minute from the kept branch's `store_commands` and send again the ones that should stand (a command id is applied once); change the epoch. **To prove**: a command sent again must get the ids the server made for it the first time (kept in `minted`), or later commands that name them fail. |
| The database provider is gone | The export, loaded into any Postgres. It must first cover uploads and sessions (open since package 1). |

### What it costs and what the owner decides

- Neon's Free plan keeps **6 hours** of history (1 GB of changes) and one manual snapshot; Launch
  keeps up to **7 days**; Scale 30. Both Free and Launch allow 10 branches a project. Before real
  people's data is in `production`, move to Launch: six hours is shorter than a night.
- A scheduled export to object storage is the backup outside Neon; it comes with package 3.
- No database holds data worth keeping today (`production` was never set up, local folders are
  disposable), so there is no baseline to take: the first migration starts from nothing.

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
6. **Real sign-in** (Fable). Better Auth in the same Postgres: sessions, phone or link sign-in,
   guests that claim, OAuth for agents; replaces `session.ts` behind `actorOf`.
7. **Typed store** (Fable, later). Tables per aggregate, constraints, per-scope locks, scoped
   reads; data moved through the export.

## Rules for sessions

- Read `AGENTS.md` first; it binds. No tests are run or written. Finish with `pnpm check`.
- One heavy job at a time: never run two builds, never leave `pnpm dev` or a server running, no
  Docker. Check memory before a production build (`vite build` takes about 2 GB).
- Server code lives in `apps/web/src/lib/server` and is imported only dynamically from route files.
  After a build, `apps/web/.output/public` must not contain `pg_advisory_xact_lock` or `store_rows`.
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
| `VITE_PROTOTYPE` | build | `0` = talk to the real API. Unset = prototype in the browser. |
| `DATABASE_URL` | server | Postgres (pooled endpoint), or `pglite://./.data/pglite` for a local folder. Unset = the API answers 503; there is no fallback. |
| `DATABASE_URL_UNPOOLED` | migrator | The same database without the pooler: migrations need session locks and `SET`, which the pooler does not keep. Never used to serve requests. |
| `ADMIN_TOKEN` | server | Bearer token of `/api/admin/*`. Unset = those paths answer 503. |
| `VITE_SITE_URL` | build | The site's origin, for absolute links in previews. |
| `VERCEL_GIT_COMMIT_SHA`, `VERCEL_DEPLOYMENT_ID`, `VERCEL_REGION`, `VERCEL_ENV` | build and server, set by Vercel | Read into every log line and `/api/health` (`docs/operations.md`). Off Vercel the commit comes from `git`. |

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

## Running it locally

From `apps/web`, with a free port and any long random `ADMIN_TOKEN` (PowerShell):

```
$env:VITE_PROTOTYPE = '0'; pnpm build; Remove-Item Env:VITE_PROTOTYPE
$env:PORT = '3187'; $env:DATABASE_URL = 'pglite://./.data/pglite'; $env:ADMIN_TOKEN = '<token>'
node .output/server/index.mjs
```

In a second terminal, with the same `ADMIN_TOKEN`:

```
$env:APP_URL = 'http://localhost:3187'
node scripts/backend.mjs setup
node scripts/backend.mjs person Ana Silva     # prints her sign-in link
node scripts/backend.mjs people
node scripts/backend.mjs link <playerId>      # a new link for someone
node scripts/backend.mjs export > backup.json
```

Opening a sign-in link signs that browser in. `.data/` is ignored by git; deleting the folder
starts over. Stop the server when done.
