# Backend: design and working agreement

The design of the real backend and what is decided. `docs/architecture.md` stays the source of
truth for the app; running it day to day is `docs/operations.md`; what is open is
`docs/roadmap.md`. A session that changes the backend updates this file in the same commit. The
package logs, review notes and measurements that used to be here are in git
(`git log -p -- docs/backend.md`; the last long version is at commit `06cb62e7`).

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
- **Web app** (`apps/web`): pages only; lint refuses a database driver, Drizzle, Better Auth's
  server or an MCP server there. It reaches the API in two ways, both in `src/lib/api-link`:
  `forward.ts` passes `/api/*` (`routes/api/$.ts`), `/sair` and `/entrar/pronto` on as they
  came, and `ask.ts` asks named queries for the pages it renders on its server (`/c/{address}`,
  `/p/{address}`, `/og/c/{id}/{version}.png`, in `src/lib/link-preview`). The prototype build
  (`VITE_PROTOTYPE` unset) never calls the API and needs no API process.
- **Store** (`store.ts`): the contract's rows in Postgres, each command run by the prototype's
  handler and stored as a diff in one transaction, with a command log and a change feed. Two
  engines behind the same exports: `typed` (a table per resource, per-scope locks), which
  production started on, and `rows` (one table, one lock), kept current until release N+1 stops writing it and N+2 drops it
  ("Typed store"). Every read answers the four read rules ("Reading"). `backend.mjs export` (paged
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

## The backend as its own app

Decided by the owner on 2026-12-07 (requirement 6), built by package 8: "Shape" above is the
result. What keeps it so:

- **The paths stay** (`/api/v1`, `/api/admin`, `/api/health`, `/api/auth`, `/api/mcp`). A
  browser keeps calling the web app's origin, which passes `/api/*` on to the API: cookies stay
  first-party, there is no CORS, and a preview's web talks to that preview's API. A client that
  is not a browser on that origin (a native app, an agent) calls the API's own address. An
  agent's credential is an OAuth access token on `/api/mcp` only (`agentGrantOf` in
  `apps/api/src/channel.ts`, "Agents"); on `/api/v1` a bearer token signs nobody in.
- **Two deployables can disagree.** Health (`current`, `behind`, `ahead`) and the row-shape
  check belong to the API. A release is: migrate, the API, the API says `current`, then the web
  app; a rollback covers both (`docs/operations.md`, "Deploying").
