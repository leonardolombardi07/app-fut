# Accounts

Who owns each service the app uses. Names only, never secrets or addresses.

## Today (2026-12-10)

Every service is on the owner's personal account (one personal Google address), signed in with it.

| Service | For | Secrets live in |
| --- | --- | --- |
| GitHub, repository `app-fut` (personal user, private, Free) | Code, Actions (check, preview, release, export), Dependabot | Actions secrets and variables (`docs/operations.md`, "Switch-over") |
| Vercel, Hobby scope (also holds unrelated personal projects) | Projects `app-fut` (web, Git-linked, Git deploys off) and `app-fut-api` | Each project's environment variables; the token and ids in GitHub |
| Neon, personal Free organization | Project `raspy-fog-38365807` (named "my-first-project"), sa-east-1 | `NEON_API_KEY`, `DATABASE_URL_UNPOOLED` in GitHub; `DATABASE_URL` in `app-fut-api` |
| Google Cloud, project "App Fut" | OAuth client for Google sign-in (consent screen in "Testing") | `GOOGLE_CLIENT_*` in `app-fut-api` |
| Resend | Sign-in email; previews only, no domain yet | `RESEND_API_KEY`, `EMAIL_FROM` in `app-fut-api` (Preview) |
| OpenFreeMap, Nominatim | Map tiles, place search | None (no account) |

Not created yet: AWS (C22.4, C23.4, C23.5) and Sentry (C23.8). The owner, 2026-12-10: both
are created under the same personal address as the rest; their email is changed with the
others when the move below happens. No domain yet.

AWS is registered to the owner's company (a Business account, its CNPJ as the tax
registration number), so its invoices are the company's. Any paid service after it uses the
same company.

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
