# Owner setup: everything only the owner can configure

One sitting, before release day. Written 2026-12-12 from `docs/operations.md`, `docs/backend.md`,
`docs/release-plan.md`, the backlog rows C21.15, C22.4, C23.4, C23.5 and C23.8, and the owner's
decisions of 2026-12-12 (19, 20 and 22). Nothing here was run by an agent: no cloud service was
touched to write it. Values are names, regions and addresses read from the code, never a secret.
Account ids are written as `<account id>`.

Release numbers are those of `docs/release-plan.md`, "The releases, in order".

## At a glance

| # | Item | State on 2026-12-12 | Needed by | Owner's action |
| --- | --- | --- | --- | --- |
| 1 | AWS billing check | open | before release day | Read the bill; add a budget alert |
| 2 | AppSync trial resources | backlog says deleted 2026-12-11 | after item 1 | Confirm nothing is left |
| 3 | S3 upload bucket and its IAM user | done 2026-12-11 | release 5 | Verify after release 5 |
| 4 | Export bucket and its IAM user | done 2026-12-10 | release 4 | Verify after release 4 |
| 5 | Static keys or a role | keys in use | (decision) | Confirm keys |
| 6 | Sentry | done 2026-12-10 and 11 | releases 4 and 6 | Verify after each |
| 7 | Uptime | Sentry monitor done 2026-12-11; `uptime.yml` waits for release 5 | release 5 | Verify after release 5 |
| 8 | Neon history retention | Free plan, 6 hours | before release 7 | Decide: stay or pay |
| 9 | Neon branch for the dress rehearsal | not made; its tooling is not built | before release 1 | Give the word, then make it |
| 10 | Vercel environment variables | all release-day ones set | release 1 | Read them back by name |
| 11 | GitHub `SUBJECTS_PRUNE` | unset | after release 15 | Set to `on` |
| 12 | Google OAuth client, published | in "Testing" | before inviting more people (C21.15) | Fill the consent screen, publish |
| 13 | Signals in production (AppSync) | not built for production | no release yet | Nothing yet |

Items 1, 2, 8 and 9 are the ones left to do before release day. Items 3 to 7 and 10 are done and
only need a look after the release that turns them on. Items 11 to 13 come later.

## 1. AWS: the billing check

**What it is for:** to see what the 2026-12-11 AppSync trial and the two buckets cost, before
anything else is made in the account.

- **Needed by:** before release day (decision 19: the trial's resources are confirmed gone only
  after this).
- **Clicks:** AWS console, region menu set to South America (Sao Paulo) `sa-east-1`. Then
  Billing and Cost Management, Bills, the current month: open AppSync, S3 and CloudFormation.
  Then Cost Explorer, grouped by Service, daily, from 2026-12-10.
- **Also worth doing once:** Billing and Cost Management, Budgets, Create budget, a monthly
  cost budget with an email alert at a small amount you choose. Read AWS's price for budgets on
  that page before saving it.
- **Cost:** reading the bill costs nothing.
- **How you know it worked:** you can name the cost of each service. AppSync should be cents or
  zero. Report anything unexpected to the session coordinating releases.

## 2. AWS: the AppSync trial resources

**What it is for:** nothing should be left running from the one-day signals trial.

- **Needed by:** right after item 1.
- **State:** backlog row C22.4 says "Trial resources deleted" on 2026-12-11. Decision 19 asks
  that you confirm it after the billing check.
- **Clicks (all in `sa-east-1`):**
  1. CloudFormation, Stacks: no stack named `app-fut-signals-trial`. If there is one: Delete.
  2. AppSync: no API named `app-fut-signals`.
  3. S3: no bucket named `app-fut-signals-trial-<account id>`. If there is one: Empty, then
     Delete.
  4. On your computer, in your home folder: no files named `app-fut-signals-trial*` (the trial's
     private key). Delete them if present.
- **Cost:** none to delete. What is left running is billed per use.
- **How you know it worked:** all four lists are empty. The production version is item 13, made
  from code later (decision 19).

## 3. AWS: the S3 upload bucket (files)

**What it is for:** photos, videos and receipts go straight from the browser to S3 in Sao Paulo,
past Vercel's 4.5 MB request cap (C23.4).

