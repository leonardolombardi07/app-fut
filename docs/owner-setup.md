# Owner setup: everything only the owner can configure

The cloud settings only the owner can make, what is still to do, and the facts needed to rebuild
or rotate them. Names, regions and addresses only, never a secret or an account id. Every setting
by name: `docs/operations.md`, "Switch-over and what is set up where".

## At a glance

| # | Item | State | Owner's action |
| --- | --- | --- | --- |
| 3 | S3 upload bucket | set; new uploads go to S3 | Move the files Postgres still holds |
| 4 | Export bucket | set; the nightly export writes to it | None |
| 5 | Static keys or a role | keys in use | Confirm keys |
| 8 | Neon history retention | Free plan, 6 hours | Decide: stay or pay |
| 9 | Neon dress-rehearsal branch | only for `rehearse.ps1 -Copy` | None unless used |
| 11 | GitHub `SUBJECTS_PRUNE` | to confirm | Set to `on` |
| 12 | Google OAuth client, published | in "Testing" | Fill the policy links, publish |
| 13 | Signals (AppSync) | on | Rotate the key by 2027-12-01 |
| 14 | `ADMIN_TOKEN` rotation | to confirm | Rotate it to a long random value |
| 15 | Before setting `ERASURES=on` | a. and b. set | Check a., settle `dev`, look at the screenshots, then the switch |
| 16 | Narrower tokens, previews re-seeded | not started | Four short steps |

## 3. AWS: the S3 upload bucket (files)

Photos, videos and receipts go from the browser straight to S3, past Vercel's 4.5 MB cap.

- **Set up:** bucket `app-fut-files` in `sa-east-1`, IAM user `app-fut-api-files` with only the
  inline policy `app-fut-files-least`. The exact settings: `docs/backend.md`, "Bucket settings"
  and "IAM policy". CORS allows PUT from `https://app-fut-beta.vercel.app` only: add a custom
  domain there if one comes.
- **Values (Vercel, `app-fut-api`, Production only):** `FILES_S3_BUCKET`, `FILES_S3_REGION`,
  `FILES_S3_ACCESS_KEY_ID`, `FILES_S3_SECRET_ACCESS_KEY` (both keys Sensitive; the user has exactly
  one active key, written nowhere else). Never `FILES_S3_ENDPOINT`.
- **Left:** the files Postgres still holds move with the "Files" workflow (`docs/operations.md`,
  "Files in S3"). Never unset the four variables afterwards: files in S3 would answer 404.

## 4. AWS: the export bucket

The nightly export (`.github/workflows/export.yml`, 06:20 UTC) keeps a copy of the database
outside Neon.

- **Set up:** bucket `app-fut-exports-<account id>` in `sa-east-1`: private, SSE-S3, objects expire
  after 28 days (item 15 b.). The IAM user `app-fut-export` may only `s3:PutObject` on it.
- **Values (GitHub, Actions):** variables `EXPORT_BUCKET`, `EXPORT_REGION` = `sa-east-1`; secrets
  `EXPORT_ACCESS_KEY_ID`, `EXPORT_SECRET_ACCESS_KEY`. Never `EXPORT_ENDPOINT` (non-AWS stores only).
- **How you know it works:** each night's run is green and the bucket holds a new `.ndjson.gz`.

## 5. AWS: static keys or a role

The API and the export use static keys of two least-privilege IAM users. **Recommendation: keep
the keys**: a role's credentials end within hours, shorter than the 2-day read links the API signs
(`docs/backend.md`, "Credentials and the read window"). **Action:** say yes to the keys, or ask for
a role (new work). If a key leaks: IAM, the user, Security credentials; deactivate the key, create
a new one, put it in Vercel or GitHub, then delete the old one.

## 8. Neon: history retention

How far back production can be restored to any moment.

- **State:** Free, 6 hours. A mistake noticed later is undone only from a release's
  `pre-release/<commit>` branch (kept 7 days) or the nightly export, losing what was written since.
- **To change:** Neon console, the project, Settings, history retention. Free allows at most 6
  hours, Launch up to 7 days; read the price first. Keep it at 7 days or less (item 15).
