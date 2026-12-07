# Architecture record

Decisions from the technical design interview of 2026-11-21. This file is the technical source of truth; the product spec (`Joga Bonito — Product Spec (v0.1).md`) stays the product document. Where the two disagree, this file wins for technical matters.

Each entry states the decision first, then the reasoning, then what was rejected. Items marked **Unverified** were not confirmed against a primary source and must be checked before they are relied on.

## 1. Guiding principles

- Build the architecture the product needs at scale, from the first commit. Sequencing is negotiable; quality is not.
- One TypeScript domain owns every rule. UIs, AI and sync all produce the same typed commands.
- Plain Postgres is the contract. Every vendor sits behind an adapter and stays swappable.
- The API is the only door to data (one named exception: section 9).
- The product name lives in one config value. Repo, packages and identifiers are neutral (`@repo/*`).

## 2. Build order

1. **Whole-product UI first, on web, against a mocked backend.** All six slices of the spec are built as UI before any backend exists.
2. **Backend second**, built against the contract, domain logic and contract tests produced in step 1.
3. **Native (Expo) third**, as a full screen-by-screen port of the web app.

Order inside step 1:

1. Foundation: monorepo, design tokens and the four themes, component catalog, the full quality gate (section 12).
2. Navigable skeleton: every route of all six slices as a rough screen with seeded mock data and an "act as" role switcher.
3. Depth, slice by slice: real domain logic, contract, mock handlers, contract tests, all component states, polish.

The throwaway Expo spike from the spec's pre-code checklist (session-day board on a low-end Android phone, offline logging, push-to-talk) still happens, in a scratch repo, before the native build is committed.

Rejected: slice-by-slice UI and backend together; building both UIs in parallel; building the session-day board natively first.

Note: this order differs from the spec's "Team, build plan and metrics" section (slices shipped to real groups, kill rule after slice 1) and from "six checks before any production code". Those spec sections have not been edited.

## 3. Repository

One monorepo: pnpm workspaces and Turborepo, package scope `@repo/*`.

```
apps/web             TanStack Start
apps/api             Hono (added when the backend starts)
apps/worker          outbox and background jobs (same)
apps/mobile          Expo (after web and backend)
packages/domain      Zod schemas, commands, events, policies, pure logic
packages/api-client  generated from the OpenAPI contract
packages/mocks       MSW handlers, seed scenarios, provider simulators
packages/i18n        ICU messages, typed keys
packages/design-tokens
packages/config      shared TypeScript, lint and test settings
```

- Strict TypeScript, ESLint (custom rules needed), Vitest, Playwright.
- `@repo/domain` is pure: no framework, database or network imports, enforced by lint.
- Module boundaries are enforced by lint. Sport-free modules (identity, groups, trust, payments, notifications, venues) import nothing soccer-specific, so they can be extracted if another sport is ever validated.
- Gameplay is soccer-native: hardcoded soccer types (Goal, Card, GK), with formats as data (futsal, society, campo, team size, with or without goalkeeper).
- UIs share logic, not components: web and native views are duplicated on purpose.

## 4. Backend shape

- **Standalone API service from day one**, separate from the web app.
- **Modular monolith**: one codebase, hard module boundaries, modules talk through public interfaces and domain events. Deployed as an API process plus a separate worker process.
- **Framework: Hono.** The domain stays framework-free.
- **Contract: OpenAPI-first.** Zod schemas in `@repo/domain` generate the OpenAPI document and the typed `@repo/api-client`.
- **Transactional outbox** for domain events, feeding notifications, ratings, projections and real-time signals.

Reasoning: entry policies, ledger and roster changes need single-transaction consistency; the API is stateless and scales horizontally; boundaries plus the outbox let a module be extracted into a service later.

Rejected: API mounted inside the web app; TanStack Start server functions as the API; microservices; serverless function per route; NestJS; tRPC or Hono RPC as the contract; GraphQL.

## 5. Writes, events and history

