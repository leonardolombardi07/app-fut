# Roadmap

The single place where progress is tracked. Update it in the same commit as the work. Decisions and their reasoning live in [architecture.md](architecture.md); this file only says what is done and what is next.

Build order (architecture.md section 2): whole-product UI on web against mocks → backend → native app.

**Where the work is:** the skeleton is on `main`. Depth work happens on branch `depth` until it is merged. Nothing is pushed (there is no remote). Run `pnpm dev` and open http://localhost:3000/dev for the screen index.

## 1. Foundation

- [x] Monorepo: pnpm workspaces, Turborepo, strict TypeScript
- [x] Web app running (TanStack Start, Tailwind v4, react-intl, pt-BR)
- [x] `AGENTS.md` with the project principles; `CLAUDE.md` imports it
- [x] Type-aware lint (`strictTypeChecked`), `exactOptionalPropertyTypes`, no default exports, function declarations
- [x] Domain purity enforced by lint and type-check
- [x] Token pipeline: DTCG JSON → generated CSS, four themes, status, celebration and kit colours, 58 contrast tests
- [x] Lint bans: raw colours, palette classes, arbitrary values, inline style, literal JSX text
- [x] Type-checked message ids
- [x] 13 UI primitives hand-written on Base UI, all in the catalog, snapshot-tested per component in four themes
- [x] TanStack DB collections (browser storage, seeded) behind `@/lib/data`
- [x] CI workflow file
- [ ] shadcn CLI: not run (blocked for the agent). Primitives follow its structure by hand
- [x] Mock Service Worker, OpenAPI contract and typed `@repo/api-client`
- [x] Contract tests over HTTP (27), the handoff suite for the backend
- [ ] Semantic spacing and type scales in tokens; final licensed display typefaces
- [ ] GitHub remote; CI run for the first time
- [ ] Linux visual baselines, so CI compares screenshots
- [ ] Vercel project with preview deployments (build target untested)

## 2. Navigable skeleton

Every route of all six slices as a working screen with seeded mock data. The list of screens is `apps/web/src/lib/screens.ts`; the dev index and the route-walk test are both generated from it.

- [x] App shell, bottom navigation, immersive mode for the board
- [x] "Act as" personas (organizer, player, guest, goalkeeper), seed scenario, reset
- [x] Screen index at `/dev`
- [x] Slice 1: entry page, invite links (session, group with phone step, expired), home, schedule a game, session detail, roster, list import, settings and entry policy, create group
- [x] Slice 2: session-day board (presence, teams, play, wrap-up), ledger
- [x] Slice 3: ranking, player profile with rating breakdown, rate a teammate, recap and best-player poll
- [x] Slice 4: pay by Pix (simulated), register payment, reversal, connect-account state
- [x] Slice 5: championship list and creation, table, fixtures, match sheet, scorers, public page
- [x] Slice 6: discovery with entry policies, applications, verifications, goalkeeper agenda
- [x] Route-walk test: every listed screen loads for its persona with no console error and no accessibility violation
- [x] Flow tests: invite confirm, group invite with phone, drop out and return, list import, full session day, payment, guest settles by Pix then confirms, vote, peer rating, schedule, championship result, entry policy
- [ ] **Your review of the screen map and the screens** (nothing here was reviewed before it was built)

## 3. Depth, slice by slice

For each slice: contract, mock handlers, contract tests, all component states, polish.

- [ ] Slice 1
- [ ] Slice 2
- [ ] Slice 3
- [ ] Slice 4
- [ ] Slice 5
- [ ] Slice 6

### Depth plan, in order

Ticked at each green commit on branch `depth`. This is the resume state for an unattended run.

- [x] 1. API contract: command and resource schemas in `@repo/domain`; actor from the request, not the input; client-generated command id for idempotency
- [x] 2. Mock server in `@repo/mocks` (Mock Service Worker handlers over a store) enforcing `can()`; contract tests under Node
- [x] 3. Typed client in `@repo/api-client` plus a generated OpenAPI document
- [x] 4. Web data layer on the client: API-backed collections, optimistic session-day events, one loading gate
- [x] 5. Playwright on its own server, against the production build
- [x] 6. Loading, error and not-found states; tablet and desktop shell (side rail from tablet width; screens keep one column)
- [x] 7. Members, sessions and groups: add, edit, remove, edit and cancel a game, group switcher, logged policy override (profile merge NOT built: it needs a design decision, see gaps)
- [x] 8. Board: cards, match clock with horn, scoreboard mode; goal claims with peer confirmation (assist input NOT built)
- [x] 9. Payments: monthly charges, court split
- [x] 10. Championships: single-elimination knockout with byes and a penalties decider; venue page
- [x] 11. Final gate, docs reconciled (your review of the screens is still pending)

Left for you, not in this plan: live rotation on the board, refunds, moderation and reports, teen accounts and guardian links.

Known gaps to close in depth, by slice:

