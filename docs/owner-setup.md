# Owner setup: everything only the owner can configure

Written 2026-12-12 and brought in line on 2026-12-14 with the release as it now runs: **one run of
`release.yml` in two hops**, from what production runs to the release candidate, through a `via`
commit (`docs/release-plan.md`; `docs/operations.md`, "Deploying" and "Two hops in one release").
Sources: those two documents, `docs/backend.md`, the workflows `release.yml`, `copy.yml` and
`export.yml`, and the backlog rows C21.15, C22.4, C23.4, C23.5 and C23.8. Nothing here was run by
an agent, except item 15 a. and b. (two S3 lifecycle rules, set and read back on 2026-12-15) and
its c. (read only); no other cloud service was touched to write it. Values are names, regions and addresses read
from the code, never a secret. Account ids are written as `<account id>`.

The earlier plan of 28 releases is now one release. Where an item below says "piece N", it is
that release's section in `docs/release-plan.md`, "What each piece carries": the piece is in the
release, and the item is checked after it.

## At a glance

| # | Item | State | Needed by | Owner's action |
| --- | --- | --- | --- | --- |
| 1 | AWS billing check | done 2026-12-13 | before the release | None; a budget alert is set |
| 2 | AppSync trial resources | confirmed gone 2026-12-13 | before the release | None |
| 3 | S3 upload bucket and its IAM user | done 2026-12-11 | the release (piece 5) | Verify after the release |
| 4 | Export bucket and its IAM user | done 2026-12-10 | the export before the release | The export run is the check |
| 5 | Static keys or a role | keys in use | (decision) | Confirm keys |
| 6 | Sentry | done 2026-12-10 and 11 | the release (pieces 4 and 6) | Verify after the release |
| 7 | Uptime | Sentry monitor done 2026-12-11; `uptime.yml` runs once on `main` | the push of the candidate to `main` | Verify after the release |
| 8 | Neon history retention | Free plan, 6 hours | before the release | Decide: stay or pay |
| 9 | Neon dress-rehearsal branch | replaced by the copy of production | not a step of this release | None |
| 10 | Vercel environment variables | set, read back by name 2026-12-13 | before the release | `SCOPED_SHADOW` with the release |
| 11 | GitHub `SUBJECTS_PRUNE` | unset | after the release | Set to `on` |
| 12 | Google OAuth client, published | in "Testing"; publishing deferred by the owner | before inviting more people (C21.15) | Fill the policy links, publish |
| 13 | Signals in production (AppSync) | stack and variables set 2026-12-13 | on with the release | Look after the release; rotate the key by 2027-12-01 |
| 14 | `ADMIN_TOKEN` rotation | held until after the release | right after the release | Rotate it |
| 15 | Before setting `ERASURES=on` | a. and b. set, c. read 2026-12-15; the claim fix (C27.14) not yet released | after the release that writes row shape 14 (C27.25) and the one that carries the claim fix | Look at the screenshots, decide on `dev`, then the switch |

The release itself, in order, is the next section. Item 8 is the only decision left before it.
Items 3, 4, 6, 7 and 13 are checked during or after it, and items 11 and 14 come after it.

## The release, in order

Each step below is the owner's, one at a time, on his own word; nothing moves to the next step by
itself. No session pushes `main`, starts a workflow on production or reads a production value.
The commits are not written here because they change: the candidate is the frozen branch that
`docs/release-plan.md`, "Where things stand", names, and `via` is the full commit that
"How the release runs" names there.

1. **Look at the candidate on a copy of production.** The label `copy-of-production` on the
   candidate's pull request, with `.github/copy-env.json` naming via (`docs/operations.md`,
   "A copy of production to try", which also lists the three `COPY_*` secrets set once by hand).
   - **What you see:** Actions, "Copy of production", a run of 20 to 40 minutes. Its Summary
     gives the copy's address. Open it signed in to Vercel; a private window must show Vercel's
     sign-in wall, never the app. Look at the screens signed in and signed out, and at via's web
     app, which the run also deploys on the copy.
   - A refusal names its cause in the run's log and changes nothing in production.
