# Accounts

Who owns each service the app uses. Names only, never secrets or addresses.

## Today (2026-12-10)

Every service is on the owner's personal account (one personal Google address), signed in with it.

| Service | For | Secrets live in |
| --- | --- | --- |
| GitHub, repository `app-fut` (personal user, private, Free) | Code, Actions (check, preview, release, export, uptime), Dependabot | Actions secrets and variables (`docs/operations.md`, "Switch-over") |
| Vercel, Hobby scope (also holds unrelated personal projects) | Projects `app-fut` (web, Git-linked, Git deploys off) and `app-fut-api` | Each project's environment variables; the token and ids in GitHub |
| Neon, personal Free organization | Project `raspy-fog-38365807` (named "my-first-project"), sa-east-1 | `NEON_API_KEY`, `DATABASE_URL_UNPOOLED` in GitHub; `DATABASE_URL` in `app-fut-api` |
| Google Cloud, project "App Fut" | OAuth client for Google sign-in (consent screen in "Testing") | `GOOGLE_CLIENT_*` in `app-fut-api` |
| Resend | Sign-in email; previews only, no domain yet | `RESEND_API_KEY`, `EMAIL_FROM` in `app-fut-api` (Preview) |
| OpenFreeMap, Nominatim | Map tiles, place search | None (no account) |

Created 2026-12-10, under the same personal address as the rest (their email is changed with
the others when the move below happens):

| Service | For | Secrets live in |
| --- | --- | --- |
| AWS, account "App Fut" (paid plan, billed in BRL by Amazon AWS Servicos Brasil, root MFA, a zero-spend budget alert) | Files (C23.4), the nightly export (C23.5), the signals trial (C22.4); nothing created in it yet | IAM user `app-fut-deploy` (no console; S3 and AppSync, to be narrowed); its key is in the owner's AWS CLI profile `app-fut` on this machine, region sa-east-1, not yet in GitHub or Vercel |
| Sentry, organization `app-fut` (Developer plan, data in the US, GitHub linked to the repository only) | Errors and the uptime check (C23.8); the SDK is in the code (`docs/operations.md`, "Errors to Sentry"), off until the DSNs are set in Vercel | Projects `app-fut-web` and `app-fut-api`; their DSNs are not secret and are in the backlog row C23.8 (`VITE_SENTRY_DSN` in the web project, `SENTRY_DSN` in the API's). Source maps: an organization token (scope `org:ci`) as the GitHub secret `SENTRY_AUTH_TOKEN`, with the variables `SENTRY_ORG` and `SENTRY_WEB_PROJECT` (C24.18; set by the owner 2026-12-11) |

AWS is registered to the owner as a person (their CPF, a personal card), not to their company,
since 2026-12-10; it moves to the company when the app launches or charges money. Whoever
/privacidade names as controller is the same owner. No domain yet.

Recovery today: the personal Google account and its MFA.

## Later: move to a project-owned account

Decided (2026-12-10) to do later, not now.

- One email only for the project (a new Gmail, later an address on the app's domain), in a
  password manager, with MFA and recovery to the owner's personal email and phone. Sign up
  with email and password, not social login.
- Where a service has organizations, the project email owns it and the personal account is a
  member.
- First, the moves that cannot break a release: AWS (change the root email) and Sentry
  (change the email, or invite the project email as owner), Google Cloud (add an owner,
  change the support email) and Resend.
- After a release is out, and one at a time: GitHub, Vercel, Neon. Check each afterwards with
  a workflow run on a branch or a preview, never a push to `main`.

Look up before moving (in the provider's current documentation):

- GitHub: a free organization and a repository transfer. What happens to Actions secrets,
  open pull requests, Dependabot, the Vercel Git link and the local remote, and whether
  private repositories in a free organization allow draft pull requests (`preview.yml` relies
  on them).
- Vercel: a team needs a paid plan, and changing the account email would take the
  unrelated projects along. Can a Hobby project move to a new Hobby account, and do its ids,
  `*.vercel.app` names, Sensitive variables and bypass secrets survive? Are CLI deploys
  refused when the commit's author is not the account? Then replace `VERCEL_TOKEN`,
  `VERCEL_ORG_ID` and the project ids in GitHub.
- Neon: transferring a project to another organization. Do the connection strings change, and
  does `NEON_API_KEY` need to be an organization key?
- Google: whether the OAuth client's id or secret changes when ownership is added (it should
  not).

When it is done, this file says who owns each service as a role, where its secrets live and
how to recover each account.
