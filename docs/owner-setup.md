# Owner setup: everything only the owner can configure

The cloud settings only the owner can make, what is still to do, and the facts needed to rebuild
or rotate them. Values are names, regions and addresses, never a secret or an account id. Every
setting by name, and where it lives, is in `docs/operations.md`, "Switch-over and what is set up
where".

## At a glance

| # | Item | State | Owner's action |
| --- | --- | --- | --- |
| 3 | S3 upload bucket and its IAM user | set; new uploads go to S3 | Move the files Postgres still holds |
| 4 | Export bucket and its IAM user | set; the nightly export writes to it | None |
| 5 | Static keys or a role | keys in use | Confirm keys |
| 8 | Neon history retention | Free plan, 6 hours | Decide: stay or pay |
| 9 | Neon dress-rehearsal branch | only for `rehearse.ps1 -Copy` | None unless used |
| 11 | GitHub `SUBJECTS_PRUNE` | to confirm | Set to `on` |
| 12 | Google OAuth client, published | in "Testing" | Fill the policy links, publish |
| 13 | Signals in production (AppSync) | on | Rotate the key by 2027-12-01 |
| 14 | `ADMIN_TOKEN` rotation | to confirm | Rotate it to a long random value |
| 15 | Before setting `ERASURES=on` | not started | Four settings, then the switch |
| 16 | Narrower tokens, previews re-seeded | not started | Four short steps, after the release with C29.3 |

## 3. AWS: the S3 upload bucket (files)

**What it is for:** photos, videos and receipts go straight from the browser to S3 in Sao Paulo,
past Vercel's 4.5 MB request cap.

- **Set up:** the bucket `app-fut-files` in `sa-east-1`: public access blocked, bucket owner
  enforced, SSE-S3, versioning with 30 days of old versions, `pending` objects expire after 1
  day, CORS PUT from `https://app-fut-beta.vercel.app` only (add a custom domain there if one
  comes). The IAM user `app-fut-api-files` has only the inline policy `app-fut-files-least`.
  The exact settings are in `docs/backend.md`, "Bucket settings" and "IAM policy".
- **Values (Vercel, project `app-fut-api`, Production only):** `FILES_S3_BUCKET` =
  `app-fut-files`, `FILES_S3_REGION` = `sa-east-1`, and the user's key as
  `FILES_S3_ACCESS_KEY_ID` and `FILES_S3_SECRET_ACCESS_KEY` (both Sensitive; the user has
  exactly one active key, never written anywhere else). Never `FILES_S3_ENDPOINT`.
- **Left:** the files Postgres still holds move with the "Files" workflow (`docs/operations.md`,
  "Files in S3"). Never unset the four variables afterwards: files in S3 would answer 404.

## 4. AWS: the export bucket

**What it is for:** the nightly export (`.github/workflows/export.yml`, 06:20 UTC) keeps a copy
of the database outside Neon.

- **Set up:** the bucket `app-fut-exports-<account id>` in `sa-east-1`: private, SSE-S3,
  objects expire after 180 days. The IAM user `app-fut-export` may only `s3:PutObject` on it.
- **Values (GitHub, repository settings, Actions):** variables `EXPORT_BUCKET` and
  `EXPORT_REGION` = `sa-east-1`; secrets `EXPORT_ACCESS_KEY_ID` and `EXPORT_SECRET_ACCESS_KEY`.
  Never `EXPORT_ENDPOINT` (it is for non-AWS stores).
- **How you know it works:** each night's run is green and the bucket holds a new `.ndjson.gz`.

## 5. AWS: static keys or a role

The API and the export prove themselves to AWS with static keys of two IAM users with least
policies (`app-fut-api-files`, `app-fut-export`). **Recommendation: keep the keys.** A role's
temporary credentials end within hours, shorter than the 2-day read links the API signs
(`docs/backend.md`, "Credentials and the read window"); a role would mean shorter read links or
a key anyway, and that code is not built. **Action:** say yes to the keys, or ask for a role
(new work). If a key leaks: IAM, the user, Security credentials; deactivate the key, create a
new one, put it in Vercel or GitHub, then delete the old one.

