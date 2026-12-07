# Operations: finding out what happened

How to answer "what went wrong, for whom, and why" on the real API (a build with
`VITE_PROTOTYPE=0`). Written 2026-12-07 with work package 2 (observability) of `docs/backend.md`.
Deploying, rolling back and restoring are added here by package 3.

## The short version

| Someone says | Do |
| --- | --- |
| "It showed **Código a1b2c3d4**" | `node scripts/backend.mjs find a1b2c3d4` |
| "It failed around 20:10" | `node scripts/backend.mjs events --around 20:10` (then `commands --around 20:10`) |
| "Ana's goal did not save" | `node scripts/backend.mjs events --person Ana --around 20:10` |
| "What did Ana do tonight?" | `node scripts/backend.mjs commands --person Ana --since 19:00` |
| "The app broke on my phone" | `node scripts/backend.mjs events --kind client --around 20:10` |
| "Is it up?" | `curl https://<site>/api/health` |

The script runs from `apps/web` with `APP_URL` (or `--url`) and `ADMIN_TOKEN` set, as in
`docs/backend.md` "Running it locally". Times are read and printed in the machine's time zone (the
header of every listing says which); the database and the logs keep UTC. `--around` looks 15
minutes either side (`--window 30` for more). Add `--json` to any listing for every field.

## How the pieces join

```
browser                         server (one function call)                 Postgres
x-request-id: a1b2c3d4-...  ->  context (request id, trace id, timings) -> store_commands.request_id
failure notice "Código a1b2c3d4"  one JSON line on stdout                  store_events.request_id
client reports (last request id)  x-request-id + server-timing back
```

- **Request id.** The browser makes one per API request (`apiFetch` in `lib/data/real-api.ts`) and
  sends it as `x-request-id`; the server keeps a sane one and makes one otherwise (`observe.ts`), and
  answers with it. A failure notice shows its first 8 characters as **Código**, and the browser
  console logs the whole id. Searches by code match the start of the id, in any case.
- **Trace id.** From a W3C `traceparent` header when the caller sent one, else new. Nothing sends
  one yet; it is there so a tracing vendor's spans line up with these lines later.
- **Command id.** Made once per command by the client; every retry of a command keeps it, with a
  new request id each try. `find` lists the other tries of the same command.
- **Client id.** One per open page (`x-client-id`). Joins a page's requests, its reports and the
  change feed.
- **Actor.** The signed-in player's id, never a name. `backend.mjs` shows names by asking the
  server for its list of people; the logs never hold them.

## What is kept, where, and for how long

| What | Where | Kept |
| --- | --- | --- |
| Every request to `/api/*`, `/entrar/{token}`, `/sair`: one line | stdout, so Vercel's runtime logs | Vercel: 1 hour on Hobby, 1 day on Pro, longer with Observability Plus or a log drain (check the plan's current terms) |
| Every applied command, with its input, actor, request id and time until stored | `store_commands` | Forever (it is the audit trail; `export` takes it out) |
| Every refused command or upload (4xx), every server failure (5xx), every sign-in link that was not one | `store_events` | 30 days |
| Browser errors and each page's web vitals | `store_events` (`client.error`, `client.vitals`) | 30 days |

Reads that succeed, and reads refused for want of a session (the change feed polls every 1.5 s),
are only on stdout: durable storage is for what someone may come asking about. Old events are
deleted by one indexed `DELETE`, at most once an hour per server instance, and on every `setup`.

## The request line (stdout)

One JSON line per request, written when it ends. Undefined fields are left out.

