# Operations

Two halves, for the real API (a web build with `VITE_PROTOTYPE=0`, and the API beside it):
**finding out what happened** (written 2026-12-07 with work package 2 of `docs/backend.md`), and
**changing production and coming back from a mistake** (package 3, the same day): deploy, roll
back, restore, export, the previews, and the owner's switch-over steps at the end. Why it is
built this way is in `docs/backend.md`, "Migrations and rollback".

Since package 8 there are two apps and two Vercel projects: **the API** (`apps/api`, all server
code, the only one with a database or a secret) and **the web app** (`apps/web`, the pages). The
browser only ever calls the web app's address; the web app's server passes `/api/*`, `/sair`
and `/entrar/pronto` on to the API and asks it itself for the public pages' data
(`docs/backend.md`, "The backend as its own app").

## The short version

| Someone says | Do |
| --- | --- |
| "It showed **Código a1b2c3d4**" | `node scripts/backend.mjs find a1b2c3d4` |
| "It failed around 20:10" | `node scripts/backend.mjs events --around 20:10` (then `commands --around 20:10`) |
| "Ana's goal did not save" | `node scripts/backend.mjs events --person Ana --around 20:10` |
| "What did Ana do tonight?" | `node scripts/backend.mjs commands --person Ana --since 19:00` |
| "The app broke on my phone" | `node scripts/backend.mjs events --kind client --around 20:10` |
| "Is it up?" | `node scripts/backend.mjs health` (or `curl https://<site>/api/health`) |
| "The release is bad" | Roll back (below): seconds, and it touches no data |
| "The data is wrong since 20:10" | Restore (below) |

The script runs from `apps/api` with `APP_URL` (or `--url`) and `ADMIN_TOKEN` set, as in
`docs/backend.md` "Running it locally". `APP_URL` may be the API's own address or the web app's,
which passes `/api/*` on. Times are read and printed in the machine's time zone (the
header of every listing says which); the database and the logs keep UTC. `--around` looks 15
minutes either side (`--window 30` for more). Add `--json` to any listing for every field.

## How the pieces join

```
browser                        web app (forward)        API (one function call)                  Postgres
x-request-id: a1b2c3d4-... ->  passed on as is      ->  context (request id, trace id, timings) -> store_commands.request_id
failure notice "Código a1b2c3d4"                        one JSON line on stdout                    store_events.request_id
client reports (last request id)  <- x-request-id, server-timing, x-web-commit
```