## 8. Neon: history retention

**What it is for:** how far back production can be restored to any moment (point in time).

- **State:** Neon Free, 6 hours. A mistake noticed later is undone only from a release's
  `pre-release/<commit>` branch (kept 7 days) or the nightly export, losing what was written
  since.
- **Clicks:** Neon console, the project, Settings: raise the history retention (the restore
  window). Free allows at most 6 hours; Launch keeps up to 7 days. Read the price and the
  storage cost on Neon's pricing page before upgrading.
- **Choice:** stay on Free (the export and the `pre-release` branch are the plan), or pay for
  a longer window around a risky release. Keep it at 7 days or less (item 15).
- **How you know it worked:** Settings shows the new window; Branches, `production`, Restore
  offers times that far back.

## 9. Neon: the dress-rehearsal branch

Releases are rehearsed on copies of production by GitHub (the release's own one-day copy, and
`copy.yml`), with no address in anyone's hands. `.\scripts\rehearse.ps1 -Copy` is the local tool
for a single release on a Neon branch the owner makes by hand; it runs production's commit (read
from its API) and then the candidate, and has never run against Neon. Its safety steps:

1. A new branch of `production`, named `rehearsal/<something>`, made by hand in the Neon
   console.
2. Reset that branch's role password before using it: on the Free plan a child branch inherits
   its parent's role passwords, so the copy's address would otherwise carry production's.
3. Production's endpoint is recorded first, in a reviewed commit, in
   `scripts/rehearse/production.json` (the script refuses while it is empty, and refuses that
   endpoint).
