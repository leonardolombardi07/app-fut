# Operations

Running production: **the API** (`apps/api`, the only app with a database or a secret) and **the
web app** (`apps/web`), two Vercel projects. The browser only calls the web app, whose server
passes `/api/*`, `/sair` and `/entrar/pronto` on to the API. Why: `docs/backend.md`. Three parts:
the owner's short guide, finding out what happened, and changing production and coming back from
a mistake.

## For the owner: getting in, and letting people in

Production is `https://app-fut-beta.vercel.app`: the real app, on real data. Sign-in is by Google
only, and by invitation only.

### How sign-in works, in one paragraph

Signing in with Google makes an **account**, which sees nothing until it is tied to a **profile**
(a player). The tie is made once, by opening a **claim link** while signed in and answering "Sim,
sou eu". After that, signing in with the same Google account is all it takes, on any device: open
`/entrar`, "Entrar com Google".

### Signing out

- This device: "Sair da conta" (foot of the side menu on a computer, top of "Voce" on a phone), or
  open `/sair`.
- Another device: `/entrar` while signed in lists every device signed in, each with a way to end it.

### Inviting someone (two steps, both needed for now)

1. **Google**: add their Gmail address as a test user: console.cloud.google.com, project "App
   Fut", Google Auth Platform, "Publico-alvo", "Usuarios de teste", "Adicionar usuarios". Without
   it Google refuses them. (Gone once the client is published, `docs/owner-setup.md`, item 12.)
2. **A claim link** for their profile, sent to them (it works once, for 7 days): as an organizer,
   from the player's page in the app; or as the operator ("Operator commands"),
   `node scripts/backend.mjs people` to find their id, then `node scripts/backend.mjs link <playerId>`.

They open the link, sign in with Google, and answer "Sim, sou eu". Signing in without a link shows
"Por enquanto, so com convite": expected. Someone not in the group yet: add them as a player first
(Jogadores, "Adicionar jogador"), or `node scripts/backend.mjs person <first> [last]`, which makes
the profile and prints its claim link.

### If something goes wrong

| What happened | What to do |
| --- | --- |
| A claim link expired or was already used | Make a new one (`link <playerId>`); the old ones stop working |
| Someone claimed with the wrong Google account, or lost theirs | `node scripts/backend.mjs link <playerId> --rebind`: the old account loses the profile and is signed out; send the new link |
| `link` answers "This id was an erased person's" | That Player is never claimed again: an organizer offers it to the person's new account ("Enviar o perfil à pessoa") |
| Google says the app is blocked or "access denied" | Their address is not a test user yet (step 1 above) |
| A blank page right after signing in | Open `https://app-fut-beta.vercel.app/app` |
| You lost access yourself | Operator: `link <your playerId> --rebind`, open the link, sign in |

### Operator commands

They talk to the API with the operator token, kept in your password manager and as
`PRODUCTION_ADMIN_TOKEN` in the repository root's `.env.local` (git-ignored; `vercel env pull` can
overwrite that file). Never paste it in a chat or commit it. In PowerShell, from `apps\api`:

```powershell
$env:APP_URL = 'https://app-fut-api.vercel.app'
$env:ADMIN_TOKEN = (Select-String -Path ..\..\.env.local -Pattern '^PRODUCTION_ADMIN_TOKEN=(.+)$').Matches[0].Groups[1].Value
node scripts/backend.mjs people
node scripts/backend.mjs link <playerId>
```

A link is printed on the web address (`/entrar/vincular#...`) and is sent as printed; a new link
ends the one before.

- **A Pix to the pot that should not count** is reversed as an organizer of its group, never
  edited: `node scripts/backend.mjs simulated` lists every Pix to the pot recorded by its own payer
  (and anyone still marked identity-verified); `node scripts/backend.mjs reverse-pix <entryId> --as
  <organizer playerId>` says what it would do, and with `--apply` does it.
- **Something deleted by mistake** (a pelada, championship, group, venue, venue photo, media note)
  or someone removed from a group comes back on an organizer's request, never from the app:
  `node scripts/backend.mjs restore restoreSession <sessionId> --as <personId of an organizer of
  its group>` (the others: `restoreCompetition`, `restoreGroup`, `restoreVenue`, `restoreMember`
  with the membership id, `restoreVenueMedia`, `restoreMediaNote`). It runs as that person, so
  their rights decide; courts given back stay given back.
- **The token lost, or short** (`admin.tokenShort` in the logs): rotate it as
  `docs/owner-setup.md`, item 14 says.

### Where things are

| Thing | Where |
| --- | --- |
| The app | `https://app-fut-beta.vercel.app` |
| The API (health: `/api/health`) | `https://app-fut-api.vercel.app` |
| Code, workflows, Dependabot | GitHub, a private repository on the Free plan |
| Database | Neon, Free plan, `sa-east-1`, branch `production` (6 hours of history) |
| Hosting | Vercel, Hobby plan, projects `app-fut` (web) and `app-fut-api` (API) |
| Files, the nightly export, signals | AWS, account "App Fut", `sa-east-1` (`docs/owner-setup.md`, items 3, 4 and 13) |
| Errors and the uptime monitor | Sentry, organization `app-fut`, data in the US ("Errors to Sentry") |
| Google sign-in | console.cloud.google.com, project "App Fut", consent screen in "Testing" |
| Sign-in email | Resend, previews only, no sending domain |
| Map tiles, place search | OpenFreeMap, Nominatim: no account |
| Who may sign up and create groups | `SIGN_UP=invite` and `FOUNDERS` on `app-fut-api` ("Sign-in", step 8) |
| Every secret and setting, by name | "Switch-over and what is set up where" |

**Accounts.** Every service is on the owner's personal account (one Google address), with MFA;
that account is how each is recovered. AWS is registered to the owner as a person and moves to a
company when the app launches or charges money; the controller `/privacidade` names is the same
owner. Before moving the services to a project-owned account, read each provider's current rules
for moving a repository, a Vercel project (ids, `*.vercel.app` names, Sensitive variables, bypass
secrets) and a Neon project (connection strings, `NEON_API_KEY`), then replace what changed in
GitHub.

## The short version

| Someone says | Do |
| --- | --- |
| "It showed **Codigo a1b2c3d4**" | `node scripts/backend.mjs find a1b2c3d4` |
| "It failed around 20:10" | `node scripts/backend.mjs events --around 20:10` (then `commands --around 20:10`) |
| "Ana's goal did not save" | `node scripts/backend.mjs events --person Ana --around 20:10` |
| "What did Ana do tonight?" | `node scripts/backend.mjs commands --person Ana --since 19:00` |
| "The app broke on my phone" | `node scripts/backend.mjs events --kind client --around 20:10` |
| "Is it up?" | `node scripts/backend.mjs health` (or `curl https://<site>/api/health`) |
| "The release is bad" | Roll back (below): seconds, and it touches no data |
| "The data is wrong since 20:10" | Restore (below) |

The script runs from `apps/api` with `APP_URL` (or `--url`, the API's address or the web app's)
and `ADMIN_TOKEN` set ("Operator commands"). Times are read and printed in the machine's time zone;
the database and the logs keep UTC. `--around` looks 15 minutes either side (`--window 30` for
more). `--json` gives every field.

## How the pieces join

- **Request id**: made by the browser per API request (`x-request-id`), passed on unchanged by the
  web app, kept by the API (`observe.ts`) and answered back; a page rendered on the web server gets
  one id for the whole render. A failure notice shows its first 8 characters as **Codigo**; `find`
  matches the start of the id.
