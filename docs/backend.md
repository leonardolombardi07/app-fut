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
  contract. `backend.mjs export` (paged `GET /api/admin/export`) is the lossless way out, and
  `import` the way in (`transfer.ts`).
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
| `migrate.mjs` + `apps/web/migrations` | the only way a table changes | same; Drizzle's query builder joins with the typed store |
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

- **Drizzle Kit** owns table shape. The tables are declared once in TypeScript (the schema file in
  `apps/web/src/lib/server`); `drizzle-kit generate` writes one folder per migration (SQL plus a
  snapshot) into `apps/web/migrations`, `generate --custom` an empty one for SQL written by hand,
  `drizzle-kit check` refuses two branches whose migrations do not commute. The v1 line is used,
  pinned to an exact version (its folder format has no shared journal file, so two pull requests
  do not conflict). Queries stay on the `Database` seam; Drizzle's query builder arrives with the
  typed store (package 7). It is `1.0.0-rc.6` of both packages, and `schema.ts` is read by Kit
  only, never by the server. The first migration is exactly what `createTables` made (compared
  on PGlite, catalog entry by entry); Kit's files are kept with LF line ends (`.gitattributes`),
  because a file's hash is part of its record.
- **One migrator**, `apps/web/scripts/migrate.mjs`, for every environment. It reads the files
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
4. **A migration file never changes once on `main`.** A mistake is a new file.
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
sign-in links and sessions made after the moment, and uploaded photos are not in
`store_commands`; they are in the kept branch, and are re-made by hand or copied from its
export. Package 6 (real sign-in) and the typed store shrink that list.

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
| `ADMIN_TOKEN` | server, operator's scripts | Bearer token of `/api/admin/*`. Unset = those paths answer 503. |
| `SEED_ALLOWED` | server | `1` lets `backend.mjs seed` fill an empty store with the sample data. Previews and local only, never production. |
| `MIGRATE_LOCK_TIMEOUT`, `MIGRATE_STATEMENT_TIMEOUT`, `MIGRATE_LOCK_WAIT` | migrator | `5s`, `60s`, and `600` seconds waiting for another migrator, unless set. |
| `MIGRATE_REDACT` | migrator | `1` leaves a failure's text out of its lines and keeps the SQLSTATE: set by the rehearsal. |
| `SHAPE_BASE` | `pnpm db:check` | The git ref whose `rowShape` this checkout is compared with. Unset = `origin/main`. |
| `APP_URL` | operator's scripts | The deployment `backend.mjs` and `migrate.mjs upgrade` talk to. |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | operator's scripts | Lets them reach a deployment behind Vercel's protection (a preview, a release not yet promoted). |
| `VITE_SITE_URL` | build | The site's origin, for absolute links in previews. |
| `VERCEL_GIT_COMMIT_SHA`, `VERCEL_DEPLOYMENT_ID`, `VERCEL_REGION`, `VERCEL_ENV` | build and server, set by Vercel | Read into every log line and `/api/health` (`docs/operations.md`). Off Vercel the commit comes from `git`. |

`.env.example` at the root names every one, with the secrets and variables GitHub Actions needs.
The build also compiles in `VITE_BUILD_COMMIT` and `VITE_BUILD_MIGRATIONS` (`vite.config.ts`);
neither is set by hand.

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
node scripts/backend.mjs health               # 503 `behind` until the migrations are applied
node scripts/backend.mjs setup
node scripts/backend.mjs person Ana Silva     # prints her sign-in link
node scripts/backend.mjs people
node scripts/backend.mjs link <playerId>      # a new link for someone
node scripts/backend.mjs export --out backup.ndjson
```

The tables come from the migrations. PGlite is one process, so migrate **before** starting the
server (or stop it first), with the same `DATABASE_URL`:

```
$env:DATABASE_URL = 'pglite://./.data/pglite'; node scripts/migrate.mjs
```

Opening a sign-in link signs that browser in. `.data/` is ignored by git; deleting the folder
starts over. Stop the server when done. After changing `schema.ts`: `pnpm db:generate` (from the
root), read the SQL it wrote, `pnpm db:migrate`.
