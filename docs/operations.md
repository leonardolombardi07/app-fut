# Operations

Two halves, for the real API (a build with `VITE_PROTOTYPE=0`): **finding out what happened**
(written 2026-12-07 with work package 2 of `docs/backend.md`), and **changing production and
coming back from a mistake** (package 3, the same day): deploy, roll back, restore, export, the
previews, and the owner's switch-over steps at the end. Why it is built this way is in
`docs/backend.md`, "Migrations and rollback".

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
| Every request to `/api/*`, `/entrar/pronto`, `/sair`: one line | stdout, so Vercel's runtime logs | Vercel: 1 hour on Hobby, 1 day on Pro, longer with Observability Plus or a log drain (check the plan's current terms) |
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
| `event` | `http.request`; `event.notStored` when a durable event could not be written; `auth.emailCap` (`warn`) when the deployment's hourly or daily total of sign-in emails is reached and an ask sent nothing |
| `requestId`, `traceId`, `spanId` | See above. `spanId` is this server's part of the trace |
| `method`, `route` | The route as a pattern: `/api/v1/commands/recordGoal`, `/api/v1/photos/{id}`, `/api/account/verify`, `/api/auth/callback/{provider}`, `/api/account/sessions/{id}`, `/entrar/pronto`; anything else `:other`. Never the address as asked, which may hold a token |
| `status`, `durationMs` | The answer's status and the whole time on the server |
| `outcome` | `ok`, a contract code (`invalid`, `unauthenticated`, `forbidden`, `notFound`, `conflict`), `error` (5xx), `unavailable` (no store, or the store did not answer), `limited` (too many reports), `noSignIn` (no `AUTH_SECRET`, or the email way asked for without an email provider) |
| `signIn`, `provider` | On `/api/auth/*`: `asked`, `succeeded` or `failed`, and the way (`email`, `google`, an OpenID Connect provider's id). Never the address or the link |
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

The tables are made and changed only by the migrations (`apps/web/migrations`, applied by
`scripts/migrate.mjs`). `setup` makes sure of the store's one row and clears old events; it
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

A prototype build (the default) reports nothing: there is no server.

## Health

`GET /api/health` answers `{ status, store: { reachable, ms }, seq, epoch, migrations: { applied,
expected, missing, unknown }, upgrades: { pending }, rows: { stored, reads, writes, writable }, importing,
commit, deployment, region, environment }`. No secret is in it. Point an uptime check at its
status code.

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
`.github/workflows/release.yml`, one release at a time, never cancelled:

1. Lint, build, type-check, `pnpm db:check`: `drizzle-kit check`, and the row-shape check
   against the commit production reports (a release may not write a row shape the build it
   replaces cannot read).
2. If the release carries a migration or changes `upgrades.ts`: a Neon branch
   `pre-release/<commit>` of `production`, kept 7 days. It is the state before the release.
3. `migrate.mjs` on `production` (the direct connection). One JSON line per file; a file that
   fails leaves nothing and stops the release here, with the running build untouched and still
   `current`.
4. Build and deploy to Vercel **without the address** (`--skip-domain`): production still
   answers from the release before, which now says `ahead`.
5. `migrate.mjs upgrade`: the new build runs its row upgrades.
6. The new deployment's health must be `current`, this commit, nothing pending, writable. If
   not, the job fails and nothing was promoted.
7. Promote. The public address must say the same within a minute, or the job rolls the
   address back to the deployment before and fails.

Until the switch-over, the job stops after step 1 with a notice, and Vercel deploys `main` by
itself as it always did (the prototype, with no database).

By hand, from `apps/web` (the same steps, when the job cannot run): set
`DATABASE_URL_UNPOOLED` and run `node scripts/migrate.mjs status`, then `node scripts/migrate.mjs`;
deploy; `APP_URL=<deployment> node scripts/migrate.mjs upgrade`;
`node scripts/backend.mjs health --expect current`.

A pull request that adds a migration is linted (Squawk) and rehearsed on a one-day copy of
`production` by `ci.yml`, which posts the migrator's lines and the schema diff on it. Writing
one: change `apps/web/src/lib/server/schema.ts`, `pnpm db:generate`, read the SQL, and say in
the pull request how it is undone. A migration only adds (expand, then contract); a file never
changes once on `main`; what cannot run in a transaction goes in a file of its own that starts
with `-- migrate:no-transaction` (`pnpm --filter @repo/web exec drizzle-kit generate --custom`).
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
| The release misbehaves | Vercel: Instant Rollback to the deployment before (dashboard, or `vercel rollback`) | Migrations only add, so the build before runs on the newer tables and says `ahead` |
| The migration failed | Nothing: it left nothing. Fix it in a new commit | One transaction per file |
| The migration applied and was wrong | A new migration forward | - |
| After a rollback, writes answer 503 `outdated` | The release rolled back from had started writing a row shape the one before does not read. Roll forward (promote the newer deployment again), or fix forward | The guard refuses instead of stripping fields |
| A row upgrade was wrong | A new upgrade forward; if rows were damaged, restore | Upgrades are commands in all but name: logged, in the feed |

A rollback never touches the database. Vercel stops auto-assigning the production address
after an Instant Rollback until a deployment is promoted again; the release job promotes
explicitly, so the next release takes the address back.

## Restoring

For rows that are wrong: a bug wrote them, or someone did what cannot be undone by hand. It
moves the whole store back to a moment and then sends again what should stand. Neon keeps
6 hours of history on Free and 7 days on Launch: past that, only an export helps.

From `apps/web`, with Neon's CLI signed in (`neon`), `ADMIN_TOKEN` set and `APP_URL` the site:

1. **Find the moment.** `node scripts/backend.mjs commands --around 20:10` lists the commands
   with their `seq`. Note the last good `seq` (call it G) and the time just after it, in UTC.
2. **Stop writes if you can** (Vercel: pause the project, or tell people), until step 4 is done.
3. **Restore**: `neon branches restore production production@<time> --preserve-under-name
   before-restore-<date>`. Seconds. On Windows do not use `^self`; name the branch. The state
   that was replaced is now the branch `before-restore-<date>`.
4. **`node scripts/backend.mjs epoch`, at once**, before anything is written or sent again. The
   restore brought the old epoch back with the data, so nothing yet tells an open page that
   the store went back in time. (If health says `behind`, the restore also undid a migration:
   run the migrator first, then `epoch`.)
5. **Read the replaced state.** Give that branch a compute
   (`neon branches add-compute before-restore-<date> --type read_write`), start a build against
   it on your machine (`DATABASE_URL` from `neon connection-string before-restore-<date>
   --pooled`, a port of its own), and `node scripts/backend.mjs export --url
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
a bucket once one is chosen (switch-over, step 9).

`node scripts/backend.mjs import store.ndjson` loads it into an **empty, migrated** store
(`seq` 0; anything else is refused with 409): a new Neon project, another provider's Postgres,
a local PGlite folder. Accounts are there (people sign in again and are the same player),
uploads are there, and the store gets a new epoch. An export of format 1 (before accounts)
still loads. Moving providers is: migrate the new database, deploy a build against it, import, point
the address at it.

While an import runs nothing else writes: the store is marked, every command, upload and
operator change answers 503 `importing`, and health shows `importing: true`. **If an import
stops half way** (a lost connection, a crash), the store stays marked. Either run the same
command with the same file again: it picks up, since every piece is safe to send twice; or
give it up with `node scripts/backend.mjs import --abandon`, which removes what was loaded
and lets the store take writes again. A different file is refused until one of the two is done.

## Previews

After the switch-over, `preview.yml` gives each pull request a Neon branch `preview/pr-N` cut
from the branch `preview`, migrates it, and deploys a real-API build against it; the address is
posted on the pull request, and the branch is deleted when it closes. `preview` holds the
prototype's sample data and nothing from production. To rebuild it (after the sample data
changes, or when its migrations have fallen far behind): run the workflow "Seed the preview
database" by hand. To sign in to a preview as the sample organizer:
`APP_URL=<preview address> node scripts/backend.mjs link player-leo` with the preview token
prints a claim link; open it, sign in (by email, once Resend is set for previews), and the
account becomes that player. Signing in on a preview needs `AUTH_SECRET` for Preview in Vercel
("Sign-in: what the owner sets up"). Open previews count against the 10 branches.

Locally the same seed: start a build with `SEED_ALLOWED=1` on an empty migrated database,
`node scripts/backend.mjs setup`, `node scripts/backend.mjs seed`.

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
- The `postgres` driver path was run on a Neon branch on 2026-12-07: the request lines carry
  `dbMs`, `dbQueries`, `lockWaitMs` and `changeSeq` there as on PGlite.
- A request refused because the database is behind its build (503 `behind`) is on stdout only:
  `store_events` lives in the database that is not ready.
- The workflows in `.github/workflows` have never run. Expect to fix small things on the first
  pull request with a migration and on the first release (Squawk's rules, the Vercel CLI's
  flags), and do the first release while watching it.
- The client rate limit trusts the client id a browser sends; the global and per-instance caps are
  what stop a flood.
- A request that never reached the server (offline) has a code in the notice and nothing on the
  server: `find` says so.

## Sign-in: what the owner sets up

Nothing here is done yet. Until it is, a real-API build offers no way in (`AUTH_SECRET` unset),
or only the ways whose secrets are set. Every secret below goes into **Vercel** (project
settings, Environment Variables, marked **Sensitive**); none goes into GitHub, whose workflows
never sign anyone in. `<site>` is the public address, for example `https://jogabonito.app`.

1. **The auth secret.** Make two long random strings (32 characters or more), one for
   Production and one for Preview: `AUTH_SECRET`. Never the same in both; changing one signs
   everyone out of that environment and spends every unused link.
2. **The address.** Production: `AUTH_URL` = `<site>` (with `https://`, no trailing slash).
   Preview: leave it unset; a preview uses its own `https://<deployment>.vercel.app`.
3. **Email: a Resend account** (resend.com). Add the sending domain (a subdomain such as
   `mail.<domain>` keeps the main domain's reputation apart) and put the DNS records it shows
   (SPF, DKIM; DMARC advised) at the domain's registrar; wait until Resend says "Verified".
   Make an API key with "Sending access" only, for that domain. In Vercel, Production and
   Preview: `RESEND_API_KEY` and `EMAIL_FROM` (`Joga Bonito <entrar@mail.<domain>>`). Never set
   `RESEND_API_URL` anywhere but a rehearsal. Without these two, the email way in is hidden.
4. **Google: an OAuth client** (console.cloud.google.com, a project of the owner's).
   - OAuth consent screen: External; app name, support email, the domain under "Authorized
     domains"; scopes `openid`, `email`, `profile` only (no review needed for those). Publish
     it ("In production"), or only test users can sign in.
   - Credentials, Create credentials, OAuth client ID, type "Web application". Authorized
     redirect URIs, exactly:
     - production: `<site>/api/auth/callback/google`
     - local development: `http://localhost:3000/api/auth/callback/google` (and the port of any
       local production build, for example `http://localhost:3187/api/auth/callback/google`)
     - previews: Google accepts no wildcards, so leave Google off on previews (do not set its
       variables for Preview), or add one preview's address by hand while testing it.
   - In Vercel, Production: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Without both, the
     button does not appear.
5. **Another provider** (Microsoft, a company's own): any OpenID Connect provider is the five
   `OIDC_*` variables (`.env.example`); its redirect URI is `<site>/api/auth/callback/<OIDC_ID>`.
   A second one is one more entry in `declaredProviders()` in `lib/server/auth.ts`. It only
   makes new accounts unless `OIDC_LINK_DOMAINS` names the email domains it may join existing
   ones for: set it only for domains that provider owns (a company's own directory).
6. **Check it** on a preview first, then production: `/entrar` shows the ways set; ask for a
   link, open it from the email, say a name; sign out at `/sair`. The request lines show
   `signIn` and `provider`, never the address.

Decisions that are the owner's: the sending domain; whether Google is offered on previews;
accounts for children under 12 (sign-up asks the birth date and refuses them today, since a
parent's consent cannot be given yet; 12 to 17 sign up as minors); and when to add another
provider.

## Switch-over: what the owner does, once

Nothing below is done yet, and nothing in the repository forces it: until these steps, pushes to
`main` deploy the prototype through Vercel's own Git deploy, and every workflow that needs a
secret skips with a notice. Do them in this order, on a day with time to watch the first release.
Step 8 is the one that changes how production is deployed.

1. **Neon: move the project to Launch** before real people's data is in `production`. Free keeps
   6 hours of history, shorter than a night; Launch keeps up to 7 days. (Console: Billing.)
2. **Neon: make the branch `preview`** now, while `production` is empty, so that it never holds
   production data: `neon branches create --name preview --parent production`. Then make an API
   key for CI (Console: Account settings, API keys).
3. **Make two long random tokens** (32 characters or more), one for production and one for
   previews. Never reuse one for the other.
4. **Vercel, project settings, Environment Variables.** Production: `DATABASE_URL` (the pooled
   address of `production`), `ADMIN_TOKEN` (the production token), `VITE_PROTOTYPE` = `0`,
   `VITE_SITE_URL`. Mark `DATABASE_URL` and `ADMIN_TOKEN` **Sensitive**: the release job's
   build step reads the project's readable variables, and has no use for those two. Do **not**
   set `SEED_ALLOWED` in production. Preview: nothing (the workflow
   passes what a preview needs per deployment). Setting `VITE_PROTOTYPE=0` in production
   is the moment the public site stops being the prototype: do it when the product is meant to
   open, not before; steps 5 to 9 can all be done and rehearsed on previews first.
5. **Vercel: a token and the ids.** Account settings, Tokens: one for CI. `VERCEL_ORG_ID` and
   `VERCEL_PROJECT_ID` are in `.vercel/project.json` after `vercel link`. If Deployment
   Protection is on (it should be, for previews), make a "Protection Bypass for Automation"
   secret in the project's Deployment Protection settings.
6. **GitHub, repository settings, Secrets and variables, Actions.**
   Secrets: `NEON_API_KEY`, `DATABASE_URL_UNPOOLED` (the **direct** address of `production`),
   `ADMIN_TOKEN`, `PREVIEW_ADMIN_TOKEN`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`,
   `VERCEL_AUTOMATION_BYPASS_SECRET`.
   Variables: `NEON_PROJECT_ID`, `PRODUCTION_URL` (the public address, with `https://`).
7. **Seed the previews**: run the workflow "Seed the preview database" (Actions tab). Open a
   pull request and check that "Preview" posts an address that works. If a pull request adds a
   migration, check the Squawk step and the rehearsal comment: neither has ever run.
8. **Vercel: turn off its own deploy of `main`**, so that no release goes out ahead of its
   migration: project settings, Git, Ignored Build Step, "Don't build anything" for Production
   (or `git.deploymentEnabled.main = false` in `vercel.json`). From here only `release.yml`
   deploys production. Then push to `main` and watch "Release" through: the first run creates
   the tables in `production`. After it: `APP_URL=<site> node scripts/backend.mjs setup`, then
   `person` for the first organizer, which prints a claim link: open it, sign in, and that
   account is the organizer. Sign-in must be set up first ("Sign-in: what the owner sets up").
9. **Choose a bucket for the nightly export** (any S3-compatible one: S3, R2, Backblaze; private,
   with a lifecycle rule for old files). Secrets `EXPORT_ACCESS_KEY_ID`,
   `EXPORT_SECRET_ACCESS_KEY`; variables `EXPORT_BUCKET` and, for anything but S3,
   `EXPORT_ENDPOINT`. Run "Export" once by hand and download the file.
10. **Point an uptime check** at `/api/health` (status code).

Decisions that are the owner's: when step 4 flips production to the real API; the Launch plan
(a cost); the bucket's vendor; and whether previews should also keep Vercel's own prototype
preview (they do, until its Git deploy for branches is turned off too).
