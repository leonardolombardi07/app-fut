# Architecture record

The technical source of truth: the rules as they are now, each with the reason that still informs it. Where the product spec disagrees on a technical matter, this file wins; so it does over a design in `docs/design/`. Section numbers and headings are cited from code: keep them stable (a number that is missing was a section removed). Items marked **Unverified** were not confirmed against a primary source.

The contract (every resource and command) is `packages/domain/src/contract.ts`; this file names commands only to explain rules. Open items are in [roadmap.md](roadmap.md), agent rules in `AGENTS.md`, the backend in [backend.md](backend.md), running it in [operations.md](operations.md).

## 1. Guiding principles

- Build the architecture the product needs at scale from the first commit, in its final form, with no temporary measures. Sequencing is negotiable; quality is not.
- Build the right model even when it means redoing what exists; build nothing whose value to someone using the app is unclear.
- One TypeScript domain (`@repo/domain`) owns every rule. UIs, AI and sync all produce the same typed commands.
- Plain Postgres is the contract with the storage vendor. Every vendor sits behind an adapter.
- The API is the only door to data.
- The product name lives in one config value (`app.name` in `@repo/i18n`). Packages and identifiers are neutral (`@repo/*`).

## 2. Build order

1. Whole-product UI on web against a mocked backend. Done.
2. The backend, built from the contract, `@repo/domain` and this file. In production.
3. Native (Expo), a screen-by-screen port of the web app, after a throwaway spike on a low-end Android phone (the session-day board, offline logging, push-to-talk).

## 3. Repository

pnpm workspaces and Turborepo, scope `@repo/*`.

```
apps/web             TanStack Start: the pages; its server only renders and passes /api on
apps/api             Hono: every server path, the store, sign-in, agents, migrations
packages/domain      Zod schemas, the contract, commands, events, policies, pure logic
packages/rules       the API's rules over a store, which the API and the mock both run
packages/mocks       mock server (MSW), the command handlers, seed scenarios, provider simulators
packages/api-client  typed client and OpenAPI document, generated from the contract
packages/i18n        ICU messages, typed ids
packages/design-tokens
packages/config      shared TypeScript and lint settings
```

A worker app and the Expo app come later (sections 14 and 15).

- `@repo/domain` is pure: no framework, database, network or Node imports; it compiles without DOM or Node globals. Lint and type-check enforce it.
- `@repo/rules` holds what the API runs over its store and the prototype's mock runs too, so the two cannot drift. Pure like the domain; it never imports `@repo/mocks` (the mock imports the rules). Lint enforces both. The command handlers still live in `@repo/mocks` and move here with C22.8.
- Sport-free modules (identity, groups, trust, payments, notifications, venues) should import nothing soccer-specific, so they can be extracted if another sport is ever validated. Not enforced by lint.
- Gameplay is soccer-native: hardcoded soccer types (goal, card, goalkeeper), with formats as data (futsal, society, campo, team size).
- Web and native share logic, not components.
- `apps/web` and `apps/api` import nothing from each other (lint enforces it); the web app's server reaches the API only over HTTP. What both agree on beside the contract (cookie and header names) is `@repo/domain/wire`.

## 4. Backend shape

- **A standalone API service**, separate from the web app: a modular monolith (hard module boundaries, modules talk through public interfaces and domain events), deployed as an API process and, later, a worker process.
- **Framework: Hono.** The domain stays framework-free.
- **Contract: OpenAPI generated from the Zod schemas** in `@repo/domain` (`pnpm --filter @repo/api-client generate`).
- **A transactional outbox** for domain events (notifications, projections, signals) comes with the worker.

Why: entry policies, the ledger and roster changes need single-transaction consistency; a stateless API scales horizontally; boundaries plus the outbox let a module become a service later.

Rejected: an API inside the web app or as TanStack Start server functions; microservices; a function per route; NestJS; tRPC or Hono RPC as the contract; GraphQL.

## 5. Writes, events and history

- **Every write is a named command** in `contract.ts`: a Zod-validated input, checked for permission, idempotent on the caller-generated command id. UI, AI and offline sync send the same commands. A command's answer names the subjects and versions it wrote (section 9).
  - **Who may send each command** is written once, beside the contract: `commandPermissions` in `@repo/domain`. The handlers enforce it through `allow`, which fails loudly on an action the command's entry does not name.
  - **What each command reads** is declared beside it: `commandScopes`, from the input alone, in the subjects' vocabulary. The scope guard (`@repo/rules` `guardStore`) watches every command against its declaration; the API observes (a `scope.outside` log line) and enforces only after the shadow period (C22.8). A handler never scans the whole store: a question about it is a probe (`@repo/rules` `Probes`), and the few readers that needed a group's whole record ask a named fact (`Facts`), computed with the same `@repo/domain` function.
  - **Ids are generated by the caller**, so a retry repeats the same request and offline work has its final ids. New entity ids are UUID version 7 from one generator in `@repo/domain` (`timeOrderedId`); command ids, request ids and epochs are random UUIDs; an invite's code has its own random generator (32 hex characters; older 8-character ones stay valid), and a clashing code is redrawn by the API from spares the caller sends. Every id schema accepts any id: order is a tie-break and an index's locality, never the order between devices.
  - **A new row's id must be free.** A handler that stores a row under a sent id refuses with `conflict` when the table already has it, except where a command keeps a row by another key (an attendance, a vouch, a day's poll or court split). A command id is its caller's: only the same actor's repeat is acknowledged as a resend. A file's id is one id across its kinds (attachments, photos, media).
  - **The actor is never in the input**: it comes from the authenticated request. Three commands may be sent without one, for a guest who came by an invite link: `joinByInvite`, `answerSession`, `claimProfile`.
  - **New commands follow one verb table, one command per fact**: `set` replaces a value (compare-and-set when contended), `edit` changes only the fields sent, `change` is a list of before and after, `record` appends to a log. Older commands that break it (`updateSession`) are open work (roadmap).
  - **A change to a shared, contended thing is compare-and-set**: the input carries what the caller saw (`before`) and the server refuses if it no longer holds (teams, the next-match plan, a game's plan, dates, places, times).
- **Append-only where history matters**, projections for everything read from it:
  - **The match log** (`matchEvents`): every event carries the client's own time (`at`), a per-match sequence (`seq`) for ties, who recorded it, its `source` and its `status` (`official`, `pending`, `rejected`); projections read official events only. An edit is a `void` plus a new version (`amendEvent`), never a rewrite. Scores, statistics, standings and who was on the pitch are projections in `@repo/domain`.
  - **The session tally**: a day's goals logged without matches; the latest stands (section 18).
  - **The ledger**: entries whose postings sum to zero, corrected by appended reversals and replacements (section 20).
  - **Attribute edits**, **rulings** and **a championship's history** are append-only logs too.
  - **Everything else** is a row updated in place, with an audit log for sensitive changes such as policy overrides. Deleting is a tombstone (section 8, "Deleting").
- Money is integer centavos (`Centavos`), never floats. Timestamps are UTC instants except where a field is a `LocalDateTime` on purpose (championship dates, section 11).

Why append-only for matches and money: offline merges lose nothing, claims and disputes are a natural sequence, changes that feed public ratings are accountable, and statistics can be recomputed when formulas change.

Rejected: full event sourcing for every aggregate; plain CRUD with an audit table.

## 6. Identity and authentication

The model, with its journeys: [design/person-player.md](design/person-player.md).

- **A Person is who someone is**: the same in every group, made by the person and edited only by them. Only someone with an account has a Person; whether they verified who they are is read from it.
- **A Player is how one group sees and records someone**: made by an organizer, edited only by the group, belonging to one group for good and anchoring its history, so never deleted. It is a member (with a role), a visitor (named in the group's rows without being a member, such as a hired keeper) or someone who left; someone who comes back is the same Player. At most one Player per group and Person. A guest is a Player linked to no Person; admin-added and link-in guests are the same thing. Every championship belongs to a group.
- **A link takes both sides**: the group offers, the person accepts having seen a summary the API serves (the group, the name it uses, days played, balance) and nothing else. The person may end it at any time, an organizer only within 30 days of the link. Every link, undoing and join is a line in the Player's own log (`playerLinks`), never edited, read by the group's organizers and by the person it names. An account meets a Player by a claim link, an invitation or by making one, never by matching an email.
- **Who someone is** (names, face, birth, body, contact) is the Person's alone while linked; how someone plays and what the group calls them are traits a group may override (the Person's value is the default; position is one). An unlinked Player holds the group's own record, and every Player keeps a name of its own, so an unlink or an account deletion never leaves it blank. One reader gives the shown value. On linking, the group's record may complete the Person's empty fields if the person confirms.
- **Inside a group's rows** a person is named by their Player there; outside any group, by their Person. The actor is the Person, acting in a group through its Player there. Cross-group reads (the career, the network card, Descobrir, the person code, a hired keeper) go by the Person and follow the current link, never a past one.
- **A group's assessments never rise to the Person.** Opinions (attributes, playstyles, reviews, ratings, ties) and money never leave the group. A vouch is a statement for the network: in favour only, shown on the network card with who made it.
- **A guest is never shared between groups**; an organizer of both may start a Player from the other group's, copying what they choose (never history or money; a picture is copied as a file of its own), warned before ratings are copied.
- **Two Players of one person in one group are joined** (`mergePlayers`): one logged write makes the group's rows name one Player, the person confirming when linked. An organizer never joins a linked Player; they offer the other one and the person's acceptance joins them. It is the one write allowed to rewrite who append-only rows name, never what happened; nothing reads through an alias. A join asks first, is logged, and tells no one else. This replaces merging two profiles.
- **Deleting an account** erases the Person and ends its links; each group keeps its Player under the name it recorded, with its history and money (erasure: [design/notes/erasure.md](design/notes/erasure.md)).
- **Age.** Any age may use the app, and the app treats nobody as a minor, until the legal consultation (ECA Digital, Lei 15.211/2025; LGPD art. 14) sets a rule. One question decides it, `isMinorOn(player, at)`, and every rule that protects a minor asks it, so those rules stay written for whoever is a minor (sections 7, 10, 18, 22, 24, 26). What was recorded (`ageBand`, `adultFrom`) is a record, not a rule; sign-up asks and keeps a birth date.
- **The first click on an invite link is tiered.** By default name only: `joinByInvite` makes a guest Player, or, for someone signed in, their own Player in that group. A signed-in account only when something needs it: the context's entry policy, claiming on another device, money, admin rights.
- **Entry policy and invite are separate records.** A policy (`EntryRule`, a rule tree evaluated by `evaluateEntry`) is set per context; each invite link carries its own requirements and bypasses the policy. The policy binds by standing (`ruleForStanding`): trust rules apply to guests and outsiders, regular members answer only to the debt rule, admins are never gated. An admin confirming someone the policy would refuse is an override, appended to `overrides`, read only by who may set the policy (`policy.edit`).
- **Auth: Better Auth, self-hosted inside the API**, tables in our Postgres. It only proves who signed in; guests, minors and guardian links are domain logic. The ways in are a link by email and Google, extensible to any OpenID Connect provider; there is no phone code (`docs/backend.md`, "Sign-in").

Rejected: OTP before confirming; Neon Auth (phone OTP signs in existing users only, beta); Clerk, WorkOS, Auth0; merging two profiles (replaced by linking).

### One person, many groups

- **Who an organizer can find** (`reachOf`): by name, only adults they already share a group with; anyone else only by the person's own code (`Person.code`, eight characters). The person asks for a code or a new one and the API mints it (`setPersonCode` ignores the code sent; only the prototype takes the device's). An unknown code, a replaced one, the asker's own and one whose holder may not be found all get the same empty answer. A minor is never found. Code lookups have a budget of their own per account and per group (`codes-limit.ts`).
- **What they see before the person joins** is a `PersonCard`: names, shown photo, whether there is an account, groups in common. Nothing else.
- **Someone with an account is asked** (`inviteToGroup`) and joins only on accepting (`answerGroupInvitation`), since joining opens their contact, birth date and reviews to the group. An invitation does not consult the entry policy (newcomers could not be invited otherwise). One invitation per person and group waits at a time; after a refusal the group may not ask again for 30 days (`reinviteAfterDays`). An organizer may withdraw it.
- **Someone removed keeps their Player**, standing `left`, with the day it happened (`leftAt`); `restoreMember` puts it back as it was, and someone brought back later is the same Player.