- **Trace id**: from a W3C `traceparent` when sent, else new.
- **Command id**: made once per command by the client and kept on every retry; `find` lists the
  other tries.
- **Client id**: one per open page (`x-client-id`), joining its requests, reports and change feed.
- **Actor**: the signed-in player's id, never a name; `backend.mjs` asks the server for names.

## What is kept, where, and for how long

| What | Where | Kept |
| --- | --- | --- |
| One line per request to the API, and per call the web app's server makes for a page | The API's stdout (Vercel runtime logs) | Vercel: 1 hour on Hobby, 1 day on Pro, longer with Observability Plus or a log drain |
| Every applied command, with its input, actor, request id and time | `store_commands` | Forever (the audit trail). An erased person's own commands lose what they said about themselves ("Erasures") |
| Every refused command or upload (4xx), server failure (5xx), sign-in step and account change | `store_events` | 30 days |
| Browser errors, web vitals, what each page's subject store counted | `store_events` (`client.*`) | 30 days |
| While `SCOPED_SHADOW=1`: each command's name, status and what the shadow planned differently | `store_events` (`shadow`: no actor, id or input) | 30 days |
| Every applied command id, so a resent command is not applied again | `processed_commands` | Forever |
| What each write did to each subject, for the devices' "since" reads | `subject_changes` | 30 days (`subjects-prune.yml`, daily `backend.mjs prune`); a device away longer reads whole |

Reads that succeed, and reads refused for want of a session, are only on stdout. Old events are
deleted at most once an hour per instance and on every `setup`.

## The request line (stdout)

One JSON line per request, at its end; the fields are in `apps/api/src/observe.ts`, with
`Server-Timing` for the browser. Never in a line: bodies, cookies, tokens, query strings,
connection strings, IP addresses, names or anything a person typed. Lines that are not a request:

| `event` | Means |
| --- | --- |
| `http.unobserved` (`error`) | An error no handler caught (a module that failed to load) |
| `event.notStored` | A durable event could not be written |
| `db.slow` (`warn`) | A statement over 250 ms, lock waits included (first 80 characters, never its parameters) |
| `auth.emailCap` (`warn`) | The hourly or daily total of sign-in emails is reached; an ask sent nothing |
| `oauth.registrations` (`warn`) | The hour's OAuth client registrations passed a multiple of 600; nothing refused: alert, then look at the addresses |
| `oauth.sweep` (`error`) | Clearing spent agent tokens and unused clients failed |
| `limit.failed` (`error`) | The rate limiter could not count and let requests through |
| `limit.config` (`warn`), `limit.sweep` (`warn`) | A `RATE_LIMIT_*` value is malformed (its default is used); clearing old counts failed |
| `store.syncFailed` | The typed tables cannot catch up ("Moving to the typed store") |
| `store.guardTimeout` | An instance's cache held past 15 s by something other than a load, sync or move: a bug |
| `forward.failed`, `ask.unreachable`, `ask.unreadable`, `caller.forwardRefused`, `forward.secretRefused` | The web app and the API do not reach or believe each other ("Health") |
| `signals.publish` | One per write that moved a subject ("Signals: after a release, and going back") |
| `scope.outside` | With `SCOPED_WRITES=1`, a command read outside its declaration and failed with a 500: a bug in that handler's declaration |
| `admin.tokenShort` (`warn`) | `ADMIN_TOKEN` is under 32 characters: rotate it |

## The durable tables

`store_events` (`apps/api/src/schema.ts`): one row per refusal, server failure, browser report,
sign-in step, account change and shadow comparison, never an email or a secret. `events` lists
them; `node scripts/backend.mjs shadow [--days n]` sums the shadow's. The sign-in tables (`auth_*`)
belong to Better Auth: read them, never write them by hand. In the database an email lives only in
`auth_user`; an export holds them too, so it is kept like the database. Tables change only through
the migrations (`apps/api/migrations`, `scripts/migrate.mjs`); `setup` runs once on a new database
after the first migration.

## Health

`GET /api/health` answers the status below with the store's reach, `seq`, `epoch`, the migrations
(`applied`, `expected`, `missing`, `unknown`), pending row upgrades, row shapes, `importing`, the
engine (`engine`, with `behind` and `sync`), `forward` and the build. No secret. Asked through the
web app, `x-web-commit` names the web build too, and `forward` says whether the API believed the
web app's `FORWARD_SECRET`: `vouched`, else `refused` (unset, under 32 characters or different on
one side) or `noAddress`; `direct` when not through the web app.

| `status` | Code | Meaning | Do |
| --- | --- | --- | --- |
| `current` | 200 | The database has exactly the migrations this build expects | Nothing |
| `ahead` | 200 | The database has migrations this build does not know. Normal between "migrate" and "deploy", and after a rollback | Nothing, unless it stays so after a release finished |
| `behind` | 503 | A migration this build expects is missing; the API answers 503 `behind` | Run the migrator |
| `unconfigured` | 503 | `DATABASE_URL` is not set | Set it |
| `unreachable` | 503 | No answer within 3 s; the request line has the reason | Look at Neon's status and the line |

On a 200: `upgrades.pending` names row upgrades not yet run (`pnpm db:upgrade` or the release
runs them). `rows.writable: false` means the store holds rows newer than this build reads: reads
work, every write answers 503 `outdated`; that is a rollback one release too far, so roll forward.
It is also false while `importing` is true ("Export and import") and while the typed tables stay
behind (`engine.sync` says why).

A forward that cannot reach the API, or gets no headers within 15 s (2 min with a body), answers
503 `unavailable` with the request id. With the web app's `API_URL` unset, all of `/api` answers
503 `unavailable`.

`backend.mjs health --expect current --commit <sha> [--web-commit <sha>]` exits 1 unless the
deployment is that build, `current`, nothing pending, writable (and the web build is that one with
`forward` `vouched`). `backend.mjs page --marker <text> [--path <page>]` loads a page as a browser
does first and exits 1 unless it is 200, HTML, holds the text and every own script and style
answers 200.

## Uptime