4. In a new PowerShell window, set `$env:REHEARSAL_DATABASE_URL` to the branch's direct (not
   pooled) address, typed at a masked prompt, never pasted into a chat or a file; then
   `.\scripts\rehearse.ps1 -Copy -Branch rehearsal/<something> -Endpoint ep-...` (the copy's
   endpoint, read in Neon's console). The script's header lists every refusal.
5. Delete the branch when done.

## 11. GitHub: the subject log's daily prune

`.github/workflows/subjects-prune.yml` trims the subject log every day, once the GitHub
repository variable `SUBJECTS_PRUNE` = `on` (it also uses `API_PRODUCTION_URL` and
`ADMIN_TOKEN`). **To confirm** that it is set: the "Subjects prune" runs are green and do not
say "Prune skipped". A missed day costs nothing but a larger next run.

## 12. Google: publishing the OAuth client

**What it is for:** anyone can sign in with Google, not only the test users added by hand.
Invite links that need an account (C21.15) wait for this.

- **State:** the client is in the Google Cloud project "App Fut", consent screen in "Testing".
  Branding has the app's name, a support address, the home page and the authorized domain
  `app-fut-beta.vercel.app`; the privacy policy and terms links are still empty. Its redirect
  URIs must stay exactly `https://app-fut-beta.vercel.app/api/auth/callback/google` and
  `http://localhost:3300/api/auth/callback/google` (for `pnpm local`), from
  `$AUTH_URL/api/auth/callback/google` in `apps/api/src/auth.ts`. Google accepts no wildcards,
  so previews have no Google button.
- **Clicks (console.cloud.google.com, project "App Fut"):**
  1. Branding: privacy policy `https://app-fut-beta.vercel.app/privacidade`, terms
     `https://app-fut-beta.vercel.app/termos`. "Publish app" stays disabled until they are set.
  2. Scopes: none declared is right. Sign-in asks only `openid`, `email` and `profile`, which
     need no review.
  3. Before publishing, open `/privacidade` and `/termos` and check that the contact address is
     the one you want. The legal texts name no person.
  4. Audience: Publish app ("In production").
- **How you know it worked:** the consent screen says "In production". A Google account that is
  not a test user can sign in at `/entrar` and gets the invite-only answer, since `SIGN_UP=invite`
  still holds. Then tell the coordinating session, so C21.15 can be built.

## 13. Signals in production (AppSync Events)

**What it is for:** pages hear a change in under a second instead of polling.

- **Set up:** the stack `app-fut-signals` in `sa-east-1`, from
  `apps/api/signals/appsync-events.yaml`, with `Issuer=https://app-fut-beta.vercel.app/api/signals`.
  The five variables on `app-fut-api`, Production only (`docs/operations.md`, "Switch-over and
  what is set up where"). `SIGNALS_KEY` was made with `apps/api/scripts/signals-key.mjs` and
  lives only in Vercel. `SIGNALS_APPSYNC_NAMESPACE` stays unset (it defaults to `signals`), and
  so does `SIGNALS_ISSUER` (it defaults to `AUTH_URL` + `/api/signals`). Nothing on the copy of
  production or on previews: they must never publish on the channels real phones listen to.
- **Checking it, and going back to the poll:** `docs/operations.md`, "Signals: after a release,
  and going back".
- **Cost:** AppSync Events bills per operation and per connection minute.
- **The publishing key expires on 2027-12-01.** Rotate it before then; nothing in the app warns.
  - On that day every publish answers 401 or 403. Writes still work, and pages find the socket
    deaf and poll as before (`docs/design/data-loading.md` section 17). But changes no longer
    arrive within a second, and every write logs a `signals.publish` warning.
  - Only the API uses the key, so rotating it touches no open page. Two paths, both **to verify**
    against AWS before relying on them:
    1. Deploy the stack again with a later `ApiKeyExpires` (at most 365 days from that day).
       **To verify:** that CloudFormation updates the key's expiry in place and keeps the same
       key. If it does, no variable changes.
    2. A second key beside the first: add a second `AWS::AppSync::ApiKey` to the template and
       deploy the stack, put the new key in `SIGNALS_APPSYNC_API_KEY` and run an ordinary
       "Release" (item 14, step 4), then remove the old key and deploy the stack again.
       **To verify:** that an Event API accepts two keys at once.

## 14. Rotating `ADMIN_TOKEN`

**What it is for:** the operator token opens the whole store, so it is a long random value,
replaced if it may have leaked. **To confirm** whether it was already replaced by a long one.

- **Never during a release:** the release hands GitHub's `ADMIN_TOKEN` to the APIs it deploys
  to run their row upgrades, and those APIs read Vercel's. The two must match through the whole
  run.
- **Steps, in one sitting:**
  1. Make a new random value of at least 32 characters, on your own machine.
  2. Vercel, `app-fut-api`, Production: replace `ADMIN_TOKEN` (Sensitive).
  3. GitHub, repository secrets: replace `ADMIN_TOKEN`. The export, the subject log's prune and
     the next release use it.
  4. Run "Release" from `main` in its ordinary mode, so the API gets a new deployment that reads
     the new value (a variable reaches only a new deployment). Vercel's "Redeploy" button does
     not do it: it refuses prebuilt deployments, which ours are. With nothing new on `main` the
     run migrates nothing; its "Row upgrades, by the new API" step calls the new deployment with
     GitHub's token, so it passes only when the two values match.
  5. Replace it wherever you keep it for the operator commands (`docs/operations.md`, "Operator
     commands").
- **What you see:** until step 4's run promotes the new API the old token still opens it, and
  after that only the new one does. A mismatch fails the run before anything is promoted. Do it
  away from 06:20 UTC, the nightly export's hour.
- **How you know it worked:** `node scripts/backend.mjs upgrades` with the new token answers (a
  read that changes nothing; `health` needs no token, so it proves nothing here); the next
  "Export" run, started by hand on `main`, is green.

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
   Lifecycle rules, Create lifecycle rule). The API never deletes bytes from S3 (it holds no
   `s3:DeleteObject`); it tags an erased person's photos `erased` = `1`, and this rule removes them.
   - Name `erased`. Scope: limit with a filter, object tag `erased` with value `1`.
   - Actions: "Expire current versions of objects" after **1** day; "Permanently delete
     noncurrent versions of objects" **1** day after they become noncurrent. Nothing else.
   - The rule from item 3 (`pending` after 1 day, old versions after 30 days) stays as it is.
   - **What you see:** the bucket's Lifecycle rules list `erased`, Enabled, beside the existing
     one.
   - **How you know it worked:** upload any small file to `objects/` by hand, add the tag `erased`
     = `1` to it (Properties, Tags), and turn on "Show versions". Within four days both the file
     and its versions are gone (S3 runs lifecycle once a day and may lag a day).

b. **The export bucket keeps exports 28 days at most** (AWS, S3, `app-fut-exports-<account id>`,
   Management, Lifecycle rules). Item 4 set 180 days; an export holds every person who was there
   that night.
   - Edit the rule: "Expire current versions of objects" after **28** days (30 less the day S3
     may lag, and the day the export was taken before an erasure).
   - Versioning stays off (Properties, Bucket Versioning: Disabled). If it was ever on, also
     "Permanently delete noncurrent versions" after 1 day.
   - **What you see:** the rule says 28 days; Properties shows versioning Disabled.
   - **How you know it worked:** in a few days, the bucket holds no `.ndjson.gz` older than 28
     days (sort by Last modified).

c. **Neon keeps copies for days, not weeks** (Neon console, the project, Branches).
   - The release's `pre-release/<commit>` branches expire 7 days after the run
     (`apps/api/scripts/pre-release.mjs`), its rehearsal branch after 1 day, a copy of production
     after 3. Never remove an expiry, and never keep a branch of production by hand past 30 days.
   - History retention (item 8) stays at 7 days or less.
   - A restore keeps the replaced state as a branch Neon will not delete: `docs/operations.md`,
     "Restoring", step 10, empties it once the replay is checked.
   - **What you see:** every branch but `production` and the restore's kept ones shows an
     expiry date at most 7 days away.
   - **How you know it worked:** a week after a release, its `pre-release/` branch is gone from
     the list.

**Before d, you look at it on staging first** (decision 73, 2026-12-15). On staging, with sample
data only, ask for an erasure as a sample person, let the grace pass (or have an erasure run early
by the operator), and look at day 8: the person gone, their games and money still the group's, the
organizers' notice. d. waits for that look, for a., b. and c. done, and for a.'s tagged-file test to
pass with the old versions gone too. It does not wait for the lawyer's answer to 65 E.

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

## 16. Narrower tokens, previews re-seeded (C29.3)

**What it is for:** a leaked token reaches as little as possible. GitHub Environments would keep
production's secrets to `main`, but GitHub Free has them only on public repositories.

1. **Vercel**, Account Settings, Tokens: give `VERCEL_TOKEN` an expiration (90 days) and delete
   unused tokens. A Vercel token cannot be limited to previews.
2. **Neon**: if the project is in an organization, an organization API key scoped to `app-fut`
   for `NEON_API_KEY`, instead of a personal key.
3. **After the release**: Actions, "Seed preview", Run workflow on `main`, so previews hold the
   invented people.
4. **If the API's logs show `admin.tokenShort`**: rotate `ADMIN_TOKEN` (item 14).

## Not in this list

- **Resend** (email sign-in): not wanted for production now. It needs a sending domain, which
  needs a domain of your own (`docs/operations.md`, "Sign-in", item 3).
- **Moving the accounts** off the personal account: deferred (`docs/operations.md`, "Where
  things are").
- **Real phones for the offline proof (C22.7):** an iPhone with Safari and an Android with
  Chrome, and two Google accounts that are test users while the client is in "Testing". Nothing
  to set up in advance.