- **Request id.** The browser makes one per API request (`apiFetch` in `lib/data/real-api.ts`) and
  sends it as `x-request-id`; the web app passes it on unchanged, the API keeps a sane one and makes
  one otherwise (`observe.ts`), and answers with it. A page the web app renders on its server
  (`/c/...`, `/p/...`, a share picture) gets one id for the whole render, sent on each of its
  calls to the API (`lib/api-link/ask.ts`) and set as the page's own `x-request-id`: the code on
  a broken public page finds its API lines. A failure notice shows its first 8 characters as **Código**, and the browser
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
| Every request to `/api/*`, `/entrar/pronto`, `/sair`, and every call the web app's server makes for a page: one line | The API's stdout, so the API project's runtime logs | Vercel: 1 hour on Hobby, 1 day on Pro, longer with Observability Plus or a log drain (check the plan's current terms) |
| Every applied command, with its input, actor, request id and time until stored | `store_commands` | Forever (it is the audit trail; `export` takes it out) |
| Every refused command or upload (4xx), every server failure (5xx), every sign-in step (asked, succeeded, failed) and account change | `store_events` | 30 days |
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
| `event` | `http.request`; `event.notStored` when a durable event could not be written; `auth.emailCap` (`warn`) when the deployment's hourly or daily total of sign-in emails is reached and an ask sent nothing; `oauth.registrations` (`warn`, with `count`) each time the hour's total of OAuth client registrations passes a multiple of 600 (nothing is refused for it: alert on it, then look at the addresses); `oauth.sweep` (`error`) when the clean-up of spent agent tokens and unused clients failed |
| `requestId`, `traceId`, `spanId` | See above. `spanId` is this server's part of the trace |
| `method`, `route` | The route as a pattern: `/api/v1/commands/recordGoal`, `/api/v1/photos/{id}`, `/api/account/verify`, `/api/auth/callback/{provider}`, `/api/account/sessions/{id}`, `/api/account/landing` (what `/entrar/pronto` passes on), `/api/account/sign-out` (`/sair`); anything else `:other`. Never the address as asked, which may hold a token |
| `status`, `durationMs` | The answer's status and the whole time on the server |
| `outcome` | `ok`, a contract code (`invalid`, `unauthenticated`, `forbidden`, `notFound`, `conflict`), `error` (5xx), `unavailable` (no store, or the store did not answer), `limited` (too many reports), `noSignIn` (no `AUTH_SECRET`, or the email way asked for without an email provider) |
| `signIn`, `provider` | On `/api/auth/*`: `asked`, `succeeded` or `failed`, and the way (`email`, `google`, an OpenID Connect provider's id). Never the address or the link |
| `caller` | `member` (signed in), `visitor` (a public championship), `anonymous`, `operator` |
| `actor`, `clientId` | The player id, and the page's id |
| `command`, `commandId` | For a command |
| `changeSeq`, `rowsChanged` | For a write that changed something: where the store moved to, and how many rows |
| `dbMs`, `dbQueries` | Time spent in Postgres and the number of statements |
| `lockWaitMs` | For a write: time waiting to be the only writer (this instance's queue and the database lock together) |
| `engine` | Which store served: `rows` (`store_rows`) or `typed` (a table per resource). "Moving to the typed store" |
| `scopes` | For a typed write: the scopes it held (`g:<group>`, `p:<player>`, `v:<venue>`; up to eight, spaces between) |
| `lockWaitGlobalMs`, `lockWaitScopesMs`, `headWaitMs` | For a typed write: the wait for the shared lock (long only behind an operator change), for its scopes (behind other writes to the same group), and for the head (`store_meta`, the one point every write passes) |
| `attempts`, `retried` | For a typed write: how many times it ran, and why it ran again: `scope` (it wrote outside what it held), `version` (a row changed meanwhile), `unique`, `deadlock`, `behind` |
| `syncedRows` | Rows the typed tables took in from `store_rows` before answering (after an import, or writes by a build on `rows`) |
| `reader` | For a list: `member:<groups>` (how many groups the person reads, with `READ_SCOPE=on`), `member` (unscoped, `READ_SCOPE` unset), `visitor` |
| `vercelId` | Vercel's own request id (`x-vercel-id`), to find the same request in Vercel's request logs |
| `commit`, `deployment`, `region`, `environment` | From `VERCEL_GIT_COMMIT_SHA` (else the build's commit), `VERCEL_DEPLOYMENT_ID`, `VERCEL_REGION`, `VERCEL_ENV` (else `local`) |
| `error` | For a 5xx or a store that failed: `name`, `message`, `stack`. Never the error object itself |

A statement slower than 250 ms writes a line of its own: `event: db.slow`, `level: warn`, the
request id, `ms` and the statement's first 80 characters (never its parameters). Waits for a lock
show there too.

Never in a line: request or response bodies, cookies, tokens, query strings, connection strings,
IP addresses, names or anything a person typed (a refusal's message is kept in `store_events`
only). A command's input stays in `store_commands`.

The browser sees the timings too: every answer carries `x-request-id` and
`server-timing: total;dur=..., db;dur=...;desc="N queries", lock;dur=...`, shown in the network
panel's Timing tab.

## The durable tables

`store_events`: `at`, `kind` (`refused`, `error`, `client.error`, `client.vitals`, `signIn`,
`account`), `request_id`,
`trace_id`, `actor`, `client_id`, `route`, `command`, `command_id`, `status`, `code` (the outcome;
for a browser error where it was caught: `error`, `rejection` or `boundary`), `message` (a
refusal's words, an error's name and message), `detail` (JSON text: a stack; for browser reports
the build commit, viewport, user agent, route pattern, the page's last request id and how many
times the same error happened; for vitals LCP and INP in ms and CLS). A `signIn` event's `code`
is `asked`, `succeeded` or `failed`, its `message` the reason or the refusal
(`addressLimited`, `totalLimited` when the deployment's cap was reached, Better Auth's error
code), its `detail` the provider; an `account` event's `code` is `claimLinkMade`, `claimed`,
`rebound`, `playerCreated`, `sessionsEnded` or `signOutFailed` (`/sair` could not end the
session on the server; its cookies were cleared anyway), with the
player in `actor` or `detail`. Neither ever holds an email address or a secret.

The sign-in tables (`auth_user`, `auth_session`, `auth_account`, `auth_verification`,
`auth_rate_limit`, `auth_claims`, `auth_email_sends`) belong to Better Auth and `account.ts`;
read them, never write them by hand. In the database an email address lives only in
`auth_user`; an export file holds them too (below), so it is kept like the database itself.

`store_commands` gained `request_id` and `duration_ms` (from the request's arrival until the
command was written, its commit excluded). Rows applied before package 2 have neither.

The tables are made and changed only by the migrations (`apps/api/migrations`, applied by
`apps/api/scripts/migrate.mjs`). `setup` makes sure of the store's one row and clears old events; it
is run once on a new database, after the first migration.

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

A prototype build (the default) reports nothing: there is no API.

## Health

`GET /api/health` answers `{ status, store: { reachable, ms }, seq, epoch, migrations: { applied,
expected, missing, unknown }, upgrades: { pending }, rows: { stored, reads, writes, writable }, importing,
engine: { engine, seq, typedSeq, behind, rowsCurrent, sync? }, forward, commit, deployment, region, environment }`. No secret is in it.
`engine` is `null` on a database migrated and not yet set up. When the typed tables are behind,
health catches them up as any request would and says how it went (`engine.sync`: `{ ok, rows }`
or `{ ok: false, error }`); `rows.writable` is false while they stay behind. Point an uptime check at its
status code, through the web app's address: that one request proves both apps.

The web app has no health of its own (it has no state). Every answer it passes on carries
`x-web-commit`, its own build's commit, so `/api/health` asked through the web app says which
web build and which API build answered. `forward` says whether the API believed the web app's
`FORWARD_SECRET` and the visitor's address with it: `vouched`, else `refused` (the secret is
unset, under 32 characters or different on one side) or `noAddress`; `direct` when the request
did not come through the web app. Asked through the web app it is never cached. `backend.mjs
health --web-commit <sha>` (the release and preview gate) fails unless the web build is that one
and `forward` is `vouched`; it asks with a query of its own (`?fresh=...`), so no answer the CDN
kept stands in for its own. A refused secret also writes `caller.forwardRefused` (API, at most
once a minute per instance) and a secret under 32 characters `forward.secretRefused` (web, the
same): neither value is ever written.

A forward that cannot reach the API, or gets no headers back within 15 s (2 min with a body to
send first), answers 503 `unavailable` with the request id and writes `forward.failed`. A page
that cannot ask the API (`/c`, `/p`, the share picture) writes `ask.unreachable` (the picture's 503 carries the same request id), and an answer
this build cannot read (a newer API) `ask.unreadable`, then keeps the generic preview. With the web app's `API_URL` unset, or the API not answering, everything
under `/api` answers 503 with the contract's error code `unavailable`.

| `status` | Code | Meaning | Do |
| --- | --- | --- | --- |
| `current` | 200 | The database has exactly the migrations this build expects | Nothing |
| `ahead` | 200 | The database has migrations this build does not know (`migrations.unknown`). Normal between "migrate" and "deploy", and after a rollback: the build serves | Nothing, unless it stays so after a release finished |
| `behind` | 503 | A migration this build expects is not applied (`migrations.missing`). The API and admin answer 503 `behind` too | Run the migrator; the build serves within seconds of it |
| `unconfigured` | 503 | `DATABASE_URL` is not set | Set it |
| `unreachable` | 503 | No answer within 3 s; the request line on stdout has the reason | Look at Neon's status and the line |

Beside the status, on a 200: `upgrades.pending` names row upgrades of this build that have not
run (`pnpm db:upgrade`, or the release job, runs them), and `rows.writable: false` means the
store holds rows newer than this build reads: it answers reads, and every write with 503
`outdated`. That is a rollback gone one release too far; roll forward again. It is also false
while `importing` is true: an import is loading the store (finish or abandon it, "Export and
import"). 200 answers carry
`cache-control: public, max-age=5, s-maxage=5`.

`node scripts/backend.mjs health --expect current --commit <sha>` exits 1 unless the deployment
is that build, `current`, with no upgrade pending and writable: what the release job asks.

## Deploying

After the switch-over (last section), a push to `main` is released by
`.github/workflows/release.yml`, one release at a time, never cancelled. The API goes first and
the web app after it:

1. Lint, build, type-check, `pnpm db:check`: `drizzle-kit check`, and the row-shape check
   against the commit the API's public address reports (a release may not write a row shape the
   build it replaces cannot read).
2. If the release carries a migration or changes `upgrades.ts`: a Neon branch
   `pre-release/<commit>` of `production`, kept 7 days. It is the state before the release.
3. `migrate.mjs` on `production` (the direct connection). One JSON line per file; a file that
   fails leaves nothing and stops the release here, with both running apps untouched and
   `current`.
4. **The API**: deploy to its project **without the address** (`--skip-domain`): the API's address
   still answers from the release before, which now says `ahead`.
5. `migrate.mjs upgrade`: the new API runs its row upgrades.
6. The new API's health must be `current`, this commit, nothing pending, writable. If not, the
   job fails and nothing was promoted.
7. Promote the API, and its public address must say the same within a minute. From here the
   web app of the release before runs on the new API (the version-skew rule below).
8. **The web app**: build it with the web project's production variables (its `API_URL` is the
   API's public address), deploy without the address, and ask `/api/health` through it: the
   answer must be this API commit and carry this web commit (`--web-commit`).
9. Promote the web app; then both public addresses must report this release within a minute.
10. On a failure after a promotion: the web app is rolled back first, then the API, each to the
    deployment before. The database stays migrated (rule 1 makes that safe).

**The version-skew rule.** Between steps 7 and 9, and for any visitor whose page was loaded
before step 9, the API of release N serves the web app of release N-1 (and after a web rollback,
for as long as it lasts). So the API only adds: a release never removes or renames a path,
query, command, response field, cookie or header that the web app before it uses, and a new
input is optional. Something the web app stopped using is removed one release later. The
reverse never happens: a web app is never promoted before its API, and is rolled back first.

Until the switch-over, the job stops after step 1 with a notice, and Vercel deploys `main` by
itself as it always did (the prototype, with no API).

By hand, from `apps/api` (the same steps, when the job cannot run): set
`DATABASE_URL_UNPOOLED` and run `node scripts/migrate.mjs status`, then `node scripts/migrate.mjs`;
`pnpm build` and `vercel deploy --prebuilt --prod --skip-domain` in `apps/api` with the API
project's id; `APP_URL=<API deployment> node scripts/migrate.mjs upgrade`;
`node scripts/backend.mjs health --expect current`; `vercel promote`; then the web app from the
repository root (`vercel build --prod`, `vercel deploy --prebuilt --prod --skip-domain` with the
web project's id, `health --web-commit` through it, `vercel promote`).

A pull request that adds a migration is linted (Squawk) and rehearsed on a one-day copy of
`production` by `ci.yml`, which posts the migrator's lines and the schema diff on it. Writing
one: change `apps/api/src/schema.ts`, `pnpm db:generate`, read the SQL, and say in
the pull request how it is undone. A migration only adds (expand, then contract); a file never
changes once on `main` (`ci.yml` compares each by name and content, so the move to `apps/api`
was not a change); what cannot run in a transaction goes in a file of its own that starts
with `-- migrate:no-transaction` (`pnpm --filter @repo/api exec drizzle-kit generate --custom`).
If such a file fails while building an index, Postgres leaves the index behind, invalid. The
migrator then refuses to go on and names it (`pnpm db:status` lists `invalidIndexes`): drop it
(`DROP INDEX CONCURRENTLY IF EXISTS <name>`), fix what made it fail, and run the migrator again.

The rehearsal's comment is a summary: files, timings, and for a failure the statement's number
and SQLSTATE. The error's text is left out on purpose, because it can quote a row of
production; to read it, run the migrator against a branch you may read. `pnpm db:check` also
fails a pull request whose `rowShape.writes` is above the `reads` of the branch it merges
into: ship the release that reads a new field first.

## Rolling back

| What | Do | Safe because |
| --- | --- | --- |
| The web app misbehaves | Its project: Instant Rollback (dashboard, or `vercel rollback`) | The version-skew rule: the API serves the web app before |
| The API misbehaves | Roll the web app back first, then the API's project | Migrations only add, so the API before runs on the newer tables and says `ahead` |
| The migration failed | Nothing: it left nothing. Fix it in a new commit | One transaction per file |
| The migration applied and was wrong | A new migration forward | - |
| After a rollback, writes answer 503 `outdated` | The release rolled back from had started writing a row shape the one before does not read. Roll forward (promote the newer deployment again), or fix forward | The guard refuses instead of stripping fields |
| The typed store misbehaves (release N) | `backend.mjs move --back`: served from `store_rows` again at once; a rollback of the build works too | N keeps `store_rows` current on both engines ("Moving to the typed store") |
| A row upgrade was wrong | A new upgrade forward; if rows were damaged, restore | Upgrades are commands in all but name: logged, in the feed |

A rollback never touches the database. Vercel stops auto-assigning the production address
after an Instant Rollback until a deployment is promoted again; the release job promotes
explicitly, so the next release takes the address back. Never roll the API back alone while
the web app of its release is promoted: that web app may need what only the newer API has.

## Restoring

For rows that are wrong: a bug wrote them, or someone did what cannot be undone by hand. It
moves the whole store back to a moment and then sends again what should stand. Neon keeps
6 hours of history on Free and 7 days on Launch: past that, only an export helps.

From `apps/api`, with Neon's CLI signed in (`neon`), `ADMIN_TOKEN` set and `APP_URL` the API's address:

1. **Find the moment.** `node scripts/backend.mjs commands --around 20:10` lists the commands
   with their `seq`. Note the last good `seq` (call it G) and the time just after it, in UTC.
2. **Stop writes if you can** (Vercel: pause the API's project, or tell people), until step 4 is done.
3. **Restore**: `neon branches restore production production@<time> --preserve-under-name
   before-restore-<date>`. Seconds. On Windows do not use `^self`; name the branch. The state
   that was replaced is now the branch `before-restore-<date>`.
4. **`node scripts/backend.mjs epoch`, at once**, before anything is written or sent again. The
   restore brought the old epoch back with the data, so nothing yet tells an open page that
   the store went back in time. (If health says `behind`, the restore also undid a migration:
   run the migrator first, then `epoch`.)
5. **Read the replaced state.** Give that branch a compute
   (`neon branches add-compute before-restore-<date> --type read_write`), start a build against
   it on your machine (`pnpm build`, then `node dist/node.mjs` with `DATABASE_URL` from `neon
   connection-string before-restore-<date> --pooled` and a `PORT` of its own), and `node scripts/backend.mjs export --url
   http://localhost:<port> --out before.ndjson`. Stop that server.
6. **Look first**: `node scripts/backend.mjs replay before.ndjson --after G --skip <the bad seqs>
   --dry` prints what would be sent.
7. **Replay** against the site, without `--dry`. Each command is applied as its actor, at its
   time, with the ids it got the first time; one already applied is left alone, so running it
   twice is harmless. It stops at the first command that is refused or fails, having stored
   nothing of it: fix or `--skip` it and run again.
8. **`node scripts/backend.mjs epoch` once more**, so that every open page reads everything
   again now that the replay is in.
9. `node scripts/backend.mjs health --expect current`, and look at what was wrong.

The order is enforced where it can be:

- **A replay is refused until step 4 was done.** The export of the replaced branch carries its
  epoch, and both the script and the server (`409 sameEpoch`) refuse to send a command again
  into a store that still has that epoch.
- **A server instance cannot write against the lost timeline**, whatever was forgotten. Besides
  the epoch, each instance remembers when the last write it read was stored and asks the store
  for it again on every request; the same `seq` written again after a restore was stored at
  another instant, and the instance then reads everything afresh before it answers.
- **A replayed command that asks for another number of ids than the log has** (the rules
  changed since) fails inside its transaction, stores nothing (`409 idMismatch`), and the replay
  stops there.

What stays the operator's care is the browsers: between the restore and step 4 an open page
goes on showing the lost timeline, and its next command is judged against the restored store
(refused if it names something that no longer exists). Hence "at once".

What the replay does not bring back, because it is not a command: people added by the
operator, accounts, sessions and claim links made after the moment (make new claim links),
and photos
uploaded after it (they are in `before.ndjson`; ask for a session's help to copy them).

The kept branch becomes the parent of `production` and cannot be deleted while `production`
lives, so every restore uses one of the project's 10 branches for good.

## Export and import

`node scripts/backend.mjs export --out store.ndjson` writes everything, one JSON record per
line: the store's head, every row, the command log, the old sessions (hashes only), the
accounts (each one's email, name, player and the ids of its provider accounts; never a token),
and every uploaded file. Better Auth's sessions, pending links and claim links are not in it:
after an import everyone signs in again, and comes back to the same player. It reads in pages and starts over if the store moved meanwhile, so the file is
one moment. It is the copy no vendor holds; `.github/workflows/export.yml` takes it nightly to
a bucket once one is chosen (switch-over, step 9), from the API's own address.

`node scripts/backend.mjs import store.ndjson` loads it into an **empty, migrated** store
(`seq` 0; anything else is refused with 409): a new Neon project, another provider's Postgres,
a local PGlite folder. Accounts are there (people sign in again and are the same player),
uploads are there, and the store gets a new epoch. An export of format 1 (before accounts)
still loads. Moving providers is: migrate the new database, deploy an API against it, import, point
the API's address (or the web app's `API_URL`) at it.

While an import runs nothing else writes: the store is marked, every command, upload and
operator change answers 503 `importing`, and health shows `importing: true`. **If an import
stops half way** (a lost connection, a crash), the store stays marked. Either run the same
command with the same file again: it picks up, since every piece is safe to send twice; or
give it up with `node scripts/backend.mjs import --abandon`, which removes what was loaded
and lets the store take writes again. A different file is refused until one of the two is done.

## Moving to the typed store

Release N (package 7, docs/backend.md "Typed store") serves from either of two stores, named in
`store_meta.engine` and shown by health (`engine`) and every request line: `rows`, the one table
`store_rows`, and `typed`, a table per resource. N keeps `store_rows` current on both, so going
back loses nothing. A store set up empty (a preview, a local folder) starts on `typed`; an
existing one stays on `rows` until moved. The move is one transaction under the write lock:
nothing is written meanwhile (about half a second for 1,500 rows on PGlite, 2.8 s with the
round trips from a laptop to Neon); writes wait, none is refused.

With `APP_URL` and `ADMIN_TOKEN` set for the environment (`dev` first, a week before
production):

1. `node scripts/backend.mjs health --expect current --commit <N's commit>`: N is deployed,
   migrated (`typed_store`, `typed_store_keys`, `command_id_unique`,
   `open_championship_scopes`, `typed_generation`, `validate_typed_checks`) and writable.
2. `node scripts/backend.mjs export --out before-move.ndjson`: the copy outside the database.
3. `node scripts/backend.mjs store`: `engine rows`.
4. `node scripts/backend.mjs move`. It answers `Moved at seq <n>: <rows> rows, digest <d>.`
   A mismatch (`The copy did not match; nothing changed.`, with the resources whose counts
   differ, exit 1) stores nothing: the store is still on `rows`; keep the output and stop. So
   does a copy the database refuses (`The database refused the copy; nothing changed.`, with
   the error code and the constraint, exit 1).
5. `node scripts/backend.mjs verify`: `The same.` (both digests, one snapshot, and no row stored
   under another scope than its body gives; any such are listed under `scopes`).
6. Use the app; watch the request lines: `engine: typed`, `attempts` mostly 1, `retried`
   rare, `lockWaitScopesMs` near 0 except for writes to one group at the same moment,
   `db.slow` only where a write waited on a lock another held, never a `store.guardTimeout`
   line (an instance's cache held past 15 s, `STORE_GUARD_TIMEOUT_MS`, by something other than
   a load, a sync or a move: a bug, report it). Health: `engine.behind` 0.
7. Run `verify` again after a day of writes: still `The same.` (the mirror kept up).

Scoped reads are separate from the move: leave `READ_SCOPE` unset until the screens listed in
`docs/backend.md` ("Typed store", "Reading") read another way. Turning it on (`READ_SCOPE=on`
on the API project, then a redeploy) needs no data change and is undone by unsetting it; the
request line then says `reader: member:<groups>` instead of `reader: member`.

Going back while on N: `node scripts/backend.mjs move --back` (`Served from store_rows again.`),
then `verify` shows the typed side as it was; `move` again later copies afresh. An Instant
Rollback to the build before N needs nothing first: that build reads and writes `store_rows`
only, and when N serves again its typed tables catch up by themselves (`syncedRows` on the first
request, `engine.behind` back to 0); every other N instance then reads everything again (the
sync raised `typed_generation`), so none serves what it read before.

After an import into a store on `typed`, the typed tables are behind (`engine.behind` is the
imported `seq`) until the first request, which takes the rows in; `verify` then says
`The same.`.

**When the typed tables cannot catch up.** Health shows `engine.sync` with `ok: false` and a
message, `writable: false`; requests answer 503 `unavailable` ("The typed tables cannot catch
up: ..."); the log has `store.syncFailed` with the same message, at most every 30 s per
instance. It means a row in `store_rows` (written by the previous build, or imported) that the
typed tables refuse; the message names the resource and the row's key. `store_rows` is current,
so nothing is lost:

1. `node scripts/backend.mjs move --back`: `Served from store_rows again.` The app works again
   at once (every instance reads `engine` on its next request).
2. Find the row named in the message (`backend.mjs export` and search for its key, or ask
   whoever wrote it). Usually its parent is gone or a field breaks a check; fix it through the
   app or a corrective row upgrade, never by editing the typed tables.
3. `node scripts/backend.mjs move`. If the copy still fails it answers
   `The database refused the copy; nothing changed.` with the code and the row (`app` when the
   copy itself refused it); repeat step 2. Then `verify`: `The same.`

A first request after a deploy loads every table (about 3 s for 60,000 rows from a laptop to
Neon); requests that arrive meanwhile wait for it and are not refused.

The point of no return is release N+1's first write: it stops writing `store_rows` and
`move --back` answers that there is no going back. Do not ship N+1 before a week on `typed` in
production with `verify` the same every day. After it, the way back is a restore.

## Previews

After the switch-over, `preview.yml` gives each pull request a Neon branch `preview/pr-N` cut
from the branch `preview` and migrates it; deploys an **API preview** on it (with the preview
admin token, `SEED_ALLOWED=1`, and `AUTH_URL` the web preview's address); and builds a **web
preview** with `API_URL` written into its function's environment (`vite.config.ts`), deployed
at a fixed alias, `https://<PREVIEW_ALIAS_PREFIX>N.vercel.app`. The alias is known before the
web preview exists, which is how the API preview can be told it. The address is posted on the
pull request, and the branch is deleted when it closes. Both previews sit behind Deployment
Protection: the web preview reaches its API with the API project's bypass secret
(`API_BYPASS_SECRET`, a Preview variable of the web project). `preview` holds the prototype's
sample data and nothing from production. To rebuild it (after the sample data changes, or when
its migrations have fallen far behind): run the workflow "Seed the preview database" by hand.
To sign in to a preview as the sample organizer: `APP_URL=<web preview address> node
scripts/backend.mjs link player-leo` with the preview token prints a claim link; open it, sign
in (by email, once Resend is set for previews), and the account becomes that player. Signing in
on a preview needs `AUTH_SECRET` for Preview in the API's project ("Sign-in: what the owner sets
up"). Open previews count against the 10 branches.

Open a preview at its alias, never at the deployment address Vercel prints: the API preview
trusts only `AUTH_URL`, the alias, so a sign-in or an agent's MCP connection started at the
deployment address is refused as another origin, and the links in emails lead to the alias
anyway. The deployment address is not added to `AUTH_TRUSTED_ORIGINS`: it is known only after
the API preview is deployed, and trusting one more origin would buy nothing the alias lacks.

Locally the same seed: start the API with `SEED_ALLOWED=1` on an empty migrated database,
`node scripts/backend.mjs setup`, `node scripts/backend.mjs seed`.

## Plugging in a vendor

No vendor is chosen. Everything above is built so one plugs in at one place:

| Vendor kind | Plug in at | Notes |
| --- | --- | --- |
| Log sink (Axiom, Better Stack, Datadog logs...) | A Vercel log drain: no code | The lines are already JSON with stable field names; index `requestId`, `actor`, `route`, `outcome`, `commandId` |
| Errors, server (Sentry...) | `keepIfFailed` in `apps/api/src/observe.ts` | It already has the error, request id, trace id, actor, route and command. Keep `store_events` as the copy that outlives the vendor's plan |
| Errors, browser | `report` in `lib/telemetry/reporter.ts` | Or replace the reporter with the vendor's SDK, loaded the same way (on demand, after interactive), and keep the request id as a tag |
| Traces (OpenTelemetry, Honeycomb...) | `observe` (a span per request), `timed` in `apps/api/src/sql.ts` (a span per statement), `write` in `apps/api/src/store.ts` (lock wait); the web app's forward (`lib/api-link/forward.ts`) for the hop | The trace id already comes from `traceparent`; make the browser send one from `apiFetch` |
| Metrics | The request line | Counts and timings by `route` and `outcome` are derived from the lines in the sink |
| Session replay | Loaded like the reporter, from `startTelemetry` | Mask every input; never on screens with money or minors without review |
| Uptime | `/api/health` | |

## Limits worth knowing

- A refused command's message is the contract's English text from the handlers; the person saw
  the Portuguese notice for its code.
- The `postgres` driver path was run on a Neon branch on 2026-12-07: the request lines carry
  `dbMs`, `dbQueries`, `lockWaitMs` and `changeSeq` there as on PGlite.
- A request refused because the database is behind its build (503 `behind`) is on stdout only:
  `store_events` lives in the database that is not ready.
- A preview's database address is passed to its API preview with `vercel deploy --env`, so it
  is kept in that deployment's settings in plain text, readable by anyone on the Vercel team. It
  reaches one Neon branch of sample data, deleted when the pull request closes; a
  branch-scoped Preview variable set by the workflow would keep it secret, at the price of one
  more Vercel API call per push.
- The two-project release, the previews' alias and `vercel deploy --prebuilt --env` have never
  run on Vercel (package 8 proved the apps on PGlite and Neon, not the workflows). Expect to
  check on the first run: `--cwd apps/api` against the API project's Root Directory, that
  `--env` reaches a prebuilt function, and that the web preview's alias can be set.
- The workflows in `.github/workflows` have never run. Expect to fix small things on the first
  pull request with a migration and on the first release (Squawk's rules, the Vercel CLI's
  flags), and do the first release while watching it.
- The client rate limit trusts the client id a browser sends; the global and per-instance caps are
  what stop a flood.
- The per-address limits (sign-in asks) know the visitor's address only from the web app's
  `x-visitor-address`, believed with `FORWARD_SECRET`; without that secret on both sides every
  visitor through the web app shares one limit (`docs/backend.md`, "The caller's address"); the
  gate refuses a release in that state. The named queries the web app asks while rendering a
  page count apart (`page:`, 300 a minute per caller), so a chat app's crawler keeps getting
  previews.
- A request that never reached the server (offline) has a code in the notice and nothing on the
  server: `find` says so.

## Sign-in: what the owner sets up

Nothing here is done yet. Until it is, a real-API build offers no way in (`AUTH_SECRET` unset),
or only the ways whose secrets are set. Every secret below goes into **the API's Vercel
project** (project settings, Environment Variables, marked **Sensitive**); none goes into the
web project or GitHub, whose workflows never sign anyone in. `<site>` is the web app's public
address, for example `https://jogabonito.app`: people sign in there, and every return address
is on it (the web app passes `/api/auth/*` on to the API).

1. **The auth secret.** Make two long random strings (32 characters or more), one for
   Production and one for Preview: `AUTH_SECRET`. Never the same in both; changing one signs
   everyone out of that environment and spends every unused link.
2. **The address.** In the API's project, Production: `AUTH_URL` = `<site>`, the web app's
   address (with `https://`, no trailing slash), never the API's own. Preview: leave it unset;
   `preview.yml` gives each API preview its web preview's address.
3. **Email: a Resend account** (resend.com). Add the sending domain (a subdomain such as
   `mail.<domain>` keeps the main domain's reputation apart) and put the DNS records it shows
   (SPF, DKIM; DMARC advised) at the domain's registrar; wait until Resend says "Verified".
   Make an API key with "Sending access" only, for that domain. In Vercel, Production and
   Preview (the API's project): `RESEND_API_KEY` and `EMAIL_FROM` (`Joga Bonito <entrar@mail.<domain>>`). Never set
   `RESEND_API_URL` anywhere but a rehearsal. Without these two, the email way in is hidden.
4. **Google: an OAuth client** (console.cloud.google.com, a project of the owner's).
   **In use since the go-live of 2026-12-08** (Google only; the client is in "Testing", so
   each person must be a listed test user until the app is published, which needs a privacy
   policy page). What follows was written earlier that day, when the email link was the only
   way in: the code
   stays ready; nothing is switched off, the button simply does not appear while
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are unset. Skip this step until Google is wanted.
   - OAuth consent screen: External; app name, support email, the domain under "Authorized
     domains"; scopes `openid`, `email`, `profile` only (no review needed for those). Publish
     it ("In production"), or only test users can sign in.
   - Credentials, Create credentials, OAuth client ID, type "Web application". Authorized
     redirect URIs, exactly:
     - production: `<site>/api/auth/callback/google`
     - local development: `http://localhost:3000/api/auth/callback/google`, the web app's
       address (and the port of any local production build of it)
     - previews: Google accepts no wildcards, so leave Google off on previews (do not set its
       variables for Preview), or add one preview's address by hand while testing it.
   - In the API's project, Production: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Without both, the
     button does not appear.
5. **Another provider** (Microsoft, a company's own): any OpenID Connect provider is the five
   `OIDC_*` variables (`.env.example`); its redirect URI is `<site>/api/auth/callback/<OIDC_ID>`.
   A second one is one more entry in `declaredProviders()` in `apps/api/src/auth.ts`. It only
   makes new accounts unless `OIDC_LINK_DOMAINS` names the email domains it may join existing
   ones for: set it only for domains that provider owns (a company's own directory).
6. **Check it** on a preview first, then production: `/entrar` shows the ways set; ask for a
   link, open it from the email, say a name; sign out at `/sair`. The request lines show
   `signIn` and `provider`, never the address.

7. **Assistants (OAuth for agents)** need nothing more than the above: `AUTH_SECRET` and
   `AUTH_URL`. A person adds a connector in Claude or ChatGPT with the server address
   `<site>/api/mcp`; the connector finds the rest (`docs/backend.md`, "Agents"), sends them to
   `<site>/conectar` to allow it, and they can disconnect it at `<site>/entrar`. Optional:
   `API_PUBLIC_URL` (the API's own address) lets a connector be given the API directly as well.
   The tokens live in the auth tables; an export carries the grants (clients and consents), never
   a token, so after an import every connector asks the person again. To cut every agent off at
   once: `DELETE FROM auth_oauth_access_token; DELETE FROM auth_oauth_refresh_token;` (the
   consents stay, so a connector asks again and gets through without a new yes; delete
   `auth_oauth_consent` too to make everyone allow again). Check it: connect a real connector
   on a preview (never tried before a deploy), call a tool, disconnect it at `/entrar`, and see
   the next call refused. Request lines show `channel: agent` and the client.

8. **Invite only** (`apps/api/src/invite.ts`; the API project's variables, read per request).
   `SIGN_UP=invite`: an account becomes a player only through a claim link, an organizer's or
   the operator's (`backend.mjs link`, `person`); the page that asks a name says a link is
   needed instead. `FOUNDERS`: the player ids, separated by commas, that may create a group
   meanwhile (unset: nobody). Production runs with both while lists are not scoped to the
   reader (`READ_SCOPE`): until then any player reads every list, so who gets a player is who
   sees the data. The web app still shows "create a group" to everyone; the API refuses it.
   Unset `SIGN_UP` to open sign-up, only after `READ_SCOPE=on`.

Decided by the owner on 2026-12-08: production starts on `app-fut-beta.vercel.app` with
**Google only** (no Resend variables in Production, so the email form is not drawn; no sending
domain bought), **invite only** (step 8), Neon on the **Free** plan for now (6 hours of
history: the pre-release branch and the nightly export are what a bad day falls back on), and
the Macacos sample group as its first data, loaded by `import` from an export of a seeded
throwaway store (never `SEED_ALLOWED` in production). Minors: under 12 stays refused, 12 to 17
sign up as minors and cannot connect an assistant, and a minor is to become an adult at 18
without anyone acting. That last one is **not built**: a minor's birth date is not kept, so
nothing knows when they turn 18.

Still the owner's: a sending domain, when email sign-in is wanted; whether Google is offered on
previews; accounts for children under 12; and when to add another provider.

## Switch-over: what the owner does, once

**Done on 2026-12-08 except steps 1, 9 and 10** (Neon stays on Free by the owner's choice; no
export bucket and no uptime check yet): production is released by `release.yml` on every push
to `main`. What follows is kept as the record of what was set and why. Before these steps,
pushes to `main` deployed the prototype through Vercel's own Git deploy, and every workflow
that needs a secret skipped with a notice. Do them in this order, on a day with time to watch the first release.
Step 8 is the one that changes how production is deployed.

**Done on 2026-12-08 (the preview side only; names, never values):**

- Neon: the branch `preview` exists (child of `production`, made while it was empty).
- Vercel: the API's project is `app-fut-api` (no Git link, so only the workflows can deploy it;
  region `gru1`; Vercel Authentication on; one Protection Bypass secret). Both projects are
  linked locally (`.vercel/project.json` at the root and in `apps/api`, ignored by git).
- Vercel, Preview environment: `FORWARD_SECRET` on both projects (one value), `AUTH_SECRET` on
  the API's, `API_BYPASS_SECRET` on the web's.
- GitHub secrets: `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `VERCEL_API_PROJECT_ID`,
  `PREVIEW_ADMIN_TOKEN`, `API_BYPASS_SECRET`. Variables: `NEON_PROJECT_ID`,
  `PREVIEW_ALIAS_PREFIX` (`app-fut-pr-`).
- Still missing for previews to switch on: `NEON_API_KEY` and `VERCEL_TOKEN` (the owner makes
  both). Deliberately not set, so that no push can release to production yet:
  `DATABASE_URL_UNPOOLED`, `ADMIN_TOKEN`, `PRODUCTION_URL`, `API_PRODUCTION_URL`, and every
  Production variable on either Vercel project.
- On Windows, `vercel link` rewrites `.gitignore` and writes a `VERCEL_OIDC_TOKEN` into
  `.env.local`: undo the first. In Git Bash, `vercel api /v9/...` needs `MSYS_NO_PATHCONV=1`.

1. **Neon: move the project to Launch** before real people's data is in `production`. Free keeps
   6 hours of history, shorter than a night; Launch keeps up to 7 days. (Console: Billing.)
2. **Neon: make the branch `preview`** now, while `production` is empty, so that it never holds
   production data: `neon branches create --name preview --parent production`. Then make an API
   key for CI (Console: Account settings, API keys).
3. **Make the random values** (32 characters or more each, never one reused for another): an
   admin token for production and one for previews, and a `FORWARD_SECRET` for production and
   one for previews.
4. **Vercel: a second project, the API.** New project from the same repository, Root Directory
   left **empty** (the project never builds on Vercel: the workflows build it and upload
   `apps/api/.vercel/output` with `--cwd apps/api`, and a Root Directory of `apps/api` might be
   applied on top of that), region São Paulo (`gru1`; the build writes it into the function
   too), its own Git deploys off (Ignored Build Step, "Don't build anything": only the
   workflows deploy it). Its
   Environment Variables, all **Sensitive**:
   - Production: `DATABASE_URL` (the pooled address of `production`), `ADMIN_TOKEN` (the
     production token), `FORWARD_SECRET` (production's), and the sign-in ones ("Sign-in: what the
     owner sets up"). Do **not** set `SEED_ALLOWED` in production.
   - Preview: `FORWARD_SECRET` (the previews'), `AUTH_SECRET`, and the email ones if previews
     send email. The workflow passes the rest per deployment.
   - Deployment Protection on for previews, and a "Protection Bypass for Automation" secret.
   Its production address (the `.vercel.app` one is enough; a domain such as `api.<domain>`
   if agents should see a stable one) is `API_PRODUCTION_URL` below.
5. **Vercel: the web project** (the one that exists). Its functions run in São Paulo (`gru1`),
   beside the API: every page and every `/api` call crosses from one to the other. The build
   writes the region into the function (`vite.config.ts`), which is expected to win over the project setting (check the function's region on the first deployment). Production: `VITE_PROTOTYPE` = `0`,
   `VITE_SITE_URL`, `API_URL` (the API's production address) and `FORWARD_SECRET` (production's,
   **Sensitive**). Preview: `FORWARD_SECRET` (the previews') and `API_BYPASS_SECRET` (the API
   project's bypass secret), both **Sensitive**; `API_URL` is written into each preview's build.
   It holds **no** database address, `ADMIN_TOKEN` or `AUTH_SECRET`: remove any left from
   before package 8. Setting `VITE_PROTOTYPE=0` in production is the moment the public site
   stops being the prototype: do it when the product is meant to open, not before; steps 6 to 9
   can all be done and rehearsed on previews first.
6. **Vercel: a token and the ids.** Account settings, Tokens: one for CI. `VERCEL_ORG_ID`, and
   each project's id (`.vercel/project.json` after `vercel link`, at the root for the web and in
   `apps/api` for the API). With Deployment Protection on the web project too, make its
   "Protection Bypass for Automation" secret.
7. **GitHub, repository settings, Secrets and variables, Actions.**
   Secrets: `NEON_API_KEY`, `DATABASE_URL_UNPOOLED` (the **direct** address of `production`),
   `ADMIN_TOKEN`, `PREVIEW_ADMIN_TOKEN`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`
   (the web's), `VERCEL_API_PROJECT_ID`, `API_BYPASS_SECRET` (the API project's bypass),
   `VERCEL_AUTOMATION_BYPASS_SECRET` (the web project's bypass).
   Variables: `NEON_PROJECT_ID`, `PRODUCTION_URL` (the web app's public address, with
   `https://`), `API_PRODUCTION_URL` (the API's), `PREVIEW_ALIAS_PREFIX` (for example
   `jogabonito-pr-`: each web preview is at `https://<prefix>N.vercel.app`; pick one nobody
   else holds).
   Then run "Seed the preview database" (Actions tab), open a pull request and check that
   "Preview" posts an address that works. If a pull request adds a migration, check the Squawk
   step and the rehearsal comment: neither has ever run.
8. **Vercel: turn off the web project's own deploy of `main`** (done in the repository on 2026-12-08: `apps/web/vercel.json`, `git.deploymentEnabled.main` is `false`, so from that commit a push to `main` reaches production only through `release.yml`), so that no release goes out
   ahead of its API: project settings, Git, Ignored Build Step, "Don't build anything" for
   Production (or `git.deploymentEnabled.main = false` in `vercel.json`). From here only
   `release.yml` deploys production. Then push to `main` and watch "Release" through: the first
   run creates the tables in `production`. After it, from `apps/api`:
   `APP_URL=<API address> node scripts/backend.mjs setup`, then `person` for the first
   organizer, which prints a claim link: open it, sign in, and that account is the organizer.
   Sign-in must be set up first ("Sign-in: what the owner sets up").
9. **Choose a bucket for the nightly export** (any S3-compatible one: S3, R2, Backblaze; private,
   with a lifecycle rule for old files). Secrets `EXPORT_ACCESS_KEY_ID`,
   `EXPORT_SECRET_ACCESS_KEY`; variables `EXPORT_BUCKET` and, for anything but S3,
   `EXPORT_ENDPOINT`. Run "Export" once by hand and download the file.
10. **Point an uptime check** at `<site>/api/health` (status code): it passes through both apps.

Decisions that are the owner's: when step 4 flips production to the real API; the Launch plan
(a cost); the bucket's vendor; and whether previews should also keep Vercel's own prototype
preview (they do, until its Git deploy for branches is turned off too).
