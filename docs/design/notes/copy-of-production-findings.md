# Copy of production: findings

What the owner (and the copy workflow) found while trying a candidate on a copy of production.
Screens and behaviours only: no names, addresses or ids of real people.

## Candidate 75a026f2, run of 2026-12-12 (first real run of `copy.yml`)

### 1. The web build serves a worker's source map (blocks the copy and the release)

- **Where**: `copy.yml`, step "The web build holds nothing of the prototype"
  (`scripts/prototype-left-out.mjs`).
- **What happened**: the scan refused the web build: `static/assets/opfs-worker-<hash>.js` names a
  source map (`sourceMappingURL`).
- **Expected**: every browser script built with hidden maps (`apps/web/vite/source-maps.ts`), so no
  served script names a map.
- **Cause** (found by the coordinator): not Vite's worker build. The dependency
  `@tanstack/browser-db-sqlite-persistence` ships `opfs-worker.js` already built, with the comment,
  and Vite copies it byte for byte. The first reading here (the worker bundled without hidden maps)
  was wrong.
- **Fix** (candidate 2a4045e5): the build removes the comment from every copied script or style and
  keeps its map for Sentry. `copy.yml` gained a `gate` job that builds the API, via and the web and
  runs the mail fence and the prototype scan before any Neon branch is cut; `release.yml` builds and
  scans the web before anything is migrated, and checks the day's deployment room before closing.
- **Why it matters beyond the copy**: `release.yml` runs the same scan after "Migrate production"
  and "Promote the API". The release would stop there with the store closed.
- **Before it**: everything passed, including both hops on the copy with the invariants kept, the
  API copy's protection, its own tokens and the mail fence.
- **Left behind**: nothing. The failure step removed the API copy's deployments; the web was never
  deployed and no address was set. The label's removal ran the teardown, which deleted the Neon
  branch (0 deployments left to remove, no alias).
- **Status**: fixed and re-pinned at 2a4045e5; on its run the gate and the prototype scan pass.

## Candidate 2a4045e5, second run of 2026-12-12

### 2. The copy's address answers 404 to a stranger right after it is set

- **Where**: `copy.yml`, step "Give the web copy its address" (`copy-deployments.mjs protected`).
- **What happened**: `vercel alias set` reported success; about a second later the address answered
  404 to a request with no credential, and the check refused it as "not behind Vercel's
  protection".
- **Expected**: Vercel's sign-in wall (401/403, or a redirect to vercel.com).
- **Likely cause**: the fresh alias was not yet routable, so 404 rather than the wall; no app
  content was shown. Less likely: a manually set `*.vercel.app` alias is outside the previews'
  protection.
- **Before it**: the new gate job passed whole; the copy passed both hops with the invariants kept,
  and the web deployment's own address met the wall.
- **Left behind**: the failure step removed both deployments (the alias went with them). The Neon
  branch stays until the label is removed or it expires.
- **Fix** (candidate 70491b93; 35d14d19 had the same fix but failed lint): `copy-deployments.mjs protected` asks again every 5 s for up to
  90 s, only while the answer is a 404 carrying Vercel's `x-vercel-error` header (logged as
  `copy-deployments.not-yet` with the header's value). A 200, the app's own 404 (no such header) or
  anything else still fails at once, and the refusal names the header. If the alias is truly
  outside the protection, the run ends in a refusal naming what it saw.
- **Status**: confirmed on 70491b93 (run of 23:38 UTC): the alias answered once 404 with `x-vercel-error: DEPLOYMENT_NOT_FOUND`, then the wall (302) five seconds later. The copy passed whole.

## Candidate 164e7ead (frozen), run of 2026-12-13 23:38 UTC

The copy was torn down and raised again on the frozen candidate; gate and copy passed. The owner
tests on this one, following the coordinator's ten-step route (computer 1-7, phone 8-10).