- **One typed command bus for every write.** Each mutation is a Zod-validated command with an actor, a permission check and an idempotency key. UI, AI and offline sync send the same commands.
- **Selective event sourcing.**
  - **Match**: append-only event log with source and status. Each event has a timestamp and a per-match sequence number; the sequence breaks ties between events logged in the same instant. Edits are stored as new events that refer to earlier ones; the user-facing experience is ordinary editing. The event types today are `goal` (optionally from the spot), `ownGoal`, `card` (of any colour a group uses), `substitution`, `moment` (commentary: a save, a miss, an injury, a comment), `lineup` (a fix to who started), `void` (undo), `claim`, `confirm`, `reject` (who scored a score-only goal), `decider` (who won a level game when no shoot-out score is known, or by lots), `period` (extra time began), `shootout` (a shoot-out began, or its score written down) and `kick` (one kick of it), `clock` (the running clock stopped or went on, live; `clockOf` leaves stopped time out of the clock and of the minute read off it, in regular and extra time, and a line that repeats the clock's state changes nothing), `walkover` and `abandoned` (section 11). Goals and own goals may be flagged `extraTime`. `period`, `shootout` and `kick` are not play (section 11, "A level game: extra time, shoot-outs, golden goal"). Lines of play carry a Markdown description (section 23). Scores, stats, standings and who was on the pitch are projections.
  - **Session tally**: the day's goals for a day logged without matches. Append-only; the latest stands (section 18).
  - **Ledger**: append-only double-entry rows, corrected by reversal entries (section 20).
  - **Everything else** (groups, memberships, sessions, policies): normal relational rows updated in place, with an audit log for sensitive changes such as policy overrides. Deleting is a tombstone, never a removal (section 8, "Deleting").

Why append-only for matches and money: offline merges without lost data, claims and disputes as a natural sequence, accountability for changes that feed public ratings, undo as one more event, stats recomputable when formulas change, new stat types without schema changes.

Rejected: full event sourcing for all aggregates; plain CRUD with an audit table.

## 6. Identity and authentication

- **`Player` is separate from `Account`.** A Player is the person in the game and can exist with zero accounts. An Account is a verified login. Claiming links them. Admin-added guests and link-in guests are the same thing.
- **Tiered first click on an invite link.** Default is name only: a guest Player bound to the browser by a session. Phone OTP is requested only when something needs it: the context's entry policy, claiming on another device, money, admin rights.
- **Entry policy and invite are separate, composable records.** Policy is set per context (group, session, championship); each invite link carries its own requirements, so an admin can issue a no-verification invite for one match.
- **Merging two profiles of the same person** is required (admin merge, or automatic on OTP claim) but is **not built**. It must not rewrite match or ledger rows: a merged id resolves to its canonical player at read time. That design is still open.
- **Auth: Better Auth, self-hosted inside the API**, tables in our Postgres. It only proves "this phone number is verified"; guests, teens and guardian links are our own domain logic. OTP delivery goes through the notification router.

### One person, many groups (2026-12-06, C12.42)

- **A person belongs to the app, not to a group.** There is one `Player` per person and one `Membership` per group they are in; a guest is a `Player` whose `account` is `guest` (nobody claimed it), the same row whoever added them. This was already the model; what was missing was a way to bring into a group someone who is already in the app, so organizers typed them in again and made a second person.
- **What is the person's and what is the group's.** The person's, on `Player`, the same in every group: names, the name they go by (`nickname`), photo, birth date, country, foot, weak foot, talent, height, weight, positions, club, contact, account and their code. The group's, on `Membership`: role, billing, attributes, playstyles, who brought them and when. Reviews, ties, attendance and money are rows of their own that already carry the group or the pelada. Nothing of a membership is ever copied to another group.
- **Who an organizer can find** is one domain rule, `reachOf`, used by the search and by the commands: by **name**, only adults they already share another group with (people they see there anyway); **anyone else only by the person's own code** (`Player.code`, eight characters, made and replaced by the person on their profile, absent until they make one). A name never reaches a stranger. **A minor is never found**, by name or by code.
- **What they are shown before the person is in their group** is a projection, `PersonCard`: the name they go by, first and last name, photo (`shownPhoto`), whether there is an account, and the groups the two have in common. Never contact, birth date, country, club, measurements, position, another group's attributes, playstyles, reviews or numbers, nor the person's other groups.
- **A profile nobody claimed is added at once** (`addExistingPlayer`): there is nobody to ask. The new membership starts empty (role as chosen, billed per pelada, no attributes or playstyles).
- **Someone with an account is asked** (`inviteToGroup`, `GroupInvitation`, resource `groupInvitations`) and joins only when they accept (`answerGroupInvitation`). A membership is what opens a person to a group: their "groups" contact channels (`contactRelation`), their birth date, being rated and reviewed there, and organizers editing their details (`mayEditPlayer` in the mock). So it is theirs to grant. An invitation is not a membership and lives in its own resource, so no roster, list, balance or standing learns of it. It carries the id of the membership it becomes and the role offered, which the person sees before answering. An organizer may withdraw it while it waits. After a refusal the group may not ask again for `reinviteAfterDays` (30); one invitation per person and group waits at a time (`invitationBlock`).
- **On the screen**: the add-player form opens with "Já está no app?", a search by name or code above the form. Nothing typed, the form is the way, as before. A result shows the card; picking one replaces the form with the person and the one thing that is the group's to say, their role, and a single action ("Adicionar ao grupo" or "Enviar convite"). A name that finds nobody becomes the new player's name with one tap. Invitations still waiting are listed there with "Cancelar convite". The person answers on Você ("Convites para grupos"), and has their code on Meu perfil ("Seu código": copy, make a new one).
- **Someone removed from the group and found again starts a fresh membership.** Putting back a removal as it was, ratings included, stays `restoreMember`.
- **Known gaps, left open on purpose.** (1) `nickname` and `position` sit on `Player`, and `updateMember` writes them there, so once a person is in two groups one group's organizer renames or repositions them for the other; the new commands write neither. A name per group needs a membership-level display name read by every `displayName` call (some ninety files), which is a change of its own. (2) Organizers of any group a person is in may edit that person's details even after they have an account (`mayEditPlayer`); with shared people this should narrow to unclaimed profiles. (3) `joinByInvite` always creates a new `Player`, even for someone signed in. (4) Merging two profiles of one person is still not built (above); this entry only stops new duplicates.

Rejected: a `Player` per group linked to an account (every read across groups would need the link, and the merge problem becomes the normal case); adding an account holder at once with a notice (the group would get their contact, rate them and edit their details before they said anything, and the way out would be theirs to find); searching everyone in the app by name (lists strangers' names and faces to any organizer); finding people by phone number (confirms to a stranger that a number has an account); the player's id or profile link as the code (cannot be replaced once it has been passed around); a pending status on `Membership` (every reader of memberships would have to remember to skip it).

Rejected: OTP before confirming; Neon Auth (managed phone OTP is sign-in only for existing users, beta, plugin subset); Clerk, WorkOS, Auth0.

## 7. Authorization

- Central policy functions in `@repo/domain`: one `can(actor, action, resource)` entry point, pure TypeScript over the actor's relationships (membership, session participation, guardianship).
- Every command declares its required permission. Every read goes through scoped query helpers that take the actor; there is no way to query without one.
- The UIs call the same `can()` to hide or disable actions; the API is the enforcing authority.
- Entry policies are data: a validated rule tree evaluated by a domain function. Admin overrides are written to the audit log.
- The role × action × context matrix is unit-tested, including the rules for minors.

Rejected: CASL; an external authorization service (OpenFGA, Cerbos) — a later option behind the same `can()` seam.

## 8. Data

- **Database: Neon Postgres in AWS São Paulo (sa-east-1).** Supabase was dropped because the API-only-door decision removes the value of its bundle. PlanetScale Postgres is not a fallback while PostGIS is disabled there. RDS/Aurora remains a valid later destination.
- **Clients never hold a database credential.** No direct reads under row-level security.
- **Extensions**: PostGIS for geo search, JSONB for flexible payloads, pgvector for semantic search. No business logic in vendor-specific features.
- **ORM: Drizzle**, with generated SQL migrations checked in and tested on a Neon branch per pull request.
- **IDs: time-ordered UUIDs (v7)**, generated by the client or the API. Public links (invites, public pages) use separate short random slugs that can be revoked and expire.
- **Money** in integer centavos. Timestamps in UTC.
- **Deletion**: soft-delete (tombstones, below); LGPD erasure is a separate anonymisation command; append-only tables are never deleted.
- **File storage** behind an adapter; provider not chosen. Files are uploaded first and referred to by id (`attachments` rows; `photos` for a player's picture, `mediaFiles` for photos and videos of a pelada or championship, section 24); a command never carries bytes (section 20).
- **The data model is designed from the spec's domain model**, not inferred from the mock store.

Rejected: Supabase (including as Postgres-only); Firebase SQL Connect (rules in GraphQL directives and Cloud Functions, replaces our Postgres, no identity for guests, offline is a read cache).

**Unverified**: PostGIS and logical replication on Neon (confirmed only via PowerSync's docs and a third-party listing); Neon's file storage offering.

### Deleting (2026-12-03)

Everything an organizer makes can be deleted, and nothing is erased.

- **A deletion is a tombstone.** The row stays, with who deleted it and when. The scoped reads (section 7) skip it and everything that belongs to it: a pelada takes its matches, match events, teams, answers, day totals, poll, media and calls; a championship its games, rulings and log; a group every row of the group, its caixa included; a venue its media and change log. Restoring is taking the tombstone away, so it puts back exactly what was there. The restore commands stay in the contract; the app offers none of them since 2026-12-06 (section 19): a deletion is confirmed before it is made. A command that names something deleted is refused as not found.
- **Append-only logs are untouched.** Match events, tallies and ledger rows are never removed or rewritten; they are hidden with what they belong to. Statistics, standings and balances are projections, so they change by reading less, never by editing history.
- **A match is deleted by `discardMatch`**: the `discarded` status already counted nowhere, and `restoreMatch` undoes it. A championship game keeps its place in the schedule as discarded, so the format can bring it back.
- **Money is never deleted.** A pelada or championship whose caixa entries still count cannot be deleted: whoever may reverses them in the caixa first, with reversal entries, where it is seen. The entries stay in the caixa afterwards (reversed). Deleting a whole group is the one exception: its caixa leaves sight with it, open balances included, untouched, and restoring the group brings it back as it was; the confirmation says so.
- **Courts held are given back** when a pelada, championship or group is deleted, as when a pelada is cancelled. Restoring does not take them again: the venue may have let the slot go.
- **A member is removed, not deleted** (`removeMember`): the player keeps their profile and their history in every match.
- **A venue is shared**, so it is deleted only when nothing in sight uses it (no pelada, usual day, championship or booking that holds a court), by whoever added it or may edit it.
- **An invite link is revoked**, not deleted: it expires now, and who joined by it stays.
- Divisions of a series are not deleted: the next season is drawn from them. Pools (rateios) hold money and are not deleted either.
- In the mock the tombstones are a list beside the tables (`deleted` in the store) and `list` filters by them (`packages/mocks/src/deletions.ts`); the real API keeps them on the rows.

## 9. Client data, real-time and offline

- **Client data layer: TanStack DB wherever data is interactive.** API-backed collections for groups, rosters, ledger, championships. Public server-rendered pages use route loaders without it.
- **Money and trust mutations are never optimistic.**
- **Real-time: managed pub/sub, signals only.** The worker publishes small "this changed" messages from the outbox; clients refetch through the API. Channel access uses short-lived tokens issued by the API. No data passes through the vendor. Vendor not chosen.
- **Session day is local-first.** The board reads and writes a local store (IndexedDB on web, SQLite on native). Every action is a match event with a client-generated ID and timestamp. The UI is identical online and offline, with a queue indicator.
- **Collections are the seam.** The intended session-day engine is PowerSync through the TanStack DB PowerSync collection, scoped to session-day data only. In the mock phase, local-only collections stand in, with simulated offline, second device and conflict.

**What is true now (2026-12-07, docs/backend.md):** in a build with `VITE_PROTOTYPE=0` the same collections read the real API. Realtime is interim: the page polls `GET /api/v1/changes?since=` (resource names only, leaving out what the same page wrote) and reads the named lists again; no vendor, no local-first store yet.

Two constraints on the PowerSync use:

1. **Named exception to "the API is the only door".** PowerSync sync rules decide which rows reach which device, which is a second authorization system. It is accepted only for session-day data and must mirror `can()`.
2. **Single write path.** PowerSync's upload queue must call our command endpoints. For that to hold, session-day local writes are inserts of event rows that map one-to-one to commands. **Open**: confirm this invariant is workable when the engine is integrated.

Rejected: own Server-Sent Events endpoint; a sync engine for all data; online-only web board; committing to a sync engine before the backend exists.

**Unverified**: TanStack DB 1.0 release-candidate status (secondary source only; official pages seen still said beta); the PowerSync collection is labelled Alpha; no Expo-specific guidance found for TanStack DB persistence.

## 10. The mock phase

**What is true now (2026-12-07, docs/backend.md):** the mock is the default build. A build with `VITE_PROTOTYPE=0` starts no mock server: the app's own server answers the contract from Postgres, running the handlers of `@repo/mocks` one command at a time on a private copy and storing the difference (the interim store). Sign-in there is an operator-made link; there are no personas.

- **The UI only ever calls `@repo/api-client`.** Mock Service Worker handlers in `@repo/mocks` answer those calls, including delays, errors and permission denials.
- **Fidelity is split on purpose:**

| Part | Fidelity | Why |
| --- | --- | --- |
| OpenAPI contract and Zod schemas | Exact | The specification the backend must satisfy |
| Domain logic in `@repo/domain` (balancer, competition engine, policy evaluation, ledger arithmetic, match projections) | Real, tested | The backend imports it unchanged |
| Mock storage, auth and sync internals | Deliberately crude, marked "not a reference" | Nothing should invite copying |

- **Mock handlers use a storage interface**: IndexedDB in the browser (flows survive reloads), in-memory under Node. The Node form serves the contract tests and the server-rendered public pages.
- **Signed-in routes render client-side during the mock phase**; public pages are server-rendered from seed data. Server rendering for signed-in routes is switched on when the real API exists.
- **Named seed scenarios** and an "act as" switcher for organizer, player, guest and goalkeeper, plus logging in as any member of the real group (Fut Macacos). The organizer is the default, and is an admin of every seeded group, the real one included (C15.7, 2026-12-06): it is one more group in their switcher. Their membership there has no attributes, attendance or matches, so the real roster's numbers are what the export says; the group's own admin stays as the `macacos` persona.
- **A real group beside the invented one** (`packages/mocks/src/macacos`): the people, ratings, rating history, custom playstyles, photos and seven peladas of a group that used an earlier app, read from a cut-down copy of that app's Firestore export and converted in typed code, so a change to the domain is a type error there and not stale data. Its days keep their real dates. Its photos ship as static files (`apps/web/public/seed-photos`), which the browser's file store falls back to for a seeded photo id (`seedPhotoPath`). The persona `macacos` is its admin. It holds real people's names and pictures: one more reason the prototype is not deployed publicly.
- **AI features are faked** in the mock phase, behind one port: `interpret(input, context) → proposed commands`, validated by the same Zod schemas as any command. Real AI plugs in at backend time; the model only ever proposes commands.
- **External providers are simulated** with dev controls ("mark this Pix as paid", "fail verification", "show OTP on screen") behind typed ports: `PaymentProvider`, `IdentityVerifier`, `MessageChannel`, `SignalPublisher`.

### Current state of the mock phase

- **Contract** (`@repo/domain`, `contract.ts`): 19 resources and the named commands. Ids are generated by the caller; the actor comes from the request, never from the input; match events carry the client's own time and sequence.
- **Mock server** (`@repo/mocks`): Mock Service Worker handlers over a crude store kept in browser storage. It validates input, enforces `can()` and the entry policy, and is idempotent on the command id. It runs in the page through a service worker, and under Node for the contract tests.
- **Typed client and OpenAPI document** (`@repo/api-client`): the client is typed from the schemas; `openapi.json` is generated from them and a test fails if it is stale.
- **Web data layer** (`@/lib/data`): one API-backed TanStack DB collection per resource. Every write is a named command sent through the client. Loading is progressive (2026-12-03): every read hook suspends until the resources it reads have their first rows (`useReady`), so the shell shows once its own reads are in and each screen once its are, behind the nearest Suspense boundary: a skeleton shaped like the screen (the group's home, a pelada, the statistics), else a generic one in the shell. The shell first waits for every read, or 300 ms after the first one arrives (`useLoadGrace`): reads that land close together show as one screen, because shown one by one each arrival would render the screen again for nothing and React holds back a screen that replaces a skeleton until 300 ms after the skeleton appeared (measured: without it, history reads 150 ms behind the rest made the screens 115-200 ms slower than one gate). A screen never reads "still loading" as "does not exist". A resource that cannot be loaded shows the way to try again where it is read: the shell's (`DataBoundary`) or the screen's (`RouteError`, which tells it apart by name); trying again reloads the page. `warm()` still starts every read with the screen's code. The pages outside the signed-in area keep one gate for all of it (`DataGate`). A group's insights (records, ratings, reliability, balances, the finished history they read) are derived once for every reader: one listener per collection marks them stale only when a change reaches that group's finished history, so a board tap, a presence tap or a player opened beside a screen recomputes nothing. `groupStats` likewise keeps its last few results for any caller whose input holds the same rows (2026-12-03).
- **One switch** (`VITE_PROTOTYPE`, on by default): with it off the mock server does not start and `/dev` answers 404. It does **not** remove the personas (they are the only identity until real authentication exists). The app imports only `@repo/mocks/ids` by value (the personas and the seed's well-known ids, a file with no code behind it); the server, the seed and Mock Service Worker load through one dynamic import in `@/lib/data/backend`, so they are not in the first script. A build with the flag off has not been inspected.

Two write styles, on purpose:

- **Confirmed first** (default): wait for the API, then refresh the collections the command touches. Money, trust and anything with rules work this way.
- **Optimistic** (session-day events, presence, team management and live attribute edits): the row is written locally at once, then sent. For events and presence the row the client writes is exactly the row the server stores. Teams are compare-and-set (section 19), so a stale edit is refused rather than merged. A refusal reads the truth back.

That second style is evidence for the open question in section 9: session-day writes can be local inserts of event rows that map one-to-one to commands. It holds against the mock server, including with 400 ms of artificial latency and several commands in flight (optimistic commands do not refetch on success, or one answer would erase the local rows of the others). It has **not** been tried offline, across devices, or with PowerSync, so the question stays open.

### Handoff to the backend build

- **Contract tests are the handoff artifact**: a black-box HTTP suite that runs against the mock now and the real API later.
- The backend is built from the contract, `@repo/domain`, the contract tests and this file. The frontend is a consumer to keep working, not the specification.

### What the mock fakes

This list becomes backend requirements. Add to it as the mock grows.

- **Transactions and concurrency.** A command that fails half-way can leave partial writes; two admins editing one roster are not serialised.
- **Read scoping.** Every list returns every row to anyone. Context-scoped access for outsiders, teen visibility and private reliability are enforced only in the UI. **Ties between players are the most sensitive case**: who an organizer wants kept apart must never leave the API for someone without `ties.view`. The mock sends them to everyone.
- **Authentication and sessions.** The actor is a header the client sets. There is no login, no OTP delivery and no guest session.
- **Link-in guests.** A request with no actor may answer for, or claim, any unclaimed profile. The real API binds a guest to the browser that joined (Question 6) and never accepts this.
- **Payments.** A player confirms their own Pix to the pot, standing in for the provider's webhook. There are no provider splits, settlement or refunds.
- **Files.** Uploads are a `PUT` of the bytes to the mock, kept in IndexedDB in the browser and in memory under Node. The real API hands out signed upload URLs, checks the bytes are what they claim, scans them, and removes uploads nothing refers to. Media files (section 24) are kept as the device sent them: the real backend should transcode videos to one format every device plays and make the poster itself, instead of trusting the client's frame and measurements. The mock answers a `Range` request from the whole file in memory.
- **Read scoping of team pictures.** A team's picture is one of its group's media files, but whoever may see the team (a championship's public page, its other teams) must be able to read it; the API must allow that without opening the group's other files.
- **Read scoping of media.** Every client receives every media item and note. The API must return a pelada's media to the group and whoever played it, and a championship's to its group and its teams' players.
- **Read scoping of the caixa.** What a member may see (`LedgerSettings.visibility`: own, the pot's spending, everything) is applied by the screen only. The API must filter ledger rows and attachments by it.
- **The network card.** An outsider applying to a call is checked on the server against what the network knows of them (`networkCardOf`: days played, show-up, groups, verifications, vouches), but the mock builds that card from every group's raw rows, and the client builds it the same way. The real API serves the card and never the rows behind it, never another group's attributes, ratings, ties or money, and nothing at all about a minor. For an outsider, "games" in a policy are days played until a career view exists.
- **Who can see a "free to play" post.** Every client receives every post. The real API shows them to organizers only (`call.manage` somewhere), and refuses them for minors as the mock does.
- **Multi-device sync, offline and conflict detection.**
- **Outbox, background jobs and notification delivery.** Reminders are a button that changes its label.
- **Real-time signals.** A `BroadcastChannel` stands in for the vendor: it reaches tabs and windows of one browser, not other devices, and has no reconnect, missed-message or access-token handling. The real adapter must read everything again when it reconnects.
- **Read scoping of reviews.** Every client receives every review with its reviewer, and `reviewAccess` is applied by the screen. The API must return a review's `reviewerId` only to its author and to whoever may `reviews.view` in its group; to everyone else in the group the projections only (`reviewSummary`, `reviewTrend` without points of fewer than three reviewers), never the rows (a review's `about` goes with its row); nothing at all to someone outside the group, and nothing about a minor to anyone but the organizers.
- **Read scoping of ballots.** Every client receives every ranked ballot with its voter. The screens show only the aggregates; the real API returns a person their own ballot and everyone the projection (`bestOf`), never who ranked whom.
- **Read scoping of personal data.** Every client receives every player's birth date, country, height and weight, as it receives attributes, the log of attribute edits and ties; only the screens withhold them. The API must scope birth dates to the groups someone shares, and never return a minor's.
- **A person's history across groups.** `/app/voce/estatisticas` gathers the viewer's peladas, games and logs from every group's raw rows on the client. The real API serves a person their own history (their days and matches, and their row of the numbers) and never the rows of a group they are not in, nor anyone else's history across groups.
- **Finding people already in the app.** The search of the add-player form runs on the client over every player and membership (`findPeople`), and every client receives every `groupInvitations` row and every player's `code`. The real API runs the search itself (a query by name or code, rate-limited, answering the same for "does not exist" and "may not be reached") and returns `PersonCard`s only; returns an invitation to its group's organizers and to the person invited, with the card of the other side; never returns a `code` to anyone but its owner; and mints codes itself (the mock takes the code from the client, as it takes ids).
- **Read scoping of contact.** A player's WhatsApp, phone and Instagram each carry their own audience (`nobody`, `groups`, `network`), but every client receives every player's contact and `visibleContact` is applied by the screen. The API must return a channel only to whom it reaches: "groups" means people in a group of the player's, and the people of a group the player is booked to play for (and the reverse), as `contactRelation` defines, counting only bookings at sessions still scheduled or live; the network card carries only `network` channels. A minor's contact is never stored (`setContact` refuses it) and never returned. A contact phone is what the player typed: it is not the verified phone of the account.

Real in the mock, and covered by the contract tests: input validation, command authorization through `can()`, the entry policy with logged overrides, idempotency on the command id, and the append-only rules of the match log and the ledger.

## 11. Competition engine

Decided 2026-11-22, from three studies of formats, real-world circumstances and organizer UX (docs/research/championship-*.md). The engine is ours, in `@repo/domain`, as pure functions over matches, the match log and rulings. Open-source libraries are only references and test oracles.

### A championship is a list of stages

A competition holds its teams (the shape of a session's board team, so the same board manages them) and an ordered list of **stages**. Each stage says where its teams come from (an **entry**), how they are seeded, and its own rules:

| Stage | What it is | Settings |
| --- | --- | --- |
| `league` | One table of everyone | legs (1 turno, 2 turno e returno), or `gamesEach` with pots for a league phase (Champions 2024) |
| `groups` | N tables, drawn from pots or in order | group count, legs |
| `knockout` | Ties of one or two legs | legs, a different rule for the final, third place, what settles a level tie: penalties or the better-placed team |

| Entry | Example |
| --- | --- |
| `registered` | The competition's teams |
| `table` | Places 9 to 24 of the league phase |
| `groupPlaces` | 1st and 2nd of each group |
| `bestOfPlace` | The 2 best third-placed teams across groups |
| `winners` | Who went through a knockout stage (the play-off into the round of 16) |

Points (win, draw, loss) and an ordered **tiebreaker chain** (wins, goal difference, goals for, head-to-head as a table among the tied, fewer reds, fewer yellows, goals against, then unresolved) belong to each table stage. A tie nothing breaks is never broken by chance in a projection: the rows keep a stable order and are flagged, and a cut line that falls inside such a tie leaves the place "a definir".

**Presets are data**: a list of stages with defaults, chosen from a gallery. Only a preset that a simulation can finish across team counts is offered.

### Derived, never stored

- Tables, brackets, who enters a stage, whether a stage is finished, the champion and suspensions are projections.
- **Fixtures due** are a projection too: `fixturesDue(competition, matches, log, rulings)` lists the games that should exist now. The server creates the missing ones after every command that can change them. A fixture's id comes from its key (stage, group, round, tie, leg), so generating twice adds nothing.
- A game added by hand (league stages only) has a caller id and no key.

### Games: the plan and the facts

- A game row is the **plan**: who, round, when, where, which leg, and the reforcos asked for it alone (section 18, "Reforcos"). It changes until the game is played, compare-and-set (`planMatches`).
- **Postponing** clears the time and keeps when it was and why. It is plan, not a status.
- What happened is the **match log**. A **W.O.** is one more event (`walkover`, with who did not come: one team or both). Its score comes from the stage's W.O. rule and counts in tables, never in scorers, records or ratings. It is voided like any event.
- `Match.status` gains nothing: every session screen reads it.
- A game snapshots both teams when it starts, so a roster that changes later never rewrites who played.
- A two-leg tie is settled on aggregate. Only its deciding leg needs a decider, and a level first leg finishes normally.

### A level game: extra time, shoot-outs, golden goal (2026-12-06, C12.47)

The design is `docs/design/match-deciders.md` (its section 5 holds the decisions made for the product owner). Built: the model, the contract, the mocks and the projections (C12.47), and the screens (C12.48).

- **Three lines in a match's log, none of them play**: `period` (extra time began; `goldenGoal`, `untracked` when written down afterwards without saying which goals were in it), `shootout` (`bestOf` 1 to 5, who kicks `first`, `style` `penalty` or `running` for society's shoot-out, and a `score` when written down whole) and `kick` (its shoot-out, team, `order`, `outcome` scored, saved or missed, optional kicker and keeper). They are outside `PlayEvent`, so `effectiveEvents`, `scoreOf`, `tallyPlayers`, `participantsOf` and the timeline never see them. A goal's `extraTime` flag counts only while a `period` stands. `decider` stays, with `by` (`penalties`, the default, or `lots`), for any match.
- **The score is every goal**, extra time included. A shoot-out never changes it: it is shown apart, "2-2 (4-3 pên.)".
- **One fact per thing** (`decider.ts`, reading the schemas of `match.ts`): the standing extra time is the latest `period` nobody voided (`extraTimeOf`); a match's decider is the latest standing `shootout` or `decider` line, whichever kind (`deciderOf`); a declared score wins over any kick, and kicks count only once `shootoutState` says they decide it. A decider counts only while what it settles is level (`matchResultOf(match, events, { level })`, the default being the game's own score): a goal voided or added later can make it disappear and come back, and nothing is deleted.
- **Two questions, two readers.** Statistics read `statOutcomeOf` (today the score's outcome: a game won in a shoot-out is a draw for wins, draws, ratings, records and histories). Who won the game is `matchResultOf(...).winner`: a pelada's "who stays" and the win limit read it.
- **Tables** (`championship.ts`): `Result.shootout` says who won a level game's shoot-out or call. A table stage's `shootout` points (`{ win, loss }`, off by default) give its winner and loser those instead of a draw's; the game is still `drawn` and a draw in the form (`FormGame.shootout`, `TableRow.shootoutWon`). A pelada's day table never reads them.
- **Knockout ties**: the aggregate sums each leg's score, extra time included. On a level aggregate the last leg's decider settles the tie, even under "the better seed" (a shoot-out recorded anyway wins over it); else `betterPlaced` sends the home side through; else the tie waits. `KnockoutTie.decided` says how. `tieLevelWith` is the one place that adds a leg's score to a tie, for the screens that ask whether a score being typed would be level. `TieRule.extraTime` (`full`, `goldenGoal`) only prepares the screen.
- **A rule only prepares the screen**, as the rotation rules do: `stageDeciderRule` and `sessionDeciderRule` say what the whistle on a level score offers first (`levelOptions`); the log says what was played. Best of how many, who kicks first and the style are chosen when the shoot-out starts and stored on its line.
- **The live board on a level score** (C12.48, `-shared/match/deciders/`): "Fim de jogo" on a level score whose rule offers something (`useMatchEnd`, `levelOptions`) opens a panel in place of the goal buttons instead of ending: the rule's first option as the big button, the others beside it, any other behind "Outra forma", "Terminar empatado" (or "Passa ...", under the better seed), and "Voltar ao jogo". Opening it writes nothing. Extra time turns the phase label into a menu ("Cancelar prorrogação") and runs its own clock up from its line with no length; a golden goal makes "Fim de jogo" pulse. A shoot-out replaces the body with its setup (best of, style on society, who kicks first) and then the board (`ShootoutBoard`): two columns of kicks, the side due ringed, GOL and PERDEU at court size, "Defendeu o goleiro", the taker chips for the kick just taken, each kick a sheet to amend or remove, "Desfazer última", and the finish once `shootoutState` decides it. "Só o placar" writes the shoot-out's score whole. The board is in the celebration register on a dark stage card. A pelada's Dia do jogo offers "Decidir nos pênaltis" on a finished level match with no decider, in a sheet.
- **Written afterwards** (`DeciderFields`): the quick score sheets (a pelada's "Registrar partida", a game's "Só o placar") and a finished game's "Desempate" take extra time (none, full, golden goal, with its goals when the sheet creates them), the shoot-out's score, its kicks on the same board in draft, or only who went through. It opens by itself when the rule expects it on a level score above 0-0. Save waits for a decided shoot-out.
- **How a result reads** (`@/lib/match-result`): the big score never changes; one helper words the rest, "2-2 (pror., 4-3 pên.)", agg. for a two-leg tie's last leg, a call, the better seed. It is used by the scoreboard (with the read-only board under it, or "Tempo normal" when extra-time goals are known), match rows and lists, the day strip, team pages, `/placar` (PRORROGAÇÃO, PÊNALTIS and a row of marks per side), share text and images, and the championship's fixtures. A bracket line shows "2 (4)", and its note the leg scores, "pror.", "Sorteio" or "Melhor campanha". A table stage with shoot-out points offers a "VP" column, and its form dots say who won or lost on penalties. Attention lists table-stage draws waiting for theirs.
- **Settings**: each knockout rule (ties and final) picks extra time beside how a level tie is settled; a table stage turns on "Empate vai para os pênaltis" with points for the winner (2) and the loser (1). A pelada's draw rule offers penalties and golden goal.
- **Writes**: `recordPeriod`, `recordShootout` (live with neither score nor kicks; or written whole), `recordKick` and `amendKick` (a void and a new version keeping its shoot-out and order); `recordMatch` takes `period`, `shootout` or `decider` with its goals; `recordGoal` and `recordOwnGoal` take `extraTime`. Live lines are optimistic and never refetch; what is written afterwards is confirmed (`saveDecider`, `recordResult`). None records a way back: the board's own buttons are it (section 19). A shoot-out entered on a finished game moves the bracket by itself, as every command with a `matchId` does, and leaves a `result` line in the history only once it is decided.

### Rulings: decisions others act on

A **ruling** is an append-only row with its author and reason: a team's **withdrawal** (with its rule), a **points deduction**, and the **void** of an earlier ruling. Tables and fixtures read them; nothing is rewritten.

A withdrawal's rule is chosen by the organizer:
- **annul**: its games count for nobody;
- **walkover**: played games stand, the rest count as W.O. for the opponents;
- **by half**: annul if it played fewer than half of its games, otherwise walkover (the Brazilian practice, and the default).

Rulings are confirmed first and never optimistic: they are public statements. They are taken back by a void ruling.

### Changing the format during the championship

Played games are facts and never change. A change of stages is applied with **an impact preview** (games kept, discarded, created; table before and after), computed by the same projections on the client. It is the one change that is drafted before it applies, because its intermediate states mean nothing. Unplayed games that no longer fit are discarded, so they can come back. It is confirmed first, since the server generates games from it.

### Scheduling

- Courts are the venue's. A schedule shows games by court and time; games with no time wait in a tray.
- **A championship starts and ends at a date and time** (2026-12-06, C13.13; with hours since 2026-12-07, C16.14): `startsAt` and `endsAt` are `LocalDateTime` values ("2026-12-07T19:30", fixed width, compared as text): what the clock at its venue shows, read in the championship's `timeZone`, never an instant, so they mean the same whatever clock the organizer's device has. The end is after the start, at most two years on (`CompetitionDates`). The time is optional on the screens: with none, the start is 00:00 of its day and the end 23:59 of its day (`wholeDayDates`), and such dates are shown as days alone (`wholeDays`). They are required on `createCompetition` and changed by `setCompetitionDates` (compare-and-set): live in Regras under "Datas e tempo de jogo", and from the championship's header, where an organizer's dates are a control that opens the dates sheet (C16.16; text for everyone else).
- **Every planned game kicks off between them, both included.** One rule, `gameDateProblem(competition, instant)` in `competition-dates.ts`, used by screens and server alike: the instant is read on the championship's clock and compared with the two. Only the kick-off is checked, since how long a game really takes is not known ahead (assisted scheduling is stricter: there a whole game ends by the end). `planMatches` and `scheduleCompetitionMatch` refuse a new date outside; a game kept where it was, or postponed, is not checked again. `allowedGameDays(competition)` gives the `min` and `max` of a game's date input; the hours of the first and last day are the rule's.
- **A change of dates never gives a game another time, and is never a dead end** (C16.16, decided 2026-12-07). The dates sheet lists the planned games that would kick off outside the new dates (`gamesOutside`), with their teams and when they are, and its footer offers two ways on: save and send those games back to "sem data", or go back and keep everything. Saving is one command: `setCompetitionDates` carries `unschedule`, the ids of exactly the games the organizer saw; the server takes only their date (court, referee and the rest of the plan stay), sets the dates and writes one `planned` line in the history, and refuses if the list is no longer exactly the games outside (one moved since, or another came in). They then wait in the tray like any game without a date, to be scheduled again one by one, by round or automatically. **A game already played or in progress is never touched**: it blocks the change (the server refuses, the sheet marks which ones and disables saving) until the dates keep it inside. Regras, which edits the dates live with no footer to ask in, does not send dates that leave a game outside and points to the header's sheet.
- **Stored data**: a blob saved with the days alone (`startsOn`, `endsOn`) is converted on load to 00:00 of the first and 23:59 of the last, so every game it has stays inside; one saved before championships had dates gets them from its games (`derivedDates`: from the first planned game, or today, to two months after the last, whole days). A new season keeps its source's length and hours from today (`datesFrom`).
- **A postponed game or round is scheduled again** (C16.15). A postponement is `scheduledAt: null` with a reason on the plan; any plan that sets a date clears it (`postponed: null`), so there is no "un-postpone" command and the log keeps both rows (the postponement, then the new time). One game: "Reagendar" in its menu opens the scheduling sheet. A round: "Reagendar a rodada" asks for the day and time of the first game and places the round's open games from then on with `proposeSchedule` (that day from that time as its only window, ending with the day), showing where each lands before one `planMatches` (a game of the round that had a date and does not fit that day loses it, as the sheet shows first); "Agendar automaticamente" opens assisted scheduling on that round.
- `clashesOf` warns, never refuses: a team in two games at once, a court used twice, or less rest than the competition asks.
- **Assisted scheduling** (2026-12-06, C13.14; on date-times since 2026-12-07, C16.14): `proposeSchedule` (`auto-schedule.ts`) proposes a date, a time and a court for the games with none. Its inputs: the daily windows the organizer plays (`PlayTime`: a weekday and a span of its clock, several allowed), a first moment (`from`, a `LocalDateTime`; never before `startsAt`), an optional last one (`until`; never after `endsAt`, which it is when absent), how long a game holds a court, the courts to use each with its venue's opening hours (`ScheduleCourt`), and how many games a team plays a day. How it decides:
  - **The kick-offs on offer.** For every day from the first to the last, every window of that weekday and every court: the court's games come one after the other, a game length apart, from the latest of the window's opening, the venue's opening and the first moment, for as long as a whole game still ends by the earliest of the window's closing, the venue's closing and the last moment. Opening hours not filled in rule nothing out; filled in, a weekday without a span is closed, and a span past midnight reaches into the next morning.
  - **The order.** Games go in the order of play (stage, then round), each to the earliest kick-off that takes it; at one time, the courts in the order given. A round never kicks off before the last kick-off of an earlier round, placed now or already on the schedule (so one game of an earlier round dated late holds every later round after it).
  - **What a kick-off needs.** The court free, neither team in another game then or with less rest than `restMinutes` before or after, both teams under their games for that day, and nothing from `placeClashes` (closed courts, absences, team hours).
  - **When the games do not fit**, nothing is squeezed in, shortened or put past the end: the game is left out (`left`) and keeps no date, with the reason. `noTime`: the windows and the open courts never meet in the period. `order`: every kick-off comes before the last kick-off of an earlier round. `full`: every kick-off on a free court went to another game. `teams`: courts are free, but at each a team of the game plays, rests, has played its games for the day or cannot play. The sheet says each in words, with how many games, so the organizer widens the hours, adds courts, moves the end or places them by hand.
  - The Agenda's "Agendar automaticamente" sheet holds the inputs (prefilled from the group's usual days; the first moment starts at the championship's own start hour on its first day) and the proposal by day, recomputed as they change; a game can be moved by hand (then held fixed while the rest is proposed around it) or left out, warnings come from `clashesOf` on the result (`withPlacements`), and applying first saves the minutes a game holds a court as the championship's `matchMinutes` (`changeCompetitionSettings`, when changed, so the schedule checks the games as they were placed), then sends the plans through `planMatches`, confirmed, in batches of 200.

### More stage kinds (2026-11-23)

| Stage | What it is | Settings |
| --- | --- | --- |
| `swiss` | A table where each round pairs teams of similar points who have not met | rounds, points, tiebreakers (with `opponentsPoints`, the Buchholz sum) |
| `doubleElimination` | An upper and a lower bracket: out after a second defeat | the tie rule, and whether the grand final is replayed when the lower-bracket team wins it (`reset`) |
| `groups` with `opponents: 'paired'` | Group A plays group B, C plays D: each table counts its own teams' games against the other group | group count (even), legs |

- **Swiss rounds are paired as they go.** Round n+1 exists only once round n is complete. A round is paired from the table after the rounds before it, best first, never twice against the same team, with seed order deciding what nothing else separates, so the pairing comes out the same every time. A round is **frozen once any of its games is played**: a result corrected later never re-pairs it. Until then it is re-paired like an unplayed knockout game. With an odd number of teams the lowest-placed team without a bye gets one, counted as a win with no goals (`byes` on the row). At most `teams - 1` rounds.
- **Double elimination** keeps `round` and `tie` per bracket and adds `bracket: 'upper' | 'lower' | 'final'` to the game's context and as a key suffix, so existing keys never change. Losers drop into the lower bracket in reverse order every other round, so they rarely meet again at once. Byes are `null` and pass through. The champion is the winner of the grand final, or of its replay when the lower-bracket team won the first. It is a final stage: no later stage takes teams from it.
- Every stage kind is handled by an exhaustive `switch` over `kind`, in the domain and the screens, so a new kind does not compile until each place decides.

### Abandoned games

An abandoned game is a match event (`abandoned`, with a minute if known), as a W.O. is: no new status. Its **decision** is part of the event and the latest one stands:
- `pending`: no result, and the stage stays open;
- `resume`: the game goes back to the schedule with its log, so the score continues from where it stopped;
- `replay`: the game counts for nothing and the engine creates a new one for the same fixture (a `~2` id);
- `stands`: the score at that moment counts;
- `awardHome` or `awardAway`: the W.O. score for that side.

Cards of an abandoned game stand even when it is replayed (conduct); its goals count only if its score counts. Abandoning and deciding are confirmed and logged: a different decision is a new event.

### Discipline: suspensions

The competition's `discipline` (default: 3 yellows suspend for 1 game, a red for 1) feeds `suspensionsOf`, a projection over card events:
- Yellows in a game where the same player saw red do not add up.
- A suspension is **served by the team's next games with a result**, in the order they were played, whether or not lineups were logged, so a postponed round changes nothing.
- A suspended player in a logged lineup is a warning, never a refusal, like a clash.
- A `suspension` ruling adds or takes off games, with a reason. Never in the celebration register.

### Registration, availability and referees

Competition **settings**, one compare-and-set command (`changeCompetitionSettings`):
- `registration`: `closesAt` (after it nobody new joins a roster unless a `lateEntry` ruling allows that player), `maxPlayers` per roster (refused by the server) and `minPlayers` (a warning).
- A team joins only while the first stage is not complete and registration is open: a newcomer would reopen a finished stage.
- `availability`: court **blackouts** (one court or all, a period, a reason), periods when a **team cannot play**, and a team's **hours** (earliest and latest kick-off). Hours are wall-clock times in the competition's `timeZone` (IANA, default `America/Sao_Paulo`); periods are instants.
- `referees`: names, optionally tied to a team. A game's plan carries its `refereeId`, so it is compare-and-set with the rest of the plan. A referee in two games at once, or refereeing their own team, is a clash. `assignReferees` proposes an even share. Fees are money and stay out.
- `clashesOf` gains `blackout`, `unavailable`, `hours`, `referee` and `refereeTeam`; `autoSchedule` never proposes a slot that would raise one of them.

The domain never reads the clock: `now` is passed in, and the server enforces the deadline.

### History and notices

- The server appends a **history entry** (`competitionLog`) for every championship command, with its actor and data, never text: the screens word it. Append-only; organizers and the teams' players read it; the public page does not show it.
- **Notices** are derived: entries that touch a player's team (their games moved, a W.O., a ruling about the team, a decision on their game, a format change) newer than the player's `seenAt` marker (`noticesSeen`, one row per player and competition).
- Delivery outside the app (push, WhatsApp, e-mail) needs the real backend and stays open in the roadmap.

### Divisions and seasons

- A **series** row links competitions: `{ seriesId, season, division }` on each, division 1 the top, and says how many teams go up and down between two divisions.
- `finalRanking(view)` orders a finished competition's teams: a final table by its order, a knockout by the round reached. It refuses ties lots have not settled.
- `nextSeason` proposes each division's teams for the following season. The organizer sees it as a preview and starts it with one confirmed command that copies stages and rosters.
- Promotion and relegation zones are a domain projection (`zonesOf`), read by the tables.

### Building a format by hand

The Formato screen edits stages one by one (kind, entries, rules) as a draft with the impact preview. `stagesProblem` returns typed codes the screen words. Before a draft is applied or created, the simulation that guards the presets plays it to the end with random results (`simulateChampionship`) and the screen shows the estimate. A format that cannot finish is refused.

Rejected: adopting a bracket library as the engine; storing tables or brackets; W.O., postponed or abandoned as match statuses; deleting the games of a withdrawn team; storing suspensions or notices.

### The championship's areas (2026-12-04)

Fifteen areas were fifteen chips, two rows on a laptop and a long sideways scroll on a phone. They are now **five tabs and a menu**, grouped by what people come for, and every area keeps its own URL (`championship-hub.tsx`, `tabs`), except Estatísticas, Artilharia and Disciplina, which became content of Jogadores and redirect there (C16.19):

| Tab | Its views (second row) | Why it is a tab |
| --- | --- | --- |
| Visão geral | - | Where everyone lands, on the pelada's overview (below, "The championship's overview"): what waits on someone, the next games and latest results, where each team stands, every phase's result, the about block, reviews, the caixa, the numbers and the resenha |
| Jogos | Lista, Agenda | Players look up when and where they play; organizers enter results and move games. The agenda is the same games by court and time |
| Classificação | one per phase (`PhaseNav`), on Tabela and Chave | What everyone checks after a round. A league shows "Tabela" and a cup "Chave" when only one exists |
| Times | - | Organizers build rosters; players look up who is on which team |
| Jogadores | - | The people and their numbers in one place, the group's screen scoped to the championship (section 21, "Jogadores", C16.19): Elenco, Números, Você, Mano a mano, Destaques, Rankings (with the scorers, team numbers and discipline), Afinidade. Estatísticas, Artilharia and Disciplina were areas of their own and redirect |
| Mais (menu) | Mídia, Caixa, Histórico, Regras, Formato | Opened now and then (media, money, history) or only by organizers while setting up (rules, format) |

- A tab whose views are more than one shows them as a second row of plain tabs under the first; a tab with one view shows no second row. Classificação is the exception since C16.21: its views are the format's phases, named on the screen itself (below). The filters stay what they were (no bracket for a league, the caixa and the attributes for the group's people, rules and format for organizers), applied before grouping, so a tab with nothing left disappears.
- Inside "Mais" the area open now names the menu's button, so the place is never lost.
- Links into an area (attention items, notices, the screen index) are unchanged.
- **On a phone the tabs are the bottom bar** (`HubBar`, see section 21, "Hub bars"), with their icons, in place of the app's bar. It holds four and "Mais": Visão geral, Jogos, Classificação, Jogadores, then "Mais" with Times and the menu's areas (the numbers are opened far more than the teams). The second row of views stays in the header (Classificação has none: its phases are on the screen).

Rejected: a menu for everything past the first four (Classificação and Estatísticas are opened as often as the games); moving areas under new URLs (shared links would break). Merging the scorers into the statistics was rejected here too (the area is the one players open, and the page is long), until C16.19 made Jogadores one screen in every scope: the scorers lead its Rankings, and their old address lands on them.

### Who plays a championship (2026-12-04)

A championship never assumes the whole group. **`Competition.players`** holds who the organizer signed up, one by one, on a team or waiting for one; `competitionPlayers` adds everyone on a roster and is what every screen reads (the board's people waiting, for instance). A championship from before sign-ups has no list, so its rosters are who plays.

- **Creating** picks the teams one at a time (their number is the championship's size, at least three) and the players one at a time from the group's members, none chosen by default (`campeonatos/-shared/entrants.tsx`, in the sheet and on the custom-format page). A copy of a past championship starts with its teams and players, each removable.
- **Afterwards**, `changeCompetitionPlayers` signs players up or takes them off (the board's "Lista de participantes" panel, `signed-up-side.tsx`, and its "Adicionar jogador"). It is confirmed first, logged (`players` entry, not a notice). Taking off someone on a roster is refused: they leave the team first. Whoever leaves a team stays signed up (`changeCompetitionTeams` keeps the list).
- **Registration** (`registration.closesAt`) closes rosters, not sign-ups: being signed up is waiting, and joining a roster is still checked by `changeCompetitionTeams`.
- A new season carries over only who was waiting: a team's players move with their team.
- **A championship's Times is the pelada's board** (C7.9.2, 2026-12-04): the same `BoardEditor` (Quadro and Campo, zoom, card display, filters, sort, Sugestões, "Montar times", every column's "Adicionar jogador") and the same team page (`-shared/team-page`), at `/app/campeonatos/$competitionId/times/$teamId`. Where they differ, a championship has a reason: the people waiting are the signed-up, in the order they signed up; the list beside the screen is who is signed up and waiting (`changeCompetitionPlayers`), not attendance, so there is no "absent" and no "gone"; an empty board suggests nothing, as a championship's teams come with its format; "Montar times" shares the signed-up among the teams there are, at the championship's size (one setup, never a day's bench-or-rotation choice), and only while registration is open and before any game is played; teams are added and copied only while `mayAddTeams`. "Adicionar jogador" moves a group member straight into a team (the teams' command signs them up, one command), signs them up into the people waiting, and adds someone new to the group first, as on a pelada's board. A team page's games are the championship's, read from each game's own sides (`sideStart`), and each open the game's page (C12.45).

Rejected: rosters only, with no list (someone picked but not yet placed would be lost); the group as the default with players taken out (the organizer of eight friends in a group of sixty would untick fifty-two); picking players into teams inside the creation sheet (the board does it better, with balancing and dragging).

### What a championship takes from the pelada (2026-12-04)

Session features ported to championships, adapted:

- **The data assistant** (section 18, "The logging review") was already in the championship's header; nothing changed. Presence and tallies stay out of its score there. Lineups still do too: a game now has a lineup editor (below), so they could join it; left for later.
- **A game has the pelada match's page** (C7.9.3, `campeonatos/$competitionId/jogos/$matchId`), inside the championship's frame: the scoreboard with who did what, the lines with their minutes (any kind, added, fixed and removed as in a pelada), the lineups on one pitch with their formations and the correction that picks from each team's formations (kept by the roster through `editCompetitionTeams`), the numbers, the shirts each side wore, reforcos and dates. It is the same code, not a copy: the match components moved to `routes/app/-shared/match/` and take plain props (a squad, the match length, the teams of now, a team-edit callback, a wrapper for a team's name) instead of a session day. The plan stays in the game sheet ("Planejar jogo" on the page, and in each game's menu on the list); a tap on a game in the list opens its page, for everyone. Before kick-off the page shows each roster (reforcos marked) instead of a pitch, since a game has no sides until it starts; a game logged with no lineup says so and shows the rosters. `correctLineups` and `recordSubstitution` take a championship game once it has sides, checking newcomers against the championship's people (signed up, on a roster, or of its group). A championship with no group shows the page without lenses or lineups. The scoreboard takes a wrapper for team names, which lead to the championship's team pages since C12.44 (below).
- **The championship in numbers** (`championshipNumbers`, `championship-numbers.ts`): the pelada's "O dia em números" for the whole championship on its overview (games, goals, goals per game, scorers, players with a line, cards, the biggest win), each number opening where it is counted; and **each team's numbers** (games, goals for and against, clean sheets, games without scoring, cards) on Artilharia, replacing the fair-play count the screen did by hand. Only games with a score of their own count for goals (no W.O., award, annulled or replayed game); cards count whenever the game was played. A game without a score counts nowhere rather than as 0.
- **Faces in the rankings**: the scorers show each player's face, team and a tap to open them beside the screen, on the overview (top five) and on Artilharia.

Not ported, on purpose: presence (a championship has rosters, not a day's answers) and quick actions (the group's are already in its home; a championship's first things to do are its setup steps and its attention list). The review card, the best-of vote, the caixa card and the description card were left out until 2026-12-07 and are on the overview since C16.22 (below).


### Phases (2026-12-07, C16.21)

A format with several stages ("Pontos corridos" then "Mata-mata") was moved through by a quiet "Tabela / Chave" second row, which named views and not the championship's own phases.

- **`phasesOf(view, matches)`** (`championship-phases.ts`) reads the stages as the phases people follow: `upcoming` (an earlier stage has not decided who plays it), `running` with games played of the games it takes (a bracket's later rounds and a Swiss stage's rounds to come are counted), or `done` with who won it, who it sent on and its finishing order. A projection, like everything about a championship.
- **Stages are not always a chain** (two brackets may be fed by the same groups), so who a stage sent on is read from every later stage whose entries name it; the last stage sends on the champion.
- **`PhaseNav`** (`-shared/phase-nav.tsx`) is the way between them, at the top of Tabela and Chave: every phase in the format's order, by its name, with its state. A row of numbered steps joined by a line where the hub is wide; chips that scroll sideways where it is narrow, the open one brought into view. A one-phase championship shows its one phase.
- **A phase opens its own view**: `/tabela?fase=<stage id>` for a league, groups or a Swiss stage, `/chave?fase=<stage id>` for a bracket. Both routes show one phase at a time. Without `fase`, or with one that is unknown or of the other shape, they show the phase being played (`currentPhase`), so old links keep answering. The hub's Classificação tab opens the view of the phase being played.
- Rejected: one merged route (shared links to `/tabela` and `/chave` would break); the phases in the hub's header (it has only the competition row, and the states need the whole projection).

### The championship's overview (2026-12-07, C16.22)

The overview follows the pelada's (`pelada/$sessionId/index.tsx`): what waits on someone leads, then one grid of cards in columns that fill from the top, ordered by where the championship is, then media and the resenha. **Every championship gets every block**: one with nothing says so or offers its first action.

- **On top, full width**: the champion, the setup steps and the attention list (organizers), the viewer's team's notices.
- **The cards** (`-index/overview-cards.tsx`, `-index/about.tsx`): Próximos jogos (an organizer with games still without a date is led to the agenda), Últimos resultados, **Onde cada time está** (the table of the phase being played, one per group; in a bracket, who is still in and who is out), **Fases** (every phase in order: who won it, who it sent on, and for the last one the final placing), **Sobre o campeonato**, **Avalie quem jogou**, Caixa, O campeonato em números, Artilharia. Before the first result the order is next games, about, standing, phases, caixa, results, reviews, numbers, scorers; while it is played, next games, results, standing, phases, reviews, caixa, numbers, scorers, about; once over, phases, results, reviews, standing, numbers, scorers, caixa, about, next games.
- **"Sobre o campeonato"** is `Competition.description` (Markdown, section 23), written in place by organizers with `setCompetitionDescription` (`competition.manage`, `null` clears it), over what is always known and the same for everyone: the format (preset and stage names), the rules in short (players per team, game length, points, cards), places, dates and who organizes (the group's admins). For organizers the format's and the rules' names lead to those screens. The card is the pelada's `AboutCard`, moved to `routes/app/-shared/about/` and given its words and its save as props.
- **"Avalie quem jogou"** is the pelada's `ReviewsCard` with `about: { kind: 'competition' }` (section 26), for the group's people; it keeps its place with a line of text while no game is over.
- **The caixa card** counts the entries linked to the championship under the caixa's own visibility rules, in the base register; the caixa is the group's, so a championship of no group has no card, as it has no caixa (and no reviews).
- **The resenha** (`-index/resenha.tsx`), celebration register: a card of how it went by its numbers (champion, runner-up and third from the last phase's order, top scorer, most assists, best attack and defence, games, goals per game) and one ranked vote per award. It closes the page while the championship is played and leads the cards once it is over.

### The best of a championship (2026-12-07, C16.22)

The pelada's ranked vote (section 18, "The best of the session"), about a whole championship and once per award.

- **A resource of its own, `competitionPolls`**: `{ id, competitionId, award, ballots }`, with the session poll's `RankedBallot`, combined by the same `bestOf` (two voices, the same weights, ties sharing a place). The session `Poll` was not turned into a union: its `sessionId` is read by the statistics, the group home and the career, which stay pelada-only, and a union would have made each of them narrow for a case it never handles.
- **Awards voted**: `bestPlayer` ("Craque do campeonato") and `bestKeeper` ("Melhor goleiro"). What is counted (scorers, assists, attack, defence) is shown on the resenha's card and never voted.
- **Who votes and who is named** is one pure function for the server and the screen (`awardVoting`, `awardBallotRefusal` in `competition-awards.ts`): voting opens when the championship is `finished`; the group's organizers vote whether or not they played, and anyone on the pitch of one of its finished games (the reading of a review's facts: a game from before kick-off snapshots is answered by the rosters); only those who played are named, for the goalkeeper's award those whose position is goalkeeper; nobody ranks themselves. A championship of no group has no organizer voice.
- **`submitCompetitionBallot`** sends the ranking whole, like `submitBallot`: confirmed first, an empty ranking takes it back, the first ballot creates the award's poll under the id the caller sends.
- **The vote closes, and that is one answer for both awards** (`awardVote(competition, now)`, read by the server and the screen): `waiting` while it runs, `open` once it is `finished`, `closed` when an organizer closed it or `awardVoteDays` (7) have passed since it ended. Nothing is written when the days run out, so a poll row holds ballots and no status. The two moments are the championship's: `finishedAt`, stamped by the server when the champion becomes known, and `voteClosedAt`, set by `closeCompetitionVote` (organizers, confirmed first, refused unless open). A corrected result that leaves it running takes both away, and the vote opens anew when it ends again; one that ended before the stamp existed has no deadline. Nothing reopens a closed vote, so the screen asks before closing. Closed, the resenha's card names who each award crowned (`bestOfWinner`: a level top or no ballot crowns nobody, and the card says so) and the award cards are read-only.
- The card and the sheet are the pelada's (`BestOfCard`, `BallotSheet`, moved to `routes/app/-shared/best-of/`), given their words and how a ranking is sent.
- Not built: crowns in the statistics (they still read session polls only). A pelada's poll still has no close and no deadline (section 18).

### A championship game is played like a pelada's match (2026-12-06, C12.43 to C12.45)

- **The game's page is where a game is started, played and given its result.** Ahead, an organizer sees "Hora do jogo": "Começar jogo" is the big button and "Só o placar" the one beside it (the score's two counters in a sheet, `recordResult`). Live, the page is the pelada's live board (`-shared/match/live-match.tsx`, shared with Dia do jogo: the clock on the championship's `matchMinutes`, a tap per goal then who scored and who passed, "Desfazer", substitution, card, any line, the bar that follows the scroll), with the lines, lineups and numbers under it or beside it as on the match page. Finished, it is the pelada match page's order: scoreboard, place and times, then what is missing, reviews and media, then lineups, numbers and the lines, and taking it out at the foot.
- **What is missing is said, one tap each** ("Complete o jogo", `jogos/$matchId/-index/still-missing.tsx`): goals with no scorer and with no minute open the first of them in the line's form, a side with nobody opens the lineup editor (`Lineups` takes an `editRequest`), as does "Quem jogou?" on a game nobody ran the clock on and whose sides are still the whole rosters (no `lineup` or substitution line): saving the editor opened from there confirms both sides even unchanged, so the nudge goes; and any other line is one "+" away. Every level stays valid: the card is a nudge, gone once there is nothing to add, and it never blocks the score.
- **The game sheet keeps the plan** (when, where, between whom, postponing, W.O., abandoning, the decider of a level tie, taking it out) and no longer enters a result: it leads to the page ("Começar o jogo ou lançar o placar", "Abrir o jogo ao vivo"). Its "Desempate" (`-shared/decider.tsx`, C12.48) is also shown on the page once the game is finished.
- **"Fim de jogo" asks first on a championship** (a small dialog naming the score), unlike a pelada's: `reopenMatch` is refused for a championship game, so a slip would end it for good.
- **The live bar** sticks at the top of the page's own column (`barHost`), not over the window: inside the hub it must clear the rail and a side panel. The pelada's board, which owns the window, keeps it fixed.
- A bare score is a start, its goals and an end, each confirmed: the page holds the live board back until the last write, so it does not flash.
- Team names on the game page lead to the championship's team page for the group's people; the game's media show on its page and a line can carry photos or videos; the media scope's games link to their pages; the data assistant's games link to their pages.
- **"Avalie quem jogou" about one game** (`ReviewsCard`, the pelada's card generalized, `about: { kind: 'match' }`), on a finished game's page for the group's people.

## 12. Quality gate

Every change passes all of this, locally and in CI, from the first commit:

- Strict type-check; lint bans on raw colours, sizes, spacing and hard-coded strings; module-boundary rules.
- Unit tests for `@repo/domain`, with simulation tests for the balancer and competition engine.
- Contract tests against the mock.
- Every component registered in the dev catalog with all its states, covered by Playwright visual-regression snapshots in the four themes.
- Automated accessibility checks (axe) and token contrast checks.
- Playwright end-to-end tests for key flows, starting with invite link → confirm.

Repo rules for agents (`CLAUDE.md`, the design system packaged as a skill) state these rules up front.

## 13. Language and strings

- Code, schemas, commands and API fields are in English, using the glossary below.
- All user-facing text lives in `@repo/i18n` as ICU messages with typed keys, pt-BR only at first. Library: FormatJS (`react-intl`).
- Messages are split by area (one file per area in `packages/i18n/src/messages/pt-BR`, each id in exactly one). The web build puts each area in the chunk of the code that names its ids, and that code adds it to the app's one message store when it loads (`apps/web/vite/messages-by-area.ts`, `apps/web/src/lib/messages.ts`), so a screen's messages arrive with the screen and are there before it renders, on the server and in the browser. `MessageKey` still covers every area. (2026-12-03)

**Unverified**: FormatJS behaviour on React Native.

### Glossary (seed)

Only the first four mappings were explicitly agreed; the rest are taken from the spec's domain model and need confirmation as they are used.

| Term in code | Meaning |
| --- | --- |
| `Session` | One match day: a pelada in the UI and in URLs (`/app/pelada/…`). Never "jogo", which is a match |
| `MonthlyMember` | Mensalista |
| `DropIn` | Avulso |
| `Ledger` | Caixa: the track-only record of fees, expenses, debts and payments |
| `Party` | Who money moves between: a player, or the group's `pot` |
| `Pot` | The group's own money (o caixa), kept by the organizers |
| `Expense` | Money spent, by one party, divided into shares among parties (despesa) |
| `Share` | One party's part of an expense, in centavos |
| `Attachment` | A file attached to an entry: a receipt, a Pix comprovante |
| `Pool` | Rateio: a named set of people who share expenses apart from the pot, such as a churrasco (Splitwise's group) |
| `Player` | The person in the game; global identity; may have no account |
| `Account` | A verified login linked to a Player |
| `Group` | Root entity; a set of people who play together. It has no format or team size: those are its court's (`Play`) |
| `Membership` | A Player's role and rating within a Group |
| `Match` | The shared atom produced by sessions and championships |
| Extra time (`period`) | Prorrogação: play after a level game, its goals in the score. With `goldenGoal`, gol de ouro: the first goal ends it |
| `Shootout` | Disputa de pênaltis ("shoot-out" for society's running kind): kicks after a level game, shown apart from the score |
| `Kick` | Cobrança: one kick of a shoot-out; never a goal |
| `Decider` | Desempate: what settled a level game, a shoot-out or a call (penalties nobody counted, or lots) |
| `RotationRules` | Rodízio: how a group, or one pelada, usually changes match (rule, draw, win limit, who leaves, who enters). They only prepare the next match (section 18) |
| `NextChange` (`out`, `in`) | "Sai" and "Entra": who gives a place and who takes one in the next match. In the day's flow these words replace "reforço", which stays the name in the record of the past |
| `Lineup` | A formation, its slots and a bench. A match keeps one per side: who actually played it |
| `SessionTeam` | A team of the day and whoever is in it right now. Throwaway; history never reads it |
| `MatchSide` | A team as it lined up for one match: name, colours and lineup, copied into the match |
| `Substitution` | An event that changes who is on the pitch (in, out, swap or trade of places) |
| `BoardTeam` | A session team as the board stores it: the sheet, the column's place and the order of its cards |
| `Performance` | How someone did in one match, derived from what was logged; feeds nothing |
| `Stage` | One part of a championship: a league, groups or a knockout, with where its teams come from |
| `Ruling` | A decision about a championship that others act on: a withdrawal, points taken, a draw of lots, a void |
| `Walkover` (W.O.) | A match event: who did not come; the stage's rule gives the score |
| `OwnGoal` | A match event: a goal into one's own net (gol contra). Stored on the team of whoever put it in; counts for the other side; credited to nobody |
| `CardColour` | Yellow, red, and a group's own colours (blue, green, white). Only yellow and red feed suspensions and tiebreakers |
| `Moment` | A match event that tells without counting: a chance, a save, the woodwork, a missed penalty, a foul, an injury, a piece of skill, a highlight, a comment |
| `Markdown` | Text people write with a reduced Markdown syntax, stored as its source (section 23) |
| `Abandoned` | A match event: the game stopped before its end, and what it is worth (pending, resume, replay, stands, awarded) |
| `Suspension` | Games a player sits out after cards or a ruling; derived, never stored |
| `Referee` | Someone who referees a championship's games, optionally tied to a team |
| `Series` | A league of divisions played season after season; each championship is one division of one season |
| `LogEntry` | One line of a championship's history: who did what, as data |
| `SessionTally` | The day's goals logged without matches (só os gols do dia) |
| `LoggingReview` | What an organizer could complete or check in a pelada's or championship's log, and its 0-100 logging score; a projection (assistente de dados) |
| `NextMatchPlan` | What was said about a session's next match: overrides of the proposal, resolved when the match starts, gone once it does (próxima partida) |
| Day's line | Who is playing, who is next and who is outside, in the order they come in (a fila, "de fora"); derived from the matches' sides, never stored |
| Loan | Someone playing one match for a team that is not theirs: a reforço marked on that match's side at kick-off, never a board move |
| `reinforcements` | Reforços: who of a side or team is lending a hand to a team that is not theirs; a mark, never a team (section 18) |
| `MatchTimes` | A match's planned and real start and end, as one value |
| `Attributes` | An organizer's 0 to 100 view of a player in a group (atributos) |
| `Rating` | The number used for teams: attributes, peers and results blended (nota) |
| `Review` | One person's dated view of a player's level in a group (avaliação): a main score and optionally attributes, maybe about a pelada, a game, a championship or one of its days (`ReviewAbout`) |
| `AttributeChange` | One line of the append-only log of attribute edits: before, after, who, when, and the save (`batchId`) it was part of |
| Attribute snapshot | A player's attributes as saved at a date, projected from the log: one per save, or one per burst of live edits |
| `OverallChange` | How a player's overall moved the last time the organizers changed it (projected) |
| `Position` | Where a player plays, one of the thirteen Brazilian positions (GOL, ZAG, LD, LE, VOL, MC, MEI, MD, ME, PD, PE, SA, CA). Optional on a player (2026-12-06): none is assumed |
| `Line` | The broad line of a position (goalkeeper, defender, midfielder, forward); derived with `lineOf`, never stored. Ratings, the balancer and lineups read it |
| `Playstyle` | What the organizers say a player is known for in a group, at most three (habilidades); feeds nothing. One of a fixed catalog, or a `CustomPlaystyle` the group wrote for that player (its own name, a line about it, an icon from `PlaystyleIcon`): its text is the group's, stored and never translated |
| `Tie` | An organizer's "play together" or "keep apart" about two players (afinidade) |
| `Court` | One court of a venue (a campo in the UI), with its format, team size, surface and roof. The one place a format and a team size are set |
| `Play` | What is played somewhere: the format and the team size, read from a court (`play.ts`, section 21) |
| `Team` | Persistent team, referenced when it adds meaning (championships) |
| `EntryPolicy` | Composable trust requirements for a context |
| `Invite` | A limited-use, expiring link carrying its own requirements |
| `OpenCall` | A vaga: a group asks the network for a player for a session or a championship team, or for teams for a championship |
| `PlayerAvailability` | "Livre para jogar": a player says when and where they can play; the only way an organizer outside their groups can invite them |
| `NetworkCard` | What someone outside a player's groups may know of them; never a group's own numbers |
| `Venue` | A place with courts (a local in the UI), shared by every group that plays there |
| `UsualSlot` | One of a group's usual days: weekday, time, venue and maybe a court (dia de jogo). The first is the main one |
| `VenueChange` | One line of a venue's edit log: who changed which part, and when |
| `Club` | The business that runs a venue once it claims the venue's page; its managers are accounts (section 25) |
| `Booking` | A court held for a span of time, for a group or for the venue itself (reserva) |
| `CourtRate` | One line of a venue's price list: weekdays, a span of the day, maybe one court, a price per hour |
| `VenueStaff` | Someone who works at a venue, as its page lists them; not an account |
| `VenueMedia` | A photo or video of a venue itself or of one of its courts |
| `Media` | A photo or video of a pelada or a championship (mídia): its file, what it is about, the match and lines it shows, who is in it |
| `MediaFile` | The uploaded bytes of a photo, a video or a video's poster frame |
| `MediaNote` | A note pinned to a place of a photo or video and, on a video, to a stretch of time |

## 14. Hosting and operations

**What is true now (2026-12-07, docs/backend.md):** the first real API is not a separate service: it is server routes of the web app (`/api/v1`, `/api/admin`), meant for Vercel with Neon Postgres, and PGlite in a folder for local development (`DATABASE_URL=pglite://...`). No worker, queue or telemetry yet; the operator works through `apps/web/scripts/backend.mjs`.

- **Web**: Vercel, with a preview deployment per pull request and a stable private URL from the main branch, behind deployment protection until the name is cleared. Source on GitHub.
- **API and worker**: Docker containers on AWS ECS Fargate in sa-east-1, defined as infrastructure-as-code (Terraform or SST, not chosen).
- **Background jobs**: Postgres-based queue (pg-boss or Graphile Worker, not chosen) behind a small interface, enqueued in the same transaction as the state change.
- **Observability**: OpenTelemetry traces, metrics and structured logs, with a correlation ID on every command from client to outbox; Sentry for errors.
- **Product metrics**: the north star and retention metrics are computed from domain events in Postgres. PostHog is used only for UI funnels. Analytics events carry IDs, never names or phone numbers; minors' accounts are excluded from third-party analytics. The UI emits funnel events to a no-op adapter during the mock phase.

Rejected: simpler container platforms (Fly.io, Railway); serverless functions for the API; Redis queue; SQS; a workflow engine as the starting point.

**Unverified**: that the worker needs a direct (non-pooled) Neon connection because the pooler does not support `LISTEN`.

## 15. Native app

A full screen-by-screen port of the web app in Expo, with native components per the spec's design system. It reuses `@repo/domain`, `@repo/api-client`, `@repo/i18n`, the tokens and the TanStack DB collections; only views are rebuilt.

Rejected: a WebView shell; native for some surfaces with web links for the rest.

## 16. Pix provider research (2026-11-21)

No provider is chosen yet. Findings from public documentation; fees and several eligibility points need confirmation from each provider's sales team.

**Regulatory constraint that changes the product.** Pix Automático can only be received by a legal entity with a CNPJ active for at least six months (Resolução BCB 360/2023, as reported by Celcoin, Caixa's FAQ and Asaas; the current text on the Central Bank's site was not read). Individuals can pay by Pix Automático but cannot receive it. Since most organizers are individuals, the spec's "Pix Automático for monthly fees" works only for organizers with a qualifying CNPJ (MEI included). For the rest, monthly fees must be ordinary Pix charges issued on a schedule with reminders.

| | Asaas | Efí | Woovi (OpenPix) |
| --- | --- | --- | --- |
| Payee model | Each payee has its own Asaas subaccount with its own balance; the parent account must be a CNPJ | Each payee must hold an Efí account | A subaccount is a name plus a Pix key with a balance; the key need not belong to a Woovi account |
| Individual (CPF) payees | Implied by the API (birth date field "only when individual"); not stated outright | Examples identify recipients by CPF and account; not stated outright | Not stated |
| Split | To other Asaas accounts by wallet ID, no recipient limit; Pix not mentioned in the split FAQ | Pix split only between Efí accounts, 20 at most | Split Pix advertised with no extra fee |
| Refund of a split charge | Transfers to recipients are reversed | Not possible once passed on | Not found |
| Payout to payee | Balance sits in the payee's own account | Lands in the payee's Efí account | Withdrawal is an API call sending the full balance to the Pix key |
| Pix Automático | Legal entities only | Requires an Efí business account | Offered; details not found |
| Start-up limits | Evaluation period: 10 subaccounts, R$ 2,000 in charges each, 60 days, until regulatory approval is requested | Not found | Not found |

Not verified at all: Pagar.me (recipients and split exist; CPF and Pix rules not confirmed), Mercado Pago (marketplace split through seller OAuth; Pix support in split not confirmed).

**Assessment against "no custody, ever":**

- **Asaas fits the structure best**: each payee's money sits in an account of their own. The cost is onboarding: every organizer and goalkeeper opens and verifies an Asaas account before receiving.
- **Woovi has the lightest payee onboarding** (a Pix key), but balances sit in subaccounts under the platform's account until a withdrawal is triggered. Whether that counts as the platform holding money is a question for the lawyer.
- **Efí** requires every payee to be an Efí customer and cannot refund split charges, which conflicts with refunds for cancelled sessions.

**Leading candidate: Asaas**, pending answers from Asaas on: individual subaccount holders, split on Pix charges, subaccount and per-Pix fees, and the approval process that lifts the evaluation limits. Woovi is the alternative if counsel accepts its subaccount model.

**Consequences for the money screens:**

- A "connect your account to receive" step for each payee, with a pending-verification state.
- Monthly fees as scheduled Pix charges by default; Pix Automático shown only to organizers with a qualifying CNPJ.
- Refund behaviour depends on the provider and must be settled before the refund flow is designed.

## 17. Open items

- **Pix provider decision**: confirm the open points in section 16 with Asaas (and Woovi), and take the no-custody question to the legal review.
- Real-time signal vendor.
- KYC provider, and gov.br login as a cheaper alternative.
- File storage provider.
- Verify the items marked **Unverified** above.
- Confirm the PowerSync single-write-path invariant (section 9).
- Review the 7Fut code for parts worth porting (from the spec's checklist; not discussed in this interview).
- Infrastructure-as-code tool and Postgres queue library.
- Session model (section 18): two matches at once in one session; correcting the order of matches entered afterwards; minutes played.

## 18. Sessions, teams and matches

Decided 2026-11-22, when the session (pelada) was designed. The most abstract view of a session is **many matches, different teams in each**. The easy day (one match, fixed teams) is the special case, not the model.

### Teams now and lineups then are different data

- A **SessionTeam** is mutable: a team of the day and who is in it now, the column's place on the board and the order of its cards. Card order is for reading only: where someone plays is the lineup's, so re-ordering cards never changes a position.
- A **session match** carries a **copy of both sides** (name, colours, lineup) taken when it starts or is recorded.
- **Only colours identify a team (2026-12-03).** There is no bib (colete) any more: a team is its id, its name and its colours. **A team's colours are its shirts** (2026-12-03): an ordered list of up to three, the first being the one it wears by default and the others alternatives for a clash. They are never worn together: badges, markers and score buttons show only the first, and no screen draws a mix. Absent means none of its own, shown plain. Against a side whose shirt is its own default, a team changes into its first alternative that differs (`wornAgainst`, used by the next-match proposals and by picking two teams); with none left, the board's tips offer an alternative or a palette colour. A new team takes the first colour of a fixed palette (`teamPalette`: blue, orange, green, yellow, white, black, red, purple) that no team wears first, and that colour's name as its default name; two teams may wear the same colours, and the board's tips say so. What a bib's uniqueness used to guard (two organizers accepting the same suggestion at once) is now refused when a team is added beside one of the same name and first colour. **A match keeps the one shirt each side wore**, picked from the team's shirts or any colour: `setMatchColours` rewrites the colours on the match's copy of one side, so the team keeps its own and the match keeps what was worn. A championship game has no sides until it starts, so its colours can only change from then (2026-11-26). While a match is played, the lineup sheet's brush (`side-colour.tsx`, C14.10) changes the team's shirts (`editTeams`, `editCompetitionTeams`) and, when its first shirt changed, the one this match keeps for the side (`setMatchColours`), so the board repaints at once; matches already finished keep the shirt they were played in.
- **A team may have no name** (C9.5, 2026-12-05). `name` is optional on `TeamSheet`, so on session teams, championship teams and match sides alike, and an unnamed team stores no name: nothing stores a stand-in such as "Time 2". Screens ask one resolver in `@repo/domain` (`team-label.ts`) and word its answer at the edge through `@repo/i18n` ("Time {number}", `@/lib/team-label.tsx`): the name, else the team's **place**, from 1. A championship team's place is its registration order (`Competition.teams`, never re-ordered), so moving board columns never renumbers it; a session team's is its column on the board. **A match side keeps the place it had** (`MatchSide.ordinal`, set by `sideOf` only when the side has no name), so a past match keeps calling it what it was called then; a side from before has neither and reads as a plain "Time". Shared board and team-page components learn which place they are in from `TeamNamesProvider` (`useTeamName`): every championship and session screen wraps its body in one (`SessionTeamNames` for a day's full-screen views too), and what a screen opens in the shell's side panel, drawn above it, is wrapped to number alike (`-shared/team-names.tsx`). Sorting and search use the resolved label. Typing a blank name clears it (`givenName`), and a new championship sends no name for a team left blank. A new board team takes its palette colour's name while the palette lasts, then none. Known edges: removing a championship team shifts the places of those registered after it (a past side keeps its own); a team named "Time 2" by hand can read like an unnamed one. Saved rows holding a typed "Time N" were not upgraded: they cannot be told apart from a name someone chose.
- **A team may have a picture** (`avatar`, 2026-12-03), framed with the player photo's controls (take, choose, drop, paste, crop to the standard square) and kept as **one of the group's media files** (`mediaFiles`, owner the group), so it needs no upload path of its own: the server checks on `changeTeams` and `changeCompetitionTeams` that a new picture is an image its group keeps; one the team already had is not checked again, so putting it back always works. A match copies it with the side. Without one, a team shows its abbreviation (`teamAbbreviation`: the first letters of two words, else two letters) on the shirt it wears. A championship with no group has nowhere to keep files, so its teams have no picture. Rejected: a team photo path beside players' (`photos` are a person's, scoped by who may edit them); a group attachment (read-scoped by the caixa).
- **A group may have a picture too** (`Group.avatar`, C10.10, 2026-12-05), kept the same way: one of its own media files, set and taken away through `setGroupIdentity` (`avatar`, `null` removes), and checked the same way (an image this group keeps; the one it has is not checked again). Not on `createGroup`: a file needs its group to exist first. Since C13.20 (2026-12-06) the settings and the new group screen make it one choice, "Imagem" or "Ícone": setting a picture clears the icon and picking an icon clears the picture, in the same `setGroupIdentity` call, so the fallback under a picture is the initial. `GroupMark` draws it over the icon or initial wherever the group shows (switcher, rail and bar, hub headers, lists), so call sites pass the group row and never the picture. Both badges keep their fallback under the picture until it has loaded and go back to it if the picture fails, sized before anything loads and lazy, like a player's avatar. The share card still draws no pictures (`share-image.ts`: another origin's picture would taint the canvas).
- **A team's page compares it with another team of the day** (`?com=`, 2026-12-03): both pitches side by side, still editable, and a table of their level, strength per group of attributes and how well they know each other, the better of each row marked. Read from the session teams, like the page itself: it is about now, not about a match.
- **The board is read at the size this person likes** (C7.2.1, C7.2.2, 2026-12-04): what a card shows (`board:cards`) sets its height and, without its second row, the column's width (`cardSize`); a zoom of a few steps (`board:zoom`, 70 to 125%) scales the board alone with CSS `zoom`, not a transform, so columns lay out, scroll and take drops at the size they are seen. Both are this device's, for every board, and never part of the teams. The zoom is from tablet width up; a phone has its pinch. Campo's pitch markers have no card parts: there the zoom is the size control.
- **One board for a pelada and a championship** (C7.9.2, 2026-12-04): `-shared/team-editor/board-editor.tsx` is the whole Times tool and takes plain props; a thin wrapper per place (`TeamEditor` for a session, the championship's Times screen) calls its own hooks (`useBoardTeams` for the teams shown and their suggestion, then who a column adds) and owns the one command that stores the teams, `editTeams` or `editCompetitionTeams`. A `BoardPlace` (`session` or `championship`) says where a team's page lives (`TeamPageLink`); only a session has attendance and its own page. The team page (`-shared/team-page/team-page.tsx`) is shared the same way, with what only one place has (its matches) as a slot.
- **Every column and pitch can add someone** (C7.2.4, C7.2.8): "Adicionar jogador" (`BoardAdding`, `-shared/team-board/adding.ts`) is at the foot of each Quadro column, the people waiting included, and under each Campo pitch and its people waiting; Campo's waiting area names "Lista de participantes" in words. Someone the group does not have yet comes through its "Novo jogador" (C8.1, 2026-12-04), which opens the group's own add-person sheet (the one on Jogadores, with the name typed so far already in) rather than creating a bare name: one way to add a person, with position, photo and ratings. Each person the sheet adds ("Adicionar e continuar" too) goes to that column: on a pelada answered "in" and then moved once the day lists them; on a championship signed up, or moved into the team once the board knows them.
- **The board's Campo view has the team page's controls, lighter** (2026-12-03): people are placed freely on every pitch, a pitch's badge edits the team's shirts, the team menu (shared with the Quadro view) changes its picture and opens the team's page compared with another, and a selected player can be compared with the next one tapped, in the side panel. A pitch's formation control also switches between the team's formations and adds one (2026-12-04); which is the default and removing one stay on the team page, where there is room for them.
- **A match's numbers mark who was better at each** (2026-12-03): the better side's count is ringed in the shirt it wore in that match (the match's own colours, else the team's), a plain ring for a side without colours, and says so to screen readers. Better is more goals, assists, chances, saves, woodwork, skill, highlights and green cards (fair play); fewer own goals, yellow, red, blue and white cards, fouls and missed penalties. Substitutions and injuries mark nobody, nor does a tie.
- Team names on match screens (the scoreboard, the bar over each half of the pitch, the numbers' columns), lists and the scoreboard lead to the team's page in the session while that team still exists, and only for the group; otherwise they are plain text. The page shows the team as it is now, not as it played. The resenha is the exception: there a team's name opens how it played that day beside the screen (its record, its matches, who wore it, read from the matches' own sides), for anyone who may see the resenha but a visitor (2026-12-03).
- Nothing about the past reads session teams. Stats, claims, the recap and "who played together" use `sideStart`, `sideNow` and `participantsOf`.
- A fix to a past lineup is an appended `lineup` event. Substitutions apply on top of it.
- **A side changes during its match through `substitution` events** (2026-12-06, C13.6, `docs/design/day-teams.md` section 3), in a pelada and in a championship alike, live or afterwards. Each carries one `LineupChange`, replayed over `sideStart` by `sideNow`: `swap` (one leaves, one comes in), `out` (leaves, nobody comes in), `in` (into an empty place), `position` (two on the pitch trade places), `arrange` (the same people on the pitch in a new formation, place or free spot; it holds exactly who is on the pitch, else it changes nothing, and never touches the bench) and `join` (joins the side's bench: a late arrival on a full side). A change whose cause was undone changes nothing. None of them moves the board or a roster: "Fica no time" (a board move) is still the only way to make it last. One command, `recordSubstitution`, optimistic; the server checks that whoever comes in or joins may play and is not on the other side's pitch, and that an arrangement holds exactly who is on the pitch.
- **One sheet, in every match** (C13.6): "Troca" on the live screen, the shirt button beside each team of the scoreboard and "+ lance > Substituição" open `LineupSheet` (`-shared/match/lineup-sheet.tsx`, replacing the two-list substitution sheet): the side's half pitch (tap one then another to trade, an empty place to move, the grass to stand there, someone below to swap; arrow keys move the selected player), the formation, the bench, who is outside (a pelada's line in its order, a championship's roster) and, folded, the other side's bench or anyone as a reforço. A full side asks "No lugar de quem?" or "Fica no banco". Each tap is one event; "Pronto" only closes. The way back is the board's "Desfazer" or the line's bin. The story (the match page's timeline) tells a new formation as one quiet line and leaves a move within the same formation to the log (`formationChanges`).
- **A side that stays does not carry whoever was taken off** (C13.6): `swap` and `out` put the person who left on the side's bench for that match. When the side stays for the next one, `resolveNext` keeps on its bench only who started there or joined it; the others are outside again, in the line.
- A **Lineup** is one value: formation, one nullable slot per place, bench. Membership and position cannot disagree.
- **People stand where they are put; the zones number the formation** (2026-12-03, `pitch-zones.ts`). A lineup may carry `spots`, one per slot, in the team's own frame: `x` 0 to 100 from its left touchline, `y` 0 to 100 from its own goal line to halfway, whole numbers. The half is cut into the goal (`y` < 12, the goalkeeper's only) and five depth bands, which are the lines a formation counts (defence 12-32, holding 32-46, midfield 46-62, attacking 62-76, attack 76-100), and three lanes (left under 30, right over 70). Each zone is one of the thirteen positions:

  | Band | Left | Centre | Right |
  | --- | --- | --- | --- |
  | Attack (76-100) | PE | CA, or SA below 82 | PD |
  | Attacking (62-76) | PE | MEI | PD |
  | Midfield (46-62) | ME | MC | MD |
  | Holding (32-46) | ME | VOL | MD |
  | Defence (12-32) | LE | ZAG | LD |
  | Goal (0-12) | | GOL | |

  The formation is how many stand in each band, empty bands left out, so moving someone renumbers it (three at the back, one holding, one ahead, one up front is 3-1-1-1). After every move the places are put back in order (the goal, then by band from the back, each from the left), so slot order follows where people stand and everything that reads slots (lineups, substitutions by player id) is unchanged. A move that would put more than five in a band is refused. Without spots a formation is laid out in its bands (`defaultSpots`; one line in the midfield, two in defence and attack, three in defence, midfield and attack, four skip the midfield, five use all), and every formation the app offers lays out and reads back to itself. Spots that disagree with their formation (a writer changed the formation and left them) are not read, never refused; writers that change the formation drop them. Calibrated on the positions the Fut Macacos group placed in its earlier app: their 7-a-side 3-2-1s keep both midfielders in the middle band. Placing is drag (a mouse from anywhere on the player, a finger after a hold), or tap the player then the grass, or the arrow keys on the selected player (a run of presses is one command); dropping on another player still trades places. While someone is placed, the zones and their positions show on the pitch.
- **A team keeps several formations** (2026-12-03, `team-formations.ts`). The lineup is the one in use; `BoardTeam.formations` stores only the others and where the lineup's own sits among them (`at`), so the formation in use is never stored twice and every writer of `lineup` (a match start, rotation, a balance) stays correct without knowing about the list. The first of the list is the **default** unless `formations.noDefault` says the team has none (C3.31, then `saved` may be empty): a fresh arrangement of the team (a suggestion or balance) lines up in the default and keeps the others, or keeps the one in use when there is no default. Any formation can be removed while one is left (the lineup always has a shape); removing the default leaves none rather than promoting another nobody chose. Players keep their slot index across formations. The list is read tolerantly (an index past the end is the end; a formation of another size is left out), never refused, so an edit made elsewhere cannot make a team unreadable. Up to six (`maxShapes`). Matches copy the lineup only. Edited on the team page, live like any team edit; the board's Campo view switches and adds formations from each pitch (C6.5).
- **Correcting a match's lineup picks from its team's formations** (2026-12-04, C7.6.1). While the side's team still exists and plays the side's size, the correction lists the formations the team keeps (the default starred): picking one changes only this match's lineup, the same people in the same slots. A formation added there, or the shape the lineup was dragged into ("Guardar ... no time"), is also kept by the team (`keepFormation`: appended without switching, so the team's own lineup, the present, stays as it is), and the one in use can be made the team's default. Those are team edits, live through `editTeams`; the lineup stays a draft saved by `correctLineups`. A side whose team is gone, or of another size, gets the plain size and formation. The control (`KeptFormations`) takes the list and three callbacks, so a championship roster can use it.
- A player may be in two session teams (the floating goalkeeper), never on both sides of one match.

Who counts as having played: the whole squad of a side until a substitution is logged, because rolling substitutions usually go unrecorded; from then on the starters and whoever came in. Only `swap`, `in` and `out` are substitutions in this sense (`isSubstitution`): a trade of places and a new arrangement say nothing about who played, and someone who joined the bench is squad. On a side with a bench and a logged substitution the lineup sheet says who counts ("Jogaram: 8 de 10") and marks each reserve "não entrou"; tapping one logs that they came in (for someone, or "Não sei", an `in` that moves nobody on a full side and still counts them). Minutes stay the whole match for each participant.

Rejected: matches pointing at session teams by id (the first model: every re-mix rewrote who played earlier matches); a new team row for every mix (dozens of teams a night, and still mutable).

### Detail is derived, never chosen

There is no "simple mode". A day sits wherever its data puts it and can move up at any time:

| Level | What is stored |
| --- | --- |
| Total | A `SessionTally` with a number |
| Total and scorers | The same, with goals per player |
| By match | A finished match and one `goal` event per goal, scorer optional |
| Complete | Lineups, a scorer and a minute on every goal; assists, cards and substitutions as wanted |

- **A tally covers the whole day, matches included.** Readers take the larger of tally and matches, per player and in total, and never add them.
- **`minute` is optional and never inferred from when an event was typed in.** It is read off the clock only while a match is being played.
- A match entered afterwards has no start time. Matches are ordered by start, else by when they were entered.
- **Lineups are never guessed afterwards.** After a rotation, entering a result defaults to "score only": a wrong lineup silently credits the wrong people. The one exception is "Partida" (below), which starts on two teams picked by hand: the teams are what it asks, their squads are shown before saving, "Só o placar" is one choice away, and its screen corrects the lineup.
- A match logged with no lineup can have its goals claimed, and confirmed, by anyone who was at the session.
- **Two ways to write a match down afterwards** (2026-12-04): "Placar de uma partida" (the score, with scorers and who played if known) and "Partida": pick who played (two of the day's teams, by badge and a search), then the match is recorded with no goals and its own screen opens to log the lines, their minutes and the rest there. Both are `recordMatch`; the second reads 0-0 until goals are logged, as any match with no goal lines does. Both sheets are wide from a tablet up (the score beside who played) and a bottom sheet on a phone. Their place line ends in "Editar locais" for who may change the places, which opens the places sheet over the form; a place taken out meanwhile is no longer chosen.
- For "games played" in entry policies, turning up to a finished session with no recorded matches is one game. Otherwise groups that keep it simple could never meet such a rule.
- A match recorded by mistake is `discarded`: kept and counted nowhere.

Rejected: a per-group or per-session recording mode; a stored score for lazy results (a second source of truth for the score).

### The next match is a plan (2026-12-05, C10.7)

Teams change during a day: a short team borrows to play, the winner stays, people outside come in, someone arrives late. The model of the past does not change for it (a session team is the present, a match's sides are the past, no team versions); what is new is that **the next match is a thing**, shared and prepared before the whistle. The design is `docs/design/dynamic-teams.md`.

- **The proposals** (`rotation.ts`). `proposeNextMatches` turns the matches played into options, the likeliest first (a side stays, both out, remix, rematch; the side that lost staying is offered last), and `repeatMatch` brings back an older one. Who rested longest enters first, then who played least; ties are broken by who ended the last match on the bench and then by a stable hash (`byTurn`). Nothing starts by itself and every proposal is editable.
- **The day's rules choose the default** (below, "Rotation rules"): which proposal is selected and whose names are listed when the step opens. Until 2026-12-06 the default was the day's habit (`habitOf`, what the last change of match was); it is gone, because the group now says its house rule once.
- **A short team is still that team.** Any team of the board with one free person can come in; it keeps its id, name and shirt and is completed for that match. Who completes a side, in order: people outside with no team, people of teams that are outside, then those who just played, fewest games first; a goalkeeper only if the side has none, otherwise last.
- **A borrowed player is a reforco of that match, marked without anyone asking**: whoever is on a side without being of its board team goes into the side's `reinforcements` (`withLoansMarked`, applied to every pair a match starts or is recorded with). The board is not touched.
- **A loan never leaks into the board.** `keepAsTeams` is true only when the teams themselves changed: a mix, or a team made of the people outside while no side carries a loan. Then nobody is borrowed (they are the team) and a side carries only the marks its board team already had; the server refuses a `keepAsTeams` side that marks anyone else, on `startSessionMatch` and `recordMatch` alike. With no team to come in, the line and the losers wear the shirt that goes out as loans, so the board no longer churns every match.
- **A loan lasts while the borrowing team stays on and the lender is not playing.** A side that stays keeps its lineup, loans included. When the lender itself comes in, its people go back to it (a team coming in has first call on its own people, wherever they just played) and the staying side is completed again, unless a pick keeps them.
- **The rematch reads the board** for teams that still exist, so a swap made on Times between two matches is in it; the last side is read only for people the board places in neither team.
- **A team of the people outside** ("Time de fora"): when the people with no team make half a side, they can come in as a new team (a free palette colour, no name). Its id comes from the caller (`RotationInput.outsideTeamId`), as every id does.

**The plan** (`next-match.ts`, resource `nextMatches`, at most one row per session, keyed by `sessionId`):

- **A suggestion is not data.** With no plan stored the next match is the proposal. The first change stores a `NextMatchPlan` holding only that change: `rule`, `stays` (after a draw, or against the rule), `entering` (the teams coming in), `picks` (people named for a side beyond its own team), `out` (people kept out of this match), `draw` (how many times "Sortear de novo" was tapped, so a random choice of who leaves is the same on every device), `outside` (the id the team of the people outside takes, once someone asked for one) and `sides` (both sides spelled out by hand, which win over everything else).
- **Resolved late** (`resolveNext(plan, input)`). Between matches the result is concrete. While a match is being played it is resolved as if that match had ended, and "winner stays" with nobody named to stay has an open side (whoever wins) and open places on the team coming in (filled from whoever loses): the two outcomes are resolved and what they share is what is known. This is why the plan is overrides and not two team sheets: before the whistle nobody knows who lost.
- **Read tolerantly**: a pick for someone who left or for a team that is not playing, an `entering` team that was deleted, a `stays` for a team that did not play, people of `sides` who left: ignored, never refused. A plan cannot make the next match unstartable, so the server checks nothing in it against the day.
- **It lives one match.** `startSessionMatch` deletes it; `recordMatch` neither reads nor clears it, so a match written afterwards never takes a guessed lineup from it. It is not a setting and never applies twice. A day that finished may keep a last plan nobody reads: readers ignore it once the session is finished.
- **Written by `planNextMatch`**: `{ sessionId, before, after }`, compare-and-set like `changeTeams` (`sameNextPlan`; no plan and an empty one are the same), permission `board.operate`, refused once the session is finished or cancelled. `startSessionMatch`'s input is unchanged: the client sends the resolved sheets, so the server still never guesses a lineup.
- **Its own resource, not a field of `Session`**: the read barrier is per resource (section 19), so an optimistic plan edit in flight would hold every read of `sessions`, which nearly every screen reads; and the plan is written under `board.operate`, while most of `Session` is the organizers' settings.
- **In the web app** the plan is read by `useNextMatch` and only by the live match-up (`useLiveMatchUp`); the forms that write a match down afterwards keep their own unshared state (`useMatchUp` alone) and their "never guess a lineup" default.

**The day's line** (`day-line.ts`), derived, never stored: `dayLine` says for everyone of the day whether they are playing, in the next match or outside, and for those outside their turn (the order of `byTurn`), how many games they have today, for how long they have been out, their board team and whether they are lent. `teamLine` lists the teams off the pitch, longest rested first, with how many of their own people are free; `streakOf` counts a team's wins in a row and `byMostPlayed` orders people by games today (both read by the rotation rules); `teamStory` is a team over the day, read from the sides that wore its id (who was in, who was a reforco, who changed since its match before). On a day with no lineups none of it exists: the functions return empty.

**On the screens** (built 2026-12-05; one surface since 2026-12-06, C13.5): the next match is changed in one place, the full-screen step `NextStep` in `pelada/-shared/next-match/` (below, "A card and a full-screen step"), and every screen of the day opens the same one. Dia do jogo shows the next match's card between matches (its sides, "Sai", "Entra", the start and the button to the step) and, while a match is played, the "Próxima" row under "Fim de jogo" on a phone and the card beside the match where there is room; Times shows the `DayStrip` (agora, próxima, de fora) above the board, which opens the step (the side panel it used to open is gone: one surface, decision 5 of `design/day-teams.md`), marks each column (jogando, próximo, fora há N), marks a lent player's card with where they play, orders the waiting column by the line and can start the match from the step's footer. The overview's strip and "Por partida" open the step too, and `/placar` names the next match. Whoever may not run the board sees all of it read-only. Nobody is told about themself: the `CallOut` sentences ("Você fica", "Você entra", ...) were removed on 2026-12-06 (C12.37), since the step is the organizer's and the names under "Sai" and "Entra" already say it. The day's table leads with the players' table on a day whose teams did not hold (`dayTable.stable`), and a team's page tells its day match by match (`teamStory`).

**The same teams are the same people**: on a rematch a loan stays while its team stays on, someone moved on the board from the other side comes with the move, and someone of the team who sat the last match out only takes a place that is free. A side with two loans is never proposed seven against five.

**The Times tab has two views** (2026-12-06, C13.7, `design/day-teams.md` section 1): "Agora" is the board as it stands (the present, editable, with the day strip), and "Por partida" is every match's two teams as they played, read-only. The second is a projection, `dayTeams` in `day-line.ts`, over the matches' own sides: by match and by shirt, with who came in and who left since the shirt's match before (a match with no lineup says nothing and is skipped as "the match before"). Nothing new is stored, and who was outside during a past match is not shown, because presence has no times. The switch (`?ver=agora|partidas`, in the pelada's wrapper, never in `BoardEditor`) appears with the day's first match; once the day is over the tab opens on "Por partida" and the board is labelled "Como terminou". A day with only a tally has no matches and shows only the board. A side that has no column (picked by hand for one match, or a team since deleted) can be kept as a team by whoever runs the board ("Guardar como time"): an ordinary `editTeams`.

### Team drafts (2026-12-06, C14.11)

A draft is a sketch of a day's teams that is kept: someone makes ten and at some point picks the fifth. The design is `docs/design/day-teams.md` section 7.

- **It is stored, and it is only teams** (`TeamDraft` in `team-draft.ts`, resource `teamDrafts`): `BoardTeam[]`, a number given once, an optional name, who made it and when. Who waits is never stored: it is whoever is present now and in none of its teams. Nothing reads a draft but the Times tab: not a match, not a statistic, not the next match.
- **Using a draft is `editTeams`**, compare-and-set against the board as seen, and nothing else: there is no "apply" command. A draft's team with the id of a team of the day is that team changed (a draft started from the day's teams keeps their ids, so a shirt keeps its day); the rest is removed or added. It is allowed with a match live: sides are a copy, so only the present changes.
- **Nobody is dropped silently.** People of a draft who are not present stay in it, are counted on its row and on the board's own warning, and are named in the question before it is used; they are left out of the day's teams, never out of the draft (`checkDraft`, `draftForDay`).
- **Shared by who may operate the board** (`board.operate`): they see and change every draft of the day; nobody else is shown any. The mock server does not scope reads; the real API must.
- **Live, like all team management**: `createTeamDraft`, `changeTeamDraft` (compare-and-set per team, as `changeTeams`), `renameTeamDraft`, `removeTeamDraft` and `restoreTeamDraft` are optimistic and never refetch on success. Removing is a tombstone, so the "Desfazer" toast puts the draft back as it was.
- **On the screen** an open draft takes the board's place at `?rascunho=<id>`, on the same `BoardEditor`, under a banner that says it is a draft. What is about the real day (the day strip, the day's marks, marking absent, adding people from a column) is not drawn over a draft.
- **A championship keeps drafts too** (2026-12-07, C16.18, `day-teams.md` 7.8): `TeamDraft.context` is a day or a championship; `createCompetitionTeamDraft` makes one for who has `competition.manage`, and the other draft commands work on either by id. Using one is `changeCompetitionTeams`, and only as a change it accepts (`competitionDraftProblem`): a team that may no longer leave stays, no new team once none may join, the championship's size, nobody new on a roster after registration. The screens share `routes/app/-shared/team-editor/drafts/*`.

### Rotation rules (2026-12-06, C12.37, C12.31)

A group says once how it usually changes match, and a pelada may differ. The design is `docs/design/next-match-rules.md` (its section 8 holds the product owner's answers, which win over its recommendations).

- **Five rules** (`rotation-rules.ts`, `RotationRules`): `rule` (`winnerStays`, `bothOut`, `rematch`; "Misturar tudo" stays a choice for one match), `draw` under winner stays (`longerLeaves` the default, `newerLeaves`, `bothOut`, `ask`, `penalties`, `goldenGoal`; the last two settle the draw on the pitch, C12.47), `winLimit` (optional, 2 to 9 wins in a row), `leaves` (`byHand` the default, `mostPlayed`, `random`, `longestOn`: most matches in a row on the pitch) and `enters` (`line` the default, `byHand`, `leastPlayed`, `random`).
- **Stored on the group and, optionally, on the session** (`Group.rotation`, `Session.rotation`, both optional). `rotationRulesOf(session, group)` is the one reader: the day's own, else the group's, else `defaultRotationRules`. Nothing is copied into the session when it is scheduled, so a day left alone follows a later change of its group; a day with rules of its own keeps them. Written by `setGroupDefaults({ rotation })` (live, on the group's Sobre page, block "Rodízio") and `setSessionRules({ rotation })` (`null` goes back to following the group; the fourth part, "Rodízio", of the pelada's settings form). No new command.
- **Rules only prepare.** `resolveNext` takes them in `RotationInput.rules` and returns, beside the sides: `needs` (what the screen still asks), `notes` (a rule that decided something or could not, one line each) and `changes` (who leaves and who comes in, by shirt: the "Sai" and "Entra" rows). Every tap on the step is still a `NextMatchPlan` override for one match, and nothing starts by itself. A match written down afterwards uses `recordRotationRules`, which never choose anyone.
- **Who leaves is owed, never a side over its size.** When more people come in than a side has places, the entrants who do not fit are `queued` and the side owes as many leavers (`needs: leaves`). By hand, nobody is listed: the organizer taps who leaves and each tap seats one entrant in the place freed (`substituteInto` in `lineup.ts`: a goalkeeper into an empty goal first, else the nearest line). Under `mostPlayed` or `random` the leavers are listed already (a goalkeeper last) and a tap on a name puts them back, the next by the criterion taking their place. `random` is a stable hash of the plan's `draw` counter.
- **What holds the start** (`holdsStart`, `startable`): a draw nobody decided (`stays`) and people who must still leave (`leaves`). Places still free (`enters`) and a side with nobody of the goal in goal (`keeper`) are said and do not hold it: a short side may play. The start buttons (the card on Dia do jogo, the step's footer) are disabled by `matchUp.startable` and say what is missing (`StartLabel`).
- **A draw** under winner stays: `longerLeaves` and `newerLeaves` compare when each side came on (the two that came on together fall back to asking), `bothOut` sends both out when two teams wait, `ask` selects nothing and shows "Empate: quem fica?" with the two teams and "Sortear". The coin is tossed on the device that taps and stored as `stays`, so every device shows the same answer.
- **A level match settled on the pitch** (C12.47): who stays reads `matchResultOf(...).winner`, so the winner of a shoot-out or of a golden goal stays under every draw rule, and the win limit counts it (decision 4 of `design/match-deciders.md`). A level match nothing settled under `penalties` or `goldenGoal` falls back to asking. The day table and every player number still count it as a draw.
- **The win limit**: at the limit the winner leaves and the side that lost stays to play the next in line. It applies only when a team of the board waits: with nobody waiting the winner plays on.
- **While a match is played** the three results (home wins, away wins, a draw) are resolved and what they share is shown; with nobody waiting to come in, both sides are shown whole and nothing is owed.
- **The words**: in the day's flow a borrowed player is under "Entra" and whoever gives a place under "Sai". "Reforço" stays the name in the record of the past (a team's page, a match's sides) and in "Pedir reforço".
- **A card and a full-screen step** (2026-12-06, C13.5, `docs/design/day-teams.md` section 2, replacing C12.31's panel): where the day is run the next match is a card (`NextCard`: both sides, "Sai", "Entra", the start) and one button opens "Próxima partida" full screen (`NextStep`, a dialog with its own `ToastAnchor`, a close button and the start in its footer). The step asks four things in the order they are decided (`StepBlocks`): who stays (the rules as chips), who leaves, who comes in, where each one plays (list or half pitch per device, the lineup editor one tap away). A question the rules answered shows its answer and "Mudar"; one that owes something is open. It lays out by its own width: one column, then the questions beside the sides, then leaves, sides and enters as three columns. With nothing owed the card's start is the main button, so the usual match is still one tap; with something owed the button to the step is the main one and says what it asks. The same step opens from the strip on Times and on the overview, from the row under "Encerrar jogo" and from "Por partida"; it is read-only for whoever may not run the board. It has no Save: every tap is a `planNextMatch` write. The cog opens the pelada's settings at "Rodízio" for whoever has `session.manage`.
- **Each criterion can differ for one match** (C13.5): `NextMatchPlan` carries optional `leaves`, `enters` and `count`. `leaves` and `enters` replace the day's rule for this match only (the step's chips; the day's rules are not written); `count` is how many of the people outside come in, from 0 to as many as the sides can take (more people outside than that stay outside, in order), and caps only whom a criterion brings: people picked by hand always count. More entrants than a side holds is still owed as leavers, never a side over its size. They die with the plan, like every override.
- **A tie in a criterion is drawn by lot and said** (C13.5): when `mostPlayed`, `longestOn` or `leastPlayed` cut through people level on the number they read, those at the cut are drawn (seeded by the last match, so every device agrees) and `NextMatch.lots` says how many were level on each part ("Sorteio entre N empatados", with "Sortear de novo"). `line` keeps its own order (longest outside, then fewest games) and draws nothing.

Rejected: a rotation engine that starts matches or moves people by itself (real peladas change the rule in the middle of the night: the rules only prepare a panel, every one of them is overridden by one tap, and the plan still dies with the match it describes); copying the group's rules into each session (a change on the group would never reach the days already scheduled); a personal sentence per player (above); team versions or a team row per mix (the match's side already is that version); the next match as a `Match` with status `scheduled` (a mutable past that every reader must skip, and it cannot say "whoever wins"); dropping session teams on dynamic days (a mode switch per day).

### Defaults

Team size: the court's (`placePlay`, section 21, "How a group plays"); a group has none. It is copied into the session when scheduled and editable at any time; each team may still differ. A session stores no format: `sessionPlay` reads it from its court. Rotation rules are not copied: a session follows its group until it sets its own (above). Match length belongs to the session, so every device shows the same clock.

### Places (2026-12-04)

A session or a championship can play at more than one venue, each with the courts it uses there; every match has a venue and a court. The common case costs nothing.

- **The default stays where it was.** `Session.venueId` and `courtId` are the day's default place, and `Competition.venueId` the championship's main venue. Everything that read them (bookings, the venue's agenda, cards, the group home) keeps working unchanged.
- **More places are an optional list**, `places: VenueUse[]` on the session and on the championship: a venue and the courts used there in order, none listed meaning any of its courts. It may name the default venue to narrow its courts; an entry that would say nothing is not stored. `placeList`, `placeCourts` and `hasChoiceOfPlace` in `@repo/domain` (`place.ts`) give every place in order, the default first; screens never fall back to the default by themselves.
- **A session match is stamped with its place** (`context.place`) when it starts or is recorded: the client sends the default unless someone chose otherwise, and the server fills it in when absent. So a later change of the default never moves a past match. Older matches have none and read as the session's default (`placeOfMatch`).
- **A championship game's court names its venue.** Every venue has at least one court, so the game keeps only `courtId`, as before; its venue is the one that owns the court, else the championship's. The courts a game can be put on (`useCourts`, the game sheet, the agenda's lanes, auto-scheduling, blackouts) are those in use across all its venues, named with their venue when there is more than one.
- **Commands**, all compare-and-set: `setSessionPlaces` (the default and the others; the default moves only while the day is scheduled, like `updateSession`, the others until it is called off), `setCompetitionPlaces` (the main venue first) and `setMatchPlace` (session matches; a championship game moves court through `planMatches`). A match's place must be one of the places in use. `startSessionMatch` and `recordMatch` take an optional `place`. `createSession` and `createCompetition` take an optional `places`, checked and stored as the set commands do (a championship's only beside a main venue), so "Marcar pelada" and a new championship can name other venues at once (C8.9.4); each comes with all its courts, narrowed later.
- **Shown quietly.** The match screen, the live start and recording a match show one muted line, the default marked as such, which opens the places in use only when there is a choice. The pelada and championship headers name the first venue (a link to its page) and, with more, "+N", which opens the list for anyone (`PlacesSummary`). For whoever manages, a pin icon (with the number of venues when more than one) opens the places: a championship's in their own sheet, edited live; a pelada's in its settings form, saved with its button (below).
- **Picked as two things, in one step** (2026-12-06, C13.12): a place is always shown and picked as a venue (the *local*) and then its courts (the *campos*), never as one fused label. Every form takes it the same way: the picker (`PlacePickerSheet`) lists venues and, under the one chosen, its courts as chips (`CourtChips`): one court or "A definir" where one is meant (a usual day, the day's default), several or "Todos os campos" where a list is meant. A venue with one court picks it by itself, so one place and one court is one tap. A new pelada and a new championship hold their places as one list (`VenueUsesField`), the first being the main one; a pelada's default court is the first court picked at it, and the main venue is stored narrowed to the courts picked there (before, it was always every court). More courts are more chips, more venues more rows. A missing court is put in from the chips ("Novo campo", `setCourt`), shown only to whoever may edit the venue (`mayEditVenue`, unchanged: section 21); a new venue is put in with all its courts and its pin. A picked venue opens over the form (`VenuePreviewButton`: its address, map and courts, the full page in another tab) without leaving it (C16.13).
- **Still in use stays**: a court or venue named by a session's or championship's places, or by a match's place, cannot be removed or deleted.
- **No upgrade of saved data was needed**: the new fields are optional, so a blob saved before them parses as it is, and reads as everything at the default. The one gap: a match saved before stamping, in a session still scheduled, follows the default if it changes; matches made since are stamped.

Rejected: a list of places replacing `venueId` (hundreds of reads and the bookings would change for a case most days never have); copying the venue onto championship games (the court already says it).

### When a day is played (2026-12-04)

- **Four optional times**: `startsAt` (the plan, as before), `endsAt` (the planned end), `startedAt` and `endedAt` (what really happened). Absent is not known; a saved day without them parses as it is.
- **Stamped, then corrected**: `startSession` sets `startedAt` and `finishSession` sets both, unless someone already said when. An organizer corrects them under "Datas" in the pelada's settings, which the header's date opens.
- **One command, `setSessionTimes`**, compare-and-set on all four (`SessionTimes`, checked by `sessionTimesProblem`: an end after its start, no day over 24 hours, no real end without a real start). The plan moves only while the day is scheduled, as with `updateSession`; the real start once it has started, the real end once it is finished.
- **Saved with the pelada's settings** (C10.4.3, 2026-12-05, replacing C9.1's live edit): the four are one part of the settings form and go as one command when the form is saved. A half-typed date or an end before its start keeps the Save button off, said under the dates once the field is left. A time the form shows unchanged is sent exactly as stored: the inputs hold minutes, and the real group's days start at times with seconds, so the form sent them cut to the minute, which the server read as a move of the plan of a finished day and refused (409, seen against the mock: the cause of "the dates do not save" on that group's peladas). Separately, the mock now compares times as instants, so the same time written another way (an offset, `Z` against `.000Z`) is not read as a move either.

### One settings sheet for a pelada (2026-12-04, C8.6.1)

Everything an organizer sets about one pelada is one sheet (`-shared/settings/settings-sheet.tsx`, "Configurações da pelada"), in four parts: Geral (name, team size, match length, places limit, then "Cancelar ou excluir", set apart with a border in the danger colour, each asking first), Datas, Locais e campos and Rodízio (2026-12-06: "Seguir as regras do grupo", or the day's own rotation rules). The header opens it at the part tapped: the date at Datas, the pin at Locais, the cog at Geral; the cog on the next match's panel opens it at Rodízio. A called-off pelada keeps the cog, and its sheet holds only deleting it. The overview's former "Editar pelada" form (date, places limit and place with a Save button) went with it.

- **A form with a Save button** (C10.4.3, 2026-12-05, asked for by the product owner over live edits, section 19): the three parts are one form whose Save sits in the sheet's footer; what changed is sent on Save, each part as its own command (name, rules, times, places), and the sheet closes once all went through. A part that was refused stays in the form to try again. Closing with changes not saved asks "Descartar as mudanças?" first. Calling the day off and deleting it still act at once, each asking first. The places editor (`PlacesEditor`) takes the form's value here and stays live in a championship's own sheet.

### The hub's header and its way out (2026-12-05, C10.2, C10.3)

- **One row on a phone, two lines of text** (C12.24, replacing C10.3's two rows): the title over a line of facts (the status once the day started, when, the first place with "+N"), and at the row's end only sharing and "..." (`more-tools.tsx`), touching (someone from outside the group keeps who comes instead of "..."; an area's actions, such as the goleiro page's, show from `@lg/hub`). "..." holds the settings, the data assistant, who comes, the places, the confirmed players' level (opens a sheet) and, under a line, "Voltar ao grupo" for the group's people. From `@lg/hub` the tools sit right beside the title at a smaller size and an area's actions at the far end (the `hub-title` grid in `styles.css`). Team size and match length are in the settings. A championship's header is the same: its name over status, kind and place; its public page and "..." on a phone, where the assistant and the pin fold in; its second row of views sits right under the title row.
- **Bars right under the header**: an area that opens with a bar of its own (Jogadores' tabs, the Times toolbar, marked `data-lead`) has no gap above it on a phone; the Times toolbar there is one row from edge to edge, its less used tools behind "...", which swaps the row for them.
- **No bottom bar on a match** (C12.26): a pelada match and a championship game (`Screen bottomBar={false}`, a deep championship page) show no bar on a phone; `--nav-bar` drops to the device's inset with it. The hub's "Mais" sheet ends, under a line, with "Voltar ao grupo" (C12.25), a push, not a switch between areas.
- **Back leaves the hub in one step.** The header's back arrow returns to the last page outside the pelada or championship (home, the Peladas list, wherever it was entered from), never to another of its tabs or pages. The app writes down the path of every step of the tab's history by the router's index (`-shared/history-trail.ts`, kept in `sessionStorage` so it holds across a reload), and the arrow goes back as many steps as it takes (`history.go(-n)`); opened from a link, with nothing of the app behind it, it goes to the group's Peladas or Campeonatos list. Moving between areas (the chips, the phone's bar, a championship's second row and "Mais") replaces the history entry, so the browser's own back leaves in one step too. A page deeper than an area (a match, a team) is a step of its own: its back arrow returns to its area. Rejected: remembering the entry page in memory (lost on a reload) and navigating to it (a push, which the browser's back would undo into the hub again).

### When a match is played (2026-12-04, C8.6.6)

- **The same four times as a day**: `scheduledAt` (as before), `scheduledEndAt` (new), `startedAt` and `endedAt`, all optional; a saved match without the new field parses as it is.
- **Quiet**: nothing to fill for the common pelada match. The match screen shows one muted line only for what is known ("Marcada das 20:00 às 20:40", "Jogada das 20:05 às 20:47 (42 min)"), which opens the dates sheet for who may change them; the header's calendar icon opens it when nothing is known yet. A match recorded afterwards keeps showing no played span: its `endedAt` is when it was entered, and nobody ran a clock.
- **One command, `setMatchTimes`**, compare-and-set on all four (`MatchTimes`, checked by `matchTimesProblem`: an end needs a start, comes after it, and no match spans more than 4 hours). The real start only once the match started, the real end once it finished. Correcting a live match's start moves its clock, as it should: the clock is read from it. A championship game's planned start is its plan's and moves only through `planMatches`; its planned end and real times move here.
- **`minute` is untouched**: still optional, never derived from these times or from when a line was typed in.

### Home and away in a pelada (2026-12-04)

Ported from championships, discreetly: a session match's sides already are home and away (the score reads home first). The dates sheet shows which team is the mandante and swaps them (`swapMatchSides`, compare-and-set on who is home, undone by swapping back), since in a pelada it only says which side of the score a team reads on. Nothing else reads it. A championship game's home and away stay its plan's.

### Reforcos (2026-12-04, C7.9.3)

A **reforco** is someone lending a hand to a team that is not theirs: a pelada team short of people, a championship team with players missing. It is a **mark on a side or a team, never a team or a row of its own** (`reinforcement.ts`):

| Where | How long | Stored | Written by |
| --- | --- | --- | --- |
| Pelada | The whole day (common) | `TeamSheet.reinforcements` on the session team: who of its lineup is a reforco | `editTeams` |
| Pelada | One match, borrowed at kick-off (common on a day whose teams change) | the match's side: whoever is on it without being of its board team (`withLoansMarked`) | `startSessionMatch`, `recordMatch` |
| Pelada | One match, asked afterwards (rare) | the match's side: a `lineup` fix that adds them and carries `reinforcements` | `correctLineups` |
| Championship | One game (common), still ahead | the game's plan, `MatchPlan.reinforcements` by side; at kick-off they join the side's lineup (an empty place first, else the bench), marked | `planMatches` |
| Championship | One game, started or played | as a pelada match: a lineup fix | `correctLineups` |
| Either | One match, brought in while it is played (C13.6) | the `substitution` event: `reinforcement: true` on its `swap`, `in` or `join`, when whoever comes in is not of the side's board team or roster at that moment; `sideNow` adds them to the side's `reinforcements` | `recordSubstitution` (the client stamps it, as `withLoansMarked` does at kick-off; it is never re-read from the teams) |
| Championship | The whole championship | `TeamSheet.reinforcements` on the roster | `editCompetitionTeams` |

- **A match's sides are the past.** A team's mark is copied with the side when a match starts (`sideOf`), and a fix's `reinforcements` replaces the side's (absent leaves it). So who was a reforco in a match is read from `sideStart` (and `sideNow`, `participantsOf`, which see them as anyone else who played), never from the teams of now.
- **Read tolerantly**: `reinforcementsOf` keeps only who is still in the lineup, so a re-mix, a substitution of the lineup or a team edit that drops the player drops the mark with them, and nothing is refused for a stale mark. A side carries at most 11.
- **Adding** puts them in the first empty place (why one asks), else on the bench; **taking one off** a match takes them out of its lineup, their place left empty. Taking a whole-day reforco off one match leaves the team's mark: the board, or the game page for a roster's reforco ahead, takes it off the team.
- **Who may be one**: in a pelada, anyone who may play the day (`mayPlay`); in a championship, anyone it knows: signed up, on a roster, or of its group. Never on the other side of the same match. A whole-championship reforco joins a roster like anyone else, so the roster rules hold (one roster per player, `maxPlayers`, registration closing): the mark says they are lending a hand, not that the rules bend. A one-game reforco may come from any other team.
- **Asking** is the match screen's "Pedir reforco", under the lineups (pick the team, the player, and for how long: this match, or the rest of the day or championship while the team still exists). Asking the network is the existing open call (`OpenCall`, Descobrir's "Reforcos" tab, a game's `GameHiring`), linked from the same sheet; an approved application does not mark anyone by itself.
- **Two writes from a match**: asked from a match for the rest of the day it is two commands (the match's fix, then the team's).
- **A loan at kick-off is marked by itself** (C10.7, "The next match is a plan"): nobody asks for it. "Fica no time" turns it into a board move (`editTeams`).
- Not built: a mark on the session board's cards (that board is stream `championship-teams`'s), and reforcos in a player's stats or the affinity reads (they count as anyone who played).

Rejected: a reforco row with its own lifetime (a third source of who played, beside the team and the match); reading `teams` to tell who was a reforco in a past match; letting a whole-championship reforco sit on two rosters (two teams of the same championship meet, and the side would have them twice).

### The participants panel (2026-12-04)

- **One panel for who is going**, `ParticipantsSide` beside the screen (`useOpenParticipants`, one key per session): the header's count, the overview, the board's Quadro and Campo, the data assistant and the empty board all open it. It is always the resizable column (C7.2.6, 2026-12-04): on a screen that owns the window (`/campo`) too, where the shell's row lets it stand beside (`SideView column`); only a phone, or the panel's own "expand", shows it otherwise.
- **Built for filling the day**: the count ("Confirmados · 24", "· 24/30" coloured by how full: muted, amber from half, green when full, and nothing else beside it), the shared add search (anyone of the group onto the list, or someone new), a filter in its header, a "+" for a new player, and per person a button that takes them off the list or puts them on it. Each is an answer for that person: confirmed by the API first (section 19).
- **An organizer puts the list right after the day started** (2026-12-04): `answerSession` takes an organizer's answer for someone on a live or finished day too, never on a cancelled one; players answer only while it is scheduled. So the panel, and the board's "Adicionar jogador", work on any day that was played.
- **The header's average level** is the confirmed players' (`squad.pool`), from the screen's own squad, so insights are read once per screen; screens that need nothing else of the day call `useSessionSquad`.

### Skill and friendship

- **One scale, 0 to 100.** Attributes live on the membership. A group of attributes is either one number or its details; its value and the overall by position are derived. Absent means unknown and is never shown or stored as zero.
- **How the numbers move together is the editor's choice, never stored** (`AttributeLink`, 2026-12-06). `follow` (the default): moving a group moves the overall, moving a detail moves its group. `keep`: the number above stays, so moving a group moves the other rated groups the other way (`editGroup`) and moving a detail moves its siblings (`editDetail`); unrated groups stay unrated, and when the others reach 0 or 100 the overall moves by what is left. Moving the overall always moves the groups together (`setOverall`). A goalkeeper's overall is one group, so `keep` is not offered there (`canKeepOverall`). The overall is still derived: no stored overall was added.
- **The rating** blends attributes, peers (the main score of each reviewer's latest review, section 26) and results. Results move a player around their attributes, up to 15 points each way before weighting, and winning half the games moves nothing.
- **Friendship is evidence for a person to judge**, not a score: declared ties, invites, vouches, matches on the same side, sessions together. The balancer treats "apart" as a constraint and closeness as a preference whose weight the organizer picks.

### Affinity is three levels (2026-12-04)

- **A tie is one of three levels**, not a score: `together` ("Gostam de jogar juntos"), nothing said ("Tanto faz", no row) and `apart` ("Melhor separar"). The saved model is unchanged, so nothing is migrated.
- Why levels: each one means something different to the balancer. `apart` is a constraint, `together` is a preference whose weight the organizer picks per draw, and nothing said leaves it to the history. A score would put these on one line and then need thresholds to get the constraint back. Nobody can tell a 35 from a 40 about a friendship either, and two organizers would mean different things by the same number. The gradation a score would add already comes from the evidence (invites, vouches, matches on the same side, peladas together), which `closenessOf` weighs and the editor shows beside every row. Three levels also fit on one row as three icon radios, so a tie is set with one tap.
- **One editor everywhere** (`-shared/affinity/tie-editor.tsx`): a search, the counts, then a row per member with the evidence and the three levels. Who has a tie comes first, then who is closest, in an order fixed while it is open. Opened from a pelada (the board, its players table, the panel beside its pages), that pelada's players come first and the rest of the group follows. It is the player view's Afinidade tab, and a sheet from the board's and the players table's menus. Only `ties.view` sees it; only `ties.edit` changes it.
- **The whole group at once** (the Afinidade tab of Jogadores, `jogadores?aba=afinidade`; `grupo/$groupId/afinidade` redirects there, 2026-12-06): every declared tie as a list of pairs (by level, searchable by either name), "sem afinidade definida" as the people with no tie at all (each opens their own editor, with who they are closest to by the history), and from desktop width a matrix of everyone by everyone. A matrix cell opens the same three radios in a popover; a row's name opens the person's editor; arrows move between cells (one tab stop). On phones, "Escolher dois" picks a player and then opens their editor to find the other. Reached from Jogadores' tabs (only for `ties.view`) and from the player view's Afinidade tab ("Ver o grupo todo"). Its level and view are `nivel` and `modo` in the address (`ver` is Você's). It is a view over the same `setTie`, so no new model. The list and the matrix's rows are fixed while open, like the editor; what a sheet added joins when it closes. A matrix cell shows a dot only where one brought or vouched for the other: in a weekly pelada nearly everyone has played together, so that evidence alone would mark every cell.

Rejected: a score from -100 to 100 or a slider (see above); a fourth level splitting "avoid" from "never" (no organizer asked for it, and the balancer already reports what it could not honour).

### Who a player is (2026-11-26)

- **A first name, an optional last name and an optional display name** (`nickname`, what the group calls them). Nothing stores a joined name: `fullName` joins first and last, `displayName` is the display name else the full name. A guest added by first name alone is complete.
- The player's own facts, all optional: birth date, nationality, preferred foot, weak foot (1 to 5), **talent** (`skillMoves`, 1 to 5), height, weight, other positions and **club** (where they play outside the group, free text). Organizers of a group they are in may fill them in for a guest (`updatePlayerDetails`).
- A **birth date** is kept as precisely as it is known (`BirthDate`, ISO 8601): a year (`2000`), a year and month (`2000-05`) or a full date. Most organizers know only the year. An age from a partial date takes the birthday as the last day it could be, so it is never more than the real age and nobody is taken for an adult early (`ageOn`); the plausibility check on writes reads the year only.
- `addPlayers` takes all of it, attributes included, so adding someone with what is known of them is one write. Attributes there need `ratings.edit` as well as `roster.edit`. It also takes the member's **role** (absent: `guest`); billing starts as `dropIn` whatever the role.
- **A position is optional and never assumed** (2026-12-06). A player with none counts as an outfield player of no line in particular: `lineOf` gives no line, the overall is the plain mean of the outfield groups (`overallOf`), the balancer counts them in no line spread, `arrangeLineup` puts them in the middle, `positionFit` has nothing to judge (`null`), line and position filters leave them out, sorts put them last (`positionRank`), and labels show "Sem posição" or a dash. `updateMember` clears it with `position: null`. `playedPositions` lists every position someone plays, main first.
- **Starting a new player from another copies how they play, never who they are** (`playingProfileOf`): position, other positions, foot, weak foot and talent, plus (for whoever rates) playstyles and attributes. Names, photo, birth date, height, weight, country, club, contact and role stay theirs. Each section of the add-player form can also copy its own part.

Rejected: one `name` field split on spaces (wrong for compound first names); a club as a link to a team in the app (most clubs are not in it).

### A player's photo (2026-11-30)

- **Standardise the output, not the input.** Whatever the source (phone camera, webcam, file, drop, paste), the client reads it upright, lets the person frame a square, and encodes one standard: `photoPixels` (512) a side, WebP or JPEG, at most `maxPhotoBytes`. Lists, cards and the board never crop; the `Avatar` only shows it round or square.
- **An avatar downloads what it shows (2026-12-03).** The API also serves smaller squares derived from the photo, at fixed sides (`photoWidths`: 64, 128, 256 and the 512 itself), asked for with `GET /api/v1/photos/{id}?w=`; any other `w` is refused. The `Avatar` lists them in a `srcset` with its own size in `sizes`, so the browser picks one for the screen's density: a 32px face on a 2x screen takes the 64 (a few KB) instead of the 512 (some 20 to 40 KB). Zooming shows the 512. The real API derives the squares on upload or at its edge; the mock makes each once in the browser (`createImageBitmap` and an `OffscreenCanvas`, `lib/data/resize-photo.ts`). A fixed set keeps the cache small and the URLs shared between screens.
- **No layout shift and no pop.** The avatar's frame has its size before anything loads and shows the initials; the photo lies over them and fades in once it has arrived (not again for a photo already shown on the page, since a windowed list mounts its rows again as they scroll by). Photos load lazily and decode off the main thread; the page's hero (the player card) is `priority="high"`: eager, with `fetchpriority="high"`.
- **A photo belongs to the player, not to a group** (`Photo`, resource `photos`). It has its own upload path (`PUT /api/v1/photos/{id}?playerId=`) apart from `files`, which are a group's attachments and read-scoped by the caixa. The uploader must be allowed to edit the player (themself, or an organizer of a group they are in); a player about to be added has no row yet, so `addPlayers` checks the photo was uploaded for that very id.
- **Set like any detail**: `photo` on `addPlayers` and on `updatePlayerDetails` (`null` removes). Photos are immutable and never deleted by the client, so a photo URL is cacheable forever.
- **Never a minor's.** `mayHavePhoto` (adults only) gates the editor and the API; `shownPhoto` gates display, so a photo stored before someone was known to be a minor is still not shown.
- Read scoping is open, like the rest of the mock: the real API decides who may read a photo (likely anyone who may see the player). It should also decode and re-encode uploads itself and drop photos never set on a player.

Rejected: any `w` the client likes (an image service's cache would hold every width ever asked); a second upload of a thumbnail by the client (two files to keep in step, and every old photo would need one).

Rejected: photos as group attachments (a player's picture would belong to one group, and the profile has no group); cropping with CSS transforms (inline style is banned, and the canvas view is exactly what gets encoded); a cropping library (a new dependency, and the needs are small); `getUserMedia` on phones (their camera app frames and focuses far better, through `<input capture>`).

### The overall's rise or fall (2026-11-27)

- **Every attribute edit is logged** (`attributeChanges`, append-only): `setAttributes` carries a caller-made `changeId`, and the server adds a line with the attributes before and after, who and when. The membership keeps only the attributes as they are now. `addPlayers` logs nothing: a first rating is not a change.
- **The diff is projected, never stored** (`lastOverallChange`), from the player's last snapshot against the one before (next section). Both ends are read at the player's current position, so a new position is not a rise or a fall. A last snapshot that left the overall where it was shows no arrow: an older move is not dug up (changed 2026-12-03; it used to be). A first rating (unknown before) is no change.
- **It is the organizers' overall that moves, not the rating.** The arrow sits beside the overall of the attributes (the table's "Geral", the profile heading, the group page's "Quem subiu e quem caiu"), never beside the blended rating it would not explain.
- The client writes the log line optimistically with the attributes, like the server does, so the arrow moves as the organizer types.

Rejected: a stored diff or a "previous attributes" field on the membership (a mutable second source of truth, and a per-keystroke save would make it always the last step); the rating's own history (it moves with results and peers, not only edits).

### Attribute snapshots (2026-12-03)

Every change to a player's attributes, any number of them, is kept as a dated snapshot, and every diff is between a snapshot and the one before it. Nothing new is stored: snapshots are a reading of the append-only `attributeChanges` log (`historyOf` in `@repo/domain`).

- **One snapshot per player per save.** A line's `after` is the player's attributes at its `at`. Lines that share a `batchId` were one save and are one snapshot each, dated alike. Live edits (no `batchId`: the profile's editor, which saves as it is used) are grouped by time as before: one snapshot per burst (`editBurstGapMs`), and a save in between ends a burst.
- **A table saves in bulk** (`saveAttributes`): typing into any player table (the squad, a session's players, a championship's players: everyone on its teams, in its "Jogadores" area, for the group's people only) builds a draft held by the table and laid over its rows, so pagination or a filter does not lose it. A bar in the table's header counts who changed and offers Save and Discard (which asks first); the table's attribute sheet edits the same draft. Save sends every changed player in one command, all or none, with one `batchId`. Leaving the screen or the page with a draft asks first.
- **Diffs are never accumulated.** A snapshot's diff is against the previous snapshot only, per number (overall, group, detail), and `null` where either side is unknown. A mistake is corrected by saving again: a new snapshot, whose diff is 0 for what it did not touch. A player whose row was edited and put back is still saved: a snapshot with a zero diff, which says it was looked at.
- **What a player was rated with before any edit** (when they were added) is the first line's `before`: the history starts from it, placed at the date they joined. `addPlayers` still logs nothing.
- **Shown where the numbers are**: beside every number of a table (the last move, or a mark for an unsaved change), beside each group and detail on the profile's attributes, and in a history view (`AttributeHistoryView`, stacked in the player panel or beside the profile page): any number over time as step lines (a value holds until the next save), against up to two other players, over the list of every save, newest first, with who saved it and with how many others. The list is the chart's table view.
- Chart series take three theme tokens (`series-1` to `series-3`), checked for colour-blind separation in light and dark themes. A player keeps their colour while others are added or removed.
- The Macacos import keeps each save of the old app as a snapshot of its own (its own `batchId`), skipping saves that changed nothing (140 of 215: the old app saved a player's whole profile).

Rejected: a separate snapshot resource holding full attributes (a second log beside the one that already has them, and a migration of every blob); one batch for everyone in the table on every save (unchanged people would flood their history with empty snapshots); accumulated diffs since a date (the owner's rule: against the previous snapshot only); live, per-cell saves in tables (a bulk review would be dozens of snapshots per player, and the diff would only ever be the last cell).

### Cost

Group insights read finished matches and finished sessions only, so a goal or a presence tap on the board does not recompute the group's history.

### Statistics read peladas and championships (2026-11-26)

`groupStats` counts a group's championship games beside its peladas. Its day is an **occasion**: one pelada, or one calendar day of one championship's games in the championship's time zone; records and days point at an occasion, never at a session alone. Only games whose goals count are read (no W.O., award or replayed game). What is pelada-only by nature stays so: tallies, presence, polls and "winner stays on". The caller picks what to read (`sessions`, `competitions`), so the group's screen (filtered by which peladas, which championships and which weekdays, `stats/scope.ts`), one pelada's page and one championship's page are the same projection, and their numbers agree. Group insights (ratings, reliability, bonds) still read peladas only.

### Minutes played (2026-12-01)

A match's length is `endedAt - startedAt`, and only where both were seen (`timedMinutes`). Extra time and a shoot-out are inside it: the clock runs from kick-off to "Fim de jogo" (C12.47). A session's `matchMinutes` is what a match is meant to last, not what it lasted, so it is never read as a duration. Each player of a timed match gets its whole length (`minutes`, `timedGames`): substitutions are rarely logged with a minute, and counting the squad matches who counts as having played. Minutes per goal, assist or both divide by the goals and assists of the timed games only (`goalsTimed`, `assistsTimed`), and are `null` with nothing timed or nothing scored. A player's peladas and championships are counted from their occasions. The Macacos import has a clock only on its first match: the old app kept each day's played length as the pelada's `matchMinutes` (76, not a round plan), so the import ends each untimed match that long after its start.

Rejected: falling back to the planned length for untimed matches (a guess shown as a fact); minutes counted from substitution minutes (rarely logged, and silently wrong when not).

### A player opens beside the screen (2026-12-01)

Pressing a player anywhere (a list row, a ranking, a table, a pitch, a team board's menu, a similar player) opens them in the resizable side panel, not on their page. The app's shell hosts one panel (`PeekHost` in `routes/app/-shared/player-peek.tsx`) for the group on screen, else the viewer's last group; it reads the group's insights only while open, and closes on navigation. A screen with its own side column (the statistics, the roster) provides its own opener (`PeekProvider`), so a player and a ranking or attribute never stack. Every trigger stays a real link to `/app/jogador/$playerId` (`PlayerLink`, `peekOnClick`): a modified click opens the page, and it can be copied or shared. On a phone, and on screens that own the window (the board, the scoreboard), the panel opens full screen. Pitches being edited keep a tap for moving; only pitches that are looked at open the player.

Two players can be opened straight into a comparison (`peek(a, { compareWith: b, sessionId })`, 2026-12-03): a team's page picks them from its team, or from both teams it compares, and the panel shows them side by side with each name a tap from that player's own view. The session it came from lets its guests be compared too.

Rejected: wiring a panel into every screen (a dozen copies of the same state); a modal profile with no address.

### What a number opens (2026-12-03)

Every number of the statistics opens what it counts beside the screen, through `useOpenSide` and a `SideView`: a count of days the days (`DaysPanel`, cards of the Peladas page's family), a day or a record its day (`DayPanel`: its facts, numbers and matches, the record's match marked), a player's number their ranking (`RankingPanel`) or their games (`GamesPanel`, starting on the games it counts: with a goal, with an assist). Every trigger stays a link to the page it stands for, so a modified click opens the page.

- **One column, one view.** A screen with a column of its own (the group's statistics) hosts these views there (`PeekProvider`'s `side`, or `SideProvider`), in place of its ranking or player; a screen whose ranking takes its own column while players use the shell's (a pelada's or championship's statistics) closes the shell's panel first (`useCloseSide`). Two panels never stand side by side.
- **A way back, never a stack.** A view opened from a list in the panel (a day from the days) or from a player's panel (a player's games, a day of their calendar) takes the panel's place with a way back (`SideView`'s `back`; on a phone, at the top of the sheet). Panels are not stacked: one view, and the way to the one before.
- **Nobody else's numbers across groups**: on `/app/voce/estatisticas` and "Seus numeros", numbers open the person's own games and days, never a ranking.
- How the days were logged (`DayDetail`) is not shown as chips or a section of the statistics. What is missing from a day's log is the organizers' business, and they see it in the data assistant (below, "The logging review").

Rejected: a panel per kind of thing (a days panel beside a ranking beside a player); opening a number's games inline under the numbers (moves the page, and a long list pushes the rest away).

### The logging review (2026-12-04)

A pelada and a championship each have a **data assistant** for their organizers (`session.manage`; a championship's admins): what to complete or check in the log, and a 0-100 **logging score**. Both are one pure projection, `loggingReview` in `@repo/domain` (`logging-review.ts`), over the ended matches whose result counts, their logs and, for a pelada, its day total and confirmed answers. Nothing is stored; the domain never reads the clock, so the screen says whether the day is over: finished, still scheduled after its usual block (`sessionBlockMinutes` from its start: the day nobody logged, without a red 0 at kick-off for a group that logs afterwards), or being closed on the board's step 4.

- **Judged against the level the organizer chose.** Every level of logging is valid (above, "Detail is derived"), so a detail nobody started (scorers, the goals' minutes, lineups) is a suggestion (`info`, never counted), and the same detail missing from some matches once it was logged in others is a gap (`warning`). A contradiction is `danger`: someone marked absent who is in a lineup or named in a goal, a scorer on the other side's squad. Pending claims and a day total above what the matches hold are gaps too.
- **The score** is a weighted mean of parts (result 3, scorers 3, presence 2, lineups 2, minutes 1), each 0 to 1, less 10 points per contradiction, rounded down so a day with a gap never reads 100. A detail part is worth half when nobody started it and climbs to whole as it is completed (`0.5 + 0.5 x done / total`), so logging more never lowers the score; a day logged in full at its own level, a tally with its scorers included, reaches 100. A day still to come has no score (`null`). Bands: under 50 red, under 80 yellow, else green, always with the band in words.
- **Presence** is judged only where it can be: a confirmed answer counts as present until someone is marked absent, so an unmarked list is valid. Once the day is over and every match has lineups, someone confirmed and unmarked who is in none of them is a gap ("faltaram?"); while it is played a resting team is not a team that missed. Otherwise an unchecked list is a suggestion.
- **Minutes** are judged on goals only, as the complete level (above) asks: a card or a moment without a minute is not a gap.
- **A championship** has no day total and no presence, and is not judged on lineups (`lineups: false`) nor on pending claims: a game takes its sides from the rosters at kick-off and has no lineup editor or page where a claim is answered yet, and an item must lead to where it is fixed. W.O.s and games whose goals do not count are left out.
- **Cost.** The header icon reads only the matches, their logs, the tally and the answers, never the day's numbers or a championship's tables; the list and its sheets load on demand when it opens.
- **Where.** An icon in the hub's header (the score as a ring, a count coloured by the worst item) opens the list beside the screen (`SideView`), so the page stays in view: a header icon rather than a card, because it is there on every area of the pelada without pushing anything down, and reads at a glance, like the board's Sugestões. Each item carries its fix: a line opens its form in place (`EventSheet`), a player is marked present or absent with one tap, a match opens its page, the day total its sheet. The same list closes the session-day board (step 4, in place of "O dia em números").
- **No new command**: fixes go through `amendEvent`, `markPresence` and `saveTally`.

Rejected: a stored completeness flag (a second source of truth); a per-group logging mode to judge against (section 18 rejects modes; the level is read off the data); a score that rewards only the complete level (a group that keeps only the total would always be red).

### Lines and media on the session-day board (2026-12-04)

The board stays simple but every line is editable: under the live match, and under the match just played, its lines are listed (tap to edit, a bin to take out, a "+" for any kind of line, through the same `LogEvent` as the match page). Step 4 lists every match with its lines. A new or edited line can take photos or videos: they are picked in the line's form and, once the line is saved and has its id, the upload sheet opens with its match and that line chosen (`useLineMedia`), since a medium points at its lines and never the reverse (section 24). Finishing the day replaces the board in the history with the recap, so Back leads to the pelada, not into a finished day.

### A player's games, and their own numbers across groups (2026-12-02)

- **`playerHistory` is the statistics read from one player's side**: their days (occasions) and, under each, their matches, with the side, the result and what they did. It takes the same input `groupStats` took and that player's row of it, and both start from `occasionsOf`, so the list and the numbers above it count the same matches on the same days. A match shows once per side a lineup puts them on (a goalkeeper shared by both teams has two lines, as they have two games). Every level of logging shows: a day known by presence or a total has no match to list and says so; a match that names them in its log but has no lineup shows with no result and is not a game.
- **In a group's statistics it lives inside Você**: a switch between the summary and the games (`?ver=jogos`), with the last games beside the summary on a wide window. It reads the period and the filters of the screen, never a ranking or the games range.
- **A pelada's and a championship's statistics have Você too** (C13.15, 2026-12-06): the same summary and games (`-shared/stats/you.tsx`, `personal.tsx`) over that subject's numbers (`useSessionStats` and `useCompetitionStats` return the input with them). There is no period there, so the calendar of days and the marks to come (whole-history counts) are left out.
- **Você can show anyone with numbers in the scope** (C13.17): a quiet picker, the face and the name, above the switch (`?jogador=`; left out for the viewer, and a player with no numbers in the scope or period falls back to the viewer). The tab keeps its name; the summary speaks of another player in the third person, and a ranking opened from it marks their lines. This is one group's (or one subject's) numbers, which its people already see in the table, so it adds nothing the network rule forbids.
- **"Você" is the one name for that view** (C13.16): every label that names or leads to a person's own numbers in a group says Você, as the tab, the bottom bar and the Você area do; "Seus números" stays only in sentences.
- **`/app/voce/estatisticas` is the person's own, across groups**: `groupStats` over every pelada and championship of their groups, plus any other they were on the list of or lined up in (a guest, a hired goalkeeper, a championship with no group). Only the viewer's own row is read, with no places, partners or rivals, which are relative to one group; each group's share leads to that group's Você. A period (everything by default) and a group are in the address. Nobody else's numbers across groups are shown anywhere (section 10, the network card).
- A championship game has no page yet, so its line is not a link: its day leads to the championship's games.

Rejected: a seventh tab on the group's statistics (the tabs are about the group, and six already scroll on a phone); the games as one more section at the foot of Você (under four long ones); the games only in a side panel (no address, and a phone would get an overlay); merging tabs to make room (Mano a mano and the rankings are reached by name); a second projection for the list (it would drift from the numbers).

### The best of the session (2026-11-26)

"Melhores da pelada" replaces the single-choice best-player poll. The `bestPlayer` poll holds **ranked ballots**; the `bestGoal` poll keeps one choice per voter. One way to elect the best, not two.

- **A ballot is a top list**, best first, of at most five (`maxRanked`): the best alone, a top three, or nothing (an empty ranking takes the ballot back). It is sent whole (`submitBallot`) from a draft in the sheet, so dragging never waits on the API; it is confirmed first, like a vote.
- **Who votes**: every organizer of the group, and anyone who was at the session (present, or on the pitch of a finished match). Ranked players must have been there too; nobody ranks themselves. Voting opens when the session finishes. A session finished before polls existed gets its poll from its first ballot (the caller sends the poll's id).
- **Points by place, fixed**: 5, 4, 3, 2, 1, whatever the ballot's length, so naming only the best gives them what any first place gets. A part's score for a player is the average over that part's ballots of points over 5, so **the score is 0 to 100: 100 is everyone's first**.
- **Two voices, weighted like the rating** (`computeRating`'s admin seed and peer share): the organizers' ballots are averaged into one voice, so a group with four admins does not outvote its players four times. The players' share is `0.8 n / (n + 3)` for n player ballots: 0 with none (the organizers decide alone), 40% at 3, 53% at 6, 62% at 10, never past 80%. With no organizer ballot the players decide alone. So the organizer's ranking is **one weighted voice**: decisive only when nobody else voted, advisory once the session votes, and never ignored. Each ballot carries its voice, stamped by the server from the voter's standing when cast, so a later promotion does not rewrite an old result.
- **Ties**: equal scores are ordered by weighted first places; still equal, they share the place. A shared first crowns nobody (`bestOfWinner`), as before.
- The resenha shows the combined ranking and each voice's own (organization, players) with its weight and number of ballots. **Individual ballots are not shown**, only the aggregates.
- Statistics read the winner of a closed poll (`pollWinner`) as crowns.

Not built: **closing a poll** (no command does; only seeded polls are closed, so new days never crown until one exists), and a vote about one **championship game**. A whole championship has its own vote since C16.22, in a resource of its own (section 11, "The best of a championship"); statistics keep polls pelada-only.

Rejected: Borda over the whole roster (a ballot of one would be distorted by its length); the organizer's ranking as decisive (one person over the session's opinion) or as display only (the organizers' view counts in the rating, so it should count here); a ballot per drag move (lag, and many writes for one decision).

## 19. Live editing: realtime, ways back and toasts

Decided 2026-11-22. Everything is assumed to be live: several organizers may manage the same session, and there is no Save button for managing things. Forms that create something still submit. Two exceptions, asked for by the product owner: attribute edits in a player table are a draft saved together, so a review of many players is one dated snapshot each (section 18, "Attribute snapshots"), and a pelada's settings sheet (Geral, Datas, Locais e campos) is a form with a Save button (section 18, "One settings sheet for a pelada", C10.4.3). The profile's own attribute editor stays live.

### Writing and reading together

- **One ordered write queue per client.** Commands reach the API in the order they were made. A command left unanswered for 20 seconds fails as a lost connection (reported like any failure, and logged to the console with what the API said), so one request that never answers cannot hold back every write after it.
- **A read barrier per resource.** While optimistic writes of a resource are in flight, reads of it wait; a read overtaken by a write is made again. A signal therefore cannot erase what was just tapped.
- **Signals carry resource names only** (section 9). The backend publishes after commit. The client gathers signals that arrive together and refetches those resources. It subscribes before its first read, so nothing that changes while loading is missed: the first read is started by the `/app` route's loader (`warm`), beside the screen's code and not after it renders, and `warm` and `DataGate` both subscribe first (`startRealtime`, once for the page's life). A tab does not hear its own signals.
- **Teams change by `changeTeams`**: a list of before and after per team, applied all or none, refused if any "before" is no longer true. Two organizers editing different teams both succeed; editing the same team, the second is told.
- **A suggestion is not data.** It is saved by "use these teams" or by the first change made to it. The next match is the same: with nothing said it is the proposal, and the first change stores a plan holding only that change (section 18, "The next match is a plan").
- **The next match's plan changes by `planNextMatch`**: the whole plan before and after, refused if it is no longer the "before". It is optimistic like team edits and does not refetch on success: several are in flight while someone taps through the step.

### Ways back, without a history

Decided 2026-12-06 (C12.1), replacing the undo and redo history of 2026-11-22. There is no history of changes in the client: no header buttons, no Ctrl+Z, no "undone" notice. A command is wrapped with plain `send` or `sendOptimistic` and nothing is recorded about how to reverse it.

- **The way back is the opposite action, in sight.** A player moved to the wrong team is moved again; a setting is set again; an answer is changed; a discarded championship game is restored from its own menu; a review is taken back from the reviewer's list (section 26).
- **What cannot be put back by hand asks first.** Deleting a member, a pelada, a championship, a group, a venue or a pelada's match is confirmed, and is then final in the app (the restore commands stay in the contract, section 8).
- **Money and trust never had a way back but a new statement**: an appended reversal, a void ruling, a withdrawn review.

Four places keep a way back of their own, because one unasked tap loses real work and nothing in sight would rebuild it:

| Kept | Why |
| --- | --- |
| The live board's "Desfazer" (`undoLastEvent`, a pelada's Dia do jogo and a championship game's sheet) | Goals are logged in a hurry with one tap; it voids the last line, in the board itself. Not a history: always the last line of the log, whoever wrote it. |
| The shoot-out board's "Desfazer última" (`undoLastKick`), and each kick's sheet ("Remover cobrança", `removeKick`) | Kicks are tapped as fast as goals, in a crowd. It voids the last standing kick of that shoot-out; the board itself is the way back. Cancelling extra time or leaving a shoot-out asks first when goals or kicks would go (`cancelDecider`). |
| "Voltar ao jogo" under the result just recorded in Dia do jogo (`reopenMatch`) | "Fim de jogo" is one big unconfirmed tap in the thumb zone; ending by mistake would otherwise close the match for good. Shown for the last match while the day is live. |
| The "Desfazer" toast after a one-tap removal (`showRemoved` in `@/lib/data/toast-store`): a match line's bin (`removeEvent`), deleting or emptying a team from a board or its page (`editTeams` and `editCompetitionTeams` with `removed`), taking a media item down (`removeMedia`) | These remove at once, without asking, something with work in it (a roster, a formation, a tagged video). The toast's action is one ordinary command, checked like any other: a team comes back by the reverse `changeTeams`, refused if someone changed those teams since. It is gone after 7 seconds or with the next toast. |

A new command that removes something at once either asks first or passes a `removed` label; nothing else is to be recorded.

### Toasts

One toast at a time, from one store (`@/lib/data/toast-store`), drawn by `Toaster` (`@/lib/data/toaster.tsx`) with `Toast` from `components/ui/toast.tsx`. Two kinds only:

- **Failure** (`showFailure`, through `reportFailure`): a command or a read failed. `role="alert"`, 9 seconds.
- **Removed** (`showRemoved`): the removals above, with "Desfazer". `role="status"`, 7 seconds.

Both wait while pointed at or focused, and both can be dismissed. **There is no success toast**: a write that worked shows in the screen itself, and a toast that repeats it is noise (ending a match says nothing, C12.3: the result is on the board).

Where it sits is one rule, the top of whatever the person is working in, centred in it, so it never covers the phone's bottom navigation, a sheet's footer or the main action in the thumb zone. A place says "toasts go here" with `ToastAnchor`; the one mounted last wins.

| Where the person is | Phone | Tablet | Desktop |
| --- | --- | --- | --- |
| A screen (bottom nav on a phone, rail from tablet up) | Top of the screen's column, full width less a margin | Top of the column, centred, 24rem at most | Same, centred on the column between the rail and an open side panel, not on the window |
| A full-screen flow (Dia do jogo, the TV board) | Top of the flow: its goal and "Fim de jogo" buttons are at the bottom | Same | Same |
| A sheet or drawer (a bottom sheet on a phone, a sidebar from tablet up) | Under its header, inside it: clear of the footer's actions and the close button, and a press on it is not a press outside the modal | Same | Same |
| A full-screen view over the app (media viewer, table pane, a side view or player panel on a phone) | Top of that view | Same | Same |
| A public page (no shell) | Top of the window | Same | Same |

Rejected: last write wins for teams (silent loss); CRDTs (heavy for a handful of organizers, and teams have rules such as the size of a lineup); snapshot-based undo (erases other people's work); a history on the server; an undo and redo history per tab, with header buttons, Ctrl+Z and a notice after every change (built 2026-11-22, removed 2026-12-06, C12.1: it was noise on every screen, it promised more than a tab's memory can keep, and almost every change is already taken back by doing the opposite in sight).

## 20. The caixa: parties, expenses and splits

Decided 2026-11-25, when the caixa was rebuilt after Splitwise's model: what was spent, who paid it, who shares it.

### Parties and entries

- Money moves between **parties**: the players and the group's **pot**. Every entry is a set of postings that add up to zero (`postings`), so positions always balance.
- Four entry kinds, append-only:

| Kind | Meaning |
| --- | --- |
| `charge` | A fee: a player owes the pot (mensalidade, avulso, other) |
| `expense` | One party paid an amount; `shares` say who carries it. Paid by the pot and shared by the pot: the caixa absorbed it |
| `payment` | Money handed from one party to another: settling up, or the pot paying someone back |
| `reversal` | Takes an entry out; the entry stays in the log |

- An expense's split is sent as typed (`equal`, `amounts`, `units`) and **resolved by the server** with `resolveSplit`, which the form also uses to preview. Shares are stored in centavos and always add up; leftover centavos go to the parties listed first.
- **Editing an expense or a payment** appends a new one of the same kind with `replacesId`. The replaced one stops counting. Editing a version already replaced or reversed is refused (compare-and-set). An edited payment keeps the pelada, championship or rateio it was recorded in, whatever view it is corrected from. A payment that marks a fee paid (`settles`) is not edited: the fee is unmarked instead (2026-12-04). Both are corrected from the line's "..." menu or its sheet, in every view of the caixa.
- Every entry may carry a **note** and up to six **attachments** by id.
- An expense or a charge may name the **session** or the **championship** it belongs to, so the caixa can be read one pelada or one championship at a time.
- A **rateio** (`Pool`) is Splitwise's group inside the caixa: a name and its members. Expenses and payments may belong to one, and then only its members (and the pot) take part, which the server checks. A payment may also belong to a pelada or a championship (`sessionId`, `competitionId`), like an expense or a fee, so settling up there counts in that view's balances; a payment that settles a fee counts where the fee does. Organizers make and change rateios, and members too when the group lets them record; a member sees the rateios they are in.
- **Paid or not paid, no payment method assumed.** A payment's `method` is optional. Marking a fee paid is a payment from its player to the pot, for its amount, that names the charge (`settles`); unmarking reverses that payment. `paidCharges` projects which fees are paid. Pix collection stays a later, opt-in layer (section 16) and is not on the screen.
- Projections: `positions` (every party), `balances` (players), `potCash` (what the pot should hold), `summarize`, `chargedPeriods`, `pairwiseDebts` (who owes whom, pair by pair) and `settlePlan` (the fewest payments, "simplify debts"). Nothing is stored.
- `splitCourt` now records one expense paid by the pot and shared among those present, instead of one charge each.
- **The price set when a pelada is marked is its court expense** (2026-12-04). It is not money until the day: who comes is not known, and a pelada still to come must stay free to cancel or delete. Until then the pelada's caixa and its overview show it as a planned line, derived from `Session.courtCost` and those in, outside every total and balance, with the court shortcut to record it early. `finishSession` records it (`courtEntryId`, confirmed, never optimistic) among those present, as `splitCourt` does, unless a court expense of that pelada already stands, nobody was present or the actor may not edit the caixa. Until that expense stands the price itself can be changed (`setSessionCourtCost`, confirmed, by whoever manages the day, from the rateio card of Dia do jogo, as the total or as what each one present pays); once it stands the caixa is the record and the way to another amount is reversing the entry there (2026-12-06).

### Who may do and see what

A group's `ledger` settings, edited live (they move no money):

- `recording`: `organizers` (default) or `members`. A member may record an expense **they paid**, never with the pot as payer or sharer, and a payment **they made to another player**. What reaches the pot, an organizer confirms. Members correct only what they recorded; charges are the organizers'.
- `visibility`: `own`, `spending` (default: own entries plus what the pot spent) or `everything` (balances too).
- Organizers always manage and see everything. Guests see their own position only.

### One caixa, read in many places (2026-11-26)

A pelada's, a championship's and a player's pages show the caixa narrowed to them, with the same entries, projections and sheets as the group's caixa and the same visibility rules: a player's money shows to them, to organizers, and to everyone only where `visibility` is `everything`. A player's view is their position in the whole caixa and the pairwise debts that involve them. Nothing is stored per view.

Rejected: multiple payers per expense (two expenses do the same, and the form stays simple); editing rows in place; a stored balance; a server-side "simplified" debt graph.

## 21. The group page and shared venues

Decided 2026-11-26.

### One place for the group itself

- The group has its own page at `/app/grupo/$groupId/sobre` ("Sobre o grupo": on the rail, and among the areas on the group's home on phones), for **everyone in the group** and for whoever opens the group from outside. `/app/grupo/$groupId` itself is the group's home, for its people; anyone else is sent on to `/sobre` (see "Two places" below). Its tabs are in the address (`?aba=`): `geral` (when and where, how it plays and what it costs, who organizes, what it takes to join), `locais` (usual days and the venues they are at) and `ajustes` (identity, entry policy, team size, caixa rules, invites, overrides).
- The settings tab shows only to someone allowed at least one of `group.edit`, `policy.edit`, `session.manage`, `ledger.edit`, and each block inside is gated by its own permission. The nav item is never gated: the tabs are. This replaces the old Ajustes screen and the Admin placeholder.

### Two places: the group's and the person's

Decided 2026-11-26. Nothing in the app is called "Início" or "Mais": each place is named for whose it is.

- **The group's**: `/app/grupo/$groupId` is its home (next pelada, what is waiting, numbers, every area), and its areas hang under it. **The person's**: `/app/voce` (their week across groups, their groups, a goalkeeper's work, and the way to Descobrir, the profile and the settings). `/app` is not a screen: it opens the group last opened, or Você for someone in no group.
- **The address says which group the app shows.** Switching group is navigating to that group's home; nothing else is set. The navigation follows the screen: a group's own screens name it, and an open pelada or championship belongs to one (`useShownGroupId` in `routes/app/route.tsx`). Only the viewer's own groups count; on a personal screen, or another group's page, the navigation keeps the group last opened.
- **The group last opened** is a preference of the browser (`ui:group`), written only by the group's own routes (`grupo/$groupId/route.tsx`) when the viewer is in that group. A pelada or championship opened by link moves the navigation while it is on screen but is not remembered, so going back restores the group the person was in.
- **Navigation.** Phone bar: the group (its mark and its short name, `shortNameOf`: an optional `Group.shortName` of up to 10 letters, else the name, cut; a second tap while on its home opens the switcher), Peladas, Caixa, Jogadores, Você. Rail: the group at its head (the switcher for someone in several), Resumo, Peladas, Campeonatos, Caixa, Jogadores, Sobre o grupo; then "Todos os grupos": Você (lit also on Perfil, which is reached from it) and Descobrir (its back arrow shows only on phones). Someone in no group has only the person's block.
- **The phone's bar is sized like a native tab bar** (2026-12-04): one 3rem row (icon over a short label, a 48px target), a 1px border, and under it the device's inset alone (`pb-bar`: `max(0.25rem, env(safe-area-inset-bottom))`), never a margin plus the inset. Its height is one CSS variable, `--nav-bar` in `styles.css`, which `pb-nav`, `max-h-pane` and `bottom-over-nav` (whatever floats just above the bar: sticky actions) read, so nothing else repeats it.
- **Rail cards.** Resting the pointer on a rail item opens a card beside it (desktop only; never on the page it leads to), a gap away from the rail's edge. Resumo lists the home's sections, which carry ids (`-shared/home-sections.ts`), as links that land on each. Peladas and Campeonatos show the latest three from `useRecent` (`-shared/recent/recent.ts`), the one source the group's home reads too: same order, same facts, same skeleton while loading (`useRecentSource` in `@/lib/data` reports readiness). Caixa leads with what the viewer owes (the same assertive nudge as the home's banner), then the pot for those who may see it. Jogadores lists its views (Elenco, then the statistics' tabs) and the overall ranking; Sobre o grupo shows its essentials. A card's data and code load only when it first opens.
- **The home's peladas and championships carry their facts as links**: the venue, the players, the matches and the goals of a pelada; the games, teams and goals of a championship. Each leads to the screen that has it in full; there are no separate shortcut chips. A fact nobody recorded is left out, never shown as 0.
- **Headers.** A group's screens lead with the group's mark and name; every other screen leads with the person's or nothing (`Screen` no longer defaults to a group), so the header says which of the two places this is. The header is the same in every group (C14.1, 2026-12-06, "One experience in every group"): a group's colour (`Group.colour`) paints its mark, wherever the mark shows, and never the chrome, so a group with no colour and one with a colour differ by their avatar alone. On a group's top-level screen (no back arrow) the header's identity is the switcher for anyone in the group, in one group or in several; its sheet lists the groups, then Você, "Criar outro grupo" and Descobrir. The same rule holds below the header: a block of the group's home, a section of the caixa or a filter of a list is there in every group, and one with nothing in it says so or offers its first action.
- **The week answers in place** through the same `AnswerPanel` and entry rules as the group's home, in a sheet that computes that one group's insights only while open.

### Hub bars (2026-12-04)

- **Inside a pelada or a championship on a phone, the hub's areas are the bottom bar**, each with the icon the app uses for it elsewhere (Visão geral `LayoutDashboard`, Partidas and Jogos `ListOrdered`, Times `Shield`, Jogadores `SlideTackle`, Caixa `CircleDollarSign`, Classificação `Table2` or `Network` for a bracket alone, Resenha `PartyPopper`, Mídia `Images`). The app's bar steps aside while a hub bar is on screen (`body:has([data-hub-bar]) [data-app-bar]` under `md` in `styles.css`): keyed to the bar, not the address, so a page under a hub that draws none (a team, a 404) keeps the app's bar; a match draws no bar at all (`data-no-bar`, C12.26). The way back to the group is the hub header's back arrow, the group's colour and, for its people, "Voltar ao grupo" at the end of "Mais" and of the header's "..." (C12.25).
- **Five fit; past that, four and "Mais"**, a bottom sheet with the rest. "Mais" takes the name and icon of the area open now when it is one of them, and carries the caixa's badge when Caixa is inside. Fewer than two areas draw no bar. The bar is portalled to the body: a hub is a size container, which would hold anything `fixed` to its own box.
- From a tablet up the areas stay chips in the header, now with the same icons.
- **A pelada's areas**, in order: Visão geral, Partidas, Times, Jogadores, Resenha, Mídia, Caixa (the phone's bar: the first four, then "Mais"). The resenha is a tab like the others once the day is finished, for anyone who may open the pelada (a visitor sees Visão geral and Resenha); it is no longer a page reached from a button on Visão geral.
- Rejected: a sideways-scrolling bar (a tab bar that hides tabs off its edge is not one a thumb trusts); six slots (labels like "Classificação" and "Jogadores" no longer fit at 360).

### Jogadores: the people and their numbers (2026-12-04)

The group's Elenco (the attribute table) and Estatísticas were two places, and only Elenco was on the phone's bar. They are now **one destination, Jogadores, with one row of views**: Elenco first, then the statistics' own (Números, Você, Duelo, Destaques, Rankings; Números holds the overview and the table since C15.6), then, for who may see ties, Afinidade (the whole group's, once a page of its own reached from an icon in the header). The people and what they did are the same subject, a row of views is how the statistics already worked, and one bar slot now reaches both.

- **Group**: `/app/grupo/$groupId/jogadores?aba=` (`elenco` left out of the address). The roster and the statistics are two components under one route (`Roster`, `Numbers` in `-shared/players/`), sharing the row of tabs (`-shared/players/tab-items.tsx`) and the screen's one `useGroupInsights`: the roster never computes statistics, and a group with no game yet still has its table. The view pressed is drawn in the background (`useDeferredValue`), as the statistics' tabs are. The search schema is `-shared/players/search.ts`; the group's period and sources stay in its route (`GroupNumbers`).
- **One screen, three scopes** (C16.19, 2026-12-07): a pelada's and a championship's Jogadores are the group's, scoped: the same tabs (`-shared/players/tab-items.tsx`, icons from `destination-icons.ts`), the same components (`Roster`, `Numbers`, `AffinityScreen` in `-shared/players/`) and the same address (`ScopedPlayersSearch`: the group's without period and sources). Each route builds a `PlayersPlace` (who the people are, the group's `member` data or none, the frame) and its numbers (`useStats` for the group, `useSessionStats` or `useCompetitionStats` for one subject) and hands them to `Players`. The group's page is a `Screen`; inside a hub the frame is the hub's main, and the phone's switch between list and table sits first in the view's toolbar, as the hub's header has no slot for it.
- **Pelada**: Elenco is who comes (the attribute table for the group's people, names for a guest; "nobody yet" before anyone answered); Números counts the day's matches (`oneDay`: who played enough is said in matches), a day logged as a tally included; Afinidade is the ties among who comes. A called-off day keeps its people and has no numbers.
- **Championship**: Elenco is everyone on its teams (the attribute table for the group's people, with a chip per team over it to read one squad; anyone else, an open championship's players included, reads names by team). The hub's Jogadores tab has no second row: its old views are the shared row's content; Rankings carries its scorers and team numbers above the rankings and its discipline after them. `/estatisticas` redirects to Números, `/artilharia` and `/disciplina` to Rankings (`#artilharia`, `#disciplina`).
- **Two views of one thing are one tab** (C15.6, 2026-12-06): Elenco is the people as a list (one line each, a big number, in order of overall: what the page "Ranking geral" was) or as the attribute table; Números (`aba=geral`) is the overview's cards or the table of everyone's numbers. `vista=lista|tabela` in the address is the person's choice and carries from one tab to the other; left out, the width picks: the list or overview under 48rem of the screen's `@container/views` wrapper (the screen and what opens beside it, so opening a player never flips the view), the table above. The server cannot know the width, so until the screen has measured itself (`useView`, `-shared/players/views.tsx`) both are drawn and CSS (`@3xl/views`) shows one; then only that one is drawn. On a phone the switch is one icon in the screen header showing the other view; from tablet width a segmented control first in the toolbar. The names of the views are in `-shared/players/views.tsx` only.
- **The list is the table's rows** (C15.9): `AttributeTable` draws either body from the same TanStack table (`view`), so the search, filters, order (the list's "Ordenar por" is the table's first sort) and an organizer's draft of scores with its save bar are shared. The whole line is the way in: the player beside the list from split width, else a sheet of the row's actions with "Ver perfil" in its footer. The row menu and that sheet read one permission-gated list (`attribute-table/row-actions.tsx`). The table has no multi-row selection; its bulk action is the draft.
- **Old addresses redirect**: `/app/grupo/$groupId/elenco` to the roster, `/app/grupo/$groupId/estatisticas` and `/app/pelada/$sessionId/estatisticas` to the same view with their filters (no `aba` means Geral there, never the roster), `aba=tabela` to Números on its table, and `/app/grupo/$groupId/ranking` to the Elenco list (its results rankings, such as goals, to the statistics' Rankings with who counts, all time unless the link said otherwise). Period-scoped score rankings went with the old page.
- Rejected: statistics as a link from the roster (two places still, and two levels of tabs); the numbers first (the destination is named for the people, and organizers live in the table).

### Usual days

- `Group.slots` replaces `venueId`, `weekday` and `startTime`: a non-empty list typed as a tuple, so "a group with no usual day" cannot be represented. The first is the **main** one. A group that plays Thursday nights and some Saturday mornings, or at two venues, has two.
- Scheduling a session starts from the usual day that comes round first, at its court if it names one, else the court last played on at its venue. A new championship starts at the main day's venue.
- Commands: `setGroupSlot` (add or change in place), `removeGroupSlot` (refused for the last), `setMainSlot`, all `group.edit`. `setGroupRotation` sets the rules for the next match (section 18).

### How a group plays: the court says (C15.8, 2026-12-06)

- **A group has no format and no team size.** `Group.format` and `Group.playersPerTeam` are gone, from the schema and from `createGroup`; `setGroupDefaults` became `setGroupRotation`, since the rotation rules were all it had left. Futsal, society or campo and how many a side are facts of a **court** (`Court.format`, `Court.playersPerTeam`), set in the court editor and nowhere else (the venue's Campos page, the court made with a new venue, the court added from a place picker), prefilled with the format's usual size (`formatTeamSize`: 5, 7, 11).
- **One reader**, `play.ts` in `@repo/domain`: `courtPlayedOn(places, venues)` finds the court and `placePlay`, `groupPlay`, `sessionPlay` return a `Play` (`format`, `playersPerTeam`, the `court` they came from). The web reads through `useGroupPlay(groupId)` and `useSessionPlay(session)`.
- **The order**, for each place in turn: the court it names; else a court a later place names at the same venue (a pelada at its group's usual venue with no court of its own is on the usual court); else the venue's first court. A pelada's places are its own, then its group's main usual day; a group's is its main usual day. A venue always has a court, so the next place is reached only when a venue is not known.
- **The one fallback**, when no court is found at all: society, seven a side (`fallbackFormat`, `formatTeamSize`).
- **What already stores its own keeps it.** A session keeps `playersPerTeam` (it starts from the court's when scheduled) and takes only its format from the court; a championship keeps the `format` and `playersPerTeam` it was created with, so its games keep a stable size when a court is edited later.
- **A new championship reads them from the courts it uses** (C16.8, 2026-12-07), never as a free choice: `playsInUse(places, venues)` lists every court in use (a place with no courts named uses all of its venue's) grouped by format and size. One way: shown as a fact with its courts. Several: the organizer picks which court the championship follows (the group's usual court when it is among them, else the first in use). No court: the group's usual court (`groupPlay`), else the fallback, said so in words. Changing the places afterwards (`setCompetitionPlaces`) does not change the stored pair.
- **Creating a group** asks for no format and no team size: it asks where and when the group plays, and each day shows what its court is played as. **Sobre o grupo** shows the courts of the usual days with their format, team size, surface and roof, each opening the venue's Campos page, where whoever may edit the venue (`mayEditVenue`) changes them; a group at a venue a club has claimed reads them and cannot change them.
- Considered and left out: a usual match length on the court. A pelada's default comes from the group's own past days (about ten minutes) and a championship's is 40 on the same court, so no default would read it.

Rejected: keeping the group's pair as an override of the court's (two places to set one fact, and the one nobody looks at wins); a format on the session (it would be a copy of its court's that goes stale when the court is changed).

### Venues are shared, so edits are accountable

- **Words** (2026-11-26): a venue is a *local* in the UI and a court is a *campo*; the address stays `/app/campo/...`.
- A venue has courts (format, team size, surface, roof: the format and team size are what every group, pelada and new championship there starts from, see "How a group plays"), an address, a Google Maps place id when picked from Maps, a time zone, opening hours (one span per weekday; an empty list is "not known", never "closed"), amenities, contact and a **claim**: `unclaimed`, or `claimed` by a club.
- **Who edits** (`mayEditVenue`, used by the UI and the API): its club's managers once claimed, and nobody else (section 25); until then whoever put it in the app (`Venue.addedBy`, absent on older rows) and an admin of any group that has a usual day there (2026-12-07). Anyone signed in may create a venue that is not in the app (`createVenue`, with its courts and maybe its pin, all at once). Courts are written in one list editor everywhere (`CourtsEditor`: rows with their facts, opened in place, add at the end; a draft in the new-venue sheet, live on the venue page and over a form) (C16.11).
- **Every edit appends a `VenueChange`** with who and what (`created`, `details`, `hours`, `amenities`, `contact`, `court`, `courtRemoved`, `location`, `staff`, `pricing`), shown on the venue page. That log is the price of letting several groups keep one page.
- `removeCourt` is refused for the last court and for a court a session, a usual day, a championship game, a booking that holds it or a price of its own points at.
- The venue never shows a group's members or money: groups and their days, upcoming sessions of the viewer's own groups and running championships there. Its agenda (section 25) also shows anyone signed in that a court is taken and by which group; a pelada's name, a booking's note, its price and who asked show only to that group's people and the venue's managers.

Built since (section 25): the `Club` and its managers editing alone, the venue's agenda and booking. Not built, and the model leaves room for it: the flow by which a club claims a venue (a claimed venue exists only in the seed), picking a venue from Google Maps (`placeId` is stored but nothing fills it yet), venue search by distance (PostGIS), and times shown in the venue's time zone (sessions still use the browser clock).

### Where a venue is: the geocoder (2026-12-07, C16.12)

- **Dependency**: OpenStreetMap's public **Nominatim** (`nominatim.openstreetmap.org`, `/search` and `/reverse`), asked from the browser through one module, `apps/web/src/lib/geocode.ts` (`searchAddress`, `addressAt`). Its data is OpenStreetMap's, the same the map tiles (OpenFreeMap) are drawn from. The real backend replaces the module with an endpoint of its own (its own Nominatim or Photon, or Google Places, which would also fill `placeId`); nothing else changes.
- **Its usage policy, kept**: at most one request a second from a page (one queue, spaced 1.1 s; a newer question cancels the one waiting), answers cached for the page's life, and **no search while typing**: the policy forbids client-side autocomplete, so a search is asked when a field of the address is left, on Enter or by "Buscar no mapa". The results show "© OpenStreetMap". The browser's Referer identifies the app; no e-mail or key is sent.
- **What is sent**: only the address text typed (street, neighbourhood, city) or the pin's point; never anything about the person or their group. Brazil only (`countrycodes=br`), answers in pt-BR.
- **In the new-venue sheet**: the first address found takes the view and the pin (unless a hand put the pin), the others are listed to pick; picking one fills the neighbourhood and city left empty. A pin put by hand asks `/reverse` and fills the address fields left empty, never what was typed.
- **Failing quietly**: no answer in 6 s, an error or an unexpected body is "the service is away": the sheet says so in one line and the pin is put by a tap, a drag or the centre button, as before.

Rejected: a group-owned copy of each venue (the B2B side needs one page per place); open editing by anyone (vandalism with no stake); a field-by-field revision history (the log says who and what; values are not kept).

## 22. Hiring a goalkeeper and public contact

Decided 2026-11-26.

### The offer is a call

- A goalkeeper offer is an `OpenCall` of kind `session` with role `goalkeeper` and an optional `pays`. Nothing new was modelled: a keeper accepting is an application (`pending`), the organizer approving is `decideApplication`, the group asking first is an invitation (`invited`).
- **One counter-offer, fixed once sent.** A keeper may accept at the offer or name their own price (`PlayerApplication.asks`), when applying or when answering an invitation. A counter-offer never books anything: the move goes back to the organizer, who approves that number or declines. There is no haggling back and forth; they talk on WhatsApp if they want to. `agreedPrice` is `asks ?? pays`. Only a session's goalkeeper call takes a price (`takesPrice`); the server refuses one anywhere else.
- **A booked place is outside the waiting line.** Approving writes the attendance with `booked: callId`. `rosterOf` confirms booked places on top of the capacity: a hired keeper never waits and never pushes a member out. The organizer's yes is the override, as before.
- **A session may have no limit on places.** `capacity` absent means every "in" is confirmed and nobody waits; `capacity: null` lifts a limit, absent leaves it as it is. Places are one of the day's rules (`setSessionRules`, in "Configurações da pelada"): they change before, during and after the day until it is called off, since they only decide who waits and a list set too short is corrected afterwards; money reads presence, never places. `updateSession` still takes them; no screen sends it since the pelada's settings sheet (C8.6.1).
- **Taking it back.** `withdrawApplication`: a player takes back their request, an organizer an invitation, and either side cancels a booking while the session is still scheduled. The application becomes `withdrawn`, a filled call opens again and the booked attendance becomes an "out". A booked member answering "out" does the same. Someone who withdrew may apply again; a declined answer stands.
- **The organizer approves the price they saw.** `decideApplication` carries the price on screen for a call that pays, and the server refuses it if the person now asks something else (they withdrew and asked again).
- **Money stays a separate, confirmed act.** Approving moves no money: the keeper may not show, and the caixa needs `ledger.edit`, not `call.manage`. On the pelada's goalkeeper page the organizer records the pay with one tap: an expense of category `goalkeeper` for the session, paid and shared by the pot, as the caixa's goalkeeper shortcut does. The keeper is not a party of the group's caixa, so they are named in the title. The page shows what the caixa already holds for goalkeepers that day, and a keeper it already covers shows as paid instead of offering the button again. The keeper sees only the agreed amount, never the group's ledger.
- The network card gains `booked` (days played in a booked place: how often groups hired them) and `contact` (only `network` channels). The keeper sees the group's record as the network may know it: days played in the app and keepers hired before, never who plays.

### Contact

- `Player.contact` holds WhatsApp, phone and Instagram, each with its own audience: `nobody`, `groups` ("who plays with me": shared groups, and, while a booked session is still ahead or being played, the people of that group, both ways) or `network`. Values are stored normalized (phone digits with the country code, the Instagram handle in lowercase); links are built by `contactHref` (`wa.me/<digits>`, `tel:+<digits>`, `instagram.com/<handle>`).
- Only the player sets it (`setContact`, one channel at a time, the actor's own profile): organizers never do, unlike other player details. Refused for a minor, and `visibleContact` returns nothing for a minor whatever is stored.
- Read scoping is the screen's in the mock (section 10).

Not built: a keeper's payout inside the app, ratings of a hired keeper by the group, notifications when an offer is answered, a keeper's own default price, and a payee outside the group named as a party on the expense.

## 23. Match lines and the app's Markdown

Decided 2026-11-26, when match events were completed.

### Own goals, card colours and moments

- **An own goal is an event of its own** (`ownGoal`), not a flag on `goal`. `teamId` is the team of whoever put it in, as on every line about a player, so "who was on the pitch" and lineups read it like a card. It counts for the other side through `scoringTeamOf` and `scoringSideOf`; every reader of the score goes through `scoreOf` or `scoringEvents` (the comeback record, the day's goal count, data quality). It is outside `creditedGoals`, so scorers, assists, claims and ratings never credit it; `tallyPlayers` and `matchPerformance` count it apart (`ownGoals`, a small rating penalty). A goal someone claimed cannot be edited into an own goal.
- **Cards are `CardColour`**: yellow, red, and a group's own colours (blue for minutes off, green for fair play, white). Suspensions and a championship's discipline and tiebreakers count only yellow and red; the other colours show in the match and its numbers and count in a performance by their own rule. A card is painted in its colour by fixed tokens (`card-*`), always with its colour in words.
- **A moment tells without counting** (`moment`, `MomentKind`): a chance, a save, the woodwork, a missed penalty, a foul, an injury, skill, a highlight, a comment, a mark of time (`time`: the kickoff, the break, the second half, the final whistle, said in its description). A comment and a mark of time are about the game and no one in it (`isAboutTheGame`): never counted in a team's numbers nor listed beside a player. It names up to six players, the protagonist first (who saved, who missed, who was fouled), and `teamId` is the protagonist's team, absent for a line about the game. It needs a player or a description. A moment's protagonist on a side counts as having been on the pitch, as a scorer does; the others named do not. Moments feed no score, ranking or rating yet.
- **Editing any line is one command** (`amendEvent`): a void of the line and its whole new version (`PlayContent`) in the same place, which may change its kind (a goal that was an own goal). Substitutions are taken out and logged again instead. `amendGoal` is gone from the contract; the board's quick scorer and assist use `amendEvent`.
- **Logging is weighted by how often it happens**: goal, card and substitution are one tap from the match; an own goal, a card of another colour and every moment are one step deeper. From the list of matches an organizer logs a line without opening the match.
- Every line is optimistic and never refetches on success (section 19). Binning a line shows the "Desfazer" toast.

- **What settles a level game is not play** (C12.47, section 11): `period`, `shootout` and `kick` are lines of the log outside `PlayContent`, so no reader of play counts a kick as a goal. Shoot-out kicks are their own numbers (`kickTallies`: scored, missed, keeper's saves; the day's `kicksScored`, `kicksMissed`, `kickSaves`), never goals, assists, scorers, ratings or data quality; `penalty` goals and `penaltyMissed` moments are play and stay apart. A goal's `extraTime` is set by `amendEvent` like any of its fields.

Rejected: own goal as `goal` with a flag (every reader of `scorerId` would need to remember it); one event type per moment kind (nine members that differ only in words); card colours as free text (no tokens, no rules).

### Markdown

- **What is stored is the Markdown source**, trimmed, at most 2,000 characters (`Markdown`, `maxMarkdownLength` in `@repo/domain/markdown.ts`). Never HTML, never a rendered form. `plainTextOf` gives a one-line text for previews, notices and accessible names.
- **The syntax is reduced**: paragraphs, line breaks, bold, italic, strike-through, links (and bare web addresses), bulleted and numbered lists, quotes and inline code. A heading renders as a bold line, never as a heading of the page (the text sits in a card with its own title). Images, tables and code blocks render as their plain text. Raw HTML is never rendered.
- **Where it is written**: a line of play's description, and a pelada's (`Session.description`: how the day went, or what to know before it; shown on the pelada's Visão geral). Organizers write a pelada's with `setSessionDescription` (`session.manage`, any time but after the day is called off, `null` clears it). A championship's is `Competition.description`, written the same way with `setCompetitionDescription` (section 11, "The championship's overview").
- **One renderer for the whole app**: `MarkdownText` (`components/ui/markdown.tsx`), on `react-markdown` with `remark-gfm`, an allow-list of elements, `skipHtml`, and links kept only for `http`, `https` and `mailto`, opened in a new tab with `noopener noreferrer nofollow ugc`. It builds React elements from a syntax tree, so there is no `dangerouslySetInnerHTML` and nothing to sanitise after the fact. `MarkdownEditor` writes a line of play's: a text area with bold, italic, list and link buttons, a preview tab that is the same renderer, and a counter near the limit.
- **A pelada's description is written as it looks** (2026-12-04, asked for by the product owner): a Tiptap editor (`@tiptap/starter-kit` with `@tiptap/markdown`) in the "Sobre a pelada" card, whose toolbar offers only the reduced syntax (links only `http`, `https` and `mailto`; no underline, no images). Headings, code blocks and rules have no button but stay readable, so a write-up that has them opens and saves without losing them. It reads and writes Markdown, so what is stored and how it is shown are unchanged; the limit is counted on the Markdown it writes. It is saved when the text loses focus and when the organizer is done, never per keystroke. Its code (about 150 kB gzipped) is a chunk of its own, fetched when an organizer is about to open it (pointer or focus on the button) and never by anyone else.
- **The server validates length only**; rendering is each client's, with the same rules. The native app will need a renderer with the same allow-list.
- **Media are never in the text**: no Markdown images or links to uploaded files. A line of play does not carry media either (an earlier plan here gave it `attachments`): media point at the lines they show (section 24).

Rejected: storing HTML; a WYSIWYG editor that stores HTML (the pelada's description uses one that stores Markdown, loaded only when opened); rendering through `marked` plus DOMPurify (a sanitiser to keep up to date instead of never producing HTML); allowing images in the text (they would bypass the attachment store, its limits and its scanning).

## 24. Photos and videos (2026-12-01)

Decided when pelada and championship pages gained a media area.

### Three things, kept apart

- A **media file** (`mediaFiles`) is bytes, uploaded first through its own path (`PUT/GET /api/v1/media/{id}?groupId=`, or `?venueId=` for a venue's own, section 25), like a player's photo. It has an owner (`MediaFileOwner`): the group whose pelada or championship it shows, or a venue. Photos are shrunk on the device to 2560px (`mediaImagePixels`); videos are kept as shot, up to ten minutes (`maxVideoMs`) and 250 MB.
- A **media item** (`media`) is what people see: its context (a pelada or a championship, `MediaContext`), its source (a photo with its size, or a video with its size, length and a poster frame the device took), a title, a Markdown description, the match and lines it shows, and who is in it. Taking one down sets `removedAt`; it stays, so the toast's "Desfazer" puts it back (section 19).
- A **note** (`mediaNotes`) is a pin at `x`, `y` (0 to 1 of the picture's own frame, so it stays on its spot at any size) with a line of text, and on a video `from` and `until` in milliseconds (absent: the whole video; `until` absent: four seconds, `noteShownMs`). Notes are rows of their own, so two people annotating one video never overwrite each other.

### The media points at the match, never the other way

- `Media.match` names the match, optionally the minute someone said, and the lines of play it shows, each with where in a video it happens (`atMs`). The match log is untouched: footage is added after the fact, often by people who may not edit the log, and one video can show several lines.
- A line edited later is voided and appended again with the same time and sequence (`amendEvent`), so **`lineNow` follows the link to the line's current version**; a line taken out with no new version drops out. `mediaOfMatch` projects a match's media by line for the timeline.
- Nothing is read from the file's metadata: the minute and a line's moment in a video are what someone said, never guessed (as section 18 asks of minutes).

### Who and what

- `media.add` (members and guests of the group, and its admins) adds media and notes; `media.manage` (admins) edits and takes down anyone's. Otherwise only the author edits (`mayEditMedia`, `mayEditNote`). A championship without a group has no media: there is nowhere to keep the files.
- **Minors are never named** (`mayBeTagged`): a picture of a group may still show one, but nothing links it to them, so no media ever reaches a minor's page.
- Every write is confirmed first (section 19), in `@/lib/data/media.ts`. Edits are live, with no Save button.

### On the screen

- One viewer opens over whichever page opened it (the gallery, the pelada's or championship's overview, a match), named in the address (`?m=` the item, `?t=` seconds into a video), so a moment can be shared and Back closes it. Its own video controls show where notes and lines are, and play down to a quarter of the speed.
- Notes are placed by a tap on the picture or in its centre, moved by dragging or with the arrow keys, and positioned on the element itself (like the side panel's width), since a fraction from data cannot be a class.
- A file the device cannot play is refused before upload, with what to do (export as H.264 MP4): the client cannot re-encode.

Rejected: media as attachments on match events (only organizers write the log, and one video covers several lines); notes inside the media row (concurrent annotators would overwrite each other); positions in pixels (wrong at any other size); reading the minute from the file's time (a phone's clock is not the match's).

Not built: links to footage hosted elsewhere, a championship game's own page, trimming, media on a player's profile, comments and reactions.

## 25. The venue as an app of its own: agenda, bookings, prices and people

Decided 2026-12-02, when the venue page became a hub.

### One place, five areas

- `/app/campo/$venueId` is a layout with its own header and areas, each its own URL, like a championship: **overview** (address, map, today, photos, hours, amenities, contact, who plays, the edit log), **agenda**, **campos** (courts and the price list), **equipe** (staff and managers) and **midia** (the venue's own photos and videos). What the viewer is to the venue (`VenueAccess`: may edit, manages, the groups they organize) is computed once per screen and passed down.
- No area's address ends in `/campo` or `/placar`: the shell treats those as the immersive session screens.

### Managers are the club

- A `Club` (`clubs`) has a name and a non-empty list of managers, who are accounts. `VenueClaim.claimed` names the club. `managesVenue` and `mayEditVenue` are the two rules, shared by the UI and the API: once claimed only managers edit; they also answer bookings and hold courts for the venue itself.
- `addClubManager` and `removeClubManager` (a manager only; the last one stays) are confirmed first: who runs a place is trust.
- **Staff are not accounts.** `Venue.staff` lists who works there with a role and a phone (`setVenueStaff`, `removeVenueStaff`), for whoever needs to call about a booking or the lawn. Listed people are shown to anyone signed in: the venue chose to list them.

### Prices are a list; a price is a projection

- `Venue.rates` is the price list: each `CourtRate` is weekdays, a span of the venue's day (an `until` at or before `from` runs past midnight, as opening hours do), an hourly price in centavos and maybe one court. `priceOf` prices a span minute by minute; a court's own line wins over an all-courts line, and among equals the first listed. **Any minute no line covers makes the whole price `null`**: to be agreed, never guessed and never zero. An empty list is "not known".
- The list is a setting (like a group's caixa rules), so it is edited live. It prices what is asked for from then on.

### Bookings

- A `Booking` (`bookings`) is one court, a start and an end, a status (`requested`, `confirmed`, `declined`, `cancelled`; the first two hold the court), who asked, the group it is for (absent: the venue's own hold, such as maintenance) and a **purpose**: a pelada, a championship, or neither with a few words. It carries the price the list gave when it was asked for; changing the list changes no booking. Nothing here moves money.
- **The booking points at the pelada, never the other way.** A pelada exists without a booking, as most do, and keeps its own time and place. When a booked pelada is moved outside what was booked, nothing is changed silently: `bookingOutOfStep` says so on both pages, and people fix it (the venue agreed to a span). Cancelling a pelada gives its court back.
- `requestBooking` takes one span or the same span week after week (up to 26, sharing a `seriesId`), all or none. For a group: `session.manage` in it, and the purpose must be the group's. With no group: managers only. **At a claimed venue a request waits for a manager** (`decideBooking`); a manager's own asking, and any asking at an unclaimed venue, stands at once: there, a booking is what the group says it arranged with the place, kept where every group that plays there sees it.
- A span is refused when it meets a booking that holds the court (`bookingClash`): first asked, first held, so a request also blocks. 30 minutes to 12 hours.
- `cancelBooking` (managers, the group's organizers, whoever asked), optionally with the later ones of its repeat. All of it is confirmed first: the other side acts on it, and it carries a price (section 19).
- **Who sees what.** Everyone signed in sees that a court is taken and by which group, as the venue page already shows who plays there and when. A pelada's name and a booking's note show only to that group's people and to managers; the price and who asked only to managers and to the group's organizers (`seesBookingPrice`). The venue's own holds show their reason to everyone: the venue wrote it for them. An organizer keeps seeing a request of theirs that was declined or cancelled, until its time passes. The mock serves every row to everyone; the real API must cut these fields by the same rule.

### The agenda

- `occupancyOf` is the one projection of what takes the courts: bookings that hold one, peladas there with no booking (drawn 90 minutes long, `sessionBlockMinutes`, since a session has no end) and championship games no booking covers. What a booking is for is never drawn twice. A pelada with no court named gets a lane of its own.
- The grid is days as columns and hours down the side, each day split into one lane per court; a day or a week, filtered by court, all in the address (`?dia=`, `?ver=`, `?campo=`). **It is laid out in the venue's time zone** (`zoned`, `instantOf` in `zoned-time.ts`), whatever the viewer's clock is. Hours the venue is shut are shaded; unknown hours shade nothing.
- A block's top and height follow data, so they are set on the element (as media notes are), not by class.
- Booking is by tap or keyboard on a free half hour, or the Reservar button; **dragging a span out with a mouse is only a shortcut** to the same form. A finger scrolls instead. `?sessao=` opens the form for that pelada, which is how a pelada's page sends its organizer here.

### The venue's own media

- `VenueMedia` (`venueMedia`) is apart from a pelada's `Media` on purpose: it shows no match and names no person, and it is the venue's to show to anyone signed in, not a group's to keep among its people. It reuses `MediaSource` and the media file store; a file's `owner` is now a group or a venue, which decides who may upload it and where it may be shown.
- Whoever may edit the venue adds, captions, assigns to a court and takes down (kept on the server, so it can be put back).

### The map

- `Venue.location` is a latitude and longitude, from an address found by the geocoder when the venue is put in (section 21) or **set by hand**. Whoever may edit taps the map, drags the pin, or puts it at the map's centre (the way with a keyboard).
- Drawn with MapLibre through `@vis.gl/react-maplibre`, on OpenFreeMap's public tiles (OpenStreetMap data): no key and no account. The library loads only when a map is shown. "Abrir no mapa" still opens Google Maps.

Rejected: a separate manager list on the venue beside the reserved club (two answers to "who runs this"); storing a booking's end on the pelada (every pelada would need one, and most have no booking); moving a booking along when its pelada moves (the venue agreed to a span); pricing on the client only (the server prices each span when asked); a group-bound `Media` context for venues (its permissions and its match and people fields mean nothing there); Google Maps for the map (a key and billing for a pin on streets).

Not built: the flow by which a club claims a venue and creates itself; moving a booking (cancel and ask again); paying for a booking and Pix to the venue; turning a booking's price into the pelada's `courtCost`; blackout rules beyond a venue hold; notifying the two sides of a request and its answer; a public page for a venue; geocoding and search by distance; the API cutting price and asker from booking rows for other groups.

## 26. Player reviews (2026-12-04)

Decided when players could first review each other beyond a star.

### A review replaces the peer star

- **`Review`** (`reviews`) is one person's view of a player in a group: who, whom, when (`at`, stamped by the server), optionally what it is about (`about`, below), a **main score** (`overall`, 0 to 100, the attributes' scale) and whatever **attributes** the reviewer also rated (`Attributes`: any groups, simple or detailed, often none). The main score is required: the quickest review is that number alone. The form makes it follow the attributes (`overallOf` at the player's position) until the reviewer moves it.
- **It replaces `PeerRating`** (`ratePeer`: one 1 to 5 star per rater and player, replaced in place). The star had no date, no history, no attributes and no pelada, so it could carry neither a trend nor "who reviewed when". The seed's stars became reviews (3 stars is 70, a step is 12, as the rating read them) and the rating's peer part now reads reviews, so nothing that read peers changed meaning.
- **Rows are kept.** Reviewing again adds a row; only each reviewer's **latest** review counts (`currentReviews`), so reviewing often adds no weight and the older rows give the trend its past. A review taken back keeps its row with `withdrawnAt` and counts nowhere, not even in the past of the trend.

Rejected: replacing in place (no trend, no history); one row per reviewer and pelada counting each (the same person would count once per day they played).

### What a review is about (2026-12-04)

A review is given anywhere in the app, not only after a pelada: from the player's view, the players tables' row menus (the group's, a pelada's, a championship's) and Você. It may say what it is about, `about: ReviewAbout`, a discriminated union:

- `session`: a pelada; `match`: one game, of a pelada or a championship; `competition`: a championship; `day`: a championship's games of one calendar date, on the championship's own clock (`gameDayOf`). A pelada is already a day, so `day` is only a championship's.
- Absent: an **overall impression**.

The link says where an opinion came from; it never makes one count twice. Only the reviewer's latest review counts, whatever it is about. It replaced the earlier `sessionId` field (the mock store upgrades old rows to `about: { kind: 'session' }`).

The sheet offers it discreetly, one line under the player ("Sobre: ..."), prefilled from where it was opened (a pelada's page or table: that pelada; a championship's table: that championship; elsewhere: overall), and lists only what the API would accept: overall, the prefilled link, the six most recent peladas and the championships both took part in.

`aboutFacts` decides, for the screens and the API alike, whether what a link names is of the group, over, and who took part, by the reading the pelada already used: a pelada's people are `presentBySession`; a game's are who were on its pitch (`participantsOf`, rosters for a championship game from before kick-off snapshots); a championship's or a day's, who played one of its finished games. A championship must be run by the group (`groupId`), and "over" for it means one of its games is finished.

Rejected: one optional id field per kind (several could be set at once); `day` as any date of the group (a pelada's date would depend on whose clock, and it is already a session).


### What they feed

- **The rating, not the attributes.** The peer part of `computeRating` reads `peerScoresOf`: the main score of each reviewer's latest review, organizers' and players' alike, each one voice, with the highest and lowest dropped from five reviewers on (`trimmedMean`). Its weight still grows with the number of reviewers and stops at 35%.
- **Attributes stay the organizers'** (section 18): reviews never write them. The reviews tab shows the group's view of each group and detail beside the organizers' numbers, so an organizer can act on it with a save of their own, dated and accountable like any edit.

Rejected: averaging reviews into the attributes (the organizers would lose the one number that is theirs, and a burst of reviews would rewrite every snapshot).

### Who reviews whom

`reviewRefusal` decides, for the screens and the API alike:

- Nobody reviews themselves; the reviewer and the player are both in the group.
- **Organizers** review anyone in the group. **Members and guests** review only someone they were at a finished pelada with (`presentBySession`: answered "in" and not marked absent, or on the pitch of a finished match), so every opinion comes from the pitch.
- A review **about something** (a pelada, a game, a championship or one of its days) needs it of the group, over, and the player there, and a player reviewer there too (`notThere`, `notFinished`, `otherGroup`). Taking part in the same pelada, game or championship is playing together, so such a review needs no other shared pelada. An overall impression from a member or guest still needs one finished pelada together: championship games alone do not count there yet.
- **A minor is reviewed by the organizers only.**

### Who reads what

`reviewAccess`, by the viewer's standing:

| Viewer | Reads |
| --- | --- |
| Organizers (`reviews.view`) | Everything: every current review with its author, date, what it is about and attributes; each voice apart; every point of the trend; reviews far from the consensus marked (`isOutlier`, 20 points) |
| Anyone else in the group, the player included | Once **three** people reviewed (`minReviewersShown`): the consensus, how many reviewed, the attributes' consensus and the trend. Before that, only how many. Never who, never when someone reviewed, never a point of the trend made of fewer than three |
| The reviewer | Their own reviews of the player, all of them, with what each is about, withdrawn ones marked, and which one counts |
| Outside the group | Nothing (the network card carries no group's numbers, section 10) |
| Anyone but the organizers, about a minor | Nothing |

What a review is about is shown only where a single review already is (the organizers' list, the reviewer's own history), never beside the consensus: a link carries a date.

**Anonymous to players, accountable to organizers.** Players say what they think without answering to the person; organizers, who already set attributes and act on abuse, see who said what. The form says so before anything is sent. The trend moves one review at a time, so with few reviewers a step could hint at one opinion: that is why points of fewer than three are not shown, and neither are the dates of reviews.

### Anti-abuse

- Only people who played together review each other: no drive-by reviews.
- The latest review per reviewer counts: spamming adds rows, not weight.
- The extremes are dropped from five reviewers on, and the peer share of the rating is capped.
- Organizers see who reviewed and which reviews stand far from the rest.
- Not built: an organizer setting a reviewer's reviews aside, a cooldown between reviews, weighting reviewers by how far they usually stand from the group.

### Trust: confirmed, not undone

`reviewPlayer` and `withdrawReview` are confirmed first and never optimistic (section 19): others read them and the rating moves with them. The way back is taking a review back, in sight, from the reviewer's own list, after a short question; it cannot be undone, and reviewing again is always possible. Base register everywhere: no volt, no tilt, no celebration type.

### On the screen

- **The player's view has an Avaliações tab** (`?aba=avaliacoes`): the consensus (for organizers, each voice too), the viewer's own reviews with the way to review and to take one back, the trend (the group's consensus and the viewer's own reviews as step lines, on the attribute history's chart), the attributes beside the organizers', and for organizers who reviewed. The overview keeps one card: the viewer's last review and the way to review again.
- **Right after a pelada**, its page (finished, for its people) offers to review everyone the viewer may review from it ("Avalie quem jogou"): "Avaliar"/"Continuar" opens on the first one not reviewed yet, "Escolher jogador" on the list. The list is searched by name, with avatars, and marks who was already reviewed about that pelada (with the score given). The button is "Enviar"; after it the sheet **moves on by itself** to the next one not reviewed yet, and back to the list when nobody is left, which is one tap away all along ("Todos"). Moving on was chosen over returning to the list: the common case is reviewing everyone, and the list is there for jumping. Attributes only for whoever opens them.
- **Anywhere else**: the players tables' row menu ("Avaliar", for whoever the viewer may review; members, who have no editing menu, get a menu of "Ver atributos" and "Avaliar"), the player's view (its overview card and Avaliações tab, straight on that player) and Você ("Avaliar alguém": the group, if there are several, then the same list). The pelada index's own table does not offer it: its review card does.