- **1**: add a person without pasting a list; edit or remove a member; edit or cancel a session; group switcher for people in several groups; admin override of the entry policy for one person; merging two profiles of the same person (architecture.md says this command exists from the start; it is not built).
- **2**: live rotation (winner stays, team withdraws) is deliberately not designed; multi-device and offline sync are not simulated, so scoreboard mode only mirrors a board in the same browser; assists have no input; cards are logged but shown nowhere yet.
- **3**: achievements; charts.
- **4**: refunds (wait on the provider); monthly charges are a button, not a schedule; reminders are a button that changes label; payment policy feeding entry is only the "no debt" rule.
- **5**: round-robin and single-elimination only; no groups stage, two legs, third place, registration, scheduling, discipline or seasons; team rosters cannot be edited; seeding is the order the teams were entered.
- **6**: vouching exists but has no accountability flow; reports and moderation have no screens; teen accounts and guardian links have no screens; the venue page is read-only (no claiming, availability or booking).
- **All**: desktop and tablet layouts (screens are a phone-width column); loading skeletons and error states; empty states exist only where a list can be empty in the seed.
- **Tests**: browser tests build and run the production build on their own port; accessibility is checked on each screen's first state, in the light theme only (the catalog covers all four themes). The end-of-time horn has never been heard: no test can listen for it.
- **Prototype tooling**: `VITE_PROTOTYPE=0` stops the mock server and hides `/dev`, but the personas remain the only identity and the seed code still ships. No build with the flag off has been inspected; do not deploy this publicly yet.
- **Seed dates**: the seed is created relative to the first load. Once that Thursday's kickoff passes, the home has no next game: schedule one, or reset the data in `/dev`.

## 4. Backend

Not started. Built from the contract, `@repo/domain`, the contract tests and architecture.md.

## 5. Native app

Not started. Preceded by the throwaway Expo spike on a low-end Android phone.

## Decided while you were away

Choices made without you during the skeleton build. Each is cheap to change now.

- **Data path.** The skeleton first read browser-storage collections directly; it now goes through the typed API client to a mock server, as architecture.md section 10 describes.
- **The mock lets a player confirm their own Pix payment**, standing in for the provider's webhook. A cash payment still needs an admin.
- **A link-in guest acts with no account**: the invite link is their only credential, so the API accepts their answer without an actor as long as the profile is unclaimed.
- **An admin answering for someone is the policy override.** It is logged as an appended record and listed in the group settings.
- **Waitlist is derived, not stored.** An answer is only "in" or "out" with a time; confirmed and waitlisted come from the order of answers and the capacity. Dropping out and coming back sends you to the end of the line.
- **Match events carry a sequence number** (`seq`) besides the timestamp. Found by a test: two goals in the same millisecond made "undo" cancel the wrong one.
- **Naming a scorer after the fact** voids the score-only goal and appends a goal with the scorer in the same position, because the log is append-only.
- **Rating formula is a placeholder** (weighted blend of admin, peer and results by amount of data), not OpenSkill. The screen depends only on its shape: a value plus weighted parts.
- **Entry policy editor is five switches** mapped onto the rule tree, not a free-form builder.
- **Invite links bypass the entry policy** and ask only for what the link itself requires (nothing, phone, or identity).
- **The entry policy binds by standing.** Trust rules (phone, identity, vouching, games, reliability) apply to guests and outsiders only; regular members answer only to the debt rule; admins are never gated.
- **A group-level invite leads to the group's next game.** With no game scheduled it says so and asks the person to come back.
- **Someone who joins by invite becomes a guest member of the group**, not a participant of that one session only.
- **The invite page shows the first names of who is already confirmed** to anyone holding the link. No profiles, group history or money are reachable from it.
- **A finished session cannot be reopened** from the board.
- **A claim attributes an existing goal; it never adds one.** Only a player of the scoring team can claim; a player who was in that match, or the organizer, confirms; only the organizer rejects; a rejection wins over a confirmation.
- **Match length is a setting of the device running the board** (7, 10 or 15 minutes, or free), not shared data. When time runs out the horn sounds and the clock says so; the match continues until someone ends it.
- **The court split charges everyone present an equal share**, monthly members included, once per session. Whether monthly members should be exempt is your call.
- **Monthly fees are charged per calendar month**, keyed by "YYYY-MM", so charging the same month twice is harmless.
- **Cup seeding is the order the teams were entered**, best first; the best seeds get the byes.
- **A hand-added guest who would fail the policy logs an override when the organizer confirms them**, every time. Accepting an applicant from discovery confirms them too, but logs no override.
- **Mock shortcuts written into tests are labelled "MOCK ONLY"** in the contract suite: a link-in guest acting with no session, and a player confirming their own Pix. The real API must not do either.
- **The knockout bracket is derived, never stored.** Only matches are rows; correcting an earlier result reopens the later rounds by itself. A drawn knockout match cannot finish until a decider says who goes through; the decider does not change the score.
- **Peer ratings are whole numbers from 1 to 5**, one per rater and player; rating again replaces the earlier one.
- **Profiles show the home group's numbers.** There is no cross-group career view yet.
- **Bottom navigation**: Início, Elenco, Caixa, Ranking, Mais. Championships, discovery and profile sit under Mais.
- **URLs are in Portuguese** (`/app/jogo/…`, `/i/…` for invites, `/c/…` for public championships); code stays in English.
- **Base register everywhere except** the scoreboard, recap cards and the poll, which use the celebration register. Ledger, trust, discovery and settings never use it.
- **Board themes**: the board opens in Court (sunlight) with a toggle to Court Night.
- **Compiler flag dropped**: `noPropertyAccessFromIndexSignature` fought environment variables and route search params.
- **Formatter added**: Prettier (`pnpm format`), not part of the gate.
- **Seed content**: a Thursday society pelada in Flamengo with 19 people, six past sessions, a four-team cup and one neighbouring group. All names are invented.

## Outside the code

- [ ] Ask Asaas: individual subaccount holders, split on Pix, fees, lifting the evaluation limits
- [ ] Legal consultation (see the spec's pre-code checklist), including the no-custody question
- [ ] Verify the items marked Unverified in architecture.md
- [ ] Reconcile the spec's build-plan and pre-code-checklist sections with the build order above
