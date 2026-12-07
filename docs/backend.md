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
| `Database` in `sql.ts` (`query`, `transaction`) | `postgres` driver; PGlite in development | same |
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
| `DATABASE_URL` | server | Postgres (pooled endpoint). Unset in development = local PGlite file. |
| `ADMIN_TOKEN` | server | Bearer token of `/api/admin/*`. Unset = those paths answer 503. |
| `VITE_SITE_URL` | build | The site's origin, for absolute links in previews. |

## Status

- 2026-12-07: server core written (`sql`, `schema`, `store`, `session`, `public-view`, `http`,
  `admin`, the three routes, `lib/data/wire.ts`), **not yet run**. Client still talks only to the
  prototype. Next: package 1.