2. **Tear the copy down.** Remove the label (or close the pull request).
   - **What you see:** the teardown run deletes the `copy-*` Neon branch, the copy's deployments
     and its address. If it cannot run, the same section of `docs/operations.md` gives the
     commands by hand.
   - **Why before the release:** the release cuts its own one-day rehearsal branch and keeps a
     `pre-release/<commit>` branch, and Neon's free plan holds 10 branches. A copy left up would
     also be torn down later by a merge of its pull request.
3. **Bring the candidate to `main`.** A fast-forward of `main` to the candidate's frozen head,
   on your word, nothing else landing on `main` before step 5.
   - **What you see:** nothing runs. `release.yml` starts only by hand, and Vercel's own deploy of
     `main` is off. Production keeps running what it ran, web and API, untouched.
4. **An export from `main`.** Actions, "Export", Run workflow, branch `main`.
   - **What you see:** a green run, and a new `.ndjson.gz` in the export bucket (item 4). It is
     the copy of production no vendor holds, taken just before the release. Do not go on until it
     passes.
5. **The release.** Actions, "Release", Run workflow: use workflow from `main`, **mode**
   `two-hops`, **via** the full commit (all 40 characters). Before it, the read-only checks of
   `docs/release-plan.md`, "Before the release", that a session can run with you.
   - **What you see:** one run, its steps in the order of "How the release runs": checks, the
     rehearsal of both hops on a one-day copy, `pre-release/<commit>` kept for 7 days, the store
     closed, hop 1, hop 2, both promotions, the window finished, and via's web app deployed
     without an address.
   - **What people see meanwhile** (`docs/release-plan.md`, "What people see meanwhile"): from
     the store's closing, every change answers with an error and nothing is lost; from hop 2's
     migration to the web app's promotion, about 3 minutes (up to 9), no page loads; a tab opened
     before needs a reload.
   - **If it fails before hop 1 migrated,** the run reopens the store and production is as
     before. **After,** the store stays closed and the run prints the two ways on: forward (fix
     and run the two hops again) or your restore of `pre-release/<commit>`.
6. **Look after it.** `docs/release-plan.md`, "After the release": the run's summary names each
   hop's migrations and upgrades and the web's way back; health `current`; the site loads signed
   in and signed out, on a phone and a computer; Sentry shows no new error in the first hour.
   Then the checks of items 3, 6, 7 and 13 below.
7. **The scoped runner's shadow.** Set `SCOPED_SHADOW=1` in the API's production variables and
   redeploy the API (`docs/release-plan.md`, "Shadow"; it can also wait a day).
8. **Rotate `ADMIN_TOKEN`** (item 14), once the release is green and looked at.

**The way back after this release** (`docs/operations.md`, "The way back after two hops"):

- **The web app:** via's web app, which the release deployed but never promoted. The run's
  summary names it; promote that deployment in the web project in Vercel. Never the deployment
  the release began with: it cannot load on the new API. What is wrong on via's web app is the
  poll results only.
- **The API:** none. No API before the candidate reads the store hop 2 leaves. Fix forward, or
  restore `pre-release/<commit>` (kept 7 days; the data written since is lost).
- **The database:** hop 2 drops a column and two tables, so only a restore takes it back.

## 1. AWS: the billing check

**What it is for:** to see what the 2026-12-11 AppSync trial and the two buckets cost, before
anything else is made in the account.

- **State:** done 2026-12-13. December's bill read zero. A monthly cost budget with an email alert
  is set beside the zero-spend one.
- **If you look again:** AWS console, region South America (Sao Paulo) `sa-east-1`. Billing and
  Cost Management, Bills, the current month; then Cost Explorer, grouped by Service, daily.
- **Cost:** reading the bill costs nothing.
- **How you know it worked:** you can name the cost of each service. Report anything unexpected to
  the session coordinating releases.

## 2. AWS: the AppSync trial resources

**What it is for:** nothing should be left running from the one-day signals trial.

- **State:** confirmed gone on 2026-12-13, after the billing check: no trial stack, no trial
  bucket, no trial key file on the owner's computer. The production stack (item 13) was made
  after that.
- **If you look again (all in `sa-east-1`):** CloudFormation, Stacks: no `app-fut-signals-trial`;
  S3: no `app-fut-signals-trial-<account id>`. The stack `app-fut-signals` is production's and
  stays.

## 3. AWS: the S3 upload bucket (files)

**What it is for:** photos, videos and receipts go straight from the browser to S3 in Sao Paulo,
past Vercel's 4.5 MB request cap (C23.4).

