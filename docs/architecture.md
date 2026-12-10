# Architecture record

The technical source of truth. The product spec (`Joga Bonito — Product Spec (v0.1).md`) states intent; where the two disagree on a technical matter, this file wins. Section numbers and the headings under them are cited from code comments: keep them stable. History is in git; this file states the rules as they are now, each with the reason that still informs it. Items marked **Unverified** were not confirmed against a primary source.

Where to find the rest:

- The contract (every resource and command): `packages/domain/src/contract.ts`. This file names commands to explain rules; it does not list them.
- Progress, open items and the backend plan: [roadmap.md](roadmap.md).
- Agent rules for the web app: `AGENTS.md`.
- Feature designs with their option analysis: `docs/design/*.md`. Built as described here; where a design and this file differ, this file wins.

## 1. Guiding principles

- Build the architecture the product needs at scale from the first commit. Sequencing is negotiable; quality is not.
- One TypeScript domain (`@repo/domain`) owns every rule. UIs, AI and sync all produce the same typed commands.
- Plain Postgres is the contract with the storage vendor. Every vendor sits behind an adapter.
- The API is the only door to data (one named exception: section 9).
- The product name lives in one config value (`app.name` in `@repo/i18n`). Packages and identifiers are neutral (`@repo/*`).

## 2. Build order

1. **Whole-product UI on web, against a mocked backend.** Done as a prototype (see the roadmap).
2. **Backend**, built from the contract, `@repo/domain` and this file. In production since 2026-12-08 (`docs/backend.md`).
3. **Native (Expo)**, a screen-by-screen port of the web app. Preceded by a throwaway spike on a low-end Android phone (session-day board, offline logging, push-to-talk).

This order replaces the spec's "Team, build plan and metrics" and its pre-code checklist where they differ.

## 3. Repository

pnpm workspaces and Turborepo, scope `@repo/*`.

```
apps/web             TanStack Start: the pages; its server only renders and passes /api on
apps/api             Hono: every server path, the store, sign-in, agents, migrations (@repo/api)
apps/worker          outbox and background jobs (to be added with the backend)
apps/mobile          Expo (after web and backend)
packages/domain      Zod schemas, the contract, commands, events, policies, pure logic
packages/api-client  typed client and OpenAPI document, generated from the contract
packages/mocks       mock server (MSW), seed scenarios, provider simulators
packages/i18n        ICU messages, typed ids
packages/design-tokens
packages/config      shared TypeScript and lint settings
```

- `@repo/domain` is pure: no framework, database, network or Node imports; it compiles without DOM or Node globals. Lint and type-check enforce it.
- Sport-free modules (identity, groups, trust, payments, notifications, venues) should import nothing soccer-specific, so they can be extracted if another sport is ever validated. Not enforced by lint yet.
- Gameplay is soccer-native: hardcoded soccer types (goal, card, goalkeeper), with formats as data (futsal, society, campo, team size).
- Web and native share logic, not components.
- `apps/web` imports nothing from `apps/api` and `apps/api` nothing from `apps/web` (lint enforces both); the web app's server reaches the API only over HTTP. What both agree on beside the contract (cookie and header names) is `@repo/domain/wire`.

## 4. Backend shape

- **Standalone API service**, separate from the web app: a **modular monolith** (hard module boundaries, modules talk through public interfaces and domain events), deployed as an API process plus a worker process.
- **Framework: Hono.** The domain stays framework-free.
- **Contract: OpenAPI generated from the Zod schemas** in `@repo/domain` (`pnpm --filter @repo/api-client generate` writes `openapi.json` and the typed client).
- **Transactional outbox** for domain events, feeding notifications, ratings, projections and real-time signals.

Why: entry policies, the ledger and roster changes need single-transaction consistency; a stateless API scales horizontally; boundaries plus the outbox let a module become a service later.

Rejected: an API inside the web app or as TanStack Start server functions; microservices; a function per route; NestJS; tRPC or Hono RPC as the contract; GraphQL.

## 5. Writes, events and history