Rejected: adding an account holder without asking; inviting by a code without showing who holds it (a typo would invite a stranger); codes chosen on the device (easy ones get squatted); searching everyone by name; finding people by phone number (confirms an account to a stranger); a pending status on a membership (every reader would have to skip it). Once rejected and now reversed: "a `Player` per group linked to an account" (every cross-group read needs the link, but those reads are few and named).

## 7. Authorization

- **Roles and actions** are one pure table in `@repo/domain` (`permissions.ts`): `can(standing, action)`. Rules that need more than a role are pure functions beside the data they judge (`mayEditVenue`, `mayEditPlayer`, `reviewRefusal`, `reachOf`, ...). The API and the UIs call the same functions; the API enforces, the UI only hides or disables.
- Every command checks a permission (section 5). Every read answers the four read rules (section 10, "Who reads what"), deny by default, on every request.
- Entry policies are data (section 6). Overrides are logged.
- Minors: never found by search, never photographed, contact never stored, reviewed and tagged only as the rules say (sections 6, 18, 22, 24, 26). Who is one is `isMinorOn` alone (section 6, "Age").

Rejected: CASL; an external authorization service (OpenFGA, Cerbos), kept as a later option behind the same functions.

## 8. Data

- **Database: Neon Postgres in AWS sa-east-1.** RDS or Aurora remains a valid later destination. Clients never hold a database credential; no row-level-security reads from clients.
- **Storage**: a table per resource with foreign keys, append-only histories and per-group locks (`docs/backend.md`, "Typed store"). Postgres features only where plain Postgres has them: no business logic in vendor-specific features.
- **ORM: Drizzle**, generated SQL migrations checked in (`docs/backend.md`, "Migrations and rollback").
- **Ids: UUID v7**, generated by the client or the API. Public links (invites, public pages) use separate short random codes that can be revoked and expire.
- **Files** behind an adapter: AWS S3 in sa-east-1, uploaded by the browser straight to the store with a signed URL and confirmed by the API before a row points at them; bytes in Postgres where S3 is not configured (`docs/backend.md`, "Files"). A command never carries bytes. Three stores with their own upload paths and scoping: `attachments` (caixa receipts), `photos` (a player's picture, section 18) and `mediaFiles` (section 24).
- **The data model comes from the domain schemas and the contract**, not from the mock store's layout.
- **Erasure** (LGPD) anonymises a person; append-only tables are never deleted from ([design/notes/erasure.md](design/notes/erasure.md)).

Rejected: Supabase (the API-only door removes the value of its bundle); Firebase SQL Connect; PlanetScale Postgres while PostGIS is unavailable there.

**Unverified**: PostGIS and logical replication on Neon.

### Deleting

Everything an organizer makes can be deleted; nothing is erased.

- **A deletion is a tombstone**: the row stays with who deleted it and when. Reads skip it and everything that belongs to it (a pelada takes its matches, events, teams, answers, tallies, poll, media and calls; a championship its games, rulings and log; a group every row of the group, its caixa included; a venue its media and change log). A command naming something deleted is refused as not found.
- **Restoring is the operator's, on request** (`operatorCommands`, `backend.mjs restore`): a deletion is confirmed before it is made (section 19), so the app offers no restore, and the restores it does not call are out of the public contract, refused to the app and to assistants. The ones it calls (a match, a media item, a team draft) stay public.
- **Append-only logs are untouched**: they are hidden with what they belong to. Projections change by reading less.
- **A match is deleted by `discardMatch`**: status `discarded`, counted nowhere. A championship game keeps its place in the schedule as discarded, so a format change can bring it back.
- **Money is never deleted.** A pelada or championship whose caixa entries still count cannot be deleted until they are reversed. Deleting a whole group is the exception: its caixa leaves sight with it, untouched, and comes back if the group is restored.
- **Courts held are given back** when a pelada, championship or group is deleted (as on cancelling). Restoring does not take them again.
- A member is removed (`removeMember`), not deleted. A venue is deleted only when nothing in sight uses it. An invite link is revoked. Divisions of a series and pools (rateios) are not deleted.

## 9. Client data, real-time and offline

The design, its wire shapes and its reasons: [design/data-loading.md](design/data-loading.md).

- **TanStack DB collections**, one per resource, behind `@/lib/data`. Components read with live queries and never write to a collection directly.
- **Rows are read by subject, not by resource.** A subject is what a screen opens: the reader's own rows (`me`), a group's core, one day, one championship, a group's history (paged). It is a key beside a row's stored scope: the scope decides who may read, which lock a write takes and who hears of it; the subject only says which rows travel together. A row belongs to a subject by its own fields; the people, photos and venues it names travel beside it.
- **Three ways to read, and no other**: a subject's snapshot (whole at one version, or what changed since a version); a page of history (a cursor on the row's own date, the id as tie-break); a named query (`queries.ts`) for anything computed over history or crossing groups. Nothing reads a whole list.
- **Where projections run.** In the browser, from a subject's raw rows: everything of a live or opened day and of a championship. In the API, on request, as named queries with the same `@repo/domain` functions: records, show-up, the peer mean, bonds, statistics, recaps, balances, review summaries, a person's career and whatever crosses groups. Where a live edit feeds a number (a rating's overall), the API serves the reduced history and the browser finishes it. No stored projection tables.
- **Every subject has a version**: the latest sequence number of a write that touched it. Every read returns it and a signal carries it. The API remembers a served answer's reader-free reduction until its history version moves and applies the reader's rules on every request; the browser revalidates with an `ETag`. A change in what the reader may see is told by an `access` digest, and the browser reads the subject again whole. Every answer carries the store's `epoch`: after a restore a device reads its subjects whole again.
- **Versions stand on writes committing in sequence order**: the store takes the number inside the write's transaction, so writes run one at a time. Reopened by name when a write waits more than 50 ms for its number, and replaced then by a sequence per stored scope, never a plain database sequence.
- **Two write styles** (the one list of what is optimistic):
  - **Confirmed first** (the default): wait for the API. Money, trust, rulings, anything public or with server-side consequences. A confirmed command (`send`) waits for the taps made before it, so the API sees them first; with no connection, or the API not answering, it fails at once instead of waiting in silence.
  - **Optimistic** (`sendWaiting`): the rows live in a layer over the confirmed rows (the library's optimistic transactions), a re-read never erases them and a refusal removes exactly them, with one toast saying how many actions were not saved. One ordered, durable outbox per device sends them. Only: match events, presence and answers (`markPresence`; `answerSession` by an organizer, or a player's own that the entry policy does not weigh), who is signed up for a championship (`changeCompetitionPlayers`), team management (`changeTeams`, `planNextMatch`, team drafts), live attribute edits, and a pelada's game starting, ending and going on again (`startSessionMatch`, `finishMatch`, `reopenMatch`). Everything else stays confirmed, including a championship game's start and end (its end writes history and may draw the next round), a championship's teams, a player's own "in" under an entry rule, a guest answering from a link (no account, so no outbox) and giving up a booked place. For events, presence and a game's start and end the row the client writes is exactly the row the server stores (a start's rows are one rule, `sessionMatchStarted`). A start refused on replay is undone with what was logged in it, kept on the device and listed as not accepted, never lost in silence. Answers laid over one day lift together once all are saved, so the waiting line does not jump. An optimistic command never refetches on success: several are in flight at once, and one answer would erase the others' rows.