- **Needed by:** the release, which carries C23.4 (piece 5). Until then uploads keep their bytes
  in Postgres as today.
- **State:** done 2026-12-11.
  - The bucket `app-fut-files` is in `sa-east-1`: public access blocked, bucket owner enforced,
    SSE-S3, versioning with 30 days of old versions, `pending` objects expire after 1 day, CORS
    PUT from `https://app-fut-beta.vercel.app` only.
  - The IAM user `app-fut-api-files` has only the inline policy `app-fut-files-least`.
  - The four variables are set in Vercel. The settings are in `docs/backend.md`, "Bucket
    settings" and "IAM policy".
- **Values (Vercel, project `app-fut-api`, Production only):**
  - `FILES_S3_BUCKET` = `app-fut-files`
  - `FILES_S3_REGION` = `sa-east-1`
  - `FILES_S3_ACCESS_KEY_ID`, `FILES_S3_SECRET_ACCESS_KEY`: the user's key, both Sensitive.
  - Never `FILES_S3_ENDPOINT`.
- **Only if you add a custom domain later:** add it to the CORS rule's PUT origins.
- **Cost:** S3 storage and requests in `sa-east-1`, billed per GB and per request. At today's
  size (one group) it should be well under a dollar a month (an estimate, not a quote). Item 1's
  bill is the real figure.
- **How you know it worked:** after the release, follow `docs/operations.md`, "Switch-over",
  item 6, steps 4 and 5:
  - Upload a photo and a video in the app. The video is the first proof against real S3.
  - Take an export.
  - Run `files copy`, then `files prune`, each first without and then with `--apply`.
  - Never unset the four variables afterwards: files in S3 would answer 404.

## 4. AWS: the export bucket

**What it is for:** the nightly export (`.github/workflows/export.yml`) keeps a copy of the
database outside Neon (C23.5).

- **Needed by:** the export before the release (step 4 above). It runs `main`'s own
  `export.yml`, and only the candidate's passes `EXPORT_REGION` to S3; production's does not. So
  the first export after the candidate reaches `main` is also this item's check.
- **State:** done 2026-12-10.
  - The bucket `app-fut-exports-<account id>` is in `sa-east-1`: private, SSE-S3, objects expire
    after 28 days (180 until 2026-12-15, item 15 b.).
  - The IAM user `app-fut-export` may only `s3:PutObject` on it.