| Field | Meaning |
| --- | --- |
| `time` | When the line was written (the request's end), ISO, UTC |
| `level` | `info` (below 400), `warn` (4xx), `error` (5xx) |
| `event` | `http.request`; `event.notStored` when a durable event could not be written |
| `requestId`, `traceId`, `spanId` | See above. `spanId` is this server's part of the trace |
| `method`, `route` | The route as a pattern: `/api/v1/commands/recordGoal`, `/api/v1/photos/{id}`, `/entrar/{token}`; anything else `:other`. Never the address as asked, which may hold a token |
| `status`, `durationMs` | The answer's status and the whole time on the server |
| `outcome` | `ok`, a contract code (`invalid`, `unauthenticated`, `forbidden`, `notFound`, `conflict`), `error` (5xx), `unavailable` (no store, or the store did not answer), `limited` (too many reports), `unknownLink` |
| `caller` | `member` (signed in), `visitor` (a public championship), `anonymous`, `operator` |
| `actor`, `clientId` | The player id, and the page's id |
| `command`, `commandId` | For a command |
| `changeSeq`, `rowsChanged` | For a write that changed something: where the store moved to, and how many rows |
| `dbMs`, `dbQueries` | Time spent in Postgres and the number of statements |
| `lockWaitMs` | For a write: time waiting to be the only writer (this instance's queue and the database lock together) |
| `vercelId` | Vercel's own request id (`x-vercel-id`), to find the same request in Vercel's request logs |
| `commit`, `deployment`, `region`, `environment` | From `VERCEL_GIT_COMMIT_SHA` (else the build's commit), `VERCEL_DEPLOYMENT_ID`, `VERCEL_REGION`, `VERCEL_ENV` (else `local`) |
| `error` | For a 5xx or a store that failed: `name`, `message`, `stack`. Never the error object itself |

Never in a line: request or response bodies, cookies, tokens, query strings, connection strings,
IP addresses, names or anything a person typed (a refusal's message is kept in `store_events`
only). A command's input stays in `store_commands`.

The browser sees the timings too: every answer carries `x-request-id` and
`server-timing: total;dur=..., db;dur=...;desc="N queries", lock;dur=...`, shown in the network
panel's Timing tab.

## The durable tables

`store_events`: `at`, `kind` (`refused`, `error`, `client.error`, `client.vitals`), `request_id`,
`trace_id`, `actor`, `client_id`, `route`, `command`, `command_id`, `status`, `code` (the outcome;
for a browser error where it was caught: `error`, `rejection` or `boundary`), `message` (a
refusal's words, an error's name and message), `detail` (JSON text: a stack; for browser reports
the build commit, viewport, user agent, route pattern, the page's last request id and how many
times the same error happened; for vitals LCP and INP in ms and CLS).

`store_commands` gained `request_id` and `duration_ms` (from the request's arrival until the
command was written, its commit excluded). Rows applied before package 2 have neither.

`setup` creates and alters what is missing; run it once after deploying this version on an
existing database, or every command fails on the new columns (package 3 moves this into versioned
migrations run at deploy).

## The browser's reports

`lib/telemetry/index.ts` is in the first script and only listens: uncaught errors, unhandled
rejections, and what the error boundaries catch (`RouteError`, the data boundary). It loads
`reporter.ts` when the browser is idle after the page is interactive. The reporter sends to
`POST /api/v1/telemetry` in batches after 2 s, by `sendBeacon` when the page is hidden or
closed; at most 20 errors a page load, the same error counted instead of sent again; it never
throws and never reports its own failures. Web vitals (LCP, INP, CLS) go once per page load,
when the page is first hidden, as one `client.vitals` event.

The server accepts a visitor too, and bounds everything: 32 KB and 10 reports a batch, capped
text, 30 reports per client and 1000 from everyone per ten minutes (counted in the database, so
across instances), and 300 a minute per instance before the database is asked. The route is the
router's pattern (`/app/$groupId/`), never the address.

A prototype build (the default) reports nothing: there is no server.

## Health

`GET /api/health` answers `{ status, store: { reachable, ms }, seq, commit, deployment, region,
environment }`. 200 with `cache-control: public, max-age=5, s-maxage=5`; 503 `unconfigured` when
`DATABASE_URL` is not set, 503 `unreachable` when the store does not answer within 3 s or is not set up (`setup` not run); the request line on stdout has the reason. No secret
is in it. Point an uptime check at it.

## Plugging in a vendor

No vendor is chosen. Everything above is built so one plugs in at one place:

| Vendor kind | Plug in at | Notes |
| --- | --- | --- |
| Log sink (Axiom, Better Stack, Datadog logs...) | A Vercel log drain: no code | The lines are already JSON with stable field names; index `requestId`, `actor`, `route`, `outcome`, `commandId` |
| Errors, server (Sentry...) | `keepIfFailed` in `lib/server/observe.ts` | It already has the error, request id, trace id, actor, route and command. Keep `store_events` as the copy that outlives the vendor's plan |
| Errors, browser | `report` in `lib/telemetry/reporter.ts` | Or replace the reporter with the vendor's SDK, loaded the same way (on demand, after interactive), and keep the request id as a tag |
| Traces (OpenTelemetry, Honeycomb...) | `observe` (a span per request), `timed` in `lib/server/sql.ts` (a span per statement), `write` in `lib/server/store.ts` (lock wait) | The trace id already comes from `traceparent`; make the browser send one from `apiFetch` |
| Metrics | The request line | Counts and timings by `route` and `outcome` are derived from the lines in the sink |
| Session replay | Loaded like the reporter, from `startTelemetry` | Mask every input; never on screens with money or minors without review |
| Uptime | `/api/health` | |

## Limits worth knowing

- A refused command's message is the contract's English text from the handlers; the person saw
  the Portuguese notice for its code.
- The `postgres` driver path (Neon) has not run yet; the context reaches its statements through
  `AsyncLocalStorage.bind`, which is expected to hold but is unproven there.
- The client rate limit trusts the client id a browser sends; the global and per-instance caps are
  what stop a flood.
- A request that never reached the server (offline) has a code in the notice and nothing on the
  server: `find` says so.