- **How you know it worked:** Branches, `production`, Restore offers times that far back.

## 9. Neon: the dress-rehearsal branch

`.\scripts\rehearse.ps1 -Copy` rehearses one release on a Neon branch the owner makes by hand (the
release and `copy.yml` make their own copies). It has never run against Neon. Its safety steps:

1. A new branch of `production`, named `rehearsal/<something>`, made by hand in the Neon console.
2. Reset that branch's role password before using it: on Free a child branch inherits its
   parent's role passwords, so the copy's address would otherwise carry production's.
3. Production's endpoint is recorded first, in a reviewed commit, in
   `scripts/rehearse/production.json` (the script refuses while it is empty, and refuses that
   endpoint).
4. In a new PowerShell window, set `$env:REHEARSAL_DATABASE_URL` to the branch's direct (not
   pooled) address, typed at a masked prompt, never pasted into a chat or a file; then
   `.\scripts\rehearse.ps1 -Copy -Branch rehearsal/<something> -Endpoint ep-...` (the copy's
   endpoint, from Neon's console). The script's header lists every refusal.
5. Delete the branch when done.

## 11. GitHub: the subject log's daily prune

`.github/workflows/subjects-prune.yml` runs once the repository variable `SUBJECTS_PRUNE` = `on`
(it also uses `API_PRODUCTION_URL` and `ADMIN_TOKEN`). **To confirm:** the "Subjects prune" runs
are green and do not say "Prune skipped".

## 12. Google: publishing the OAuth client

Lets anyone sign in with Google, not only test users added by hand. Invite links that need an
account (C21.15) wait for this.

- **State:** project "App Fut", consent screen in "Testing"; the privacy policy and terms links are
  empty. The redirect URIs must stay exactly
  `https://app-fut-beta.vercel.app/api/auth/callback/google` and
  `http://localhost:3300/api/auth/callback/google`.
- **Steps (console.cloud.google.com, project "App Fut"):**
  1. Branding: privacy policy `https://app-fut-beta.vercel.app/privacidade`, terms
     `https://app-fut-beta.vercel.app/termos` ("Publish app" stays disabled until they are set).
  2. Scopes: none declared (sign-in asks only `openid`, `email`, `profile`, which need no review).
  3. Open `/privacidade` and `/termos` and check the contact address.
  4. Audience: Publish app ("In production").
- **How you know it worked:** the consent screen says "In production"; a Google account that is
  not a test user signs in at `/entrar` and gets the invite-only answer. Then tell the
  coordinating session, so C21.15 can be built.

## 13. Signals in production (AppSync Events)

- **Set up:** stack `app-fut-signals` in `sa-east-1` from `apps/api/signals/appsync-events.yaml`,
  `Issuer=https://app-fut-beta.vercel.app/api/signals`; the five signals variables on
  `app-fut-api`, Production only. `SIGNALS_KEY` (made with `apps/api/scripts/signals-key.mjs`)
  lives only in Vercel. Never on the copy of production or previews: they would publish on the
  channels real phones listen to.
- **Checking it, and going back to the poll:** `docs/operations.md`, "Signals: after a release,
  and going back".
- **The publishing key expires on 2027-12-01.** Nothing in the app warns. On that day every
  publish answers 401 or 403: writes still work and pages fall back to polling, but changes no
  longer arrive within a second and every write logs a `signals.publish` warning. Only the API
  uses the key. Two ways to rotate, both **to verify** against AWS first:
  1. Deploy the stack again with a later `ApiKeyExpires` (at most 365 days ahead). To verify:
     CloudFormation updates the expiry in place and keeps the same key; then no variable changes.
  2. A second `AWS::AppSync::ApiKey` in the template, deploy the stack, put the new key in
     `SIGNALS_APPSYNC_API_KEY` and run an ordinary "Release" (item 14, step 4), then remove the
     old key and deploy the stack again. To verify: an Event API accepts two keys at once.

## 14. Rotating `ADMIN_TOKEN`

The operator token opens the whole store: a long random value, replaced if it may have leaked.
**To confirm** whether it was already replaced by a long one.

- **Never during a release:** the release hands GitHub's `ADMIN_TOKEN` to the APIs it deploys,
  which read Vercel's. The two must match through the whole run. Do it away from 06:20 UTC, the
  nightly export's hour.
- **Steps, in one sitting:**
  1. Make a new random value of at least 32 characters, on your own machine.
  2. Vercel, `app-fut-api`, Production: replace `ADMIN_TOKEN` (Sensitive).
  3. GitHub, repository secrets: replace `ADMIN_TOKEN`.
  4. Run "Release" from `main` in its ordinary mode, so the API gets a new deployment that reads
     the new value. Vercel's "Redeploy" refuses prebuilt deployments, which ours are. With nothing
     new on `main` it migrates nothing; its "Row upgrades, by the new API" step passes only when
     the two values match, and a mismatch fails the run before anything is promoted.
  5. Replace it wherever you keep it for the operator commands (`docs/operations.md`, "Operator
     commands").
- **How you know it worked:** `node scripts/backend.mjs upgrades` with the new token answers
  (`health` needs no token, so it proves nothing); the next "Export" run, started by hand on
  `main`, is green.

## 15. Before setting `ERASURES=on`

`/entrar/apagar` promises that backups go "em até 30 dias"; the settings below make that true.
The same switch opens "Esquecer este jogador" for organizers. Copies that count: Neon's history
(item 8), `pre-release/` and rehearsal branches, a copy of production, the nightly exports, old
versions of a photo.

a. **Set:** the upload bucket's lifecycle rule `erased` (tag `erased` = `1`: current and old
   versions expire after 1 day). **Check from 2026-12-20:** the test file
   `objects/zz-lifecycle-test-erased-rule-2026-12-15.txt` has no versions left (`aws s3api
   list-object-versions --bucket app-fut-files --prefix
   objects/zz-lifecycle-test-erased-rule-2026-12-15.txt --profile app-fut --region sa-east-1`; a
   delete marker may stay).

b. **Set:** the export bucket's rule `expire-exports` expires exports after **28** days.
   Versioning stays off.

c. **Neon:** history 6 hours, `pre-release/` branches expire after 7 days, `preview` holds sample
   data only. **`dev` does not comply:** cut from `production` on 2026-12-07, no expiry. Delete it
   (or confirm it holds no real person) before 2027-01-06. Never remove an expiry, and never keep a
   branch of production past 30 days.

Before d., look at the screenshots of the flow (with the coordinator: a person erased on day 8,
another cancelled by signing in again, the organizers' notice). d. does not wait for the lawyer.

d. **The switch:** GitHub, Actions variables, `ERASURES` = `on`; Vercel, `app-fut-api`,
   Production, `ERASURES` = `on`; the web project, Production, `VITE_SHOW_ERASURES` = `1`; then a
   new deployment of both (item 14 step 4 says why).
   - **What you see:** `/entrar/apagar` shows "Apagar meus dados" with its button; Actions,
     "Erasures", runs every morning.
   - **How you know it worked:** "Erasures" run by hand on `main` is green and says `0 erased, 0
     finished, 0 held, 0 failed.` A red run: `docs/operations.md`, "Erasures".

## 16. Narrower tokens, previews re-seeded

A leaked token should reach as little as possible (GitHub Environments, which would keep
production's secrets to `main`, are not offered on a private repository under GitHub Free).

1. **Vercel**, Account Settings, Tokens: give `VERCEL_TOKEN` an expiration (90 days) and delete
   unused tokens. A Vercel token cannot be limited to previews.
2. **Neon**: if the project is in an organization, an organization API key scoped to `app-fut` for
   `NEON_API_KEY`, instead of a personal key.
3. Actions, "Seed preview", Run workflow on `main`, so previews hold the invented people.
4. **If the API's logs show `admin.tokenShort`**: rotate `ADMIN_TOKEN` (item 14).

## Not in this list

- **Resend** (email sign-in): needs a sending domain, so a domain of our own
  (`docs/operations.md`, "Sign-in", item 3).
- **Moving the accounts** off the personal account: deferred (`docs/operations.md`, "Where things
  are").