- **Needed by:** release 5 (`f2281164`, which carries C23.4). Until then uploads keep their bytes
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
- **How you know it worked:** after release 5, follow `docs/operations.md`, "Switch-over", item
  6, steps 4 and 5:
  - Upload a photo and a video in the app. The video is the first proof against real S3.
  - Take an export.
  - Run `files copy`, then `files prune`, each first without and then with `--apply`.
  - Never unset the four variables afterwards: files in S3 would answer 404.

## 4. AWS: the export bucket

**What it is for:** the nightly export (`.github/workflows/export.yml`) keeps a copy of the
database outside Neon (C23.5).

- **Needed by:** release 4 (`34a8ac39`) is the first release whose `export.yml` reads
  `EXPORT_REGION`. Before it, the workflow on `main` passes no region to S3. Decision 20: it rides
  the first releases of release day.
- **State:** done 2026-12-10.
  - The bucket `app-fut-exports-<account id>` is in `sa-east-1`: private, SSE-S3, objects expire
    after 180 days.
  - The IAM user `app-fut-export` may only `s3:PutObject` on it.
- **Values (GitHub, repository settings, Actions):**
  - Variables: `EXPORT_BUCKET` (the bucket's name) and `EXPORT_REGION` = `sa-east-1`.
  - Secrets: `EXPORT_ACCESS_KEY_ID` and `EXPORT_SECRET_ACCESS_KEY`.
  - Never `EXPORT_ENDPOINT` (it is for non-AWS stores).
- **Cost:** a few small files a day, deleted after 180 days. Negligible (an estimate).
- **How you know it worked:**
  1. After release 4: Actions, "Export", Run workflow on `main`. The run is green.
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

- **Needed by:**
  - Release 4 (`34a8ac39`) carries the Sentry code.
  - Release 6 (`b05445ef`) carries C24.12 (the account id only) and the source maps step.
  - Decision 20: Sentry rides the first releases of release day.
- **State:** done 2026-12-10 and 2026-12-11.
  - The organization `app-fut` (US) has the projects `app-fut-web` and `app-fut-api`.
  - At the organization level: "Require Data Scrubber", "Require Using Default Scrubbers" and
    "Prevent Storing of IP Addresses" are on, with `email` and `ip_address` scrubbed.
- **Values:**
  - Vercel, project `app-fut`, Production: `VITE_SENTRY_DSN` = the `app-fut-web` DSN. It is a
    build-time value, so a change needs a new build.
  - Vercel, project `app-fut-api`, Production: `SENTRY_DSN` = the `app-fut-api` DSN.
  - A DSN is not a secret. Both are in Sentry, each project's Settings, Client Keys.
  - GitHub: the secret `SENTRY_AUTH_TOKEN` (an organization token, scope `org:ci` only), and the
    variables `SENTRY_ORG` = `app-fut` and `SENTRY_WEB_PROJECT` = `app-fut-web`.
- **Cost:** the free plan. The API sends a failure at most once a minute per instance, and the
  browser sends each error once per page load, at most 20.
- **How you know it worked:**
  - After release 4: Sentry shows the new release with no new error in the first hour. To see
    an event arrive, cause a real 5xx only on a preview, never on production.
  - After release 6: the release's "Source maps to Sentry" step says it uploaded, and a browser
    stack in Sentry names `src/...` files.
  - The step never fails a release. A missing token only skips it with a notice.

## 7. Uptime

**What it is for:** someone hears about it when production is down.

- **Needed by:** release 5 (`f2281164`) brings `.github/workflows/uptime.yml`. GitHub runs it
  hourly at :17, but only once it is on `main`.
- **State:**
  - The Sentry uptime monitor "Produção /api/health" in `app-fut-api` was made on 2026-12-11:
    GET every 60 s, 10 s timeout, down after 3 failures. It is the free plan's one monitor.
  - `uptime.yml` needs only the GitHub variables `PRODUCTION_URL` and `API_PRODUCTION_URL`, both
    already set for releases.
- **Cost:** the Sentry monitor is included in the free plan. `uptime.yml` uses about 720 of the
  roughly 2,000 Actions minutes a month that GitHub Free gives a private repository
  (`docs/operations.md`, "Uptime"). Do not make it run more often.
- **How you know it worked:**
  - After release 5: Actions, "Uptime", Run workflow. It is green.
  - Sentry, Alerts, Uptime: the monitor shows up.
  - A failed run emails whoever last changed its `cron` line. Check that this person is you and
    that your GitHub notification settings let the email through.

## 8. Neon: history retention

**What it is for:** how far back production can be restored to any moment (point in time).

- **State:** Neon Free, 6 hours (`docs/operations.md`, "Where things are"). The roadmap's
  2026-12-09 decision is to stay on Free for the beta. On 2026-12-12 the owner approved a longer
  retention as a plan, to be done by hand.
- **Why it matters on release day:** the releases that rewrite rows (`docs/release-plan.md`) can
  be undone from:
  - their `pre-release/<commit>` branch, kept 7 days;
  - the export.

  A restore to a moment needs that moment to be inside the history window. With 6 hours, a
  mistake noticed the next morning can only be undone from those copies.
- **Needed by:** before release 7, the first release with SQL migrations on the Person and
  Player data. Earlier is better.
- **Clicks:** Neon console, the project, Settings. Raise the history retention (Neon also calls
  it the restore window). Free allows at most 6 hours. A longer window needs a paid plan: the
  docs say Launch keeps up to 7 days.
- **Cost:** a paid plan's monthly price plus storage for the kept history. Read both on Neon's
  pricing page before upgrading. This document does not quote them.
- **Choice:**
  - **Stay on Free:** release day leans on the export and the `pre-release` branches. That is
    the documented plan.
  - **Pay for release week:** 7 days of history, then go back to Free.
- **How you know it worked:** Settings shows the new window. Branches, `production`, Restore
  offers times that far back.

## 9. Neon: the dress-rehearsal branch

**What it is for:** decision 1, a rehearsal on a real copy of production before release day.
`scripts/rehearse.ps1` today rehearses only on local PGlite copies of production's shape.

- **Needed by:** before release 1.
- **State:**
  - Approved as a plan. It needs the owner's word and the owner's hand.
  - **Not built:** no script runs the release chain against a Neon branch, so the variable it
    would read and its exact steps cannot be given yet.
  - `release.yml` already makes its own one-day `rehearsal/main-<run>` branch for each release
    that carries migrations. That one is automatic and separate from this.
- **What you will do, once the tooling exists:**
  1. Neon console, Branches, New branch. Parent: `production`, from the current point in time.
     Name it `rehearsal/dress-<date>`.
  2. Copy its unpooled connection string into your own terminal only, never into a chat or a
     file in the repository.
  3. Run the rehearsal command its session documents.
  4. Delete the branch when done.
- **Cost:** branches are included in the Free plan up to its branch limit. Compute time while
  the rehearsal runs counts against the plan's monthly compute hours. Delete the branch to stop
  both.
- **How you know it worked:** the rehearsal prints the same "health current" and counts per
  release as `docs/design/notes/w25-release-rehearsal.md`, on real rows.

## 10. Vercel: environment variables

**What it is for:** release day must not stop on a missing setting. These are the names the code
reads (`docs/backend.md`, "Configuration"). Every name the API and web code read is listed
there.

Open each project, Settings, Environment Variables, and check by name that each one exists.
Values are not shown here.

**`app-fut-api`, Production:**

- `DATABASE_URL`, `ADMIN_TOKEN`, `FORWARD_SECRET`
- `AUTH_SECRET`, `AUTH_URL` (= `https://app-fut-beta.vercel.app`)
- `SIGN_UP` (= `invite`), `FOUNDERS`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `SENTRY_DSN`
- `FILES_S3_BUCKET`, `FILES_S3_REGION`, `FILES_S3_ACCESS_KEY_ID`, `FILES_S3_SECRET_ACCESS_KEY`

**`app-fut-api`, Preview:** `FORWARD_SECRET`, `AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`.

**`app-fut`, Production:** `VITE_PROTOTYPE` (= `0`), `VITE_SITE_URL`, `API_URL`,
`FORWARD_SECRET`, `VITE_SENTRY_DSN`.

**`app-fut`, Preview:** `FORWARD_SECRET`, `API_BYPASS_SECRET`.

**Must stay unset in Production:**

- On `app-fut-api`: `SEED_ALLOWED`, `SIMULATED_CHECKS`, `FILES_S3_ENDPOINT`, `RESEND_API_URL`,
  `SIGNALS` (until item 13) and `OPEN_BOOKINGS`.
- On `app-fut`: every `VITE_SHOW_*` variable.

**Release-day additions:** none. No release up to 18 reads a variable that is not already in the
lists above.

**Cost:** none.

**How you know it worked:** every name is present, and after release 1 `node scripts/backend.mjs
health --expect current` passes (`docs/release-plan.md`, "After").

## 11. GitHub: the subject log's daily prune

**What it is for:** `.github/workflows/subjects-prune.yml` trims the subject log every day.

- **Needed by:** after release 15 (`58389ef4`), the release that brings the `subjects` migration
  and this workflow. Not before: the table does not exist until then.
- **Value:** GitHub repository variable `SUBJECTS_PRUNE` = `on`. It also uses the existing
  `API_PRODUCTION_URL` and `ADMIN_TOKEN`.
- **Cost:** a minute of Actions a day.
- **How you know it worked:** the next "Subjects prune" run is green and does not say "Prune
  skipped". A missed day costs nothing but a larger next run.

## 12. Google: publishing the OAuth client

**What it is for:** anyone can sign in with Google, not only the test users you add by hand.
C21.15 (an invite link that needs an account) waits for this (decision 22).

- **Needed by:** not by a release. It is needed before inviting people beyond the test users,
  and before C21.15 is built.
- **State:**
  - The client exists in the Google Cloud project "App Fut", consent screen in "Testing".
  - Its redirect URIs are already set and must stay exactly:
    - `https://app-fut-beta.vercel.app/api/auth/callback/google`
    - `http://localhost:3300/api/auth/callback/google`, for `pnpm local`.
  - These come from `$AUTH_URL/api/auth/callback/google` in `apps/api/src/auth.ts`.
  - Google accepts no wildcards, so previews have no Google button.
- **Clicks (console.cloud.google.com, project "App Fut", OAuth consent screen):**
  1. User type External. Scopes `openid`, `email` and `profile` only, which need no review.
  2. Home page `https://app-fut-beta.vercel.app/`, privacy policy
     `https://app-fut-beta.vercel.app/privacidade`, terms `https://app-fut-beta.vercel.app/termos`.
  3. Authorized domains: Google may refuse `vercel.app`, a domain shared by everyone on Vercel.
     A domain of your own is the safe way; it is not bought yet.
  4. Before publishing, open `/privacidade` and `/termos` and check that the contact email and
     the controller's name are the ones you want.
  5. Publishing status: Publish app ("In production").
- **Cost:** free.
- **How you know it worked:** the consent screen says "In production". A Google account that is
  not a test user can sign in at `/entrar` and gets the invite-only answer, since `SIGN_UP=invite`
  still holds.
- **Then:** tell the coordinating session, so C21.15 can be built.

## 13. Signals in production (AppSync Events)

**What it is for:** pages hear a change in under a second instead of polling (C22.4).

- **State:**
  - The API's side is on `staging` and is off while `SIGNALS` is unset. The trial passed on
    2026-12-11, with a median of about 0.2 s on 4G.
  - The `/api/signals` issuer the vendor checks arrives with release 16.
  - **Not built for production:** decision 19 says the AppSync resources are recreated as code.
    How that code runs (a workflow, or a command you run) and how the publishing key, which
    lasts at most 365 days, is rotated are not built. So the steps cannot be written yet.
- **What it will need, from `docs/backend.md`, "Configuration":**
  - On `app-fut-api` Production: `SIGNALS` = `appsync`, `SIGNALS_KEY` (made with
    `apps/api/scripts/signals-key.mjs`, a secret), `SIGNALS_APPSYNC_HTTP`,
    `SIGNALS_APPSYNC_REALTIME` and `SIGNALS_APPSYNC_API_KEY` (a secret).
  - `SIGNALS_APPSYNC_NAMESPACE` stays unset (it defaults to `signals`), and so does
    `SIGNALS_ISSUER` (it defaults to `AUTH_URL` + `/api/signals`).
  - The stack is `apps/api/signals/appsync-events.yaml` with
    `Issuer=https://app-fut-beta.vercel.app/api/signals`, in `sa-east-1`.
- **Cost:** AppSync Events bills per operation and per connection minute. Item 1's bill for the
  trial day is the first real figure.
- **How you know it worked:** once built, a change on one phone shows on another within a second.
  Request lines show `signals.publish` with no failures.

## Not in this list

- **Resend** (email sign-in): not wanted for production now. It needs a sending domain, which
  needs a domain of your own (`docs/operations.md`, "Sign-in", item 3).
- **Moving the accounts** off the personal account: deferred by the owner on 2026-12-10
  (`docs/accounts.md`).
- **Per-release steps** (the export before, the read-only SQL, the health checks): in
  `docs/release-plan.md`, "The same for every release".
