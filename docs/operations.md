# Operations

Running the real API: **the API** (`apps/api`, all server code, the only app with a database or
a secret) and **the web app** (`apps/web`, the pages), two Vercel projects. The browser only
ever calls the web app's address; the web app's server passes `/api/*`, `/sair` and
`/entrar/pronto` on to the API and asks it itself for the public pages' data. Why it is built
this way is in `docs/backend.md`. Three parts: the owner's short guide, finding out what
happened, and changing production and coming back from a mistake (deploy, roll back, restore,
export, the previews, and what is set up where).

## For the owner: getting in, and letting people in

Production is `https://app-fut-beta.vercel.app` since 2026-12-08: the real app, on real data.
Sign-in is by Google only, and by invitation only.

### How sign-in works, in one paragraph

Signing in with Google makes an **account**. An account sees nothing until it is tied to a
**profile** (a player). The tie is made once, by opening a **claim link** while signed in and
answering "Sim, sou eu". After that, signing in with the same Google account is all it takes:
the link is never needed again on any device.

### You, on a new device or after signing out

1. Open `https://app-fut-beta.vercel.app/entrar`.
2. "Entrar com Google", with the same Google account as the first time.

No link needed: your account is already tied to your profile (Leonardo Lombardi, id
`pLkl1reQXfAEZhAaqb3f`, the admin of Fut Macacos and the only one who may create groups).

### Signing out

- This device: "Sair da conta", the icon at the foot of the side menu on a computer, or the button at the top of "Você" on a phone (or open `https://app-fut-beta.vercel.app/sair`).
- Another device: open `https://app-fut-beta.vercel.app/entrar` while signed in; it lists
  every device signed in to your account, each with a way to end it.

### Inviting someone (two steps, both needed for now)

1. **Google**: add their Gmail address as a test user. console.cloud.google.com, project
   "App Fut", Google Auth Platform, "Público-alvo", "Usuários de teste", "Adicionar usuários".
   Without this Google refuses them before the app is reached. (This step goes away when the
   Google app is published, which needs a privacy policy page.)
2. **A claim link** for their profile, then send it to them (WhatsApp is fine: it works once
   and for 7 days). Two ways to make one:
   - In the app, as an organizer of their group: the player's page has the action to make
     their link.
   - From a terminal, as the operator (see "Operator commands" below):
     `node scripts/backend.mjs people` to find their id, then
     `node scripts/backend.mjs link <playerId>`.

They open the link, sign in with Google, and answer "Sim, sou eu". If they sign in first,
without a link, they see "Por enquanto, só com convite": that is expected; the link is the
way in.

Someone who is not in the group yet: add them as a player in the app first (Jogadores,
"Adicionar jogador"), or `node scripts/backend.mjs person <first> [last]`, which makes the
profile and prints its claim link.

### If something goes wrong

| What happened | What to do |
| --- | --- |
| A claim link expired or was already used | Make a new one (`link <playerId>`); the old ones stop working |
| Someone claimed with the wrong Google account, or lost theirs | `node scripts/backend.mjs link <playerId> --rebind`: the old account loses the profile and is signed out; send the new link |
| `link` answers "This id was an erased person's" | The Player shares an erased person's id and is never claimed again: an organizer offers it to the person's new account ("Enviar o perfil à pessoa") |
| Google says the app is blocked or "access denied" | Their address is not a test user yet (step 1 above) |
| A blank page right after signing in | Open `https://app-fut-beta.vercel.app/app` (an old address remembered by the browser) |
| You lost access yourself | Operator: `link pLkl1reQXfAEZhAaqb3f --rebind`, open the link, sign in |

### Operator commands

They talk to the API with the operator token, kept in your password manager and as
`PRODUCTION_ADMIN_TOKEN` in `C:\software\personal\app-fut\.env.local` (git-ignored;
`vercel env pull` can overwrite that file). Never paste it in a chat or commit it.

In PowerShell, from `C:\software\personal\app-fut\apps\api`:

```powershell
$env:APP_URL = 'https://app-fut-api.vercel.app'
$env:ADMIN_TOKEN = (Select-String -Path ..\..\.env.local -Pattern '^PRODUCTION_ADMIN_TOKEN=(.+)$').Matches[0].Groups[1].Value
node scripts/backend.mjs people
node scripts/backend.mjs link <playerId>
```

The link comes out on the web address (`https://app-fut-beta.vercel.app/entrar/vincular#...`):
the API names it (its `AUTH_URL`, the one address where signing in works), so it is sent as
printed. An API from before C27.19 names none: then the script prints no link, never one on the
API's address, and says so (`link` fails; `person` has still made the person). Make it with
`link <playerId> --web https://app-fut-beta.vercel.app` (or `$env:WEB_URL`); a new link ends the
one before.

**The release that refuses simulated checks (C23.6)** goes alone, with an export first: its
row upgrade (`20261210_identity_unverified`) sets every stored "identity verified" back to
false, and the release job runs it before the new API is promoted. Before pushing it, from
`apps/api` with the variables above:

```powershell
node scripts/backend.mjs export --out "$HOME\before-c23-6.ndjson"
node scripts/backend.mjs simulated --file "$HOME\before-c23-6.ndjson"
```

The second line reads the file only and prints who was marked identity-verified and every Pix
to the pot recorded by its own payer. After the release, `node scripts/backend.mjs simulated`
asks the live store (identity: none left; the payments as before). Each payment that should not
count is reversed as an organizer of its group, never edited:
`node scripts/backend.mjs reverse-pix <entryId> --as <organizer playerId>` says what it would
do, and the same with `--apply` does it.

If the token is lost: make a new long random value, set it as `ADMIN_TOKEN` in the Vercel
project `app-fut-api` (Production) and in GitHub (Actions secret `ADMIN_TOKEN`), then run
"Release" from `main` in its ordinary mode: a variable reaches only a new deployment, and
Vercel's "Redeploy" refuses ours because they are prebuilt (`docs/owner-setup.md`, item 14).

### Where things are

| Thing | Where |
| --- | --- |
| The app | `https://app-fut-beta.vercel.app` |
| The API (health: `/api/health`) | `https://app-fut-api.vercel.app` |
| Database | Neon, project `raspy-fog-38365807`, branch `production` (Free plan: 6 hours of history) |
| Hosting | Vercel, projects `app-fut` (web) and `app-fut-api` (API) |
| Google sign-in | console.cloud.google.com, project "App Fut", client "Joga Bonito web" (status "Testing") |
| Releases | The owner runs the "Release" workflow on `main` by hand on GitHub |
| What is still open | `docs/roadmap.md`, "Open items" |
| Who may sign up and create groups | `SIGN_UP=invite` and `FOUNDERS` on `app-fut-api` ("Sign-in", step 8, below) |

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
| Every applied command, with its input, actor, request id and time until stored | `store_commands` | Forever (it is the audit trail; `export` takes it out). An erased person's own commands keep their shape without what they said about themselves ("Erasures") |
| Every refused command or upload (4xx), every server failure (5xx), every sign-in step (asked, succeeded, failed) and account change | `store_events` | 30 days |
| Browser errors, each page's web vitals and what its subject store counted | `store_events` (`client.error`, `client.vitals`, `client.data`) | 30 days |
| While `SCOPED_SHADOW=1`: each arriving command's name, status, how it ended and what the scoped runner's shadow planned differently (C22.8 step 6) | `store_events` (`shadow`: no actor, id or input) | 30 days |
| Every applied command id, so a resent command is acknowledged and not applied again | `processed_commands` | Forever (owner decision 4 of 2026-12-13); read by key, one write at a time, never whole |
| What each write did to each subject, for the devices' "since" reads | `subject_changes` | 30 days: `subjects-prune.yml` calls `backend.mjs prune` daily; a device away longer reads whole |

Reads that succeed, and reads refused for want of a session (the change feed polls every 1.5 s),
are only on stdout: durable storage is for what someone may come asking about. Old events are
deleted by one indexed `DELETE`, at most once an hour per server instance, and on every `setup`.

## The request line (stdout)

One JSON line per request, written when it ends. Undefined fields are left out.