- **One request id across the hops** (browser to API, the web app's server to API), or
  requirement 2 breaks.
- **Whatever sits between the browser and the API passes everything through**: `Set-Cookie`, the
  host the auth layer sees (the sign-in link and Google's redirect are on the web app's address),
  uploads, ranges, and the agent endpoint's stream, unbuffered.
- **No server code in the browser's files**, and none in the web app's server build either.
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
  and counted apart (`pages:`, 300 a minute) so crawlers rendering link previews keep theirs.
  `AUTH_IP_HEADERS` and `AUTH_TRUSTED_PROXIES` are gone.
- **`AUTH_URL` is required, and is the web app's address.** The API has no other way to know
  it, and the `VERCEL_URL` fallback would have been the API's own. A preview's API is given its
  web preview's alias by `preview.yml`.
- **Public pages ask by HTTP** (`ask.ts`): the web app's server sends the visitor's cookie and
  one request id per render, and stops waiting after 8 s, so with the API down a public page
  shows its error instead of hanging. The queries it asks are marked `forPages` and are not
  offered to agents; `sessionAt(address)` answers `member` (with the session's id), `moved`
  (the address it has now) or `visitor` (its name only when the address is its own chosen one).
- **What a build fixes is one value, `__BUILD__`, in `apps/api/src/build.ts`**: the commit, the
  migrations the build expects, and whether it is a development build (`build:development`, which
  writes sign-in links to the log instead of emailing them). `scripts/build.mjs` writes it.
  Messages come from `@repo/i18n/pt-BR/*` directly (`src/messages.ts`), not through Vite.
- **The version-skew rule**: the API of release N serves the web app of release N-1, between
  the two promotions of a release, for every page loaded before it, and after a web rollback.
  So the API only adds: a release never removes or renames a path, query, command, response
  field, cookie or header that the web app before it uses, and a new input is optional. What
  the web app stopped using goes one release later. The reverse never happens: the API is
  promoted first and rolled back last (`docs/operations.md`, "Deploying").

**Where the API runs (the owner, 2026-12-07): a second Vercel project, as a named interim.**
`docs/architecture.md` section 14 says Docker containers on AWS ECS Fargate in sa-east-1 and rejects
serverless functions; the owner chose Vercel for now ("Alright, lets go with Vercel") because
previews and the release pipeline carry over and nothing long-running exists yet. The way out: the
API is a plain Node app with no host's API in its code, so moving is a change of deploy, and it
moves to containers when the worker (queue, scheduled jobs) is built, which Vercel cannot run.

## Seams that stay

| Seam | Today | Later |
| --- | --- | --- |
| `Database` in `sql.ts` (`query`, `transaction`) | `postgres` driver; PGlite for a `pglite://` URL | same |
| `execute` / `read` / `changesSince` in `store.ts` | two engines behind them (`store_meta.engine`): `rows` (`store_rows`) and `typed` (`typed-store.ts`, a table per resource), both running the prototype's handlers | `typed` only (release N+2); handlers per aggregate |
| `@repo/mocks` `list-as-read.ts` (`listAsRead`, `mayReadFile`, `feedScopes`) and `row-scope.ts` (`scopeOfRow`) over `@repo/domain` `read-rules.ts` | who reads which rows, files and changes: the four read rules, on every request | the remaining field cuts of architecture.md section 10 inside a group |
| `actorOf(request)` in `session.ts` | Better Auth session cookie; on `/api/mcp`, an agent's OAuth access token through `agentGrantOf` (`channel.ts`) | the same |
| `app.ts` and its two entries (`node.ts`, `vercel.ts`) | Hono on Node; a Vercel function | the same app in a container |
| `forward.ts` and `ask.ts` in `apps/web/src/lib/api-link` | the web app's only ways to the API | same |
| `caller.ts` | the caller's address, believed from the web app with `FORWARD_SECRET` | same, with the container's proxy |
| `sendEmail` in `email.ts` | Resend over HTTP; the log in a development build | same |
| `declaredProviders()` in `auth.ts` | Google, one OpenID Connect provider from the environment | one entry per provider |
| `subscribe` in `lib/data/signals.ts` | polling the change feed | the vendor's signals, the poll as fallback (stage D2) |
| the `signals` port in `apps/api/src/signals.ts` | publishes after commit through `SIGNALS` (`appsync`, `fake`, none); signs the channel tokens | the vendor the trial chooses ("Signals") |
| `@repo/domain/wire` | cookie and header names shared by the browser, the web app's server and the API | same |
| `migrate.mjs` + `apps/api/migrations` | the only way a table changes | same; Drizzle's query builder joins with the typed store |
| `upgrades.ts` | the only way stored rows are reshaped | same |
| the export format (`transfer.ts`, `exportFormat`) | NDJSON: meta, rows, commands, sessions, files | the way data moves into the typed store |
| `s3.ts` (`s3Place`, `presign`, `credentials`) and `files.ts` | files in S3 when `FILES_S3_*` is set, signed by hand; else bytes in Postgres ("Files") | credentials from a role through OIDC; a CDN in front |

## Migrations and rollback

### Four things change, each with its own way forward and back

| What changes | Forward | Back |
| --- | --- | --- |
| Code | a deployment | Vercel Instant Rollback: seconds, and it touches no database, so it is safe only under rules 1 and 2 |
| Table shape (DDL) | a versioned SQL migration, generated from the schema, reviewed, committed | a failed file leaves nothing (it runs in a transaction); a wrong one is corrected by a new migration; the branch taken before every production run is the fallback |
| Row shape (the contract's JSON rows: today the most frequent change, since every contract field lives in the row's JSON) | a contract change spread over two releases, and row upgrades through the write path | the same two-release rule; never a script that edits `store_rows` behind the store |
| Data (a bug wrote wrong rows, a table was lost) | - | Neon instant restore to a moment, then the commands after it re-sent from the log; the export as the copy no vendor holds |

### Tools

- **Drizzle Kit** owns table shape. The tables are declared once in `apps/api/src/schema.ts`
  (read by Kit only, never by the server); `pnpm db:generate` writes one folder per migration
  into `apps/api/migrations`, and `drizzle-kit check` refuses two branches whose migrations do
  not commute. Both Drizzle packages are pinned to one exact version of the v1 line (its folder
  format has no shared journal file, so two pull requests do not conflict). Kit's files keep LF
  line ends (`.gitattributes`), because a file's hash is part of its record.
- **One migrator**, `apps/api/scripts/migrate.mjs`, for every environment, recording in
  Drizzle's own table. The applying is its own, because Drizzle's migrator runs every pending
  file in one transaction, takes no lock and sets no timeouts: ours connects through
  `DATABASE_URL_UNPOOLED` (session locks and `SET` do not survive the pooler), holds an advisory
  lock so two runs never overlap, sets `lock_timeout` and `statement_timeout` so a migration
  fails instead of blocking the app, runs one transaction per file, refuses to go on when a
  file already applied has changed, and does nothing when no database is configured. `status`
  changes nothing; `upgrade` asks the deployed build to run its row upgrades (rule 3).
- **Squawk** (`.squawk.toml`) lints every new migration file in `pnpm db:check`, in CI, and
  again in the release, for what locks or rewrites a table, all through
  `apps/api/scripts/squawk.mjs` and the pinned `squawk-cli`. **Neon** gives a copy of production to rehearse on, a branch per preview and restore
  of a branch to a moment. **GitHub Actions** is the only thing that migrates production, in a
  concurrency group that is never cancelled.
- **No down files.** A down script is code that runs only in an emergency and was never run
  before it. Postgres makes a failed migration leave nothing; expand and contract makes the
  previous release keep working; the branch and the restore cover the rest.
- Set aside: Atlas (its linting, `migrate down` and drift detection are paid, and its Drizzle
  provider needs a scratch database) and pgroll (0.x, and it needs `search_path` set in every
  transaction behind Neon's pooler).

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
   the base is the target branch; in the release job, the commit production reports, and the
   release fails when that is unknown.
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

The steps of a release, a rollback and a restore are in `docs/operations.md` ("Deploying",
"Rolling back", "Restoring"). What is decided here:

- **Pull request** (`ci.yml`): `drizzle-kit check`, the row-shape check, and for one that adds
  migration files: a changed or deleted old file fails it (rule 4), Squawk on the new ones, and
  a **rehearsal** on a branch of `production` that expires in a day. Its summary
  (`scripts/migrate-summary.mjs`) names files, timings, the failing statement's number and its
  SQLSTATE, never an error's text, which can quote a row of production. Secrets are given per
  step in every workflow, so `pnpm install` and the builds never see one, and a step that runs
  the pull request's own scripts (`migrate.mjs`, `migrate-summary.mjs`) holds the rehearsal
  copy's address, never `NEON_API_KEY`. A pull request's job that needs a secret skips with a
  notice naming what is not set; the release fails instead, naming it.
- **Preview** (`preview.yml`): its own Neon branch, cut from a `preview` branch that holds seed
  data only: previews are opened by more people than production data should reach (there are
  minors in it). The workflow makes the branch instead of Neon's Vercel integration, which
  parents previews from the project's default branch (`production`).
- **`main`** (`release.yml`): one job, never two at once and never cancelled. Whether a release
  carries a migration or a row upgrade is judged against the commit production reports on
  `/api/health`, not against the push before; only then is the pre-release branch taken,
  because a project holds 10 branches. An unknown production commit fails the release at the
  row-shape check, which cannot know what production reads. The pull request's migration
  checks (a changed file, Squawk, the rehearsal) run again against that commit before anything
  is migrated: the repository is on GitHub's free plan, so no branch protection stops a push
  that skipped a pull request. After the deploy the web app's home page is loaded, not only
  `/api/health` (`backend.mjs page`). Vercel's own deploy of `main` is off, so no release goes
  out ahead of its migration.
- **Behind and ahead.** A build knows the migrations it expects because their folder names are
  compiled into it (`__BUILD__`); the comparison is by name, as a set. A database behind its
  build makes it answer 503 `behind` (it asks again at most every 2 s); one ahead of its build
  is normal, the state between "migrate" and "deploy" and after every Instant Rollback.

### What a replay cannot bring back

What a replay cannot bring back: anything that is not a command. People added by the operator,
accounts, sessions and claim links made after the moment, and uploaded photos are not in
`store_commands`; they are in the kept branch, and are re-made by hand or copied from it. The
export carries accounts and agent grants, never a session or a token (`docs/operations.md`,
"Export and import"). The typed store shrinks that list. Nor is a row upgrade (`upgrades.ts`): a replay onto a store that has not run one runs the
commands on the old shape. Run the upgrades on the replayed store before serving it; the Person and
Player fold (`20261211_person_player`) is written to run twice.

### What it costs

- Neon's Free plan keeps **6 hours** of history (1 GB of changes) and one manual snapshot; Launch
  keeps up to **7 days**; Scale 30. Both Free and Launch allow 10 branches a project.
  `production` is on Free, by the owner's choice for now, with real people's data in it: six
  hours is shorter than a night.
- The export is the copy no vendor holds. `.github/workflows/export.yml` takes it nightly once
  a bucket exists; until then the only copy outside Neon is one made by hand.

## Typed store (package 7)

Release N of three, in production, which started on `typed` (a store set up empty does). The
design rests on what a measured run of the handlers showed: no handler changes a row it was
handed; append-only resources only ever get new rows; a command writes inside one group, except
`addPlayers` and `updateMember` (the group and a person; `updatePlayer` from P3b), `setContact`
and `setPlayerCode` (a person; `setPersonCode` from P3b) and `createVenue` and `requestBooking` (a venue).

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
  `competitions`, `groups`, `venues`, `team_drafts`), as architecture.md section 8 asks; applied
  command ids in `processed_commands`. The membership tables (`memberships`, `removed_memberships`)
  are no longer read or written since Person and Player P3d and are dropped by P3e.
- **Columns where the database enforces something**, and only there, each a stored generated
  column of `body` so it cannot drift from it: `group_id` (where the row says it), `session_id`,
  `competition_id`, `match_id`, `player_id`, `venue_id`, `membership_id`, `media_id` where the
  row has them; on `ledger` also `kind` and `amount` (`bigint` centavos). Rows that reach their
  group through a parent (an event through its match) get `group_id` and `scope` from the store,
  written by one function (`scopeOfRow`, `@repo/mocks` `row-scope.ts`) and checked by `verify`.
- **Constraints** (the list is `typed-schema.ts`): foreign keys from child to parent, all
  `DEFERRABLE INITIALLY DEFERRED`, since a handler may put a child before its parent; unique
  among rows not `gone` (a person once per group, a person's answer once per pelada,
  `players.code`, `sessions.slug`, `competitions.slug`); `ledger.amount` above zero, and absent
  exactly on a reversal. Rows are never deleted (a removal sets `gone`), but the move and an
  import copy only rows not removed, so **no key may point at a row that can be removed**: three
  resources are ever removed (`nextMatches`, `teams`, `ties`; memberships were too, until Person
  and Player P3d), and `attribute_changes` keys to its group instead of its membership for
  that reason. The address rule is wider than the unique indexes (case aside, across peladas
  and championships, former addresses included): it is kept by a lock, below. A constraint the
  data breaks is dropped from the release and named in "Status", never loosened in the code.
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
  applied and answers 204 without a second effect. A command id is remembered for ever (owner
  decision 4 of 2026-12-13): the table is never pruned, so no instance holds it in memory; each
  write reads its own ids by key (`lookUpApplied` in `typed-store.ts`), one indexed statement.
- Within one instance, the cache is guarded only while it catches up and while a handler runs
  (synchronous), not while waiting for locks or writing, so one instance runs writes to two
  groups at once. Catching up applies a row only if its `version` is newer than the one held.
- **Reads share catch-ups** (C25.9). A page sends its lists at once (27 for the players
  screen); each used to open a transaction and take the guard in turn, so they queued on the
  pool of five connections and then on the guard. Now a read joins the instance's next catch-up
  if it has not asked for the head yet, or starts it: however many reads arrive together, they
  cost one or two catch-ups, a connection each, and then run their (synchronous) answer under
  the guard without a connection. A read never joins a catch-up that asked before it arrived,
  so it sees every write committed before it came, on any instance. The round's statements
  count into the request that started it; the others log the wait as `cacheWaitMs`. A read
  answers only from a cache whose last change was a finished catch-up: if the sync, the move
  or a failed catch-up dropped or tore it in between, the read catches up again.
- **One order: a connection, then the guard.** Every path that reads the database (writes,
  catch-ups, the sync, the move) opens its transaction first and only then waits for the cache's
  guard; the other order hung an instance for good once every connection was held by a write
  waiting for the guard. What holds the guard without a connection asks for none. A wait
  for the guard over 15 s (`STORE_GUARD_TIMEOUT_MS`) fails the request with 503 `unavailable`
  and `store.guardTimeout` logged, instead of hanging every later request.
- **Long work does not count against that wait.** Loading every table (a cold instance), the
  sync and the move mark themselves as long work: a request on the same instance waits for it
  before taking a connection and is never refused for it. Other instances do not know of
  another's long work: during a move their writes wait for the global lock, holding a
  connection each.
- **Changes outside a keyed write raise a generation.** The sync, the move and `move --back`
  rewrite the typed tables without a change row naming the keys, and the move numbers every row
  from version 1 again. Each raises `store_meta.typed_generation`; an instance whose cache was
  filled under another generation drops it and reads everything again, and so does one that
  meets a change row with no keys (the previous build's). Numbering from 1 again is safe only
  because every build that serves typed tables also reads the generation.

### Reading

- **Each instance still holds every row**, caught up per request through the change feed
  (`store_changes.keys` lists the rows each write changed; a cold instance loads every table).
  That is this release's ceiling: memory grows with the data. The way past it is to load per
  scope, which needs each command to say what it reads, a contract change of its own.
- **The four read rules, on every request** (architecture.md section 10, "Who reads what";
  C24.6). The rules are pure, in `@repo/domain` `read-rules.ts`; `@repo/mocks` `list-as-read.ts` gathers the facts
  they ask (the reader's groups and roles, their Players, the rows' scopes, who a row names) and
  applies them to every list (`GET /api/v1/{resource}`), every file (`GET files|photos|media/{id}`)
  and the change feed, for both engines. Deny by default: a resource no rule names reads nothing,
  and so does a row whose parent is gone. There is no switch. The request line says
  `reader: member:<groups>`.
  - **Rule 1, a group's data to its members**: every group-owned resource by the row's scope
    `g:<group>`; `ties` only with `ties.view`, a team draft only to who may make it (`board.operate`
    for a day's, `competition.manage` for a championship's), `groupInvitations` to the roster's
    managers, `paymentClaims` to the caixa's managers. `openCalls` are their group's (C21.21: a
    call holds every applicant's id); an outsider reaches one by query, with their own answer
    alone (`myCalls`, `discoverFeed`, `keeperJob`).
  - **Rule 2, what is about you**: your own Players and Person (whole), invitations, payment
    claims and availabilities. A day in a group you are not in (left, or a guest or hired keeper)
    only by query (`careerOutside`, `keeperJob`, their own lines alone).
  - **Rule 3, what is published**: an open championship or league (scope `k:` or `s:`); the venue
    directory (`venues`, `venueChanges`, `clubs`, `venueMedia`, a venue's pictures) and `bookings`,
    which the agenda reads; a person's post that they are free to play, to whoever manages calls
    somewhere, also by query (`freePlayers`: the open posts, never the reader's own, a minor's or
    a contact; an empty page to anyone who runs no calls; `outside` a group only for whoever runs its
    calls). A visitor reads what `publicRows` gives one public championship; someone signed in
    on that page reads it on top of their own rows.
  - **Rule 4, cards and profiles**: a Player or Person is listed when it is the reader, a member of
    a group they are in, or named by a row they read. In full (`othersView`: no code, no
    `adultFrom`, each contact channel to the `groups` audience) to a group in common; otherwise a
    card: names and the shown photo, account and age `withheld`. A Player is its group's record:
    read whole only in its group, and a linked Player who is not a member there (a hired keeper,
    someone who left) reads to the group as the card plus the group's own view of them. A photo row
    goes with it (a card's reader gets the shown photo only).
  - **A group's assessments never leave it**: outside the group a Player has no standing,
    attributes or playstyles, and a group reads as its face (`groupAsRead`: name, short name, icon,
    picture, colour, usual days; fees, the entry policy and the caixa's settings empty).
  - the **operator** reads everything, through `/api/admin` only.
  - The named queries answer the same rules for what they serve (`@repo/mocks` `queries.ts`),
    from the same reader (`readerOf`) and with the same decisions where a query serves rows by id
    (`readsCall`, `readsNetworkCard`): an id the asker may not read is left out as an unknown one.
  - The change feed tells a person only of writes to their groups or to rows others read
    (`store_changes.scopes`: the rows' scopes, plus `*` for `groups` and `openCalls`, which
    people outside the group read or ask about through the queries, and `to:<player>` for a `groupInvitations` or `memberships`
    row, told to that person only, so the invitee and the member hear of it). A removal is told to the same audience as
    the row had before it went: deleting a group tells everyone (`*`, its former members included; names of resources only), removing
    a member tells that person, though they are no longer in the group. Every scope
    but a group's and a `to:` is told to everyone, by resource name only. A write by the previous build has
    none and is told to everyone.
  - Left, cut inside a group by the screens only (C20.7's field rules): a reviewer's id, ballots,
    the caixa's `visibility`, and booking prices and notes. The tests are one per rule in the money
    and trust suite (`packages/domain/money-trust/read-rules.spec.ts`).
  - What a reader loses against the lists of before, until stage D2 (C22.6): a signed-in
    non-member on a public championship hears nothing live, and answers about other groups refresh
    on focus or every 30 seconds. An open tab of the previous web build reads only what the rules
    give it.

### Reading by subject (stage B, C22.3)

What every screen of the web app reads since the switch (stage D2, piece 9, 2026-12-13;
`docs/design/data-loading.md`, sections 3, 4 and 14): a subject, a page of history or a named
query. No screen reads a whole list (`GET /api/v1/{resource}` still answers, for a tab of the
previous build).

- **From Postgres, never from the instance's copy.** `POST /api/v1/subjects`, a page of history
  (`GET /api/v1/{resource}?subject=history:<group>`) and the cut of a command batch's `wrote`
  each run in one `REPEATABLE READ, READ ONLY` transaction (set with `BEGIN`). A round trip to
  the database costs more than any of these queries, so each step is one statement for every
  subject asked (their rows in one `UNION ALL` of indexed queries, their logs in one, the rows
  a "since" names in one): a request costs about ten statements whatever it asks. They answer
  only on the typed engine (`503` otherwise).
- **Named queries read by subject** where the registry names the subjects a query reads
  (`reads`, data-loading.md section 15): answered from those subjects' rows in one snapshot,
  never from the instance's copy, with an `ETag`; a request whose `If-None-Match` holds it is
  answered `304` before any row is read. Both answers name the subjects and heads they were
  read from in `x-reads` (comma-separated; `*` past 2 KB), so a page asks again only when one
  of them moves (C22.6); the web's server passes it on like any header. On the rows engine they are answered as before,
  untagged. Each query moves when its own pull request does: `groupMoney` first, then
  `groupForm`, `groupBonds`, `groupFacts` and `myGroups` (whose subjects are the reader's groups: `reads` takes the reader), then `playerReviews`, `reviewOptions` (which reads `cups:<group>` for the championships' games) and `trustProfile` (the review and trust reads: the consensus is worked out on the server and leaves it only as section 10 allows, so a member's subjects never carry another person's review), then `career` and `seriesTable` (a query naming a group the reader left keeps it for their own rows: `unopened`). Asked again about 90 ms at a 5 ms round trip (250 ms at 20), a `304` about 55 ms
  (175 ms), the same at ten times the data (2026-12-11, PGlite with the round trip modelled).
- **A write adds no round trip after the head.** The change row, the heads and the log go in
  one statement, so what holds every other write of the store is as long as before stage B.
- **A page of history can be narrowed** (C22.5) by `player=`, `session=`, `competition=`,
  `match=`, `reviewer=`, `pool=` or `category=` (an expense's), each only on the resources that take it
  (`historyFilterPaths` in `@repo/domain` `subjects.ts`), and the ledger also by a day range,
  `from=` and `to=` (calendar days, inclusive) read in `zone=` (São Paulo when absent). The ledger
  is cut as the caixa cuts it: an entry is a player's when it is their fee, their payment or their
  share; a payment that settles a fee counts in the fee's pelada or championship; a rateio holds
  its spending and payments, never a fee; an expense counts on its own date, anything else on the
  day it was recorded; a reversal goes with the entry it takes back. Several filters must all
  match. A filter the resource does not take, or one given twice, is refused
  `400`: a screen never gets a page that only looks filtered. The cut is the same as unfiltered:
  a filter narrows what the reader may see, never widens it. The web app reads pages through
  `useHistoryPages` (`@/lib/data`), asked again when its resource is told changed. The change
  feed's poll remembers its session lookup for 30 seconds per cookie on each instance
  (`feedActorOf`): it carries only resource names, and every other request looks the session up.
- **The same code decides in the mock and the API.** Which rows a subject holds, who may open
  it, which rows and fields travel, the `access` digest and what is named live in `@repo/mocks`
  `subjects.ts` over a source (the mock's memory, or the SQL snapshot in `apps/api` `subjects.ts`);
  the contract tests in the money and trust suite hold them. Who someone is and a group's face
  travel by the four read rules (`@repo/domain` `read-rules.ts`: `playerAsRead`, `personAsRead`,
  `groupAsRead`), from the same facts the lists use; a subject's own gates (who opens it, which
  of its resources a role reads, the caixa's visibility) come on top. The API's half is only the queries,
  which follow the placement rules of `@repo/domain` `subjects.ts`.
- **What a subject's rows name travels beside it** (`named`, `namedResources` in `@repo/domain`
  `subjects.ts`): the players, people, photos and venues, the groups and the leagues its rows
  name and the answer does not already hold, fetched by key (`byKeys`) and cut like any row:
  a group reads as its face (`groupAsRead`) outside it, a league travels whole (it is its group's,
  which the reader is in, or open to everyone signed in). So a championship's page names its
  league and a guest's day names its group with no list of every league or group.
  `seriesCompetitions` answers the league itself beside its championships, to its group's members
  in any role, and a league of no group to anyone signed in; anyone else is refused `notFound`.
- **Every typed write keeps the versions** in its own transaction, after it takes the head:
  `subject_heads` (each subject's version) and `subject_changes` (what each write did to each
  subject, for "since"), worked out from the rows written, never from the command's name. Venues
  and the rest of the directory are logged under one subject every "since" reads.
- **The log knows when it missed a write.** `store_meta.subjects_seq` is the last write that
  kept it, moved in the statement that takes the head. Anything else that moves the head (the
  previous build during a release or after a rollback, the rows engine) leaves it behind, and
  the next write and every read meanwhile raise the floor (`subjects_floor`) to the head: a
  device holding less reads its subjects whole. Bulk rewrites of the typed tables (the sync, the
  move) raise it too. A version is never reported below the floor.
- **Each stored scope's head** (`scope_heads`, C22.8 part 2 step 4): the last write that changed
  a row of the scope (`g:`, `k:`, `s:`, `p:`, `v:`, `c:`), written in the same statement, with
  `scopes_seq` and `scopes_floor` in `store_meta` kept as the subjects' pair is. Nothing reads it
  yet: the scoped runner will, to know that a group it holds has not moved.
- **The day's and the championship's rows that know only their parent** (a match event, a media
  note) are read through it, so whatever build wrote them is found; no column was added for
  subjects, and the migration has no backfill.
- **A command batch** (`POST /api/v1/commands`) runs each command as `POST /commands/{name}`
  would, in order, each refused on its own, and answers what each wrote, cut for the sender at
  one moment after the batch. A store failure stops the batch; sent again, the commands already
  applied answer as repeats with an empty `wrote` ("ask since"). It counts as one command per
  entry against the `commands` budget.
- **The log keeps 30 days.** `POST /api/admin/subjects/prune` (`backend.mjs prune`) drops what
  is older in batches and raises the floor to it; `subjects-prune.yml` calls it daily once the
  owner turns it on (`SUBJECTS_PRUNE`, `docs/operations.md`).
- **Still owed by C22.3**: the named queries with `ETag`s, after the four projections move into
  `@repo/domain`; the rating's new input; agents and the admin on the same reads; and the
  baseline of section 12 of the plan, measured before stage B ends.

### Signals (stage C, C22.4)

The `signals` port (`src/signals.ts`; plan: `docs/design/data-loading.md` section 7). Built and
proven locally on 2026-12-11; no vendor is configured anywhere yet, so production publishes
nothing and its pages keep polling.

- **What travels**: `{ subject, version, origin }` per subject a committed write moved, nothing
  else (no rows, no resource names). `origin` is the page that wrote (`x-client-id`).
- **Channels**: one per group (its core, history, days and championships), one per person (their
  `me:` subject) and one per day. The day's own is for a player hired from outside
  (`Reader.days`), who may not hear the group's; a day's signal goes to both. The directory has
  none. A head that is a version alone, `cups:<group>`, is signalled on its group's channel
  too, so a named answer that counts it is asked again.
- **The public channel and the person's own calls** (E1, D2 piece 7). A published championship
  has a public channel (`/signals/c/<digest>`) carrying one key, its `public:<championship>`
  head, which moves exactly when what its public page shows changes (its row while published,
  publishing and unpublishing, its games, their events, its rulings; a name it only shows is
  picked up at the page's next read). Anyone on the page may hear it, signed out included:
  `GET /api/v1/signals?public=<id or address>` adds it to the reader's channels, or gives a
  visitor a token for it alone (`sub` `visitor`), and `/changes?public=` tells it the same way.
  An unknown and an unpublished championship add nothing, alike. An open call that names a
  person (they asked, were invited, hired, declined, withdrew) moves their `calls:<person>`
  head, told on their own channel only. A parameter, not the `x-public-competition` header
  that older builds already send, so an older build never gets a channel it cannot parse; and
  `/changes` tells the `public:` and `calls:` keys only to a client that sends `feed=2`
  (`knownToFeed`), since one unknown key would fail an older build's whole feed. AppSync needs
  no change: its handler checks the path against the token's list, whatever the kind. `channelsOfSubject` in `@repo/domain` decides, read in the
  write while its rows are at hand. A channel's name at the vendor is a digest of it
  (`/signals/g/<40 hex>`): vendor-safe for any id, and it does not show the id.
- **Published after commit**, from `write` in `store.ts` once the transaction returned: one
  publish per channel (five signals at most each), after the answer (`keepWorking`, Vercel's
  `waitUntil`), never awaited by the request, never failing it. A dry run, a refusal and a
  repeated command id publish nothing. A write that would need more than 40 publishes (an
  operator's change, a row upgrade, a replay) publishes none and says so (`skipped`): the poll
  covers it. An `origin` that is not a plain short id is sent as `null`. Each publish writes a line `signals.publish` (vendor,
  channels, publishes, failed, `durationMs`, the request's id); a failure is a `warn` and costs
  one turn of the poll.
- **Tokens: the API is the issuer.** `GET /api/v1/signals` answers how the page listens
  (`SignalsConnection`): the vendor's address, the channels with their names, and a JWT (ES256,
  15 minutes, `aud` `app-fut-signals`, `channels` = exactly those names) signed with
  `SIGNALS_KEY`. The page asks again before `expiresAt` and after its own subject moves (a
  membership may have changed). The vendor checks the token against
  `<issuer>/.well-known/openid-configuration` and `<issuer>/jwks`, which the API serves under
  `/api/signals` (public keys only, cached five minutes); the issuer is `AUTH_URL` +
  `/api/signals`. No vendor key ever signs a token, so the vendor can be swapped. A key is
  rotated by setting the old public JWK as `SIGNALS_KEY_PREVIOUS` for a day.
- **A known limit, accepted by the owner (2026-12-13): a token outlives a removal by up to 15
  minutes.** The vendor checks a token when a subscription opens and never closes one that is
  open, so someone removed from a group keeps hearing that group's channel until the token they
  held expires. What they hear is only which of the group's subjects moved, at what version and
  from which page: never a row (rows come only through the API, which reads the reader's
  standing on every request). The app's own client asks for a new token as soon as its own
  subject moves (a removal moves it), so it stops at once; only a client changed on purpose
  keeps listening. The poll works the reader's channels out on every request and stops at once.
  Closing it would take shorter tokens (more renewals, more of the vendor's connections) or a
  revocation the vendor does not offer; neither is worth it for what the channel carries.
- **The poll tells the same** (C22.6): `GET /api/v1/changes?since=` answers, beside the
  resource names, `moved`: each subject and head whose version moved after `since` up to the
  `seq` it answers, at its version now, cut by the reader's channels (`readerChannels`,
  `heardBy`: the token's own rule). Read from `subject_heads` by version (index
  `subject_heads_by_version`, its own migration). A first ask and a visitor off a public page get none; a cursor
  ahead of the store, or more than 1,000 moved, answer `everything` instead: the device asks
  "since" for all it holds. The mock answers the same (`movedSince`).
- **Publishing** with AppSync uses the namespace's API key, which only the API holds; pages may
  subscribe only (`signals/appsync-events.yaml`: OpenID Connect for connecting and subscribing,
  the key for publishing, and an `onSubscribe` handler that allows exactly the channels the
  token names).
- **Adapters**: `appsync` (needs `SIGNALS_APPSYNC_HTTP`, `_REALTIME`, `_API_KEY`, `SIGNALS_KEY`
  and an issuer, else it is off), `fake` (in this process: local runs and proofs, refused when
  `VERCEL_ENV=production`), none. The prototype answers `{ vendor: 'none' }`: its tabs hear each
  other through a `BroadcastChannel`.
- **Proven locally** (2026-12-11, the real API in process on PGlite, typed engine,
  `SIGNALS=fake`): discovery and keys answer; signed out is refused; the token verifies with the
  published key and a token with a channel added does not; for each of the seed's 84 players a
  group's channel is in the token exactly where that group's core opens to them, every day that
  opens is heard, and one person channel; the newcomer hears only their own; a reader hired for
  a day (made by hand: the seed hires nobody from outside) gets that day's channel and no group's;
  a write to `me:` is heard on the person channel the token names; a day's answer is told on the group and the day channel with the
  page as origin and the version a subjects read answers; a tie only on the group's; a repeat and
  a refusal tell nothing; an unreachable vendor leaves the write standing (204) and writes a
  `warn` line.
- **The trial** (AppSync Events, the owner's to run, steps in `docs/operations.md`, "Signals
  trial"): `scripts/signals-trial.mjs claims` is its first check (do our token's claims reach the
  `onSubscribe` handler; AWS documents claims for Cognito but not for OpenID Connect). If it
  fails: a Lambda authorizer, or Azure Web PubSub (the runner-up). Then `latency`, `expiry` (what
  an open connection does when its token ends: AppSync documents a 24-hour connection and no
  more), and `phone` (`signals/trial-phone.html`, a phone on 4G: the stage's "done when").
  **Run on 2026-12-11 and passed, then deleted** (figures in `docs/design/data-loading.md`
  section 7): the stack deploys in `sa-east-1`; our claims reach `onSubscribe` (the named channel
  allowed, any other and the wildcard refused, a page's token cannot publish, a forged one cannot
  connect); publish to arrival about 200 ms; a phone on 4G under one second (about 195 ms median,
  360 ms p95, clock-corrected). Two things for the client (D2): **a token's end does not close
  an open connection** (checked only at connect and subscribe), so a page reconnects with each
  new token and a removed member hears a group's versions until then; and a phone's browser
  drops the socket in the background (1006), so the page reconnects when it returns and asks
  "since". The bill (whether keep-alives and handler runs count) is read a day later.
- **The web's socket** (`lib/data/live-socket.ts`, 2026-12-11): signed in, the page asks
  `GET /api/v1/signals`; with `appsync` it connects with the token, subscribes to exactly the
  channels it names, and on each signal not its own (`origin`) calls `heard` and asks the change
  feed at once (signals within 60 ms are one ask), so today's lists catch up too. Every new token
  is a new connection, a minute before the old one ends and when the person's own `me:` subject
  moves; a refused subscribe or a missed keep-alive reconnects with backoff (doubling, at most a
  minute); a socket closed while the page is hidden waits for it to come back, then reconnects and
  asks the feed. While it is open the poll is the 60 s fallback. `none` and `fake` open nothing.
  Not tried against a real Event API (no AWS resources since the trial).
- **Not yet**: publishing from an outbox worker (none exists), the public championship channel, and Expo.

### Moving the data, and going back

Through release N the truth stays `store_rows`, so the previous build keeps working at every
step. The operator's steps are in `docs/operations.md`, "Moving to the typed store".

1. **Release N** migrates only by adding: the typed tables, `store_meta.engine`, `typed_seq`
   and `rows_current`, `store_changes.keys` and `scopes`. The previous build ignores all of it.
2. **The move** (`backend.mjs move`): under the global lock and in one transaction, it empties
   the typed tables, copies every row of `store_rows` into them through the function the
   catch-up loads with (`ingest`), compares a digest of both sides, and only if they match sets
   `engine = typed`. A mismatch or a copy the database refuses stores nothing and says what
   differed or which row failed. In the database rather than through an export file, because a
   copy in one transaction cannot be half done; the export taken just before is the copy
   outside.
3. **While on `typed`**, every write also writes `store_rows` exactly as the `rows` engine
   would, in the same transaction. So `move --back` is always safe in N, and so is an Instant
   Rollback to the previous build, which reads and writes `store_rows` only.
4. **Writes the typed tables missed** (the previous build serving during a deploy or after a
   rollback, or an import) are taken in at the next catch-up, under the global lock, with no
   operator step; health shows the gap. A sync that fails (a row the typed tables refuse) is
   not tried again by every request: for 30 s at the same `seq` an instance answers 503
   `unavailable`, logs `store.syncFailed` with the row, and health shows `engine.sync` with
   `ok: false`.
5. **Release N+1** stops writing `store_rows` and sets `rows_current = false` at its first
   write. **That write is the point of no return**: before it, `move --back` and a rollback to
   the previous build lose nothing; after it, the way back is a restore. Not before a week on
   `typed` everywhere.
6. **Release N+2** drops what only the `rows` engine needs.

`backend.mjs verify` compares both sides in one snapshot and checks that every row's `scope` is
the one its body gives now; `backend.mjs store` shows the engine and the gap. In N the export
reads `store_rows` and the import loads it (the typed tables take the imported rows in at the
next request), so old exports import.

### What later releases remove (written down by package 7)

Nothing of the generic store is removed in N: `store_rows` is the truth until N+1's first write,
and the previous build reads only it. Exactly this goes later:

- **N+1** (after at least a week on `typed` everywhere): the mirror in `typedWrite` (the
  `INSERT INTO store_rows` and the `_processed`, `_removed`, `_deleted` rows it writes), and
  with it `move --back` (`moveBack`, `POST /api/admin/store/back`); its first write sets
  `rows_current = false`; `rowShape.writes` rises above what the build before N reads, so that
  build refuses writes instead of writing to a store it no longer sees (`reads` has risen for
  fields learned since, and `writes` follows release by release, rule 2: the numbers are
  `rowShape` in `store.ts`, and `pnpm db:check` compares them with what production runs); the
  export's `rows` part and the import read and write the typed tables (`ingest`), and `verify`
  compares the export instead of `store_rows`.
- **N+2**: the `rows` engine in `store.ts` (`rowsWrite`, `rowsRead`, its `catchUp`, `dbOver`,
  the `UseTyped` switch and the dispatch), `syncTyped` and the behind detection,
  `rowsDigest`, `moveToTyped`, `store_meta.engine`, `typed_seq` and `rows_current`, and, by a
  contracting migration, the tables `store_rows` and the column `store_changes.resources`
  (replaced by `keys`).

Rejected: rewriting the handlers per aggregate on SQL now (5,800 lines of rules written twice,
and the prototype would stop running the API's rules; later, per command, behind the same
seam); a column for every field; loading only a scope's rows per command (which rows a handler
reads is not declared, and a missing row is a wrong answer, not an error); `SERIALIZABLE`
isolation (the handlers read from memory, so Postgres could not see the reads); a sequence for
`seq`; a lock per championship; row-level security.

### For the owner to confirm

1. Body-first tables: columns only where the database enforces something; the rest JSON.
2. The move in the database, with the export as the copy outside, instead of through a file.
3. Each instance still holds every row this release; per-scope loading is a later package that
   needs commands to declare what they read.
4. The field-level read rules listed under "Reading" stay with the screens for now.
5. The point of no return is N+1's first write; N+1 should not ship before a week on `typed`.
6. The lock guess leaves people (`p:`) out, so one person's writes to two groups do not queue;
   a write that does change a person is caught by the check after the run and run again with
   that scope held.
7. `search` cuts its list before sorting it, so on either engine which matches it returns past
   its limit depends on load order. The fix is in `@repo/mocks` `queries.ts` (sort, then cut).
   Also unsorted, so their order differs between engines: `groupTies`, `groupOverview`'s
   championships and `playerProfile`'s groups.
8. The Neon proof used a fresh database on a child branch of `dev` with the seed. Moving real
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
- **Named queries** (`packages/domain/src/queries.ts`, which is the list; answered by
  `packages/mocks/src/queries.ts` over the stored rows). Each answers as the caller: a group
  they are not in does not exist for them (`notFound`, never `forbidden`, so ids cannot be
  probed), money as `ledgerAccess` allows, ties only with `ties.view`. An answer is parsed
  through its output schema, so a field outside it cannot leave. Minors: `search` finds them
  only for organizers of a shared group (or themselves); `groupPlayers`, `sessionDay`, `match`
  and `playerProfile` name them to any member or guest of their group, as the web app does.
  `match` and `championship` are public: without a session they read through the same whitelist
  as the visitor lists (`public-view.ts`, in the domain). A championship match's id is
  therefore a capability: `match` answers it without a session and returns its `competitionId`,
  which opens the public championship. Accepted: everything it returns is inside the whitelist
  that championship's public page shows anyway. A query marked `forPages` serves the web app's
  own pages and is not offered to agents. The resource lists answer the four read
  rules ("Typed store", "Reading"). REST: `POST /api/v1/queries/{name}` with
  `{ input }`, or `GET` with `?input=<json>`; the typed client is `createQueryClient` (apart
  from `createApiClient`, so the app does not load the schemas).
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
- **Channel** (`apps/api/src/channel.ts`): `web`, `operator` or `agent` with the client's name,
  kept in `store_commands.channel` and `client`, on the request line and in
  `backend.mjs commands` and `find`. A 2025-era MCP client names itself only in `initialize`,
  which a stateless server never keeps, so it is named by its User-Agent.
- **MCP endpoint** `/api/mcp` (`apps/api/src/mcp.ts`): Streamable HTTP, stateless (any instance
  answers any request), built per request from the contract. A few tools, not one per command:
  a model chooses worse from 150 and pays for every definition on every turn. Each named query
  is a read-only tool; the commands a pelada day is run with have their own and need no
  confirmation (`create_session` sets no court cost, which is money); every other command goes
  through `find_commands`, `describe_command`, `preview_command` (the dry run, which returns
  the confirmation) and `run_command` (destructive hint, idempotent by `commandId`). Refusals
  come back as `isError` with the contract's code, its message and a next step. The Origin must
  be the app's own or absent. Requests are limited per minute in `store_limits` (shared by
  instances; `limit.ts`): 120 for a person, 30 for an address (kept as a hash), counted apart
  from the web app's own requests ("Rate limits").
- **Unflagged on purpose**: `setAttributes`, `saveAttributes`, `setPlaystyles` (organizers'
  ratings, undone by another edit) and `markPresence` (charges are `finishSession`'s);
  `start_session_match` stays a direct tool even with `keepAsTeams`, which moves lineups but
  deletes no team.
- **Identity.** On `/api/mcp`, `Authorization: Bearer` goes to `agentGrantOf`
  (`channel.ts`): the person behind an active OAuth access token, its client and its scopes. A
  bearer request never falls back to the cookie beside it. Without either, `/api/mcp` answers
  401 with the challenge below whenever sign-in is configured (it used to offer the two public
  tools to anyone; a connector only starts its sign-in on a real 401). Without sign-in
  configured, the anonymous public tools stay.
- **OAuth for agents** (`apps/api/src/oauth.ts`, `oauth-http.ts`). The API is an OAuth 2.1
  authorization server for its own MCP endpoint, as the MCP authorization specification asks,
  with Better Auth's provider, pinned exactly; no token crypto of our own.
  - **Issuer and addresses.** The issuer is `AUTH_URL` + `/api/auth` (the web origin: sign-in
    and consent are its pages, its cookie is first-party there, and the person sees that address
    when they allow a connector). A connector's user types `<site>/api/mcp`. The API's own
    address works too when `API_PUBLIC_URL` is set: its `/api/mcp` is a second resource
    identifier, sends the person to the same pages, and gets tokens for that address only.
    The metadata is served on both origins (the web app passes `/.well-known/oauth-*` on).
  - **Discovery and step-up.** `/api/mcp` without a good token answers 401 with a challenge
    that names the metadata; a token that lacks a scope a call needs gets 403
    `insufficient_scope` naming what the grant has, what the call lacks, and `offline_access`
    when the grant had it, so a client asking for exactly those keeps its refresh token.
  - **Clients.** A Client ID Metadata Document (an `https` URL as `client_id`, fetched with
    private addresses refused and no redirect followed) or dynamic registration, kept for older
    clients; PKCE (S256) is required of both. New clients are bounded per address and per host
    (`oauth-http.ts`). Nothing counts everyone together as a limit, since anyone could spend it
    and shut every connector out: the hour's total of registrations is logged instead
    (`oauth.registrations`, `docs/operations.md`).
  - **Sweep.** A client nobody consented to and that holds no token is deleted a day after it
    was made, and tokens a day after they expire (a rotated or revoked refresh token is kept
    until then, so its replay still revokes the family), by the first OAuth request of a
    minute. There is no worker yet: when there is one, this is its job and the call on requests
    goes. A failure is an `error` line `oauth.sweep` and never fails the request.
  - **Tokens.** Opaque, stored hashed and checked by hash on every call, so revoking is
    immediate; access for an hour. A token must name this API's MCP endpoint as its audience
    (`resource`): an authorize request without it is refused at once, so a client cannot loop
    through sign-in, and a token for the other address is 401. Refresh tokens rotate; a rotated
    one used again revokes the family. Only `offline_access` gets a refresh token. A token is
    tied to the browser session it was given from: when that session ends (signing out at
    `/sair`, or "Encerrar" in the device list: `endAgentTokens` in `account.ts`), its access
    tokens end with it. Without `offline_access` that is the end of the grant's use until the
    person is back. With it, the refresh token outlives the session and the client keeps
    working until the person disconnects it, or 30 days without use. A player moving to another
    account (`--rebind`) takes every grant of the account it left with it.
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
  - **Who may grant.** A signed-in person with a player who is not a minor (`isMinorOn`),
    checked at consent and again on every token check. Age is ignored (C24.2), so today that
    is anyone with a player. Guests may grant; the agent then has exactly their role's
    permissions; guests granting is the owner's to confirm ("Status").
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
- **A read answered 401 sends to sign-in** (`apiFetch`): any read, a list, a page or a file (`GET`), a subject or a named query (a `POST` that writes nothing), on any path, means the session is gone or there never was one, so the web sends the person to `/entrar` and back to the page once signed in (an open championship's page reloads as a visitor instead). A write's 401 never leaves the page: the outbox keeps it, a form says so. With no connection there is no answer, so a held day stays on screen. Until C27.17 only a `GET` did, and the invite link, read by named query, showed the error screen to a newcomer.
- **Return after sign-in**: `return-to` (15 minutes) takes a path on this site only, at most 512
  characters, never `/api`, `/sair` or a sign-in page (a claim link excepted). A claim link's
  secret never goes in a cookie: it waits in `localStorage` for the same quarter of an hour.
  The link in the address bar always wins (C27.19): the claim page follows the fragment as it
  changes (a link pasted into a tab already on it loads nothing), reads the kept secret only
  when it opens with none, and forgets it once a link is in the address, used or refused. A page
  that gets no secret at all says the address lost the end of the link; what the server refuses
  (used, expired, never made) stays one sentence, and nothing is said before the address is read.
  An emailed link tapped again once spent, by someone signed in, lands on `/entrar` saying the
  link was used and that they are still signed in; the app is the way on.
- **Age** is asked at sign-up (the owner, 2026-12-08), as a whole birth date, and kept at any
  age: age is ignored (C24.2, 2026-12-10), so nobody is refused and nobody is treated as a
  minor. The date records an age band (`ageBand: 'teen'` under 18, `signUpAgeOf`), a record
  that no rule reads. Nothing checks the date someone types about themself.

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
- Previews are rendered by the web app's server (`apps/web/src/lib/link-preview`, designed in
  [design/link-previews.md](design/link-previews.md)): `og:`, Twitter and canonical tags
  (absolute from `VITE_SITE_URL`, else the request's origin, never `x-forwarded-host`) and
  JSON-LD on the pages a search engine may index. Every page has a 1200x630 picture. A page
  whose content a stranger may not read has the **share card** of its kind (`cards.ts`,
  fifteen files in `public/og`, drawn by `node apps/web/scripts/share-cards.ts`: run it after
  changing a card, its texts or the templates, and commit what it writes); under `/app` the
  kind is told from the address, in the `/app` route's head, the only one the server runs
  there. A published championship has its own at `/og/c/{id}/{version}.png` (name, dates,
  place, the champion once decided) and a pelada with a name and a chosen address at
  `/og/p/{address}/{version}.png` (its name alone), the version a hash of what is drawn
  (`drawing` in `cards.gen.ts`, a hash of what draws the pictures; `pnpm check` runs `share-cards.ts --check`, which refuses stale cards). A picture is asked of
  the API as no one (`askQuery(..., 'anyone')`), whoever asks for it. A kept picture is served
  for one minute after the API last confirmed its subject is still shown, and the CDN keeps
  it for an hour (`CDN-Cache-Control`). Another version's address answers with the current
  picture for five minutes, not a redirect; the picture itself is `immutable` for a year and
  kept in memory (64 per instance).
- `robots.txt` and `sitemap.xml` are routes. Only `VITE_SITE_URL`'s host is indexed: there only
  `/api/` is closed, since private pages say `noindex` themselves and the crawlers that draw
  previews obey the file; any other host is `noindex` and closed to search engines.

## Rate limits

Decided 2026-12-10 (C23.3). The API limits how often one account, or one address when nobody
is signed in, sends each kind of request, and answers what is over **429** with the contract's
code **`limited`** and `Retry-After` in seconds. Nothing is done for a limited request.

**Where the counts live: the Postgres the API already has**, table `store_limits` (made by
`20261207224531_agents`; no new migration). A fixed window per minute: one upsert per counted
request (`INSERT ... ON CONFLICT DO UPDATE ... RETURNING count`), keyed `{kind}:{account}` or
`{kind}:ip:{hash}`, the address kept only as a keyed hash (`addressKey`). Functions on Fluid
Compute share no memory across instances, so the count must be shared; the database is. Old
windows are deleted off the request's path (1 % of first counts, never awaited).

Rejected:

- **An in-memory count per instance.** Every instance would allow the whole budget, and
  instances come and go: no limit at all under load, which is when it matters.
- **Vercel's firewall rate-limit rules alone.** Configuration, not code, and blocked requests
  are not billed, but a dashboard rule counts only by IP or JA4 on Hobby and Pro (header keys
  are Enterprise, or Pro with a priority project); Hobby has **one** rate-limit rule per project;
  counters are per region ("traffic ... in multiple regions can exceed the limit"); and only the
  web project's edge sees the visitor (the API project sees the web function's address). Kept
  as the coarse outer layer it is good at, by address on the web project, set by the owner if
  ever needed (below). Vercel's automatic DDoS mitigation already stands in front of both
  projects on every plan; nothing here repeats it.
- **Vercel's Rate Limiting SDK** (`@vercel/firewall`, `checkRateLimit(id, { rateLimitKey })`).
  It does count by a key chosen in code (an account id), but each kind needs its own published
  dashboard rule (Hobby: one rule per project, so one kind), its counters are per region, it
  checks against the calling project's rules (calls from the API project to its own firewall
  are not documented), and its price is usage-based per region on Pro. Worth another look on a
  paid plan with a single region; not now.
- **Redis (Upstash, from the Vercel Marketplace).** The usual tool: an atomic increment in
  about a millisecond, no table to sweep. It is a new account and a new failure to watch; the
  owner's rule is no new account without asking. The limiter is one function (`overLimit`), so
  moving the count there later changes one file. Worth it once the upsert shows in
  `db.slow` or Neon's compute, not before.
- **Vercel's Runtime Cache.** Per region, evicted when full, and its API is `get`, `set` and
  tag expiry, with no increment: two instances would both read 41 and both write 42.
- **Folding the count into the write transaction of a command.** It would count only after the
  write lock was taken (a flood would still queue on the lock), a refused command would roll
  its count back, and it means editing the write path of both engines (`store.ts`,
  `typed-store.ts`) for one round trip in a request that already spends several. Not done.
- **A token bucket.** Smoother, but needs a read and a write or a function per request; a
  minute's fixed window allows at most twice a budget across a minute's edge, which the
  budgets below already absorb.

**Cost per request.** One statement. Lists and the change feed count **while** they read
(`countedRead` in `http.ts`): no added wait, and an answer over the budget is dropped for the
429. Commands, uploads, queries and claims count **before** reading the body, so a refused one
costs no parsing and no write lock. A caller found over is remembered by the instance until
its window ends, so a flood costs no upsert per request there.

**A limiter that cannot count lets the request through** and writes one `error` line
`limit.failed` a minute per instance (`kind`, the error). It guards capacity; a broken table
must not take the app down. Sign-in's own limits (`auth.ts`, the email caps) stay closed.

**What is counted, and the budgets a minute** (`defaultBudgets` in `limit.ts`), derived from
what the web app sends on a match day. The worst moments: a scorer logs a goal, an assist and
a card in a few seconds, and every phone watching hears of it.

| Kind | What | Account | Address | Why that much |
| --- | --- | --- | --- | --- |
| `commands` | `POST /commands/*` | 180 | 60 | Commands go one at a time per tab. Busiest minute measured from the screens: marking 30 arrivals (`markPresence`, optimistic) and moving players between teams, about 60. Three times that. Nobody signed out may write, so the address budget is never reached today. |
| `lists` | `GET /{resource}` | 600 | 2400 | A load reads up to 39 lists (every resource). A confirmed match command reads back up to 4 (`matchEvents`, `matches`, `competitions`, `competitionLog`): a scorer at 30 commands a minute reads 120. Each other tab or device of the same account hears each change on its 1.5 s poll and reads the same 4: up to 160 a minute each. Phone, tablet and a scoreboard: 120 + 2 x 160 + a reload (39) = about 480. A visitor reads only the 7 public lists; 50 spectators behind one carrier NAT or a field's Wi-Fi, 10 changes a minute, 3 lists each, plus a load each: about 1850. |
| `subjects` | `POST /subjects`, history pages | 300 | 1200 | Stage B's reads, used by no screen yet. Opening the app is one request; each change heard on the poll is one "since" for the subjects on screen (40 a minute a tab, about 120 for three devices), plus history pages as a list scrolls. Spectators behind one address read as the `feed` does. |
| `feed` | `GET /changes` | 300 | 1200 | A signed-in tab asks every 1.5 s (40 a minute), only while visible: four tabs, 160. A visitor's tab every 5 s (12): 50 behind one address, 600. |
| `uploads` | `PUT /files`, `/photos`, `/media` | 30 | 10 | A batch of photos picked at once. Signed-out uploads are refused anyway. |
| `queries` | named queries, dry runs | 600 | 300 | A mounted named query is asked again whenever a list it is answered from changes (`answeredFrom` in `named-queries.ts`): on a match day `attendances`, `sessions` and `matches` change and up to 3 mounted queries a screen depend on them. 40 feed batches a minute x 3 queries x 3 devices = 360, plus about ten a screen opened. A dry run is an agent's or a script's. The old address budget, 30, was too low for spectators sharing one address. |
| `pages` | named queries the web app's server asks while rendering a page (`isPageQuery`) | 300 | 300 | A chat app's crawler fetches many previews from few addresses. |
| `mcp` | `/api/mcp` | 120 | 30 | An agent's calls; an anonymous one is refused when sign-in is configured. |
| `claims` | claim links looked at or taken, emailed links spent (`/api/account/claim`, `/verify`) | 10 | 10 | A person opens one link; a secret has about 190 bits, so this only stops a script. The pages say `failure.limited`. |
| sign-in | asking for an emailed link, a provider's start and callback | | | Better Auth's own limits and the email caps (above, "Sign-in"), closed when they cannot count, and not under `RATE_LIMITS`. |

**Looking someone up by their code** (C27.16, `codes-limit.ts`) has a budget of its own, an
**hour** long, beside the kinds above: `findPeople` whose text is a code and `inviteToGroup`
that carries a code spend it when they **find nobody** (no card reached by the code; a refused
invitation or dry run), through any channel (the web's queries and commands, a batch, an
agent's tools; it is counted in `agent.ts`). A lookup that finds the person costs nothing.
**10 misses an hour per account and 20 per group** (owner decision 69), the group's count spent only by that
group's own organizers, so nobody else can use it up. A code is the only key to someone
outside the groups the asker shares, and a guess is almost always a miss: at 10 an hour,
guessing one of a million live codes among 32^8 takes about twelve years an account. An
organizer adding a whole team by code in one evening spends a lookup and an invitation per
person, all hits, and only their typos count: ten in an hour before a refusal. Over it, `limited` (429) with `Retry-After`
(`retryAfterIn` reads the seconds back from the refusal). Kept in `store_limits` as
`w:hour:codes:{account}` and `w:hour:codes:g:{group}` (`countOne`), so no migration.
`RATE_LIMIT_CODES=<account>,<group>` tunes it; `RATE_LIMITS=off` turns it off with the rest.
Name searches are not counted here: they only find people the asker already shares a group
with.

Not counted: reading a file's bytes (`GET /files|photos|media/{id}`): a roster shows dozens of
faces at once, an `<img>` that fails shows nothing and says nothing, and the answer is
`immutable` for a year, so the browser asks once. Telemetry has its own limits
(`telemetry.ts`). OAuth's endpoints count per address with `overCount` (above, "Agents").

**Configuration** (read per request): `RATE_LIMITS=off` counts nothing of the kinds above (OAuth's
per-address counts and sign-in's stay on); `RATE_LIMIT_<KIND>` =
`<account>,<address>` overrides one kind (`RATE_LIMIT_FEED=300,1200`). A malformed value is
ignored with one `limit.config` warning per instance. On by default everywhere, `pnpm local`
included, with the same budgets: they are generous enough that a person never meets them.

**The web app.** A 429 is the failure notice `failure.limited` for a command, an upload or a
query a person asked for; it is never retried (`send.ts` retries only a lost answer or a 5xx;
`retryOnce` in `named-queries.ts` stops the read retry), and it reads back only what the command
touched, not every list as a `conflict` does. The change feed goes quiet for `Retry-After`
seconds (at most 5 minutes) with no notice and hears what changed at its next ask, since its
cursor did not move. A list that fails to load the first time shows the usual "could not load"
page. A refresh that is limited keeps what is on screen, which then waits for the next signal
or command to be read again: the feed's cursor has already moved past the change it missed.

**If one address ever floods** (no account, so only the address counts): a Vercel firewall
rule on the **web** project, by IP, on `/api/v1/*`, logged first, at ten times the address
budgets above (Vercel's guidance), is the owner's to add.

## Files

Decided 2026-12-10 (C23.4). Files go to **AWS S3 in sa-east-1** (the owner, 2026-12-09), behind
configuration: with no `FILES_S3_*` variables everything works as before, with the bytes in
Postgres (`store_files`). Uploads go **straight from the browser to S3**, so the 4.5 MB request
limit of a Vercel function no longer applies. Before this, a video or a 5 MB attachment could
not be uploaded in production.

### What there is

Three kinds, each with its own checks in `@repo/mocks` (`backend.ts`):

- `attachments`, under `/files`: 5 MB at most; jpeg, png, webp or pdf; a group's file.
- `photos`, under `/photos`: 512 KB at most; webp or jpeg; a minor's photo is refused.
- `mediaFiles`, under `/media`: images up to 8 MB, videos up to 250 MB.

A file is read with `GET /api/v1/{files|photos|media}/{id}`. It needs a session and
`mayReadFile` (the reader reads the row that describes it). The answer is cached `private, max-age=31536000, immutable`,
and media answers `Range`. The old upload is a `PUT` of the bytes to the same path. It stays
(see "Version skew").

### Signing: SigV4 by hand, not the AWS SDK

`apps/api/src/s3.ts` signs with `node:crypto` in about 350 lines. It handles a presigned PUT and
GET, and the header-signed HEAD, ranged GET, PUT and `DELETE ?tagging`. Why not the SDK:

- **Bundle and cold start.** Measured on 2026-12-10: `@aws-sdk/client-s3` with
  `@aws-sdk/s3-request-presigner` bundles to 599,287 bytes minified (177,814 gzip). Importing
  it takes 70 to 124 ms, and the first signature 14 to 23 ms. The API is one function that
  starts cold, so every cold start would pay that, uploads or not.
- **Defaults to work around.** The SDK's presigner adds `x-amz-checksum-crc32` to a presigned
  PUT by default, which breaks a browser's upload unless it is turned off. It also leaves
  `content-type` unsigned unless told otherwise. Our design needs the type and the size signed.
- **What we need is small**: four operations on one bucket.

The signer is checked against two references, so it cannot drift on its own:

- the AWS SigV4 test suite (botocore's copy): canonical request, string to sign and signature;
- the SDK's own `S3RequestPresigner` and `SignatureV4`, which give identical signatures for the
  same requests.

This proof runs from a scratch folder (see "Proof"). The SDK is not a dependency.

Credentials sit behind a seam, `credentials: () => Promise<S3Credentials>`. Static keys come
from the environment today; a role through OIDC can replace them without changing a caller.

### Uploading

The object key is `objects/{id}`, where the id is the file's id. Ids are UUIDv7 made by the
caller, so the three kinds never collide.

1. **Ask for a ticket.** `POST /api/v1/uploads` takes an `UploadDeclaration`. That is a
   discriminated union on `kind`:
   - `file`: id, groupId, name, contentType, size;
   - `photo`: id, playerId, contentType, size;
   - `media`: id, owner, contentType, size.

   The API runs `admitUpload`, which applies the same checks and order as the old `PUT` and
   writes nothing. It answers `{direct: {method: 'PUT', url, headers}}`: a URL signed for
   **15 minutes**. The signature covers the exact `content-length`, the `content-type`,
   `if-none-match: *` (never overwrite), `x-amz-meta-uploader: <account's player>` and
   `x-amz-tagging: pending=1`. Change any of them and S3 refuses the upload with 403. The ticket
   counts as `uploads` in "Rate limits".
2. **Send the bytes.** The browser PUTs the bytes to S3 with those headers. It uses XHR for
   the progress bar (`apps/web/src/lib/data/direct-upload.ts`) and retries twice on a network
   failure or a 5xx. A 412 means the object is already there, which counts as sent.
3. **Confirm.** `POST /api/v1/uploads/confirm` takes the same declaration and counts as
   `commands`. The API, in order:
   - runs `admitUpload` again, because a membership may have changed meanwhile;
   - sends a HEAD: the object must exist (404 `notFound` "did not arrive");
   - checks the object's `uploader` is the actor (403 `forbidden`);
   - checks its size and type equal the declaration (400 `invalid`);
   - reads the first 16 bytes and checks them against the type's magic number: jpeg, png,
     webp, pdf, webm, mp4 or quicktime (400 `invalid`);
   - removes the `pending` tag;
   - and only then calls `recordUpload`, which writes the row. Answering the same confirm
     twice writes nothing new.

   Because of that order, a failure anywhere can leave only an object without a row, and the
   lifecycle rule removes it. It can never leave a row whose object will expire.
4. **Orphans.** A lifecycle rule expires objects tagged `pending=1` after **1 day**: tickets
   that were never sent, uploads that were never confirmed, and refused confirms.

With S3 off, the ticket answers `{direct: null}` and counts nothing. The client
(`@repo/api-client`, `put`) then sends the old `PUT`, and does the same on a 404 from an API too
old to know `/uploads`. The mock (`@repo/mocks/http.ts`) always answers `{direct: null}`.

**The old `PUT` with S3 on** (`putThrough`) runs the same checks, then writes the object
server-side with the pending tag, then follows the same keep-then-row path. It still meets the
4.5 MB limit, so only an old browser tab uses it.

Not built: multipart or resumable uploads. A 250 MB video goes in one PUT, retried whole.

### Reading

The route and its checks do not change. Postgres is looked at first: a file whose bytes are
still in `store_files` is served from there, as before. When the row exists and the bytes do
not, the answer is a **302 to a presigned GET** (`redirectToStored`).

- The URL's signing time is the start of the current UTC day and it lasts 2 days. Everyone
  asking on the same day gets the same URL, so the browser's cache works.
- The redirect itself is cached `private, max-age=<time left minus one hour>`.
- The URL asks S3 to answer with `response-cache-control=private, max-age=31536000, immutable`,
  the same as today.
- S3 answers `Range` requests itself, so video seeking works.
- The bucket stays private. Anyone holding a URL can read the file until it expires, which is
  at most 2 days. Sharing a URL is the same kind of leak as sharing the bytes.

No CDN for now. A private CloudFront distribution with signed cookies is the next step, if
transfer costs or latency call for it.

The poster share reads photos with `fetch` and draws them from a blob (`poster.ts`), so the
canvas can be exported. Such a request follows the API's redirect to S3 with `Origin: null`,
because it crossed origins. The bucket's CORS therefore allows `GET` and `HEAD` from **any**
origin. That opens nothing: a read still needs a signed URL. Writes (`PUT`) are allowed only
from the app's origins. The poster asks with `cache: 'reload'`, because a copy an `<img>` left
in the browser's cache carries no CORS headers.

### Bucket settings (the owner's; nothing here has been run)

Bucket `app-fut-files` (any free name; it goes in `FILES_S3_BUCKET`), region `sa-east-1`:

1. **Block all public access**: all four settings on.
2. **Object ownership**: bucket owner enforced (ACLs off).
3. **Default encryption**: SSE-S3 (AES256).
4. **Versioning**: on. Add a lifecycle rule that expires noncurrent versions after 30 days.
   This is the only backup of what is in S3, since the export does not carry S3 objects
   (see "Moving").
5. **Lifecycle**:
   - expire current objects tagged `pending` = `1` after 1 day;
   - abort incomplete multipart uploads after 1 day.
6. **CORS**: the JSON below. Reads are open to any origin; uploads only from the production
   origin and any custom domain.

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

- It has **no `s3:DeleteObject`**: the API never deletes a file's bytes.
- `s3:ListBucket` is there so a HEAD on a missing object answers 404 and not 403. The API
  treats a 403 as a fault, not as a missing file, and `files copy` HEADs every file first. It
  has **no prefix condition**: a HEAD carries no `s3:prefix`, so a condition could withhold
  the 404. Listing reveals only object keys, which are file ids, in a bucket that holds
  nothing else.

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

Presigned URLs carry the signer's rights, so the browser's PUT and GET are bound by this policy
as well as by the signed headers.

### Configuration

The variables use their own names. Vercel reserves `AWS_*` names and would refuse them.

| Variable | Meaning |
| --- | --- |
| `FILES_S3_BUCKET` | The bucket. It, the access key id and the secret key all set = S3 on. Any of them unset = bytes in Postgres, as before. |
| `FILES_S3_REGION` | Unset = `sa-east-1`. |
| `FILES_S3_ACCESS_KEY_ID`, `FILES_S3_SECRET_ACCESS_KEY` | The IAM user's key. These are secrets. |
| `FILES_S3_SESSION_TOKEN` | Only for temporary credentials. |
| `FILES_S3_ENDPOINT` | Another address, path-style, for the stand-in (`http://localhost:3399`). Ignored when `VERCEL_ENV=production`. |

**Credentials and the read window.** A presigned URL stops working when the credentials that
signed it expire. With an IAM user's keys, that does not happen. With a role's temporary
credentials, it is at most the session's length, which is shorter than the 2-day read window.
Moving to a role means shortening the window to match, or presigning with a user's key.

**Rolling back** to an API older than this one makes files that are only in S3 answer 404, as
unsetting the variables does. Roll forward instead, or run `files copy` and keep the
Postgres bytes until a rollback is no longer possible.

**When the file store fails** (a network error, a timeout, or a 5xx or 403 from S3), the request
answers 503 `unavailable` and the request line has `error`. **Turning S3 off after files are in
it** makes those files answer 404 until it is turned back on, so do not do that.

### Moving the existing files

The command is `node scripts/backend.mjs files copy|prune [--apply]`. It calls
`POST /api/admin/files/move` 20 files at a time. Both modes are **dry runs** unless `--apply`
is given, and print what they would do.

- **`copy`** writes each `store_files` row's bytes to `objects/{id}`, with
  `If-None-Match: *` (it never overwrites) and the uploader `moved`. It then reads the object
  back (HEAD). Running it again says "already there". Reads are still served from Postgres,
  so nothing changes for people.
- **`prune`** deletes a `store_files` row only when the store holds an object of the same
  size. After that, reads of that file go through the redirect.

During the move, reads look in both stores: Postgres first, then S3. Each file is in one or
both, and is never missing from both.

**Export.** `transfer.ts` exports only `store_files`, so files already in S3 are not in an
export. Their backup is the bucket's versioning. Taking a copy of the bucket nightly is the
owner's to decide.

### Version skew

All changes are additions: two new paths, the `UploadDeclaration` and `UploadTicket` schemas,
and nothing removed.

- A **new web app with an old API** gets 404 on `/uploads` and falls back to the `PUT`.
- An **old web app with a new API** keeps using the `PUT`. With S3 on, that goes through
  `putThrough`.
- `GET` answers either the bytes or a redirect, and a browser follows a redirect without being
  told to.

Nothing has to be released on its own.

### Proof (2026-12-10, without AWS)

**AWS was never contacted.** These were run:

- **Signing.** 39 of 39 checks pass:
  - 10 cases of the AWS SigV4 suite (canonical request, string to sign, signature). The
    repeated-header case is skipped, since S3 requests never repeat a header.
  - The SDK's `S3RequestPresigner` and `SignatureV4` give identical signatures for the
    presigned PUT, the presigned GET (an encoded key with a response override), HEAD,
    `DELETE ?tagging`, a ranged GET, and a PUT with a body.
- **The whole flow** on `pnpm local`'s real API (PGlite) against
  `apps/api/scripts/s3-stand-in.mjs`. The stand-in checks SigV4 by its own code, written apart
  from `s3.ts`, so one checks the other.
  - In the app: a 4.8 MB PDF through the expense sheet, and a photo through the media sheet.
    Each went ticket, then PUT to the stand-in, then confirm, then the tag cleared and the file
    read back through the redirect.
  - Read back, the PDF's SHA-256 is identical.
  - A 20 MB mp4 sent directly: PUT 200, PUT again 412, confirm 204 twice, a ranged read 206.
  - Refused as they should be:
    - by the store: a changed type, one byte more, no tag, another uploader, an expired URL;
    - at confirm: nothing sent, random bytes declared as png, a size that differs, an object
      left by another account;
    - at the ticket: a 600 KB photo, a 260 MB video, an unknown group.
  - The lifecycle call removed only objects that were still pending.
  - The old `PUT` with S3 on stored in the stand-in.
  - With the stand-in stopped, the media sheet showed the failure toast and kept the file. The
    same tap went through once the stand-in was back.
  - The poster's read (`fetch` with `cache: 'reload'`, then a blob) followed the redirect to the
    stand-in, and the canvas exported.
- **Fallback.** With no `FILES_S3_*`, the ticket answers `{direct: null}` and the app's
  upload went through the old `PUT` as before.
- **Move.** A dry `copy`, then `--apply` ("copied"), then `--apply` again ("already there").
  Then `prune` dry, then `--apply`, after which the file is served by the redirect.
- **Money and trust tests.** "photos sent straight to the file store": a minor's photo is
  refused at the ticket and at confirm; outsiders are refused; a repeated confirm writes
  nothing; another uploader is refused.

**Not proven** until the owner's first run against the real bucket:

- that real S3 enforces the signed headers and `If-None-Match` on a presigned PUT;
- the real CORS, lifecycle, IAM, SSE and versioning;
- that a missing object answers 404 to the API's HEAD (it needs `s3:ListBucket`; a 403 there
  stops `files copy` at the first file);
- that cached `<img>` copies would have blocked the poster share. This is reasoned from how
  browsers cache and was not reproduced; `cache: 'reload'` avoids it either way;
- the time a phone takes to upload over real networks.
- the media sheet's progress text (`media.upload.progressSent`): uploads to the stand-in
  finish too fast for it to show, and the sheet was looked at only at 800 and 360 wide.

### For the owner to confirm

- **Keys.** Static keys for an IAM user (simplest, and what is documented here), or a role
  assumed through Vercel's OIDC (no long-lived secret; the seam is ready, the code is not).
- **Read URLs live 2 days.** Shorter means fewer cache hits; longer means a leaked link works
  for longer.
- **Pending uploads expire after 1 day.**
- **Versioning on**, with noncurrent versions kept for 30 days, and the cost that comes with it.
- **The export no longer carries files that are in S3.**
- **Files are not re-encoded, scanned or transcoded yet**, and posters are not made
  (architecture.md section 10). Only the magic number is checked. Removing objects nothing
  refers to is not built.
- **No multipart uploads.** A 250 MB video on a weak connection may need several tries.

## Work packages

All built; code comments cite them by number. 1 core wiring (the client of the real API),
2 observability, 3 migrations, environments, CI and previews, 4 custom addresses and link
previews, 5 agent access, 6 real sign-in (the owner, 2026-12-07: "lets use e-mail link and
Google (extensible to other providers) as well"; no phone code), 7 typed store, 8 the API as
its own app (built before 7).

## Rules for sessions

`AGENTS.md` binds. Beside it:

- After a build, nothing in `apps/web/.output` may contain `pg_advisory_xact_lock`,
  `store_rows` or Better Auth's server. A new page path that must reach the API is one more
  route file calling `forward` (`/api/*` is all forwarded already).
- Neon: work on a child branch. `production` is migrated or changed only on the owner's word.
- Secrets never enter the repository or the chat: they live in `.env.local` at the root of the
  main checkout (ignored) and in the deployment's settings. A session in a worktree reads that
  file by path and never prints it. `.env.example` names every variable.
- One heavy job at a time; check memory before a production build (`vite build` takes about
  2 GB); no server left running.
- A contract change follows rule 2 of "Migrations and rollback".

## Configuration

| Variable | Where | Meaning |
| --- | --- | --- |
| `VITE_PROTOTYPE` | web build | `0` = talk to the real API. Unset = prototype in the browser. |
| `API_URL` | web server | The API's address (`http://localhost:3301` with `pnpm local`). Unset = `/api/*`, `/sair`, `/entrar/pronto` and the public pages' data answer 503. A preview's build writes it into its function (`vite.config.ts`). |
| `FORWARD_SECRET` | web server and API, the same value | Proves the web app's server to the API, which then believes the visitor's address it sends. At least 32 random characters, one per environment. Unset on either side = every caller through the web app shares one per-address limit. |
| `API_BYPASS_SECRET` | web server, previews | The API project's "Protection Bypass for Automation", so a web preview reaches its API preview. |
| `PORT` | API (Node entry) | The port of `node dist/node.mjs`. Unset = 3001. |
| `DATABASE_URL` | API | Postgres (pooled endpoint), or `pglite://./.data/pglite` for a local folder. Unset = the API answers 503; there is no fallback. |
| `DATABASE_URL_UNPOOLED` | migrator | The same database without the pooler: migrations need session locks and `SET`, which the pooler does not keep. Never used to serve requests. |
| `ADMIN_TOKEN` | API, operator's scripts | Bearer token of `/api/admin/*`. Unset = those paths answer 503. At least 32 characters: a shorter one is not used to sign agents' confirmations, and each instance logs `admin.tokenShort` once (a warning, never a refusal, never its value or length). |
| `AGENT_CONFIRM_SECRET` | API | Signs agents' confirmations ("Agents"). Unset = derived from `ADMIN_TOKEN` when that has 32 characters or more; otherwise confirmations are refused. Changing it voids the confirmations in flight (five minutes). |
| `SIGN_UP` | API | `invite` = an account becomes a player only through a claim link (`invite.ts`, read per request); unset means the same. `open` (any other value, empty included) = anyone who signs in may make a player; local runs, the rehearsal and previews set it. Production runs with `invite` until stage D2 (C22.6). |
| `FOUNDERS` | API | With `SIGN_UP=invite`: the player ids, comma-separated, that may create a group. Unset = nobody. |
| `RATE_LIMITS` | API | `off` counts none of the kinds in "Rate limits" (OAuth's and sign-in's limits stay). Unset = on. Read per request. |
| `RATE_LIMIT_COMMANDS`, `RATE_LIMIT_LISTS`, `RATE_LIMIT_FEED`, `RATE_LIMIT_UPLOADS`, `RATE_LIMIT_QUERIES`, `RATE_LIMIT_PAGES`, `RATE_LIMIT_MCP`, `RATE_LIMIT_CLAIMS` | API | One kind's budget a minute, `<per account>,<per address>` (`300,1200`). Unset or malformed = the default in "Rate limits". |
| `FILES_S3_BUCKET`, `FILES_S3_REGION`, `FILES_S3_ACCESS_KEY_ID`, `FILES_S3_SECRET_ACCESS_KEY`, `FILES_S3_SESSION_TOKEN` | API | The file store ("Files"). Bucket and both keys set = uploads go straight to S3 and files are read from there; any unset = bytes in Postgres. Region unset = `sa-east-1`. The secret key is a secret. |
| `FILES_S3_ENDPOINT` | API | Another address for the file store, path-style: the stand-in (`scripts/s3-stand-in.mjs`). Ignored when `VERCEL_ENV=production`. |
| `SIGNALS` | API | Which signals vendor the API publishes to and makes tokens for ("Signals"): `appsync`, `fake` (this process only; refused in production), unset = none (pages poll). Read per use. |
| `SIGNALS_KEY` | API | The private EC P-256 JWK tokens are signed with (`scripts/signals-key.mjs`). A secret. Unset = `appsync` is off; `fake` uses a key of its own process. |
| `SIGNALS_KEY_PREVIOUS` | API | The previous key's public JWK, published beside the current one for a day after a rotation. |
| `SIGNALS_ISSUER` | API | The tokens' issuer. Unset = `AUTH_URL` + `/api/signals`, which the API serves. Set only for the trial. |
| `SIGNALS_APPSYNC_HTTP`, `SIGNALS_APPSYNC_REALTIME`, `SIGNALS_APPSYNC_API_KEY`, `SIGNALS_APPSYNC_NAMESPACE` | API | The Event API's two domains (the template's outputs), its publishing key (a secret) and the namespace (unset = `signals`). |
| `STORE_GUARD_TIMEOUT_MS` | API | How long a request waits for an instance's cache before answering 503 `unavailable` (`store.guardTimeout`). Unset = 15000. Time spent waiting for long work (a cold load, a sync, a move) does not count. |
| `ERASURES` | API | `on` = the app takes a request to erase an account (`/entrar/apagar`, C27.14). Read per request. Unset = the page sends the person to the privacy contact and asking answers 503. Also opens `forgetPlayer` (refused `unavailable` until then), in step with the web build's `VITE_SHOW_ERASURES`. Turned on only once day 8 can run: `docs/owner-setup.md` item 15, with the GitHub variable `ERASURES` that runs `erasures.yml`. |
| `SEED_ALLOWED` | API | `1` lets `backend.mjs seed` fill an empty store with the sample data. Previews and local only, never production. |
| `OPEN_BOOKINGS` | API | `1` opens court bookings (C24.11): `requestBooking`, and `decideBooking` confirming one. Unset = refused with the code `unavailable` (nothing written; an agent is told the area is not open). Cancelling or declining a booking is always allowed, so a stored booking never keeps a venue from being deleted. One variable per unfinished area the API closes, in step with the web build's `VITE_SHOW_BOOKINGS`: open both or neither. The prototype opens it exactly when it shows bookings. Read per write. |
| `SIMULATED_CHECKS` | API | `1` lets the checks the prototype only pretends to make pass as they do there: `verifyIdentity`, a payer confirming their own Pix to the pot, an invite's phone step (C23.6). Unset = refused with the code `simulated`, and an invite that asks for a phone asks for a signed-in account. Read per write. Never in production or previews; set it locally only to make such rows on purpose. |
| `AUTH_SECRET` | API | Signs sessions, hashes link secrets and addresses' counters. At least 32 random characters, one per environment. Unset = no way in is offered or accepted (`/api/auth/*` answers 503 `noSignIn`). |
| `AUTH_URL` | API | The web app's public origin (`https://...`), never the API's own: emailed links and providers' return addresses are built on it, it is the OAuth issuer for agents (`AUTH_URL/api/auth`), its pages may write to `/api/auth`, `/api/account` and `/api/mcp`, and an `https` one makes the cookies `Secure` with the `__Secure-` prefix. Required: unset = no way in. A preview's API is given its web preview's alias (`preview.yml`). |
| `API_PUBLIC_URL` | API | The API's own public origin, when connectors may be given it directly (`https://api.example.com`). Set = its `/api/mcp` is a second address tokens may be issued for ("Agents", OAuth). Unset = connectors use `AUTH_URL`'s `/api/mcp` only. |
| `AUTH_TRUSTED_ORIGINS` | API | More origins, comma-separated, whose pages may write to `/api/auth` and `/api/account`. `AUTH_URL`'s origin is always trusted. |
| `AUTH_EMAILS_PER_HOUR`, `AUTH_EMAILS_PER_DAY` | API | The most sign-in emails the deployment sends in an hour and in a day, to every address together: `500` and `2000` unless set. Past it every ask gets the same answer as before and nothing is sent; a `warn` line `auth.emailCap` says so. Each address alone: 1 a minute, 5 an hour, 10 a day. Each connection asking: 30 an hour (C26.2), so one script needs 17 addresses to spend the hour's cap. |
| `AUTH_COOKIE_DOMAIN` | API | A domain to share the session cookie across subdomains. Unset = the cookie stays on the host that set it. |
| `RESEND_API_KEY`, `EMAIL_FROM` | API | Resend, for sign-in emails; `EMAIL_FROM` on a domain verified there. Either unset = the email way in is hidden and refused (503 `noEmail`), except in a development build of the API (`build:development`), which writes the link to its log. |
| `RESEND_API_URL` | API | Another address for Resend's API, for a rehearsal against a stand-in. Ignored when `VERCEL_ENV=production`. |
| `EMAIL_TO_ONLY` | API | Off production, the only addresses Resend mails, comma-separated; unset = nobody (`email.ts`, `mayMail`). A preview or a deployment on a copy of production's database holds real addresses, so it fails closed; the asker is answered as always and the request line says `notMailedHere`. Ignored in production and with a stand-in. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | API | Both set = the Google button. Its return address is `$AUTH_URL/api/auth/callback/google`. |
| `OIDC_ID`, `OIDC_NAME`, `OIDC_DISCOVERY_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | API | All set = one more provider, any OpenID Connect one, named `OIDC_NAME`; return address `$AUTH_URL/api/auth/callback/$OIDC_ID`. A second one is a second entry in `declaredProviders()`. |
| `OIDC_LINK_DOMAINS` | API | Email domains, comma-separated (`example.com`), for which the OpenID Connect provider may join an account that already exists with the same verified address. Unset = it only makes new accounts: an address that already has one is refused (`/entrar?erro=conta`). Google always joins. |
| `MIGRATE_LOCK_TIMEOUT`, `MIGRATE_STATEMENT_TIMEOUT`, `MIGRATE_LOCK_WAIT` | migrator | `5s`, `60s`, and `600` seconds waiting for another migrator, unless set. |
| `MIGRATE_REDACT` | migrator | `1` leaves a failure's text out of its lines and keeps the SQLSTATE: set by the rehearsal. |
| `SHAPE_BASE` | `pnpm db:check` | The git ref whose `rowShape` this checkout is compared with, and whose migrations Squawk leaves out. Unset = `origin/main`. `unknown` fails the check: the release job passes it when production's commit could not be learned. |
| `APP_URL` | operator's scripts | The deployment `backend.mjs` and `migrate.mjs upgrade` talk to: the API's address, or the web app's, which passes `/api` on. |
| `WEB_URL` | operator's scripts | The web app's origin, for the claim links `backend.mjs` prints when the API does not name it (an API before C27.19); the same as `--web`. An API that names it (`AUTH_URL`) is believed over it. |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | operator's scripts | Lets them reach a deployment behind Vercel's protection (a preview, a release not yet promoted). |
| `VITE_SITE_URL` | web build | The site's origin, for absolute links in previews. |
| `VITE_SHOW_NOTIFICATIONS`, `VITE_SHOW_IDENTITY`, `VITE_SHOW_BOOKINGS`, `VITE_SHOW_ERASURES` | web build | Unfinished areas (C23.7, `apps/web/src/lib/unfinished.ts`): the profile's notification switches and the caixa's reminder; identity verification; court bookings and a venue's agenda; forgetting a guest (with the API's `ERASURES`). `1` = shown, `0` = hidden, unset = shown in the prototype and hidden with `VITE_PROTOTYPE=0`. Hidden, an area is absent for every group and its screens answer not-found. Shown on the real API, only the screens come back: nothing sends notifications, checks documents or takes a payment. `pnpm local` passes on whatever the shell has set. |
| `VITE_SENTRY_DSN` | web build | The `app-fut-web` project's DSN: the browser's errors go to Sentry (`docs/operations.md`, "Errors to Sentry"). Unset = no SDK in the build and nothing sent. Read only by a production build on the real API; `pnpm dev` and `pnpm local` never report. Not a secret. |
| `SENTRY_DSN` | API | The `app-fut-api` project's DSN: 5xx answers and the errors behind them go to Sentry. Unset = nothing loaded or sent. A development build (`pnpm local`) never reports. Not a secret. |
| `VERCEL_GIT_COMMIT_SHA`, `VERCEL_DEPLOYMENT_ID`, `VERCEL_REGION`, `VERCEL_ENV`, `VERCEL` | builds and the API, set by Vercel | Read into every log line and `/api/health` (`docs/operations.md`); `VERCEL=1` lets `caller.ts` believe Vercel's `x-real-ip`. Off Vercel the commit comes from `git`. |

`.env.example` at the root names every one, with the secrets and variables GitHub Actions needs.
Neither is set by hand: the web build compiles in `VITE_BUILD_COMMIT` (`vite.config.ts`), and
the API's build compiles in `__BUILD__` (commit, expected migrations, development or not;
`apps/api/scripts/build.mjs`, read only in `apps/api/src/build.ts`). The web project holds no
database address, `ADMIN_TOKEN` or `AUTH_SECRET`.

## Status

Everything above is built and has run in production since 2026-12-08, except where a section
says otherwise. What each package proved, its review fixes and the measurements are in git
(`git log -p -- docs/backend.md`).

### Production

- `https://app-fut-beta.vercel.app` (web) and `https://app-fut-api.vercel.app` (API), Neon
  `production` on Free, Google only, invite only (`SIGN_UP=invite`, `FOUNDERS`). Set up as
  `docs/operations.md` says.
- The first release (`1530924`) ran all 13 migrations, API then web, with `forward: vouched`.
  Previews and their seed ran on pull requests 3, 4 and 5 (pull request 3's preview ran both
  functions in `gru1`). Read back from Vercel that day: every Production variable of the API's
  project and the web's `API_URL` and `FORWARD_SECRET` are Sensitive, so `vercel pull` hands
  the release build no secret. Not read back: the region the production functions run in.
- The data: Fut Macacos only, made by seeding a local store, exporting, cutting the file to
  that group and adding the photo files, then `import`. `SEED_ALLOWED` was never set in
  production. The store started on `typed`; `store_rows` is kept current; reads were not scoped then (C24.6 scopes them).
- Seen by the owner on production: signing in with Google, the claim of their own profile, the
  group loading, the photos. Not confirmed: `FOUNDERS` by use (Sensitive, so unreadable; the
  first `createGroup` in production tells).

### Never run

- The release workflow's rollback steps, and so a rollback or an Instant Rollback for real.
- The migration rehearsal in a pull request or in the release: watch the first. Squawk has run
  in a release (run 49477217014, which it stopped, C27.26).
- The page check after a deploy (`backend.mjs page`) on Vercel; it was run only against a local
  production build.
- The nightly export (no bucket), and the hourly uptime check (`uptime.yml`, written
  2026-12-10; never run on GitHub, it starts once on `main`).
- `scripts/prototype-left-out.mjs` in the release and preview jobs, on `vercel build`'s
  output (`.vercel/output` or `apps/web/.vercel/output`, whichever it is: not known, so both
  are looked at): run only on a local `vite build` with `NITRO_PRESET=vercel`.
- A real Claude or ChatGPT connector on `/api/mcp` (only the MCP SDK's client).
- Email sign-in with a real Resend account (no sending domain).
- The typed store's releases N+1 and N+2, and `move` on real data.
- A chat app (WhatsApp) fetching a shared link; real-time across two real devices.
- A visitor's "every other list is empty": sampled on nine lists, not all thirty-two.
- A person who signs in with Google first and later by email (matters once email is on).
- `/api/account/verify` calls Better Auth directly, so Better Auth's limiter does not count it:
  what protects a link is its secret (about 190 bits) and the API's own limits.
- An older build against a newer database (`ahead` was produced by hand); a browser's reaction
  to a new epoch; an import crashing inside a piece.
- The typed store with more than two instances, at production's real size, or timed from
  Vercel next to the database. Its last round of review fixes was not read by a third reviewer.
- Agents: a Client ID Metadata Document, `API_PUBLIC_URL`, the step-up notice in a browser, an
  effect changing between dry run and confirmation, a tool that throws.
- Sign-in: two browsers racing for one claim link, `AUTH_COOKIE_DOMAIN`, the daily email total,
  `/sair` when Better Auth's sign-out fails, a minor shown to an organizer, minors in a public
  championship.
- The web app's side: the 8 s timeout of `ask.ts`, a long-lived stream through the forward, the
  API-down page in a browser, an error-boundary report, `sendBeacon` on closing a tab.

### Kept on purpose (each was a bug once)

- A JSON parameter goes to Postgres as `($1::text)::json` (or `::jsonb`): the `postgres` driver
  JSON-encodes a parameter cast to `json`, and PGlite does not show it.
- The API takes `sec-fetch-mode` off an authorize request (`oauth-http.ts`): the web forward's
  server `fetch` says `cors`, and the OAuth provider would answer a browser with JSON.
- A 413 says `connection: close`: one that left its body unread poisoned the web app's
  connection pool.
- `refuseTakenIds` (`@repo/mocks`): a command that makes a player or a membership refuses an
  id that is already a row's, or a removed membership's. `joinByInvite` could overwrite any
  player's row by naming its id.
- The typed migrations were edited in place before any shared database applied them; they are
  frozen now (rule 4). The `postgres` pool's `max` is 5.

### Measured

On 2026-12-08, from a laptop to Neon, so every statement pays the round trip. One write alone:
about 170 ms on `rows` (6 statements) and 240 ms on `typed` (10; next to the database the four
extra cost about 4 ms). Twenty writes at once across two groups are faster on `typed`, in one
group slower. A cold instance loaded about 60,000 rows in about 3 s, and no request was refused
meanwhile. The API bundle is about 13 MB.

### For the owner to confirm (OAuth for agents)

Guests may grant, with their role's permissions; `sensitive` is its own scope, off on a first
consent and on (with a line saying so) when a connected client asks for more; anonymous
`/api/mcp` answers 401 when sign-in is configured; `offline_access` lets a grant outlive the
browser session (30 days unused); an unverified client's name is shown as it gave it. No grants
for minors was confirmed, and holds for whoever `isMinorOn` names: nobody while age is ignored.

## Running it locally

`pnpm local` (`scripts/local.ps1`) does all of it: it builds the development API, migrates a
PGlite folder (`apps/api/.data`), starts the API on 3301, sets the store up as production's was
(an empty store starts on the typed tables, which subject and history reads need; a folder
seeded on `rows` before 2026-12-12 gets there with `-Reset` or `backend.mjs move`), seeds the
sample data the first time and prints the organizer's claim link, opens a small window that shows the sign-in links the
API "emails", and starts the web app on http://localhost:3300 with `API_URL` and
`VITE_PROTOTYPE=0` (so the unfinished areas are hidden; set `VITE_SHOW_*` in the shell first to see one). `-Reset` throws the local data away
first, `-As <playerId>` prints a link that makes you that player. Ctrl+C stops everything.
Sign-in there is by the emailed link, read from that window; there is no Google button unless
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set and the Google client lists that port's
return address.

The same by hand (PowerShell; any long random `ADMIN_TOKEN`, `AUTH_SECRET` and
`FORWARD_SECRET`):

1. **The API**, from `apps/api`. PGlite is one process, so migrate **before** starting it (or
   stop it first), with the same `DATABASE_URL`:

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

A production build of the API has no email without `RESEND_API_KEY` and `EMAIL_FROM`, so there
the ways in are a claim link and any provider configured.

The operator's commands, from `apps/api` in another terminal, with the same `ADMIN_TOKEN`:

```
$env:APP_URL = 'http://localhost:3301'     # or the web app's, which passes /api on
node scripts/backend.mjs health               # 503 `behind` until the migrations are applied
node scripts/backend.mjs setup
node scripts/backend.mjs person Ana Silva     # prints her claim link
node scripts/backend.mjs people
node scripts/backend.mjs link <playerId>      # a new claim link for someone without an account
node scripts/backend.mjs link <playerId> --rebind   # moves a player to whoever opens it
node scripts/backend.mjs export --out backup.ndjson
```

A claim link (`/entrar/vincular#...`, single use, 7 days) asks whoever opens it to sign in, then
makes their account that player. It is printed whole, on the web app's address: the API answers
its path (`signIn`) and the link on its `AUTH_URL` (`claimLink`), the one origin its sign-in
accepts, which a script talking to the API's own address cannot know. An API from before C27.19
answers only the path: the script then takes the web app's address from `--web <origin>` or
`WEB_URL`, or uses `APP_URL` when that is the web app's (its answers carry `x-web-commit`), and
otherwise prints no link at all rather than one on the API's address: `link` fails, `person` and
`seed` keep what they wrote, and each names the command that makes the link. So does an API nobody
signs in to (no `AUTH_SECRET`, as the preview seed's). `.data/` (in `apps/api`) is ignored by git; deleting the
folder starts over. Stop both servers when done. After changing `schema.ts`: `pnpm db:generate`
(from the root), read the SQL it wrote, `pnpm db:migrate`.
