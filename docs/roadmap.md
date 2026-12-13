# Roadmap

What is open. Rules and their reasons live in [architecture.md](architecture.md); this file does not repeat them. Update it in the same commit as the work.

Build order (architecture.md section 2): the whole-product UI on web against mocks (done), the backend (in production since 2026-12-08), then the native app.

The work that is ready to be built is in [backlog.csv](backlog.csv), one row per task, edited by the coordinating session: waves 20 and 21 (scoped reads, invite links), 22 (how the app loads data) and 23 (hardening). An item below that names a row (C22.3) is tracked there; the rest waits for a decision or a date. The 182 rows built in waves 10 to 21 left the file on 2026-12-09: `git show 64aae206:docs/backlog.csv`. This file's history is in git too (`git log -p -- docs/roadmap.md`).

## 1. What exists

- **Production, as a beta** (the owner, 2026-12-09): real people and real data, but a test with one invited group, not the launch. What the launch needs first is under "Before leaving beta". `app-fut-beta.vercel.app` on the real API: Google only, invite only, one real group (Fut Macacos); every push to `main` releases. [operations.md](operations.md), starting with "For the owner: getting in, and letting people in".
- **Backend**: its own app (`apps/api`), typed store, migrations, previews, observability, sign-in, agent access with OAuth, custom addresses and link previews. [backend.md](backend.md), "Status".
- **Screens**: groups and people, peladas and the match day, statistics, caixa, championships, discovery and hiring, venues and bookings, media. [architecture.md](architecture.md); `/dev` lists every screen.
- **Prototype**: the same screens on a mock backend (`pnpm dev`), with an invented group and a real one (`packages/mocks/src/macacos`, real names and photos). No longer public.
- **Foundation**: monorepo, strict types and lint, design tokens, component catalog at `/catalog`, typed messages. `AGENTS.md`.

## 2. Open items, by urgency

### Safety net

- [ ] **The owner's one-sitting setup before release day**: [owner-setup.md](owner-setup.md) lists every cloud setting only the owner can make, with the release that needs it. Left on 2026-12-12: the AWS billing check and AppSync cleanup, Neon's retention, the Neon dress-rehearsal branch (the tool is built, `rehearse.ps1 -Copy`, never run on Neon). Then `SUBJECTS_PRUNE` after release 15, and the Google client's publication.