| Field | Meaning |
| --- | --- |
| `time` | When the line was written (the request's end), ISO, UTC |
| `level` | `info` (below 400), `warn` (4xx), `error` (5xx) |
| `event` | `http.request`; `http.unobserved` (`error`) for an error no handler caught (a module that failed to load; Hono's route pattern, no other fields); `event.notStored` when a durable event could not be written; `auth.emailCap` (`warn`) when the deployment's hourly or daily total of sign-in emails is reached and an ask sent nothing; `oauth.registrations` (`warn`, with `count`) each time the hour's total of OAuth client registrations passes a multiple of 600 (nothing is refused for it: alert on it, then look at the addresses); `oauth.sweep` (`error`) when the clean-up of spent agent tokens and unused clients failed; `limit.failed` (`error`, at most one a minute per instance, with `kind`) when the rate limiter could not count and let requests through; `limit.config` (`warn`) when a `RATE_LIMIT_*` value is malformed and its default is used; `limit.sweep` (`warn`) when clearing old counts failed |
| `requestId`, `traceId`, `spanId` | See above. `spanId` is this server's part of the trace |
| `method`, `route` | The route as a pattern: `/api/v1/commands/recordGoal`, `/api/v1/photos/{id}`, `/api/account/verify`, `/api/auth/callback/{provider}`, `/api/account/sessions/{id}`, `/api/account/landing` (what `/entrar/pronto` passes on), `/api/account/sign-out` (`/sair`); anything else `:other`. Never the address as asked, which may hold a token |
| `status`, `durationMs` | The answer's status and the whole time on the server |
| `outcome` | `ok`, a contract code (`invalid`, `unauthenticated`, `forbidden`, `notFound`, `conflict`), `error` (5xx), `unavailable` (no store, or the store did not answer), `limited` (429: over a budget, `docs/backend.md` "Rate limits", with the kind in `limit`; or too many reports), `noSignIn` (no `AUTH_SECRET`, or the email way asked for without an email provider) |
| `signIn`, `provider` | On `/api/auth/*`: `asked`, `succeeded` or `failed`, and the way (`email`, `google`, an OpenID Connect provider's id). Never the address or the link |
| `caller` | `member` (signed in), `visitor` (a public championship), `anonymous`, `operator` |
| `actor`, `clientId` | The player id, and the page's id |
| `command`, `commandId` | For a command |
| `changeSeq`, `rowsChanged` | For a write that changed something: where the store moved to, and how many rows |
| `dbMs`, `dbQueries` | Time spent in Postgres and the number of statements |
| `lockWaitMs` | For a write: time waiting to be the only writer (this instance's queue and the database lock together) |
| `poolWaitMs`, `cacheWaitMs` | Time a transaction waited for a connection of this instance's pool (five; its `BEGIN` included; a single statement's wait for one counts in `dbMs`), and for this instance's typed cache: another request was catching it up or reading it ("Typed store" in `docs/backend.md`). Left out under 1 ms. Also in `Server-Timing` as `pool` and `cache` |
| `engine` | Which store served: `rows` (`store_rows`) or `typed` (a table per resource). "Moving to the typed store" |
| `scopes` | For a typed write: the scopes it held (`g:<group>`, `p:<player>`, `v:<venue>`; up to eight, spaces between) |
| `lockWaitGlobalMs`, `lockWaitScopesMs`, `headWaitMs` | For a typed write: the wait for the shared lock (long only behind an operator change), for its scopes (behind other writes to the same group), and for the head (`store_meta`, the one point every write passes) |
| `attempts`, `retried` | For a typed write: how many times it ran, and why it ran again: `scope` (it wrote outside what it held), `version` (a row changed meanwhile), `unique`, `deadlock`, `behind` |
| `syncedRows` | Rows the typed tables took in from `store_rows` before answering (after an import, or writes by a build on `rows`) |
| `reader` | For a list: `member:<groups>` (how many groups the person reads, by the four read rules), `member:<groups>+visitor` (also on a public championship's page), `visitor`. A line of a build before C24.6 may say `member` (unscoped) |
| `limit` | On a 429: the budget it was over (`commands`, `lists`, `feed`, `uploads`, `queries`, `pages`, `mcp`, `claims`; `docs/backend.md`, "Rate limits") |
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

`store_events`: `at`, `kind` (`refused`, `error`, `client.error`, `client.vitals`, `client.data`, `signIn`,
`account`, `shadow`), `request_id`,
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
player in `actor` or `detail`. Neither ever holds an email address or a secret. A `shadow` event
(C22.8 step 6, while the API has `SCOPED_SHADOW=1`) holds only the command's name in `command`,
its HTTP `status`, `same` or the kinds that differed in `code` (`answer`, `repeated`, `rows`,
`readers`, `effect`, `ids`, `scope`, `outside`, `failed`) and how the old runner ended it in
`detail` (`applied`, `repeated` or `answered`); `events` lists them only with `--kind shadow`, and
`node scripts/backend.mjs shadow [--days n]` counts them by name, lists the money and trust
commands not yet applied, and says whether the window is clean (`scope` alone does not count).

The sign-in tables (`auth_user`, `auth_session`, `auth_account`, `auth_verification`,
`auth_rate_limit`, `auth_claims`, `auth_email_sends`) belong to Better Auth and `account.ts`;
read them, never write them by hand. In the database an email address lives only in
`auth_user`; an export file holds them too (below), so it is kept like the database itself.

Rows of `store_commands` applied before package 2 have no `request_id` or `duration_ms` (from
the request's arrival until the command was written, its commit excluded).

The tables are made and changed only by the migrations (`apps/api/migrations`, applied by
`apps/api/scripts/migrate.mjs`). `setup` makes sure of the store's one row and clears old events; it
is run once on a new database, after the first migration.

## The browser's reports

`lib/telemetry` only listens in the first script (uncaught errors, unhandled rejections, what
the error boundaries catch) and loads its reporter when the browser is idle; reports go to
`POST /api/v1/telemetry` in batches, and web vitals once per page load. The server accepts a
visitor too and bounds everything: 32 KB and 10 reports a batch, 30 reports per client and 1000
from everyone per ten minutes (counted in the database), 300 a minute per instance. The route
is the router's pattern (`/app/$groupId/`), never the address. A prototype build reports
nothing: there is no API.

## Health

`GET /api/health` answers `{ status, store: { reachable, ms }, seq, epoch, migrations: { applied,
expected, missing, unknown }, upgrades: { pending }, rows: { stored, reads, writes, writable }, importing,
engine: { engine, seq, typedSeq, behind, rowsCurrent, sync? }, forward, commit, deployment, region, environment }`. No secret is in it.
`engine` is `null` on a database migrated and not yet set up. When the typed tables are behind,
health catches them up as any request would and says how it went (`engine.sync`: `{ ok, rows }`
or `{ ok: false, error }`); `rows.writable` is false while they stay behind. An uptime check looks at its
status code, through the web app's address: that one request proves both apps ("Uptime").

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
`node scripts/backend.mjs page --marker <text>` (`--path` another page than `/`) loads a page of the web app the way a
browser does first (no redirect followed, so a login in front of it fails), and exits 1 unless
it is 200, HTML, contains the text, and every script and style of its own answers 200: health
says nothing of whether the web app draws a page. The release and preview jobs run it on `/`.

## Uptime

`.github/workflows/uptime.yml` looks at production from outside, every hour at :17 (and by hand,
"Run workflow"): `backend.mjs health` on the API's address (`API_PRODUCTION_URL`), the same
through the web app's address (`PRODUCTION_URL`), and `backend.mjs page --marker
'data-testid="landing-open"'` on the web app's `/`. Each is a plain status check: `ahead` is a
200 and passes; anything not 200 (`behind`, `unreachable`, a 404 or a login in front) fails. A
check that fails is tried once more a minute later, each try cut at 30 s (90 s for the page),
so one blip does not page. When both tries fail the run fails, and GitHub emails **the person who last changed its
`cron` line** (their notification settings decide whether it arrives). It uses the release's
two variables and no secret (the public addresses need no bypass), checks out only
`apps/api/scripts` and installs nothing. While either variable is unset it is skipped with a
notice.

What it cannot do, honestly:

- **Not every 15 minutes.** The repository is private on GitHub Free: Actions has a $12
  allowance a month, about 2,000 Linux minutes (GitHub's billing page, read 2026-12-10), for CI,
  previews, releases and this. GitHub has long billed each job as at least a whole minute (that
  page does not say so; check before relying on it): then hourly is about 720 minutes a month
  and every 15 minutes about 2,900, more than all of it, and releases would stop when it ran
  out. Billed by the second it would still be a large share. A failing run costs a few minutes
  more. Change the `cron` line only with that sum in mind.
- **Scheduled runs are late or dropped** when GitHub is busy (most at the top of the hour,
  hence :17): an outage can go unseen for more than an hour, and a run can be skipped.
- **In a public repository** GitHub disables scheduled workflows after 60 days without activity
  in it (a push, an issue); re-enable it on the Actions tab. Today the repository is private,
  where GitHub states no such rule.
- It starts only once the file is on `main`: GitHub runs schedules from the default branch.
- **The alternative is Sentry's uptime monitor** (Alerts, Create Alert, Uptime Monitor, in the
  `app-fut` organization; the plan's quota of monitors and the intervals it offers are Sentry's
  to say): it can check far more often, costs no Actions minutes and alerts from Sentry. Point it
  at `<site>/api/health`, expecting 200. It cannot run the page check. With it in place this
  workflow can run less often or be removed.

## Checks

Who runs what:

- **On a branch, a session runs `pnpm check:branch`** (`scripts/check-branch.mjs`). It runs the
  steps of `pnpm check` (the lockfile against the manifests, lint, build, type-check, the money
  and trust suite, the route-tree guard, the share cards' check, `pnpm db:check`) only for the
  packages changed since the merge base with `staging`, and every package
  that depends on them. It prints what it checked and what it skipped, and runs every phase even
  after one fails, so one run reports every failure.
- **On `staging`, the coordinator runs the full `pnpm check`**: the gate before a push.
- **In CI**, a pull request's `check` job and every push to `staging` (`route-tree.yml`) fail
  when the committed `apps/web/src/routeTree.gen.ts` differs from what the build generates.

**Its promise:** it never passes a change that the full check would fail because of that change.
A package's result depends only on its own folder, its workspace dependencies, the lockfile and
the root configuration, so an unchanged package whose dependencies are unchanged gives the result
it gave at the merge base. Where it cannot reason that way it runs the full `pnpm check`: any
root file other than `scripts/`, `docs/`, `.github/`, `.claude/` and top-level markdown (the
lockfile, `package.json`, `turbo.json`, `eslint.config.js`, `.gitignore`, a tsconfig), or a file
under `apps/` or `packages/` that is in no package. The suite runs when `@repo/domain` or
`@repo/mocks` or `@repo/api` is affected; the guard and the share cards' check when `@repo/web`
is; `pnpm db:check` when `@repo/api` is; the lockfile check when any package changed. What draws a card (templates, texts, tokens, fonts, resvg) is spread over the web app and two
packages, so the cards are checked whenever the web app is affected rather than by a list of
files that could miss one; it takes seconds.

**What it is not:** a shortcut past the web app. The web app depends on every package, and its
build fails on code that lint and `tsc` accept (a message id in two areas, a server-only `?bytes`
import in browser code), so any change outside `apps/api` and `scripts/` lints, builds and
type-checks the web app.

Time and memory, measured on the shared VM on 2026-12-12 with other sessions running:

| The branch touches | Time | Peak | `HEAVY_PEAK_MB` |
| --- | --- | --- | --- |
| `docs/`, `.github/`, `.claude/`, top-level markdown only | under 1 s | none | no lock |
| `scripts/` only | seconds | small | 1024 |
| `apps/api` only | about 35 s, with the suite | 1.3 GB | 2048 |
| the web app or any package | 5-6 min (web lint about 3, web build and type-check about 2) | 5.5 GB | 5632 (the default) |
| a root file | the full `pnpm check`, about 6 min cold | 5.1 GB | 5632 |

A light check that builds the web app reads Turborepo's cache but does not write the build to it:
writing the web build's 2,400 output files kept turbo alive about 95 s after the build ended. The
price: the full check on `staging` cannot replay a branch's build, which it rarely could anyway
(`staging` has usually moved since the branch's base).

On the shared machine, plan first, then queue behind the heavy lock (its script and rules live in
the coordinator's notes folder):

1. `pnpm check:branch --plan` prints what would run and the `HEAVY_PEAK_MB` to pass, in a second,
   without running anything.
2. Nothing to check: no lock. Otherwise run it through the lock with that peak, for example
   `HEAVY_PEAK_MB=2048 bash <heavy-lock.sh> run "<label>" -- pnpm check:branch`.

**Two at once:** the lock opens a second slot only when every holder has run 90 s and free memory
covers the newcomer's peak, a 3 GB reserve and what the holders may still take. A light check that
builds the web app needs about 8.7 GB free beyond the holders' debt, which this machine (3.4-7.6
GB free) does not have: those run one at a time, like full checks. An `apps/api` or `scripts/`
light check needs about 5.1 or 4.1 GB, so it can run beside a holder that is past its peak; the
lock decides.

### What the release refuses, met first here

Nothing merges through a pull request here, so a check that only GitHub runs is first met by the
release itself, after the owner pressed the button: run 49477217014 stopped at Squawk on
2026-12-15 although the full check and the rehearsal had passed (C27.26). So every step of
`release.yml` that can refuse before the first write is met on this machine first, unless it
needs a secret or a real database:

| The release refuses at | Met first by |
| --- | --- |
| `pnpm install --frozen-lockfile` | `pnpm check` and `check:branch`: the same install, lockfile only (about a second) |
| Lint, build, type-check, the money and trust suite, the share cards | `pnpm check`, `check:branch` |
| `pnpm db:check` against production: the migrations' journal (`drizzle-kit check`) and the row shape | `pnpm check`, `check:branch` against `origin/main`; `scripts/rehearse.ps1` against production's commit |
| A migration production has that changed (`new-migrations.mjs`, rule 4), and Squawk on the new ones | `pnpm db:check` (`apps/api/scripts/squawk.mjs`, the pinned `squawk-cli`, `.squawk.toml`, the `migrate:no-transaction` rule): so `pnpm check`, `check:branch` and the rehearsal. The workflows call the same script |
| The web app built as the release builds it (`NITRO_PRESET=vercel`, `VITE_PROTOTYPE=0`), and `prototype-left-out.mjs` on it and on the Sentry maps | `scripts/rehearse.ps1`, on the candidate (`scripts/release-build.mjs`, a whole web build, so not in every check); the pull request job calls the same script |

Only GitHub makes these, each needing a secret, production or a real database:

- every secret and variable set (`scripts/release-dry.mjs` refuses a step that names a secret the
  first step does not check);
- the inputs of two hops and `via`'s own build;
- the commit production reports (the rehearsal asks the same address, or takes `-Production`);
- `vercel pull` and `vercel build --prod` with the web project's own variables (the build is the
  same as `release-build.mjs` but for those variables);
- the rehearsal on a Neon copy of production with its invariants (the local rehearsal runs the
  same hops on PGlite, or on a branch the owner makes with `-Copy`);
- `migrate.mjs status` on production and the branch kept before it;
- what serves each address, and the day's room for deployments on Vercel.

## The offline worker

A real build (`VITE_PROTOTYPE=0`) writes `/sw.js`, the service worker that keeps the app for
use with no connection, and `/app-shell.html`, the one page it answers every address under
`/app` with (`docs/design/offline-day.md`).

- **Checking a build**: `node scripts/offline-worker-check.mjs <build output>` (`apps/web/.output`
  or `apps/web/.vercel/output`) fails if the worker names a file the output does not hold, and
  prints the sizes of what a device fetches at install and for a day. The build itself fails
  when either passes its budget (`apps/web/vite/offline-worker.ts`): something dragged other
  screens in. Not yet a step of the release or the previews.
- **Trying it**: on a production build on a port of its own, against the real API (never the
  mock, whose own worker owns the address), in a real Chrome: the desktop app's browser pane
  cannot register a service worker.
- **`pnpm dev` and prototype builds** serve a `/sw.js` that retires: a browser that met a real
  build on the same address is clean one reload later.
- **The way back is a plain web rollback** (`docs/design/offline-day.md`, "When the server goes
  back"). A browser keeps a worker whose script answers 404, so the worker asks the server
  itself and steps aside when its script is "not found": nothing to release, nothing the older
  build must serve. A device leaves the rolled-back release at its first contact with the
  server: at its next open, or within 5 minutes for a page left open in front. A device with
  actions still to send stays until they are sent (seconds, with the API in reach) and at most
  one hour; after that it leaves with them kept on the device, sent when a build with the
  outbox serves again. A device with no connection learns nothing until it has one. On leaving,
  the app's files, faces, kept answers and device store are removed; the outbox never is.
  Releasing the retiring worker (`apps/web/worker/retire.ts`) as `/sw.js` does the same at once
  and is not needed. Measured on 2026-12-13 (headless Chrome, a device that kept the release,
  rolled back to production's web and to via's): a page left open reloaded itself into the
  older build within 5 minutes and a fresh open within seconds (the first answer still from the
  device), with the outbox kept; that reloaded page still reports itself controlled until its
  next open. The target must read this API: after the two-hop release that is via's web app
  ("Two hops in one release").
- **A release reaches a device** at its next open with nothing waiting to be sent and no live
  day held, never in the middle of one. A device can so run the release before for a day: the
  contract only adds between releases (`docs/backend.md`, "Version skew").

## Deploying

A production release is `.github/workflows/release.yml`, started by hand: "Run workflow" on
`main` in GitHub's Actions tab (the owner, 2026-12-11; a run from another branch does nothing).
A push to `main` releases nothing by itself, so unattended sessions, some in the cloud, cannot
release by mistake; branch protection would be the other guard, and it is not on GitHub's free
plan for a private repository. That holds for the very push that brings this trigger to `main`
too: GitHub reads the workflow file of the commit pushed, so from that push on (the candidate's,
`docs/release-plan.md`) every release is "Run workflow". Releases run one at a time,
never cancelled (Vercel's own deploy of `main` is off, `apps/web/vercel.json`). The API goes
first and the web app after it. Before anything is installed, every secret and variable it uses
must be set (the list is in "Switch-over and what is set up where"): one that is not fails the
release at once, naming it.

1. Lint, build, type-check, `pnpm db:check`: `drizzle-kit check`, and the row-shape check
   against the commit the API's public address reports (a release may not write a row shape the
   build it replaces cannot read). If that address gives no commit this history holds (it does
   not answer within three tries, or a force push left production on a commit `main` no longer
   has), the check fails the release: it cannot know what production reads. The way out: make
   the API's address answer (roll back in Vercel if the API is what is broken) and run the
   release again; after a force push, compare by hand (`SHAPE_BASE=<the commit production runs>
   pnpm db:check` in a clone that still has it) and release by hand (below).
   Then the pull request's migration checks again, against the commit production runs, since
   nothing on GitHub's free plan stops a push that skipped a pull request: a migration file
   production already has must not have changed (`scripts/new-migrations.mjs`), Squawk on the
   new ones, and, for a release with a new migration or a changed `upgrades.ts`, the release
   itself rehearsed on a one-day copy of `production` (`rehearsal/main-<run>`, deleted at the
   end), summarised on the run's page: the migrations, then this commit's API started on the
   copy with throwaway secrets (`scripts/rehearse-hop.mjs`), its row upgrades and its health
   (`current`, this commit, nothing pending), with what may never change read before and after
   (`scripts/invariants.mjs`: the ledger's rows, amounts and total in centavos, the members of
   every group, no row naming a Player that does not exist, no invalid index, no table
   shrinking). Migrations alone would pass a release whose upgrades then refuse the store. Any
   of them failing stops the release before anything is migrated.
   The web app is built here too, before anything is migrated: with the web project's
   production variables (its `API_URL` is the API's public address, `VITE_PROTOTYPE=0`), and
   checked: `node scripts/prototype-left-out.mjs .vercel/output` (and `apps/web/.vercel/output`
   if `vercel build` left it there; neither existing fails) stops it, naming the file, if what a
   browser can fetch holds `seed-photos/`, `seed-media/`, `mockServiceWorker.js`, or a string
   only `@repo/mocks`' backend and seed hold (the seed is the real group's data; the markers and
   why they are those are in the script), or serves a source map. A marker that a real build
   comes to need is replaced in the script, never dropped. Every check that needs no deployed
   address runs before the first write; what stays after needs one (health, the page check).
2. If the release carries a migration or changes `upgrades.ts`: a Neon branch
   `pre-release/<commit>` of `production`, kept 7 days. It is the state before the release.
   There is one at a time (`scripts/pre-release.mjs`; Neon's free plan holds 10 branches): the
   release deletes the earlier ones once its own exists. A rerun of the same commit keeps the
   branch its first attempt made, which is still the state before that attempt migrated. Then
   the run notes which deployment answers each public address (`scripts/serving.mjs`), so a
   rollback promotes exactly that one again. And the deployments it needs (two, four for two
   hops: via's API and via's web app too) must fit in the last 24 hours' 100 (`copy-deployments.mjs budget`): one the quota
   refuses after a migration would leave production half released.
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
8. **The web app**, built and checked in step 1: the browser's source maps go to Sentry (never
   failing the release: "Errors to Sentry"). Then deploy without the address, and ask
   `/api/health` through it: the
   answer must be this API commit and carry this web commit (`--web-commit`). Then load its home
   page as a browser would first (`backend.mjs page`): 200, HTML, the landing's
   `data-testid="landing-open"`, and every script and style of its own answering 200. A failure
   here rolls the API back (step 10).
9. Promote the web app; then both public addresses must report this release within a minute,
   and the web app's address must pass the same page check.
10. On a failure after a promotion: the web app is rolled back first, then the API, each by
    promoting the deployment noted before step 3; if none was noted, the step fails naming the
    command to type, since `vercel rollback` without a deployment only reports. The database
    stays migrated (rule 1 makes that safe). Never in two hops (below).

**The version-skew rule** (`docs/backend.md`, "The backend as its own app"): between steps 7
and 9, for any page loaded before step 9, and after a web rollback, the API of release N serves
the web app of release N-1. So the API only adds, and a web app is never promoted before its
API and is rolled back first.

**A release that changes the database is rehearsed on this machine first.** It changes the
database when it adds a migration (`apps/api/migrations`), changes `apps/api/src/upgrades.ts` or
changes `rowShape` (`apps/api/src/store.ts`); the rehearsal prints which. On the candidate's
commit, before asking the owner for the release:

```powershell
.\scripts\rehearse.ps1 -Candidate <sha> -Data "$env:TEMP\app-fut-rehearsal"
```

It runs on PGlite only, under the heavy lock on a shared machine (a few minutes; it installs and
builds). Production's commit is what the API's public address reports, as the release job reads
it, or `-Production <sha>`. It runs production's build on the fixture
(`scripts/rehearse/production-shape.ndjson`), then the candidate with this job's own checks
(`db:check` against production, the migrations on a copy first, the row upgrades, health), and
adds what this job cannot: accounts that sign in and write (`probe.mjs`), every game of a real
championship's page as an organizer and as a member (`game-pages.mjs`), and production's build
rolled back onto the migrated data. "Every check passed" goes with the request for the release.
After the release ships, `.\scripts\rehearse.ps1 -To prod -Refresh` writes the fixture again as the
new production exports it; commit it. The details are in `docs/design/notes/w25-release-rehearsal.md`.

`node scripts/release-dry.mjs [--two-hops --via <commit>]`, from the repository root, prints
every step of the workflow in order with whether it runs in that mode, the secrets it would be
given (named, never read) and its commands; it fails if the file does not parse or a step uses
a secret the first step does not check, and with `--two-hops` also if the web's way back lost
its place (via's web built before `Close the store`, deployed after `Finish the window` by a
step with `continue-on-error` and a timeout).

### Two hops in one release

For a release production cannot take in one step: one whose migrations drop what the row
upgrades of an earlier commit still have to read (from `73e808bf`, the memberships P3d and P3e
drop before the upgrades through P3c have run; `docs/release-plan.md`). "Run workflow" on `main`
with **mode** set to two hops and **via** to the full commit to go through first (the last one
whose row upgrades bring the store forward). Production's build keeps answering, with errors,
until the new API is promoted; the owner accepted that on 2026-12-12 (errors for minutes or
hours, never lost or wrong data). What keeps the data right is the closed store
(`apps/api/scripts/release-window.mjs`), which the run handles itself:

- `close`, before the first migration: a trigger on `auth_user` first, so no account changes
  its player (a claim or a sign-up after hop 1's backfill would otherwise lose it at hop 2's
  drop), then the store's shape raised, so production's build answers 503 `outdated` to every
  store write. It refuses a store that is not production's expected state, and is idempotent.
- `reopen`, only on a failure before hop 1 migrated: the shape it found and no trigger. It
  refuses once a newer migration is recorded.
- `finish`, after both promotions and the page check: the trigger goes. It refuses while
  `auth_user.player_id` still exists.
- `status` reads only.

1. The run refuses via without two hops, two hops without via, a via that is not a full commit
   of this history between production's commit and this one, and a commit without
   `release-window.mjs`.
2. The shape rule is checked per hop: production to via with "writes at most what production
   reads" waived, every other rule kept; via to this commit in full. The rehearsal on the
   copy runs the same sequence (close, both hops with their upgrades and health, finish) and
   compares what may never change across it.
3. The state before is kept (`pre-release/<commit>`), then `close`. Hop 1: via's migrations on
   `production`, via's API deployed and never promoted, its row upgrades through it, its
   health `current` (only the migrations this commit adds after via may be unknown to it).
   Hop 2: this commit as in an ordinary release, from step 3 above, then `finish`. Via's web
   app is built with this commit's, before anything is migrated (the prototype left out, and
   via's commit in the build, which its deployment reports as `x-web-commit`), and deployed
   after `finish` without an address: that step has a timeout and never fails the run.
4. It never rolls back by itself: once `production` is migrated, the builds before fail on its
   store. On a failure before hop 1 migrated, it runs `reopen`; after, the store stays closed
   and it prints what it had done and the two ways on: forward (fix on `main` and run the two
   hops again; `close` and the migrations are idempotent and the rerun keeps
   `pre-release/<commit>`), or back (restore `production` from `pre-release/<commit>`, which
   is open, then promote the deployments the run began with). Never put the builds before
   back on a database migrated past them.
5. On success: look at the app. The run's summary names the web's way back.

**The way back after two hops.**
- **The web: via's web app**, deployed and checked against the new API but never promoted;
  `vercel promote <its deployment>` from the run's summary. Never the deployment the run began
  with: it reads what hop 2 removes and shows "Não deu para carregar". Via's web loads, reads
  the lists and writes; what is wrong on it is the poll results (it counts the votes it is
  sent, and since rules 6 a reader is sent only their own, so a closed poll shows "Ninguém
  votou ainda" or the reader's ballot alone). A device that met the new web leaves its offline
  worker by itself ("The offline worker"). If the summary names no checked deployment, the run
  warned: deploy via's web by hand (its build as the run made it) before relying on it.
- **The API: none.** No API before this release reads the store hop 2 leaves. Fix forward, or
  the owner restores `pre-release/<commit>` (the state before the run, its data since lost).

While the run is between hop 2's migration and the web app's promotion (about 3 minutes in a
release run, up to 9 if the source-map upload hangs to its timeout), production's pages do not
load: signed-in requests answer 500 until the API is promoted, then production's web app asks
for `/memberships`, which the new API no longer serves (404). The window stays closed through
all of it (`finish` runs after the web app's promotion and page check), but what it refuses
changes at the API's promotion: before, production's API refuses every store write; after, the
new API accepts the commands production's pages send (the version-skew rule; `updateMember`, which
it no longer knows, answers 404), and only an
account's change of player is still held until `finish`. A tab opened before the release keeps
production's page until the person reloads it (production's build reloads only on its "try
again" button): it can no longer load, but its taps are written. The figures are from the
release run of 2026-12-09, whose steps after a migration are hop 2's.

### A copy of production to try

The candidate on a copy of production's data, tried by hand before it is released:
`.github/workflows/copy.yml`, run by GitHub with its own secrets, so no secret passes through
anyone's hands but the owner's. Its own route, never `preview.yml`'s: that one cuts from Neon
`preview`, lets the sample seed write and uses the preview admin token, which reads the whole
store (C26.3 audit).

- **Start**: the label `copy-of-production` on a pull request of this repository whose branch is
  the candidate (a draft is enough, and gets no ordinary preview). A pull request event runs the
  pull request's own workflow file, so this works from a branch before the file is on `main`; a
  "Run workflow" button exists only for a file on the default branch. A fork's pull request gets
  no secret and is refused. One copy at a time for the whole repository: a new one replaces it.
- **Secrets it reaches**: a pull request of this repository reaches every repository secret,
  as `ci.yml` and `preview.yml` already do, and its own workflow file decides which step gets
  which; the label is the guard. `NEON_API_KEY` (every branch of the project, production
  included) is held only by the steps that make or delete the copy, which run before anything
  of the repository is installed or run, from an empty folder. The repository's code then runs
  with the copy's addresses only. Production's database address and admin token are never
  given to it.
- **`.github/copy-env.json`**, required in the pull request: `{"via": "<full commit, or empty
  for one hop>", "about": "<why>"}`. Nothing else is a setting: what a copy may send or touch is
  fixed in the workflow, below.
- **What the copy's API runs with**, nothing more: the copy's own database; its own
  `ADMIN_TOKEN` and `AUTH_SECRET` (every copied session is dead there); `SIGN_UP=invite`, as in
  production; `AUTH_URL`, its own address; `EMAIL_TO_ONLY`, the owner's own addresses (off
  production the API mails only those, and nobody while it is unset; the build must carry that
  code, `claude/w26-copy-safe`, or the run refuses it); and the API project's Preview variables.
  Never `SIGNALS*` (it would publish on the channel names real phones listen to), `FILES_S3_*`
  (it would reach production's bucket; files answer 404 on the copy, accepted) or
  `SEED_ALLOWED`: the run reads back the NAMES of both projects' Preview variables (never the
  values) and refuses if one is there.
- **What it does**, in order: a `gate` job with no secret but the Vercel token (to read the
  web project's Preview settings, before anything is installed) builds the API, via and the web
  app, and via's web app when there is a via, and checks them (the mail fence, the prototype
  left out, via's commit in its build), so a failing build costs no Neon branch, deployment or
  hop; then the copy job refuses if its deployments (two, three through via) would leave fewer than 10 of the
  last 24 hours' 100 (`scripts/copy-deployments.mjs budget`); refuses a forbidden name; deletes
  an earlier copy and cuts `copy-<commit>` from `production`, expiring in 3 days (refused if the
  project would pass Neon's 10 branches); builds the API and refuses one without
  `EMAIL_TO_ONLY`; runs the release's hops on the copy (via if set, then the candidate), each
  with its row upgrades and health, and the invariants before and after (counts and hashes only:
  the ledger, each group's balances with the payers unnamed, which catches the money of a player
  shared across groups moving, the members, no row naming a missing Player); deploys the API as a
  preview on it and checks that its own admin token opens it and the preview one does not
  (Vercel does not document that a deployment's value wins over a project's); deploys the web
  app at `<PREVIEW_ALIAS_PREFIX>copy.vercel.app`, never promoted; asks every address of the copy
  as a stranger and refuses unless Vercel's sign-in wall answers (public championship pages show
  real names); checks both answer; through via, deploys via's web app on the copy's API, without
  the address, as the release's way back for the web, and checks it the way the release does
  (here a failure fails the copy, which is where those steps are proved); removes the earlier
  copy's deployments. The address is on the
  run's page, never in the pull request's text.
- **Teardown**: remove the label, or close the pull request: the Neon branches `copy-*`, the
  deployments tagged `copyOf=copy` and the address go. By hand: `neonctl branches delete
  copy-<commit>`, and `node apps/api/scripts/copy-deployments.mjs remove --tag copy` with the
  Vercel token, or each deployment's page in Vercel. A copy that fails a check after it is
  deployed (its protection, its own tokens, its answers) takes its deployments down itself.
  Removing the label while a copy is still being made can leave that copy's later
  deployments: remove the label again once that run ends.
- **Read without running it**: `node scripts/release-dry.mjs --workflow copy --job copy` (and
  `--job teardown`).

**The owner's checklist, once, by his own hand** (no session holds these values):

1. In GitHub, repository secrets (Settings, Secrets and variables, Actions), three new ones:
   - `COPY_ADMIN_TOKEN`: a new random value, never production's or `PREVIEW_ADMIN_TOKEN`;
   - `COPY_AUTH_SECRET`: a new random value;
   - `COPY_EMAIL_TO_ONLY`: his own addresses, comma-separated (one more of his own, for instance
     with `+copy`, to see the app as someone else, step 4).

   Nothing new in Vercel. A custom environment would be the tidier home, but custom
   environments are on the Pro and Enterprise plans only; so the values live in GitHub and reach
   the one deployment through `vercel deploy --env`, kept in that deployment's settings
   (readable by the Vercel team, which is him).
2. In Vercel, the API and web projects' Preview variables hold no `SIGNALS*`, `FILES_S3_*` or
   `SEED_ALLOWED` (the run refuses otherwise, naming them), and both projects keep Deployment
   Protection on for previews.
3. The label on the candidate's pull request. When it is done, the run's page gives the address:
   sign in to Vercel, open it, and sign in to the app with an address of `COPY_EMAIL_TO_ONLY`
   (the link comes by mail; nobody else can be mailed).
4. To see the app as another person, without mailing them: sign in once with his second address,
   then, from `apps/api`, `APP_URL=<the copy's API address> ADMIN_TOKEN=<COPY_ADMIN_TOKEN>
   VERCEL_AUTOMATION_BYPASS_SECRET=<the API project's protection bypass, from Vercel> node
   scripts/backend.mjs link <playerId> --rebind` prints a claim link on the copy's web address
   (on his own machine, typed by him); open it signed in as the
   second address, and that player is his on the copy only (a minor's profile is refused).
5. Done: remove the label.

By hand, from `apps/api` (the same steps, when the job cannot run): set
`DATABASE_URL_UNPOOLED` and run `node scripts/migrate.mjs status`, then `node scripts/migrate.mjs`;
`pnpm build` and `vercel deploy --prebuilt --prod --skip-domain` in `apps/api` with the API
project's id; `APP_URL=<API deployment> node scripts/migrate.mjs upgrade`;
`node scripts/backend.mjs health --expect current`; `vercel promote`; then the web app from the
repository root (`vercel build --prod`, `vercel deploy --prebuilt --prod --skip-domain` with the
web project's id, `health --web-commit` through it, `vercel promote`).

A pull request that adds a migration is linted (Squawk) and rehearsed on a one-day copy of
`production` by `ci.yml`, which posts the migrator's lines and the schema diff on it; the
release does both again for what production has not applied (step 1). The rehearsal job
(`rehearsal`) runs the migrator of the branch the pull request merges into on the pull request's
migration files, and nothing else of it: it holds `NEON_API_KEY`. A change to the migrator itself
is rehearsed only once it is on that branch. `export.yml`, `subjects-prune.yml` and
`seed-preview.yml` run only from `main` (C26.2). Writing
one: change `apps/api/src/schema.ts`, `pnpm db:generate`, read the SQL, and say in
the pull request how it is undone. A migration only adds (expand, then contract); a file never
changes once on `main` (`scripts/new-migrations.mjs`, in `ci.yml` and the release, compares each
by name and content, so the move to `apps/api` was not a change); what cannot run in a transaction goes in a file of its own that starts
with `-- migrate:no-transaction` (`pnpm --filter @repo/api exec drizzle-kit generate --custom`).
If such a file fails while building an index, Postgres leaves the index behind, invalid. The
migrator then refuses to go on and names it (`pnpm db:status` lists `invalidIndexes`): drop it
(`DROP INDEX CONCURRENTLY IF EXISTS <name>`), fix what made it fail, and run the migrator again.

The rehearsal's comment is a summary: files, timings, and for a failure the statement's number
and SQLSTATE. The error's text is left out on purpose, because it can quote a row of
production; to read it, run the migrator against a branch you may read. `pnpm db:check` also
fails a pull request whose `rowShape.writes` is above the `reads` of the branch it merges
into: ship the release that reads a new field first.

### The release window (W26)

W26's release migrates in two hops (dedc8211, then the candidate). Production's build keeps the
public address until the candidate is promoted, and people keep tapping meanwhile. Errors are
accepted during that time; wrong or lost data is not. `apps/api/scripts/release-window.mjs`
keeps the old build from writing what the hops would strand.

**`close`**, before hop 1's first migration, does two things:

- **A trigger on `auth_user` refuses any change to an account's player.** The old build links
  an account outside the store (a claim, a rebind, a sign-up) in `player_id`. Hop 1's backfill
  copies that column once and hop 2 drops it, so a link made in between would answer 200 and
  be lost.
- **The store's shape goes up to 11.** The old build, which reads up to 4, then answers 503
  `outdated` to every store write before writing anything.

It changes nothing and refuses while someone without an account is tied to more than one live
group (a membership, a removed membership or a day as a visitor). Hop 1's fold refuses that
person only after hop 1 has migrated, which would leave the store closed with a restore as the
only way back. The count runs under the same lock as the closing, so nothing lands in between.
Clear it first: the organizer removes the extra tie, or the person makes an account.

**`reopen`** is the way back, and only before hop 1's first migration. It refuses once a later
migration is recorded. After that there is only forward: run the failed hop again. If that
cannot work, restore the `pre-release/` Neon branch; the "Restoring" section below says how.

**`finish`** removes the trigger, once hop 2 has dropped `player_id`.

Every command is idempotent and prints counts only, with `status` to read where things stand.
The connection is as in `migrate.mjs`. What the people using the app see while the window is
closed:

- Pages load.
- Every change fails with "try again".
- Sign-in works, but taking a profile or signing up fails.

Rehearsed on PGlite, with production's build writing throughout. The notes are in
`w26-window-closure.md`, in the orchestrator's notes folder.

## Rolling back

| What | Do | Safe because |
| --- | --- | --- |
| The web app misbehaves | Its project: promote the deployment before (dashboard, `vercel promote <deployment>`, or `vercel rollback <deployment>`; always name the deployment). After a two-hop release: via's web app, named in the run's summary, never the deployment the run began with (poll results are wrong on it) | The version-skew rule: the API serves the web app before. A two-hop release keeps it only for via's web, so via's is deployed as the way back |
| The API misbehaves | Roll the web app back first, then the API's project. After a two-hop release there is no API to roll back to: fix forward, or the owner restores `pre-release/<commit>` | Migrations only add, so the API before runs on the newer tables and says `ahead`. Hop 2 drops what the APIs before it read |
| The migration failed | Nothing: it left nothing. Fix it in a new commit | One transaction per file |
| The migration applied and was wrong | A new migration forward | - |
| After a rollback, writes answer 503 `outdated` | The release rolled back from had started writing a row shape the one before does not read. Roll forward (promote the newer deployment again), or fix forward | The guard refuses instead of stripping fields |
| The typed store misbehaves (release N) | `backend.mjs move --back`: served from `store_rows` again at once; a rollback of the build works too. Nothing more for signals: on `rows` a write publishes nothing, so `/api/v1/signals` answers `vendor: none` there (`connectionFor`), and pages poll at today's pace from their next token | N keeps `store_rows` current on both engines ("Moving to the typed store") |
| A row upgrade was wrong | A new upgrade forward; if rows were damaged, restore | Upgrades are commands in all but name: logged, in the feed |
| A two-hop release failed | Gated, keep the window closed. Forward: fix and run it again. Back: restore from `pre-release/<commit>`, promote the deployments the run began with, then open | The builds before cannot read a store migrated past them ("Two hops in one release") |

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
10. **Empty the kept branch once the replay is checked.** It holds everyone as they were at the
    moment of the restore, people erased since included, and Neon will not delete it (below).
    With its compute from step 5: `psql` on its address, `TRUNCATE` every table of the `public`
    schema, then remove its compute. Its history past Neon's window goes by itself. The erasure
    page promises that copies go within 30 days (`docs/owner-setup.md`, item 15).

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

## Erasures

A person asks on `/entrar/apagar` (C27.14, `docs/design/notes/erasure.md`). At once they are
signed out everywhere and hidden: each group sees their Player unlinked, nobody finds them by
their code. Signing in within 7 days cancels it, with everything as it was. On day 8 the daily job
erases them: `.github/workflows/erasures.yml`, `node scripts/backend.mjs erasures run`.

What the job does, for each request past its 7 days, then for every erasure in the log:

1. **The command** `erasePerson`, as the person, with an id made from the request's. Their
   Players stay in each group with the group's names, every game and every money row, unlinked
   for good; their profile, photos, availability, the vouches they gave, open invitations,
   pending applications and their tags in media go, and so does what they uploaded that no row
   uses (a face for a player never added, a receipt no entry took); an upload a group still uses
   stays the group's. Organizers see a notice on the roster for
   30 days, never naming anyone.
2. **The rows:** the typed tables keep a removed row's body beside its `gone` mark, so their
   Person, photos, availability and vouches, removed now or by them long before, keep only their
   ids.
3. **The log:** their own profile, code, contact and availability commands keep their shape
   without what they said about themselves, in a transaction that touches only `store_commands`.
4. **The files:** their photos' bytes leave Postgres; in S3 they are tagged `erased` and the
   bucket's rule removes them (`docs/owner-setup.md`, item 15).
5. **Sign-in:** their claim links, old sign-in links and any email link waiting go.
6. **The account** last, and with it its sessions, providers and grants.

Every step is safe to repeat, and each run finishes what an earlier one left: a run cut anywhere
(`--through <step>` stops after one, to prove it) ends the same on the next. Before the account
goes the job reads the store whole and stops if anything still names the person. Between the
command and the account's deletion nobody can sign in to that account.

**A guest forgotten by their group** (`forgetPlayer`, "Esquecer este jogador" on the Player's
menu) is finished by the same run, for 40 days after the command: the commands that added or
edited that Player keep only "Jogador N" in the log, and the face's bytes go as an erasure's do.
A run that fails there names the player (`failed  player <id>`).

**A red run** names each request it held or step that failed:

- **held, `signedIn`:** the person has a session made after asking, so the sign-in should have
  cancelled the request. Look at `store_events` for that account's sign-in around then; nothing
  is erased until it is understood.
- **held, `cancelFailed`:** they signed in and the cancel failed (the sign-in failed too). The
  request is theirs to cancel: ask them, by the contact they used, whether to go on.
- **failed, `Still theirs: people, players`** after the API was rolled back past this feature:
  while rolled back, an older build let a new account claim a Player that shared the erased
  person's id. Nothing is deleted; the new account is someone else's. Look at that claim in
  `store_commands` and decide with the owner.
- **failed at `sign-in`, `Another account holds this id`:** an account other than the erased
  person's is bound to their id (a claim of their old profile that should have been refused).
  The run deleted nothing of it. Look at that account's claim in `store_events` and decide with
  the owner; it is not theirs to delete.
- **failed:** the step and the error. The next run tries again; a step that keeps failing is a
  bug to fix, and the account stays until it is.

### The operator's door

Every command here runs as the person it concerns, on the operator's channel, and keeps its
`--reason` in the command log for good. A reason says what kind of request came, from which
channel, and how it was checked ("email request, confirmed in the app"; "guardian, document
checked"). It never carries a name, an email, a phone or the proof itself. Nothing here works
while erasures are shut (`docs/owner-setup.md`, item 15).

- `backend.mjs erasures`: who is waiting (and when it is due), and the erasures and forgotten
  guests the daily run is still finishing. Ids and times only.
- `backend.mjs erase <personId> --reason "..." [--leave-groups]`: erases now, with no grace.
  Their sessions end, then the request and the erasure are commands, and the steps after it run
  at once; the answer shows that run. Refused while they are the only organizer of a group,
  unless `--leave-groups`.
- `backend.mjs organizer <groupId> <playerId> --reason "..."`: the person linked to that Player,
  a member of the group, becomes an organizer.
- `backend.mjs forget <playerId> --as <personId> --reason "..."`: forgets a guest as an
  organizer of its group (`--as`), who agreed.

**A request by email.** Never act on the sender's address alone.

1. Reply asking them to sign in and ask in the app (`/entrar/apagar`): that is the normal way,
   with its 7 days to change their mind.
2. If they cannot sign in (they lost the email), ask what only the account holder knows: the
   groups, recent days, a balance. Decide; if it holds, `erase` with a reason that says how it
   was checked.
3. If they are a group's only organizer, ask them to hand it over or delete it. If they will not
   answer, erase anyway with `--leave-groups` (decision C): the group keeps its records with no
   organizer until a member asks, by the contact, to take it over (`organizer`).

**A guardian, for a minor with an account.** Ask for proof that they are the guardian (a
document showing them as the parent). Look at it, never keep it, and reply only that it was
checked. Ask the minor's account to confirm if it can be reached. If not, or if it refuses, the
guardian's word stands (LGPD article 14). Then run `erase`, with no grace, so the minor's account
cannot cancel it.

**A family, for a guest with no account.** The data is the group's record, not theirs to prove.
Forward the request to the group's organizers, tell the family who they are by role (never by
name), and that they may go to the ANPD if the group refuses. If the group has no organizer,
or none acts within the legal time, `forget` it: `--as` an organizer who agreed, or first make
one with `organizer`.

## Export and import

`node scripts/backend.mjs export --out store.ndjson` writes everything, one JSON record per
line: the store's head, every row, the command log, the old sessions (hashes only), the
accounts (each one's email, name, player and the ids of its provider accounts; never a token),
and every uploaded file. Better Auth's sessions, pending links and claim links are not in it:
after an import everyone signs in again, and comes back to the same player. It reads in pages and starts over if the store moved meanwhile, so the file is
one moment. It is the copy no vendor holds; `.github/workflows/export.yml` takes it nightly to
a bucket once one is chosen ("Switch-over and what is set up where"), from the API's own address.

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

**Erasures outlive an old file.** With `--out`, an export also writes the erasures and forgets
it holds beside it (`store.ndjson.erasures.ndjson`: ids and times, no names or emails). A file
from before someone was erased would bring them back. So import with the newest list:
`import old.ndjson --erasures <newest .erasures.ndjson, or the newest export itself>`. Once the
file is loaded, every erasure and forget on the list is applied again. One already in the file
is only finished, and one whose person is not in the file is skipped. An erasure runs with no
grace and even for a group's only organizer. A forget runs as the organizer who made it, and
fails for you to see if they do not organize that group in the old file; then use `organizer`
and `forget` ("The operator's door"). The steps after (the names in the log, the photos'
files) are the daily run's: run `erasures run` once. `erasures reapply <list>` does the same
step alone, after an import made without the flag. Erasures must be open on the store you
import into. The list is applied after the import finishes, so the store already takes writes.
**If that step fails, the people on the list are back until it succeeds**: run `erasures
reapply <list>` again at once.

## Moving to the typed store

**Production started on `typed`** (it was set up empty), so there was no move. A store that
existed before the typed migrations stays on `rows` until moved (`backend.mjs store` tells;
Neon `dev` was not looked at). The engine is named in `store_meta.engine` and shown by health
(`engine`) and every request line. Release N keeps `store_rows` current on both engines, so
going back loses nothing (`docs/backend.md`, "Typed store").

To move a store that is on `rows`, with `APP_URL` and `ADMIN_TOKEN` set for the environment:
`health --expect current`, `export --out before-move.ndjson` (the copy outside the database),
`move`, then `verify`, which must say `The same.`, and again after a day of writes. The move is
one transaction under the write lock: writes wait, none is refused. A copy that does not match,
or that the database refuses, stores nothing and says why (exit 1): the store is still on
`rows`; keep the output and stop. Afterwards the request lines should show `engine: typed`,
`attempts` mostly 1, and never a `store.guardTimeout` line (an instance's cache held past 15 s
by something other than a load, a sync or a move: a bug, report it).

Reads follow the four read rules on every request since C24.6, independent of the move: there
is no switch, and `READ_SCOPE` is read nowhere (delete it if a project still sets it).

Going back while on N: `node scripts/backend.mjs move --back` (`Served from store_rows again.`),
then `verify` shows the typed side as it was; `move` again later copies afresh. An Instant
Rollback to the build before N needs nothing first: that build reads and writes `store_rows`
only, and when N serves again its typed tables catch up by themselves (`syncedRows` on the first
request, `engine.behind` back to 0); every other N instance then reads everything again (the
sync raised `typed_generation`), so none serves what it read before.

Once a web build that reads by subject serves (piece 9), its pages read only `POST /subjects`
and the named queries, which the `rows` engine refuses (503). So `move --back` is refused
within a day of the last subject read (`store_meta.subjects_read_at`, stamped at most every 10
minutes): `A page read by subject at ...`. Roll the web back first (promote the web deployment
before piece 9 that reads this API's lists: after the two-hop release that is via's web app,
named in that run's summary; production's earlier web cannot load on this API), then
`node scripts/backend.mjs move --back --web-rolled-back`. Pages still open on the newer build
cannot load until the older build replaces them: the offline worker brings it by itself (a
reload alone would be answered from the device), at once on an open and within 5 minutes on a
page left in front, or up to an hour later on a device that has actions it cannot send ("The
offline worker", the way back). So the last subject read of a reachable device falls within
the hour after the web rollback, well inside the day that `move --back` waits. Their device's outbox
waits: taps not yet sent stay on the device, unseen by the older build, until a build that
reads by subject serves again (then they are sent, or after 30 days shown as not sent). A tap
redone by hand on the older build meanwhile is then sent twice with different command ids:
a goal, card, substitution, moment or a team draft is recorded twice, and a presence,
attributes or playstyles set then overwrites what was set since. Changes of teams, of the next
match and of a draft name what they expected and are refused instead, as are a clock or period
mark once the match is no longer live and a kick already taken.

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

`preview.yml` gives each pull request a Neon branch `preview/pr-N` cut
from the branch `preview` and migrates it; deploys an **API preview** on it (with the preview
admin token, `SEED_ALLOWED=1`, and `AUTH_URL` the web preview's address); and builds a **web
preview** with `API_URL` written into its function's environment (`vite.config.ts`) and
`VITE_PROTOTYPE=0`, checked as the release checks its build (`scripts/prototype-left-out.mjs`), deployed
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
on a preview needs `AUTH_SECRET` for Preview in the API's project ("Sign-in"). Open previews
count against the 10 branches.

**Deployments are counted**: the Vercel plan allows 100 a day for the account (the error is
`api-deployments-free-per-day`; it was reached on 2026-12-09 after 20 releases and 48 preview
runs). A release is two, a preview run is two. So a draft pull request gets no preview: open
one as a draft while it changes, mark it ready when it is to be looked at. Vercel's own
deployment of branches is off (`apps/web/vercel.json`, `deploymentEnabled: false`), which
was a third deployment per push. Pull requests that need no release of their own are merged
together and `main` pushed once. When the limit is reached, a release fails at "Deploy the
API", after "Migrate production" and before the row upgrades: the API in production keeps
running on a database that may be one migration ahead, which the rule that a migration only
adds makes safe; nothing is promoted and no rollback step runs. Run the release again when the
limit resets (24 hours).

Open a preview at its alias, never at the deployment address Vercel prints: the API preview
trusts only `AUTH_URL`, the alias, so a sign-in or an agent's MCP connection started at the
deployment address is refused as another origin, and the links in emails lead to the alias
anyway. The deployment address is not added to `AUTH_TRUSTED_ORIGINS`: it is known only after
the API preview is deployed, and trusting one more origin would buy nothing the alias lacks.

Locally the same seed: start the API with `SEED_ALLOWED=1` on an empty migrated database,
`node scripts/backend.mjs setup`, `node scripts/backend.mjs seed`.

An empty production store is brought up the same way, without the seed: after the first release
has migrated it, `APP_URL=<API address> node scripts/backend.mjs setup` (which is also what
starts it on `typed`), then `import` a file or `person <first> [last]` for the first organizer,
which prints their claim link.

## Errors to Sentry

Organization `app-fut` (data in the US), projects `app-fut-web` and `app-fut-api`. Errors only:
no tracing, no session replay, no logs, no profiling, no feedback widget. `store_events` stays
the copy that outlives the vendor's plan; Sentry is where an error is noticed and grouped.

- **Off unless its DSN is set**, with no error: `VITE_SENTRY_DSN` in the web project (build
  time: a change needs a new build) and `SENTRY_DSN` in the API project. A DSN is not a secret.
  The prototype (`pnpm dev`), `pnpm local` (a dev server and a development build of the API)
  and a build without the DSN report nothing: without it the web build holds no SDK at all.
- **Browser** (`lib/telemetry/sentry.ts`): what `report` in `lib/telemetry/reporter.ts` keeps
  (uncaught errors, unhandled rejections, what the error boundaries catch), each error once per
  page load and at most 20, except a screen's data that could not be loaded (no answer, asked
  to wait, or a 5xx the API already reported: `toldElsewhere` in `lib/load-failure.ts`). The SDK is loaded only after the first error, never in the first script.
- **API** (`apps/api/src/report.ts`, `sentry.ts`): every answer of 500 or more, and a failure
  answered inside a 200 (an MCP tool's), from `observe`; never a 4xx, never 503 `behind` (the
  window between "migrate" and "deploy") or `noSignIn` (a way in not configured). An error that
  escapes `observe` (a handler's module that failed to load) is answered 500 by `app.onError`
  in `src/app.ts`, written as an `http.unobserved` line and sent with Hono's route pattern
  (`/api/v1/*`). The same failure on the same route is sent once a minute per instance. The
  SDK is loaded at the first failure; the send is never awaited by the request and gives up
  after 5 s; on Vercel the function is kept alive for it (`waitUntil`, `src/vercel.ts`). A
  failure outside a request (a crash on start) is not sent.
- **An event carries**: the error's type, message and stack (frames: file, function, line,
  column; no source lines, no variables, though Sentry shows the lines of the browser's frames
  from the source maps a release sends); level, time, event id; `release` (the commit, 12
  characters) and `environment` (the API: `VERCEL_ENV`; the browser: `production` on
  `VITE_SITE_URL`'s host, else `preview`); the SDK's name and version. Tags, browser: `route`
  (the router's pattern), `source` (`error`, `rejection`, `boundary`), `clientId` (the page's
  id) and `lastRequestId`; API: `requestId`, `method`, `route` (the pattern of the request
  line), `status`, `outcome`, `region`, `deployment`. From a request id, `backend.mjs find`
  gives the line.
- **Of the person, the account's id alone** (owner's decision, 2026-12-10, C24.12): `user.id` is
  `auth_user.id`, Better Auth's random id of the account, and the `user` object holds nothing
  else (both filters rebuild it as `{ id }`). It is absent when nobody is signed in. API: noted
  by `accountOf` (`src/session.ts`) for every signed-in request, and for an agent's call by
  `agentGrantOf` (`src/channel.ts`), the account whose grant it is; a failure that escapes
  `observe` has none. Browser: the page knows only the player, so `sentry.ts` asks
  `/api/account/state` (its `account.id`) when it makes a report, at most every minute, and
  sends without it if the answer does not come within 3 s. Why this id: it is never in a link,
  a cookie the page reads or an agent's token (opaque, and `openid` is not offered), so on its
  own it names nobody; the player id is in links and in the viewer cookie, the email and name
  are the person. From a `user.id`, the account is `SELECT player_id FROM auth_user WHERE id =
  ...` in Neon (no `backend.mjs` command for it yet). After the Person and Player change
  (`docs/design/person-player.md`) it stays the same id: the account row stays, only what it
  points at moves from `player_id` to `person_id`. A deleted account leaves its id in old
  events, joined to nothing.
- **Sentry's "users affected" undercounts**: the API sends the same failure once a minute per
  instance, so a storm names only its first account; the browser sends each error once per
  page load.
- **Never in an event**: an address as visited (frames in the page itself say `{page}`), a
  body, a cookie, a header, a name, an email, the player id, breadcrumbs, local variables,
  source lines (the app's own source reaches Sentry once per release, in the maps, never in an
  event). `infer_ip` is `never`, and no IP address is sent. An error's message is scrubbed of a
  link's query and fragment, an
  invite's code (`/i/{inviteId}`), email addresses (`{email}`) and runs of eight or more digits
  (`{number}`: phones, documents, addresses); what else a message holds is what the code (or
  Postgres) wrote in it, so a message must never be built from what a person typed. The
  browser's own request to Sentry still carries its user agent and the page's origin, as any
  request does.
- **Ad blockers** drop many browsers' events: the browser's errors are complete only in
  `store_events`.
- **Source maps**: a browser stack points at source once the release has sent its maps.
  - The web build writes the browser's maps hidden (no `sourceMappingURL` in a served script)
    and moves them out of what is deployed as soon as they are written, to `apps/web/.source-maps`
    with a copy of each script and the release (`apps/web/vite/source-maps.ts`). No map is
    served: the output scan (`scripts/prototype-left-out.mjs`, release and previews) fails a
    build that serves a `.map` file or a script that names one.
  - A script a package ships already built (the device store's OPFS worker) is copied as it
    is, not built, so it would keep the package's own `sourceMappingURL`: the build takes the
    comment out of every copied script and style and moves the map it named (beside the
    package's file, or inline) out with the others, so it is sent too.
  - Every pull request builds the web as the release does and runs the scan on it and on the
    maps (`ci.yml`, job `release-build`, beside `check`: about three runner minutes more a run,
    no secret). `pnpm check` builds the prototype on the default preset and does not scan; to
    see it before a pull request, run `NITRO_PRESET=vercel VITE_PROTOTYPE=0 pnpm --filter
    @repo/web build`, then `node scripts/prototype-left-out.mjs apps/web/.vercel/output`.
  - The release sends them after the web build and its scan, before the deploy ("Source maps
    to Sentry", `scripts/source-maps-upload.mjs`): under the release the events carry (the
    commit, read from what the build wrote, never recomputed), to `SENTRY_WEB_PROJECT`, matched
    by path (`~/assets/<file>`, a frame's address without its host). Not by debug id: the
    browser client keeps no `debug_meta`, and debug ids would add a snippet to every script.
    First the maps are checked to hold no module of `@repo/mocks` but `ids.ts` and none of the
    seed's markers (the seed is personal data; the app's own source goes to Sentry whole).
  - The sender is Sentry's CLI, the native binary of `@sentry/cli` 3.8.2 for the runner, fetched
    from the npm registry and refused unless its bytes match the sha512 pinned in the script; no
    package manager runs, so no install script or other package comes along, and nothing of it
    is in the lockfile or the build. To move it: a version at least a week old, and its
    `dist.integrity` (`npm view @sentry/cli-linux-x64@<version> dist.integrity`).
  - **It never fails a release.** Without `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` or
    `SENTRY_WEB_PROJECT` it is skipped with a notice. A failed or slow upload (each call gives up
    after two minutes, the step after six) is a warning, and the release goes on: errors are still
    reported, their browser stacks only stay minified. Its secret is not in the list of what a
    release needs. To send a release's maps by hand: build it, then run the script with the
    three set (the binary for Windows x64 is pinned too).
  - **Previews send none**: their events say `preview` only if a DSN is set for Preview, and a
    pull request's code would hold the token. Their maps stay on the runner.
  - **The API needs none**: its bundle is not minified, so a frame names a readable function
    and a line in `dist/chunks/<module>-<hash>.mjs`; its maps ship inside the function (never
    served), and with them applied a frame names `src/<file>.ts` and the line (seen locally with
    `node --enable-source-maps`). On Vercel the build asks the launcher to apply them
    (`shouldAddSourcemapSupport`, `apps/api/scripts/build.mjs`); that is still to be seen on a
    real event.

## Plugging in a vendor

Each plugs in at one place: a log sink as a Vercel log drain (the lines are JSON with stable
field names); server errors at `observe` in `apps/api/src/observe.ts` (Sentry is there,
`report.ts`; keep `store_events` as the copy that outlives the vendor's plan); browser errors at
`report` in `lib/telemetry/reporter.ts` (Sentry is there); traces at `observe`, `timed` in
`apps/api/src/sql.ts` and the forward (the trace id already comes from `traceparent`); uptime at
`/api/health` (`uptime.yml` today, Sentry's monitor as the alternative: "Uptime"). Session replay masks every input, and never runs on screens with money or minors
without review.

## Signals trial

The one-day trial of AWS AppSync Events (`docs/backend.md`, "Signals"; the checklist is
`docs/design/data-loading.md` section 7). **The owner's to run**: it signs in to AWS, makes
resources and costs cents. Nothing here touches production, its database or Vercel. Everything
lives in `sa-east-1` and is deleted at the end. Run from the repository's root, in one Windows
PowerShell window (the variables live only there).

1. Sign in, and name the bucket after the account:
   - `aws login`
   - `$account = aws sts get-caller-identity --query Account --output text; $bucket = "app-fut-signals-trial-$account"; $issuer = "https://$bucket.s3.sa-east-1.amazonaws.com/signals"`
2. Make the trial's key and issuer files (the private key stays in your home folder, never in the
   repository or a chat):
   `node apps/api/scripts/signals-key.mjs $HOME\app-fut-signals-trial.jwk $issuer $HOME\app-fut-signals-trial-issuer`
3. A bucket that serves those public files and the phone page (the trial's issuer must be HTTPS;
   in production the API itself serves them under `/api/signals`):
   - `aws s3api create-bucket --bucket $bucket --region sa-east-1 --create-bucket-configuration LocationConstraint=sa-east-1`
   - `aws s3api put-public-access-block --bucket $bucket --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=false,RestrictPublicBuckets=false`
   - `(Get-Content apps/api/signals/trial-bucket-policy.json) -replace 'ACCOUNT', $account | Set-Content $HOME\app-fut-signals-trial-policy.json -Encoding ascii`
   - `aws s3api put-bucket-policy --bucket $bucket --policy file://$HOME\app-fut-signals-trial-policy.json`
   - `aws s3 cp $HOME\app-fut-signals-trial-issuer s3://$bucket/signals/ --recursive --content-type application/json`
   - `aws s3 cp apps/api/signals/trial-phone.html s3://$bucket/trial-phone.html --content-type text/html`
   - Check: `curl.exe -s "$issuer/.well-known/openid-configuration"` shows the issuer.
4. The Event API, its namespace and its publishing key, ending in a week:
   `aws cloudformation deploy --region sa-east-1 --stack-name app-fut-signals-trial --template-file apps/api/signals/appsync-events.yaml --parameter-overrides Issuer=$issuer ApiKeyExpires=$([DateTimeOffset]::UtcNow.AddDays(7).ToUnixTimeSeconds())`
   If it fails, `aws cloudformation describe-stack-events --region sa-east-1 --stack-name app-fut-signals-trial` says why: that answers the checklist's "can it be made in Sao Paulo".
5. The variables (the key is read into this window and never printed):
   - `$out = aws cloudformation describe-stacks --region sa-east-1 --stack-name app-fut-signals-trial --query 'Stacks[0].Outputs' | ConvertFrom-Json`
   - `$env:SIGNALS_APPSYNC_HTTP = ($out | Where-Object OutputKey -eq Http).OutputValue; $env:SIGNALS_APPSYNC_REALTIME = ($out | Where-Object OutputKey -eq Realtime).OutputValue`
   - `$apiId = aws appsync list-apis --region sa-east-1 --query "apis[?name=='app-fut-signals'].apiId" --output text`
   - `$env:SIGNALS_APPSYNC_API_KEY = aws appsync list-api-keys --region sa-east-1 --api-id $apiId --query 'apiKeys[0].id' --output text`
   - `$env:SIGNALS_ISSUER = $issuer; $env:SIGNALS_TRIAL_KEY_FILE = "$HOME\app-fut-signals-trial.jwk"; $env:SIGNALS_TRIAL_PAGE = "https://$bucket.s3.sa-east-1.amazonaws.com/trial-phone.html"`
6. The checks, in order (each prints its result; none prints a key):
   - `node apps/api/scripts/signals-trial.mjs claims`: **the first check**. If it says FIRST CHECK
     FAILS (or CANNOT RUN), stop here and say so: the next step is a Lambda authorizer or Azure
     Web PubSub.
   - `node apps/api/scripts/signals-trial.mjs latency`: from this computer, publish to arrival.
   - `node apps/api/scripts/signals-trial.mjs expiry`: four minutes, a token ending at two.
   - `node apps/api/scripts/signals-trial.mjs phone`: open the link it prints on a phone on 4G,
     Wi-Fi off, and read the median and p95 after three minutes. Also put the browser in the
     background for a minute, then back. **Done when**: the median is under one second.
   - The bill a day later (Billing, filter AppSync): whether keep-alives and handler runs count.
7. Paste the printed results (they hold no secret) to the session that wrote the trial.
8. Delete it all: `aws cloudformation delete-stack --region sa-east-1 --stack-name app-fut-signals-trial`,
   `aws s3 rb s3://$bucket --force`, and the files `app-fut-signals-trial*` in your home folder.

Production, later and on the owner's word: a key of its own (`signals-key.mjs`, its content in
Vercel's `SIGNALS_KEY` for the API project), a stack with `Issuer=https://app-fut-beta.vercel.app/api/signals`
(once a release carrying `/api/signals` is out), and the variables of `docs/backend.md`,
"Configuration". Until `SIGNALS` is set, nothing is published.

## Signals: after a release, and going back

**Right after the first release with `SIGNALS=appsync`** (the full reasoning: the coordinator's
note `w26-appsync-first-contact.md`). `/api/health` says nothing about signals. Look at these, in
this order:

1. **The runtime logs of the deployment that ran the row upgrades:** `event = signals.publish`.
   Its upgrades are the first real publishes. `failed: 0` means the key and the host work.
   `AppSync answered 401` or `403` means the key is wrong; `fetch failed` or `TimeoutError` means
   the host is.
2. **The new deployment's runtime logs:** `event = signals.publish`, one line per write that moved
   a subject. Healthy is `level: info`, `failed: 0`, `durationMs` in the low hundreds. Any `warn`
   reads as in step 1.
3. **The issuer, in a browser:** `https://app-fut-beta.vercel.app/api/signals/.well-known/openid-configuration`.
   Its `issuer` must equal, character for character, the stack's `Issuer` parameter
   (CloudFormation, stack `app-fut-signals`, Parameters), and `.../api/signals/jwks` must show
   one key.
4. **One signed-in page, in the browser's developer tools** (Network, WS):
   - a `wss://...appsync-realtime-api.sa-east-1...` connection with `connection_ack`, one
     `subscribe_success` per channel, and `ka` about once a minute;
   - mark a presence on a second device: within about a second the first page shows a `data` frame
     and the change;
   - the page's `/api/v1/changes` asks drop to about one a minute.
   If they stay at one every 1.5 s while the socket is subscribed, the page found it deaf
   (`docs/design/data-loading.md` section 17): its publishes are not arriving, so read steps 1
   and 2.
5. **Not yet:** the `client.data` reports (`deaf` counts the times a page found its socket deaf).
   They start when a page opens the subject store, which no real screen does before piece 9, so
   they are empty after this release. Empty is not a failure.

**Going back to the poll:** delete `SIGNALS` from `app-fut-api`'s Production variables (the other
`SIGNALS_*` may stay), then **redeploy the same build** of the API: a variable reaches only a new
deployment, so there is no way back without a deploy. The web is untouched. `/api/v1/signals`
then answers `vendor: none`. Open pages go back to today's poll at their next connect: a token
renewal (at most 14 minutes), a reload, or coming back on screen. A page whose socket was deaf
already polls fast.

## Limits worth knowing

- A refused command's message is the contract's English text from the handlers; the person saw
  the Portuguese notice for its code.
- A request refused because the database is behind its build (503 `behind`) is on stdout only:
  `store_events` lives in the database that is not ready.
- A preview's database address is passed to its API preview with `vercel deploy --env`, so it
  is kept in that deployment's settings in plain text, readable by anyone on the Vercel team. It
  reaches one Neon branch of sample data, deleted when the pull request closes; a
  branch-scoped Preview variable set by the workflow would keep it secret, at the price of one
  more Vercel API call per push.
- Never run: the release's rollback steps, the migration rehearsal (in a pull request
  or in the release), the release's rehearsal with upgrades and invariants on a Neon copy, the
  two hops (the gate, via's deployment, the way back), the one-at-a-time `pre-release`
  branch and the lookup of the deployment serving an address (both proven only on local
  stand-ins), the copy of production (`copy.yml`: its Neon branch, the deployments' budget,
  tagging and removal, the `--env` settings that turn mail, files and signals off), the page check after a deploy, the export to a bucket, the scheduled
  uptime check, the prototype check on Vercel's build output (run only on a local build) (`docs/backend.md`, "Status", "Never run"). Watch the first pull request with a migration, and the first release
  after these checks were added.
- The client rate limit trusts the client id a browser sends; the global and per-instance caps are
  what stop a flood.
- The per-address limits (sign-in asks) know the visitor's address only from the web app's
  `x-visitor-address`, believed with `FORWARD_SECRET`; without that secret on both sides every
  visitor through the web app shares one limit (`docs/backend.md`, "The caller's address"); the
  gate refuses a release in that state. The named queries the web app asks while rendering a
  page count apart (`pages:`, 300 a minute per caller), so a chat app's crawler keeps getting
  previews.
- Rate limits (`docs/backend.md`, "Rate limits") count in Postgres and let requests through
  when they cannot count: a `limit.failed` line means nothing is limited until it stops. Many
  visitors behind one address share its budgets; members never do. To lift one kind at once,
  set `RATE_LIMIT_<KIND>` higher (or `RATE_LIMITS=off`, which leaves OAuth's and sign-in's
  limits on) on the API project and redeploy.
- A request that never reached the server (offline) has a code in the notice and nothing on the
  server: `find` says so.
- Someone removed from a group can keep hearing that group's signals for up to 15 minutes, by a
  client changed on purpose (the app's own reconnects at once): which subjects moved, never a
  row. Accepted by the owner on 2026-12-13 (`docs/backend.md`, "Signals"): a token cannot be
  revoked at the vendor, and shorter tokens cost more than this exposes.
- Vercel's Hobby plan takes 5,000 uploaded files a day, and a release that meets the limit
  stops at its deploy, after its migrations. The four deploys upload one archive
  (`--archive=tgz`), which counts as one file.

## Sign-in

How it works is in `docs/backend.md`, "Sign-in". **Production today** (the owner, 2026-12-08):
Google only (no Resend variables, so the email form is not drawn; no sending domain bought),
invite only, on `app-fut-beta.vercel.app`. The Google client is in "Testing", so each person
must be listed as a test user until the app is published, which needs a privacy policy page:
`<site>/privacidade`, linked from the home page `<site>/` beside the terms of use at
`<site>/termos` (the consent screen takes both addresses; the two placeholders they share are
filled first).

Every secret below goes into **the API's Vercel project** (Environment Variables, marked
**Sensitive**); none goes into the web project or GitHub. `<site>` is the web app's public
address: people sign in there, and every return address is on it (the web app passes
`/api/auth/*` on to the API). A way without its secrets is neither shown nor accepted.

1. **The auth secret** (set). `AUTH_SECRET`: 32 characters or more, different for Production and
   Preview; changing one signs everyone out of that environment and spends every unused link.
2. **The address** (set). Production: `AUTH_URL` = `<site>` (with `https://`, no trailing slash),
   never the API's own. Preview: unset; `preview.yml` gives each API preview its web preview's.
3. **Email: a Resend account** (not done). Add a sending domain (a subdomain such as
   `mail.<domain>` keeps the main domain's reputation apart), put the DNS records it shows (SPF,
   DKIM; DMARC advised) at the registrar and wait for "Verified". Make an API key with "Sending
   access" only. Production and Preview: `RESEND_API_KEY` and `EMAIL_FROM`
   (`Joga Bonito <entrar@mail.<domain>>`). Never set `RESEND_API_URL` outside a rehearsal.
   Off production Resend mails only the addresses in `EMAIL_TO_ONLY` (Preview: the owner's and
   testers' own), nobody while it is unset: a preview on a copy of production cannot mail a
   real person.
4. **Google: an OAuth client** (in use; console.cloud.google.com).
   - OAuth consent screen: External; app name, support email, the domain under "Authorized
     domains"; scopes `openid`, `email`, `profile` only (no review needed). Publish it ("In
     production"), or only test users can sign in.
   - An OAuth client ID, type "Web application", with these redirect URIs exactly:
     `<site>/api/auth/callback/google`, and for local development the same path on the local
     web address (`http://localhost:3300` with `pnpm local`). Google accepts no wildcards, so
     Google is off on previews unless one preview's address is added by hand.
   - Production: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Without both, no button.
5. **Another provider** (none): any OpenID Connect provider is the five `OIDC_*` variables
   (`.env.example`); redirect URI `<site>/api/auth/callback/<OIDC_ID>`. A second one is one more
   entry in `declaredProviders()` (`apps/api/src/auth.ts`). It only makes new accounts unless
   `OIDC_LINK_DOMAINS` names domains it may join existing ones for: only domains it owns.
6. **Check a new way** on a preview first, then production: `/entrar` shows the ways set; sign
   in, say a name, sign out. The request lines show `signIn` and `provider`, never the address.
7. **Assistants (OAuth for agents)** need nothing more than `AUTH_SECRET` and `AUTH_URL`. A person
   adds a connector with the server address `<site>/api/mcp`, allows it at `<site>/conectar` and
   disconnects it at `<site>/entrar`. Optional: `API_PUBLIC_URL` lets a connector be given the
   API directly. An export carries the grants, never a token, so after an import every connector
   asks again. To cut every agent off at once: `DELETE FROM auth_oauth_access_token; DELETE FROM
   auth_oauth_refresh_token;` (delete `auth_oauth_consent` too to make everyone allow again). A
   real connector has never been tried: when one is, call a tool, disconnect, and see the next
   call refused; request lines show `channel: agent`.
8. **Invite only** (`apps/api/src/invite.ts`; read per request). `SIGN_UP=invite`: an account
   becomes a player only through a claim link, an organizer's or the operator's. `FOUNDERS`: the
   player ids, comma-separated, that may create a group meanwhile (unset: nobody). Production
   runs with both until stage D2 (C22.6; the owner, 2026-12-10). The web app still shows "create
   a group" to everyone; the API refuses it.

Minors: under 12 refused, 12 to 17 sign up as minors and cannot connect an assistant, and a minor
is to become an adult at 18 without anyone acting. That last one is **not built** (a minor's
birth date is not kept). Still the owner's: a sending domain when email sign-in is wanted,
whether Google is offered on previews, accounts for children under 12, another provider.

## Switch-over and what is set up where

Names, never values. The GitHub names were read back on 2026-12-08; the Neon and Vercel
settings are as the switch-over set them down that day, except where a date says otherwise.

- **Neon**: `production` (Free plan: 6 hours of history), `preview` (sample data only, the parent
  of every preview branch), `dev`.
- **Vercel**, two projects, both meant for `gru1` (the builds write it; seen on a preview, not
  read back for production). The API's, `app-fut-api`: no Git link (only the workflows deploy
  it), Root Directory empty (the workflows upload `apps/api/.vercel/output` with
  `--cwd apps/api`, and a Root Directory of `apps/api` might be applied on top: do not "fix"
  it), Vercel Authentication on previews, one Protection Bypass secret; Production has
  `DATABASE_URL` (pooled), `ADMIN_TOKEN`, `FORWARD_SECRET` and the sign-in variables, never
  `SEED_ALLOWED`; Preview has `FORWARD_SECRET`, `AUTH_SECRET`, `RESEND_API_KEY` and
  `EMAIL_FROM` (names read on 2026-12-09; sending an email from a preview was never tried).
  The web's, `app-fut`: Production has `VITE_PROTOTYPE=0`, `VITE_SITE_URL`, `API_URL`,
  `FORWARD_SECRET`; Preview has `FORWARD_SECRET` and `API_BYPASS_SECRET`. Neither sets a
  `VITE_SHOW_*` variable, so the unfinished areas (notification switches, identity
  verification, court bookings; `docs/backend.md`, "Configuration") are hidden in both; to show
  one on previews, add it as `1` to the web project's Preview variables (`vercel pull` hands them
  to the build, as it does `VITE_PROTOTYPE`'s production value) or to `preview.yml`'s build step,
  and build again. The API refuses what such an area would send until its own variable opens it
  (`OPEN_BOOKINGS=1` for bookings, set on the API project's same environment, C24.11): open an
  area on both projects or neither, or its screens are shown and every booking is refused. A
  booking already stored can be cancelled either way, from the venue's delete sheet in any build.
  The web project holds
  no database address, `ADMIN_TOKEN` or `AUTH_SECRET`.
- **GitHub Actions** secrets: `NEON_API_KEY`, `DATABASE_URL_UNPOOLED` (the direct address of
  `production`), `ADMIN_TOKEN`, `PREVIEW_ADMIN_TOKEN`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`,
  `VERCEL_PROJECT_ID`, `VERCEL_API_PROJECT_ID`, `API_BYPASS_SECRET`,
  `VERCEL_AUTOMATION_BYPASS_SECRET`. Variables: `NEON_PROJECT_ID`, `PRODUCTION_URL`,
  `API_PRODUCTION_URL`, `PREVIEW_ALIAS_PREFIX` (`app-fut-pr-`). A release fails, naming it,
  when any of these is unset: `NEON_API_KEY`, `NEON_PROJECT_ID`, `DATABASE_URL_UNPOOLED`,
  `ADMIN_TOKEN`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `VERCEL_API_PROJECT_ID`,
  `API_BYPASS_SECRET`, `VERCEL_AUTOMATION_BYPASS_SECRET`, `PRODUCTION_URL`,
  `API_PRODUCTION_URL`. A pull request's rehearsal and preview still skip with a notice.
- **On Windows**, `vercel link` rewrites `.gitignore` and writes a `VERCEL_OIDC_TOKEN` into
  `.env.local`: undo the first. In Git Bash, `vercel api /v9/...` needs `MSYS_NO_PATHCONV=1`.

Not done yet (`docs/roadmap.md`, "Safety net"):

1. **A bucket for the nightly export** (any S3-compatible one: private, with a lifecycle rule).
   Secrets `EXPORT_ACCESS_KEY_ID`, `EXPORT_SECRET_ACCESS_KEY`; variables `EXPORT_BUCKET` and, for
   anything but S3, `EXPORT_ENDPOINT`. Run "Export" once by hand and download the file.
2. Neon stays on Free for the beta (6 hours of history; Launch keeps up to 7 days).
3. **The uptime check** (`uptime.yml`, "Uptime") needs nothing set beyond `PRODUCTION_URL` and
   `API_PRODUCTION_URL`, and runs once it is on `main`. Optional: Sentry's uptime monitor on
   `<site>/api/health`, set in Sentry's interface. Done 2026-12-11: Sentry uptime monitor "Produção /api/health" in
   `app-fut-api`: GET every 60 s, timeout 10 s, down after 3 failures, response capture off (the
   one monitor the free plan includes). `uptime.yml` stays as the check that does not depend on
   Sentry.
4. **The subject log's daily prune** (`subjects-prune.yml`) uses the export's `API_PRODUCTION_URL`
   and the release's `ADMIN_TOKEN` secret, and does nothing until the owner sets the repository
   variable `SUBJECTS_PRUNE` to `on`, after the subjects migration is in production. Missed
   days cost nothing but a larger next run; `backend.mjs prune` does the same by hand.
5. **Sentry** ("Errors to Sentry"): the web project's Production `VITE_SENTRY_DSN` (the
   `app-fut-web` DSN; then a new build) and the API project's Production `SENTRY_DSN` (the
   `app-fut-api` DSN). Preview only if previews should report too (they say `preview`). In each
   Sentry project, Settings, Security and Privacy: "Prevent Storing of IP Addresses" on, and
   "Data Scrubber" on. Done 2026-12-11: organization `app-fut` (us.sentry.io), projects
   `app-fut-web` (renamed from `app-fut`, same DSN) and `app-fut-api`; at organization level
   "Require Data Scrubber", "Require Using Default Scrubbers" and "Prevent Storing of IP
   Addresses" on, and "Additional Sensitive Fields" `email` and `ip_address`; `user.id` (the
   internal account id) is kept. For readable browser stacks, in GitHub: the secret
   `SENTRY_AUTH_TOKEN`, an **organization token** (Sentry, Settings, Developer Settings,
   Organization Tokens; its only scope is `org:ci`: releases and source maps, nothing else), used
   by no other step; the variables `SENTRY_ORG` (`app-fut`) and `SENTRY_WEB_PROJECT`
   (`app-fut-web`); all three set by the owner on 2026-12-11 (the organization is in the US
   region; an organization token carries its own address, so no `SENTRY_URL` is set). Without
   them a release skips its maps with a notice. Not for previews.
6. **Files in S3** (C23.4; `docs/backend.md`, "Files"). Until this is done, uploads over 4.5 MB
   (videos, large receipts) fail in production as before.
   1. Done 2026-12-11: bucket `app-fut-files` in `sa-east-1`, created with the settings and
      CLI commands in "Bucket settings" and read back. The CORS rule's origins are
      `PRODUCTION_URL` and any custom domain (only `PRODUCTION_URL` today).
   2. Done 2026-12-11: IAM user `app-fut-api-files` with only the inline policy
      `app-fut-files-least` ("IAM policy"). Its access key is created by the owner in the IAM
      console and goes straight into Vercel; it is never written anywhere else.
   3. Done 2026-12-11: in the Vercel project `app-fut-api`, Production only, `FILES_S3_BUCKET`,
      `FILES_S3_REGION` (`sa-east-1`), `FILES_S3_ACCESS_KEY_ID` and `FILES_S3_SECRET_ACCESS_KEY`
      (both Sensitive), read back by name; the user has exactly one active key. Never
      `FILES_S3_ENDPOINT`. A release, or a redeploy of the API, picks them up. If the key leaks:
      deactivate it in IAM, create a new one, replace it in Vercel, then delete the old one.
   4. Upload a photo and a video in the app. The video is the first proof that real S3 enforces
      the signed upload.
   5. Take an export (`backend.mjs export`). Then, from `apps/api` with the operator variables:
      `node scripts/backend.mjs files copy`, then the same with `--apply`, then
      `node scripts/backend.mjs files prune`, then the same with `--apply`. Each line says
      what it did, per file. Reads work throughout.
   Afterwards the nightly export no longer holds files that are in S3. The bucket's versioning
   is their backup. Never unset these variables once files are in S3: those files would
   answer 404.