- **Real-time is signals only**: a subject, its version and the page that wrote, never data. The API publishes after commit through AWS AppSync Events (Sao Paulo), with short-lived per-channel tokens the API signs, behind the `signals` port (`docs/backend.md`, "Signals"). Channels: one per group, one per person, one per day for whoever reads a day without its group. The browser then asks what changed since the version it holds; a reconnect, a tab coming back and a returning visit ask the same. The poll of `/api/v1/changes` stays as the fallback, slower while a socket is open. The prototype uses a `BroadcastChannel` (one browser only).
- **Kept on the device.** The reader's subject, the core, the subjects last opened and the last named answers are persisted per account and caught up by version, so the app opens on its last data at once; signing out or losing a membership removes them. Nothing is kept that the reader could not already see; it is not encrypted in the browser; without storage the app runs from memory.
- **The match day works offline, through the API alone** (C22.7, [design/offline-day.md](design/offline-day.md)). An opened day is held whole on the device until finished; the board reads and writes it; the outbox sends the same commands when it can; the UI is the same online and offline, with a queue indicator. A service worker (`/sw.js`, scope `/app`, real production builds only; the dev server and the prototype retire it, since the mock server is itself a service worker) keeps the app's shell, its first script and data layer and, once a day is opened, that day's screens, sheets, messages and faces; the lists come from the build's own graph (`apps/web/vite/offline-worker.ts`). It never keeps anything under `/api/` but a photo by id. A new release is fetched whole, set aside and taken only at an open with nothing waiting, no held day live and the server in reach; never by a prompt or under a screen in use. A web rollback to a build without a worker undoes it on each device by itself (`docs/operations.md`, "The offline worker"). No sync engine: a version per subject, the "since" read and idempotent commands are the sync, so the API stays the only door. **PowerSync** is the named fallback if the proof on phones fails; it would need its sync rules to mirror the authorization functions and logical replication on Neon, which cannot be turned off again.
- **Built once, switched once**: no interim versions and no flag back to whole lists. Outbox depth, refused replays, forced re-reads and signal delay are counted in production.