- [ ] **Security review** (C26.2, [reviews/2026-12-12-security.md](reviews/2026-12-12-security.md)): ten problems, six fixed on staging branches (file ids across kinds, invitation blocks, command ids per caller (with its applied ids stored whole: `pgArray` quoted them as JSON, so Postgres stored `<actor>u001f<id>` and a cold instance did not know a resent command, fixed 2026-12-12 before any release carried it), overrides to organizers, sign-in links per connection, production secrets running no branch's code). Open, the owner's: environment-scoped secrets and narrower tokens, minors, the real group in the seed, the caixa and reviews on the list path, invite links and their length, and the other questions at the end of the review.

- [ ] **W26's release window** (2026-12-12): `apps/api/scripts/release-window.mjs` closes the store to production's build for the two hops. A trigger stops an account from changing its player, and the shape is raised to 11. The workflow runs `close` before hop 1 and `finish` after the promotion, with `reopen` as the abort before hop 1. `close` refuses while a guest is tied to two live groups, which hop 1's fold would refuse after migrating ([operations.md](operations.md) "The release window"). Release 0's maintenance gate ships later as its own release (branches `claude/w26-release-0` and `claude/w26-gate-hop1`, kept as they are).
- **Neon stays on Free** (decided 2026-12-09): 6 hours of history is enough while the app is a beta. Revisit before leaving beta.
- [ ] **A bucket for the nightly export** (C23.5; the bucket exists since 2026-12-10, the owner sets two variables and two secrets in GitHub, backlog.csv): AWS S3 in sa-east-1 (decided 2026-12-09), the same provider as file storage. Until it exists there is no backup outside the database, so an export by hand goes before any release that changes stored rows.
- [ ] **A test deployment on a copy of production** (C26.3): mail is fenced in code (`EMAIL_TO_ONLY`, off production only listed addresses are mailed, nobody while unset). Before the copy exists the owner sets `EMAIL_TO_ONLY` on Preview, gives the copy its own `ADMIN_TOKEN`, and leaves `SIGNALS_*` and `FILES_S3_*` unset there (or a read-only S3 key); the audit is in the notes folder, `w26-copy-environment-audit.md`. The route that makes it, `copy.yml`, passes these per deployment from GitHub secrets (next item).
- [ ] **Two hops in one release, and a copy of production to try** (W26, branch `claude/w26-closed-window-workflow`, not merged): production (`73e808bf`) cannot jump to the candidate in one release, since P3d and P3e drop the memberships before the upgrades through P3c have run. `release.yml` gains a mode, ordinary or two hops through a `via` commit with the store closed meanwhile (`release-window.mjs` close, reopen on an early failure, finish after promotion; errors accepted, the owner 2026-12-12): each hop shape-checked against its own base, no automatic rollback, the way back printed. Every release that changes the database is rehearsed on the Neon copy with its row upgrades, health and invariants (ledger, centavos, each group's balances, members, no dangling Player). Also fixed: a rerun keeps its own `pre-release` branch, one such branch at a time, rollbacks promote the deployment noted before the run. New: `copy.yml`, the candidate on a copy of production as protected previews, its own route (never `preview.yml`), started by a pull request label and torn down by removing it; its API gets its own admin token and auth secret, `SIGN_UP=invite` and `EMAIL_TO_ONLY`, never signals, files or the seed (refused by name), and the run refuses a build without the mail fence and an address a stranger can open. The owner's three GitHub secrets and checklist are in [operations.md](operations.md), "A copy of production to try". Proven locally: both workflows parse and read step by step (`scripts/release-dry.mjs`), both hops and the invariants on PGlite, the refused single jump, the Neon and Vercel logic on stand-ins. The copy runs the same close, hops and finish. Every build and static check runs before the first write (the release builds and checks the web app before migrating, and asks for room for its deployments; the copy has a secret-less gate job): the first real copy run failed the prototype check after its API was deployed. Open: everything only a real run proves ([operations.md](operations.md), "Limits worth knowing", "Never run").
- Later, not now: an uptime check on `/api/health`; a rollback rehearsal (the release workflow's rollback steps have never run).

### Before inviting the group

- [ ] **Publish the Google client**: it is in "Testing", so each person must be added by hand as a test user. The privacy policy is at `/privacidade` (C20.6), a draft with two placeholders (the controller's name and contact email) for the owner to fill in and sign off; the entry page `/` links it, as Google asks of the home page. Still the owner's: the policy's text, the consent screen's home page and policy addresses, and whether Google accepts a `*.vercel.app` address as the authorized domain (a domain of our own is the safe way).
- [ ] **Read rules** (C24.6, on staging, not released): four read rules, deny by default, answer every list, file and change request; `READ_SCOPE` is gone ([architecture.md](architecture.md) "Who reads what"). Still open: the named queries that breach them (C24.20) and C20.7's within-group field rules.
- [ ] **Members and how they pay, release two**: built and merged on local `main` (stores `unset`, `writes` 4, the row upgrade `20261209_billing_unset` turns every stored `dropIn` into `unset`, the member editor offers "Avulso" again). Seen on the local API: 66 rows converted, marking and unmarking drop-in stored. Not reviewed by the backend coordinator. The 26 guests imported from the old app stay guests.
- [ ] The court split that leaves monthly members out is in production, not tested by the owner.

Vercel's own preview of each branch (the prototype with the Macacos seed) is behind Vercel Authentication: read back on 2026-12-08, the web project protects every deployment but the production address.

### From the audit of 2026-12-09


Pull request 10 (C20.4, C20.5), in this order:

- [ ] Its second release is on local `main` (above). The owner said on 2026-12-09 that the database holds nothing of real use yet, so the export by hand before it is no longer asked for.
- [ ] Open from it: whether the 26 Macacos guests become members (one more row upgrade).

To do, no decision needed:

- [x] (C23.1, C23.11, on local `main`, not released) A real build leaves out the seed photos, the mock worker and the mock backend with its seed. Left: a code comment in `packages/domain/src/player.ts` names a real member (server bundle only); a build check that a real build holds no `@repo/mocks` code.
- [x] (C23.2, on local `main`, not released) The release pipeline refuses what it cannot check: an unknown production commit, a missing secret, the Neon key near pull request code, migrations pushed straight to `main`, a web app that does not draw its home page. None of it has run on GitHub yet.
- [x] (C23.3, on local `main`, not released, no migration) Rate limits on commands, lists, files and the change feed: 429 with the code `limited` (`docs/backend.md`, "Rate limits"). Left: the cost on Neon is not measured.

To do, decided by the owner on 2026-12-09:

- [ ] **File storage: AWS S3 in sa-east-1** (C23.4) (Sao Paulo, beside the database and the functions), behind the adapter, with signed direct uploads. Uploads pass through a function today, whose request body Vercel caps at 4.5 MB.
- [x] **Simulated checks are refused in production** (C23.6, on local `main`, not released): `verifyIdentity` and a player confirming their own Pix (`registerPayment`). An invite that asks for a phone asks for a signed-in account instead. The same pull request brings the way back, ready before anyone needs it: an operator command in `backend.mjs` that counts what these already wrote in production (`identityVerified: true`; a Pix payment to the pot recorded by its own payer), a row upgrade that clears the flag, and the reversal of such a payment (money rows are never edited). Run the count on the day it ships.
- [x] **Unfinished areas are hidden in production behind configuration** (C23.7, on local `main`, not released): the notification switches, identity verification, venue bookings.
- [x] **C20.7 does two things, not one**: the API sends only the rows of the reader's groups (`READ_SCOPE=on`), and it cuts from each row what the reader may not see, starting with a person's contact (by its audience) and a minor's birth date and contact. With one group only the second changes anything today. Decided 2026-12-10: `READ_SCOPE` is never turned on and leaves the code; four read rules, deny by default, answer every request from stage D2 on (C24.6). Done on staging (C24.6).
- [ ] **An uptime check** (C23.8; Sentry is in the code on local `main`, off until the DSNs are set; the uptime check is an hourly workflow, on local `main`, never run) from outside on `/api/health` and one page, and Sentry (architecture.md section 14).
- [ ] **The rules leave `@repo/mocks`** (C22.8): the command-to-permission map is in `@repo/domain` beside the contract (`commandPermissions`, done 2026-12-11; `allow` fails loudly on an action its entry does not name); part 2 (`docs/design/notes/w25-handlers-move.md`, section 8), on held branches 2026-12-12: what each command reads (`commandScopes`), the scope guard in the new `@repo/rules` (observing), the wide helpers behind probes, `scope_heads` and the probes' indexes (migrations, not released), the three heavy readers asking named facts, the scoped runner's first slice (each command loads what it asks for, in SQL, beside the old runner; the suite runs both) and its copies (slice 2: one per scope per instance, trusted only by the heads, evicted past a bound; a pass's reads in one statement) and its warm path (a person's scopes through the copies, the heads with the head check, the first pass asking what the second would: warm, the old runner's round trips; proof 2 drives 108 more names); the cache's other readers listed as steps 9a to 9g (w25-handlers-move.md, "What else reads the cache"), 9a (the poll and `/signals` from SQL, switched on 2026-12-13, its reader's hired calls behind an index, `reader_calls_index`, concurrent, in the release plan), 9b (what changed and what moved in one statement), which the SQL poll uses, so it is on with 9a; and beside the old path the cold load in one statement and 9c (closing polls as a scoped write under the groups' locks), neither switched on; applied command ids kept for ever and read by key with the head, never loaded, so neither cold load reads them (owner decision 4) (the mangled-id fix itself went out alone, C26.2, so no migration); the shadow built beside it (step 6: each arrival planned by the scoped runner in the same transaction, what differed counted by command name, off unless `SCOPED_SHADOW=1`; its PGlite proofs held for the release's lock); still to do: the shadow's release and clean week, the switch as its own release after it, and the handlers' move (step 8, by rename, in a quiet hour). After C20.10 (one writer at a time on the contract).
- [x] **Tests come back for money and trust commands only** (C23.9, on local `main`, not released): `pnpm test:money-trust`, run by `pnpm check`, CI and the release; everything else stays as it was (`AGENTS.md`, "Tests: money and trust only").
- [x] **A command refuses an id that is already taken** (C23.12, on local `main`, not released; should go soon): every command that stores a row under a sent id refuses a taken one with `conflict`. Left: `joinByInvite` does not check the sent session belongs to the invite's group.
- [ ] **Age is ignored for now** (C24.2, replaces C23.10, decided 2026-12-10): any age may use the app; a player seen on a public page still cannot be contacted or invited from it.

### Before leaving beta

- [ ] **Its own domain**: the move changes `AUTH_URL` (also the agents' OAuth issuer) and the cookies' host, so everyone is signed out, connectors break and shared links need redirects. Do it once, at the launch, with a sending domain for email.
- [ ] Neon's paid plan (history beyond 6 hours).
- [ ] The legal consultation, a terms page, LGPD erasure. With age ignored (C24.2), the consultation covers minors: ECA Digital (Lei 15.211/2025) and LGPD art. 14.
- [ ] Before a second group or open sign-up: **how the app loads data**. Planned on 2026-12-09 in [design/data-loading.md](design/data-loading.md) (its section 1 lists every decision and who made it; architecture.md section 9); nothing of it is built. Rows are read by subject (a group's core, one day, one championship) instead of 39 whole lists; history and anything across groups is served by the API as named queries; a signal is a subject and its version; the app keeps its last data on the device and the match day works offline, through the API alone. Made lean on the owner's word: each piece is built once in its final form, and the client is switched once. Six stages:
  - [x] (C22.1, on local `main`, not released) Before stage B, a change of its own: new entity ids are time-ordered (UUID version 7), and an invite's code gets its own random generator (today it is the first eight characters of an id). Can start now.
  - [x] A (C22.2), the proof only, 2026-12-10: decisions 3, 12 and 14 proven, 13 in one tab with a proposal for a second tab (the plan, section 16); the owner confirms its five points before stage B. The baseline measurements are not done. Was: The baseline measurements, then the client proof on a throwaway branch against the mock (TanStack DB on its latest release candidate; the subject adapter, optimistic transactions, device storage, the durable outbox after a restart), not merged. Can start now.
  - [ ] B (C22.3). The server, whole: subjects and versions (a migration: watched alone), the read API, the named queries with `ETag`s, contract tests of who may read what (contract queue, after C20.7).
  - [ ] C (C22.4). The signals: AWS AppSync Events tried for a day: passed 2026-12-11 (reconnect on a new token and on return to the screen); then the port, tokens and publish after commit, on B's versions; the web's AppSync socket built 2026-12-11 (not yet tried against a real Event API).
  - [ ] D1 (C22.5). Screens move to served history, one area per pull request, as B's queries go live. Voce reads `career` (on staging); the place picker, scheduling a day and a group's league read `groupFacts` and `seriesTable` (branch `claude/w25-served-leftovers`); the group home, a keeper offer's record and Voce's open days read `groupFacts`, `myGroups` and `callSessions` (branch `claude/w25-served-home`); Voce's coming championship games read `comingGames` and a review's label the served names of its day or game (branch `claude/w25-served-coming`); the pelada day reads its money from the ledger's `session=` pages (branch `claude/w25-served-pelada`); the review cards of a pelada, a championship and a championship game read only the day's or the championships' own rows (branch `claude/w25-served-cups-2`), and the pelada's and championship's Jogadores tabs read `groupForm` and `groupBonds`, a review offered about the table's own link from its rows or overall from the served bonds, so a game of a day not over offers nothing the server refuses (branch `claude/w25-served-players-tabs`); `groupForm` serves `present`, the finished days each player was at, for their "played together" (branch `claude/w25-served-presence`, revision 2); the caixa reads `groupMoney` and its entries page by page (on staging); the championship's, pelada's and player's caixa, the championship's caixa card, the home's money to-dos, the about page's figures, the nav card, the rail and the profile's debt badge read `groupMoney` and `myGroups`, and deleting a championship reads its `competition=` slice (branch `claude/w25-served-cup-money`): nothing calls `useLedger` or `usePaymentClaims` any more; Descobrir reads `freePlayers` page by page and narrows its calls, groups, venues and players to the ones it names (branch `claude/w25-served-discover`), its count served with the first page, and the keeper hiring asks `freePlayers` for goalkeepers outside its group (branch `claude/w25-served-hiring`): no screen reads every availability; comparar reads `groupForm` (branch `claude/w25-served-compare`); no screen reads `useGroupInsights` any more (C22.6 deletes it); the review sheet's list does the same from its link's own rows and the served bonds (branch `claude/w25-served-review-sheet`); a member's own place in a caixa's pelada, championship or rateio counts that view's entries alone, as the organizers' balances do, and what they say they paid from there belongs to it (branch `claude/w25-caixa-view-fix`); the championship's matches and standings wait for D2.
  - [ ] D2 (C22.6). The switch of live reads and writes: subjects, optimistic transactions, the durable outbox, device storage, signals; built beside the old layer, then one pull request moves everything and deletes it. Built so far: the poll tells which subjects moved, cut per reader, and slows to a fallback while a socket is open (pieces 1 and 2); named answers carry their `ETag` and what they read (`x-reads`) and are asked again by subject, a `304` keeping the answer (piece 3). Piece 4 built beside the old layer (`lib/data/subjects/`, proof at `/dev/subjects`) with the rc.1.8 pin; the leader lock gates nothing until piece 6. Piece 5 built beside the old layer (`lib/data/subjects/outbox.ts`, proof at `/dev/outbox`): our own durable outbox, one batch per send, forwarding through the shared store; no screen sends through it until the switch.
  - [ ] E (C22.7). Offline: a service worker, the day held on the device, proven on real phones (PowerSync only if that proof fails); then the old lists leave the contract.
  - [ ] F (C22.8). Writes load per scope, with the handlers' move out of `@repo/mocks`: before a tenth group or a cold start over 5 s.
  Stages A to D2 are what a second group and open sign-up need.
  Confirmed by the owner on 2026-12-09: contract tests back for the new reads only; no encryption of what a browser keeps. The flag back to whole lists was dropped by the owner the same day: production holds nothing that matters yet.

### Built on local `main` and the `staging` branch, not released

Tracked as C21.23. The whole way from production to `staging` and the held branches, sixteen releases in order, is [release-plan.md](release-plan.md) (2026-12-11, for the owner to approve one release at a time). Decided 2026-12-10: two releases. Release 1 is everything except the part twos, with a manual export first (C23.6) and C24.2 already in; release 2 is the part twos (C20.10, C21.17, the billing change, C21.19). Nothing more goes to `main` until the owner has tested on this machine (`pnpm local`). Then one merge commit at a time, in the order of local `main`'s history (`git log --first-parent --merges origin/main..main`), health confirmed after each contract one:

1. Scoped reads (C20.7): pull requests 25 (the invite page), 28 (a keeper's job), 27 (a public championship for a signed-in non-member), 29 (`leftAt`, release one).
2. The bottom nav hidden under stepped flows (`claude/w21-flow-bottom-nav-183b11`) and explanations behind a "?" (`claude/w20-help-sweep-627f9d`), together.
3. The Descobrir feed paged from the API (`claude/w20-feed-paging-27a611`, two merge commits), alone.
4. Pull request 26, the backend coordinator's workflow change (merged on local `main`).
5. Members and how they pay, release two (`claude/w20-billing-unset-store`), alone: it rewrites stored rows, and the release job runs its row upgrade.
6. From the unattended run of 2026-12-10, each its own merge commit, in this order: C23.1 (the seed photos out of real builds), C22.1 (time-ordered ids, an invite's code), C23.2 (the release pipeline refuses what it cannot check: watch its first run, which is the release itself), C23.6 (simulated checks refused; ALONE, with an export first: its row upgrade clears every identity flag; the release-day commands are in backlog.csv). Then C23.11 (the mock backend and its seed out of real builds), C23.8 (Sentry in the code, off until the owner sets the two DSNs in Vercel), C21.20 (the pelada page for a keeper hired from outside), C20.10 release one (a minor's adultFrom is read; alone), C20.10 release two (commands write it; alone, only once release one serves everywhere), the hourly uptime check and the build check that a real build holds nothing of the prototype (both never run), C23.7 (unfinished areas hidden on the real API), C23.9 (the money and trust tests; the release now runs them before it migrates). Then C21.22 (team drafts only to who may operate the board) and C21.21 (open calls are a group's rows, `myCalls`), one release; `READ_SCOPE` goes on only after it is live. Then C23.12 (a taken id is refused; soon), the goalkeeper page leftovers of C23.7, C23.3 (rate limits). C21.17 release two (`removeMember` writes `leftAt`; only in a release after release one is live). C23.4 (files to S3 by direct upload; code only, off until the owner makes the bucket and sets `FILES_S3_*`). C21.19 release one (readers learn `withheld`), then release two (`publicRows` sends it; only once release one is the oldest release anyone could roll back to, held by hand). C21.18 (the career keeps the groups a person left, `careerOutside`). From wave 24: C24.2 (age is ignored; the branch `claude/w24-age-ignored-release-1` is what release 1 looks like without the part twos), C24.9, C24.4 and C24.11 (an invite stays in its group, a clashing code is redrawn, bookings are refused while `OPEN_BOOKINGS` is unset). Then C24.12 (Sentry gets the account id only), C24.17 (the career never links into a left group), C24.18 (browser source maps), C24.19 (generic policy and terms; waits for the owner's review), C24.10 (the upload queue) and C24.8 (a player says they paid; the organizer confirms; carries the migration `payment_claims`).

While Vercel's free plan holds (about 100 deployments a day for the account): pull requests open as drafts and push once per batch; a contract or migration pull request releases alone; one writer at a time on the contract (queue: C20.7, then C20.10, which may carry the first migration).

- [ ] **The caixa's opening balance and payees outside the group** (C27.3, not merged: the learn half on `claude/c27-3-caixa-opening`, the write half on `claude/c27-3-caixa-opening-write`, cut from it): what the pot held before the caixa began here is an entry of its own kind (`opening`), the pot's cash and nobody's debt, one standing at a time, set and corrected by organizers only; an expense may name who outside the group was paid (`payee`, a name, never a party), suggested from earlier expenses. Two halves, two releases (row shape 13, no migration): the learn half reads both (readers, screens, `reads` 13); the write half writes them (`recordOpening`, `recordExpense`'s `payee`, `writes` 13) and ships in a later release than the learn half. Open: the choices sent as journeys on 2026-12-12 (positive amounts only, earlier debts as ordinary charges, free-text payees with no kept list) wait for the owner.
- [ ] **Expenses sent only to who may see them** (C27.4, branch `claude/c27-4-expenses-seen`, not merged): every read of the caixa's rows (a subject, "since", a history page, a command's `wrote`) follows the one rule its answer and the screens follow, so a member who sees only where the pot's money went is no longer sent an expense between two other players. The read rules' version moves (3), so a device that already holds such a row reads the history whole on its next ask and drops it. Receipts: C27.5.
- [ ] **Receipts sent only with what names them** (C27.5, branch `claude/c27-5-receipts-seen`, not merged): a receipt reaches whoever is sent an entry or a payment claim that names it, and its uploader, in every read (the list, a subject, "since", a history page, a command's `wrote`), and its file only them; a refusal answers as a missing file. The list of the caixa's rows follows C27.4's rule too, as the subjects do. The read rules' version moves (4), and the web reads receipts again whenever entries or claims change, since a new one brings receipts read by nobody before.
- [ ] **Read rules the same on the list and the subjects** (C27.6 to C27.8, branch `claude/c27-6-8-list-rules`, not merged): a review's row goes only to its author and to who may see who reviewed whom (C27.6), as the subjects already sent it; the rest of the group reads the projections. An invite's row, whose id is its link's code, goes only to who hands links out (`session.manage`, C27.7); a member joins and shares the group as before, without the code. A day's hired player is sent who plays next by subject as by the list (C27.8): one set of a day's own rows (`hiredDayReads`) for both; the read rules' version moves (5).
- [ ] **A hired player's day and their own groups** (C27.10, branch `claude/c27-10-hired-player`, not merged): someone hired from outside for a day is not asked the group's form and bonds, which are its members' (`useInGroup` in `@/lib/data`; the queries still refuse them), so the day no longer breaks; where a member sees the players' ratings, the day says they stay with the group, and a list no longer calls a position it was not sent "none". `myGroups` and `startFromCandidates` leave out a group whose core does not open for the reader (one hired by, or one they left) instead of answering nothing for all of them.

### Decided by the owner on 2026-12-10

Recorded in full in `backlog.csv` (wave 24 and the notes of the rows named).

- **No temporary measures.** Every solution is built in its final form; what must wait holds the feature that depends on it.
- **Person and Player** (C24.1, designed in [design/person-player.md](design/person-player.md), the owner's eight answers in its section 10): a Person is who someone is, the same everywhere and edited only by them; a Player is how one group sees and records them. Two Players of one person in a group are joined; a guest is never shared between groups; whoever comes back gets the same Player. Built in three steps (C24.14 learns, C24.15 writes, C24.16 removes) after a count of production (C24.13); C24.16 ships as four releases (design 6.3): P3a moves every row to the new shape, P3b lets the API go of the old contract and reads `auth_user.person_id` alone (held until P3a has been live), P3c stops writing what only the old shape read, P3d stops knowing it and drops `auth_user.player_id`, P3e drops the membership tables. P3c is built (`claude/w25-person-p3c`): who has an account is read from the Person alone, `auth_user.player_id` is no longer written, and its unique index goes. P3d is built on top of it (`claude/w25-person-p3d`): the Player forgets `account`, `memberships` leaves the resources with the fold, the seed is written in the new shape, and `auth_user.player_id` is dropped. P3e is built (`claude/w25-person-p3e`): one migration dropping the membership tables. P1 to P3e are all built; what is left is releasing them in order (`docs/release-plan.md`, releases 9 to 21). Stage B waits for C24.15. C24.15's leftovers are in [design/notes/w25-link-players.md](design/notes/w25-link-players.md). Built: the `startFromCandidates` read, the source group's `roster.edit` in the permission map, and the link, unlink and join wrappers. The owner answered the note's four questions on 2026-12-12, each as recommended. Built on `claude/w25-link-players-screens`, on the final model (after P3d), waiting for review: the log of links (a new table, its migration proven on a throwaway PGlite and placed in the release plan after release 20), the offer's summary, the join's preview, the photo copy and the screens. Open for the owner: the tick list on accepting names what the profile lacks without the group's values (showing them needs a new read rule), and one tap on "Não sou eu" blocks a new offer from that group for 30 days.
- **Who reads what** (C24.6): a group's data is its members'; what is about you is yours; what an organizer published is everyone's; a Person's minimal card is any signed-in person's and the full profile only a group-mate's. No switch, no two modes.
- **Live updates** come with stage D2 (C22.6): a public channel for a published championship, a personal channel for what is about a person; only the Descobrir list refreshes on focus.
- **Stage B** (C22.3): the proof's five points are confirmed; it waits only for the Person and Player design.
- **Age is ignored for now** (C24.2); C23.10 is cancelled.
- **Invites**: a clashing code is redrawn (C24.4); the page shows who is going (C24.3); `joinByInvite` stays in the invite's group (C24.9).
- **Money**: a player says they paid and the organizer confirms (C24.8); identity and automatic Pix wait for real providers.
- **Hidden areas**: the API refuses bookings while the agenda is hidden (C24.11). **Uploads** pace themselves under the limit (C24.10). **Sentry** gets the internal account id only (C24.12). An outside keeper's tabs are the organizer's to open (C24.5).

### Decided by the owner on 2026-12-11

- **One stored overall** (C25.3, 2.3): one number per player, the same at every position; its slider moves no group, and groups or details move it only in "Geral acompanha" (architecture.md, "One scale"). Two releases, as every row field: the first learns `Attributes.overall` (`rowShape.reads` 9), the next writes it (`writes` 9) and runs the row upgrade `20261211_stored_overall`, which stores each player's computed overall at their position. Until that second release the editor works as before the decision. **9b** (the owner, 2026-12-12): a player has an overall from their first rating; the editor stores the typical player's at that first group or detail, so no screen shows the groups' sum in its place. A player never rated stays unknown.
- Set by the owner: the export's GitHub variables and secrets (C23.5) and the two Sentry DSNs in Vercel (C23.8); both wait on the release.

### For the owner to confirm

- (Decided 2026-12-10) The six losses under "Scoped reads" no longer wait on a switch: the four read rules replace it (C24.6).
- (Decided 2026-12-10) The invite link will require an account once the Google client is published; until then it stays as it is (C21.15). C21.16 is cancelled.
- A minor gets an empty Descobrir feed (the backend coordinator's choice; before, the same feed as an adult without answering).
- Link previews (C26.6, [design/link-previews.md](design/link-previews.md), section 9): whether an invite's preview may name the pelada (it needs part of `invite` read signed out, against the decision above), a public page for a game of a published championship (its score on the scoreboard card), a public venue page, and `VITE_SITE_URL`, now the one host that is indexed, changed in the same release as any new domain.
- The "?" sweep left three definitions about money in sight (`ledger.cash.hint`, `ledger.scope.balancesHint`, `venue.rates.hint`), and three sections have a section "?" beside older per-row ones.
- Every stepped flow hides the bottom nav on phones, not only the full-screen ones.
- The rating scale: `neutralScore` is 74 (it changes the Nota of unrated players in live groups), the band edges, the name "Regua", last write wins with a warning.
- Championships with several phases: the request was cut short ("Regras" is read-only meanwhile).
- Adding a player as a stepped flow: built to a first cut for the owner to review together, the step names included. Creating a championship: the format now starts unpicked.
- The Descobrir feed: a page that fails shows a retry in the list, not a toast; invitations come on the first page only and ignore the chips.
- Segmented switches are no longer equal in width when their labels differ in length ("Em casa" / "Fora").
- Where the code differs from what the design notes intended (the architecture record now says what the code does): a deleted team draft's number is handed out again; a golden goal makes "Fim de jogo" pulse but does not make it the main button; a goalkeeper is only the last proposed to leave, and can still be sent out for an outfield player.

### Never tried (later, not now)

- A real Claude or ChatGPT connector on `/api/mcp`.
- Two devices in real time.
- Real phones: drag (iOS Safari especially), video preparation on an iPhone, the webcam path.
- The typed store's releases N+1 (stop writing `store_rows`, after a week on `typed`) and N+2 (drop it).
- Raising the row shape's `writes` to 2 and then 3 in later backend releases (`apps/api/src/store.ts`).
- Email sign-in: needs a sending domain.
- Squawk and the migration rehearsal: no pull request has carried a migration yet; watch the first.

### Backend, no date

- Bot protection on asking for a sign-in link; children's accounts with a parent's consent and guardian links.
- A person's approval per sensitive agent action (elicitation); the OAuth decisions listed for the owner in [backend.md](backend.md), "Status".
- Field-level read rules (architecture.md section 10; the first ones are C20.7). Loading per scope instead of every row per instance is now planned in two steps ([design/data-loading.md](design/data-loading.md), section 6). The decisions under backend.md, "Typed store", "For the owner to confirm" (among them, `search` cuts its list before sorting it).
- A worker (queue, scheduled jobs, the OAuth sweep), and with it the move from Vercel functions to containers.
- An address for a group's weekly pelada (today each day needs its own).
- The first script grew by about 1.2 KB gzip with sign-in.
- A photo's `?w=` is ignored; a command that times out shows no code; the visitor page reads lists, not the championship query; `store_sessions` is unused.
- A championship of no group created before C27.2 is still operated by nobody (its handlers refuse a competition with no organizer); whether to give such rows an organizer waits for the owner, who will decide whether production has any. Since C27.2 one of no group the creator had gets a group made for it (decision 5) and is operated by its creator. Founding that group through `createCompetition` follows the same invitation gate as `createGroup` (`mayFoundGroup`), proven on the real API over a throwaway store. No screen creates one yet: the options for where it starts wait for the owner (C27.2 UI); the web can already ask whether the signed-in person may found a group (`mayFoundGroup` in `/api/account/state`, `useMayFoundGroup`), and today's "Criar grupo" links do not ask it yet.
- `pnpm --filter @repo/api-client generate` writes `openapi.json` but exits 1 on a stale test (the path count, under "Tests").

### Tests (before they are needed again)

- [ ] **Bring the tests back.** Restore the Playwright suite (flows, route walk, accessibility, catalog visual baselines in four themes) from git history up to commit `1ef24ab` plus the local branch `parked/e2e-browser-test-edits`; put the Vitest unit and contract tests (`packages/*/src/*.test.ts`) back into lint, type-check and CI and bring them up to date (they still name removed commands such as `setGroupDefaults`); add Linux visual baselines so CI compares screenshots. The black-box HTTP contract suite is parked and stale too.
  - The path-count test that the client's generate script runs (`@repo/api-client`) expects 200 paths and finds 220 (2026-12-09, after the named queries): fix the number once when the tests return.

### Not built (product)

- Person and Player (C24.14 to C24.16): designed in [design/person-player.md](design/person-player.md); it replaces merging two profiles and the per-group display name.
- Two matches at once in one session; reordering matches entered afterwards.
- Moments feed no statistic (saves per keeper, chances missed).
- Caixa: recurring expenses on a schedule; comments on an entry; refunds (wait on the provider); monthly charges and reminders are buttons, not schedules.
- Championships: groups drawn from pots on screen; a referee's own view; money per referee; suspensions carried across seasons; a TV scoreboard, the night theme and a result share image for a game; a vote about one game; the "Agregado" line in the quick result.
- Venues: the flow by which a club claims a venue; moving a booking; paying for a booking; a booking's price as the pelada's court cost; picking a venue from Google Maps; search by distance; times in the venue's time zone.
- Media: links to footage elsewhere, trimming, media on a player's profile, comments and reactions.
- Reviews: setting a reviewer's reviews aside, a cooldown, weighting reviewers.
- The app checking ratings against results (who wins with whom) and suggesting a correction.
- Achievements; moderation and reports; minors' accounts and guardian links; notifications of any kind outside the app.
- LGPD erasure as an anonymisation command (not in the contract). Until then `/privacidade` says erasure is asked for by email and done by hand.
- Page metadata per entity (titles are per screen, a championship's public page aside); signed-in screens get their title only after hydration.
- Semantic spacing and type scales in tokens; final licensed display typefaces.

### Seen and left open (screens)

- The icon sweep outside the navigation surfaces was not done.
- `/app/voce/estatisticas` has no defence tile.
- The product owner's review of the screens built before wave 4 (the skeleton and the depth slices) is not recorded; waves 4 to 8 were reviewed on 2026-12-05.

### Waiting for a product decision

- A minor can appear untagged in a group photo; only naming them is refused.

### Not exercised

- Link previews on a real chat app (C26.6): every tag and picture was read from the server's HTML on this machine, but no real unfurl was seen. The steps, and how to refresh WhatsApp, are in [design/link-previews.md](design/link-previews.md), section 8; Vercel's previews are behind sign-in, so the proof is on the production address.
- At a real pelada: the rotation proposals and the one-handed board.
- Days whose teams change: the players' table on an unstable day, a draw, a third team coming in, two people changing the plan at once, who leaves and who comes in with a team waiting.
- Match deciders: extra time, golden goal, entering a decider afterwards, the settings, a pelada's shoot-out, `/placar`, brackets.
- Most screens of waves 12 to 19 were opened at one or two widths and little was clicked; the lists per wave are in this file at commit `64aae206`.

### Tooling

- [x] **A light check per branch and the route-tree guard in CI** (decision 18 of 2026-12-12, on its branch): `pnpm check:branch` runs the full check's steps for the changed packages and their dependents only, and the full one when a root file changed; the full `pnpm check` on `staging` stays the gate. CI fails a pull request or a `staging` push whose `routeTree.gen.ts` is stale (`ci.yml`, `route-tree.yml`). Neither workflow has run yet.
- The shadcn CLI has not been run; primitives follow its structure by hand.
- The seed is created relative to the first load: once its Thursday kick-off passes, the home has no next game (schedule one, or reset the data in `/dev`).

## 3. Architecture decisions still open

- **Offline scope of the session day**: decided 2026-12-09 as local-first through the API alone (persisted collections, a durable outbox, a version per subject), with PowerSync as the named fallback (architecture.md section 9); not built or proven, and the app is online-only with a 20-second lost-connection failure.
- **Real-time vendor**: AWS AppSync Events or Azure Web PubSub, chosen by trial in stage C ([design/data-loading.md](design/data-loading.md), section 7); the client polls the change feed until then. **Postgres queue library**, **infrastructure-as-code tool** (section 17).
- **Where projections run**: decided 2026-12-09 (section 9): a live day and a championship in the browser, history and anything across groups in the API on request, remembered by a version per subject, the reader's rules applied on every request; no stored tables. Not built: clients project from raw rows today.
- **Server-side jobs**: which of fixtures due after a championship command, `finishedAt` stamping, vote closing, booking and court give-back on cancel and notices stay in the command's transaction and which move to the worker.

## 4. Performance

The rules are in `AGENTS.md`, "Performance". The measurements behind them (2026-12-03 and 2026-12-07) are in this file's history, at commit `64aae206`. Left open: the roster's rows (54 rows of 45 elements; windowing needs a way to keep a focused input mounted); each live-query hook compiles its query on mount; the jogadores tabs share one 173 kB chunk; Zod (about 98 kB) and the ICU parser are in the first script.

The 2026-12-12 analysis (C26.1, [reviews/2026-12-12-performance.md](reviews/2026-12-12-performance.md)) names ten problems, worst first: a cold API instance reads the whole database before any answer, the poll and `/signals` included (0.4 s at today's data, 5 to 6 s at 100 times); about 520 KB of JavaScript (gzip) before the first data request; the home's whole lists followed by three chained queries; whole lists read again on every write; "vou" with no pending state; the 1.5 s poll; whole-store list scans under the instance's lock; venue lists that grow with the platform; an unminified 6 MB API bundle; the board's whole-store scans. The switch removes two of them (whole lists read again, venue lists) and part of three more; the fixes wait for the branches in flight.

## 5. Native app

Not started. Preceded by the throwaway Expo spike on a low-end Android phone (architecture.md section 2).

## Outside the code

- [ ] An idea, not a plan (the owner, 2026-12-09): money moving through the app. Today the caixa only records. If it is ever taken up: Vercel's paid plan first (Hobby is taken to be for non-commercial use: not verified), and ask Asaas: individual subaccount holders, split on Pix, fees, lifting the evaluation limits (architecture.md section 16).
- [ ] Legal consultation, including the no-custody question.
- [ ] Verify the items marked **Unverified** in architecture.md.
