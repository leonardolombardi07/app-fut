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
3. **Environments, CI and previews** (Opus). Versioned migrations run at deploy; Neon branch per
   Vercel preview; environment variables documented in `.env.example`; CI runs `pnpm check`;
   a seed for previews; `docs/operations.md` (deploy, roll back, export, restore).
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
- Secrets never enter the repository or the chat: they live in `apps/web/.env.local` (ignored) and
  in the deployment's settings. `.env.example` names every variable.
- New text goes in `@repo/i18n`; new screens in `apps/web/src/lib/screens.ts`; a contract change is
  followed by `pnpm --filter @repo/api-client generate`.
- Update "Status" here, and `docs/roadmap.md`, in the same commit as the work.

## Configuration

| Variable | Where | Meaning |
| --- | --- | --- |
| `VITE_PROTOTYPE` | build | `0` = talk to the real API. Unset = prototype in the browser. |
| `DATABASE_URL` | server | Postgres (pooled endpoint), or `pglite://./.data/pglite` for a local folder. Unset = the API answers 503; there is no fallback. |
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
