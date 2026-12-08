# Owner's guide: getting in, and letting people in

Short and practical, for the owner. The full runbook is `docs/operations.md`.

Production is `https://app-fut-beta.vercel.app` since 2026-12-08: the real app, on real data.
Sign-in is by Google only, and by invitation only.

## How sign-in works, in one paragraph

Signing in with Google makes an **account**. An account sees nothing until it is tied to a
**profile** (a player). The tie is made once, by opening a **claim link** while signed in and
answering "Sim, sou eu". After that, signing in with the same Google account is all it takes:
the link is never needed again on any device.

## You, on a new device or after signing out

1. Open `https://app-fut-beta.vercel.app/entrar`.
2. "Entrar com Google", with the same Google account as the first time.

No link needed: your account is already tied to your profile (Leonardo Lombardi, id
`pLkl1reQXfAEZhAaqb3f`, the admin of Fut Macacos and the only one who may create groups).

## Signing out

- This device: "Sair da conta", the icon at the foot of the side menu on a computer, or the button at the top of "Você" on a phone (or open `https://app-fut-beta.vercel.app/sair`).
- Another device: open `https://app-fut-beta.vercel.app/entrar` while signed in; it lists
  every device signed in to your account, each with a way to end it.

## Inviting someone (two steps, both needed for now)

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

## If something goes wrong

| What happened | What to do |
| --- | --- |
| A claim link expired or was already used | Make a new one (`link <playerId>`); the old ones stop working |
| Someone claimed with the wrong Google account, or lost theirs | `node scripts/backend.mjs link <playerId> --rebind`: the old account loses the profile and is signed out; send the new link |
| Google says the app is blocked or "access denied" | Their address is not a test user yet (step 1 above) |
| A blank page right after signing in | Open `https://app-fut-beta.vercel.app/app` (an old address remembered by the browser) |
| You lost access yourself | Operator: `link pLkl1reQXfAEZhAaqb3f --rebind`, open the link, sign in |

## Operator commands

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

A link is printed with the API's address. It only works on the web address: replace
`https://app-fut-api.vercel.app` with `https://app-fut-beta.vercel.app` before sending it.

If the token is lost: make a new long random value, set it as `ADMIN_TOKEN` in the Vercel
project `app-fut-api` (Production) and in GitHub (Actions secret `ADMIN_TOKEN`), then push to
`main` so a release picks it up.

## Where things are

| Thing | Where |
| --- | --- |
| The app | `https://app-fut-beta.vercel.app` |
| The API (health: `/api/health`) | `https://app-fut-api.vercel.app` |
| Database | Neon, project `raspy-fog-38365807`, branch `production` (Free plan: 6 hours of history) |
| Hosting | Vercel, projects `app-fut` (web) and `app-fut-api` (API) |
| Google sign-in | console.cloud.google.com, project "App Fut", client "Joga Bonito web" (status "Testing") |
| Releases | Every push to `main` runs the "Release" workflow on GitHub |
| What is still open | `docs/roadmap.md`, "Open items" |
| Who may sign up and create groups | `SIGN_UP=invite` and `FOUNDERS` on `app-fut-api` (`docs/operations.md`, "Sign-in", step 8) |