`.github/workflows/uptime.yml`, every hour at :17 and by hand: `backend.mjs health` on
`API_PRODUCTION_URL` and through `PRODUCTION_URL`, and `backend.mjs page --marker
'data-testid="landing-open"'` on `/`. Anything not 200 fails (`ahead` passes); a failure is tried
once more a minute later. When both fail, GitHub emails **the person who last changed its `cron`
line**. Skipped with a notice while either variable is unset. Beside it, Sentry's uptime monitor
"Producao /api/health" (project `app-fut-api`) asks every hour, and one
failure is an outage (the free plan's one monitor; no page check).

- **Not more often.** GitHub Free gives about 2,000 Actions minutes a month for CI, previews,
  releases and this, and a job may be billed as a whole minute. Hourly is about 720 minutes a
  month; every 15 minutes would be more than all of it, and releases would stop when it ran out.
  Change the `cron` line only with that sum in mind.
- **Sentry's monitor stays hourly while Neon is on Free** (every 60 s until 2026-12-28). Each ask
  through the web app queries the database, and Neon suspends a compute only after 5 idle minutes:
  asked every minute it never slept, the project used 110 of its 100 CU-hours, and Neon suspended
  it on 2026-12-27 at 21:04 UTC: every read failed. Always on at 0.25 CU is about 183 CU-hours a
  month; hourly checks alone are about 15. The price: an outage can go unseen for an hour. On
  Neon's Launch plan it can go back to 60 s. Free also stops at 5 GB of transfer a month
  (4 GB used by 2026-12-28); both limits start again on the 1st, 00:00 UTC. Health then says
  `unreachable`, and the request line "exceeded the quota".
- **An open tab wakes it too**: left untouched, once every 13 minutes, all such tabs together
  (`docs/design/data-loading.md`, section 17, "A page at rest"); in use or on a day being played,
  all the time. Anything new that asks the API on a timer follows the same turns (`pace.ts`).
- **Scheduled runs are late or dropped** when GitHub is busy (hence :17): an outage can go unseen
  for more than an hour.
- **In a public repository** GitHub disables schedules after 60 days without activity; re-enable
  it on the Actions tab.

## Checks

- **On a branch, `pnpm check:branch`** (`scripts/check-branch.mjs`) runs the steps of `pnpm check`
  only for the packages changed since the merge base with `staging` and their dependents, and
  every phase even after one fails. It never passes a change the full check would fail because of
  it; a root file outside `scripts/`, `docs/`, `.github/`, `.claude/` and top-level markdown, or a
  file in no package, sends it to the full check. Any change outside `apps/api` and `scripts/`
  checks the web app, whose build fails on things lint and `tsc` accept.
- **On `staging`, the full `pnpm check`**: the gate before a push.
- **In CI**, a pull request's `check` job and every push to `staging` (`route-tree.yml`) fail when
  the committed `apps/web/src/routeTree.gen.ts` differs from the build's.
- **What only the release meets**: every secret and variable set (`scripts/release-dry.mjs`), the
  inputs of two hops, the commit production reports, `vercel build --prod` with the web project's
  variables, the rehearsal on a Neon copy, Vercel's deployments left for the day. The release
  build and its prototype scan are met first by `scripts/release-build.mjs` and the rehearsal.

Time and memory on the shared VM:

| The branch touches | Time | Peak | `HEAVY_PEAK_MB` |
| --- | --- | --- | --- |
| `docs/`, `.github/`, `.claude/`, top-level markdown only | under 1 s | none | no lock |
| `scripts/` only | seconds | small | 1024 |
| `apps/api` only | about 35 s, with the suite | 1.3 GB | 2048 |
| the web app or any package | 5-6 min | 5.5 GB | 5632 (the default) |
| a root file | the full `pnpm check`, about 6 min cold | 5.1 GB | 5632 |

On the shared machine: `pnpm check:branch --plan` prints what would run and the peak, without
running anything; then run it through the heavy lock (its script and rules are in the
coordinator's notes), e.g. `HEAVY_PEAK_MB=2048 bash <heavy-lock.sh> run "<label>" -- pnpm
check:branch`. The lock admits a second check only when memory covers it; a check that builds the
web app runs alone. Rejected for speed: `eslint --concurrency` (peak 9.7 GB) and ESLint `--cache`
with type-aware rules (a type change does not re-lint dependents).

## The offline worker

A real build (`VITE_PROTOTYPE=0`) writes `/sw.js`, the service worker, and `/app-shell.html`, the
page it answers every `/app` address with (`docs/design/offline-day.md`).

- **Checking a build**: `node scripts/offline-worker-check.mjs <build output>` fails if the worker
  names a file the output lacks, and prints the install and per-day sizes. The build fails past
  its budget (`apps/web/vite/offline-worker.ts`).
- **Trying it**: a production build on its own port, against the real API, in a real Chrome (the
  desktop app's browser pane cannot register a service worker).
- **`pnpm dev` and prototype builds** serve a `/sw.js` that retires itself.
- **The way back is a plain web rollback** (`docs/design/offline-day.md`, "When the server goes
  back"): the worker steps aside when its script is "not found". A device leaves the rolled-back
  release at its next open, or within 5 minutes for a page left open; one with actions to send
  waits until they are sent, at most an hour, then leaves with them kept on the device. The outbox
  is never removed. The target must read this API ("Rolling back").
- **A release reaches a device** at its next open with nothing waiting and no live day held, so a
  device can run the release before for a day (the contract only adds, `docs/backend.md`, "Version
  skew").

## Deploying

A production release is `.github/workflows/release.yml`, started by hand: "Run workflow" on `main`
in GitHub's Actions tab (another branch is refused). A push to `main` releases nothing. Releases
run one at a time, never cancelled (Vercel's own deploy of `main` is off). The API goes first, the
web app after it. Every secret and variable it uses must be set ("Switch-over and what is set up
where"); one that is not fails the release at once, naming it.

1. **Before any write**: lint, build, type-check, `pnpm db:check` (`drizzle-kit check`, and the row
   shape against the commit the API's public address reports: a release may not write a shape the
   build it replaces cannot read). If that address gives no commit this history holds (no answer
   in three tries, or a force push left production on a commit `main` lacks), the release fails:
   make the API's address answer (roll back in Vercel if the API is broken) and run again; after a
   force push, compare by hand (`SHAPE_BASE=<the commit production runs> pnpm db:check` in a clone
   that has it) and release by hand (below). Then, against production's commit: no migration file
   production has may have changed (`scripts/new-migrations.mjs`), Squawk on the new ones, and,
   for a release with a new migration or a changed `upgrades.ts`, the release rehearsed on a
   one-day copy of `production` (`rehearsal/main-<run>`): the migrations, this commit's API on the
   copy with throwaway secrets (`scripts/rehearse-hop.mjs`), its row upgrades and health, and
   `scripts/invariants.mjs` before and after (the ledger's rows and total in centavos, every
   group's members, no row naming a missing Player, no invalid index, no table shrinking). The web
   app is built here with the web project's production variables and checked: `node
   scripts/prototype-left-out.mjs` stops it if what a browser can fetch holds the prototype's mock,
   its seed or a source map (a marker a real build comes to need is replaced in the script, never
   dropped). Any failure stops the release before anything is migrated.
2. **The state before**, if the release carries a migration or changes `upgrades.ts` (or runs two
   hops): a Neon branch `pre-release/<commit>` of `production`, kept 7 days, one at a time
   (`scripts/pre-release.mjs`; Free holds 10 branches). A rerun of the same commit keeps the branch
   its first attempt made, unless that attempt migrated nothing. The run notes which deployment
   answers each address (`scripts/serving.mjs`), for a rollback, and checks that its deployments
   (two, four for two hops) fit in the last 24 hours' 100 (`copy-deployments.mjs budget`).
3. `migrate.mjs` on `production` (the direct connection). A file that fails leaves nothing and
   stops the release, both running apps untouched.
4. **The API**: deployed **without the address** (`--skip-domain`); the old API keeps the address
   and now says `ahead`.
5. `migrate.mjs upgrade`: the new API runs its row upgrades.
6. The new API's health must be `current`, this commit, nothing pending, writable; else the job
   fails, nothing promoted.
7. Promote the API; its public address must say the same within a minute. From here the old web
   app runs on the new API (the version-skew rule below).
8. **The web app**, built and checked in step 1: its source maps go to Sentry (never failing the
   release: "Errors to Sentry"), then it is deployed without the address, `/api/health` through it
   must be this API and carry this web commit (`--web-commit`), and `backend.mjs page` must find
   `data-testid="landing-open"` with every own script and style answering 200. A failure here rolls
   the API back (step 10).
9. Promote the web app; both public addresses must report this release within a minute, and the
   web address must pass the same page check.
10. On a failure after a promotion: the web app is rolled back first, then the API, each by
    promoting the deployment noted in step 2; if none was noted, the step fails naming the command
    to type (`vercel rollback` without a deployment only reports). The database stays migrated
    (migrations only add). Never in two hops (below).

**The version-skew rule** (`docs/backend.md`, "The backend as its own app"): the API of release N
serves the web app of release N-1 between steps 7 and 9, for pages loaded before, and after a web
rollback. So the API only adds, and a web app is never promoted before its API and is rolled back
first.

**A release that changes the database is rehearsed on this machine first**: one that adds a
migration, changes `apps/api/src/upgrades.ts` or changes `rowShape` (`apps/api/src/store.ts`). On
the candidate's commit, before asking the owner for the release, under the heavy lock:

```powershell
.\scripts\rehearse.ps1 -Candidate <sha> -Data "$env:TEMP\app-fut-rehearsal"
```

It runs on PGlite: production's build (the commit the API reports, or `-Production <sha>`) on the
fixture `scripts/rehearse/production-shape.ndjson`, then the candidate with the release's checks,
plus accounts that sign in and write, every game page of a real championship, and production's
build rolled back onto the migrated data. Production's build first writes, through its own
commands, a row of each shape a row upgrade retires (`scripts/rehearse/old-shapes.mjs`), and each
upgrade the candidate runs must leave none (the report's `oldShapes`); an upgrade that found no
row of its kind is printed NOT PROVEN. A release that adds such an upgrade adds its count to
`oldShapes`, to `$shapeUpgrades` in the script and, while production's build can still write that
shape, to `old-shapes.mjs`. "Every check passed" goes with the request for the release. After it ships, `.\scripts\rehearse.ps1 -To prod -Refresh` rewrites the fixture; commit
it. Modes and guards: the header of `scripts/rehearse.ps1`. Rejected: a rehearsal job on every
pull request (Actions minutes; the release's own rehearsal covers it).

`node scripts/release-dry.mjs [--two-hops --via <commit>]` prints every step of the workflow in
that mode, the secrets it would get (named, never read) and its commands; it fails if the file does
not parse, a step uses a secret the first step does not check, or (two hops) the web's way back
lost its place.

**Writing a migration**: change `apps/api/src/schema.ts`, `pnpm db:generate`, read the SQL, and say
in the pull request how it is undone. A migration only adds (expand, then contract); a file never
changes once on `main`; what cannot run in a transaction goes in a file of its own starting with
`-- migrate:no-transaction` (`pnpm --filter @repo/api exec drizzle-kit generate --custom`). If such
a file fails while building an index, Postgres leaves the index invalid and the migrator refuses to
go on, naming it (`pnpm db:status` lists `invalidIndexes`): drop it (`DROP INDEX CONCURRENTLY IF
EXISTS <name>`), fix what made it fail, and run the migrator again. `pnpm db:check` fails a pull
request whose `rowShape.writes` is above the `reads` of the branch it merges into: ship the release
that reads a new field first. A pull request that adds a migration is linted and rehearsed on a
one-day copy of `production` by `ci.yml`; the comment leaves out the error's text, which can quote
a row of production (run the migrator against a branch you may read to see it). The workflows that
hold production's secrets run only from `main`.

**By hand**, from `apps/api`, when the job cannot run: set `DATABASE_URL_UNPOOLED` and run `node
scripts/migrate.mjs status`, then `node scripts/migrate.mjs`; `pnpm build` and `vercel deploy
--prebuilt --prod --skip-domain` with the API project's id; `APP_URL=<API deployment> node
scripts/migrate.mjs upgrade`; `node scripts/backend.mjs health --expect current`; `vercel promote`;
then the web app from the repository root (`vercel build --prod`, `vercel deploy --prebuilt --prod
--skip-domain` with the web project's id, `health --web-commit` through it, `vercel promote`).

### Two hops in one release

For a release whose migrations drop what an earlier commit's row upgrades still read: "Run
workflow" on `main` with **mode** two hops and **via** the full commit to go through first.
Production's build answers with errors until the new API is promoted (never lost or wrong data).
The closed store (`apps/api/scripts/release-window.mjs`: `close`, `reopen`, `finish`, `status`)
keeps the data right. **That script is written for the one two-hop release so far** (production's
last migration and the shapes are constants in it): re-cut it for a new two-hop release first.

1. The run refuses via without two hops, two hops without via, a via that is not a full commit
   between production's and this one, and a commit without `release-window.mjs`.
2. The shape rule is checked per hop (production to via waives only "writes at most what
   production reads"; via to this commit in full); the rehearsal on the copy runs the same
   sequence and compares what may never change.
3. `pre-release/<commit>` is kept, then `close` (a trigger on `auth_user`, then the store's shape
   raised, so production's build answers 503 `outdated` to every write). Hop 1: via's migrations,
   via's API deployed and never promoted, its row upgrades and health `current`. Hop 2: this
   commit as an ordinary release from step 3 above, then `finish`. Via's web app is built before
   anything is migrated and deployed after `finish` without an address (that step never fails the
   run).
4. It never rolls back by itself. On a failure before hop 1 migrated it runs `reopen`; after,
   the store stays closed and it prints the two ways on: forward (fix on `main` and run the two
   hops again; `close` and the migrations are idempotent, `pre-release/<commit>` is kept), or
   back (restore `production` from `pre-release/<commit>`, which is open, then promote the
   deployments the run began with). Never put the builds before back on a database migrated past
   them.
5. On success: look at the app. The run's summary names the web's way back.

Between hop 2's migration and the web app's promotion (minutes) pages may not load; an open tab's
taps that the new API accepts are written.

**The way back after two hops.**
- **The web: via's web app**, deployed and checked against the new API but never promoted:
  `vercel promote <its deployment>` from the run's summary. Never the deployment the run began
  with: it reads what hop 2 removes. If the summary names no checked deployment, the run warned:
  deploy via's web by hand before relying on it.
- **The API: none.** Fix forward, or the owner restores `pre-release/<commit>` (losing the data
  since).

### A copy of production to try

The candidate on a copy of production's data, tried by hand: `.github/workflows/copy.yml`, run by
GitHub with its own secrets, never `preview.yml`'s route.

- **Start**: the label `copy-of-production` on a pull request whose branch is the candidate (a
  draft is enough). A fork's pull request is refused. One copy at a time: a new one replaces it.
- **`.github/copy-env.json`**, required in the pull request: `{"via": "<full commit, or empty for
  one hop>", "about": "<why>"}`.
- **What the copy is**: a Neon branch `copy-<commit>` cut from `production` (expires in 3 days),
  the release's hops run on it with their upgrades, health and invariants; an API preview on it
  with its own `ADMIN_TOKEN` and `AUTH_SECRET` (every copied session is dead), `SIGN_UP=invite`,
  and mail only to `EMAIL_TO_ONLY`; a web app at `<PREVIEW_ALIAS_PREFIX>copy.vercel.app`, never
  promoted, behind Vercel's sign-in wall (public championship pages show real names). Never
  `SIGNALS*`, `FILES_S3_*` (files answer 404 on the copy) or `SEED_ALLOWED`: the run refuses if a
  Preview variable has those names. The address is on the run's page, never in the pull request.
- **Teardown**: remove the label or close the pull request. By hand: `neonctl branches delete
  copy-<commit>`, and `node apps/api/scripts/copy-deployments.mjs remove --tag copy` with the
  Vercel token. Removing the label while a copy is being made can leave its later deployments:
  remove it again once that run ends.
- **Read without running it**: `node scripts/release-dry.mjs --workflow copy --job copy` (and
  `--job teardown`).

**The owner's steps** (no session holds these values):

1. Set once, in GitHub repository secrets: `COPY_ADMIN_TOKEN` (never production's or
   `PREVIEW_ADMIN_TOKEN`), `COPY_AUTH_SECRET`, `COPY_EMAIL_TO_ONLY` (his own addresses,
   comma-separated).
2. In Vercel, both projects' Preview variables hold no `SIGNALS*`, `FILES_S3_*` or `SEED_ALLOWED`,
   and both keep Deployment Protection on for previews.
3. The label on the candidate's pull request. Then sign in to Vercel, open the run's address, and
   sign in to the app with an address of `COPY_EMAIL_TO_ONLY`.
4. To see the app as another player: from `apps/api`, on his own machine, `APP_URL=<the copy's API
   address> ADMIN_TOKEN=<COPY_ADMIN_TOKEN> VERCEL_AUTOMATION_BYPASS_SECRET=<the API project's
   protection bypass> node scripts/backend.mjs link <playerId> --rebind` prints a claim link on the
   copy; open it signed in with his first address (Resend mails no other address without a
   sending domain). A minor's profile is refused.
5. Done: remove the label.

### The release window

The closed store of a two-hop release ("Two hops in one release"; each command is described in
the header of `apps/api/scripts/release-window.mjs`).

## Rolling back

| What | Do | Safe because |
| --- | --- | --- |
| The web app misbehaves | Its project: promote the deployment before (dashboard, `vercel promote <deployment>`, or `vercel rollback <deployment>`; always name the deployment). Right after a two-hop release: via's web app, named in the run's summary, never the deployment the run began with | The version-skew rule: the API serves the web app before |
| The API misbehaves | Roll the web app back first, then the API's project. Right after a two-hop release there is no API to roll back to: fix forward, or the owner restores `pre-release/<commit>` | Migrations only add, so the API before runs on the newer tables and says `ahead`. Hop 2 drops what the APIs before it read |
| The migration failed | Nothing: it left nothing. Fix it in a new commit | One transaction per file |
| The migration applied and was wrong | A new migration forward | - |
| After a rollback, writes answer 503 `outdated` | The release rolled back from had started writing a row shape the one before does not read. Roll forward (promote the newer deployment again), or fix forward | The guard refuses instead of stripping fields |
| The typed store misbehaves | Fix forward, or restore. `backend.mjs move --back` serves from `store_rows` again, but no page of any web build loads there ("Moving to the typed store") | The build keeps `store_rows` current |
| A row upgrade was wrong | A new upgrade forward; if rows were damaged, restore | Upgrades are logged, in the feed |
| A two-hop release failed | Keep the window closed. Forward: fix and run it again. Back: restore from `pre-release/<commit>`, promote the deployments the run began with, then open | The builds before cannot read a store migrated past them |

A rollback never touches the database. Never promote a deployment from before the two-hop release
of 2026-12-14 (it cannot read the store that release left), nor that run's via web app (dedc8211):
like every web build before it, it reads only the whole lists, which the API no longer answers
("The old lists"). After an Instant Rollback Vercel stops auto-assigning the production address
until a deployment is promoted; the release job promotes explicitly. Never roll the API back alone
while the web app of its release is promoted.

## Restoring

For rows that are wrong: a bug wrote them, or someone did what cannot be undone by hand. It moves
the whole store back to a moment and then sends again what should stand. Neon keeps 6 hours of
history on Free and 7 days on Launch: past that, only an export helps.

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
   connection-string before-restore-<date> --pooled` and a `PORT` of its own), and `node
   scripts/backend.mjs export --url http://localhost:<port> --out before.ndjson`. Stop that server.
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

Guards: a replay is refused until step 4 was done (the export of the replaced branch carries its
epoch; the script and the server, `409 sameEpoch`, refuse it); an instance re-reads everything when
the store's last write is not the one it read; a replayed command that asks for another number of
ids than the log has stores nothing (`409 idMismatch`) and the replay stops there. What stays the
operator's care is the browsers: between the restore and step 4 an open page shows the lost
timeline and its next command is judged against the restored store. Hence "at once".

Not brought back, because not commands: people added by the operator, accounts, sessions and claim
links made after the moment (make new claim links), and files uploaded after it (those Postgres
held are in `before.ndjson`, those in S3 stay in the bucket with their rows gone; ask a session's
help to bring them back).

The kept branch becomes the parent of `production` and cannot be deleted while `production` lives,
so every restore uses one of the project's 10 branches for good.

## Erasures

A person asks on `/entrar/apagar` (`docs/design/notes/erasure.md`). At once they are signed out
everywhere and hidden (each group sees their Player unlinked; nobody finds them by their code).
Signing in within 7 days cancels it. On day 8 the daily job erases them:
`.github/workflows/erasures.yml`, `node scripts/backend.mjs erasures run`. All of it is off until
the owner switches it on (`docs/owner-setup.md`, item 15).

What the job does, for each request past its 7 days, then for every erasure in the log:

1. **The command** `erasePerson`, as the person. Their Players stay in each group with the group's
   names, every game and money row, unlinked for good; their profile, photos, availability,
   vouches given, open invitations, pending applications, media tags and uploads no row uses go.
   Organizers see a notice on the roster for 30 days, naming nobody.
2. **The rows:** removed rows of theirs keep only their ids.
3. **The log:** their own profile, code, contact and availability commands keep their shape
   without what they said about themselves (only `store_commands` is touched).
4. **The files:** bytes leave Postgres; in S3 they are tagged `erased` and the bucket's rule
   removes them (`docs/owner-setup.md`, item 15).
5. **Sign-in:** their claim links, sign-in links and any email link waiting go.
6. **The account** last, with its sessions, providers and grants.

Every step is safe to repeat, and each run finishes what an earlier one left (`--through <step>`
stops after one). Before the account goes the job reads the store whole and stops if anything still
names the person. Between the command and the account's deletion nobody can sign in to it.

**A guest forgotten by their group** (`forgetPlayer`, "Esquecer este jogador") is finished by the
same run for 40 days: the commands that added or edited that Player keep only "Jogador N", and the
face's bytes go. A failure there names the player (`failed  player <id>`).

**A red run** names each request it held or step that failed:

- **held, `signedIn`:** the person has a session made after asking, so the sign-in should have
  cancelled the request. Look at `store_events` for that account's sign-in around then; nothing
  is erased until it is understood.
- **held, `cancelFailed`:** they signed in and the cancel failed. The request is theirs to cancel:
  ask them, by the contact they used, whether to go on.
- **failed, `Still theirs: people, players`** after the API was rolled back past this feature: an
  older build let a new account claim a Player that shared the erased person's id. Nothing is
  deleted; the new account is someone else's. Look at that claim in `store_commands` and decide
  with the owner.
- **failed at `sign-in`, `Another account holds this id`:** another account is bound to their id.
  The run deleted nothing of it. Look at that account's claim in `store_events` and decide with the
  owner; it is not theirs to delete.
- **failed:** the step and the error. The next run tries again; a step that keeps failing is a bug
  to fix, and the account stays until it is.

### The operator's door

Every command here runs as the person it concerns and keeps its `--reason` in the command log for
good. A reason says what kind of request came, from which channel, and how it was checked ("email
request, confirmed in the app"; "guardian, document checked"); never a name, an email, a phone or
the proof itself. Nothing here works while erasures are shut (`docs/owner-setup.md`, item 15).

- `backend.mjs erasures`: who is waiting (and when due), and what the daily run is still
  finishing. Ids and times only.
- `backend.mjs erase <personId> --reason "..." [--leave-groups]`: erases now, with no grace; the
  steps after run at once. Refused while they are a group's only organizer, unless
  `--leave-groups`.
- `backend.mjs organizer <groupId> <playerId> --reason "..."`: the person linked to that Player, a
  member of the group, becomes an organizer.
- `backend.mjs forget <playerId> --as <personId> --reason "..."`: forgets a guest as an organizer
  of its group (`--as`), who agreed.

**A request by email.** Never act on the sender's address alone.

1. Reply asking them to sign in and ask in the app (`/entrar/apagar`), with its 7 days to change
   their mind.
2. If they cannot sign in, ask what only the account holder knows (the groups, recent days, a
   balance). Decide; if it holds, `erase` with a reason that says how it was checked.
3. If they are a group's only organizer, ask them to hand it over or delete it. If they will not
   answer, erase with `--leave-groups`: the group keeps its records with no organizer until a
   member asks, by the contact, to take it over (`organizer`).

**A guardian, for a minor with an account.** Ask for proof that they are the guardian (a document
showing them as the parent). Look at it, never keep it, and reply only that it was checked. Ask the
minor's account to confirm if it can be reached; if not, or if it refuses, the guardian's word
stands (LGPD article 14). Then `erase`, with no grace, so the minor's account cannot cancel it.

**A family, for a guest with no account.** The data is the group's record. Forward the request to
the group's organizers, tell the family who they are by role (never by name), and that they may go
to the ANPD if the group refuses. If the group has no organizer, or none acts within the legal
time, `forget` it: `--as` an organizer who agreed, or first make one with `organizer`.

## Export and import

`node scripts/backend.mjs export --out store.ndjson` writes everything, one JSON record per line:
the store's head, every row, the command log, the accounts (each one's email, name, player and
provider account ids; never a token) and every file Postgres holds. Sessions and pending links are
not in it: after an import everyone signs in again and comes back to the same player. The file is
one moment. `.github/workflows/export.yml` takes it nightly (06:20 UTC) to the export bucket
(`docs/owner-setup.md`, item 4). Files in S3 are not in it: the bucket's versioning is their
backup.

`node scripts/backend.mjs import store.ndjson` loads it into an **empty, migrated** store (`seq` 0;
anything else is refused with 409): a new Neon project, another provider's Postgres, a local
PGlite folder. The store gets a new epoch. Moving providers: migrate the new database, deploy an
API against it, import, point the API's address (or the web app's `API_URL`) at it.

While an import runs nothing else writes: every command, upload and operator change answers 503
`importing`, and health shows `importing: true`. **If an import stops half way**, the store stays
marked. Either run the same command with the same file again (it picks up; every piece is safe to
send twice), or give it up with `node scripts/backend.mjs import --abandon`, which removes what was
loaded and lets the store take writes again. A different file is refused until one of the two is
done.

**Erasures outlive an old file.** With `--out`, an export also writes the erasures and forgets it
holds beside it (`store.ndjson.erasures.ndjson`: ids and times only). A file from before someone was
erased would bring them back, so import with the newest list: `import old.ndjson --erasures
<newest .erasures.ndjson, or the newest export itself>`. Every erasure and forget on the list is
applied again once the file is loaded (with no grace, even for a group's only organizer); one
whose person is not in the file is skipped. A forget runs as the organizer who made it and fails,
for you to see, if they do not organize that group in the old file: then `organizer` and `forget`
("The operator's door"). Then run `erasures run` once for the steps after. `erasures reapply
<list>` does the same alone, after an import made without the flag. Erasures must be open on the
store you import into. The list is applied after the import finishes, so the store already takes
writes: **if that step fails, the people on the list are back until it succeeds**: run `erasures
reapply <list>` again at once.

## Moving to the typed store

Production runs on `typed` (a table per resource) and started there. The engine is in
`store_meta.engine`, health (`engine`), `backend.mjs store` and every request line. The build
keeps `store_rows` current on both engines (`docs/backend.md`, "Typed store").

**A store still on `rows`** (an old branch), with `APP_URL` and `ADMIN_TOKEN` set for it: `health
--expect current`, `export --out before-move.ndjson`, `move`, then `verify`, which must say `The
same.`. The move is one transaction under the write lock (writes wait, none refused); a copy that
does not match stores nothing, says why and exits 1: keep the output and stop. After an import into
a store on `typed`, the typed tables catch up at the first request; `verify` then says `The same.`.

**Going back** (`node scripts/backend.mjs move --back`, `Served from store_rows again.`; `move`
again later copies afresh) **does not bring the app back in production.** On `rows` the API refuses
subject reads and the named queries (503), and every web build that reads lists instead is older
than the two-hop release of 2026-12-14 and cannot be served ("The old lists"): after `move --back`
the API still takes writes, but no page loads until `move` again. So `move --back` is refused
within a day of the last subject read (`store_meta.subjects_read_at`: `A page read by subject at
...`); `--web-rolled-back` overrides that and is for a store no web build of today reads. Pages
still open meanwhile keep their taps in the device's outbox until a build that reads by subject
serves again.

**When the typed tables cannot catch up.** Health shows `engine.sync` with `ok: false` and a
message, `writable: false`; requests answer 503 `unavailable` ("The typed tables cannot catch up:
..."); the log has `store.syncFailed`. A row in `store_rows` (written by the previous build, or
imported) that the typed tables refuse; the message names the resource and the row's key.
`store_rows` is current, so nothing is lost:

1. Find the row named in the message (`backend.mjs export` and search for its key, or ask whoever
   wrote it). Usually its parent is gone or a field breaks a check; fix it with a corrective row
   upgrade (a release), never by editing the typed tables.
2. If a release is not quick enough, a restore to before the row ("Restoring"). `move --back`
   (above) keeps writes going but loads no page.
3. Once fixed on `rows`, `node scripts/backend.mjs move`; if the copy still fails it answers `The
   database refused the copy; nothing changed.` with the code and the row: repeat step 1. Then
   `verify`: `The same.`

The point of no return is the first write of a release that stops writing `store_rows`: `move
--back` then answers that there is no going back, and the way back is a restore. Ship that release
only after a week on `typed` with `verify` the same every day.

## Previews

`preview.yml` gives each ready (non-draft) pull request a Neon branch `preview/pr-N` cut from
`preview` (sample data only) and migrated; an **API preview** on it (the preview admin token,
`SEED_ALLOWED=1`, `AUTH_URL` the web preview's address); and a **web preview** built as the release
builds and checked the same way, at the fixed alias `https://<PREVIEW_ALIAS_PREFIX>N.vercel.app`.
Both sit behind Deployment Protection (the web preview passes the API project's bypass,
`API_BYPASS_SECRET`). The branch is deleted when the pull request closes; open previews count
against Neon's 10 branches.

- **Open a preview at its alias**, never the deployment address: the API trusts only `AUTH_URL`.
- **Sign in as the sample organizer**: `APP_URL=<web preview address> node scripts/backend.mjs
  link player-leo` with the preview token prints a claim link; open it and sign in by email.
- **Rebuild `preview`** (sample data changed, or its migrations fell far behind): the workflow
  "Seed the preview database", by hand.
- **Locally the same seed**: the API with `SEED_ALLOWED=1` on an empty migrated database, then
  `node scripts/backend.mjs setup` and `node scripts/backend.mjs seed`.
- **An empty production store**: after the first release migrated it, `APP_URL=<API address> node
  scripts/backend.mjs setup` (which starts it on `typed`), then `import` a file or `person <first>
  [last]` for the first organizer.

**Deployments are counted**: 100 a day for the Vercel account (`api-deployments-free-per-day`). A
release is two, a preview run two; batch merges and release `main` once. When the limit is hit, a
release fails at "Deploy the API", after "Migrate production": production keeps running on a
database perhaps one migration ahead, which is safe; nothing is promoted. Run the release again
when the limit resets (24 hours).

## Errors to Sentry

Organization `app-fut` (data in the US), projects `app-fut-web` and `app-fut-api`. Errors only: no
tracing, replay, logs, profiling or feedback widget. `store_events` stays the copy that outlives the
vendor's plan, and holds the browser errors ad blockers drop. At organization level "Require Data
Scrubber", "Require Using Default Scrubbers" and "Prevent Storing of IP Addresses" are on, with
`email` and `ip_address` as additional sensitive fields.

- **Off unless its DSN is set**: `VITE_SENTRY_DSN` in the web project (build time) and `SENTRY_DSN`
  in the API project, Production only. Without it the web build holds no SDK.
- **What is sent**: in the browser (`lib/telemetry/sentry.ts`) uncaught errors, unhandled rejections
  and what the error boundaries catch, at most 20 a page load, the SDK loaded only after the first
  error; from the API (`apps/api/src/report.ts`) every answer of 500 or more and a failure inside a
  200 (an MCP tool's), never a 4xx, `behind` or `noSignIn`, the same failure on the same route once
  a minute per instance. Tags carry the request id, so `backend.mjs find` gives the line.
- **Of the person, the account's id alone** (`user.id` = `auth_user.id`, random, in no link or
  token); a deleted account leaves its id joined to nothing.
- **Never in an event**: an address as visited, a body, a cookie, a header, a name, an email, the
  player id, breadcrumbs, local variables, source lines, an IP address. Messages are scrubbed of
  query strings, invite codes, emails and runs of eight or more digits; so a message must never be
  built from what a person typed.
- **Source maps**: the web build moves the browser's maps out of what is deployed
  (`apps/web/.source-maps`, `apps/web/vite/source-maps.ts`); the output scan
  (`scripts/prototype-left-out.mjs`) fails a build that serves a map. The release sends them before
  the deploy ("Source maps to Sentry", `scripts/source-maps-upload.mjs`), after checking they hold
  no module of `@repo/mocks` but `ids.ts`, none of `@repo/rules` (the mock's handlers) and none of the
  seed's markers. The sender is
  `@sentry/cli`'s native binary, refused unless it matches the sha512 pinned in the script; to move
  it, take a version at least a week old and its `dist.integrity` (`npm view
  @sentry/cli-linux-x64@<version> dist.integrity`). **It never fails a release**: without
  `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` or `SENTRY_WEB_PROJECT` it is skipped, and a failed upload only
  leaves stacks minified. Previews send none (a pull request's code would hold the token). The API
  needs none: its bundle is not minified and carries its maps. To see the release build before a
  pull request: `NITRO_PRESET=vercel VITE_PROTOTYPE=0 pnpm --filter @repo/web build`, then `node
  scripts/prototype-left-out.mjs apps/web/.vercel/output`.

## Signals: after a release, and going back

Production publishes through AWS AppSync Events (`SIGNALS=appsync`; `docs/backend.md`, "Signals").
`/api/health` says nothing about signals. To check them, in this order:

1. **The runtime logs of the deployment that ran the row upgrades, then the new deployment's:**
   `event = signals.publish`, one line per write that moved a subject. Healthy is `level: info`,
   `failed: 0`, `durationMs` in the low hundreds. `AppSync answered 401` or `403` means the key is
   wrong (or expired: `docs/owner-setup.md`, item 13); `fetch failed` or `TimeoutError` means the
   host is.
2. **The issuer, in a browser:** `https://app-fut-beta.vercel.app/api/signals/.well-known/openid-configuration`.
   Its `issuer` must equal, character for character, the stack's `Issuer` parameter
   (CloudFormation, stack `app-fut-signals`, Parameters), and `.../api/signals/jwks` must show one
   key.
3. **One signed-in page, in the browser's developer tools** (Network, WS):
   - a `wss://...appsync-realtime-api.sa-east-1...` connection with `connection_ack`, one
     `subscribe_success` per channel, and `ka` about once a minute;
   - mark a presence on a second device: within about a second the first page shows a `data`
     frame and the change;
   - the page's `/api/v1/changes` asks drop to about one a minute, and once it is left untouched for
     5 minutes to a few every 13 minutes (not on a day or championship being played). If they stay
     at one every 1.5 s
     while the socket is subscribed, the page found it deaf: its publishes are not arriving, so
     read step 1.

**Going back to the poll:** delete `SIGNALS` from `app-fut-api`'s Production variables (the other
`SIGNALS_*` may stay), then **redeploy the same build** of the API with an ordinary "Release" run (a
variable reaches only a new deployment; Vercel's "Redeploy" refuses prebuilt deployments). The web
is untouched. `/api/v1/signals` then answers `vendor: none`, and open pages go back to the poll at
their next connect (a token renewal, at most 14 minutes; a reload; coming back on screen).

## Limits worth knowing

- A refused command's message in `store_events` is the contract's English text; the person saw the
  Portuguese notice for its code.
- A request refused with 503 `behind` is on stdout only.
- A preview's or a copy's database address and tokens are passed with `vercel deploy --env`, so
  they sit in that deployment's settings, readable by the Vercel team (custom environments need a
  paid plan).
- Never run: among others, the release's rollback steps (`docs/backend.md`, "Never run").
- The client rate limit trusts the client id a browser sends; the global and per-instance caps stop
  a flood. Per-address limits know the visitor only through `x-visitor-address`, believed with
  `FORWARD_SECRET` (the gate refuses a release without it). Pages' named queries count apart
  (`pages:`), so chat crawlers keep getting previews.
- Rate limits (`docs/backend.md`, "Rate limits") let requests through when they cannot count
  (`limit.failed`). To lift one kind at once, set `RATE_LIMIT_<KIND>` higher (or
  `RATE_LIMITS=off`, which leaves OAuth's and sign-in's limits on) on the API project and run a
  release.
- A request that never reached the server (offline) has a code in the notice and nothing on the
  server: `find` says so.
- Someone removed from a group can keep hearing which of its subjects moved (never a row) for up
  to 15 minutes, with a client changed on purpose: accepted (`docs/backend.md`, "Signals").
- Vercel's Hobby plan takes 5,000 uploaded files a day; each deploy uploads one archive
  (`--archive=tgz`).

## The old lists

Whole lists (`GET /api/v1/<resource>` with no `subject`) answer `404` since the release after
2026-12-14; only a web build from before then asked for them. A tab of one left open reads nothing
new and its money commands are refused before anything is written; a reload fixes it. Never roll
the web app back to such a build ("Rolling back").

## Sign-in

How it works: `docs/backend.md`, "Sign-in". **Production**: Google only (no Resend variables, so no
email form), invite only, on `app-fut-beta.vercel.app`; the Google client is in "Testing", so each
person is a test user until it is published (`docs/owner-setup.md`, item 12).

Every secret below goes into **the API's Vercel project**, marked **Sensitive**; none into the web
project or GitHub. `<site>` is the web app's public address, where people sign in. A way without
its secrets is neither shown nor accepted.

1. **The auth secret** (set). `AUTH_SECRET`: 32 characters or more, different for Production and
   Preview; changing one signs everyone out of that environment and spends every unused link.
2. **The address** (set). Production: `AUTH_URL` = `<site>` (with `https://`, no trailing slash),
   never the API's own. Preview: unset; `preview.yml` gives each API preview its web preview's.
3. **Email: a Resend account** (previews only). For production: a sending domain (a subdomain such
   as `mail.<domain>`), its DNS records (SPF, DKIM; DMARC advised) at the registrar until
   "Verified", and an API key with "Sending access" only. `RESEND_API_KEY` and `EMAIL_FROM`
   (`Joga Bonito <entrar@mail.<domain>>`). Never set `RESEND_API_URL` outside a rehearsal. Off
   production Resend mails only the addresses in `EMAIL_TO_ONLY`, nobody while it is unset.
4. **Google: an OAuth client** (in use). Consent screen External, scopes `openid`, `email`,
   `profile` only; redirect URIs exactly `<site>/api/auth/callback/google` and the same path on
   `http://localhost:3300` for `pnpm local` (no wildcards, so no Google on previews).
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`; without both, no button.
5. **Another provider** (none): any OpenID Connect provider is the five `OIDC_*` variables
   (`.env.example`), redirect URI `<site>/api/auth/callback/<OIDC_ID>`; a second is one more entry
   in `declaredProviders()` (`apps/api/src/auth.ts`). It joins existing accounts only for domains
   `OIDC_LINK_DOMAINS` names: only domains it owns.
6. **Check a new way** on a preview first, then production: `/entrar` shows it; sign in, say a
   name, sign out.
7. **Assistants (OAuth for agents)** need only `AUTH_SECRET` and `AUTH_URL`: a connector at
   `<site>/api/mcp`, allowed at `<site>/conectar`, disconnected at `<site>/entrar` (`API_PUBLIC_URL`
   optional). To cut every agent off at once: `DELETE FROM auth_oauth_access_token; DELETE FROM
   auth_oauth_refresh_token;` (and `auth_oauth_consent` to make everyone allow again).
8. **Invite only** (`apps/api/src/invite.ts`; read per request). `SIGN_UP=invite` (or unset): an
   account becomes a player only through a claim link. `FOUNDERS`: the player ids, comma-separated,
   that may create a group (unset: nobody). Production runs with both; the web app still shows
   "create a group" to everyone and the API refuses it.

Minors: age is ignored until the legal consultation (C24.2): anyone signs up, nobody is treated
as a minor (`isMinorOn` answers no).

## Switch-over and what is set up where

Names, never values. A Sensitive value cannot be read back in Vercel, only replaced; a variable
reaches only a new deployment, and ours are prebuilt, so a change takes an ordinary "Release" run
(`docs/owner-setup.md`, item 14).

- **Neon**: `production`, `preview` (sample data only, the parent of every preview branch), `dev`.
  Branches made by the workflows (`pre-release/`, `rehearsal/`, `copy-`, `preview/`) carry an
  expiry or are deleted by them.
- **Vercel**, two projects in `gru1`. The API's, `app-fut-api`: no Git link (only the workflows
  deploy it), Root Directory empty (the workflows upload `apps/api/.vercel/output` with `--cwd
  apps/api`: do not "fix" it), Vercel Authentication on previews, one Protection Bypass secret. Its
  Production has `DATABASE_URL` (pooled), `ADMIN_TOKEN`, `FORWARD_SECRET`, `AUTH_SECRET`,
  `AUTH_URL`, `SIGN_UP`, `FOUNDERS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SENTRY_DSN`, the
  four `FILES_S3_*` and the five signals variables; `SCOPED_SHADOW` and then `SCOPED_WRITES`
  (`docs/release-plan.md`, "Shadow" and "Switch") and `ERASURES` (`docs/owner-setup.md`, item 15)
  when the owner turns them on. Its Preview has `FORWARD_SECRET`, `AUTH_SECRET`, `RESEND_API_KEY`
  and `EMAIL_FROM`. The web's, `app-fut`: Production has `VITE_PROTOTYPE=0`, `VITE_SITE_URL`
  (production's address only: the one host that is indexed), `API_URL`, `FORWARD_SECRET`,
  `VITE_SENTRY_DSN`; Preview has `FORWARD_SECRET` and `API_BYPASS_SECRET`. The web project holds no
  database address, `ADMIN_TOKEN` or `AUTH_SECRET`.
  **Must stay unset**: in the API's Production `SEED_ALLOWED`, `SIMULATED_CHECKS`,
  `FILES_S3_ENDPOINT`, `RESEND_API_URL`, `RATE_LIMITS` and `OPEN_BOOKINGS`; in the web's Production
  every `VITE_SHOW_*`; in either project's Preview any `SIGNALS*`, `FILES_S3_*` or `SEED_ALLOWED`.
  Unfinished areas (`docs/backend.md`, "Configuration") are hidden until a `VITE_SHOW_*` variable
  shows one, and the API refuses their commands until its own variable opens them
  (`OPEN_BOOKINGS=1` for bookings): open an area on both projects or neither. A booking already
  stored can be cancelled either way.
- **GitHub Actions**: the secrets and variables are named in `.env.example` (its last part) and
  checked by each workflow's first step. A release fails, naming it, when one of its own is unset;
  a pull request's rehearsal and preview, the export, the prune and the erasures skip with a
  notice. The owner's switch is the variable `ERASURES` (`docs/owner-setup.md`,
  item 15). `SENTRY_AUTH_TOKEN` is an organization token, scope `org:ci`
  only.
- **AWS**, `sa-east-1`, static keys of two least-privilege IAM users (`docs/owner-setup.md`, items 3
  to 5): the upload bucket, the export bucket, and the AppSync stack `app-fut-signals` (item 13).
  If a key leaks: IAM, the user, Security credentials; deactivate it, create a new one, put it in
  Vercel or GitHub, then delete the old one.
- **Sentry**: "Errors to Sentry" and "Uptime".
- **On Windows**, `vercel link` rewrites `.gitignore` and writes a `VERCEL_OIDC_TOKEN` into
  `.env.local`: undo the first. In Git Bash, `vercel api /v9/...` needs `MSYS_NO_PATHCONV=1`.

**Files in S3** (`docs/backend.md`, "Files"). New uploads go straight to the bucket
(`docs/owner-setup.md`, item 3). Left: the files Postgres still holds. Run "Export" on `main`, then
"Files" (`files.yml`) four times: `copy`, `copy` with `apply`, `prune`, `prune` with `apply`. Go on
only when the run before names no file that differs. Reads work throughout. Afterwards the nightly
export no longer holds files that are in S3: the bucket's versioning is their backup. Never unset
the `FILES_S3_*` variables once files are in S3: those files would answer 404.