| Step | What | Result |
| ---- | ---- | ------ |
| 1 | Private window meets Vercel's wall | Passed (2026-12-14): the wall, not the app |
| 2 | Sign in; group, players (nicknames, positions), caixa as in production | Passed: players (nicknames, positions) and caixa match production (signed in via rebind). Earlier block: after the fence was re-saved, address B still got no mail. Resend answered 403 to every send to it (200 to address A); the connected Resend account has no verified domain (testing mode delivers only to the owner). Not a production risk: production signs in with Google only and has no Resend variables (coordinator, from docs/operations.md). Not proven on the copy: email sign-in for a second address. Workaround: link his player to address A on the copy with `backend.mjs link --rebind` |
| 3 | Past pelada and its resenha: scores, top scorer, polls with a result | Passed: match production |
| 4 | Caixa: balance, entries, a receipt | Passed: balance and entries match production; receipt behaves as expected without files |
| 5 | Invite link in a private window: "Entrar" and back to the invite | Passed (revised from the API logs): after the emailed link the landing sent the window back to `/i/<id>` and the invite answered 200; the `/entrar` screen came from clicking the spent link again |
| 6 | Tab hidden over 6 minutes, brought back, updates | Passed: open-invite count rose without reload after 30 s and after over 6 min hidden (invite made from another window meanwhile) |
| 7 | Two tabs, in-app invitation sent from the second | Passed: the first tab showed the invited person under "Aguardando resposta" (Adicionar jogador, "Já está no app?") without reload; invitation withdrawn after. Pending invitations appear only there, not in the players table (by design) |
| 8 | Phone: pelada day online, "Pelada guardada neste aparelho" | Passed: the kept-day phone icon appeared in the day's header (a pelada made on the copy for today) |
| 9 | Phone offline: start, goal, end, reopen; actions still wait | Passed: day opened and teams made online; in airplane mode the game started, a goal was recorded, the game ended; after closing and reopening the browser the day opened offline with the actions waiting |
| 10 | Connection back: queue empties, game shows on the computer | Passed: the waiting actions cleared by themselves; the game with its goal showed on the computer |

### Tooling: the claim link points at the API's host (164e7ead)

- **Where**: `apps/api/scripts/backend.mjs link <playerId> --rebind`, run against the copy's API
  deployment address (`APP_URL`), as `docs/operations.md` step 4 of the copy says.
- **What happened**: the printed claim link is `<APP_URL>/entrar/vincular#<token>`; on the API's
  host that page answers 404.
- **Expected**: a link on the web app's address (the copy's alias), where the person is signed in.
- **Workaround**: keep the path and the `#` part, change the host to the web alias.

### Sign-in on a re-raised copy (164e7ead)

- **What happened**: after the copy was torn down and raised again, the account made on the old copy
  no longer existed (the new copy branches from production again), so the claim page showed "Este
  link de vínculo já foi usado, venceu ou não está completo" to a signed-out visitor, though the
  link was unused.
- **Expected**: for a signed-out visitor, a prompt to sign in first, keeping the link; the error only
  for a link truly used, expired or cut.
- **Outcome**: after signing in with address A again and opening the corrected link, the rebind
  worked: address A is the owner's player on the copy.

### Step 5: sign-in from an invite does not lead back to it (164e7ead, Chrome on Windows)

- **Steps**: organizer made a group invite (Sobre, Autorizações, "Criar um convite"), opened its `/i/<id>`
  link in a private window, passed Vercel's wall, asked for an emailed link with address A, opened it.
- **What happened**: the window landed on `/entrar`, "Você já entrou neste aparelho" with "Abrir o
  app" and "Sair" (two Chrome-on-Windows sessions listed), not on the invite. Opening `/i/<id>` again
  by hand showed "Sem pelada marcada".
- **Expected**: back on `/i/<id>` once signed in (`returnCookie`, read by `/api/account/landing`).
- **Answers**: the emailed link was opened in the same private window; the group has no pelada ahead in production, so "Sem pelada marcada" is right. Left to settle: whether the invite page, for a signed-out visitor, sends to `/entrar` and leaves
  the return cookie (`sessionLost` in `real-api.ts` sets it only after a request answers "signed
  out"), and whether the emailed link was opened in that same private window. Also whether the
  group has a pelada ahead in production ("Sem pelada marcada" is right only if not).

### Step 5, revised from the copy API's logs

- Signed out, `/i/<id>` asked `queries/invite` and got 401 (the app, not Vercel's wall), then sent to sign in.
- `account/verify` succeeded, `account/landing` answered 302, and the next page load asked `queries/invite`
  and got 200: the way back to the invite works.
- A minute later the same emailed link was opened again: `account/verify` "failed" for a signed-in
  visitor, and `/entrar` showed "Você já entrou neste aparelho" with no word that the link was spent.
  Minor: say the link was already used, or send a signed-in visitor on to where they were.

### Championship game page: "Algo quebrou aqui" (164e7ead, found by the owner)

- **Where**: `/app/campeonatos/<competitionId>/jogos/<matchId>`, a league game (`<competitionId>.liga.<uuid>~<uuid>`).
- **Error** (client.error, boundary, 3 times): "ApiRequestError: Not a filter this history takes", from
  `historyPage`.
- **Likely cause**: `historyFilterOf` (`packages/domain/src/subjects.ts`) refuses a filter value over 100
  characters; the page's media history asks `match=<matchId>`, 115 characters for a league game.
- **Expected**: the game opens (with no media, or its media).
- **Owner's answers**: the same game opens in production; on the copy the other games of that championship break too, and the championship's own page opens.
- Sent to the coordinator as a likely release blocker.