- **Every write is a named command** in `contract.ts`: a Zod-validated input and the resources it `touches` (decided 2026-12-09, not built: the command's answer names the subjects and versions it wrote instead, section 9), checked for permission and idempotent on the caller-generated id. UI, AI and offline sync send the same commands. The contract does not declare a command's permission: today each mock handler checks it (`allow(ctx, groupId, action)` in `packages/mocks/src/backend.ts`), so that map is the one place it is written down.
  - Ids are generated by the caller (time-ordered UUIDs), so a retry repeats the same request and offline work has its final ids. **Found 2026-12-09**: the web app's `newId` and the API make random UUIDs today. Decided the same day, not built: new entity ids become UUID version 7; command ids, request ids and invite codes stay random; old ids stay as they are, so an id's order is a tie-break and an index's locality, never the order between devices ([design/data-loading.md](design/data-loading.md), section 1).
  - **The actor is never in the input**: it comes from the authenticated request. Three commands are callable without one (`anonymous`), for a guest who came by an invite link: `joinByInvite`, `answerSession` and `claimProfile`.
  - A change to a shared, contended thing is **compare-and-set**: the input carries what the caller saw (`before`), and the server refuses if it no longer holds (teams, the next-match plan, a game's plan, dates, places, times).
- **Append-only where history matters**, projections for everything read from it:
  - **Match log** (`matchEvents`): every event carries the client's own time (`at`), a per-match sequence (`seq`) that breaks ties within one instant, who recorded it, its `source` (`admin`, `scorekeeper`, `claim`) and its `status` (`official`, `pending`, `rejected`); projections read official events only. An edit is a `void` of the line plus its new version (`amendEvent`), never a rewrite. Event types: play (`goal`, `ownGoal`, `card`, `substitution`, `moment`), corrections (`lineup`, `void`), goal claims (`claim`, `confirm`, `reject`), what settles a level game (`decider`, `period`, `shootout`, `kick`; section 11), the running clock (`clock`), and championship outcomes (`walkover`, `abandoned`). Scores, statistics, standings and who was on the pitch are projections in `@repo/domain`.
  - **Session tally** (`tallies`): a day's goals logged without matches. Append-only; the latest stands (section 18).
  - **Ledger**: entries whose postings sum to zero, corrected by appended reversals and replacements (section 20).
  - **Attribute edits** (`attributeChanges`), **rulings** and the **championship history** (`competitionLog`) are append-only logs too.
  - **Everything else** (groups, memberships, sessions, venues, settings) is a relational row updated in place, with an audit log for sensitive changes such as policy overrides (`overrides`). Deleting is a tombstone (section 8, "Deleting").
- Money is integer centavos (`Centavos`), never floats. Timestamps are UTC instants except where a field is a `LocalDateTime` on purpose (championship dates, section 11).

Why append-only for matches and money: offline merges lose nothing, claims and disputes are a natural sequence, changes that feed public ratings are accountable, and statistics can be recomputed when formulas change.

Rejected: full event sourcing for every aggregate; plain CRUD with an audit table.

## 6. Identity and authentication

- **`Player` is separate from the account.** A `Player` is the person in the game and may have no account (`Player.account` is `guest` until someone claims it). Claiming links them (`claimProfile`). Admin-added guests and link-in guests are the same thing.
- **Tiered first click on an invite link.** By default name only: a guest `Player` bound to the browser by a session. Phone OTP only when something needs it: the context's entry policy, claiming on another device, money, admin rights.
- **Entry policy and invite are separate records.** A policy (`EntryRule`, a rule tree in `trust.ts`, evaluated by `evaluateEntry`) is set per context; each invite link carries its own requirements (nothing, phone or identity) and bypasses the policy. The policy binds by standing (`ruleForStanding`): trust rules apply to guests and outsiders; regular members answer only to the debt rule; admins are never gated. An admin confirming someone the policy would refuse is an override, appended to `overrides`.
- **Merging two profiles of one person** is required but **not built**. It must not rewrite match or ledger rows: a merged id resolves to its canonical player at read time. Design open.
- **Auth: Better Auth, self-hosted inside the API**, tables in our Postgres. It only proves who signed in; guests, minors and guardian links are domain logic. The ways in, by the owner's decision of 2026-12-07, are a link by email and Google, extensible to any OpenID Connect provider; there is no phone code, so where this section says phone OTP, read a signed-in account. An account meets a `Player` by a claim link or by making one, never by matching an email (`docs/backend.md`, package 6).

Rejected: OTP before confirming; Neon Auth (phone OTP signs in existing users only, beta); Clerk, WorkOS, Auth0.

### One person, many groups

- **A person belongs to the app, not to a group**: one `Player` per person, one `Membership` per group. A guest is a `Player` nobody claimed.
- **What is the person's** (on `Player`, the same in every group): names, `nickname`, photo, birth date, country, foot, weak foot, talent, height, weight, positions, club, contact, account and `code`. **What is the group's** (on `Membership`): role, billing, attributes, playstyles, who brought them and when. Reviews, ties, attendance and money are rows that carry their group. Nothing of a membership is copied to another group.
- **Who an organizer can find** (`reachOf`): by name, only adults they already share a group with; anyone else only by the person's own code (`Player.code`, eight characters, made and replaced by its owner, `setPlayerCode`). A minor is never found.
- **What they see before the person joins** is `PersonCard`: names, shown photo, whether there is an account, groups in common. Nothing else.
- **A profile nobody claimed is added at once** (`addExistingPlayer`). **Someone with an account is asked** (`inviteToGroup`, resource `groupInvitations`) and joins only on accepting (`answerGroupInvitation`), since a membership opens their contact, birth date and reviews to the group. One invitation per person and group waits at a time; after a refusal the group may not ask again for `reinviteAfterDays` (30). An organizer may withdraw it (`withdrawGroupInvitation`).
- Someone removed and found again starts a fresh membership; `restoreMember` puts back a removal as it was.
- **Known gaps**: (1) `nickname` and `position` sit on `Player`, so one group's organizer renames or repositions a person for every group (`updateMember` writes them); a per-group display name is a change of its own. (2) Organizers may edit a person's details even after they have an account (`mayEditPlayer`); this should narrow to unclaimed profiles. (3) `joinByInvite` always creates a new `Player`, even for someone signed in. (4) Merging is not built.

Rejected: a `Player` per group linked to an account (every cross-group read needs the link, and merging becomes the normal case); adding an account holder without asking; searching everyone by name; finding people by phone number (confirms an account to a stranger); a pending status on `Membership` (every reader would have to skip it).

## 7. Authorization

- **Roles and actions** are one pure table in `@repo/domain` (`permissions.ts`): `can(standing, action)`, where the standing is the actor's role in the context. Rules that need more than a role are pure functions beside the data they judge (`mayEditVenue`, `mayEditPlayer`, `reviewRefusal`, `awardBallotRefusal`, `mayBeTagged`, `reachOf`, ...). The API and the UIs call the same functions; the API is the enforcing authority, the UI only hides or disables.
- Every command checks a permission (section 5: the map lives in the mock's handlers, not in the contract). Every read must be scoped by the actor: the mock does not do this (section 10, "What the mock fakes"), so read scoping is a backend requirement, not a reference.
- Entry policies are data (section 6). Overrides are logged.
- Minors: never found by search, never photographed, contact never stored, reviewed and tagged only as the rules say (sections 6, 18, 22, 24, 26).

Rejected: CASL; an external authorization service (OpenFGA, Cerbos), kept as a later option behind the same functions.

## 8. Data

- **Database: Neon Postgres in AWS sa-east-1.** RDS or Aurora remains a valid later destination. Clients never hold a database credential; no row-level-security reads from clients.
- **Extensions**: PostGIS for geo search, JSONB for flexible payloads, pgvector for semantic search. No business logic in vendor-specific features.
- **ORM: Drizzle**, generated SQL migrations checked in, tested on a Neon branch per pull request.
- **Ids: UUID v7**, generated by the client or the API. Public links (invites, public pages) use separate short random slugs that can be revoked and expire.
- **Files** behind an adapter; provider not chosen. Files are uploaded first and referred to by id; a command never carries bytes. Three stores with their own upload paths and scoping: `attachments` (caixa receipts, read-scoped by the caixa), `photos` (a player's picture, section 18) and `mediaFiles` (photos and videos of a pelada, championship or venue, section 24).
- **The data model is designed from the domain schemas and the contract**, not from the mock store's layout.
- **LGPD erasure** is a separate anonymisation command (not in the contract yet); append-only tables are never deleted.

Rejected: Supabase (the API-only door removes the value of its bundle); Firebase SQL Connect; PlanetScale Postgres while PostGIS is unavailable there.

**Unverified**: PostGIS and logical replication on Neon; Neon's file storage offering.

### Deleting

Everything an organizer makes can be deleted; nothing is erased.

- **A deletion is a tombstone**: the row stays with who deleted it and when. Scoped reads skip it and everything that belongs to it (a pelada takes its matches, events, teams, answers, tallies, poll, media and calls; a championship its games, rulings and log; a group every row of the group, its caixa included; a venue its media and change log). A command naming something deleted is refused as not found.
- The restore commands (`restoreSession`, `restoreCompetition`, `restoreGroup`, `restoreVenue`, `restoreMatch`, ...) stay in the contract; the app offers none, because a deletion is confirmed before it is made (section 19).
- **Append-only logs are untouched**: they are hidden with what they belong to. Projections change by reading less.
- **A match is deleted by `discardMatch`**: status `discarded`, counted nowhere. A championship game keeps its place in the schedule as discarded, so a format change can bring it back.
- **Money is never deleted.** A pelada or championship whose caixa entries still count cannot be deleted until they are reversed in the caixa. Deleting a whole group is the exception: its caixa leaves sight with it, untouched, and comes back if the group is restored.
- **Courts held are given back** when a pelada, championship or group is deleted (as on cancelling). Restoring does not take them again.
- A member is removed (`removeMember`), not deleted: their history stays. A venue is deleted only when nothing in sight uses it. An invite link is revoked (`revokeInvite`). Divisions of a series and pools (rateios) are not deleted.
- In the mock the tombstones are a list beside the tables (`packages/mocks/src/deletions.ts`); the real API keeps them on the rows.

## 9. Client data, real-time and offline

Built:

**What is true now (2026-12-07, docs/backend.md):** in a build with `VITE_PROTOTYPE=0` the same collections read the real API. Realtime is interim: the page polls `GET /api/v1/changes?since=` (resource names only, leaving out what the same page wrote) and reads the named lists again; no vendor, no local-first store yet.

- **TanStack DB** collections in the web app, one API-backed collection per resource, behind `@/lib/data`. Components read with live queries and never write to a collection directly.
- **Two write styles** (the one list of what is optimistic):
  - **Confirmed first** (the default): wait for the API, then refresh the resources the command touches. Money, trust, rulings, anything public or with server-side consequences.
  - **Optimistic**: the row is written locally at once, then sent; a refusal reads the truth back (decided 2026-12-09, not built: as an optimistic transaction over the confirmed rows, below). Only: match events (`recordGoal`, `recordOwnGoal`, `recordCard`, `recordSubstitution`, `recordMoment`, `recordClock`, live `recordPeriod`, `recordShootout`, `recordKick`, `amendKick`, `voidEvent`, `amendEvent`), presence (`markPresence`), team management (`changeTeams`, `planNextMatch`, the team-draft commands) and live attribute edits (`setAttributes`, `setPlaystyles`). For events and presence the row the client writes is exactly the row the server stores. An optimistic command never refetches on success: several are in flight at once, and one answer would erase the others' local rows.
- **Real-time is signals only**: "resource X changed". The backend publishes after commit, through a managed pub/sub vendor (not chosen) with short-lived channel tokens from the API; no data passes through the vendor. Clients refetch through the API. The prototype uses a `BroadcastChannel` (one browser only). Section 19 has the client rules.

Decided on 2026-12-09, not built (the plan, its wire shapes, its fifteen steps and its measurements are in [design/data-loading.md](design/data-loading.md), whose section 1 says who decided what; until each step ships, "what is true now" above stands):

- **Rows are read by subject, not by resource.** A subject is what a screen opens: the reader's own rows (`me`), a group's core (`core:<group>`), one day (`day:<session>`), one championship (`cup:<competition>`), a group's history (paged). A subject is a key added beside a row's stored scope, not a new scope: the stored scope (`g:`, `k:`, `p:`, `v:`, `c:`) keeps deciding who may read, which lock a write takes and who hears of it; the subject only says which rows travel together. A row may sit in two (a session's row in its day and in the core or the history). A row belongs to a subject by its own fields only; the people, photos and venues a subject's rows name travel beside it, resolved when it is read.
- **Three ways to read, and no other**: a subject's snapshot (one request for any number of subjects, each whole and at one version, or what changed in it since a version); a page of history (a resource, a group and a cursor on the row's own date, with the id as tie-break); a named query (`queries.ts`) for anything computed over history or crossing groups, the directory included. Nothing preloads every list.
- **Collections stay one per resource**, fed by one adapter of ours on TanStack DB's sync interface from subject snapshots; a read waits for its subject.
- **Where projections run.** In the browser, from the subject's raw rows: everything of a live or opened day and of a championship (score, table, leaders, roster, rotation, standings, scorers, suspensions). In the API, on request, as named queries over the subject's rows, read from Postgres, with the same `@repo/domain` functions: records, show-up, the peer mean, bonds, statistics, recaps, balances, review summaries, a person's career and everything section 10 lists as crossing groups. Where a live edit feeds a number (a rating's overall), the API serves the reduced history (results, the peer mean and count) and the browser finishes it. A day joins the served history when it is marked finished.
- **Every subject has a version**: the latest sequence number of a write that touched it. Every read returns it and a signal carries it. A goal moves its day's version only; a group's history version moves when a day is finished, reopened or corrected, and on a ledger entry, a review, an attribute change or a membership change. The API remembers a served answer's reader-free reduction until the history version moves and applies the reader's rules (section 10) on every request: an answer is never remembered per version alone. The browser keeps each answer and revalidates it with an `ETag`.
- **Versions stand on writes committing in sequence order**: the store takes the number inside the write's transaction, so all writes run one at a time. That is the rule "what changed since" is safe by, and a ceiling; it is reopened by name when a write waits more than 50 ms for its number, and replaced then by a sequence per stored scope, never a plain database sequence. Every answer carries the store's `epoch`: after a restore a device reads its subjects whole again.
- **Optimistic writes are the library's optimistic transactions**: the rows live in a layer over the confirmed rows, a re-read never erases them and a refusal removes exactly them. This replaces writing the row as if confirmed, and the read barrier of section 19. One ordered outbox per device sends the commands; a command's answer names the subjects and versions it wrote, which replaces refreshing its `touches` by resource name (section 5). Only the optimistic commands above may wait offline; a confirmed-first command never queues.
- **A signal is a subject, its version and the page that wrote, nothing else.** The browser asks the API what changed in that subject since the version it holds; a reconnect, a tab coming back and a returning visit ask the same. A change in what the reader may see (a role, a removal, the caixa's visibility) is told by an `access` digest on every subject answer, and the browser then reads the subject again whole. Channels: one per group, one per person.
- **The vendor is chosen by trial** at the signals step, before open sign-up: AWS AppSync Events first and Azure Web PubSub as the runner-up, behind the `signals` port ([design/data-loading.md](design/data-loading.md), section 7; Pusher was dropped: its tokens need a call per channel), by these criteria in order: a region in Sao Paulo, short-lived per-channel tokens the API signs, publishing over HTTP after commit, a price that tolerates idle connections, a light client for the browser and Expo. The poll stays for good as the fallback (about 60 s and on reconnect); until the vendor it asks every 1.5 s on a day's or a championship's screens and every 15 s elsewhere.
- **Kept on the device.** The reader's subject, the core, the subjects last opened and the last named answers are persisted per account (TanStack DB's SQLite persistence) and caught up by version, so the app opens on its last data at once; signing out or losing a membership removes them. Nothing is kept that the reader could not already see; it is not encrypted in the browser; where the browser has no storage the app runs from memory as today.
- **The session day is local-first, through the API alone.** The day's subject is held whole on the device; the board reads and writes it; every action is a match event with a client id and time; the durable outbox sends the same commands when it can; the UI is the same online and offline, with a queue indicator. A service worker keeps the app's shell and an opened day's code, messages and photos, so the app also starts with no connection. A queued command is stored with its contract version and the API keeps accepting it. No sync engine: a version per subject, the "since" read and idempotent commands are the sync, so "the API is the only door" holds without exception. It has **not** been tried offline, across devices or after a restart: an early throwaway proof against the mock comes before the contract is touched, and the real one on phones before it ships. **PowerSync** (through its TanStack DB collection, for session-day data only) is the named fallback if that proof fails; it would bring back two constraints: its sync rules must mirror the authorization functions (a named exception to the one door), and its upload queue must call our command endpoints. It also needs logical replication on Neon, which cannot be turned off again and keeps the database awake.
- **A way back and a guard.** Until the old lists are removed, a server flag sends every client back to whole lists. The contract tests return for the new reads only (who may read what), an exception to the no-tests rule (confirmed by the owner on 2026-12-09; `AGENTS.md` says so from the read API's step). Outbox depth, refused replays, forced re-reads and signal delay are counted in production.

Rejected: own Server-Sent Events endpoint (Vercel's WebSockets were ruled out as this on 2026-12-09); a sync engine for all data; ElectricSQL (its team joined Neon in 2026-08 and its cloud is winding down) and Zero (no offline writes) for the session day; Neon Realtime for now (beta, not in South America, needs irreversible logical replication), named as the engine to look at again for the read half once it is generally available in sa-east-1 with on-demand loading and persistence in its TanStack DB adapter ([design/data-loading.md](design/data-loading.md), section 9); an online-only board; stored projection tables (reopened only by name, once the worker exists, for a named query whose cold answer passes 300 ms at real volume); parameters on all 39 lists with projections left in the browser; one list request per resource of a subject; named queries as the only read.

**Verified on 2026-12-09** (each product's own pages): TanStack DB is a release candidate (latest 1.0.0-rc.1.7, no stable 1.0); its sync interface for an adapter of our own is in the installed version; SQLite persistence (browser OPFS, Expo) and `@tanstack/offline-transactions` are shipped but not installed or tried here; PowerSync's docs label its TanStack DB collection Alpha. **Unverified, to prove before the contract changes**: that the library's persistence wraps an adapter of ours; the outbox across a restart and several tabs; optimistic transactions with several commands in flight on the match day; the signal vendors, known from their own pages only.

## 10. The mock phase

**What is true now (2026-12-07, docs/backend.md):** the mock is the default build. A build with `VITE_PROTOTYPE=0` starts no mock server: the app's own server answers the contract from Postgres, running the handlers of `@repo/mocks` one command at a time on a private copy and storing the difference (the interim store). Sign-in there is an operator-made link; there are no personas. Since package 7 (2026-12-08, docs/backend.md "Typed store") that store is a table per resource with foreign keys, append-only histories and per-group locks (writes to different groups run at once), and lists, files and the change feed can be scoped by the actor (`apps/api/src/scope.ts`, built and proven, off until `READ_SCOPE=on` once nine screens read another way: docs/backend.md "Typed store", "Reading"); the generic `store_rows` is kept current beside it until release N+1.

- **The UI only calls `@repo/api-client`.** Mock Service Worker handlers in `@repo/mocks` answer, including delays, errors and permission denials. The handlers validate input, enforce permissions and entry policies, and are idempotent on the command id.
- **Fidelity is split on purpose:**

| Part | Fidelity |
| --- | --- |
| The contract and Zod schemas | Exact: the specification the backend must satisfy |
| Domain logic in `@repo/domain` (balancer, competition engine, policies, ledger arithmetic, projections) | Real; the backend imports it unchanged |
| Mock storage, auth and sync internals | Deliberately crude, **not a reference** |

- **Reads wait for their data**: every read hook in `@/lib/data` calls `useReady(...)` with every resource it reads, so a screen suspends instead of reading "still loading" as "does not exist". The `/app` route's loader starts every read (`warm`) beside the screen's code; a 300 ms grace (`useLoadGrace`) shows close arrivals as one screen. A failed read shows a retry where it is read (`DataBoundary`, `RouteError`); public pages use one gate (`DataGate`). **Decided 2026-12-09, not built** (section 9, [design/data-loading.md](design/data-loading.md)): a read waits for its subject, the loader starts the reader's own subject and the core and then the subjects a person is likely to open, and public pages ask named queries only. The mock answers subjects, versions, the "since" read and every named query with the same domain code, so both builds keep one read path.
- **Signed-in routes render client-side** in the prototype; public pages are server-rendered from seed data.
- **Seed and personas**: named seed scenarios and an "act as" switcher (organizer, player, guest, goalkeeper), plus any member of a real group imported from an earlier app (`packages/mocks/src/macacos`, with real names and photos, so the prototype must not be public). The organizer persona is an admin of every seeded group.
- **AI is not built.** When it comes it sits behind one port, `interpret(input, context) -> proposed commands`, validated like any command: the model only ever proposes commands.
- **External providers are simulated** inside the mock (a player confirms their own Pix; `verifyIdentity` passes at once). The backend puts each provider behind a port of its own (payments, identity verification, messaging, signals); none exists in code yet.
- **One switch**, `VITE_PROTOTYPE` (on by default): off, the mock server does not start and `/dev` answers 404; the personas remain the only identity. The app imports `@repo/mocks` by value only as `@repo/mocks/ids`; the server and seed load through one dynamic import in `@/lib/data/backend`. A build with the flag off has not been inspected.

### Handoff to the backend build

The backend is built from the contract, `@repo/domain` and this file; the frontend is a consumer to keep working, not the specification. The contract tests in `@repo/api-client` were meant as a black-box HTTP suite that runs against the mock now and the real API later; they are parked while prototyping and stale (`AGENTS.md`).

### What the mock fakes

This list is a backend requirement list. Everything here is crude or missing in the mock and must be real in the API.

- **Transactions and concurrency.** A command that fails half-way can leave partial writes; two admins editing one roster are not serialised beyond compare-and-set.
- **Read scoping.** Every list returns every row to anyone; scoping is done by the screens. The API must scope every read by the actor. **What is true now (2026-12-08):** the API can scope rows (`apps/api/src/scope.ts`), with `READ_SCOPE=on`; it ships off until the screens that list other groups' rows read another way (docs/backend.md "Typed store", "Reading"): a person lists their groups' rows, `ties` only with `ties.view`, the people and groups those rows name, the venue directory, bookings and open calls, their own availabilities (all of them with `call.manage` somewhere), invitations to them or to a roster they manage, and a file only when they see its row. The field-level rules below are still the screens' (a visible row is visible whole). The sensitive cases, each a rule the API must apply:
  - **Ties** between players: only to whoever has `ties.view`.
  - **The caixa**: ledger rows and attachments by `LedgerSettings.visibility` (own, the pot's spending, everything).
  - **Reviews**: a review's `reviewerId` (and its row, with `about`) only to its author and to `reviews.view` in its group; to the rest of the group only the projections (`reviewSummary`, `reviewTrend` without points of fewer than three reviewers); nothing outside the group; nothing about a minor to anyone but organizers.
  - **Ballots**: a person their own ballot, everyone the projection (`bestOf`), never who ranked whom.
  - **Personal data**: birth dates scoped to the groups someone shares, never a minor's; height, weight, country likewise; attributes and their edit log to the group.
  - **Contact**: each channel (WhatsApp, phone, Instagram) only to its audience (`nobody`, `groups`, `network`) as `contactRelation` defines (shared groups, plus the people of a group the player is booked to play for while that session is scheduled or live). A minor's contact is never stored (`setContact` refuses it). A contact phone is what the player typed, not the verified phone.
  - **The network card**: an outsider applying to a call is judged on `networkCardOf` (days played, show-up, groups, verifications, vouches). The API serves the card, never the rows behind it, never another group's attributes, ratings, ties or money, nothing about a minor. For an outsider, "games" in a policy are days played.
  - **"Free to play" posts**: only to organizers (`call.manage` somewhere); refused for minors.
  - **A person's history across groups** (`/app/voce/estatisticas`): the API serves a person their own history and never another group's rows or another person's cross-group history.
  - **Finding people**: the search runs on the server (by name or code, rate-limited, the same answer for "does not exist" and "may not be reached") and returns `PersonCard`s only. An invitation goes to its group's organizers and the person invited. A `code` is returned only to its owner and minted by the server.
  - **Media**: a pelada's to the group and whoever played it; a championship's to its group and its teams' players. A team's picture is a group media file that whoever may see the team must be able to read, without opening the group's other files.
  - **Team drafts**: only to whoever may operate the board.
  - **The invite page**: anyone holding a link sees the names of who is confirmed for its session, and nothing else (no profiles, history or money).
  - **An outsider playing a session** (a hired keeper, someone from a call): its overview, matches and plain team lists; never the group's players' attributes, ratings or its list of sessions.
  - **Bookings**: a pelada's name and a booking's note only to that group's people and the venue's managers; the price and who asked only to managers and the group's organizers (`seesBookingPrice`).
- **Authentication and sessions.** The actor is a header the client sets. No login, OTP delivery or guest session.
- **Link-in guests.** A request with no actor may answer for, or claim, any unclaimed profile. The real API binds a guest to the browser that joined and never accepts this.
- **Payments.** A player confirms their own Pix to the pot, standing in for the provider's webhook. No splits, settlement or refunds.
- **Files.** Uploads are a `PUT` of the bytes, kept in browser storage. The real API hands out signed upload URLs, checks and re-encodes what the bytes claim to be, scans them, transcodes videos to one playable format and makes posters itself, derives photo sizes, and removes uploads nothing refers to.
- **Multi-device sync, offline and conflict detection.**
- **Outbox, background jobs and notification delivery.** Reminders are a button.
- **Real-time signals.** A `BroadcastChannel` reaches tabs of one browser only, with no reconnect or tokens. The real adapter must read everything again when it reconnects.
- **Geocoding** goes from the browser to OpenStreetMap's public Nominatim (section 21); the backend replaces it with an endpoint of its own.

Real in the mock: input validation, command authorization, the entry policy with logged overrides, idempotency on the command id, compare-and-set, and the append-only rules of the match log and the ledger.

## 11. Competition engine

The engine is ours, in `@repo/domain`: pure functions over matches, the match log and rulings. Open-source libraries are only references and test oracles.

### A championship is a list of stages

A competition holds its teams (the shape of a session's board team, so the same board manages them) and an ordered list of **stages**. Each stage says where its teams come from (an **entry**), how they are seeded, and its rules.

| Stage `kind` | What it is |
| --- | --- |
| `league` | One table: legs, or `gamesEach` with pots for a league phase |
| `groups` | N tables drawn from pots or in order; `opponents: 'paired'` makes group A play group B |
| `knockout` | Ties of one or two legs; a rule for the final, third place, and what settles a level tie |
| `swiss` | Each round pairs teams of similar points who have not met |
| `doubleElimination` | Upper and lower brackets; out after a second defeat; optional grand-final reset |

Entries: `registered`, `table` (places m to n), `groupPlaces`, `bestOfPlace`, `winners`.

- Points (win, draw, loss, and optional shoot-out points) and an ordered **tiebreaker chain** belong to each table stage. A tie nothing breaks is never broken by chance in a projection: the rows keep a stable order and are flagged, and a cut line inside such a tie leaves the place undecided until a ruling draws lots.
- **Presets are data** (`presets.ts`): a list of stages with defaults. Only a preset that the simulation (`simulateChampionship`) can finish across team counts is offered.
- Every stage kind is handled by an exhaustive `switch` over `kind`, in the domain and the screens, so a new kind does not compile until each place decides.
- **Swiss** rounds are paired as they go, from the table after the rounds before, never twice against the same team, deterministic; a round is frozen once any of its games is played; a bye is a win with no goals. **Double elimination** adds `bracket: 'upper' | 'lower' | 'final'` to a game's context and key suffix, so existing keys never change; it is a final stage.

### Derived, never stored

- Tables, brackets, who enters a stage, whether a stage is finished, the champion, suspensions, notices, phases and zones are projections.
- **Fixtures due** (`fixturesDue(competition, matches, log, rulings)`) lists the games that should exist now; the server creates the missing ones after every command that can change them. A fixture's id comes from its key (stage, group, round, tie, leg), so generating twice adds nothing. A game added by hand (league stages only) has a caller id and no key.
- The domain never reads the clock: `now` is passed in, and the server enforces deadlines.

### Games: the plan and the facts

- A game row is the **plan**: who, round, when, where, which leg, referee, reforcos asked for it (section 18, "Reforcos"). It changes until the game is played, compare-and-set (`planMatches`).
- **Postponing** clears the time and keeps when it was and why; it is plan, not a status. Any plan that sets a date clears it.
- What happened is the **match log**. A **W.O.** is an event (`walkover`, naming who did not come); its score comes from the stage's rule and counts in tables, never in scorers, records or ratings.
- `Match.status` gains no championship statuses: every session screen reads it.
- A game snapshots both teams when it starts, so a later roster change never rewrites who played.
- A two-leg tie is settled on aggregate; only its deciding leg needs a decider.

### A level game: extra time, shoot-outs, golden goal

- **Three log lines that are not play**: `period` (extra time began; `goldenGoal`, `untracked`), `shootout` (`bestOf`, who kicks `first`, `style` `penalty` or `running`, optionally a whole `score`) and `kick` (team, `order`, outcome, optional kicker and keeper). They are outside `PlayEvent`, so `scoreOf`, `effectiveEvents`, `tallyPlayers`, `participantsOf` and the timeline never see them. A goal's `extraTime` flag counts only while a `period` stands. `decider` (`by` penalties or lots) stays for a level result with no shoot-out detail.
- **The score is every goal**, extra time included. A shoot-out never changes it and is shown apart ("2-2 (4-3 pen.)").
- **One fact per thing** (`decider.ts`): the standing extra time is the latest unvoided `period` (`extraTimeOf`); a match's decider is the latest standing `shootout` or `decider` line (`deciderOf`); a declared shoot-out score wins over kicks. A decider counts only while what it settles is level (`matchResultOf`), so a goal voided or added later can make it disappear and come back.
- **Two readers**: statistics read `statOutcomeOf` (a game won in a shoot-out is a draw for wins, ratings and records); who won the game is `matchResultOf(...).winner` (a pelada's "who stays", the win limit, knockout ties).
- **Tables**: a table stage's `shootout` points (`{ win, loss }`, off by default) give its winner and loser those instead of a draw's; the game is still drawn in the form.
- **Knockout ties**: the aggregate sums each leg, extra time included; on a level aggregate the last leg's decider settles it, else `betterPlaced` sends the better seed through, else the tie waits.
- **A rule only prepares the screen** (`stageDeciderRule`, `sessionDeciderRule`, `levelOptions`); the log says what was played.
- **The whistle on a level score**: a championship game offers `levelOptions` (none: it ends at once); a pelada always asks (`sessionLevelOptions`, every way on the card), its draw rule only putting one first. Opening the question writes nothing.
- **Nothing ends by itself**: a golden goal scored or a decided shoot-out is announced on "Fim de jogo", which still takes a tap.
- **`shootoutState`**: decided as soon as one side cannot be caught, then sudden death one kick each past `bestOf`; kicks after the deciding one are ignored; the kick order is a help, never enforced; a shoot-out still going has no score (`null`).
- **`untracked` extra time** (written down afterwards without its goals) leaves the regular-time score unknown (`regular: null`).
- **A pelada's day table** gives both sides of a game won in a shoot-out the draw's point.
- **Kicks** credit the taker and the keeper of a saved kick (`kickTallies`; a declared score credits nobody), are never goals or rating input, and are shown only on the day's numbers (`dayLeaders`) and the match.
- **Screens never sum legs**: whether a last leg leaves its tie level is `tieLevelWith`; the aggregate is `settleTie`'s.
- **What a result says beyond its score** ("pror.", "(4-3 pen.)") is worded by `match-result.tsx` and its `result.note.*` messages; no screen composes it by itself.
- **Writes**: `recordPeriod`, `recordShootout`, `recordKick`, `amendKick` live and optimistic; `recordMatch` takes `period`, `shootout` or `decider` with its goals when written afterwards (confirmed). `recordGoal` and `recordOwnGoal` take `extraTime`.

Rejected: away goals; a silver goal as a setting (it is extra time ended by hand at the break); a set extra-time length or halves; best of how many or the shoot-out's style as settings (chosen when it starts); the app drawing lots for a knockout tie (the organizer records who won the coin).

### Rulings: decisions others act on

A **ruling** is an append-only row with author and reason: a team's **withdrawal** (with its rule: `annul`, `walkover`, or `byHalf`, the default: annul if it played under half its games), a **points deduction**, a **draw of lots**, a **suspension** change, a **late entry**, and the **void** of an earlier ruling. Tables and fixtures read them. Rulings are confirmed first and never optimistic: they are public statements, taken back only by a void ruling.

### Changing the format during the championship

Played games are facts and never change. A change of stages (`changeStages`) shows an **impact preview** (games kept, discarded, created; tables before and after) computed by the same projections, and is the one change drafted before it applies. Unplayed games that no longer fit are discarded, so they can come back. Confirmed first: the server generates games from it. `stagesProblem` returns typed codes the screen words, and a draft that the simulation cannot finish is refused.

### Scheduling

- **A championship starts and ends at a local date and time**: `startsAt` and `endsAt` are `LocalDateTime` ("2026-12-07T19:30", fixed width, compared as text) read on the championship's `timeZone` (IANA, default `America/Sao_Paulo`), never instants, so they mean the same whatever the device's clock. The end is after the start, at most two years on (`CompetitionDates`). A date with no time is 00:00 for a start and 23:59 for an end (`wholeDayDates`). Required on `createCompetition`; changed by `setCompetitionDates` (compare-and-set).
- **Every planned game kicks off between them, both included**: one rule, `gameDateProblem(competition, instant)` in `competition-dates.ts`, for screens and server. Only the kick-off is checked. `planMatches` and `scheduleCompetitionMatch` refuse a new date outside; a game kept where it was is not checked again.
- **A change of dates never moves a game and is never a dead end**: `setCompetitionDates` carries `unschedule`, the ids of exactly the planned games that would fall outside (`gamesOutside`); the server takes only their date and refuses if the list is no longer exactly those games. A game already played or in progress outside the new dates blocks the change.
- **Stored data**: a championship saved with day-only `startsOn`/`endsOn` is upgraded on load (00:00 of the first day, 23:59 of the last); one saved with no dates gets them from its games (`derivedDates`). A new season keeps its source's length and hours (`datesFrom`). These are upgrade paths of the prototype's stored blobs; the backend's model has `startsAt`/`endsAt` only.
- `clashesOf` warns, never refuses: a team in two games at once, a court used twice, too little rest, a blackout, an unavailable team, hours, a referee in two games or refereeing their own team.
- **Assisted scheduling** (`proposeSchedule`, `auto-schedule.ts`) proposes a date, time and court for games with none, from daily windows (`PlayTime`), a first and last moment within the championship's dates, a game length, courts with their venue's opening hours, and games per team per day. Games go in order of play to the earliest kick-off that takes them; a round never kicks off before the last kick-off of an earlier round; nothing is squeezed: a game that does not fit is left out with a reason (`noTime`, `order`, `full`, `teams`). Applying sends the plans through `planMatches`, confirmed, in batches of 200.

### Abandoned games

An abandoned game is a match event (`abandoned`, with a minute if known), not a status. Its **decision** is part of the event and the latest one stands: `pending` (no result, the stage stays open), `resume` (back to the schedule with its log), `replay` (counts for nothing; the engine creates a new game for the same fixture, id suffix `~2`), `stands` (the score then counts), `awardHome` or `awardAway` (the W.O. score). Cards of an abandoned game stand even when replayed; its goals count only if its score does. Confirmed and logged.

### Discipline: suspensions

The competition's `discipline` (default: 3 yellows or a red suspend for 1 game) feeds `suspensionsOf`, a projection over card events. Yellows in a game where the same player saw red do not add up. A suspension is served by the team's next games with a result, in the order played, whether or not lineups were logged. A suspended player in a logged lineup is a warning, never a refusal. A `suspension` ruling adds or takes off games. Only yellow and red count (section 23).

### Registration, availability and referees

`changeCompetitionSettings` (compare-and-set) holds:

- `registration`: `closesAt` (after it nobody new joins a roster unless a `lateEntry` ruling allows that player), `maxPlayers` per roster (refused) and `minPlayers` (a warning). A team joins only while the first stage is not complete and registration is open.
- `availability`: court **blackouts**, periods when a **team cannot play** (instants), and a team's **hours** (wall-clock times in the competition's time zone).
- `referees`: names, optionally tied to a team. A game's plan carries its `refereeId`. `assignReferees` proposes an even share. Fees are money and stay out.

### History and notices

- The server appends a **history entry** (`competitionLog`) for every championship command, with its actor and data, never text: the screens word it. Organizers and the teams' players read it; the public page does not.
- **Notices** are derived: entries that touch a player's team newer than their `seenAt` marker (`noticesSeen`, one row per player and competition, `markNoticesSeen`).
- Delivery outside the app (push, WhatsApp, e-mail) needs the backend.

### Divisions and seasons

A **series** links competitions (`seriesId`, `season`, `division`, 1 the top) and says how many teams go up and down. `finalRanking` orders a finished competition's teams and refuses ties lots have not settled; `nextSeason` proposes each division's teams; `startSeason` copies stages and rosters, confirmed. Zones are a projection (`zonesOf`).

Rejected: adopting a bracket library as the engine; storing tables or brackets; W.O., postponed or abandoned as match statuses; deleting a withdrawn team's games; storing suspensions or notices.

### Building a format by hand

The Formato screen edits stages one by one as a draft with the impact preview; before applying or creating, `simulateChampionship` plays it to the end with random results and a format that cannot finish is refused.

### The championship's areas

Five tabs and a menu, each area with its own URL (`championship-hub.tsx`): Visao geral, Jogos (Lista, Agenda), Classificacao (one view per phase), Times, Jogadores, and "Mais" (Midia, Caixa, Historico, Regras, Formato). Old addresses (`/estatisticas`, `/artilharia`, `/disciplina`) redirect into Jogadores. On a phone the tabs are the bottom bar (section 21, "Hub bars"). Areas a viewer may not use are filtered out before grouping. Shared links never break: areas were regrouped, never moved to new URLs.

### Who plays a championship

- **`Competition.players`** holds who the organizer signed up, on a team or waiting for one; `competitionPlayers` adds everyone on a roster and is what screens read. A championship from before sign-ups has no list, so its rosters are who plays.
- Creating picks teams (at least three) and players one by one from the group, none by default. `changeCompetitionPlayers` signs players up or off afterwards, confirmed and logged; taking off someone on a roster is refused. Registration closes rosters, not sign-ups.
- **A championship's Times is the pelada's board** (`-shared/team-editor/board-editor.tsx`, section 18): the people waiting are the signed-up, there is no attendance, and "Montar times" shares the signed-up among the teams only while registration is open and before any game is played. Rosters change only through `changeCompetitionTeams` (web: `editCompetitionTeams`), confirmed first since the server may create games from them.
- A new season carries over only who was waiting: players move with their team.

Rejected: rosters only, with no list (someone picked but not placed would be lost); the whole group by default.

### Phases

- **`phasesOf(view, matches)`** (`championship-phases.ts`) reads the stages as the phases people follow: `upcoming`, `running` (games played of games it takes) or `done` (who won it, who it sent on, its finishing order). Stages are not always a chain, so who a stage sent on is read from every later stage whose entries name it.
- A phase opens its own view: `/tabela?fase=<stage id>` or `/chave?fase=<stage id>`; without `fase`, or with an unknown one, the phase being played (`currentPhase`), so old links keep answering.

### The championship's overview

The overview follows the pelada's: what waits on someone first, then a grid of cards ordered by where the championship is (before, during, over), then media and the resenha. Every championship gets every block; an empty one says so or offers its first action. "Sobre o campeonato" is `Competition.description` (Markdown, section 23), written by organizers with `setCompetitionDescription` and kept by "Salvar" (section 19). "Avalie quem jogou" is the pelada's review card with `about: { kind: 'competition' }` (section 26). The caixa card counts entries linked to the championship under the caixa's visibility rules; a championship of no group has no caixa, reviews or media.

### The best of a championship

- **Resource `competitionPolls`**: `{ id, competitionId, award, ballots }`, with the session poll's `RankedBallot` and the same `bestOf` (section 18, "The best of the session"). Awards: `bestPlayer`, `bestKeeper`. Counted things (scorers, assists, attack, defence) are shown, never voted. A separate resource because the session `Poll`'s `sessionId` is read by statistics, the group home and the career, which stay pelada-only.
- **Who votes and who is named** (`awardVoting`, `awardBallotRefusal` in `competition-awards.ts`, for server and screen): voting opens when the championship is `finished`; the group's organizers vote, and anyone on the pitch of one of its finished games; only those who played are named (for the keeper's award, goalkeepers); nobody ranks themselves.
- **`submitCompetitionBallot`** sends the ranking whole, confirmed first; an empty ranking takes it back; the first ballot creates the poll under the caller's id.
- **The vote closes** (`awardVote(competition, now)`): `waiting`, `open` once finished, `closed` when an organizer closed it (`closeCompetitionVote`, `voteClosedAt`) or `awardVoteDays` (7) after `finishedAt`, which the server stamps when the champion becomes known. Nothing is written when the days run out. A corrected result that reopens the championship clears both stamps. Nothing reopens a closed vote.

### A championship game is played like a pelada's match

- A game has the pelada match's page (`campeonatos/$competitionId/jogos/$matchId`), built from the same code in `routes/app/-shared/match/`: started, played live (`live-match.tsx`), given its result ("So o placar", web `recordResult`), with lineups, lines, numbers, reforcos, media and reviews (`about: { kind: 'match' }`).
- `correctLineups` and `recordSubstitution` take a championship game once it has sides, checking newcomers against the championship's people.
- **`reopenMatch` is refused for a championship game**, so "Fim de jogo" asks first there.
- The game sheet keeps the plan (when, where, postponing, W.O., abandoning, the decider of a level tie); results are entered on the page.

## 12. Quality gate

While prototyping (see `AGENTS.md`), a change is done when `pnpm check` passes (lint, build, type-check) and it was looked at in the running app at 360, 768, 1280 and 1920 wide. Lint enforces: domain purity, no raw colours, palette classes, arbitrary values or inline style, no literal text in JSX or text props, named exports only, and no reach into collection internals.

Before a public release the tests come back: unit and contract tests (Vitest, parked in `packages/*/src/*.test.ts`), and the Playwright suite (flows, route walk, accessibility, catalog visual baselines in four themes), removed after commit `1ef24ab`. The roadmap lists what to restore.

## 13. Language and strings

- Code, schemas, commands and API fields are in English, using the glossary below. URLs are in Portuguese (`/app/pelada/...`, `/i/...` for invites, `/c/...` for public championships).
- User-facing text lives in `@repo/i18n` as ICU messages with type-checked ids, pt-BR only for now, formatted through `@/lib/intl` (FormatJS underneath).
- Messages are split by area (one file per area in `packages/i18n/src/messages/pt-BR`). The web build puts each area in the chunk of the code that names its ids (`apps/web/vite/messages-by-area.ts`, `apps/web/src/lib/messages.ts`), so a screen's messages arrive with the screen.

**Unverified**: FormatJS on React Native.

### Glossary

| Term in code | Meaning |
| --- | --- |
| `Session` | One match day: a pelada in the UI and URLs. Never "jogo", which is a match |
| `Billing` | How a member pays: `monthly` (mensalista), `dropIn` (avulso), `hired` (a paid goalkeeper) or `unset` (nobody said: no fee). Read through `billingOf` (section 20, "Members and how they pay") |
| `Ledger`, `LedgerEntry` | The caixa: a track-only record of fees, expenses and payments |
| `Party` | Who money moves between: a player or the group's `pot` (o caixa, kept by the organizers) |
| `Share` | One party's part of an `expense` entry, in centavos |
| `Attachment` | A file attached to a ledger entry: a receipt, a Pix comprovante |
| `Pool` | Rateio: a named set of people who share expenses apart from the pot |
| `Player` | The person in the game; global; may have no account (`account: guest`) |
| `Group` | A set of people who play together. It has no format or team size: those are its court's (`Play`) |
| `Membership` | A player's role, billing, attributes and playstyles within a group |
| `EntryRule` | An entry policy: a rule tree of trust requirements for a context |
| `Invite` | A limited-use, expiring link carrying its own requirements |
| `GroupInvitation` | A group asking an account holder to join |
| `Match` | The shared atom produced by sessions and championships |
| `SessionTeam` | A team of the day and whoever is in it now. The present; history never reads it |
| `BoardTeam` | A team as the board stores it: the sheet, the column's place, the card order, its other formations |
| `MatchSide` | A team as it lined up for one match, copied into the match. The past |
| `Lineup` | A formation, one nullable slot per place, a bench, optional `spots` |
| `NextMatchPlan` | What was said about a session's next match: overrides of the proposal, gone once it starts |
| `RotationRules` | Rodizio: how a group, or one pelada, changes match. They only prepare the next match |
| `TeamDraft` | A kept sketch of a day's or championship's teams |
| `SessionTally` | The day's goals logged without matches |
| `LoggingReview` | What an organizer could complete or check in a log, and its 0-100 score; a projection |
| `reinforcements` | Reforcos: who of a side or team is lending a hand to a team not theirs; a mark, never a team |
| `MatchTimes`, `SessionTimes` | Planned and real start and end, as one value |
| Events (`goal`, `ownGoal`, `card`, `substitution`, `moment`, `walkover`, `abandoned`, `period`, `shootout`, `kick`, `decider`, `clock`, `lineup`, `void`, `claim`, `confirm`, `reject`) | Lines of the match log (section 5) |
| `CardColour` | Yellow, red, and a group's own (blue, green, white). Only yellow and red feed discipline |
| `Decider` | Desempate: what settled a level game, a shoot-out or a call |
| `Stage` | One part of a championship, with where its teams come from |
| `Ruling` | A decision about a championship that others act on |
| `Series` | Divisions played season after season |
| `LogEntry` | One line of a championship's history, as data |
| `Attributes` | An organizer's 0-100 view of a player in a group (atributos) |
| `Rating` | The Nota: the number used for teams, blending attributes, peers and results |
| `Review` | One person's dated view of a player's level in a group (avaliacao), maybe about something (`ReviewAbout`) |
| `AttributeChange` | One line of the append-only log of attribute edits |
| `Position` | One of thirteen Brazilian positions (GOL, ZAG, LD, LE, VOL, MC, MEI, MD, ME, PD, PE, SA, CA); optional |
| `Line` | A position's broad line, derived with `lineOf`, never stored |
| `Playstyle` | What a player is known for in a group (habilidades), from a catalog or a `CustomPlaystyle`; feeds nothing |
| `Tie` | An organizer's "play together" or "keep apart" about two players (afinidade) |
| `Venue` | A place with courts (a local in the UI), shared by every group that plays there |
| `Court` | One court of a venue (a campo in the UI): format, team size, surface, roof |
| `Play` | What is played somewhere: format and team size, read from a court (`play.ts`) |
| `UsualSlot` | One of a group's usual days (dia de jogo); the first is the main one |
| `Club` | The business that runs a claimed venue; its managers are accounts |
| `Booking`, `CourtRate`, `VenueStaff`, `VenueChange` | A court held for a span; a line of the price list; someone who works there; a line of the venue's edit log |
| `OpenCall` | A vaga: a group asks the network for a player or for teams |
| `PlayerAvailability` | "Livre para jogar": a player's post saying when and where they can play |
| `NetworkCard` | What someone outside a player's groups may know of them |
| `Media`, `MediaFile`, `MediaNote`, `VenueMedia` | A photo or video people see; its bytes; a pin on it; a venue's own |
| `Markdown` | Text written in a reduced Markdown, stored as source (section 23) |

## 14. Hosting and operations

**What is true now (2026-12-08, docs/backend.md "The backend as its own app"):** the API is its own app, `apps/api` (Hono), deployed as a **second Vercel project** (a Node function on Fluid compute in `gru1`, Sao Paulo) with Neon Postgres, and run locally as a plain Node server on PGlite in a folder (`DATABASE_URL=pglite://...`). Vercel is a named interim chosen by the owner on 2026-12-07: the app uses no host's API outside its two thin entries (`src/node.ts`, `src/vercel.ts`), so the move to the containers below is a change of deploy, made when the worker is built. The browser calls only the web app's address; the web app's server passes `/api/*` on to the API (`API_URL`) and asks it for the public pages' data over HTTP. Releases go API first, then the web app, and the API of release N serves the web app of release N-1 (`docs/operations.md`, "Deploying"). No worker or queue yet; logs are one JSON line per request on the API's stdout; the operator works through `apps/api/scripts/backend.mjs`.

The target, unchanged:

- **Web**: Vercel.
- **API and worker**: Docker containers on AWS ECS Fargate in sa-east-1, as infrastructure-as-code (Terraform or SST, not chosen).
- **Background jobs**: a Postgres-based queue (pg-boss or Graphile Worker, not chosen) behind a small interface, enqueued in the same transaction as the state change.
- **Observability**: OpenTelemetry traces, metrics and structured logs, with a correlation id on every command from client to outbox; Sentry for errors.
- **Product metrics** are computed from domain events in Postgres; PostHog only for UI funnels. Analytics carry ids, never names or phone numbers; minors are excluded from third-party analytics.

Rejected: simpler container platforms (Fly.io, Railway); serverless functions for the API; a Redis queue; SQS; a workflow engine to start with.

**Unverified**: that the worker needs a direct (non-pooled) Neon connection for `LISTEN`.

## 15. Native app

A screen-by-screen port of the web app in Expo, reusing `@repo/domain`, `@repo/api-client`, `@repo/i18n`, the tokens and the TanStack DB collections; only views are rebuilt. Rejected: a WebView shell; native for some surfaces only.

## 16. Pix provider research

No provider is chosen; the money screens today are track-only (section 20). Findings from public documentation, to be confirmed with each provider.

- **Pix Automatico can only be received by a legal entity** with a CNPJ active for at least six months (Resolucao BCB 360/2023, as reported by providers). Most organizers are individuals, so monthly fees must default to ordinary Pix charges on a schedule, with Pix Automatico only for organizers with a qualifying CNPJ.
- **No custody, ever.** Asaas fits best (each payee has an account of their own; cost: every payee onboards and verifies). Woovi has the lightest onboarding (a Pix key) but balances sit in subaccounts under the platform until withdrawn: a question for the lawyer. Efi requires every payee to be a customer and cannot refund split charges.
- **Leading candidate: Asaas**, pending: individual subaccount holders, split on Pix, fees, the approval that lifts its evaluation limits (10 subaccounts, R$ 2,000 each, 60 days). Woovi if counsel accepts its model. Not researched: Pagar.me, Mercado Pago.
- Consequences: a "connect your account to receive" step with a pending state; refunds depend on the provider and must be settled before the refund flow is designed.

## 17. Open items

- Pix provider and the legal no-custody question (section 16).
- Real-time signal vendor: AWS AppSync Events or Azure Web PubSub, chosen by trial at the signals step, before open sign-up (section 9; [design/data-loading.md](design/data-loading.md), section 7). KYC provider (and gov.br login); infrastructure-as-code tool; Postgres queue library. File storage is AWS S3 in sa-east-1 (the owner, 2026-12-09).
- The offline session day through the API alone: proven against the mock before the contract changes, then offline on phones, across two devices and after a restart, or PowerSync is reopened by name (section 9).
- Per-scope loading for writes, with the handlers' move out of `@repo/mocks`: before a tenth group or a cold start over 5 s ([design/data-loading.md](design/data-loading.md), section 6).
- Merging two profiles of one person (section 6).
- Verify the items marked **Unverified**.
- Session model gaps: two matches at once in one session; reordering matches entered afterwards.

## 18. Sessions, teams and matches

The most general view of a session is **many matches, different teams in each**. One match with fixed teams is the special case, not the model.

### Teams now and lineups then are different data

- A **session team** (`SessionTeam`, resource `teams`) is the present: a team of the day, who is in it now, its column on the board and the order of its cards. Card order is for reading only; where someone plays is the lineup's.
- A **match** carries a **copy of both sides** (`MatchSide`: name, colours, picture, lineup, reinforcements), taken when it starts or is recorded. **Nothing about the past reads session teams**: statistics, claims, recaps and "who played together" use `sideStart`, `sideNow` and `participantsOf`.
- A session's teams change only through **`changeTeams`**: a list of before and after per team, all or none, refused if any "before" no longer holds (web: `editTeams`). A championship's through `changeCompetitionTeams` (web: `editCompetitionTeams`).
- **Colours are a team's shirts**: an ordered list of up to three, the first worn by default, the others for a clash (`wornAgainst`). There are no bibs. A new team takes the first palette colour (`teamPalette`) no team wears first. Adding a team with the same name and first colour as an existing one is refused (two organizers accepting one suggestion at once). **A match keeps the one shirt each side wore** (`setMatchColours` rewrites the match's copy only).
- **A team may have a picture** (`avatar`): one of its group's media files, checked on `changeTeams` and `changeCompetitionTeams` to be an image the group keeps (one it already had is not checked again). A group's picture (`Group.avatar`, via `setGroupIdentity`) is kept and checked the same way. A championship with no group has no pictures.
- A **fix to a past lineup** is an appended `lineup` event (`correctLineups`); substitutions apply on top. It rewrites who started, so a change during play is always a `substitution`.
- **A side changes during its match through `substitution` events** (`recordSubstitution`, optimistic), live or afterwards, each carrying one `LineupChange` replayed over `sideStart` by `sideNow`: `swap`, `out`, `in`, `position` (two trade places), `arrange` (same people, new formation or spots) and `join` (joins the bench). None of them moves the board; "Fica no time" (a board move) makes it last. The server checks that whoever comes in may play and is not on the other side's pitch. A side that stays for the next match does not carry whoever was taken off (`resolveNext`). An `arrange` applies only when its slots hold exactly who is on the pitch, else it changes nothing.
- **Who counts as having played**: a side's whole squad until a substitution (`swap`, `in`, `out`: `isSubstitution`) is logged; from then on the starters and whoever came in.
- A **Lineup** is one value: formation, one nullable slot per place, bench, optional `spots`. Membership and position cannot disagree. A player may be in two session teams (a floating goalkeeper), never on both sides of one match.
- **Spots and zones** (`pitch-zones.ts`): a spot is `x` 0-100 across and `y` 0-100 from the team's own goal line to halfway, whole numbers. The half is cut into the goal and five depth bands (the lines a formation counts) and three lanes; each zone is a position. The formation is how many stand in each band, so moving someone renumbers it; slots are re-ordered after every move; more than five in a band is refused. Spots that disagree with their formation are ignored, never refused.
- **A team keeps several formations** (`team-formations.ts`, at most six): the lineup is the one in use; `BoardTeam.formations` stores only the others and where the lineup's sits (`at`), so the formation in use is never stored twice and every writer of `lineup` stays correct without knowing the list. Read tolerantly, never refused.

Rejected: matches pointing at session teams by id (every re-mix rewrote who played earlier); a team row per mix; team versions.

### People are seated where they play

Building teams automatically ("Montar times automaticamente", `balanceTeams`), a fresh lineup (`arrangeLineup`, `seating.ts`), someone coming into empty places (`substituteInto`) and a player joining a column (`movePlayer`'s `join`) all seat people by one rule (`position-distance.ts`): **their own position, else another they play, else the nearest one**. Each place is the position the pitch shows for it (`pitch-zones.ts`), so a lineup laid out freely is read as it stands.

- **Distance between positions** (`positionDistance`, typed over every pair of `Position`): an outfield position has a depth (back line 1, holding midfield 2, midfield 3, attacking midfield and wings 4, second striker 4.5, striker 5) and a side (left, centre, right); the distance is the steps up the pitch plus the steps across. So a midfielder in another midfield role is 1 away, a defensive midfielder at centre-back 1, a full-back as the winger on the same side 3, a right-back as a left winger 5. The goal is a craft of its own: a goalkeeper is 5 plus the depth from anyone else (6 at centre-back, 10 up front), further than any two outfield places, so nobody is put in goal to save a step elsewhere.
- **Someone coming into empty places** (`substituteInto`) moves nobody who is there: goalkeepers first, so one takes an empty goal, then the rest take the places that fit them best; an outfield player goes in goal only when nothing else is left.
- **Cost of a place** (`placeCost`): 0 in the player's own position, 1 in another they listed, else 2 plus the distance from the nearest one they play; who said nothing costs the same anywhere outfield and much in goal. People are matched to places together at the least total cost (the Hungarian method, `cheapestPairing`), not one by one, so the first seated never takes the only place that fits the next.
- **The balancer weighs three aims**, each 0 or more (`BalanceWeights`, 1 is its own judgement): the level (the spread of team averages), affinities (the `prefer` pairs) and positions (a goalkeeper per team when there are enough, and each team's least total cost in the formation it will line up in). Keep-apart and keep-together pairs are rules no weight turns off. The weights are an input of the generate sheet's sliders, never stored through the contract; the last choice is remembered on the device. Affinities weigh nothing for someone who cannot see ties.
- Measured on the seed (34 setups, 409 starters): players in their own position went from 36% to 55% at the same level spread; with other positions filled in, players in a position they play went from 61% to 81%.

### Team names

A team may have no name (`TeamSheet.name` optional, on session teams, championship teams and match sides). Nothing stores a stand-in such as "Time 2". Screens resolve a label through `team-label.ts` in `@repo/domain`, worded at the edge (`@/lib/team-label.tsx`): the name, else the team's **place**, from 1. A championship team's place is its registration order; a session team's its column. **A match side keeps the place it had** (`MatchSide.ordinal`, set by `sideOf` only when unnamed), so a past match keeps its label. Screens provide the numbering through `TeamNamesProvider`. Sorting and search use the resolved label.

### Detail is derived, never chosen

There is no "simple mode". A day sits wherever its data puts it and can move up at any time:

| Level | What is stored |
| --- | --- |
| Total | A `SessionTally` with a number |
| Total and scorers | The same, with goals per player |
| By match | A finished match and one `goal` event per goal, scorer optional |
| Complete | Lineups, a scorer and a minute on every goal; assists, cards and substitutions as wanted |

- **A tally covers the whole day, matches included.** Readers take the larger of tally and matches, per player and in total, never the sum.
- **`minute` is optional and never inferred** from when an event was entered; it is read off the clock only while a match is played.
- A match entered afterwards has no start time; matches are ordered by start, else by when they were entered.
- **Lineups are never guessed afterwards**: a match written down afterwards takes the sides the person picked, or none ("score only"); a wrong lineup silently credits the wrong people. `recordMatch` neither reads nor clears the next-match plan.
- A match logged with no lineup can have its goals claimed (`claimGoal`) and confirmed by anyone who was at the session. A claim attributes an existing goal, never adds one. Anyone else on the pitch, or whoever operates the board, confirms; only whoever operates the board rejects (`claimPermissions`); a rejection wins over a confirmation.
- For "games played" in entry policies, turning up to a finished session with no recorded matches is one game.
- A match recorded by mistake is `discarded`: kept and counted nowhere. An unknown score is `null`, shown as a dash, never 0.

Rejected: a per-group or per-session recording mode; a stored score for lazy results.

### The next match is a plan

- **The proposals** (`rotation.ts`): `proposeNextMatches` turns the matches played into options (a side stays, both out, remix, rematch), and `repeatMatch` brings back an older one. Who rested longest enters first, then who played least; ties by a stable hash (`byTurn`). Nothing starts by itself.
- **A short team is still that team**: it keeps its id, name and shirt and is completed for that match. **A borrowed player is a reforco of that match**, marked without anyone asking (`withLoansMarked`); the board is not touched. `keepAsTeams` is true only when the teams themselves changed (a mix); the server refuses a `keepAsTeams` side that marks anyone else as a reforco.
- **A team coming in has first call on its own people**, wherever they just played. A loan lasts while the borrowing team stays on and the lender is not playing.
- **"Mesmos times" reads the board** for teams that still exist, and the last sides only for people the board places in neither team.
- **"Time de fora"**: once the people with no team make half a side (`outsideTeamNeeds`), a new team can be made of them (a palette colour, no name), with `keepAsTeams` unless a side carries a loan.
- **One live match per session**: `startSessionMatch` refuses a second.
- **The plan** (`next-match.ts`, resource `nextMatches`, at most one row per session, keyed by `sessionId`): with no plan stored the next match is the proposal; the first change stores a `NextMatchPlan` holding only overrides (`rule`, `stays`, `entering`, `picks`, `out`, `draw`, `outside`, `sides`, and per-match `leaves`, `enters`, `count`).
- **Resolved late** (`resolveNext(plan, input)`): while a match is played the plan is resolved for each possible result, and what they share is shown. This is why the plan is overrides, not two team sheets.
- **Read tolerantly**: a pick for someone who left, a deleted team, a `stays` for a team that did not play are ignored, never refused. The server checks nothing in the plan against the day.
- **It lives one match**: `startSessionMatch` deletes it. The client sends the resolved sheets to `startSessionMatch`, so the server never guesses a lineup.
- **Written by `planNextMatch`** (`{ sessionId, before, after }`, compare-and-set, `board.operate`, optimistic, refused once the session is finished or cancelled).
- **Its own resource, not a field of `Session`**: the read barrier is per resource (section 19), so optimistic plan edits would otherwise hold every read of `sessions`; and it is written under `board.operate`, while `Session` is the organizers' settings.

Rejected: a rotation engine that starts matches or moves people by itself; the next match as a `Match` with status `scheduled` (a mutable past every reader must skip); dropping session teams on dynamic days.

### The day's line

`day-line.ts`, derived, never stored: `dayLine` says for everyone of the day whether they are playing, next or outside, their turn, games today, time out, board team and whether they are lent. `teamLine` lists the teams off the pitch; `streakOf` counts a team's wins in a row; `teamStory` is a team over the day, read from the sides that wore its id; `dayTeams` is every match's two teams as they played (the Times tab's "Por partida"). On a day with no lineups all of it is empty.

- **Who waited during a past match is never derived**: presence has no times, so who is outside is shown only for the match being played and the next one.
- **The day's table** (`dayTable`, `stats.ts`) ranks the teams by the ids their sides wore; when a team kept under half of its people from one of its matches to the next (`stable` false), the players' table leads.

### Team drafts

- A draft (`TeamDraft`, resource `teamDrafts`) is **only teams**: `BoardTeam[]`, a number, an optional name, who made it and when, and its `context` (a session or a championship). Who waits is never stored. Nothing reads a draft but the Times tab.
- **Its number is given once** (one past the highest standing draft) and does not change when another is deleted. At most 30 per day or championship (`maxTeamDrafts`).
- **Using a draft is `changeTeams`** (or `changeCompetitionTeams`, only as a change it accepts: `competitionDraftProblem`) against the board as seen; there is no "apply" command. People of a draft who are not present are named before it is used and left out of the day's teams, never out of the draft (`checkDraft`, `draftForDay`).
- **A draft's team with the id of a team of the day is that team**, changed; a team of the day the draft lacks is removed. Using a draft is allowed with a match live and changes only the present.
- Shared by whoever may operate the board (`board.operate`; `competition.manage` for a championship's, `createCompetitionTeamDraft`). The draft commands are optimistic and never refetch; removing is a tombstone, so the "Desfazer" toast puts it back.

### Rotation rules

- **Six rules** (`rotation-rules.ts`, `RotationRules`), the last optional and below: `rule` (`winnerStays`, `bothOut`, `rematch`), `draw` under winner stays (`longerLeaves` default, `newerLeaves`, `bothOut`, `ask`, `penalties`, `goldenGoal`), `winLimit` (optional, 2 to 9), `leaves` (`byHand` default, `mostPlayed`, `random`, `longestOn`) and `enters` (`line` default, `byHand`, `leastPlayed`, `random`), and `goalLimit`.
- **Stored on the group and optionally the session** (`Group.rotation`, `Session.rotation`). `rotationRulesOf(session, group)` is the one reader: the day's, else the group's, else `defaultRotationRules`. Nothing is copied into a session, so a day left alone follows later changes of its group. Written by `setGroupRotation` and `setSessionRules({ rotation })` (`null` goes back to following the group).
- **Rules only prepare**: `resolveNext` takes them and returns the sides plus `needs` (what is still asked), `notes` and `changes` ("Sai" and "Entra"). Every tap is still a plan override for one match. `holdsStart` and `startable` say what holds the start: an undecided draw and people who must still leave; free places and a side with no keeper do not.
- **Who leaves is owed, never a side over its size**: entrants who do not fit are queued and the side owes as many leavers. A coin toss is made on the tapping device and stored, so every device agrees. A tie in a criterion is drawn by lot, seeded by the last match, and said.
- **A level match settled on the pitch**: who stays reads `matchResultOf(...).winner`, so a shoot-out or golden-goal winner stays and counts for the win limit; statistics still count a draw.
- **The win limit** applies only when a team of the board waits: the winner leaves, and the team that just lost stays to play the next in line.
- **A rule that cannot apply is skipped and the screen says why** (`skipped`: both out with one team waiting). A draw falls back to asking when both teams came in together or nobody can take the leaver's place.
- **Under "Mesmos times"** the people outside come in by turns, each team's own first, the side that lost first, each for one of the side who leaves.
- **Goalkeepers**: a goalkeeper is the last proposed to leave; a side filled up with no goalkeeper takes one first.
- **The goal limit** (`goalLimit`: `goals`, and `first` for the day's first match) ends a match at a number of goals, under every rule. It is not a mode: with the day's `matchMinutes` the clock and the goals both run and whichever comes first ends it; with no match length the goals alone. **Each session match stamps its number** (`context.goalLimit`) when `startSessionMatch` creates it, from `rotationRulesOf` and whether a match of the day was played (a discarded one does not count), unless the start sends its own (`null`: none); `setMatchGoalLimit` (compare-and-set, confirmed, before the match ends) changes it for that match alone. A later change of the rules never moves a started match, and a match recorded afterwards or from before the rule has none. **Reaching it ends nothing**: `goalLimitReached` reads the score (own goals count, an undone goal takes it back, a level score is not reached), and the screens sound the horn, say it and offer "Fim de jogo", as when time is up; extra time and a shoot-out are past it. The logging review flags a match whose normal-time score passed its number (`pastGoalLimit`). Different from golden goal (a level match settled by the next goal) and the win limit (wins in a row). A championship game has none: its length is its stage's.
- **Words**: in the day's flow a borrowed player is under "Entra" and whoever gives a place under "Sai"; "reforco" is the name in the record of the past.

Rejected: copying the group's rules into each session; a personal sentence per player.

### Defaults

A group has no format, team size or match length (section 21, "How a group plays"). A session's team size starts from its court's when scheduled and is editable; its format is always read from its court (`sessionPlay`). Match length belongs to the session (`matchMinutes`), so every device shows the same clock.

### Places

A session or championship can play at more than one venue; every match has a venue and a court. The common case costs nothing.

- `Session.venueId` and `courtId` are the day's default place, `Competition.venueId` the championship's main venue. **More places are an optional list**, `places: VenueUse[]` (a venue and the courts used there, none meaning all). `placeList`, `placeCourts`, `hasChoiceOfPlace` (`place.ts`) give every place in order, the default first.
- **A session match is stamped with its place** (`context.place`) when it starts or is recorded; the server fills the default when absent, so changing the default never moves a past match. Older matches read as the default (`placeOfMatch`).
- **A championship game keeps only `courtId`**: its venue is the one that owns the court.
- **Commands**, compare-and-set: `setSessionPlaces` (the default moves only while the day is scheduled), `setCompetitionPlaces`, `setMatchPlace` (session matches; a championship game moves through `planMatches`). A match's place must be one in use. `createSession` and `createCompetition` take optional `places`.
- **Still in use stays**: a court or venue named by places or by a match cannot be removed or deleted.
- On screen a place is always picked as a venue and then its courts, never as one fused label.

Rejected: a list replacing `venueId` (hundreds of readers, and bookings, would change for a case most days never have); copying the venue onto championship games.

### When a day is played

- Four optional times (`SessionTimes`): `startsAt` (the plan), `endsAt` (the planned end), `startedAt` and `endedAt` (what happened). Absent is unknown.
- `startSession` stamps `startedAt` and `finishSession` both, unless someone already said when. A finished session is not reopened.
- **One command, `setSessionTimes`**, compare-and-set on all four, checked by `sessionTimesProblem` (an end after its start, no day over 24 hours, no real end without a real start). The plan moves only while the day is scheduled; the real start once started, the real end once finished. The mock compares times as instants, so the same time written another way is not a move.

### One settings sheet for a pelada

Everything an organizer sets about one pelada is one sheet (`pelada/$sessionId/-shared/settings/settings-sheet.tsx`) in four parts: Geral (name, team size, match length, places limit), Datas, Locais e campos, Rodizio. **It is a form with a Save button** (one of the two exceptions to live editing, section 19): each changed part goes as its own command (`renameSession`, `setSessionRules`, `setSessionTimes`, `setSessionPlaces`) on Save; a refused part stays to try again; closing with unsaved changes asks first. Cancelling and deleting the day act at once, each asking first.

### When a match is played

- Four optional times (`MatchTimes`): `scheduledAt`, `scheduledEndAt`, `startedAt`, `endedAt`. One command, `setMatchTimes`, compare-and-set, checked by `matchTimesProblem` (an end needs a start and comes after it; at most 4 hours). Correcting a live match's start moves its clock. A championship game's planned start belongs to its plan (`planMatches`).
- A match recorded afterwards shows no played span: nobody ran a clock.
- `minute` is untouched by all of this.

### Home and away in a pelada

A session match's sides are home and away (the score reads home first). `swapMatchSides` (compare-and-set) swaps them; nothing else reads it. A championship game's home and away are its plan's.

### Reforcos

A **reforco** lends a hand to a team that is not theirs. It is a **mark on a side or a team, never a team or a row of its own** (`reinforcement.ts`):

| Where | How long | Stored on | Written by |
| --- | --- | --- | --- |
| Pelada | The whole day | `TeamSheet.reinforcements` of the session team | `changeTeams` |
| Pelada | One match, borrowed at kick-off | the match side (`withLoansMarked`) | `startSessionMatch`, `recordMatch` |
| Either | One match, asked afterwards | a `lineup` fix carrying `reinforcements` | `correctLineups` |
| Either | One match, brought in while played | the `substitution` event (`reinforcement: true` on `swap`, `in` or `join`) | `recordSubstitution` |
| Championship | One game, still ahead | `MatchPlan.reinforcements` by side; at kick-off they join the lineup, marked | `planMatches` |
| Championship | The whole championship | `TeamSheet.reinforcements` on the roster (roster rules still hold) | `changeCompetitionTeams` |

- **A match's sides are the past**: who was a reforco in a match is read from `sideStart` and `sideNow`, never from the teams of now.
- **Read tolerantly**: `reinforcementsOf` keeps only who is still in the lineup; a stale mark is dropped, never refused. At most 11 per side.
- **Who may be one**: in a pelada, anyone who may play the day (`mayPlay`); in a championship, anyone it knows (signed up, on a roster, of its group). Never on the other side of the same match.
- Asking the network is an `OpenCall` (section 22); an approved application marks nobody by itself.

Rejected: a reforco row with its own lifetime (a third source of who played); reading `teams` to tell who was a reforco in a past match; a whole-championship reforco on two rosters.

### Presence and answers

- An answer (`answerSession`, resource `attendances`) is only "in" or "out" with a time. **The waiting list is derived**: confirmed and waiting come from the order of answers and `capacity` (`rosterOf`); dropping out and coming back goes to the end. A booked place (a hired goalkeeper, section 22) is confirmed on top of the capacity. `capacity` absent means no limit.
- Players answer only while the session is scheduled; an organizer may answer for someone on a live or finished day too, never a cancelled one. An organizer answering for someone the entry policy would refuse is an override, logged.
- Presence is `markPresence` (optimistic). A confirmed answer counts as present until someone is marked absent.
- Someone who joins by an invite link becomes a member of the group (section 20, "Members and how they pay"). A group invite leads to the group's next session.

### Skill and friendship

- **One scale, 0 to 100.** Attributes live on the membership (`setAttributes`, optimistic, or `saveAttributes` for a table's bulk save). A group of attributes is one number or its details; the overall by position is derived (`overallOf`). Absent means unknown, never zero. Groups never move one another: a group changes only by its own slider, its own details or the overall's slider (which moves the groups together). How a detail moves its group in the editor (`AttributeLink`: `follow`, the group and the overall follow it; `keep`, its siblings in the same group compensate so the group and the overall stay) is the editor's choice and never stored. Starting a player from someone else (`copiedAttributes`) takes their attributes as they are and starts any group the new position counts but they lack at their overall.
- **What ratings are for, and their scale** (product owner, 2026-12-08). Attributes exist to build fair teams, automatically (the balancer reads the Nota, which starts from them) or by hand; they are not a public ranking. The group's organizers set them; peer reviews inform the Nota and the organizer, never the attributes. The scale is **relative to the group and deliberately narrow**, because wide gaps overstate how much one strong player lifts a team: a typical player sits around 72 to 76, the group's best around 85, 90 and above is almost never used. 5 points is a difference seen over a match without one dominating; 10 is the typical player against the best. The test taught is the swap test: if swapping two players between teams would not change the game their numbers are close, and a team with an 85 and a 65 is about as good as one with two 75s. A professional's numbers ("start from a professional") give a player's shape, never their level. Whether a number means the same across groups (through players in several groups and results) is a later product decision; until then the number stays relative and the place in the group is shown beside it.
- **The guide and the aid** (`-shared/skill/attribute-guide`): one guide says all of the above, behind a "?" wherever attributes are rated or shown, and is offered once (per device) the first time someone rates a player being added. It loads on demand (`lazySheet`). While rating, `PlaceInGroup` says where the number sits among the rest of the group (place, ties, median), derived from what the screen already read; the rows never read it themselves.
- **Rating a whole group is done on a scale** (`-shared/skill/rating-editor`, "Régua", opened from the attribute table). One number at a time (the overall or one group), a rung per score with the band above drawn on it (`ratingBands`), every player on their rung, nobody without a number given one. One move, `setOverall` or `setGroup`, whether by drag, tap, buttons, keys or an either-or comparison against players already placed. It edits the attribute table's draft and is saved by the table's save (section 19): it writes nothing itself. "Times de teste" shows the teams the balancer would make with the draft applied (`ratingWithOverall` runs a draft overall through the Nota's blend) and the swap test between two of them. `fitToBand` is the one action that moves many players: asked first, it brings a group rated too wide into the band, order kept. It is offered for four scores or more when the median is outside 72 to 76, the best more than 13 above it or the lowest more than 14 below; it moves the median into the band and shrinks (never stretches) the distances to about 11 above and 12 below.
- **A draft knows what it started from.** The table remembers each drafted player's stored attributes; when someone else saves that player meanwhile, the save bar and the scale say so, and the organizer keeps theirs or takes the saved one. `saveAttributes` itself stays last write wins per player, with both saves in the history.
- An unknown player balances as `neutralScore` (74, the middle of the typical band: taken for typical, not for weak) and is shown as having no score. An unset slider rests there too.
- **The rating** ("Nota", `computeRating`) blends attributes, peers (the main score of each reviewer's latest review, section 26) and results. Results move a player around their attributes, up to 15 points each way before weighting; winning half the games moves nothing. It stays beside the overall.
- **Friendship is evidence for a person to judge**, not a score: declared ties, invites, vouches, matches on the same side, sessions together (`closenessOf`). The balancer treats "apart" as a constraint and "together" as a preference whose weight the organizer picks (the affinity slider).

Rejected for the scale: numbers derived from an order (one drag rewrites many players and floods the history); stored either-or comparisons; a continuous axis placed by pixel.

### Affinity is three levels

A tie (`Tie`, `setTie`) is `together`, nothing said (no row), or `apart`, because each means something different to the balancer: a constraint, a preference, and leave it to the history. A score would need thresholds to get the constraint back, and nobody can tell a 35 from a 40 about a friendship. Only `ties.view` sees ties; only `ties.edit` changes them. The whole group's ties are the Afinidade tab of Jogadores.

Rejected: a score or slider; a fourth level splitting "avoid" from "never".

### Who a player is

- A first name, an optional last name and an optional display name (`nickname`). Nothing stores a joined name: `fullName`, `displayName` derive it.
- The player's own facts, all optional: birth date, nationality, preferred and weak foot, talent (`skillMoves`), height, weight, positions, club (free text). Organizers may fill them in (`updatePlayerDetails`).
- **A birth date is as precise as it is known** (`BirthDate`: `2000`, `2000-05` or a full date). An age from a partial date assumes the latest possible birthday, so nobody is taken for an adult early (`ageOn`).
- `addPlayers` takes all of it, attributes included (which need `ratings.edit` besides `roster.edit`), and the role (absent: `member`); billing starts not set (section 20, "Members and how they pay").
- **A position is optional and never assumed**: a player with none is an outfield player of no line (`lineOf` gives none, the overall is the mean of the outfield groups, sorts put them last). `updateMember` clears it with `position: null`.

Rejected: one `name` split on spaces; a club as a link to a team in the app.

### A player's photo

- **Standardise the output, not the input**: the client frames a square and encodes one standard (`photoPixels` 512, WebP or JPEG, at most `maxPhotoBytes`).
- The API serves fixed smaller squares (`photoWidths`: 64, 128, 256, 512) at `GET /api/v1/photos/{id}?w=`; any other `w` is refused, so the cache stays small. The real API derives them on upload or at its edge.
- **A photo belongs to the player** (`Photo`, resource `photos`), uploaded at `PUT /api/v1/photos/{id}?playerId=` by someone allowed to edit the player; `addPlayers` checks a photo was uploaded for that very id. Set with `photo` on `addPlayers` or `updatePlayerDetails` (`null` removes). Photos are immutable, so URLs are cacheable forever.
- **Never a minor's**: `mayHavePhoto` gates the editor and the API; `shownPhoto` gates display.
- Read scoping: with `READ_SCOPE=on` the API serves a photo to whoever sees the player (`scope.ts`, 2026-12-08; off until the screens in docs/backend.md "Reading" move). Still open: re-encoding uploads and dropping photos never set.

Rejected: photos as group attachments; any `w` the client likes; a thumbnail uploaded by the client.

### The overall's rise or fall

Every attribute edit is logged (`attributeChanges`, append-only, with the caller's `changeId`): before, after, who, when. The membership keeps only the current attributes. `addPlayers` logs nothing: a first rating is not a change. The last move (`lastOverallChange`) is projected from the last snapshot against the one before, at the player's current position; it sits beside the organizers' overall, never beside the rating it would not explain.

Rejected: a stored diff or "previous attributes" field.

### Attribute snapshots

A snapshot is a reading of the `attributeChanges` log (`historyOf`), nothing stored:

- One snapshot per player per save: lines sharing a `batchId` were one save (`saveAttributes`, a table's bulk save: one command, all or none). Live edits with no `batchId` are grouped by time (`editBurstGapMs`).
- A snapshot's diff is against the previous snapshot only, per number, `null` where either side is unknown. Diffs are never accumulated. A row edited and put back is still saved, with a zero diff.
- The history starts from the first line's `before`, dated when the player joined.

Rejected: a separate snapshot resource; one batch for everyone in a table on every save; accumulated diffs; per-cell saves in tables.

### Statistics read peladas and championships

`groupStats` counts a group's championship games beside its peladas. Its unit is an **occasion**: one pelada, or one calendar day of one championship's games in its time zone (`occasionsOf`). Only games whose goals count are read (no W.O., award or replayed game). Tallies, presence, polls and "winner stays" stay pelada-only. The caller picks what to read, so the group's, a pelada's and a championship's numbers are one projection and agree. `playerHistory` is the same input read from one player's side. Group insights (`useGroupInsights`: ratings, reliability, bonds) read finished peladas only, so a board tap recomputes nothing. A person sees only their own numbers across groups.

### Minutes played

A match's length is `endedAt - startedAt`, only where both were seen (`timedMinutes`); extra time and a shoot-out are inside it. `matchMinutes` is what a match is meant to last and is never read as a duration. Each player of a timed match gets its whole length, since substitutions are rarely logged with a minute. Rates per goal or assist divide by timed games only and are `null` with nothing timed.

Rejected: the planned length for untimed matches (a guess shown as a fact); minutes from substitution minutes.

### The logging review

`loggingReview` (`logging-review.ts`), a pure projection for organizers: what to complete or check in a pelada's or championship's log, and a 0-100 score. Nothing is stored; the screen says whether the day is over.

- **Judged against the level the organizer chose** (above, "Detail is derived"): a detail nobody started is a suggestion (`info`, never counted); the same detail missing from some matches once logged in others is a gap (`warning`); a contradiction (someone absent in a lineup, a scorer on the other squad) is `danger`.
- **The score**: weighted parts (result 3, scorers 3, presence 2, lineups 2, minutes 1), each 0 to 1, a detail part worth half when nobody started it, less 10 per contradiction, rounded down. Logging more never lowers it. A day to come has `null`.
- A championship has no tally or presence and is not judged on lineups (`lineups: false`).
- Fixes go through existing commands (`amendEvent`, `markPresence`, `saveTally`).

Rejected: a stored completeness flag; a per-group logging mode to judge against.

### The best of the session

- The `bestPlayer` poll holds **ranked ballots** (`submitBallot`, the whole ranking, confirmed first; empty takes it back); `bestGoal` keeps one choice per voter (`castVote`).
- **Who votes**: the group's organizers and anyone who was at the session. Ranked players were there too; nobody ranks themselves. Voting opens when the session finishes; the first ballot creates the poll under the caller's id.
- **Points by place**: 5, 4, 3, 2, 1 whatever the ballot's length; a player's score is 0 to 100. **Two voices** (`bestOf`): organizers' ballots averaged into one voice; the players' share is `0.8 n / (n + 3)` for n player ballots, never past 80%. Each ballot's voice is stamped by the server when cast.
- Ties share a place; a shared first crowns nobody (`bestOfWinner`). Individual ballots are never shown.
- Statistics read a closed poll's winner (`pollWinner`). **No command closes a session poll yet**, so new days never crown (open item).

Rejected: Borda over the whole roster; the organizer's ranking as decisive or as display only.

## 19. Live editing: realtime, ways back and toasts

Everything is assumed live: several organizers may manage the same session. **Management edits have no Save button, draft or leave-blocker.** Forms that create something still submit. Three exceptions, asked for by the product owner: a player table's attribute edits are a draft saved together (section 18, "Attribute snapshots"), a pelada's settings sheet is a form with a Save button (section 18, "One settings sheet for a pelada"), and an about text (a pelada's or a championship's "Sobre", section 23) is a draft that ends with "Salvar" or "Descartar", where leaving the screen with changes asks first: a write-up is composed, not tweaked, and half a paragraph must not reach everyone.

### Writing and reading together

- **One ordered write queue per client**: commands reach the API in the order they were made, through `send` or `sendOptimistic` (`@/lib/data/send.ts`). A command unanswered for 20 seconds fails as a lost connection.
- **A read barrier per resource**: while optimistic writes of a resource are in flight, its reads wait; a read overtaken by a write is made again. A signal cannot erase what was just tapped.
- **Signals carry resource names only** (section 9), published after commit. The client gathers signals that arrive together and refetches those resources. It subscribes before its first read (`startRealtime`, once per page). A tab does not hear its own signals. **Decided 2026-12-09, not built** (section 9): a signal carries a subject and its version, the client asks what changed since, and the read barrier goes: optimistic rows live in a layer a read cannot erase.
- **Contended edits are compare-and-set** (section 5): two organizers editing different teams both succeed; editing the same team, the second is refused and reads the truth back.
- **A suggestion is not data**: it is stored by its first use or change (teams, the next match).

### Ways back, without a history

There is no undo history: a command is wrapped with plain `send` or `sendOptimistic` and nothing is recorded about reversing it.

- **The way back is the opposite action, in sight**: move the player again, set the setting again, change the answer, restore the discarded game from its menu, take a review back.
- **What cannot be put back by hand asks first**: deleting a member, pelada, championship, group, venue or match is confirmed and then final in the app (section 8, "Deleting").
- **Money and trust have no way back but a new statement**: a reversal entry, a void ruling, a withdrawn review.

Four places keep a way back of their own, because one unasked tap loses real work:

| Kept | Why |
| --- | --- |
| The live board's "Desfazer" (web `undoLastEvent`: voids the last line of the log, whoever wrote it) | Goals are logged one tap at a time, in a hurry |
| The shoot-out's "Desfazer ultima" (`undoLastKick`) and "Remover cobranca" (`removeKick`); leaving extra time or a shoot-out asks first when goals or kicks would go (`cancelDecider`) | Kicks are tapped as fast as goals |
| "Voltar ao jogo" under the result just recorded (`reopenMatch`), for a pelada's last match while the day is live | "Fim de jogo" is one big unconfirmed tap |
| The "Desfazer" toast after a one-tap removal (`showRemoved`): a match line (web `removeEvent`), deleting or emptying a team, a team draft, a media item | These remove work at once without asking. The toast's action is one ordinary command, checked like any other |

A new command that removes something at once either asks first or passes a `removed` label; nothing else is recorded.

### Toasts

One toast at a time, from one store (`@/lib/data/toast-store`), drawn by `Toaster` with `Toast` from `components/ui/toast.tsx`. Two kinds only: **failure** (`showFailure` through `reportFailure`, `role="alert"`, 9 s) and **removed** (`showRemoved`, with "Desfazer", `role="status"`, 7 s). **No success toast**: a write that worked shows in the screen. A toast sits at the top of whatever the person is working in, never over the bottom nav, a footer or the main action: a place declares itself with `ToastAnchor` and the one mounted last wins (the screen's column, a sheet under its header, a full-screen flow or view, the window on a public page).

Rejected: last write wins for teams (silent loss); CRDTs (heavy for a handful of organizers, and teams have rules); snapshot-based undo (erases other people's work); an undo and redo history per tab (noise on every screen, promised more than a tab's memory can keep).

## 20. The caixa: parties, expenses and splits

The caixa is track-only, after Splitwise's model: what was spent, who paid it, who shares it. No money moves through the app (section 16).

### Parties and entries

- Money moves between **parties**: players and the group's **pot**. Every entry is a set of postings that add up to zero (`postings`), so positions always balance.
- Four entry kinds, append-only:

| Kind | Meaning |
| --- | --- |
| `charge` | A fee: a player owes the pot (monthly, drop-in, other) |
| `expense` | One party paid an amount; `shares` say who carries it |
| `payment` | Money handed from one party to another: settling up, or the pot paying someone back |
| `reversal` | Takes an entry out; the entry stays in the log |

- An expense's split is sent as typed (`equal`, `amounts`, `units`) and **resolved by the server** with `resolveSplit` (the form previews with it). Shares are centavos and always add up; leftover centavos go to the parties listed first.
- **Editing an expense or a payment** appends a new one with `replacesId`; the replaced one stops counting. Editing a version already replaced or reversed is refused. A payment that marks a fee paid (`settles`) is not edited: the fee is unmarked (its payment reversed).
- An entry may carry a note and up to six attachments, and name the session or championship it belongs to; a payment may too. A **rateio** (`Pool`) is a name and its members: its expenses and payments involve only them and the pot (checked by the server).
- **Paid or not, no method assumed**: marking a fee paid is a payment from the player to the pot naming the charge; `paidCharges` projects which are paid.
- Monthly fees are keyed by calendar month ("YYYY-MM"), so charging a month twice is harmless (`chargeMonthly`); drop-in fees and the court split charge those present (`presentAt`: confirmed within the capacity and not marked absent), never the waiting list (`chargeDropIns`; `splitCourt`, one expense paid by the pot, `courtSplit` below).
- **A pelada's court price** (`Session.courtCost`, `setSessionCourtCost`) is not money until the day: it shows as a planned line outside every total. `finishSession` records it as an expense among those present unless one already stands, nobody was present, or the actor may not edit the caixa. Once it stands, a different amount is a reversal in the caixa.
- Projections, nothing stored: `positions`, `balances`, `potCash`, `summarize`, `chargedPeriods`, `pairwiseDebts`, `settlePlan` (fewest payments).
- Money is confirmed first, never optimistic.

### Who may do and see what

A group's `ledger` settings (`setLedgerSettings`, live):

- `recording`: `organizers` (default) or `members`. A member may record an expense they paid (never with the pot as payer or sharer) and a payment they made to another player; members correct only what they recorded; charges are the organizers'.
- `visibility`: `own`, `spending` (default: own entries plus what the pot spent) or `everything` (balances too). Organizers always see everything; guests their own position only. The API must apply it (section 10).
- A pelada's, championship's and player's pages show the same caixa narrowed to them, under the same rules.

Rejected: several payers per expense; editing rows in place; a stored balance; a server-side simplified debt graph.

### Members and how they pay

Decided by the owner on 2026-12-08 (C20.4, C20.5).

- **Every way into a group makes a member**: `addPlayers`, `addExistingPlayer`, `inviteToGroup` (and so `answerGroupInvitation`) and `joinByInvite` give `role: member` unless the organizer chose another role. A guest is only someone an organizer marked as one. Two exceptions, both a mark by the act itself: the creator of a group is its admin, and someone accepted from a call into one of the group's championships is its guest (section 22).
- **Nobody pays by default**: every new membership's billing is `unset`, and so is the creator's. `chargeMonthly` charges only those marked `monthly`, `chargeDropIns` only those marked `dropIn`. A billing that is not set is no label of the person: lists show nothing for it, a profile says "Não definido".
- **Read billing only through `billingOf`** (`group.ts`). `unset` is learned in one release and stored from the next (`docs/backend.md`, rule 2): until then a billing that is not set is stored as `dropIn` (`storedBilling`) and `billingOf` reads every stored `dropIn` as `unset`, so no screen offers marking someone drop-in. The release that stores `unset` turns the stored `dropIn` rows into it with a row upgrade, then reads `dropIn` as a real mark and offers it again.
- **The court split** (`courtSplit`, `court-split.ts`): everyone present counts for an equal part of the court; the parts of those who pay are theirs; members billed `monthly` (their fee covers the court) and a `hired` goalkeeper (paid to come) are left out and their parts go to the pot. Someone whose billing is not set, or who is no member, pays their part. With nobody left to charge, the pot carries all of it and the expense is still recorded. The wrap step says who is left out and why before the organizer records it; `finishSession` and `splitCourt` record the same split.
- Rejected: a stored `unset` in this release (the release before it cannot read it, so a rollback would break every write that touches such a row); converting the 26 guests imported from the old app (its organizer made them guests, and they played one or two of its seven days); dividing the whole court among those who pay per day (it would charge them more the more monthly members came, and the monthly fee would cover none of it).

## 21. The group page and shared venues

### One place for the group itself

`/app/grupo/$groupId/sobre` is the group's page, for everyone in it and whoever opens the group from outside; `/app/grupo/$groupId` is the group's home, for its people (anyone else is sent to `/sobre`). Its settings tab shows to someone with at least one of `group.edit`, `policy.edit`, `session.manage`, `ledger.edit`, each block gated by its own permission.

### Two places: the group's and the person's

- **The group's**: `/app/grupo/$groupId` and its areas. **The person's**: `/app/voce` (their week across groups, their groups, Descobrir, the profile). `/app` opens the group last opened, or Voce for someone in no group.
- **The address says which group the app shows** (`useShownGroupId` in `routes/app/route.tsx`). The group last opened is a browser preference (`ui:group`), written only by the group's own routes.
- **One experience in every group** (`AGENTS.md`): the same screens, chrome and blocks; a group's colour (`Group.colour`) paints its mark only.
- Navigation: phone bar (the group, Peladas, Caixa, Jogadores, Voce), and on wider screens a rail with the group's areas and the person's.

### Hub bars

Inside a pelada or championship on a phone, the hub's areas replace the app's bottom bar (`data-hub-bar`); five fit, past that four and "Mais". A match draws no bar (`Screen bottomBar={false}`). From a tablet up the areas are chips in the hub header. A pelada's areas: Visao geral, Partidas, Times, Jogadores, Resenha, Midia, Caixa.

### Jogadores

One destination for the people and their numbers, in three scopes: the group (`/app/grupo/$groupId/jogadores?aba=`), a pelada and a championship. The same tabs, components and search schema live in `routes/app/-shared/players/` (`Roster`, `Numbers`, `AffinityScreen`, `tab-items.tsx`, `search.ts`); each route builds a `PlayersPlace` and its numbers and hands them to `Players`. Views: Elenco (the people as a list or as the attribute table), Numeros, Voce, Duelo, Destaques, Rankings, and Afinidade for `ties.view`. `vista=lista|tabela` is the person's choice; left out, the screen's container width picks. Old addresses (`/elenco`, `/estatisticas`, `/ranking`, a pelada's `/estatisticas`, a championship's `/estatisticas`, `/artilharia`, `/disciplina`, `/afinidade`) redirect.

### Usual days

`Group.slots` is a non-empty tuple of `UsualSlot` (weekday, start, length, venue, maybe a court, maybe its own players per team); the first is the **main** one. Scheduling a session starts from the usual day that comes round first and copies its court, its length (as `endsAt`) and its team size; each pelada may differ after. A length is optional in the row only because older rows lack it (`slotMinutes` reads 90 for them). Commands: `setGroupSlot`, `removeGroupSlot` (refused for the last), `setMainSlot`, all `group.edit`.

### How a group plays: the court says

- **A group has no format.** Futsal, society or campo and how many a side are facts of a **court** (`Court.format`, `Court.playersPerTeam`), set in the court editor only (prefilled by `formatTeamSize`: 5, 7, 11). A usual day may play its court with another number a side (`UsualSlot.playersPerTeam`, read by `slotPlay`), never another format; the UI shows the court's number as a fact and the day's own as a control of its own.
- **One reader**, `play.ts`: `placePlay`, `slotPlay`, `groupPlay`, `sessionPlay` return a `Play` (`format`, `playersPerTeam`, the `court`). For each place in turn: the court it names; else a court a later place names at the same venue; else the venue's first court. A pelada's places are its own, then its group's main usual day. **The one fallback**, when no court is found: society, seven a side.
- **What stores its own keeps it**: a session keeps `playersPerTeam` (from its court when scheduled) and reads only its format from the court; a championship keeps the `format` and `playersPerTeam` it was created with, chosen from the courts it uses (`playsInUse`).
- Creating a group asks where and when it plays, not a format.

Rejected: the group's format as an override of the court's (two places for one fact); a format on the session (a stale copy). The team size alone became a usual day's override (C18.1): the same court is often played short-handed.

### Venues are shared, so edits are accountable

- A venue (a *local* in the UI; addresses stay `/app/campo/...`) has courts, an address, maybe a Google Maps `placeId` (nothing fills it yet), a location, a time zone, opening hours (an empty list is "not known", never "closed"), amenities, contact and a **claim** (`unclaimed` or `claimed` by a club).
- **Who edits** (`mayEditVenue`, UI and API): once claimed, its club's managers only (section 25); until then whoever added it (`Venue.addedBy`) and an admin of any group with a usual day there. Anyone signed in may create a venue (`createVenue`, with its courts and pin).
- **Every edit appends a `VenueChange`** (who and which part), shown on the venue page: the price of letting several groups keep one page.
- `removeCourt` is refused for the last court and for a court anything points at.
- The venue never shows a group's members or money.

Rejected: a group-owned copy of each venue (the club side needs one page per place); open editing by anyone; a field-by-field revision history.

### Where a venue is: the geocoder

The prototype asks OpenStreetMap's public Nominatim (`/search`, `/reverse`) from the browser through one module, `apps/web/src/lib/geocode.ts`, under its usage policy: at most one request a second, cached for the page's life, no search while typing, attribution shown, Brazil only, only the typed address or the pin's point sent. It fails quietly (6 s) and the pin can always be set by hand. **The backend replaces the module with an endpoint of its own** (own Nominatim or Photon, or Google Places, which would also fill `placeId`). Not built: search by distance (PostGIS), times shown in the venue's time zone (sessions use the browser clock).

## 22. Hiring a goalkeeper and public contact

### The offer is a call

- A goalkeeper offer is an `OpenCall` of kind `session` with role `goalkeeper` and an optional `pays`. A keeper applying is an application (`applyToCall`), the organizer approving is `decideApplication`, the group asking first is an invitation (`inviteToCall`, `answerInvitation`).
- **One counter-offer, fixed once sent** (`PlayerApplication.asks`); `agreedPrice` is `asks ?? pays`. Only a session's goalkeeper call takes a price (`takesPrice`). `decideApplication` carries the price the organizer saw and is refused if it changed.
- **A booked place is outside the waiting line**: approving writes the attendance with `booked: callId`; `rosterOf` confirms booked places on top of the capacity.
- **Taking it back** (`withdrawApplication`): the call opens again and the booked attendance becomes "out".
- **Money stays a separate, confirmed act**: approving moves no money; the organizer records the pay as a `goalkeeper` expense paid and shared by the pot. The keeper sees only the agreed amount.
- An outsider's policy is judged on the network card (section 10). Joining a group's championship from a call makes the person a guest of the group. Minors cannot post availability, apply across groups or be invited.

### Contact

`Player.contact` holds WhatsApp, phone and Instagram, each with its audience (`nobody`, `groups`, `network`), stored normalized; links are built by `contactHref`. Only the player sets it (`setContact`, one channel at a time); refused for a minor, and `visibleContact` returns nothing for a minor. Read scoping: section 10.

Not built: payout to the keeper, the group rating a hired keeper, notifications when an offer is answered, a keeper's default price.

## 23. Match lines and the app's Markdown

### Own goals, card colours and moments

- **An own goal is an event of its own** (`ownGoal`), not a flag on `goal`. `teamId` is the team of whoever put it in, like every line about a player; it counts for the other side through `scoringTeamOf`; every reader of the score goes through `scoreOf` or `scoringEvents`. It is outside `creditedGoals`, so scorers, assists, claims and ratings never credit it.
- **Cards are `CardColour`**: yellow, red, and a group's own (blue, green, white). Discipline and tiebreakers count only yellow and red.
- **A moment tells without counting** (`moment`, `MomentKind`: a chance, a save, the woodwork, a missed penalty, a foul, an injury, skill, a highlight, a comment, a mark of time). It names up to six players, the protagonist first; a comment or a mark of time is about the game and no one in it (`isAboutTheGame`). The protagonist counts as having been on the pitch. Moments feed no score, ranking or rating yet.
- **Editing any line is one command** (`amendEvent`): a void and the whole new version (`PlayContent`) in the same place, which may change its kind. Substitutions are voided and logged again instead.
- Every line is optimistic (section 9). Shoot-out kicks are their own numbers (`kickTallies`), never goals.

Rejected: own goal as a flagged `goal`; one event type per moment kind; card colours as free text.

### Markdown

- **What is stored is the Markdown source**, trimmed, at most 2,000 characters (`Markdown`, `maxMarkdownLength` in `markdown.ts`). Never HTML. `plainTextOf` gives a one-line text for previews and notices.
- **Reduced syntax**: paragraphs, line breaks, two heading sizes, bold, italic, strike-through, links, bullet and numbered lists, quotes, dividers, inline code. Headings are offered at two levels (`markdownHeadingLevels`: a title and a subtitle) and render as a larger or a bold line, never as headings of the page; a level-one heading renders as the title, a deeper one as the subtitle. Images, tables and code blocks render as plain text; raw HTML never.
- Written in: a line of play's description, `Session.description` (`setSessionDescription`) and `Competition.description` (`setCompetitionDescription`).
- **One renderer**: `MarkdownText` (`components/ui/markdown.tsx`) on `react-markdown` with `remark-gfm`, an allow-list of elements, `skipHtml`, links only `http`, `https`, `mailto`. It builds React elements, so nothing is sanitised after the fact. The parser is `lib/markdown-render.tsx`, loaded beside the screens that show Markdown.
- **Two editors, one toolbar**: an about text is edited in a Tiptap editor that reads and writes Markdown (`-shared/about/description-editor.tsx`, loaded only when an organizer opens it), as a draft kept by "Salvar" once the API confirms it (section 19); a line of play's or a media item's description in `MarkdownEditor`, a text area that writes the marks. Both offer exactly the syntax above, each tool an icon with a tooltip, in a toolbar that scrolls sideways on a phone, and both open full screen (`components/ui/markdown-full-screen.tsx`, on demand): the text and its live preview side by side where they fit, switched from the header otherwise.
- **The server validates length only**; rendering is each client's, with the same allow-list (the native app needs its own).
- **Media are never in the text**: media point at the lines they show (section 24).

Rejected: storing HTML; a sanitiser (`marked` plus DOMPurify) instead of never producing HTML; images in the text.

## 24. Photos and videos

### Three things, kept apart

- A **media file** (`mediaFiles`) is bytes, uploaded first through its own path (`PUT/GET /api/v1/media/{id}?groupId=`, or `?venueId=`), with an owner (`MediaFileOwner`: a group or a venue). Photos are shrunk on the device to 2560px (`mediaImagePixels`); videos are kept as shot, up to ten minutes (`maxVideoMs`) and 250 MB.
- A **media item** (`media`) is what people see: its context (a pelada or championship, `MediaContext`), its source, a title, a Markdown description, the match and lines it shows, and who is in it. Taking one down sets `removedAt` (`removeMedia`); it stays, so "Desfazer" (`restoreMedia`) puts it back.
- A **note** (`mediaNotes`) is a pin at `x`, `y` (0 to 1 of the picture) with text, and on a video `from` and `until` in milliseconds. Notes are rows of their own, so two annotators never overwrite each other.

### The media points at the match, never the other way

`Media.match` names the match, optionally a minute someone said, and the lines it shows (each with `atMs` in a video). The match log is untouched. A line edited later keeps the link (`lineNow` follows it to the current version). Nothing is read from the file's metadata.

### Who and what

`media.add` (the group's people) adds media and notes; `media.manage` (admins) edits and takes down anyone's; otherwise only the author (`mayEditMedia`, `mayEditNote`). A championship without a group has no media. **Minors are never tagged** (`mayBeTagged`). Every write is confirmed first, edits live.

Rejected: media as attachments on match events (only organizers write the log, and one video covers several lines); notes inside the media row; positions in pixels; the minute from the file's time.

Not built: links to footage hosted elsewhere, trimming, media on a player's profile, comments and reactions.

## 25. The venue as an app of its own: agenda, bookings, prices and people

`/app/campo/$venueId` is a hub with areas (overview, agenda, campos, equipe, midia). No area's address ends in `/campo` or `/placar`: the shell treats those as the immersive session screens.

### Managers are the club

A `Club` (`clubs`) has a name and a non-empty list of managers, who are accounts; `VenueClaim.claimed` names the club. `managesVenue` and `mayEditVenue` are the two rules. `addClubManager` and `removeClubManager` (managers only; the last stays) are confirmed first. **Staff are not accounts**: `Venue.staff` lists who works there (`setVenueStaff`, `removeVenueStaff`).

### Prices are a list; a price is a projection

`Venue.rates` (`CourtRate`: weekdays, a span of the venue's day, an hourly price in centavos, maybe one court; `setCourtRate`, `removeCourtRate`). `priceOf` prices a span minute by minute; a court's own line wins over an all-courts line. **Any minute no line covers makes the whole price `null`**: to be agreed, never guessed or zero.

### Bookings

- A `Booking` (`bookings`) is one court, a start and an end, a status (`requested`, `confirmed`, `declined`, `cancelled`; the first two hold the court), who asked, the group (absent: the venue's own hold) and a purpose (a pelada, a championship, or a few words). It carries the price the list gave when asked. Nothing moves money.
- **The booking points at the pelada, never the other way.** When a booked pelada moves outside what was booked, `bookingOutOfStep` says so; nothing changes silently. Cancelling a pelada gives its court back.
- `requestBooking`: one span or the same span weekly (up to 26, `seriesId`), all or none, 30 minutes to 12 hours; refused when it meets a booking that holds the court (`bookingClash`). **At a claimed venue a request waits for a manager** (`decideBooking`); at an unclaimed one, or by a manager, it stands at once. `cancelBooking`. All confirmed first.
- Who sees what: section 10.

### The agenda

`occupancyOf` is the one projection of what takes the courts: bookings that hold one, peladas there with no booking (drawn `sessionBlockMinutes`, 90, long) and championship games no booking covers; nothing is drawn twice. The grid is laid out in the venue's time zone (`zoned-time.ts`). Dragging a span is only a shortcut to the same form.

### The venue's own media

`VenueMedia` (`venueMedia`) is apart from a pelada's `Media`: it shows no match and names no person, and it is the venue's to show to anyone signed in. Whoever may edit the venue adds, captions and takes it down.

### The map

`Venue.location` comes from the geocoder (section 21) or is set by hand. Drawn with MapLibre (`@vis.gl/react-maplibre`) on OpenFreeMap's public tiles: no key, loaded only when a map is shown.

Rejected: a manager list on the venue beside the club; a booking's end on the pelada; moving a booking with its pelada; Google Maps for the map.

Not built: the flow by which a club claims a venue; moving a booking (cancel and ask again); paying for a booking; a booking's price as the pelada's court cost; notifications of requests and answers; a public venue page; search by distance.

## 26. Player reviews

### A review replaces the peer star

- **`Review`** (`reviews`) is one person's view of a player in a group: who, whom, when (`at`, stamped by the server), optionally what it is about (`about`), a required **main score** (`overall`, 0 to 100) and any **attributes** the reviewer also rated.
- **Rows are kept**: reviewing again adds a row; only each reviewer's **latest** review counts (`currentReviews`). A review taken back keeps its row with `withdrawnAt` and counts nowhere.

Rejected: replacing in place (no trend, no history); counting one row per reviewer and pelada.

### What a review is about

`about: ReviewAbout`, a discriminated union: `session`, `match` (of a pelada or championship), `competition`, `day` (a championship's games of one date on its own clock, `gameDayOf`); absent is an overall impression. The link says where an opinion came from and never makes it count twice. `aboutFacts` decides, for screens and API, whether what it names is of the group, over, and who took part.

### What they feed

**The rating, not the attributes.** The peer part of `computeRating` reads `peerScoresOf` (each reviewer's latest main score, one voice each, extremes dropped from five reviewers on, `trimmedMean`); its weight grows with the number of reviewers and stops at 35%. Attributes stay the organizers': reviews never write them.

### Who reviews whom

`reviewRefusal`, for screens and API: nobody reviews themselves; both are in the group; **organizers** review anyone in the group; **members and guests** only someone they were at a finished pelada with (`presentBySession`), or, for a review about something, someone who took part in it with them. **A minor is reviewed by organizers only.**

### Who reads what

`reviewAccess`, by the viewer's standing:

| Viewer | Reads |
| --- | --- |
| Organizers (`reviews.view`) | Every current review with author, date, `about` and attributes; each voice apart; every point of the trend; outliers marked (`isOutlier`, 20 points) |
| Anyone else in the group, the player included | From **three** reviewers (`minReviewersShown`): the consensus, the count, the attributes' consensus and the trend; before that only the count. Never who, never when, never a point of the trend from fewer than three |
| The reviewer | Their own reviews of the player |
| Outside the group | Nothing |
| Anyone but organizers, about a minor | Nothing |

Anonymous to players, accountable to organizers; the form says so before anything is sent.

### Anti-abuse

Only people who played together review each other; only the latest review per reviewer counts; extremes are dropped and the peer share is capped; organizers see who reviewed and outliers. Not built: setting a reviewer's reviews aside, a cooldown, weighting reviewers.

### Trust: confirmed, not undone

`reviewPlayer` and `withdrawReview` are confirmed first and never optimistic: others read them and the rating moves with them. The way back is withdrawing, after a short question. Base register everywhere.