Rejected: an own Server-Sent Events endpoint; a sync engine for all data; ElectricSQL and Zero for the session day (no offline writes in Zero; ElectricSQL's cloud is winding down); Neon Realtime for now (beta, not in South America, needs irreversible logical replication), to look at again once generally available in sa-east-1; Pusher (its tokens need a call per channel); an online-only board; stored projection tables (reopened only by name, for a named query whose cold answer passes 300 ms at real volume); named queries as the only read; one list request per resource of a subject.

## 10. The mock phase

The prototype (`pnpm dev`, the default build) runs the whole app on a mock backend: Mock Service Worker handlers in `@repo/mocks` answer the contract, with delays, errors and permission denials. A build with `VITE_PROTOTYPE=0` starts no mock: it reads the real API, where sign-in is real and there are no personas. The API runs the same handlers of `@repo/mocks` over its store (section 3).

- **Fidelity is split on purpose:**

| Part | Fidelity |
| --- | --- |
| The contract and Zod schemas | Exact: the specification the backend satisfies |
| Domain logic in `@repo/domain` and the handlers | Real; the API runs them unchanged |
| Mock storage, auth and sync internals | Deliberately crude, **not a reference** |

- **A served answer is as fresh as the last time it was asked**: a change on the server reaches a screen at its next refresh; no screen works it out on the device to arrive sooner. Signals shorten that wait for every screen at once.
- **A count says the whole, not what is drawn**: a paged list shows the true total of what it lists, never the number of cards loaded; loading more never changes it.
- **Reads wait for their data**: every read hook in `@/lib/data` waits for the subjects it reads (`useReady(...subjects)`), or for its named answer or history page, so a screen suspends instead of reading "still loading" as "does not exist". The `/app` loader asks the reader's own subject beside the screen's code; a screen holds the subjects it reads, and the shell reads ahead, when idle, the days and championships the home most likely leads to; a link to a day or championship asks its subject on hover, touch or focus. A failed read shows a retry where it is read (`DataBoundary`, `RouteError`); public pages ask named queries only, under one page-wide skeleton (`DataGate`). The mock answers subjects, versions, "since" and every named query with the same domain code, so both builds keep one read path.
- **Frames open at the press**: what a tap opens (the player panel, a side view, a sheet, a drawer) draws its frame at once, with its title, close button and actions, and what it reads waits inside under a skeleton shaped like the body. `Sheet` and `Drawer` bodies and `SideView` carry their own `Suspense`; a title not known yet is drawn as a bar. The skeleton primitives are `@/components/ui/skeleton`.
- **The last answers of named queries are kept on the device**, per account (`@/lib/offline/kept-answers`). The `/app` loader waits at most 300 ms for them to be put back; a copy put back is stale and asked again at once. An answer is kept only while the server would still give it: when the account's role changes, at a start with a connection and when a subject is lost, the keeper asks again (`confirmKept`) and removes what is refused; it never decides that from the device alone.
- **Signed-in routes render client-side**; public pages are server-rendered from the API's named queries (`api-link/ask.ts`), from seed data in the prototype.
- **Seed and personas**: named seed scenarios and an "act as" switcher, plus a group in an earlier app's shape (`packages/mocks/src/macacos`, its people invented, C29.3).
- **AI inside the app is not built.** Agents act as the person through an MCP endpoint with OAuth and the same commands (`docs/backend.md`, "Agents"). A model only ever proposes or sends commands, validated like any other.
- **External providers are simulated in the prototype only** (`simulatedChecks`): a player confirming their own Pix, `verifyIdentity`, an invite's phone step. The real API refuses them with the code `simulated` (unless `SIMULATED_CHECKS=1`, never in production), takes a signed-in account where an invite asks for a phone, and its screens do not offer them; an organizer records what reached the pot. Each provider gets a port of its own when it comes (payments, identity, messaging); only signals' exists.
- **One switch**, `VITE_PROTOTYPE` (on by default): off, the mock server does not start and `/dev` answers 404. The app imports `@repo/mocks` by value only as `@repo/mocks/ids`; the server and seed load through one dynamic import in `@/lib/data/backend`.
- **Unfinished areas follow it** (`@/lib/unfinished`): the notification switches, identity verification and court bookings show in the prototype and hide with `VITE_PROTOTYPE=0`, each overridable by its own `VITE_SHOW_*` for a preview. Hidden is hidden for every group: the screens answer not-found, shared screens drop the blocks and say what is true. The API keeps the same areas closed (one variable per area, such as `OPEN_BOOKINGS`): a closed area's commands are refused with `unavailable`, except giving something up, so nothing stored is trapped. Where sign-in is real, the `phone` trust signal reads as a confirmed account and every invite link asks for an account.

### Who reads what

Four rules answer every read, in `@repo/domain` `read-rules.ts`, applied by the API to every list, subject, "since", history page, command answer and file (`@repo/mocks` `list-as-read.ts` and `subjects.ts`, which the money and trust suite runs too) and by the named queries to what they serve. Nothing is read that no rule allows. There is no switch and no second mode.

1. **A group's data is read only by its members**: its days, matches, money, media, calls and its own record of each player. Some of it only to roles inside it: ties to `ties.view`, drafts to who may make them, everyone's payment claims to the caixa's managers, invitations to the roster's managers.
2. **What is about you is yours**: your own record in every group, your invitations, your payment claims, what you posted, your games and the events you take part in, a career in a group you left and a day played as a guest or a hired keeper (the last two by query).
3. **What an organizer published is read by everyone**, signed out included: a published championship's page, and the venue directory with its agenda. A group's championship is published when an organizer gives it an address; without one its page opens to its group alone, by any link. An open championship is created with its address (its creator gets a group made for it), so it is published from the start.
4. **A Person's minimal card** (names and the shown photo) **is read by any signed-in person; the full profile only by members of a group in common.** Playing one pelada as a hired keeper or a guest opens no profiles, in either direction.

A day someone from outside was hired for is theirs (rule 2): its own rows alone (not its court cost), its polls, where they vote too. A player hired for an outfield spot always; a goalkeeper only when the group opens the day to its hired keepers (`keeperView`, off by default), otherwise his job alone, on every path. Answering "in" opens nothing by itself. Never its media or money, nor any other day of the group.

Whatever else applies, **a group's assessments and records never leave the group** (attributes, playstyles, standing, ratings, reviews, ties, money). Outside a group its rows read as its face (name and picture, not its usual days). A person's code and the day they come of age are theirs alone; each contact channel goes only to its audience. There is no access list and no profile privacy setting; one is added only if someone asks. Postgres row security comes after beta.

The people of these examples: Ana organizes Quinta, Bruno plays there, Carlos was hired once as Quinta's keeper from outside, Duda left Quinta, Edu plays only in Sabado.

- **Ana** reads all of Quinta, ties included, and Bruno's full profile with the contact he shows to his groups; never his code.
- **Bruno** reads Quinta's days, matches and caixa as the caixa's visibility says, but not its ties or the board's drafts. He reads Carlos as a card, with what Quinta recorded of him, never Carlos's contact or birth date.
- **Carlos** reads the day he was hired for (its facts, his fee, the organizers' contact for the job) by query, and his own record in Quinta. If Quinta opens that day to its hired keepers, he also reads its matches, teams, answers and polls, never its caixa or media; if not, only his job. He reads Quinta's people as cards.
- **Duda** reads her own record in Quinta and her career there by query, never Quinta's days after she left or its people's profiles, unless she shares another group with them.
- **Edu** reads Sabado whole, every published championship and the venues, and Bruno as a card only where something he reads names Bruno. An invitation from Quinta shows him Quinta's face, not its fees or rules.

### What the mock fakes

The mock answers every read to anyone and leaves scoping to the screens; the API applies the rules below on every path. They are the sensitive cases of the four rules.

- **Ties**: only to `ties.view`.
- **The caixa**: rows by its visibility (own, the pot's spending, everything), one rule on every path (`ledgerSeenBy`): under the pot's spending, one's own entries, what the pot spent and the opening, never an expense between other players; a reversal travels with what it reverses. A receipt goes where what names it goes (an entry or payment claim) and to its uploader; its file follows its row, a refused download answers as a missing file, and a signed read from the file store is made only after that check.
- **Reviews**: a review's row only to its author and to `reviews.view` in its group (`readsReview`); the rest of the group reads the projections (a trend point needs three reviewers); nothing outside the group; nothing about a minor to anyone but organizers.
- **Invite links**: an invite's row (its id is the link's code) only to who hands links out (`session.manage`, `readsInvites`); anyone else joins through the invite's own query.
- **Ballots**: a person their own vote or ballot, and every reader of the poll the count the server computes on each read, never stored and never who voted for whom, organizers included (`pollAsRead`). A ranked vote shows scores, first places, each voice's part and counts only while each voice has two ballots or more; otherwise every reader is sent the combined places alone (`bestShown`, decision 60), so no part is one person's ballot. With exactly two organizers each can deduce the other's: accepted. A group of fewer than two organizers, or a championship of no group, has one voice (decision 68), whose ranking with scores shows from three ballots in all (`oneVoiceShownBallots`). The voices are counted with the organizers the group has now while a vote is open, and fixed when it closes (from the group's server-only log of organizers, `Group.organizers`), so a later role change never recounts a closed vote; a vote with no line in force at its close counts two voices. An organizer held by a request to be erased organizes nothing while it waits.
- **Personal data**: never a minor's; `adultFrom` and a person's code to its person only; a birth date's year and month to a group in common, the whole date to its person and to `roster.edit` on an unlinked Player; height, weight and country to a group in common (rule 4); attributes and their log to the group (`playerAsRead`, `personAsRead`).
- **Contact**: each channel only to its audience (`nobody`, `groups`, `network`) as `contactRelation` defines (shared groups, plus the people of a group the player is booked to play for while that session is scheduled or live). A minor's contact is never stored. A contact phone is what the player typed, not a verified phone. A list cuts every channel to the `groups` audience; the booked clause and the network audience hold only where a query serves the contact (`keeperJob`, `contacts`).
- **The network card**: an outsider applying to a call is judged on `networkCardOf` (days played, show-up, groups, verifications, vouches). It goes to the player, to a group in common, to whoever runs the calls of a group they answered, and to whoever runs calls anywhere once they post that they are free (`readsNetworkCard`); anyone else is answered as for an unknown id. Never the rows behind it, never another group's opinions or money, nothing about a minor.
- **"Free to play" posts**: only to organizers (`call.manage` somewhere); refused for minors.
- **An open call**: to its group, to whoever it names and to whoever the feed offers it (`readsCall`); anyone else as for an unknown id. An outsider deciding is told only the totals that help decide, never the group's detailed record.
- **Usual days**: a group's own (rule 1); the venue agenda tells them only to the group's members and the venue's managers. A championship a group has not published is named on the agenda only to the same people.
- **A person's history across groups**: the API serves a person their own, never another's.
- **Finding people**: on the server (by name or code, rate-limited, the same answer for "does not exist" and "may not be reached"), returning `PersonCard`s only. A `code` is returned only to its owner.
- **Media**: a pelada's to its group alone, never to someone hired for the day; a championship's to its group and its teams' players. A team's picture is readable by whoever may see the team, without opening the group's other files.
- **Team drafts**: only to whoever may operate the board.
- **The invite page**: while the link is open, someone signed in holding it sees who is confirmed for its session as minimal cards, nothing else. Access to the pelada comes from taking part in it, not from the link.
- **Bookings**: a pelada's name and a booking's note only to that group's people and the venue's managers; the price and who asked only to managers and the group's organizers (`seesBookingPrice`). Not cut by the API yet: court bookings are a closed area in production.

Also crude or missing in the mock and real in the API: transactions and concurrency (a failed command can leave partial writes); authentication (the actor is a header); link-in guests (the API binds a guest to the browser that joined); payments (a player confirms their own Pix); files (the mock keeps bytes in browser storage; the real store signs uploads and checks what bytes claim to be; scanning, transcoding videos, posters, photo sizes and removing unreferenced uploads are not built); sync and conflict detection; background jobs and notification delivery (reminders are a button); geocoding (the browser asks OpenStreetMap's public Nominatim, section 21; the backend replaces it with an endpoint of its own).

Real in the mock: input validation, command authorization, the entry policy with logged overrides, idempotency on the command id, compare-and-set, and the append-only rules of the match log and the ledger.

## 11. Competition engine

The engine is ours, in `@repo/domain`: pure functions over matches, the match log and rulings. Open-source libraries are only references and test oracles.

### A championship is a list of stages

A competition holds its teams (shaped like a session's board team, so the same board manages them) and an ordered list of **stages** (league, groups, knockout, swiss, double elimination), each with where its teams come from, seeding and rules. Every stage kind is an exhaustive `switch`, in the domain and the screens.

- A tie no tiebreaker breaks is never broken by chance in a projection: rows keep a stable order and are flagged, and a place cut inside it waits for a ruling that draws lots.
- **Presets are data** (`presets.ts`); only one `simulateChampionship` can finish across team counts is offered.
- Swiss rounds are paired as they go, deterministically, never twice against the same team, and frozen once a game is played; a bye is a win with no goals. Double elimination is a final stage and extends a game's key, so existing keys never change.

### Derived, never stored

- Tables, brackets, who enters a stage, the champion, suspensions, notices, phases and zones are projections.
- **The games that should exist** are a projection too; the server creates the missing ones after every command that can change them (`reconcile`). A fixture's id comes from its key, so generating twice adds nothing. A game added by hand (league stages only) has no key.
- The domain never reads the clock: `now` is passed in, and the server enforces deadlines.

### Games: the plan and the facts

- A game row is the **plan** (who, when, where, leg, referee, reforcos: section 18, "Reforcos"), changed compare-and-set until the game is played. Postponing is plan, not a status.
- What happened is the **match log**. A W.O. is an event; its score counts in tables, never in scorers, records or ratings.
- Championships add no match statuses: every session screen reads the status.
- A game snapshots both teams when it starts, so a later roster change never rewrites who played.

### A level game: extra time, shoot-outs, golden goal

- **Extra time, a shoot-out and its kicks are log lines that are not play**, so the score, tallies, participants and the timeline never see them. A plain decider (penalties or lots, no detail) is allowed. Untracked extra time leaves the regular-time score unknown.
- **The score is every goal**, extra time included. A shoot-out never changes it and is shown apart ("2-2 (4-3 pen.)").
- **One fact per thing** (`decider.ts`): the latest standing extra time, the latest standing shoot-out or decider. A decider counts only while what it settles is level, so a later goal change can make it disappear and come back.
- **Two readers**: statistics count a shoot-out win as a draw (wins, ratings, records, tables unless a stage gives shoot-out points); who won (`matchResultOf`) decides who stays, the win limit and knockout ties.
- **Knockout ties**: the aggregate of the legs, extra time included; if level, the last leg's decider, else the better placed team, else the tie waits. Screens never sum legs themselves.
- **A rule only prepares the screen**; the log says what was played. On a level score a championship game offers its stage's options (none: it ends); a pelada always asks.
- **Nothing ends by itself**: a golden goal or a decided shoot-out is announced on "Fim de jogo", which still takes a tap.
- Kicks credit taker and keeper, are never goals or rating input, and show only on the day's numbers and the match. What a result says beyond its score is worded only by `match-result.tsx`.

Rejected: away goals; a silver goal or a set extra-time length as settings; best-of or shoot-out style as settings (chosen when it starts); the app drawing lots for a knockout tie (the organizer records the coin).

### Rulings: decisions others act on

A **ruling** is an append-only row with author and reason: a withdrawal (by default its games are annulled if the team played under half of them, else walked over), a points deduction, a draw of lots, a suspension change, a late entry, or the void of an earlier ruling. Tables and fixtures read them. Confirmed first; taken back only by a void ruling.

### Changing the format during the championship

Played games never change. A change of stages is drafted with an **impact preview** (games kept, set aside, created; tables before and after) from the same projections, and refused if the simulation cannot finish it. Unplayed games that no longer fit are set aside, so they can come back. The Formato screen builds a format by hand the same way.

### Scheduling

- **A championship starts and ends at a local date and time** on its own clock (section 21, "A group's clock"), never instants; at most two years apart.
- **Every planned game kicks off between them**: one rule for screens and server (`competition-dates.ts`); a game kept where it was is not checked again.
- **A change of dates never moves a game and is never a dead end**: it names the planned games that would fall outside, and the server clears their dates. A game played or in progress outside blocks the change.
- Clashes (team, court, referee, rest, blackouts, hours) warn, never refuse.
- **Assisted scheduling** (`auto-schedule.ts`) never squeezes: a game that does not fit is left out with a reason. Applying it is a confirmed plan change.

### Abandoned games

An abandoned game is a match event, not a status, carrying its decision: pending, resumed, replayed (a new game for the same fixture), stands, or awarded. Its cards stand even when replayed; its goals count only if its score does.

### Discipline: suspensions

A projection over yellow and red cards (`suspensionsOf`), by the stage's rule (default 3 yellows or a red, 1 game). Yellows in a game with a red do not add up. A suspension is served by the team's next games with a result, lineups logged or not. A suspended player in a lineup is a warning, never a refusal.

### Registration, availability and referees

Registration closes rosters (a late entry needs a ruling) and caps them; a team joins only while registration is open and the first stage is unfinished. Availability (blackouts, periods a team cannot play, team hours) and referees feed the clash warnings. Referee fees stay out.

### History and notices

The server appends a history entry for every championship command (actor and data, never text), read by organizers and the teams' players, not the public page. Notices are derived from it: what touched a player's team since they last looked.

### Divisions and seasons

A **series** links competitions by season and division and says how many go up and down. The final ranking refuses ties lots have not settled; a new season is proposed per division and started by copying stages and rosters.

Rejected: a bracket library as the engine; storing tables, brackets, suspensions or notices; W.O., postponed or abandoned as match statuses; deleting a withdrawn team's games.

### The championship's areas

Each area has its own URL (`championship-hub.tsx`); areas a viewer may not use are filtered out. Shared links never break: regroup areas, never move their URLs.

### Who plays a championship

- **The championship's people** are who the organizer signed up, on a team or waiting, plus everyone on a roster (`competitionPlayers`). Creating one picks at least three teams; nothing is taken from the group by default. Taking off someone on a roster is refused.
- **A championship's Times is the pelada's board** (`-shared/team-editor/board-editor.tsx`), without attendance; "Montar times" only while registration is open and no game is played. Rosters change only through `editCompetitionTeams`, confirmed first, and never share a player.
- A new season carries over who was waiting; players move with their team.

Rejected: rosters with no list (someone picked but not placed would be lost); the whole group by default.

### Phases

`phasesOf` (`championship-phases.ts`) reads stages as phases (upcoming, running, done); who a stage sent on is read from every later stage that names it. A phase's view takes `?fase=<stage id>`; none or unknown shows the current one, so old links keep answering.

### The championship's overview

Follows the pelada's: what waits on someone first, then cards by where the championship is (before, during, over), then media and the resenha. Every block always shows. A championship of no group has no caixa, reviews or media.

### The best of a championship

- Best player and best keeper, voted with the pelada's ranked ballot and count (section 18, "The best of the session"), in polls of their own. Counted things are shown, never voted.
- Voting opens when the championship finishes; organizers and anyone on the pitch of a finished game vote; only those who played are named (keepers for the keeper's award); nobody ranks themselves.
- The vote closes when an organizer closes it or a set number of days after the finish; nothing reopens it. A corrected result that reopens the championship clears the finish and the close.

### A championship game is played like a pelada's match

It uses the pelada match's page and code (`routes/app/-shared/match/`); the game sheet keeps the plan, results are entered on the page. Lineup fixes and substitutions check newcomers against the championship's people. **A finished championship game is never reopened**, so "Fim de jogo" asks first there.

## 12. Quality gate

A change is done when `pnpm check:branch` passes on its branch (the full `pnpm check` on `staging` is the gate before a push; `docs/operations.md`, "Checks") and it was looked at in the running app at 360, 768, 1280 and 1920 wide. The money and trust suite is the one test suite (`AGENTS.md`, "Tests: money and trust only"). Lint enforces domain purity, semantic tokens only (no raw colours, palette classes, arbitrary values or inline style), no literal text in JSX or text props, named exports only, and no reach into collection internals.

Before a public release the other tests come back: the parked Vitest unit and contract tests (`packages/*/src/*.test.ts`) and the Playwright suite (flows, route walk, accessibility, catalog visual baselines in four themes), removed after commit `1ef24ab`.

## 13. Language and strings

- Code, schemas, commands and API fields are in English, using the glossary below. URLs are in Portuguese (`/app/pelada/...`, `/i/...` for invites, `/c/...` for public championships).
- User-facing text lives in `@repo/i18n` as ICU messages with type-checked ids, pt-BR only for now, formatted through `@/lib/intl` (FormatJS underneath).
- Messages are split by area (one file per area in `packages/i18n/src/messages/pt-BR`), and the web build puts each area in the chunk of the code that names its ids (`apps/web/vite/messages-by-area.ts`), so a screen's messages arrive with the screen.

**Unverified**: FormatJS on React Native.

### Glossary

| Term in code | Meaning |
| --- | --- |
| `Session` | One match day: a pelada in the UI and URLs. Never "jogo", which is a match |
| `Billing` | How a member pays: mensalista, avulso, a paid goalkeeper, or nobody said (no fee). Read through `billingOf` (section 20) |
| `Ledger`, `LedgerEntry` | The caixa: a track-only record of fees, expenses and payments |
| `Party` | Who money moves between: a player or the group's `pot` (o caixa, kept by the organizers) |
| `Share` | One party's part of an expense, in centavos |
| `Attachment` | A file attached to a ledger entry: a receipt, a Pix comprovante |
| `Pool` | Rateio: a named set of people who share expenses apart from the pot |
| `Person` | Who someone with an account is, the same in every group; edited only by them. The actor of every command |
| `Player` | How one group sees and records someone: belongs to one group, holds the membership (`standing`), may be linked to a Person. A Person's Player in a group is found with `playerIn` |
| `Group` | A set of people who play together. It has no format or team size: those are its court's (`Play`) |
| `Membership` | A member Player's standing, derived from the Players (`membershipsOf`), never stored |
| `EntryRule` | An entry policy: a rule tree of trust requirements for a context |
| `Invite` | A limited-use, expiring link carrying its own requirements |
| `GroupInvitation` | A group asking an account holder to join |
| `Match` | The shared atom produced by sessions and championships |
| `SessionTeam` | A team of the day and whoever is in it now. The present; history never reads it |
| `BoardTeam` | A team as the board stores it: the sheet, the column's place, the card order, its other formations |
| `MatchSide` | A team as it lined up for one match, copied into the match. The past |
| `Lineup` | A formation, one nullable slot per place, a bench |
| `NextMatchPlan` | What was said about a session's next match: overrides of the proposal, gone once it starts |
| `RotationRules` | Rodizio: how a group, or one pelada, changes match. They only prepare the next match |
| `TeamDraft` | A kept sketch of a day's or championship's teams |
| `SessionTally` | The day's goals logged without matches |
| `LoggingReview` | What an organizer could complete or check in a log, and its 0-100 score; a projection |
| `reinforcements` | Reforcos: who of a side or team is lending a hand to a team not theirs; a mark, never a team |
| `MatchTimes`, `SessionTiming` | A match's planned and real start and end; a day's start and duration |
| Match events | Lines of the match log (section 5) |
| `CardColour` | Yellow, red, and a group's own colours. Only yellow and red feed discipline |
| `Decider` | Desempate: what settled a level game, a shoot-out or a call |
| `Stage` | One part of a championship, with where its teams come from |
| `Ruling` | A decision about a championship that others act on |
| `Series` | Divisions played season after season |
| `LogEntry` | One line of a championship's history, as data |
| `Attributes` | An organizer's 0-100 view of a player in a group (atributos) |
| `Rating` | The Nota: the number used for teams, blending attributes, peers and results |
| `Review` | One person's dated view of a player's level in a group (avaliacao) |
| `AttributeChange` | One line of the append-only log of attribute edits |
| `Position` | One of thirteen Brazilian positions (GOL, ZAG, LD, LE, VOL, MC, MEI, MD, ME, PD, PE, SA, CA); optional |
| `Line` | A position's broad line, derived with `lineOf`, never stored |
| `Playstyle` | What a player is known for in a group (habilidades); feeds nothing |
| `Tie` | An organizer's "play together" or "keep apart" about two players (afinidade) |
| `Venue` | A place with courts (a local in the UI), shared by every group that plays there |
| `Court` | One court of a venue (a campo in the UI): format, team size, surface, roof |
| `Play` | What is played somewhere: format and team size, read from a court |
| `UsualSlot` | One of a group's usual days (dia de jogo); the first is the main one |
| `Club` | The business that runs a claimed venue; its managers are accounts |
| `Booking`, `CourtRate`, `VenueStaff`, `VenueChange` | A court held for a span; a line of the price list; someone who works there; a line of the venue's edit log |
| `OpenCall` | A vaga: a group asks the network for a player or for teams |
| `PlayerAvailability` | "Livre para jogar": a player's post saying when and where they can play |
| `NetworkCard` | What someone outside a player's groups may know of them |
| `Media`, `MediaFile`, `MediaNote`, `VenueMedia` | A photo or video people see; its bytes; a pin on it; a venue's own |
| `Markdown` | Text written in a reduced Markdown, stored as source (section 23) |

## 14. Hosting and operations

Now: the web app and the API are two Vercel projects (the API a Node function in `gru1`, Sao Paulo) on Neon Postgres in sa-east-1; files in AWS S3 and signals in AWS AppSync Events, both in sa-east-1. Locally the API is a plain Node server on PGlite. The API uses no host's API outside its two thin entries (`src/node.ts`, `src/vercel.ts`), so moving it is a change of deploy, made when the worker is built. The browser calls only the web app's address; the web app's server passes `/api/*` on to the API. Releases go API first, then the web app, and the API of release N serves the web app of release N-1 (`docs/operations.md`, "Deploying"; `docs/backend.md`, version skew). Logs are one JSON line per request; errors go to Sentry, carrying of the person only the account's id, never a name, an email, a player id or an IP address (`docs/operations.md`, "Errors to Sentry").

The target, with the worker:

- **API and worker**: Docker containers on AWS ECS Fargate in sa-east-1, as infrastructure-as-code (Terraform or SST, not chosen).
- **Background jobs**: a Postgres-based queue (pg-boss or Graphile Worker, not chosen) behind a small interface, enqueued in the same transaction as the state change. Until then scheduled work runs as GitHub workflows.
- **Observability**: OpenTelemetry traces, metrics and structured logs, with a correlation id on every command from client to outbox; Sentry for errors.
- **Product metrics** come from domain events in Postgres; PostHog only for UI funnels. Analytics carry ids, never names or phone numbers; minors are excluded from third-party analytics.

Rejected: simpler container platforms (Fly.io, Railway); a Redis queue; SQS; a workflow engine to start with.

**Unverified**: that the worker needs a direct (non-pooled) Neon connection for `LISTEN`.

## 15. Native app

A screen-by-screen port of the web app in Expo, reusing `@repo/domain`, `@repo/api-client`, `@repo/i18n`, the tokens and the TanStack DB collections; only views are rebuilt. Not started. Rejected: a WebView shell; native for some surfaces only.

## 16. Pix provider research

No provider is chosen; the money screens are track-only (section 20). From public documentation, to be confirmed with each provider.

- **Pix Automatico can only be received by a legal entity** with a CNPJ active for at least six months (Resolucao BCB 360/2023, as reported by providers). Most organizers are individuals, so monthly fees default to ordinary Pix charges, with Pix Automatico only for organizers with a qualifying CNPJ.
- **No custody, ever.** Asaas fits best (each payee has an account of their own; every payee onboards and verifies). Woovi has the lightest onboarding (a Pix key) but balances sit in subaccounts under the platform until withdrawn: a question for the lawyer. Efi requires every payee to be a customer and cannot refund split charges.
- **Leading candidate: Asaas**, pending: individual subaccount holders, split on Pix, fees, the approval that lifts its evaluation limits. Woovi if counsel accepts its model. Not researched: Pagar.me, Mercado Pago.
- If money ever moves through the app, the venue is the first payee.
- Consequences: a "connect your account to receive" step with a pending state; refunds depend on the provider and are settled before the refund flow is designed.

## 17. Open items

The architecture's open choices; everything else open is in [roadmap.md](roadmap.md).

- The Pix provider and the legal no-custody question (section 16); a KYC provider (and gov.br login).
- The infrastructure-as-code tool and the Postgres queue library (section 14).
- Per-scope loading for writes, with the handlers' move out of `@repo/mocks` (C22.8).
- The proof of the offline day on real phones, or PowerSync reopened by name (section 9; C22.7).
- Verify the items marked **Unverified**.

## 18. Sessions, teams and matches

The most general view of a session is **many matches, different teams in each**. One match with fixed teams is the special case, not the model.

### Teams now and lineups then are different data

- A **session team** is the present: who is in it now, its column on the board. A **match** carries a **copy of both sides** (name, shirt, picture, lineup, reforcos), taken when it starts or is recorded. **Nothing about the past reads session teams**: statistics, claims, recaps and "who played together" use `sideStart`, `sideNow` and `participantsOf`.
- A session's teams change only through `editTeams` (before and after per team, all or none, refused if a "before" no longer holds); a championship's through `editCompetitionTeams`.
- **Colours are a team's shirts**: up to three, the first worn by default, the others for a clash; no bibs. A team with the same name and first colour as another is refused. A match keeps the one shirt each side wore. A team or group picture must be one of the group's media files.
- A **past lineup is fixed** by an appended lineup event; a change during play is always a **substitution** (optimistic), replayed over the starting side. Neither moves the board. Who comes in must be allowed to play and not be on the other side's pitch.
- **Who counts as having played**: a side's whole squad until a substitution is logged; from then on the starters and whoever came in.
- A **lineup** is one value (formation, a slot per place, bench, optional spots), so membership and position cannot disagree. A player may be in two session teams (a floating keeper), never on both sides of one match.
- **A team keeps several formations** (`team-formations.ts`), the one in use never stored twice. Spots and formations that disagree are read tolerantly, never refused. They may be kept per size (`formations.bySize`, C30.1): every edit touches the entry of the lineup's size and keeps the others, and changing the team's size (`resizeTeam`) takes up what it kept for that size. A team in the one-size shape is written in it again; release B is the one that starts the per-size shape, and stamps a pelada match with its size (`MatchContext.session.playersPerTeam`), which release A only learns.

Rejected: matches pointing at session teams by id (a re-mix rewrites who played); a team row per mix; team versions.

### People are seated where they play

Building teams, a fresh lineup, filling empty places and joining a column all seat people by one rule (`position-distance.ts`, `seating.ts`): **their own position, else another they play, else the nearest one**, matched together at the least total cost, never one by one. An outfield player goes in goal only when nothing else is left; filling empty places moves nobody already there.

The balancer weighs level, preferred pairs ("together" ties) and positions, by sliders kept on the device and never sent; keep-apart and keep-together pairs are rules no weight turns off. Preferences weigh nothing for someone who cannot see ties.

### Team names

A team may have no name; nothing stores a stand-in such as "Time 2". `team-label.ts` resolves the name, else the team's place from 1 (registration order, or the board column). A match side keeps the place it had.

### Detail is derived, never chosen

There is no "simple mode". A day sits wherever its data puts it (a total, scorers, match by match, or complete with lineups and minutes) and can move up at any time.

- **A tally covers the whole day, matches included.** Readers take the larger of tally and matches, per player and in total, never the sum.
- **`minute` is optional and never inferred**; it is read off the clock only while a match is played.
- **Lineups are never guessed afterwards**: a match written down afterwards takes the sides picked, or none.
- In a match with no lineup, anyone at the session may claim an existing goal; someone else on the pitch or whoever operates the board confirms, and only the board's operator rejects (a rejection wins).
- For "games played" in entry policies, turning up to a finished session with no recorded matches is one game.
- A match recorded by mistake is discarded: kept and counted nowhere. An unknown score is `null`, shown as a dash, never 0.

Rejected: a per-group or per-session recording mode; a stored score for lazy results.

### The next match is a plan

- **Proposals** (`rotation.ts`): who rested longest enters first, then who played least; ties by a stable hash. Nothing starts by itself.
- **A short team is still that team**, completed for that match; **a borrowed player is a reforco of that match**, marked without asking, and the board is untouched. A team coming in has first call on its own people.
- **"Mesmos times" reads the board**; "Time de fora" makes a team of those with none once they make half a side.
- **One live match per session**.
- **The plan** (`next-match.ts`) stores overrides only, over the proposal, and is resolved late: while a match is played, for each possible result. Moving people between places stores only how a team stands, laid over what the rules pick. Stale picks are ignored, never refused.
- **It lives one match**: starting the match deletes it, and the client sends the resolved sheets, so the server never guesses a lineup.
- Its own resource, written compare-and-set by whoever operates the board, optimistic, until the day ends.

Rejected: a rotation engine that starts matches or moves people by itself; the next match as a scheduled match (a mutable past every reader must skip); dropping session teams on dynamic days.

### The day's line

`day-line.ts` derives the day's story from the sides that wore each team's id; nothing is stored. Who waited during a past match is never derived (presence has no times). The day's table ranks teams by those ids; when a team kept under half its people between matches, the players' table leads.

### Team drafts

- A draft is **only teams** (never who waits), numbered once, of a day or a championship; only the Times tab reads them.
- **Using a draft is a change of teams** against the board as seen; no "apply" command. A draft team with a day team's id is that team, changed; a day team the draft lacks is removed. People not present are named and left out of the day, not the draft.
- Allowed with a match live: a draft changes only the present.
- Shared by whoever may operate the board. Optimistic, never refetching; removing is a tombstone, so "Desfazer" puts it back.

### Rotation rules

- **Six rules** (`rotation-rules.ts`): who stays, a draw, a win limit, who leaves, who enters, a goal limit. **Stored on the group, optionally overridden by the day**, read through `rotationRulesOf`; nothing is copied into a session.
- **Rules only prepare**: every tap is still a plan override for one match. Only an undecided draw and people who must still leave hold the start.
- Entrants who do not fit are queued and the side owes as many leavers; never a side over its size. A coin toss is made on one device and stored, so all agree; a tie in a criterion is drawn by a lot seeded by the last match, and said.
- A level match settled on the pitch: the winner stays and counts for the win limit (section 11, "A level game: extra time, shoot-outs, golden goal"); statistics still count a draw.
- The win limit applies only when a board team waits. A rule that cannot apply is skipped and the screen says why. A keeper is the last proposed to leave.
- **The goal limit** ends a match at a number of goals, or at the match length if that comes first. It is stamped on a match when it starts, so a rule change never moves a started match. **Reaching it ends nothing**: the screens offer "Fim de jogo" without sound (only time running out sounds the horn). Championship games have none.
- In the day's flow a borrowed player is under "Entra" and whoever gives a place under "Sai"; "reforco" is the word in the record of the past.

Rejected: copying the group's rules into each session; a personal sentence per player.

### Defaults

A group has no format, team size or match length (section 21, "How a group plays: the court says"). A session's team size starts from its court's and is editable; its format is always its court's. Match length belongs to the session, so every device shows the same clock.

### Places

- Every match has a venue and a court. A session's are the day's default; a championship has a main venue. **More places are an optional list** (`place.ts`, the default first), set compare-and-set; a day's default moves only while it is scheduled.
- **A session match is stamped with its place** when it starts or is recorded, so changing the default never moves a past match. A championship game keeps only its court.
- A match's place must be one in use, and a court or venue in use cannot be removed. On screen a place is picked as a venue, then its courts.

Rejected: a list replacing the session's venue (hundreds of readers and bookings would change for a rare case); copying the venue onto championship games.

### When a day is played

- **A day is a start and a duration, never a start and an end**: one pair, the organizers' word, required on creation and edited before or after until the day is called off; its end is only derived (`sessionEndOf`). Starting and finishing a day do not touch it: what happened is the day's record.
- The previous contract's four times and `setSessionTimes` stay readable, never written, until removed (`docs/backend.md`, rule 2).
- Players per team is a default, filled from the court when exactly one is chosen; a different number only warns, since a day may differ on purpose.
- **A finished day reopens and a called-off one is put back on the schedule** (`reopenSession`, `reinstateSession`), each where its opposite is. Reopening writes no money and leaves the vote as it is: finishing again finds the court split standing and the poll there, and writes neither twice. A day put back keeps its answers; a court given back on calling it off stays given back.

### One settings sheet for a pelada

Everything an organizer sets about one pelada is one sheet (`pelada/$sessionId/-shared/settings/settings-sheet.tsx`), **a form with a Save button** (an exception to live editing, section 19): each changed part is its own command, a refused part stays to try again, closing with changes asks first.

### When a match is played

A match has optional planned and real start and end; correcting a live match's start moves its clock. A match recorded afterwards shows no played span. A session match's sides are home and away and can be swapped; a championship game's come from its plan.

### Reforcos

A **reforco** lends a hand to a team that is not theirs. It is a **mark on a side or a team, never a team or a row of its own** (`reinforcement.ts`): for a pelada's whole day on the session team; for one match on the side (borrowed at kick-off, asked afterwards in a lineup fix, or brought in by a substitution); for a championship game in its plan; for a whole championship on the roster.

- **A match's sides are the past**: who was a reforco is read from `sideStart` and `sideNow`, never from the teams of now. A stale mark is dropped, never refused. At most 11 per side.
- Anyone who may play the day (in a championship, anyone it knows) may be one, never on the other side of the same match.
- Asking the network is a call (section 22); an approved application marks nobody by itself.

Rejected: a reforco row with its own lifetime (a third source of who played); reading session teams to tell who was a reforco in a past match; a whole-championship reforco on two rosters.

### Presence and answers

- An answer is "in" or "out" with a time. **The waiting list is derived** (`rosterOf`) from the order of answers and the capacity; dropping out and coming back goes to the end.
- **A booked place** (a hired keeper, section 22) is on top of the capacity and named apart ("16/16 + 1 pela vaga", never "17/16"), on every card.
- Players answer only while the day is scheduled; an organizer may answer on a live or finished day too, and an answer against the entry policy is a logged override. A confirmed answer counts as present until marked absent. Which answers are optimistic: section 9.
- Joining by an invite link makes a member (section 20, "Members and how they pay").

### Skill and friendship

- **One scale, 0 to 100.** Attributes live with the player in the group. Absent means unknown, never zero.
- **The overall is stored**: one number per player, the same at every position, the organizers' word on the level; groups and details say where the player is stronger or weaker. Each number moves only by its own control. The editor's one link, never stored: "Geral fica" (the default) keeps the overall, "Geral acompanha" sets it to what the groups add up to at the player's position. Every reader reads the stored overall (`overallOf`); the computed one is only a hint beside it and a fallback for old history. A player has one from the first rating (the typical player's, `neutralScore`; decision 9b); never rated, unknown.
- **What ratings are for**: fair teams, never a public ranking. Organizers set them; peer reviews inform the Nota, never the attributes. The scale is **relative to the group and deliberately narrow**: a typical player 72 to 76, the best around 85, 90 almost never; 5 points is seen over a match, 10 is the typical player against the best. The swap test: if swapping two players would not change the game, their numbers are close. A professional's numbers give a shape, never a level. The guide (`-shared/skill/attribute-guide`) says this behind a "?".
- **A whole group is rated on a scale** (the Regua, `-shared/skill/rating-editor`), which edits the table's draft; fitting to a band, asked first, keeps the order and only shrinks distances. A draft knows what it started from and says when someone else saved meanwhile; saves are last write wins per player, both in the history.
- An unknown player balances as typical, not weak.
- **The Nota** (`computeRating`) blends attributes, peers (section 26) and results, which move a player around their attributes within a cap.
- **Friendship is evidence for a person to judge**, not a score.

Rejected for the scale: numbers derived from an order (one drag rewrites many players and floods the history); stored either-or comparisons; a continuous axis placed by pixel.

### Affinity is three levels

A tie is "together" (a preference), nothing said (no row), or "apart" (a constraint). Only `ties.view` sees ties; only `ties.edit` changes them.

Rejected: a score or slider; a fourth level splitting "avoid" from "never".

### Who a player is

- A first name, optional last and display names; nothing stores a joined name. Every fact is optional; organizers fill in a Player nobody claimed, the person edits their own. A position is never assumed.
- **A birth date is as precise as it is known**; an age from a partial date assumes the latest birthday, so nobody is taken for an adult early.
- **Age is ignored for now** (section 6, "Age"): the rules below that protect a minor apply to nobody today.
- **A public page names, and offers no way in**: a stranger is served a name and nothing else (no contact, photo, code, age or Person), so nothing offers to claim it. Reaching that person goes through person search: a shared group or their code.
- Adding players with attributes needs `ratings.edit` besides `roster.edit`; billing starts unset (section 20, "Members and how they pay").

Rejected: one name split on spaces; a club as a link to a team in the app.

### A player's photo

- **Standardise the output, not the input**: the client frames a square and encodes one standard; the API serves fixed widths only.
- **A photo belongs to the player**, uploaded by someone who may edit them, immutable, so URLs cache forever. **Never a minor's** (`mayHavePhoto`, `shownPhoto`). Served only to who may read the player (`read-rules.ts`).

Rejected: photos as group attachments; any width the client likes; a thumbnail uploaded by the client.

### The overall's rise or fall

Every attribute edit is logged, append-only (before, after, who, when); the membership keeps only the current values, and a first rating is not a change. The last move is projected from the last two snapshots and sits beside the overall, never the Nota.

Rejected: a stored diff or "previous attributes" field.

### Attribute snapshots

A snapshot is a reading of the attribute log, nothing stored: one per player per table save (one command, all or none), live edits grouped by time. Each diff is against the previous snapshot only, per number, `null` where either side is unknown, never accumulated.

Rejected: a separate snapshot resource; one batch for everyone in a table on every save; accumulated diffs; per-cell saves in tables.

### Statistics read peladas and championships

One projection serves the group's, a pelada's, a championship's and a player's numbers, so they agree. Its unit is an **occasion**: a pelada, or a championship's games on one calendar day. Only games whose goals count are read. Tallies, presence, polls and "winner stays" are pelada-only. Group insights read finished peladas only, so a board tap recomputes nothing. A person sees only their own numbers across groups.

### Minutes played

Only where both a real start and end were seen; each player of a timed match gets its whole length, and rates divide by timed games only. The set match length is never read as a duration.

Rejected: the planned length for untimed matches (a guess shown as a fact); minutes from substitution minutes.

### The logging review

`logging-review.ts` projects, for organizers, what to complete or check in a pelada's or championship's log, with a 0-100 score. It judges against the level the log already reached ("Detail is derived, never chosen"): a detail nobody started is only a suggestion, a detail logged in some matches and not others is a gap, a contradiction is an error. Logging more never lowers the score.

Rejected: a stored completeness flag; a per-group logging mode to judge against.

### The best of the session

- Best player is a **ranked ballot** (the whole ranking; empty takes it back); best goal is one choice per voter.
- Organizers and anyone at the session vote once it finishes; only those there are ranked; nobody ranks themselves.
- **Two voices** (`bestOf`): points by place; organizers' ballots averaged into one voice, the players' share growing with their ballots, never past 80%. A shared first crowns nobody. Ballots are never shown.
- **A day's polls close 48 hours after the later of the day's end and its finish**, so a day finished late still gets its 48 hours; an organizer may close earlier, and nothing reopens a poll.
- **The close is written, not derived**, so every device learns it. A late vote is refused before the close is written. The server writes due closes in the request path, only for the reader's groups, idempotently (`apps/api/src/polls.ts`): Vercel runs no worker.

Rejected: Borda over the whole roster; the organizer's ranking as decisive or as display only.

## 19. Live editing: realtime, ways back and toasts

Everything is assumed live: several organizers may manage the same session. **Management edits have no Save button, draft or leave-blocker.** Forms that create something still submit. Three exceptions: a player table's attribute edits, saved together (section 18, "Attribute snapshots"); a pelada's settings sheet (section 18, "One settings sheet for a pelada"); and an about text (section 23), a draft ended by "Salvar" or "Descartar", where leaving with changes asks first: a write-up is composed, not tweaked, and half a paragraph must not reach everyone.

### Writing and reading together

- **One ordered write queue per client** (`send`, `sendWaiting`): commands reach the API in the order they were made. A command unanswered for 20 seconds fails as a lost connection.
- **A read never erases a tap**: optimistic rows live over the confirmed rows until the API answers (section 9).
- **Signals carry no data**; the client gathers those arriving together and reads once. A tab does not hear its own.
- **Contended edits are compare-and-set** (section 5): the second edit of the same thing is refused and reads the truth back.
- **A suggestion is not data**: it is stored by its first use or change.

### Ways back, without a history

There is no undo history.

- **The way back is the opposite action, in sight**: finishing a day and reopening it, calling it off and putting it back.
- **What cannot be put back by hand asks first** (section 8, "Deleting").
- **Money and trust have no way back but a new statement**: a reversal, a void ruling, a withdrawn review.

Four places keep a way back of their own, because one unasked tap loses real work: the live board's "Desfazer" (voids the last line, whoever wrote it); the shoot-out's undo and kick removal; "Voltar ao jogo" under a pelada's last result while the day is live; and the "Desfazer" toast after a one-tap removal (a match line, a team, a team draft, a media item), whose action is one ordinary command. A new command that removes something at once either asks first or passes a `removed` label.

### Toasts

One toast at a time (`@/lib/data/toast-store`), whose code loads once the page is idle. Two kinds only: **failure** and **removed** (with "Desfazer"). **No success toast**: a write that worked shows in the screen. A toast sits at the top of whatever the person is working in, never over the bottom nav, a footer or the main action: the `ToastAnchor` mounted last wins.

Rejected: last write wins for teams (silent loss); CRDTs (heavy for a handful of organizers, and teams have rules); snapshot-based undo (erases other people's work); an undo and redo history per tab (noise on every screen, promised more than a tab's memory can keep).

## 20. The caixa: parties, expenses and splits

The caixa is track-only, after Splitwise's model: what was spent, who paid it, who shares it. No money moves through the app (section 16).

### Parties and entries

- Money moves between **parties**: players and the group's **pot**. Every entry is postings that add up to zero, so positions always balance.
- Entries are append-only: a **charge** (a player owes the pot), an **expense** (one party paid, shares say who carries it), a **payment** (between parties), the **opening** (the pot's cash when the group began here, nobody's debt) and a **reversal** (takes an entry out, which stays in the log).
- An expense's split is **resolved by the server** (`resolveSplit`, which the form previews with); shares are centavos and always add up, leftovers to the parties listed first.
- **Editing an expense or a payment** appends a new one that replaces it; a replaced or reversed version cannot be edited. A fee's payment is not edited but reversed.
- **One opening stands at a time**: it adds to the pot's cash only, belongs to the whole caixa, is set by who manages the caixa and seen by whoever sees the pot's cash. Debts from before the app are ordinary charges.
- **Who outside the group was paid** is a name on an expense, never a party; the form suggests only names from expenses the recorder sees.
- An entry may carry a note and up to six attachments, and name its session or championship. A **rateio** is a name and its members; its entries involve only them and the pot.
- **Paid or not, no method assumed**: a fee is paid by a payment from the player to the pot naming it.
- Monthly fees are keyed by month, so charging twice is harmless; drop-in fees and the court split charge those present (confirmed within the capacity, not marked absent), never the waiting list.
- **A pelada's court price** is a planned line outside every total until the day: finishing the day records it as the court split, unless one stands, nobody came or the actor may not edit the caixa. Once it stands, a different amount is a reversal.
- Balances, the pot's cash, debts and the fewest payments to settle are projections. Money is confirmed first, never optimistic.

### Paid, said and confirmed

- **The caixa holds only money someone who manages it saw arrive.** A player who paid says so ("Paguei"): a payment claim (`payment-claim.ts`), never a ledger entry. Only an organizer confirms or refuses it; confirming writes the payment an organizer would have recorded by hand, under the same checks. Permanent, and the same for Pix and cash.
- **A claim moves once**: pending, then confirmed, refused (maybe with a reason) or withdrawn by its payer, keeping who decided and when. Until confirmed it moves no balance and is shown beside it. One pending claim per fee; a refused fee may be claimed again.
- **Who**: anyone in the group (a guest too) claims for themself, to the pot only; read by the payer and who manages the caixa. Organizers learn of claims inside the app.
- **A provider confirms the same record.** Identity verification and automatic Pix confirmation stay out of production until each has a real provider; until then the API refuses a verification and a payer's own word recorded as money (`simulated`). A Pix provider's confirmation will move the same claim and write the same payment, changing only who decided.

### Who may do and see what

A group's caixa settings, live:

- **Recording**: organizers (default) or members. A member records only an expense they paid (never involving the pot) or a payment they made to another player, and corrects only their own; charges are the organizers'.
- **Visibility**: own, spending (default: own entries plus what the pot spent) or everything. Organizers see everything; guests their own position. The API applies it (section 10).
- A pelada's, championship's and player's pages show the same caixa narrowed to them.

Rejected: several payers per expense; editing rows in place; a stored balance; a server-side simplified debt graph.

### Members and how they pay

- **Every way into a group makes a member**, unless the organizer chose another role; a guest is only someone an organizer marked as one. Exceptions: a group's creator is its admin; someone accepted from a call into a group's championship is its guest.
- **Nobody pays by default**: billing starts unset, so no monthly or drop-in fee reaches it and no label shows. Read and write it only through `billingOf` and `storedBilling` (`group.ts`).
- **The court split** (`court-split.ts`, one expense paid by the pot): everyone present counts for an equal part; monthly members and a hired keeper are left out and their parts go to the pot; everyone else present (unset billing or no member included) pays theirs. With nobody to charge, the pot carries it all. The wrap step says who is left out and why.

Rejected: converting the guests imported from the old app; dividing the whole court among those who pay per day (more monthly members would charge them more, and the monthly fee would cover none of it).

## 21. The group page and shared venues

### One place for the group itself

`/app/grupo/$groupId/sobre` is the group's page, for its people and outsiders; `/app/grupo/$groupId` is the home, for its people only. Its settings show each block to who holds that block's permission. The person's place is `/app/voce`, across groups; `/app` opens the group last opened (a browser preference), and the address always says which group is shown.

### A group's clock

**A group keeps its days in its own time zone** (`groupTimeZone`, default Sao Paulo), never the browser's: caixa dates, schedules, typed times, calendars, statistics periods and the times shown (`PageClock`). Changing it keeps a scheduled day at its wall-clock time; what is begun or past keeps its instant.

**A championship is on its own clock** (`competitionTimeZone`), starting as its group's, so what a rule refuses is what the screen shows. Its caixa card stays on the group's clock.

**A page across groups shows each item on its own clock** (`ItemClock`, `DayClock`), never one clock for the page; the zone is named only when it reads other than the device's. Order stays by instant.

A booking stays on its venue's clock: changing a group's time zone never moves it.

### Hub bars

On a phone a pelada's or championship's areas replace the app's bottom bar; a match draws no bar. From a tablet up they are chips in the hub header.

### Jogadores

One destination for the people and their numbers in three scopes (group, pelada, championship), sharing tabs, components and search in `routes/app/-shared/players/`. Afinidade only for `ties.view`.

### Usual days

A group has at least one usual day; the first is the main one. Scheduling starts from the usual day that comes round first and copies its court, length and team size; each pelada may differ after.

### The group's pelada link

`/app/grupo/$groupId/pelada` is one address for good, the link an organizer pins in the group's chat. It stores nothing and opens the day the group's home leads with: the one being played, else the next, else the latest played; with no day yet, the group's peladas. One per group, whatever its usual days, since a day does not record its usual day. Signed out it goes through sign-in and back. Someone outside the group sees what any of the group's addresses shows them: not found, or, holding the group's face (a goalkeeper hired from outside), the way to the group's page. It previews as a pelada, never naming the group.

### How a group plays: the court says

- **A group has no format.** Format and players a side are facts of a **court**; a usual day may play it with another number a side, never another format. One reader, `play.ts`; when no court is found, society, seven a side.
- A session keeps its players per team and reads its format from the court; a championship keeps what it was created with.

Rejected: a group format overriding the court's (two places for one fact); a format on the session (a stale copy).

### Venues are shared, so edits are accountable

- A venue (a *local* in the UI; addresses stay `/app/campo/...`) has courts, address, location, time zone, opening hours (empty is "not known", never "closed"), amenities, contact and a claim by a club.
- **Who edits** (`mayEditVenue`): once claimed, its club's managers (section 25); until then whoever added it and an admin of any group with a usual day there. Anyone signed in may create one. Every edit is logged and shown on the venue page. A venue keeps at least one court.
- The venue never shows a group's members or money.

Rejected: a group-owned copy of each venue (the club side needs one page per place); open editing by anyone; a field-by-field revision history.

### Where a venue is: the geocoder

Only `apps/web/src/lib/geocode.ts` geocodes, on public Nominatim under its usage policy: one request a second at most, cached, no search while typing, attribution shown, Brazil only, only the typed address or the pin sent. It fails quietly; the pin can always be set by hand.

## 22. Hiring a goalkeeper and public contact

### The offer is a call

- A goalkeeper offer is a call for a session, with an optional pay; keepers apply and the organizer decides, or the group invites first.
- **One counter-offer, fixed once sent**; the decision carries the price the organizer saw and is refused if it changed.
- **A booked place is outside the waiting line** (section 18, "Presence and answers"); withdrawing reopens the call.
- **Money stays a separate, confirmed act**: the organizer records the pay as an expense of the pot. The keeper sees only the agreed amount.
- An outsider's policy is judged on the network card (section 10). Minors cannot post availability, apply across groups or be invited.

### Contact

A player's WhatsApp, phone and Instagram, each with its audience (nobody, groups, network), set only by the player; none for a minor. Read scoping: section 10.

## 23. Match lines and the app's Markdown

### Own goals, card colours and moments

- **An own goal is an event of its own**, on the team of whoever put it in; it counts for the other side through `scoreOf` and is never credited to anyone. Every command that writes one says it so, `recordMatch` too: its goals are the log's lines (`RecordedGoal`).
- **Cards** are yellow, red, or a group's own colours; discipline and tiebreakers count only yellow and red.
- **A moment tells without counting**: up to six players, who count as having been on the pitch, and nothing feeds a score, ranking or rating.
- **Editing any line is one command**: a void and the whole new version. Every line is optimistic (section 9).

Rejected: own goal as a flagged goal; one event type per moment kind; card colours as free text.

### Markdown

- **What is stored is the Markdown source** (`markdown.ts`), never HTML; the server checks only its length.
- **Reduced syntax**: paragraphs, two heading levels (never page headings), emphasis, links, lists, quotes, dividers, inline code. Images, tables and code blocks show as text; raw HTML never.
- **One renderer**, `MarkdownText` (`components/ui/markdown.tsx`), builds React elements from an allow-list, links only `http`, `https`, `mailto`, so nothing is sanitised after the fact. Every client renders the same allow-list.
- **Two editors, one syntax**: about texts in a Tiptap editor (`-shared/about/description-editor.tsx`), lines and media in `MarkdownEditor`.
- **Media are never in the text**: media point at lines (section 24).

Rejected: storing HTML; a sanitiser (`marked` plus DOMPurify) instead of never producing HTML; images in the text.

## 24. Photos and videos

### Three things, kept apart

- A **media file** is bytes, owned by a group or a venue. Photos are shrunk on the device; videos are kept as shot, within caps.
- A **media item** is what people see: context, title, description, the match and lines it shows, who is in it. Taking it down keeps it, so "Desfazer" restores it.
- A **note** is a pin (fractions of the picture, a span on a video) with text, a row of its own so annotators never overwrite each other.

### The media points at the match, never the other way

A media item names the match, optionally a minute someone said, and the lines it shows; the match log is untouched. Nothing is read from the file's metadata.

### Who and what

The group's people add media and notes; admins edit and take down anyone's; otherwise only the author. **Minors are never tagged** (`mayBeTagged`). Every write is confirmed first.

Rejected: media as attachments on match events (only organizers write the log, and one video covers several lines); notes inside the media row; positions in pixels; the minute from the file's time.

## 25. The venue as an app of its own: agenda, bookings, prices and people

For later; bookings stay closed in production until their area is opened (`docs/operations.md`). The design in force:

- No venue area's address ends in `/campo` or `/placar` (the shell's immersive session screens).
- **Managers are the club**: a club has at least one manager, each an account; staff are not accounts. `managesVenue` and `mayEditVenue` are the rules.
- **A price is a projection** of the venue's hourly price list (`priceOf`); any minute no line covers makes it `null`: to be agreed, never guessed or zero.

### Bookings

- A booking holds one court for a span while requested or confirmed, carries the price the list gave, and moves no money. Every booking command is confirmed first.
- **The booking points at the pelada, never the other way.** A pelada moved outside its booking is flagged, never silently changed; cancelling a pelada frees its court.
- A request (one span or a weekly series, all or none) is refused on a clash. **At a claimed venue it waits for a manager**; otherwise it stands at once. Who sees what: section 10.

### The agenda

`occupancyOf` is the one projection of what takes the courts (bookings and unbooked peladas and games), in the venue's time zone. The venue's own media show no match and name no person.

### The map

From the geocoder or set by hand; MapLibre on OpenFreeMap's public tiles, no key, loaded only when a map is shown.

Rejected: a manager list on the venue beside the club; a booking's end on the pelada; moving a booking with its pelada; Google Maps for the map.

## 26. Player reviews

### A review replaces the peer star

A review is one person's view of a player in a group: a required **main score** (0 to 100), optional attributes and optionally what it is about, stamped by the server. **Rows are kept**: only each reviewer's latest counts; a withdrawn one counts nowhere.

Rejected: replacing in place (no trend, no history); counting one row per reviewer and pelada.

### What a review is about

A pelada, a match, a championship or a day; none is an overall impression. It says where an opinion came from and never makes it count twice (`aboutFacts`).

### What they feed

**The Nota, not the attributes**: one voice per reviewer, extremes dropped, weighing more with more reviewers up to a cap. Reviews never write attributes.

### Who reviews whom

`reviewRefusal`, for screens and API: never oneself; both in the group; **organizers** review anyone; **members and guests** only someone they were at a finished pelada with, or took part in what the review is about with. **A minor is reviewed by organizers only.**

### Who reads what

`reviewAccess`:

| Viewer | Reads |
| --- | --- |
| Organizers (`reviews.view`) | Every current review with author, date, subject and attributes; the whole trend; outliers marked |
| Anyone else in the group, the player included | From **three** reviewers: the consensus, the count, the attributes' consensus and the trend; before that only the count. Never who, never when, never a point of the trend from fewer than three |
| The reviewer | Their own reviews of the player |
| Outside the group | Nothing |
| Anyone but organizers, about a minor | Nothing |

Anonymous to players, accountable to organizers; the form says so before anything is sent.

### Anti-abuse

The rules above are the defence.

### Trust: confirmed, not undone

Reviewing and withdrawing are confirmed first, never optimistic: others read them and the Nota moves with them. The way back is withdrawing, after a short question. Base register everywhere.

## 27. The retrospective

One player's year in one group, told as a story: `/app/grupo/$groupId/retrospectiva?jogador=&ano=` (by default the viewer and their newest year). One idea per screen, in the celebration register.

- **Nothing is stored.** `retrospectiveOf` projects the year from the statistics' own answers; who reads the group's statistics reads this, an outsider nothing.
- **Places come from the Rankings tab's lists**, so the two never disagree, and are told only when they say something.
- **A chapter with no data is left out**, never shown as zeros; an empty year says so and offers the player's other years.
- **Never in it**: money, trust, ties, reviews, or a photo the app would not show (`shownPhoto`, the share card too).
- **It costs the other pages nothing**: a lazy route with its own messages and CSS.
- **Motion is the scroll's** (CSS scroll snap and view timelines), off with reduced motion; keys, buttons and the chapter list move by chapter, and a status line says which.
- It owns the whole screen (`isImmersive` in `routes/app/route.tsx`): no other address may end in `/retrospectiva`.