- **Values (GitHub, repository settings, Actions):**
  - Variables: `EXPORT_BUCKET` (the bucket's name) and `EXPORT_REGION` = `sa-east-1`.
  - Secrets: `EXPORT_ACCESS_KEY_ID` and `EXPORT_SECRET_ACCESS_KEY`.
  - Never `EXPORT_ENDPOINT` (it is for non-AWS stores).
- **Cost:** a few small files a day, deleted after 28 days. Negligible (an estimate).
- **How you know it worked:**
  1. Actions, "Export", Run workflow on `main`: the run is green.
  2. In S3 the bucket holds a new `.ndjson.gz`.
  3. The next night's scheduled run adds another one.

## 5. AWS: static keys or a role

**What it is for:** how the API and the export prove themselves to AWS.

- **Today:** static keys of two IAM users with least policies (`app-fut-api-files`,
  `app-fut-export`).
- **Open since C23.4:** "for the owner to confirm: static keys or an OIDC role".
- **Recommendation: keep the keys.** A role's temporary credentials end within hours, shorter
  than the 2-day read links the API signs (`docs/backend.md`, "Credentials and the read window").
  Moving to a role means shorter read links or a key anyway, and that code is not built.
- **Action:** say yes to the keys, or ask for a role (new work).
- **If a key leaks:** IAM, the user, Security credentials. Deactivate the key, create a new one,
  put it in Vercel or GitHub, then delete the old one.

## 6. Sentry

**What it is for:** errors from the browser and the API are noticed and grouped (C23.8). The
browser's stacks are readable through source maps (C24.18).

- **Needed by:** the release, which carries the Sentry code (piece 4) and, with C24.12 (the
  account id only), the source maps step (piece 6).
- **State:** done 2026-12-10 and 2026-12-11.
  - The organization `app-fut` (US) has the projects `app-fut-web` and `app-fut-api`.
  - At the organization level: "Require Data Scrubber", "Require Using Default Scrubbers" and
    "Prevent Storing of IP Addresses" are on, with `email` and `ip_address` scrubbed.
- **Values:**
  - Vercel, project `app-fut`, Production: `VITE_SENTRY_DSN` = the `app-fut-web` DSN. It is a
    build-time value, so a change needs a new build.
  - Vercel, project `app-fut-api`, Production: `SENTRY_DSN` = the `app-fut-api` DSN.
  - Both are in Sentry, each project's Settings, Client Keys.
  - GitHub: the secret `SENTRY_AUTH_TOKEN` (an organization token, scope `org:ci` only), and the
    variables `SENTRY_ORG` = `app-fut` and `SENTRY_WEB_PROJECT` = `app-fut-web`.
- **Cost:** the free plan. The API sends a failure at most once a minute per instance, and the
  browser sends each error once per page load, at most 20.
- **How you know it worked:**
  - After the release: Sentry shows the new release with no new error in the first hour. To see
    an event arrive, cause a real 5xx only on a preview, never on production.
  - The release's "Source maps to Sentry" step says it uploaded, and a browser stack in Sentry
    names `src/...` files.
  - The step never fails a release. A missing token only skips it with a notice.

## 7. Uptime

**What it is for:** someone hears about it when production is down.

- **Needed by:** the candidate brings `.github/workflows/uptime.yml`. GitHub runs it hourly at
  :17 from the moment it is on `main` (step 3 above), before the release itself.
- **State:**
  - The Sentry uptime monitor "Produção /api/health" in `app-fut-api` was made on 2026-12-11:
    GET every 60 s, 10 s timeout, down after 3 failures. It is the free plan's one monitor.
  - `uptime.yml` needs only the GitHub variables `PRODUCTION_URL` and `API_PRODUCTION_URL`, both
    already set for releases.
- **Expect during the release:** the minutes in which no page loads may make one run fail, or the
  Sentry monitor flag a failure. That is the release, not an outage.
- **Cost:** the Sentry monitor is included in the free plan. `uptime.yml` uses about 720 of the
  roughly 2,000 Actions minutes a month that GitHub Free gives a private repository
  (`docs/operations.md`, "Uptime"). Do not make it run more often.
- **How you know it worked:**
  - After the release: Actions, "Uptime", Run workflow. It is green.
  - Sentry, Alerts, Uptime: the monitor shows up.
  - A failed run emails whoever last changed its `cron` line. Check that this person is you and
    that your GitHub notification settings let the email through.

## 8. Neon: history retention

**What it is for:** how far back production can be restored to any moment (point in time).

- **State:** Neon Free, 6 hours (`docs/operations.md`, "Where things are"). The roadmap's
  2026-12-09 decision is to stay on Free for the beta. On 2026-12-12 the owner approved a longer
  retention as a plan, to be done by hand.
- **Why it matters for this release:** after it, there is no API to roll back to (above). A
  mistake found later is undone from:
  - the release's `pre-release/<commit>` branch, kept 7 days;
  - the export of step 4.

  A restore to a moment needs that moment to be inside the history window. With 6 hours, a
  mistake noticed the next morning can only be undone from those copies, losing what was written
  since.
- **Needed by:** before the release, whose hops migrate and drop parts of the Person and Player
  data.
- **Clicks:** Neon console, the project, Settings. Raise the history retention (Neon also calls
  it the restore window). Free allows at most 6 hours. A longer window needs a paid plan: the
  docs say Launch keeps up to 7 days.
- **Cost:** a paid plan's monthly price plus storage for the kept history. Read both on Neon's
  pricing page before upgrading. This document does not quote them.
- **Choice:**
  - **Stay on Free:** the release leans on the export and the `pre-release` branch. That is the
    documented plan.
  - **Pay for the release week:** 7 days of history, then go back to Free.
- **How you know it worked:** Settings shows the new window. Branches, `production`, Restore
  offers times that far back.

## 9. Neon: the dress-rehearsal branch (not a step of this release)

**What it was for:** the earlier plan's chain of single releases, rehearsed on a Neon branch
made by hand, with `.\scripts\rehearse.ps1 -Copy`.

- **Now:** the two hops are rehearsed on real copies of production by GitHub, with no address in
  anyone's hands:
  - the copy of production (`copy.yml`, step 1 above) runs both hops with their row upgrades,
    health and invariants, then serves the result to look at;
  - the release runs both hops again on its own one-day copy before it touches production.
- **The tool stays** for a single release. `scripts/rehearse.ps1 -Copy` now runs production's
  commit (read from its API) and then the candidate, and it has never run against Neon.
  Before using it, ask a session to walk you through its own
  safety steps (a new branch, its role's password reset, an unpooled address typed into a masked
  prompt; `docs/design/notes/w25-release-rehearsal.md`, "The dress rehearsal").

## 10. Vercel: environment variables

**What it is for:** the release must not stop on a missing setting. The names the code reads are
in `docs/backend.md`, "Configuration". The release also refuses to start if a GitHub secret or
variable it uses is missing, naming it (`docs/operations.md`, "Switch-over and what is set up
where").

Open each project, Settings, Environment Variables, and check by name that each one exists.
Values are not shown here; a Sensitive value cannot be read back, only replaced.

**`app-fut-api`, Production:**

- `DATABASE_URL`, `ADMIN_TOKEN`, `FORWARD_SECRET`
- `AUTH_SECRET`, `AUTH_URL` (= `https://app-fut-beta.vercel.app`)
- `SIGN_UP` (= `invite`), `FOUNDERS`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `SENTRY_DSN`
- `FILES_S3_BUCKET`, `FILES_S3_REGION`, `FILES_S3_ACCESS_KEY_ID`, `FILES_S3_SECRET_ACCESS_KEY`
- `SIGNALS` (= `appsync`), `SIGNALS_KEY`, `SIGNALS_APPSYNC_HTTP`, `SIGNALS_APPSYNC_REALTIME`,
  `SIGNALS_APPSYNC_API_KEY` (item 13)
- `SCOPED_SHADOW` (= `1`), set with the release (step 7 above), not before

**`app-fut-api`, Preview:** `FORWARD_SECRET`, `AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`.

**`app-fut`, Production:** `VITE_PROTOTYPE` (= `0`), `VITE_SITE_URL`, `API_URL`,
`FORWARD_SECRET`, `VITE_SENTRY_DSN`.

**`app-fut`, Preview:** `FORWARD_SECRET`, `API_BYPASS_SECRET`.

**Must stay unset:**

- In Production, on `app-fut-api`: `SEED_ALLOWED`, `SIMULATED_CHECKS`, `FILES_S3_ENDPOINT`,
  `RESEND_API_URL`, `RATE_LIMITS` and `OPEN_BOOKINGS`.
- In Production, on `app-fut`: every `VITE_SHOW_*` variable.
- In Preview, on both projects: any `SIGNALS*`, `FILES_S3_*` or `SEED_ALLOWED`. The copy of
  production refuses to start otherwise, naming them.

**State:** all names read back on 2026-12-13, both projects and both environments, with no
forbidden one present.

**Cost:** none.

**How you know it worked:** every name is present, and after the release `node
scripts/backend.mjs health --expect current` passes (`docs/release-plan.md`, "After the
release").

## 11. GitHub: the subject log's daily prune

**What it is for:** `.github/workflows/subjects-prune.yml` trims the subject log every day.

- **Needed by:** after the release, whose hop 1 makes the subject log's tables (piece 15). Not
  before: the tables do not exist until then.
- **Value:** GitHub repository variable `SUBJECTS_PRUNE` = `on`. It also uses the existing
  `API_PRODUCTION_URL` and `ADMIN_TOKEN`.
- **Cost:** a minute of Actions a day.
- **How you know it worked:** the next "Subjects prune" run is green and does not say "Prune
  skipped". A missed day costs nothing but a larger next run.

## 12. Google: publishing the OAuth client

**What it is for:** anyone can sign in with Google, not only the test users you add by hand.
C21.15 (an invite link that needs an account) waits for this.

- **Needed by:** not by the release. It is needed before inviting people beyond the test users,
  and before C21.15 is built.
- **State:**
  - The client exists in the Google Cloud project "App Fut", consent screen in "Testing".
  - Branding filled on 2026-12-13: the app's name, a support address, the home page, and the
    authorized domain `app-fut-beta.vercel.app`, which Google accepted. The privacy policy and
    terms links were still empty.
  - Publishing deferred by the owner on 2026-12-13.
  - Its redirect URIs are already set and must stay exactly:
    - `https://app-fut-beta.vercel.app/api/auth/callback/google`
    - `http://localhost:3300/api/auth/callback/google`, for `pnpm local`.
  - These come from `$AUTH_URL/api/auth/callback/google` in `apps/api/src/auth.ts`.
  - Google accepts no wildcards, so previews have no Google button.
- **Clicks (console.cloud.google.com, project "App Fut"):**
  1. Branding: privacy policy `https://app-fut-beta.vercel.app/privacidade`, terms
     `https://app-fut-beta.vercel.app/termos`. "Publish app" stays disabled until they are set.
  2. Scopes: none declared is right. Sign-in asks only `openid`, `email` and `profile`, which
     need no review.
  3. Before publishing, open `/privacidade` and `/termos` and check that the contact address is
     the one you want. The legal texts name no person.
  4. Audience: Publish app ("In production").
- **Cost:** free.
- **How you know it worked:** the consent screen says "In production". A Google account that is
  not a test user can sign in at `/entrar` and gets the invite-only answer, since `SIGN_UP=invite`
  still holds.
- **Then:** tell the coordinating session, so C21.15 can be built.

## 13. Signals in production (AppSync Events)

**What it is for:** pages hear a change in under a second instead of polling (C22.4).

- **State:** set up by the owner on 2026-12-13, and on from the release: production's build has
  no signals code, so the variables take effect at the release's API deploy.
  - The stack `app-fut-signals` in `sa-east-1`, from `apps/api/signals/appsync-events.yaml`,
    with `Issuer=https://app-fut-beta.vercel.app/api/signals`. The issuer arrives with the
    release (piece 16).
  - The five variables on `app-fut-api`, Production only (item 10). `SIGNALS_KEY` was made with
    `apps/api/scripts/signals-key.mjs`; its file was deleted after it was set, so the key lives
    only in Vercel.
  - `SIGNALS_APPSYNC_NAMESPACE` stays unset (it defaults to `signals`), and so does
    `SIGNALS_ISSUER` (it defaults to `AUTH_URL` + `/api/signals`).
  - Nothing on the copy of production or on previews: they must never publish on the channels
    real phones listen to. So the copy run does not exercise signals; the release is their first
    real run.
- **Cost:** AppSync Events bills per operation and per connection minute.
- **How you know it worked:** `docs/operations.md`, "Signals: after a release, and going back":
  `signals.publish` lines with `failed: 0`, the issuer's address answering, and a change on one
  phone showing on another within a second.
- **Going back to the poll:** delete `SIGNALS` from the API's Production variables and redeploy
  the same build of the API (the same section). The web is untouched.
- **Reminder: the publishing key expires on 2027-12-01.** Rotate it before then. Put it in your
  calendar, since nothing in the app warns.
  - On that day every publish answers 401 or 403. Writes still work, and pages find the socket
    deaf and poll as before (`docs/design/data-loading.md` section 17). But changes no longer
    arrive within a second, and every write logs a `signals.publish` warning.
  - Only the API uses the key, so rotating it touches no open page. Two paths, both **to verify**
    against AWS before relying on them:
    1. Deploy the stack again with a later `ApiKeyExpires` (at most 365 days from that day).
       **To verify:** that CloudFormation updates the key's expiry in place and keeps the same
       key. If it does, no variable changes.
    2. A second key beside the first: add a second `AWS::AppSync::ApiKey` to the template and
       deploy the stack, put the new key in `SIGNALS_APPSYNC_API_KEY` and redeploy the API, then
       remove the old key and deploy the stack again. **To verify:** that an Event API accepts two
       keys at once.

## 14. Rotating `ADMIN_TOKEN`, after the release

**What it is for:** the operator token opens the whole store. Its length today is not known, so
it is replaced by a long random one.

- **Why after the release, never before or during it:** the release hands GitHub's `ADMIN_TOKEN`
  to the APIs it deploys to run their row upgrades, and those APIs read Vercel's. The two must
  match through the whole run, and the export before it needs the token that production's API
  holds.
- **Steps, in one sitting:**
  1. Make a new random value of at least 32 characters, on your own machine.
  2. Vercel, `app-fut-api`, Production: replace `ADMIN_TOKEN` (Sensitive).
  3. GitHub, repository secrets: replace `ADMIN_TOKEN`. The export, the subject log's prune and
     the next release use it.
  4. Run "Release" from `main` in its ordinary mode, so the API gets a new deployment that reads
     the new value (a variable reaches only a new deployment). Vercel's "Redeploy" button does
     not do it: it refuses prebuilt deployments, which ours are (seen 2026-12-14). With nothing
     new on `main` the run migrates nothing; its "Row upgrades, by the new API" step calls the
     new deployment with GitHub's token, so it passes only when the two values match.
  5. Replace it wherever you keep it for the operator commands (`docs/operations.md`, "Operator
     commands").
- **What you see:** until step 4's run promotes the new API the old token still opens it, and
  after that only the new one does. A mismatch fails the run before anything is promoted. Do it away from 06:20 UTC, the nightly export's hour.
- **How you know it worked:** `node scripts/backend.mjs upgrades` with the new token answers (a
  read that changes nothing; `health` proves nothing here, it needs no token); the next "Export"
  run, started by hand on `main`, is green.

## 15. Before setting `ERASURES=on`

**What it is for:** the page where a person asks to be erased (`/entrar/apagar`, C27.14) promises
three things before they confirm: from the date shown their data is erased; "As cópias de segurança
que guardamos se apagam sozinhas em até 30 dias"; other people's devices drop it when they connect
again. The first is the daily job's. The second is true only with the four settings below, and
says nothing they do not make true. Until all four are done the page offers no button: it says to
write to the contact in the privacy policy.

The same switch opens "Esquecer este jogador" for organizers: a guest's photo and name leave the
log and the files only through the same daily job and the same rule on the bucket.

- **Needed by:** the API's `ERASURES=on` (Vercel, `app-fut-api`, Production), and only after the
  release that writes row shape 14 (C27.25) is in production: C27.14's own release only learns it, and the
  API keeps erasures shut until a build writes it (`docs/backend.md`, rule 2), whatever the
  variable says. Set the API's variable and the GitHub variable
  together, last, after a., b. and c.
- **What counts as a copy here:** the history Neon keeps (6 hours on Free, 7 days on Launch, item
  8), the `pre-release/<commit>` branch a release keeps, the one-day branch it rehearses on, a
  copy of production (3 days), the nightly exports, and the old versions of a photo in the upload
  bucket. Sentry and Vercel keep logs, not copies of the data.

a. **The upload bucket's rule for erased photos** (AWS, S3, `app-fut-files`, Management,
   Lifecycle rules). The API never deletes bytes from S3 (it holds no `s3:DeleteObject`); it tags
   an erased person's photos `erased` = `1`, and this rule removes them.
   - **State:** done 2026-12-15 by a session with the CLI (`put-bucket-lifecycle-configuration`,
     which replaces the whole list: `pending` and `housekeeping` were sent back unchanged and read
     back byte for byte).
   - The rule: name `erased`, filter object tag `erased` = `1`; "Expire current versions" after
     **1** day; "Permanently delete noncurrent versions" **1** day after they become noncurrent.
     Nothing else.
   - **What you see:** the bucket's Lifecycle rules list `pending`, `housekeeping` and `erased`,
     all Enabled.
   - **How you know it worked:** a test file, `objects/zz-lifecycle-test-erased-rule-2026-12-15.txt`
     (plain text, no personal data), was uploaded and tagged on 2026-12-15 at 17:34 UTC. Its
     current version expires from 2026-12-17 and its old version a day after; S3 may lag a day.
     **From 2026-12-20**, this read-only command shows no `Versions` (a `DeleteMarkers` entry may
     stay: no rule removes an expired delete marker, and it holds no bytes):

     ```
     aws s3api list-object-versions --bucket app-fut-files --prefix objects/zz-lifecycle-test-erased-rule-2026-12-15.txt --profile app-fut --region sa-east-1 --query "{Versions:Versions[].VersionId,DeleteMarkers:DeleteMarkers[].VersionId}"
     ```

b. **The export bucket keeps exports 28 days at most** (AWS, S3, `app-fut-exports-<account id>`,
   Management, Lifecycle rules). Item 4 set 180 days; an export holds every person who was there
   that night.
   - **State:** done 2026-12-15 by the same session, read back. The rule `expire-exports` now
     expires current objects after **28** days (30 less the day S3 may lag, and the day the export
     was taken before an erasure); its 7-day abort of incomplete uploads stays. The oldest export
     then was from 2026-12-14, so the change deleted nothing.
   - Versioning was never turned on (Properties, Bucket Versioning: Disabled), so there are no
     old versions to expire. If it is ever turned on, also add "Permanently delete noncurrent
     versions" after 1 day.
   - **How you know it worked:** in a few days, the bucket holds no `.ndjson.gz` older than 28
     days (sort by Last modified).

c. **Neon keeps copies for days, not weeks** (Neon console, the project, Branches).
   - The release's `pre-release/<commit>` branches expire 7 days after the run
     (`apps/api/scripts/pre-release.mjs`), its rehearsal branch after 1 day, a copy of production
     after 3. Never remove an expiry, and never keep a branch of production by hand past 30 days.
   - History retention (item 8) stays at 7 days or less.
   - A restore keeps the replaced state as a branch Neon will not delete: `docs/operations.md`,
     "Restoring", step 10, empties it once the replay is checked.
   - `preview` is not a copy: `seed-preview.yml` empties it and fills it with sample data only.
   - **Read on 2026-12-15:** history 6 hours; `production` without expiry; one
     `pre-release/` branch, expiring 7 days after its run; no `before-restore-` branch; `preview`
     without expiry (sample data, reseeded on 2026-12-08). **`dev` does not comply**: cut from
     `production` on 2026-12-07, kept by hand, no expiry. Production started empty and real people
     came from 2026-12-08, so it should hold none of them, but nobody read it. Delete it in the
     console (or confirm it holds no real person) before 2027-01-06, when it turns 30 days.
   - **How you know it worked:** a week after a release, its `pre-release/` branch is gone from
     the list.

**Before d, you look at it** (decision 73, 2026-12-15). Done on 2026-12-15 on a machine with the
real API on PGlite and sample data only, at 360 and 1280 wide: a sample person asked, the API's
clock was run 8 days ahead and the daily job (`erasures run`) erased them; their games and money
were byte for byte the same, their Person, account and vouch gone, the organizers' notice on the
roster; another sample person cancelled by signing in again. The screenshots are with the
coordinator; d. waits for you to look at them. That look found that an organizer could still make
a claim link for the erased person's Player, and that the account taking it was later deleted by
the daily job; and that the page named the person by their nickname, which goes with them, where
the group keeps their full name. Both are fixed (C27.14) and looked at again the same day: the
erased person's profile has no "Link de vínculo", making one is refused, the job refuses to delete
an account it did not erase, and forgetting a guest leaves "Jogador N". d. waits for a release that
carries the fix. A hosted look on a preview is not needed for d. d. also waits for a.'s test file (from
2026-12-20). It does not wait for the lawyer's answer to 65 E.

d. **The switch itself:** GitHub, repository settings, Actions, Variables: `ERASURES` = `on`;
   Vercel, `app-fut-api`, Production: `ERASURES` = `on`; and Vercel, the web app's project,
   Production: `VITE_SHOW_ERASURES` = `1`. Then a new deployment of both (the "Release" run, item
   14 step 4 says why).
   - It uses the existing `API_PRODUCTION_URL` and `ADMIN_TOKEN`.
   - **Cost:** a minute of Actions a day.
   - **What you see:** `/entrar/apagar`, signed in, shows "Apagar meus dados" with its button.
     An organizer finds "Esquecer este jogador" under "..." on a guest's profile.
     Actions, "Erasures", runs every morning.
   - **How you know it worked:** run "Erasures" by hand on `main`: it is green and says
     `0 erased, 0 finished, 0 held, 0 failed.` A red run names a request held (the person came
     back) or a step that failed: `docs/operations.md`, "Erasures", says what to do.

## Not in this list

- **Resend** (email sign-in): not wanted for production now. It needs a sending domain, which
  needs a domain of your own (`docs/operations.md`, "Sign-in", item 3).
- **Moving the accounts** off the personal account: deferred by the owner on 2026-12-10
  (`docs/accounts.md`).
- **The release's read-only checks** (the baseline SQL, health, what to look at): in
  `docs/release-plan.md`, "Before the release" and "After the release".
- **Real phones for the offline proof (C22.7):** an iPhone with Safari and an Android with
  Chrome, and two Google accounts that are test users while the client is in "Testing". Nothing
  to set up in advance.
