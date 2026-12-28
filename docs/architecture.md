# Architecture record

The technical source of truth: the rules in force, each with its reason. On a technical matter it wins over the product spec and over a design in `docs/design/`. Section numbers and headings are cited from code: keep them stable (a missing number was a section removed). Items marked **Unverified** were not confirmed against a primary source.

The contract is `packages/domain/src/contract.ts`; this file names commands only to explain rules. Open items: [roadmap.md](roadmap.md); agent rules: `AGENTS.md`; the backend: [backend.md](backend.md); running it: [operations.md](operations.md).

## 1. Guiding principles

- Build the architecture the product needs at scale from the first commit, in its final form, with no temporary measures. Sequencing is negotiable; quality is not.
- Build the right model even when it means redoing what exists; build nothing whose value to someone using the app is unclear.
- One TypeScript domain (`@repo/domain`) owns every rule. UIs, AI and sync all produce the same typed commands.
- Plain Postgres is the contract with the storage vendor. Every vendor sits behind an adapter.
- The API is the only door to data.
- The product name lives in one config value (`app.name` in `@repo/i18n`). Packages and identifiers are neutral (`@repo/*`).

## 2. Build order

1. Web UI against a mocked backend. Done.
2. The backend, built from the contract, `@repo/domain` and this file. In production.
3. Native (Expo), a screen-by-screen port, after a throwaway spike on a low-end Android phone (the session-day board, offline logging, push-to-talk).

## 3. Repository

pnpm workspaces and Turborepo, scope `@repo/*`.

```
apps/web             TanStack Start: the pages; its server only renders and passes /api on
apps/api             Hono: every server path, the store, sign-in, agents, migrations
packages/domain      Zod schemas, the contract, commands, events, policies, pure logic
packages/rules       the command handlers and the API's rules over a store, which the API and the mock both run
packages/mocks       mock server (MSW), seed scenarios, provider simulators
packages/api-client  typed client and OpenAPI document, generated from the contract
packages/i18n        ICU messages, typed ids
packages/design-tokens
packages/config      shared TypeScript and lint settings
```

- `@repo/domain` is pure: no framework, database, network or Node imports, no DOM or Node globals. Lint and type-check enforce it.
- `@repo/rules` holds what the API runs over its store and the mock runs too, so the two cannot drift. Pure like the domain; it never imports `@repo/mocks`. Lint enforces both. The command handlers live there since C22.8 step 8; the API runs no code from `@repo/mocks` but the admin seed (`SEED_ALLOWED` only).
- Sport-free modules (identity, groups, trust, payments, notifications, venues) should import nothing soccer-specific, so they can be extracted later. Not enforced.
- Gameplay is soccer-native: hardcoded soccer types (goal, card, goalkeeper), formats as data.
- Web and native share logic, not components.
- `apps/web` and `apps/api` import nothing from each other (lint enforces it); the web server reaches the API only over HTTP. What both agree on beside the contract (cookie and header names) is `@repo/domain/wire`.

## 4. Backend shape

- **A standalone API service**: a modular monolith (hard module boundaries, modules talk through public interfaces and domain events), an API process and, later, a worker.
- **Framework: Hono.** The domain stays framework-free.
- **Contract: OpenAPI generated from the Zod schemas** in `@repo/domain`.
- **A transactional outbox** for domain events comes with the worker.

Why: entry policies, the ledger and roster changes need single-transaction consistency; a stateless API scales horizontally; boundaries plus the outbox let a module become a service later.

Rejected: an API inside the web app or as TanStack Start server functions; microservices; a function per route; NestJS; tRPC or Hono RPC as the contract; GraphQL.

## 5. Writes, events and history

- **Every write is a named command** in `contract.ts`: Zod-validated input, a permission check, idempotent on the caller-generated command id. UI, AI and offline sync send the same commands. An answer names the subjects and versions it wrote (section 9).
  - **Who may send each command** is written once, beside the contract (`commandPermissions`); handlers enforce it through `allow`, which fails loudly on an action the entry does not name.
  - **What each command reads** is declared beside it (`commandScopes`), from the input alone. The scope guard (`@repo/rules` `guardStore`) watches every command against it: the API logs a read outside (`scope.outside`); the scoped runner, behind `SCOPED_WRITES` (off by default), refuses one loudly (C22.8). A handler never scans the whole store: it asks a probe (`Probes`) or a named fact (`Facts`), computed with the same `@repo/domain` function.
  - **Ids are generated by the caller**, so a retry repeats the same request and offline work has its final ids. Entity ids are UUID v7 from one generator (`timeOrderedId`); command ids, request ids and epochs are random UUIDs; invite codes have their own random generator, and a clashing code is redrawn by the API from spares the caller sends. Id order is a tie-break and index locality, never the order between devices.
  - **A new row's id must be free**: a handler storing a row under a sent id refuses with `conflict` if the table has it, except where a command keeps a row by another key (an attendance, a vouch, a day's poll or court split). Only the same actor's repeat of a command id is a resend. A file's id is one id across attachments, photos and media.
  - **The actor is never in the input**: it comes from the authenticated request. Three commands may be sent without one, for a guest who came by an invite link: `joinByInvite`, `answerSession`, `claimProfile`.
  - **New commands follow one verb table, one command per fact**: `set` replaces a value (compare-and-set when contended), `edit` changes only the fields sent, `change` is a list of before and after, `record` appends to a log. A pelada's settings are one compare-and-set `set` each (team size, match length, capacity, its own rotation, timing, where it is played; C30.9). The multi-field forms that came before are gone.
  - **A change to a shared, contended thing is compare-and-set**: the input carries what the caller saw (`before`) and the server refuses if it no longer holds (teams, the next-match plan, a game's plan, dates, places, times).
  - **A conflict says why** (C30.8): beside its code and English message, a refusal carries a typed reason from a closed vocabulary (`refusal-reason.ts`), with what it is about as its one parameter. Every conflict names one: `refuse` does not compile a conflict without it. The reason's kind answers whether reloading helps: `stale` (what the person saw is out of date: changed, decided, removed, already sent, or a state someone else reached, such as closed, full or over) reloads; `refused` (a rule says no, and no named answer or history page on the sending screen can be out of date) skips asking the named answers and history pages again; the held subjects are read again after any failure, and an optimistic command's refusal re-reads its subject (section 9). A reason this build does not know is shown by its kind. When unsure a reason is `stale`. On the wire the reason is optional and read as plain strings, so a newer reason never makes an older build fail the refusal; a conflict with no reason reloads, as before. The English message stays for logs and agents.
- **Append-only where history matters**, projections for everything read from it:
  - **The match log** (`matchEvents`): each event carries the client's time (`at`), a per-match `seq`, who recorded it, its `source` and its `status` (`official`, `pending`, `rejected`); projections read official events only. An edit is a void plus a new version (`amendEvent`). Scores, statistics, standings and who was on the pitch are projections.
  - **The session tally**: a day's goals logged without matches; the latest stands (section 18).
  - **The ledger**: entries whose postings sum to zero, corrected by appended reversals and replacements (section 20).
  - **Attribute edits**, **rulings** and **a championship's history** are append-only too.
  - **Everything else** is a row updated in place, with an audit log for sensitive changes such as policy overrides. Deleting is a tombstone (section 8, "Deleting").
- Money is integer centavos (`Centavos`). Timestamps are UTC instants except a deliberate `LocalDateTime` (championship dates, section 11).

Why append-only for matches and money: offline merges lose nothing, claims and disputes are a natural sequence, changes feeding public ratings are accountable, statistics can be recomputed when formulas change.

Rejected: full event sourcing for every aggregate; plain CRUD with an audit table.

## 6. Identity and authentication

The model, with its journeys: [design/person-player.md](design/person-player.md).

- **A Person is who someone is**: the same in every group, made and edited only by the person. Only an account has a Person.
- **A Player is how one group sees and records someone**: made by an organizer, edited only by the group, belonging to one group for good and anchoring its history, so never deleted. A member (with a role), a visitor (named in the group's rows without being a member, such as a hired keeper) or someone who left; someone who comes back is the same Player. At most one Player per group and Person. A guest is a Player linked to no Person. Every championship belongs to a group.
- **A link takes both sides**: the group offers, the person accepts having seen only a summary the API serves. The person may end it at any time, an organizer only within 30 days. Every link, undoing and join is a line in the Player's log (`playerLinks`), never edited. An account meets a Player by a claim link, an invitation or by making one, never by matching an email.
- **Who someone is** (names, face, birth, body, contact) is the Person's alone while linked; how someone plays and what the group calls them a group may override. Every Player keeps a name of its own, so an unlink or an account deletion never leaves it blank.
- **Inside a group's rows** a person is named by their Player; outside any group, by their Person. The actor is the Person, acting in a group through its Player there. Cross-group reads (the career, the network card, Descobrir, the person code, a hired keeper) go by the Person and follow the current link, never a past one.
- **A group's assessments never rise to the Person.** Opinions (attributes, playstyles, reviews, ratings, ties) and money never leave the group. A vouch is a statement for the network: in favour only, shown with who made it.
- **A guest is never shared between groups**; an organizer of both may start a Player from the other group's, copying what they choose (never history or money), warned before ratings are copied.
- **Two Players of one person in one group are joined** (`mergePlayers`), the person confirming when linked: the one write allowed to rewrite who append-only rows name, never what happened; nothing reads through an alias.
- **Deleting an account** erases the Person and ends its links; each group keeps its Player under the name it recorded, with history and money ([design/notes/erasure.md](design/notes/erasure.md)).
- **Age.** Any age may use the app, and the app treats nobody as a minor until the legal consultation (ECA Digital, Lei 15.211/2025; LGPD art. 14) sets a rule. One question decides it, `isMinorOn(player, at)`, and every rule that protects a minor asks it, so those rules stay written (sections 7, 10, 18, 22, 24, 26). Sign-up asks and keeps a birth date.
- **The first click on an invite link is tiered.** By default name only: `joinByInvite` makes a guest Player, or, signed in, their own Player in that group. An account only when something needs it: the entry policy, claiming on another device, money, admin rights.
- **Entry policy and invite are separate records.** A policy (`EntryRule`, a rule tree evaluated by `evaluateEntry`) is set per context; each invite link carries its own requirements and bypasses the policy. The policy binds by standing (`ruleForStanding`): trust rules apply to guests and outsiders, regular members answer only to the debt rule, admins are never gated. An admin confirming someone the policy would refuse is an override, appended to `overrides`, read only by `policy.edit`.
- **Auth: Better Auth, self-hosted inside the API**, tables in our Postgres. It only proves who signed in; guests, minors and guardians are domain logic. Ways in: an email link and Google, extensible to any OpenID Connect provider; no phone code (`docs/backend.md`, "Sign-in").

Rejected: OTP before confirming; Neon Auth (phone OTP signs in existing users only, beta); Clerk, WorkOS, Auth0; merging two profiles (replaced by linking).

### One person, many groups

- **Who an organizer can find** (`reachOf`): by name, only adults they already share a group with; anyone else only by the person's own code (`Person.code`), which the API mints on request. An unknown, replaced or own code, and one whose holder may not be found, all get the same empty answer. A minor is never found. Code lookups have their own budget per account and group.
- **Before the person joins**, the organizer sees a `PersonCard` only: names, shown photo, whether there is an account, groups in common.
- **Someone with an account is asked** (`inviteToGroup`) and joins only on accepting, since joining opens their contact, birth date and reviews to the group. An invitation skips the entry policy. One waits at a time per person and group; after a refusal the group may not ask again for 30 days. An organizer may withdraw it.
- **Someone removed keeps their Player**, standing `left`, with `leftAt`; `restoreMember` puts it back.

Rejected: adding an account holder without asking; inviting by a code without showing who holds it; codes chosen on the device (easy ones get squatted); searching everyone by name; finding people by phone number (confirms an account to a stranger); a pending status on a membership (every reader would have to skip it).

## 7. Authorization

- **Roles and actions** are one pure table in `@repo/domain` (`permissions.ts`): `can(standing, action)`. Rules needing more than a role are pure functions beside the data they judge (`mayEditVenue`, `mayEditPlayer`, `reviewRefusal`, `reachOf`, ...). The API and the UIs call the same functions; the API enforces, the UI only hides or disables.
- Every command checks a permission (section 5). Every read answers the four read rules (section 10, "Who reads what"), deny by default, on every request.
- Entry policies are data (section 6). Overrides are logged.
- Minors: never found by search, never photographed, contact never stored, reviewed and tagged only as the rules say. Who is one is `isMinorOn` alone (section 6, "Age").

Rejected: CASL; an external authorization service (OpenFGA, Cerbos), kept as a later option behind the same functions.

## 8. Data

- **Database: Neon Postgres in AWS sa-east-1.** RDS or Aurora stays a valid later destination. Clients never hold a database credential; no row-level-security reads from clients.
- **Storage**: a table per resource with foreign keys, append-only histories and per-group locks (`docs/backend.md`, "Typed store"). No business logic in vendor-specific features.
- **ORM: Drizzle**, generated SQL migrations checked in (`docs/backend.md`, "Migrations and rollback").
- **Public links** (invites, public pages) use separate short random codes that can be revoked and expire.
- **Files** behind an adapter: AWS S3 in sa-east-1, uploaded by the browser with a signed URL and confirmed by the API before a row points at them; bytes in Postgres where S3 is not configured (`docs/backend.md`, "Files"). A command never carries bytes. Three stores with their own scoping: `attachments` (caixa receipts), `photos` (section 18) and `mediaFiles` (section 24).
- **The data model comes from the domain schemas and the contract**, not from the mock store.
- **Erasure** (LGPD) anonymises a person; append-only tables are never deleted from ([design/notes/erasure.md](design/notes/erasure.md)).

Rejected: Supabase (the API-only door removes the value of its bundle); Firebase SQL Connect; PlanetScale Postgres while PostGIS is unavailable there.

**Unverified**: PostGIS and logical replication on Neon.

### Deleting

Everything an organizer makes can be deleted; nothing is erased.

- **A deletion is a tombstone**: the row stays with who deleted it and when. Reads skip it and everything that belongs to it (a pelada its matches, teams, answers, poll and media; a championship its games and rulings; a group every row of the group, its caixa included; a venue its media and change log). A command naming something deleted is refused as not found.
- **Restoring is the operator's, on request** (`operatorCommands`, `backend.mjs restore`): a deletion is confirmed before it is made (section 19), so the app offers no restore; those restores are out of the public contract. The ones the app calls (a match, a media item, a team draft) stay public.
- **Append-only logs are untouched**: hidden with what they belong to.
- **A match is deleted by `discardMatch`**: status `discarded`, counted nowhere. A championship game keeps its place in the schedule, so a format change can bring it back.
- **Money is never deleted.** A pelada or championship whose caixa entries still count cannot be deleted until they are reversed. A whole group is the exception: its caixa leaves sight with it, untouched, and comes back on restore.
- **Courts held are given back** when a pelada, championship or group is deleted. Restoring does not take them again.
- A member is removed (`removeMember`), not deleted. A venue is deleted only when nothing in sight uses it. An invite link is revoked. Series divisions and pools are not deleted.

## 9. Client data, real-time and offline

The design and its reasons: [design/data-loading.md](design/data-loading.md); the offline day: [design/offline-day.md](design/offline-day.md).

- **TanStack DB collections**, one per resource, behind `@/lib/data`. Components read with live queries and never write to a collection directly.
- **Rows are read by subject, not by resource.** A subject is what a screen opens: the reader's own rows (`me`), a group's core, one day, one championship, a group's history (paged). The row's stored scope decides who may read, which lock a write takes and who hears of it; the subject only says which rows travel together.
- **Three ways to read, and no other**: a subject's snapshot (whole, or what changed since a version); a page of history (a cursor on the row's date, id as tie-break); a named query (`queries.ts`) for anything computed over history or crossing groups. Nothing reads a whole list.
- **Where projections run**: in the browser, from a subject's rows, everything of an opened day and championship; in the API, as named queries with the same `@repo/domain` functions, whatever reads history or crosses groups (records, statistics, balances, review summaries, a career). No stored projection tables.
- **Every subject has a version**: the latest sequence number of a write that touched it, returned by every read and carried by every signal. The browser revalidates with an `ETag`; a change in what the reader may see comes as an `access` digest and the subject is read whole again; every answer carries the store's `epoch`, and after a restore a device reads its subjects whole again.
- **Writes commit in sequence order**: the store takes the number inside the write's transaction, so writes run one at a time. Reopened by name when a write waits more than 50 ms for its number, then replaced by a sequence per stored scope.
- **Two write styles** (the one list of what is optimistic):
  - **Confirmed first** (the default): wait for the API. Money, trust, rulings, anything public or with server-side consequences. A confirmed command (`send`) waits for the taps made before it; with no connection it fails at once instead of waiting in silence.
  - **Optimistic** (`sendWaiting`): the rows live in a layer over the confirmed rows, a re-read never erases them and a refusal removes exactly them, with one toast saying how many actions were not saved. One ordered, durable outbox per device sends them. Only: match events, presence and answers (`markPresence`; `answerSession` by an organizer, or a player's own that the entry policy does not weigh), who is signed up for a championship (`changeCompetitionPlayers`), team management (`changeTeams`, `planNextMatch`, team drafts), live attribute edits, and a pelada's game starting, ending and going on again (`startSessionMatch`, `finishMatch`, `reopenMatch`). Everything else is confirmed, including a championship game's start and end (its end writes history and may draw the next round), a championship's teams, a player's own "in" under an entry rule, a guest answering from a link (no outbox) and giving up a booked place. For events, presence and a pelada game's start and end, the row the client writes is exactly the row the server stores. A start refused on replay is undone with what was logged in it, kept on the device and listed as not accepted, never lost in silence. An optimistic command never refetches on success: several are in flight at once, and one answer would erase the others' rows.
- **Real-time is signals only**: a subject, its version and the page that wrote, never data. The API publishes after commit through AWS AppSync Events (Sao Paulo) behind the `signals` port (`docs/backend.md`, "Signals"): one channel per group, per person, and per day for whoever reads a day without its group. The browser then asks what changed since its version; a reconnect or a returning tab asks the same. Polling `/api/v1/changes` is the fallback; a page left untouched asks only every 13 minutes, so the database can sleep, unless it shows a day or championship being played.
- **Kept on the device**: the reader's subjects and last named answers, per account, caught up by version, so the app opens on its last data at once; signing out or losing a membership removes them. Nothing is kept that the reader could not already see; not encrypted in the browser.
- **The match day works offline, through the API alone.** An opened day is held whole on the device until finished; the outbox sends the same commands when it can; the UI is the same online and offline, with a queue indicator. A service worker (`/sw.js`, scope `/app`, production builds only) keeps the app's shell and an opened day's screens; it never keeps anything under `/api/` but a photo by id. A new release is taken only at an open with nothing waiting and no held day live, never under a screen in use (`docs/operations.md`, "The offline worker"). No sync engine: versions, the "since" read and idempotent commands are the sync. **PowerSync** is the named fallback if the proof on phones fails (it needs logical replication on Neon, which cannot be turned off again).

Rejected: an own Server-Sent Events endpoint; a sync engine for all data; ElectricSQL and Zero for the session day (no offline writes in Zero; ElectricSQL's cloud is winding down); Neon Realtime for now (beta, not in South America, irreversible logical replication); Pusher (a call per channel for tokens); an online-only board; stored projection tables (reopened only for a named query whose cold answer passes 300 ms at real volume); named queries as the only read; one list request per resource of a subject.

## 10. The mock phase

The prototype (`pnpm dev`, the default build) runs the whole app on a mock backend: Mock Service Worker handlers in `@repo/mocks` answer the contract through the command handlers of `@repo/rules`, with delays, errors and permission denials. The contract and domain logic are exact (the API runs the same handlers over its store); mock storage, auth and sync internals are deliberately crude and not a reference.

- **One switch**, `VITE_PROTOTYPE` (on by default). Off: no mock starts, `/dev` answers 404, the app reads the real API with real sign-in. The app imports `@repo/mocks` by value only as `@repo/mocks/ids`, and `@repo/rules` not at all; the rest of both loads on demand in `@/lib/data/backend`.
- **A served answer is as fresh as the last time it was asked**; no screen works out a server change on the device. Signals shorten the wait.
- **A count says the whole, not what is drawn**: a paged list shows the true total, never the number of cards loaded.
- **Reads wait for their data**: every read hook in `@/lib/data` waits for the subjects it reads (`useReady(...subjects)`), or for its named answer or history page, so a screen suspends instead of reading "still loading" as "does not exist". A failed read shows a retry where it is read (`DataBoundary`).
- **Frames open at the press**: what a tap opens draws its frame at once (title, close button, actions) and waits inside under a skeleton shaped like the body; `Sheet`, `Drawer` and `SideView` carry their own `Suspense`.
- **Kept named answers** are stale on arrival and asked again at once; whether one may still be kept is the server's call (`confirmKept`), never the device's.
- **Signed-in routes render client-side**; public pages are server-rendered from the API's named queries (`api-link/ask.ts`).
- **Agents** act as the person through an MCP endpoint with OAuth and the same commands (`docs/backend.md`, "Agents"). A model only proposes or sends commands, validated like any other.
- **External providers are simulated in the prototype only** (`simulatedChecks`): a player confirming their own Pix, `verifyIdentity`, an invite's phone step. The real API refuses them with `simulated` (unless `SIMULATED_CHECKS=1`, never in production) and takes a signed-in account where an invite asks for a phone; an organizer records what reached the pot. Each provider gets its own port when it comes.
- **Unfinished areas follow the switch** (`@/lib/unfinished`): notification switches, identity verification and court bookings hide with `VITE_PROTOTYPE=0` (a `VITE_SHOW_*` reopens one for a preview), for every group. The API keeps the same areas closed (one variable per area, such as `OPEN_BOOKINGS`): their commands are refused with `unavailable`, except giving something up, so nothing stored is trapped. Where sign-in is real, the `phone` trust signal reads as a confirmed account.

### Who reads what

Four rules answer every read, in `@repo/domain` `read-rules.ts`, applied by the API to every list, subject, "since", history page, command answer and file (`@repo/rules` `list-as-read.ts` and `subjects.ts`, which the money and trust suite runs too) and by the named queries. Nothing is read that no rule allows; there is no second mode.

1. **A group's data is read only by its members**: its days, matches, money, media, calls and its record of each player. Some only by roles: ties by `ties.view`, drafts by who may make them, everyone's payment claims by the caixa's managers, invitations by the roster's managers.
2. **What is about you is yours**: your record in every group, your invitations, payment claims and posts, your games and events, a career in a group you left, a day played as a guest or hired keeper (the last two by query).
3. **What an organizer published is read by everyone**, signed out included: a published championship's page (one given an address; an open championship is published from the start) and the venue directory with its agenda. An unpublished championship's page opens to its group alone.
4. **A Person's minimal card** (names and shown photo) **is read by any signed-in person; the full profile only by members of a group in common.** Playing as a hired keeper or guest opens no profiles, either way.

A pelada's link opens its when and where to whoever holds it, signed out included, for the link's preview: its start, duration, venue and neighbourhood (`sessionPreview`; owner's decision, 2026-12-17). Nothing else of the day, and nothing of a day called off.

A day someone from outside was hired for is theirs (rule 2): its own rows (not its court cost) and its polls. An outfield hire always; a goalkeeper only when the group opens the day to hired keepers (`keeperView`, off by default), otherwise his job alone. Never its media or money, nor any other day of the group.

Whatever else applies, **a group's assessments and records never leave the group** (attributes, playstyles, standing, ratings, reviews, ties, money). Outside a group its rows read as its face (name and picture). A person's code and the day they come of age are theirs alone. There is no access list and no profile privacy setting. Postgres row security comes after beta.

### What the mock fakes

The sensitive cases of the four rules, which the API applies on every path:

- **The caixa**: rows by its visibility (section 20), one rule on every path (`ledgerSeenBy`): under the pot's spending, one's own entries, what the pot spent and the opening, never an expense between other players; a reversal travels with what it reverses. A receipt goes where its entry or claim goes and to its uploader; a refused download answers as a missing file, and a signed read from the file store is made only after that check.
- **Reviews**: section 26 (`readsReview`).
- **Invite links**: an invite's row only to `session.manage` (`readsInvites`); anyone else joins through the invite's own query.
- **Ballots**: a person sees their own; every reader sees the count computed on each read, never who voted for whom, organizers included (`pollAsRead`). Scores and each voice's part show only while no part is one person's ballot (`bestShown`, `oneVoiceShownBallots`); with exactly two organizers each can deduce the other's: accepted. The organizer voice is fixed when a vote closes (from `Group.organizers`, a server-only log), so a role change never recounts it.
- **Personal data** (`playerAsRead`, `personAsRead`): never a minor's; `adultFrom` and the person's code to the person only; birth year and month, height, weight and country to a group in common, the whole birth date to the person and to `roster.edit` on an unlinked Player.
- **Contact**: each channel only to its audience (`nobody`, `groups`, `network`) as `contactRelation` defines (shared groups, plus a group the player is booked for while that session is scheduled or live). A list cuts every channel to `groups`; the booked clause and `network` hold only where a query serves the contact (`keeperJob`, `contacts`). A contact phone is not a verified phone.
- **The network card** (`networkCardOf`, `readsNetworkCard`): to the player, a group in common, whoever runs calls of a group they answered, and whoever runs calls anywhere once they post that they are free; anyone else as for an unknown id. Never the rows behind it, another group's opinions or money, or anything about a minor.
- **"Free to play" posts**: only to organizers (`call.manage` somewhere); refused for minors.
- **An open call** (`readsCall`): to its group, whoever it names and whoever the feed offers it; anyone else as for an unknown id.
- **Usual days and unpublished championships** show on the venue agenda only to the group's members and the venue's managers.
- **Finding people**: on the server, rate-limited, one answer for "does not exist" and "may not be reached", `PersonCard`s only.
- **Media**: a pelada's to its group alone, never to someone hired for the day; a championship's to its group and its teams' players.
- **The invite page**: someone signed in holding an open link sees who is confirmed, as minimal cards. Access to the pelada comes from taking part, not from the link.
- **Bookings**: a pelada's name and a booking's note only to that group's people and the venue's managers; price and requester only to managers and the group's organizers (`seesBookingPrice`). Not cut by the API yet: bookings are a closed area.

Crude or missing in the mock, real in the API: transactions and concurrency; authentication (the actor is a header); link-in guests (bound to the joining browser); files (the real store signs uploads and checks content; scanning, transcoding, posters, photo sizes and removing unreferenced uploads are not built); background jobs and notification delivery; geocoding (section 21). Real in both: input validation, command authorization, the entry policy with logged overrides, idempotency, compare-and-set, and the append-only rules of the match log and the ledger.

## 11. Competition engine

The engine is ours, in `@repo/domain`: pure functions over matches, the match log and rulings. Libraries are only references and test oracles.

### A championship is a list of stages

A competition holds its teams (shaped like a session's board team) and an ordered list of **stages** (league, groups, knockout, swiss, double elimination), each with where its teams come from, seeding and rules. Every stage kind is an exhaustive `switch`.

- A tie no tiebreaker breaks is never broken by chance in a projection: rows keep a stable order and are flagged, and a place cut inside it waits for a ruling that draws lots.
- **Presets are data** (`presets.ts`); only one `simulateChampionship` can finish across team counts is offered.
- Swiss rounds are paired as they go, deterministically, never twice against the same team, frozen once a game is played; a bye is a win with no goals. Double elimination is a final stage and extends a game's key, so existing keys never change.

### Derived, never stored

- Tables, brackets, who enters a stage, the champion, suspensions, notices and phases are projections.
- **The games that should exist** are a projection too; the server creates missing ones after every command that can change them (`reconcile`). A fixture's id comes from its key, so generating twice adds nothing. A game added by hand (league stages only) has no key.
- The domain never reads the clock: `now` is passed in, and the server enforces deadlines.

### Games: the plan and the facts

- A game row is the **plan** (who, when, where, leg, referee, reforcos), changed compare-and-set until played. Postponing is plan, not a status.
- What happened is the **match log**. A W.O. is an event; its score counts in tables, never in scorers, records or ratings.
- Championships add no match statuses.
- A game snapshots both teams when it starts, so a later roster change never rewrites who played.

### A level game: extra time, shoot-outs, golden goal

- **Extra time, a shoot-out and its kicks are log lines that are not play**: score, tallies, participants and timeline never see them. A plain decider (penalties or lots, no detail) is allowed. Untracked extra time leaves the regular-time score unknown.
- **The score is every goal**, extra time included. A shoot-out never changes it and is shown apart ("2-2 (4-3 pen.)").
- **One fact per thing** (`decider.ts`): the latest standing extra time, the latest standing shoot-out or decider. A decider counts only while what it settles is level.
- **Two readers**: statistics count a shoot-out win as a draw (unless a stage gives shoot-out points); who won (`matchResultOf`) decides who stays, the win limit and knockout ties.
- **Knockout ties**: the aggregate of the legs, extra time included; if level, the last leg's decider, else the better placed team, else the tie waits. Screens never sum legs themselves.
- **A rule only prepares the screen**; the log says what was played. **Nothing ends by itself**: a golden goal or a decided shoot-out is announced on "Fim de jogo", which still takes a tap.
- Kicks are never goals or rating input. What a result says beyond its score is worded only by `match-result.tsx`.

Rejected: away goals; a silver goal or a set extra-time length as settings; best-of or shoot-out style as settings (chosen when it starts); the app drawing lots for a knockout tie (the organizer records the coin).

### Rulings: decisions others act on

A **ruling** is an append-only row with author and reason: a withdrawal (its games annulled if the team played under half of them, else walked over), a points deduction, a draw of lots, a suspension change, a late entry, or the void of an earlier ruling. Confirmed first; taken back only by a void ruling.

### Changing the format during the championship

Played games never change. A change of stages is drafted with an **impact preview** (games kept, set aside, created; tables before and after) and refused if the simulation cannot finish it. Unplayed games that no longer fit are set aside, so they can come back.

### Scheduling

- **A championship starts and ends at a local date and time** on its own clock (section 21, "A group's clock"), at most two years apart.
- **Every planned game kicks off between them** (`competition-dates.ts`). A change of dates never moves a game: the server clears the dates of planned games that would fall outside; a game played or in progress outside blocks the change.
- Clashes warn, never refuse. **Assisted scheduling** (`auto-schedule.ts`) never squeezes: a game that does not fit is left out with a reason.

### Abandoned games

An abandoned game is a match event, not a status, carrying its decision: pending, resumed, replayed (a new game for the same fixture), stands, or awarded. Its cards stand even when replayed; its goals count only if its score does.

### Discipline: suspensions

A projection over cards (`suspensionsOf`), by the stage's rule. A suspended player in a lineup is a warning, never a refusal.

### Registration, availability and referees

Registration closes and caps rosters (a late entry needs a ruling). Availability and referees feed the clash warnings. Referee fees stay out.

### History and notices

The server appends a history entry for every championship command (actor and data, never text), read by organizers and the teams' players, not the public page. Notices derive from it.

### Divisions and seasons

A **series** links competitions by season and division, with how many go up and down; a new season copies stages and rosters.

Rejected: a bracket library as the engine; storing tables, brackets, suspensions or notices; W.O., postponed or abandoned as match statuses; deleting a withdrawn team's games.

### The championship's areas

Each area has its own URL; areas a viewer may not use are filtered out. Shared links never break: regroup areas, never move their URLs.

### Who plays a championship

- **The championship's people** are who the organizer signed up, on a team or waiting, plus everyone on a roster (`competitionPlayers`). Nothing is taken from the group by default. Taking off someone on a roster is refused.
- **Its teams are edited on the pelada's board**, without attendance, only while registration is open and no game is played; rosters change only through `editCompetitionTeams`, confirmed first, and never share a player. A goalkeeper who plays for every team is a shared goalkeeper, on no roster (section 18, "Shared goalkeepers").
- A new season carries over who was waiting; players move with their team.

Rejected: rosters with no list (someone picked but not placed would be lost); the whole group by default.

### Phases

`phasesOf` reads stages as phases (upcoming, running, done). A phase's view takes `?fase=<stage id>`; none or unknown shows the current one, so old links keep answering.

### The championship's overview

Follows the pelada's; every block always shows. A championship of no group has no caixa, reviews or media.

### The best of a championship

- Best player and best keeper, with the pelada's ranked ballot and count (section 18, "The best of the session"). Counted things are shown, never voted.
- Voting opens at the finish; organizers and anyone on the pitch of a finished game vote; nobody ranks themselves. It closes by an organizer or a set number of days after; nothing reopens it, but a corrected result that reopens the championship clears the finish and the close.

### A championship game is played like a pelada's match

Same page and code (`routes/app/-shared/match/`); the game sheet keeps the plan. Newcomers are checked against the championship's people. **A finished championship game is never reopened**, so "Fim de jogo" asks first.

## 12. Quality gate

A change is done when `pnpm check:branch` passes on its branch (`pnpm check` on `staging` before a push; `docs/operations.md`, "Checks") and it was looked at in the running app at 360, 768, 1280 and 1920 wide. Tests: `AGENTS.md`, "Tests: money and trust only". Lint enforces domain purity, semantic tokens only, no literal text in JSX, named exports, and no reach into collection internals.

## 13. Language and strings

- Code, schemas, commands and API fields are in English, with the glossary below. URLs are in Portuguese (`/app/pelada/...`, `/i/...` for invites, `/c/...` for public championships).
- User-facing text lives in `@repo/i18n` as ICU messages with type-checked ids, pt-BR only for now, formatted through `@/lib/intl` (FormatJS).
- Messages are split by area, and the build puts each area in the chunk of the code that names its ids, so a screen's messages arrive with it.

**Unverified**: FormatJS on React Native.

### Glossary

| Term in code | Meaning |
| --- | --- |
| `Session` | One match day: a pelada in the UI and URLs. Never "jogo", which is a match |
| `Billing` | How a member pays: mensalista, avulso, a paid goalkeeper, or unset (no fee). Read through `billingOf` |
| `Ledger`, `LedgerEntry` | The caixa: a track-only record of fees, expenses and payments |
| `Party` | Who money moves between: a player or the group's `pot` |
| `Pool` | Rateio: a named set of people who share expenses apart from the pot |
| `Person` | Who someone with an account is, the same in every group. The actor of every command. The fields that hold a Person are named for one (C30.15): a club's `managers`, who put up a venue or a venue's picture (`addedBy`); a group's picture names the group's Player who put it up (`Media.addedBy`), which a join of two Players moves like every other "who did this" in a group, and the inputs `inviteToCall`, `addClubManager`, `removeClubManager` and `inviteToGroup` (`personId`; `inviteToGroup`'s `linkPlayerId` is a Player). An applicant (`applicantId` on an application row, C30.12, and on `decideApplication` and `withdrawApplication`) is the Person, or, for a guest with no account who answers as a Player of the group, that Player; the array a call stores and a championship's team applications still name it `playerId`. An availability names its Person as `personId` (row shape 18; a post stored before said `playerId`, read under the new name, and the upgrade `20261219_availability_people` stored every post again). A member is named by their Player (`playerId`) in `removeMember`, `restoreMember`, `setAttributes`, `saveAttributes` and `setPlaystyles`; `AttributeChange.membershipId` keeps the old name in its append-only log. The old input names are gone: a command that sends one alone is refused |
| `Player` | How one group sees and records someone: holds the membership (`standing`), may be linked to a Person (`playerIn`) |
| `Group` | People who play together. No format or team size: those are its court's |
| `Membership` | A member Player's standing, derived (`membershipsOf`), never stored |
| `EntryRule` | An entry policy: a rule tree of trust requirements for a context |
| `Invite` | A limited-use, expiring link carrying its own requirements |
| `GroupInvitation` | A group asking an account holder to join |
| `Match` | The shared atom produced by sessions and championships: a *partida* of a pelada, a *jogo* of a championship |
| `Competition` | A championship (a *campeonato* in the UI). Commands say `...Competition...`; the queries agents ask keep `championship` (`championship`, `groupOverview.championships`), since a query offered to agents is never renamed. Its subject is stored as `cup:<competition>` and stays so |
| Game | A championship's fixture: a match row planned (who, when, where) before it is played. Some names still say game for a played match (`goalsPerGame`, the `games` counts): read them as matches |
| `SessionTeam` | A team of the day and who is in it now. The present |
| `BoardTeam` | A team as the board stores it |
| `MatchSide` | A team as it lined up for one match, copied into the match. The past |
| `Lineup` | A formation, one nullable slot per place, a bench |
| `NextMatchPlan` | Overrides of the next match's proposal, gone once it starts |
| `RotationRules` | Rodizio: how a group, or one pelada, changes match |
| `TeamDraft` | A kept sketch of a day's or championship's teams |
| `SessionTally` | The day's goals logged without matches |
| `LoggingReview` | What an organizer could complete or check in a log, with a 0-100 score; a projection |
| `reinforcements` | Reforcos: who is lending a hand to a team not theirs; a mark, never a team |
| `MatchTimes`, `SessionTiming` | A match's planned and real start and end; a day's start and duration |
| Match events | Lines of the match log (section 5) |
| `CardColour` | Yellow, red, and a group's own colours |
| `Decider` | Desempate: what settled a level game |
| `Stage`, `Ruling`, `Series`, `LogEntry` | A part of a championship; a decision others act on; divisions over seasons; a line of its history |
| `Attributes` | An organizer's 0-100 view of a player in a group (atributos) |
| `Rating` | The Nota: the number used for teams, blending attributes, peers and results |
| `Review` | One person's dated view of a player's level in a group (avaliacao) |
| `AttributeChange` | One line of the attribute edit log |
| `Position` | One of thirteen Brazilian positions; optional |
| `Line` | A position's broad line, derived with `lineOf` |
| `Playstyle` | What a player is known for in a group (habilidades); feeds nothing |
| `Tie` | An organizer's "play together" or "keep apart" about two players (afinidade) |
| `Venue` | A place with courts (a local in the UI), shared by every group that plays there |
| `Court` | One court of a venue: the only thing *campo* names on screen, besides the format (futebol de campo) and "em campo". The day's live screen is *ao vivo* (`/app/pelada/<id>/ao-vivo`) |
| `Play` | What is played somewhere: format and team size, read from a court |
| `UsualSlot` | One of a group's usual days (dia de jogo); the first is the main one |
| `Club` | The business that runs a claimed venue; its managers are accounts |
| `Booking`, `CourtRate`, `VenueStaff`, `VenueChange` | A court held for a span; a price list line; someone who works there; a line of the venue's edit log |
| `OpenCall` | A vaga: a group asks the network for a player or teams |
| `PlayerAvailability` | "Livre para jogar": a player's post saying when and where they can play |
| `NetworkCard` | What someone outside a player's groups may know of them |
| `Media`, `MediaFile`, `MediaNote`, `VenueMedia` | A photo or video people see; its bytes; a pin on it; a venue's own |
| `Markdown` | Text in a reduced Markdown, stored as source (section 23) |

## 14. Hosting and operations

Now: the web app and the API are two Vercel projects (the API a Node function in `gru1`, Sao Paulo) on Neon Postgres in sa-east-1; files in AWS S3 and signals in AWS AppSync Events, both in sa-east-1. Locally the API is a plain Node server on PGlite. The API touches no host API outside its two thin entries (`src/node.ts`, `src/vercel.ts`), so moving it is a change of deploy. The browser calls only the web app's address; its server passes `/api/*` on. Releases go API first, then web, and the API of release N serves the web app of N-1 (`docs/operations.md`, "Deploying"; `docs/backend.md`, version skew). Logs are one JSON line per request; errors go to Sentry carrying only the account's id, never a name, email, player id or IP address (`docs/operations.md`, "Errors to Sentry").

The target, with the worker:

- **API and worker**: Docker containers on AWS ECS Fargate in sa-east-1, as infrastructure-as-code (Terraform or SST, not chosen).
- **Background jobs**: a Postgres-based queue (pg-boss or Graphile Worker, not chosen) behind a small interface, enqueued in the same transaction as the state change. Until then scheduled work runs as GitHub workflows.
- **Observability**: OpenTelemetry traces, metrics and structured logs, a correlation id on every command from client to outbox; Sentry for errors.
- **Product metrics** from domain events in Postgres; PostHog only for UI funnels. Analytics carry ids, never names or phone numbers; minors are excluded from third-party analytics.

Rejected: simpler container platforms (Fly.io, Railway); a Redis queue; SQS; a workflow engine to start with.

**Unverified**: that the worker needs a direct (non-pooled) Neon connection for `LISTEN`.

## 15. Native app

A screen-by-screen port in Expo, reusing `@repo/domain`, `@repo/api-client`, `@repo/i18n`, the tokens and the TanStack DB collections; only views are rebuilt. Not started. Rejected: a WebView shell; native for some surfaces only.

## 16. Pix provider research

No provider is chosen; the money screens are track-only (section 20). From public documentation, to confirm with each provider:

- **Pix Automatico is received only by a legal entity** with a CNPJ active six months or more (Resolucao BCB 360/2023). Most organizers are individuals, so monthly fees default to ordinary Pix charges.
- **No custody, ever.** Leading candidate: Asaas (each payee has an account of its own), pending individual subaccounts, split on Pix, fees and limits. Woovi if counsel accepts its subaccount balances. Efi requires every payee to be a customer and cannot refund split charges. Not researched: Pagar.me, Mercado Pago.
- If money ever moves through the app, the venue is the first payee; payees need a "connect your account" step with a pending state.

## 17. Open items

The architecture's open choices; everything else open is in [roadmap.md](roadmap.md).

- The Pix provider and the legal no-custody question (section 16); a KYC provider (and gov.br login).
- The infrastructure-as-code tool and the Postgres queue library (section 14).
- Per-scope loading for writes (C22.8; the handlers left `@repo/mocks` in step 8).
- The proof of the offline day on real phones, or PowerSync (section 9).
- Verify the items marked **Unverified**.

## 18. Sessions, teams and matches

The general view of a session is **many matches, different teams in each**. One match with fixed teams is the special case.

### Teams now and lineups then are different data

- A **session team** is the present: who is in it now, its column on the board. A **match** carries a **copy of both sides** (name, shirt, picture, lineup, reforcos), taken when it starts or is recorded. **Nothing about the past reads session teams**: statistics, claims, recaps and "who played together" use `sideStart`, `sideNow` and `participantsOf`.
- A session's teams change only through `editTeams` (before and after per team, all or none); a championship's through `editCompetitionTeams`.
- **Colours are a team's shirts** (up to three; no bibs); a match keeps the shirt each side wore.
- A **past lineup is fixed** by an appended lineup event; a change during play is a **substitution**, replayed over the starting side. Neither moves the board.
- **Who counts as having played**: a side's whole squad until a substitution is logged; then the starters and whoever came in.
- A **lineup** is one value (formation, a slot per place, bench), so membership and position cannot disagree. A player may be in two session teams, never on both sides of one match; a goalkeeper who plays for every team is a shared goalkeeper instead (below).
- **A team keeps several formations**, per size (`formations.bySize`, C30.1): an edit touches the lineup's size and keeps the others; `resizeTeam` takes up what was kept for the new size and starts that shape for a team kept in one size (release B; release A only read it). A team kept in one size and never resized stays in it: that is the same thing said for one size.

Rejected: matches pointing at session teams by id (a re-mix rewrites who played); a team row per mix; team versions.

### Shared goalkeepers

- **A goalkeeper who keeps goal for whoever plays belongs to no team** (`shared-keepers.ts`): a day's and a championship's `keepers`, in order. Teams are made and balanced without them.
- **Each match puts one in each goal**, as a member of the side, never a reforco: the sides remember it, so games, wins and goals conceded follow the side they kept goal for, and nothing else reads the list for the past.
- **Who keeps which goal** (`keepersFor`): whoever is named for it (a pelada's next-match picks, a championship game's plan `keepers`); then, in a pelada, a team that played the last match keeps its goalkeeper; then whoever waited longest, fewer games, the list's order, the home goal first, skipping a goal its team's own goalkeeper keeps. A swap is a tap; nobody is refused, a stale name is not read.
- **The goal is theirs, not a place to fill**: with two or more listed (enough for both goals), a pelada's rotation fills each side one short and never looks for a goalkeeper (`goalKept`), the board counts no free goal and warns of no team without one, and teams that follow a match never take a shared goalkeeper in. Whoever a seated goalkeeper displaces sits on the bench.
- A shared goalkeeper is on no team: `changeTeams` and `changeCompetitionTeams` change the list with the teams, so moving someone between a team and the list is one write. In a championship they are among its people (`competitionPlayers`). On the board the list is a column, as the people waiting are, which cards are dragged into and out of, as any column. Any column may be folded to a rail, a view of this person that is never saved; the waiting and the goalkeepers columns may stand anywhere among the teams, a view of this person kept on the device, while the teams' own order is the board's. On the pitches, while they keep both goals, an empty goal shows them in its place.
- **Stored since shape 19**, in two releases: A reads the fields, keeps them through every write and seats them at a championship game's kick-off; B writes them.

Rejected: one goalkeeper on several rosters (every game would still have to choose which listed goalkeeper keeps which goal, and a rolled-back build would refuse every roster edit); a shared goalkeeper as a reforco of every match (a mark that says he lends a hand to a team not his).

### People are seated where they play

Every seating uses one rule (`seating.ts`): **their own position, else another they play, else the nearest one**, matched together at the least total cost. An outfield player goes in goal only when nothing else is left.

The balancer's weights are sliders kept on the device; keep-apart and keep-together ties are rules no weight turns off, and weigh nothing for someone who cannot see ties.

### Team names

A team may have no name; nothing stores a stand-in such as "Time 2" (`team-label.ts`).

### Detail is derived, never chosen

There is no "simple mode". A day sits wherever its data puts it (a total, scorers, match by match, or complete with lineups and minutes) and can move up at any time.

- **A tally covers the whole day, matches included.** Readers take the larger of tally and matches, per player and in total, never the sum.
- **`minute` is optional and never inferred**; it is read off the clock only while a match is played.
- **Lineups are never guessed afterwards.**
- In a match with no lineup, anyone at the session may claim an existing goal; someone else on the pitch or the board's operator confirms; only the operator rejects (a rejection wins).
- For "games played" in entry policies, turning up to a finished session with no recorded matches is one game.
- A match recorded by mistake is discarded. An unknown score is `null`, shown as a dash, never 0.

Rejected: a per-group or per-session recording mode; a stored score for lazy results.

### The next match is a plan

- **Proposals** (`rotation.ts`) are deterministic; nothing starts by itself. **One live match per session**.
- **A short team is still that team**, completed for that match by **reforcos of that match**; the board is untouched.
- **The plan** (`next-match.ts`) stores overrides only, over the proposal, resolved late (while a match is played, for each possible result). Stale picks are ignored, never refused.
- **It lives one match**: starting the match deletes it, and the client sends the resolved sheets, so the server never guesses a lineup.

Rejected: a rotation engine that starts matches or moves people by itself; the next match as a scheduled match (a mutable past every reader must skip); dropping session teams on dynamic days.

### The day's line

`day-line.ts` derives the day's story from the sides that wore each team's id; nothing is stored. Who waited during a past match is never derived (presence has no times).

### Team drafts

- A draft is **only teams** (never who waits), of a day or a championship, shared by whoever may operate the board.
- **Using a draft is a change of teams** against the board as seen; no "apply" command. A draft team with a day team's id is that team, changed; a day team the draft lacks is removed. With a match live it changes only the present.
- Optimistic, never refetching; removing is a tombstone, so "Desfazer" puts it back.

### Rotation rules

- **Six rules** (`rotation-rules.ts`): who stays, a draw, a win limit, who leaves, who enters, a goal limit. **Stored on the group, optionally overridden by the day**, read through `rotationRulesOf`; nothing is copied into a session.
- **Rules only prepare**: every tap is still a plan override for one match; never a side over its size. A coin toss is made on one device and stored, so all agree.
- A level match settled on the pitch: the winner stays (section 11, "A level game: extra time, shoot-outs, golden goal"); statistics still count a draw.
- A rule that cannot apply is skipped and the screen says why.
- **The goal limit** is stamped on a match when it starts, so a rule change never moves a started match. **Reaching it ends nothing**: the screens offer "Fim de jogo".

Rejected: copying the group's rules into each session; a personal sentence per player.

### Defaults

A group has no format, team size or match length (section 21, "How a group plays: the court says"). A session's team size starts from its court's and is editable; its format is always its court's. Match length belongs to the session, so every device shows the same clock.

### Places

- Every match has a venue and a court. A session's are the day's default; a championship has a main venue. **More places are an optional list** (`place.ts`, the default first), set compare-and-set; a day's default moves only while it is scheduled.
- **A session match is stamped with its place** when it starts or is recorded, so changing the default never moves a past match. A championship game keeps only its court.
- **And with its size** (`MatchContext.session.playersPerTeam`, `matchTeamSize`, C30.1 B): on the day's own court the day's size, which may differ from the court's on purpose; on another court of the day, that court's. The device sends the size it stamped (`playersPerTeam` on `startSessionMatch` and `recordMatch`); the API refuses with a conflict when it stamps another (a device that had not seen a court of the day), so a device and the API never store two sizes for one game. Moving a game to another place afterwards keeps the size it was played with. A game from before has none and is as its sides lined up.
- A match's place must be one in use, and a place in use cannot be removed.

Rejected: a list replacing the session's venue (many readers and bookings would change for a rare case); copying the venue onto championship games.

### When a day is played

- **A day is a start and a duration, never a start and an end**: the organizers' word; its end is derived (`sessionEndOf`). Starting and finishing a day do not touch it.
- The times a row held before it were folded into the pair by the upgrade `20261211_session_duration`; C30.18 dropped them from the contract, and that upgrade now refuses a store that still holds them.
- **A finished day reopens and a called-off one is put back** (`reopenSession`, `reinstateSession`). Reopening writes no money: finishing again finds the court split and the poll standing and writes neither twice. A court given back stays given back.

### One settings sheet for a pelada

Everything an organizer sets about one pelada is one sheet, **a form with a Save button** (an exception to live editing, section 19): each changed part is its own command, a refused part stays to try again, closing with changes asks first.

### When a match is played

A match has optional planned and real start and end. A match recorded afterwards shows no played span.

### Reforcos

A **reforco** lends a hand to a team not theirs. It is a **mark on a side or a team, never a team or a row of its own** (`reinforcement.ts`): for a pelada's whole day on the session team; for one match on the side; for a championship game in its plan; for a whole championship on the roster.

- **A match's sides are the past**: who was a reforco is read from `sideStart` and `sideNow`, never from the teams of now. A stale mark is dropped, never refused. At most 11 per side.
- Anyone who may play the day (in a championship, anyone it knows) may be one, never on the other side of the same match.
- Asking the network is a call (section 22); an approved application marks nobody by itself.

Rejected: a reforco row with its own lifetime (a third source of who played); reading session teams to tell who was a reforco in a past match; a whole-championship reforco on two rosters.

### Presence and answers

- An answer is "in" or "out" with a time. **The waiting list is derived** (`rosterOf`) from the order of answers and the capacity; dropping out and coming back goes to the end.
- **A booked place** (a hired keeper, section 22) is on top of the capacity and named apart ("16/16 + 1"), never "17/16".
- Players answer only while the day is scheduled; an organizer may answer on a live or finished day too, and an answer against the entry policy is a logged override. A confirmed answer counts as present until marked absent. Which answers are optimistic: section 9.
- Joining by an invite link makes a member (section 20, "Members and how they pay").

### Skill and friendship

- **One scale, 0 to 100.** Attributes live with the player in the group. Absent means unknown, never zero.
- **The overall is stored**: one number per player, the organizers' word on the level; each number moves only by its own control, never automatically. Every reader reads the stored overall (`overallOf`); the computed one is a hint and a fallback for old history.
- **Ratings are for fair teams, never a public ranking.** Organizers set them; peer reviews inform the Nota, never the attributes. The scale is **relative to the group and deliberately narrow** (typical 72 to 76, the best around 85).
- Table saves are last write wins per player, both in the history. An unknown player balances as typical, not weak.
- **The Nota** (`computeRating`) blends attributes, peers (section 26) and results, which move a player around their attributes within a cap.
- **Friendship is evidence for a person to judge**, not a score.

Rejected for the scale: numbers derived from an order (one drag rewrites many players and floods the history); stored either-or comparisons; a continuous axis placed by pixel.

### Affinity is three levels

A tie is "together" (a preference), nothing said (no row), or "apart" (a constraint). Only `ties.view` sees ties; only `ties.edit` changes them.

Rejected: a score or slider; a fourth level splitting "avoid" from "never".

### Who a player is

- Nothing stores a joined name. Every fact is optional; a position is never assumed.
- **A birth date is as precise as it is known**; an age from a partial date assumes the latest birthday, so nobody is taken for an adult early.
- **A public page names, and offers no way in**: a stranger is served a name and nothing else (no contact, photo, code, age or Person). Reaching that person goes through person search.
- Adding players with attributes needs `ratings.edit` besides `roster.edit`.

Rejected: one name split on spaces; a club as a link to a team in the app.

### A player's photo

- **Standardise the output, not the input**: the client frames a square and encodes one standard; the API serves fixed widths only.
- **A photo belongs to the player**, uploaded by someone who may edit them, immutable, so URLs cache forever. **Never a minor's** (`mayHavePhoto`, `shownPhoto`). Served only to who may read the player.

Rejected: photos as group attachments; any width the client likes; a thumbnail uploaded by the client.

### The overall's rise or fall

Every attribute edit is logged, append-only (before, after, who, when); the player keeps only current values, and a first rating is not a change. The last move is projected from the last two snapshots and shown beside the overall, never the Nota.

Rejected: a stored diff or "previous attributes" field.

### Attribute snapshots

A snapshot is a reading of the attribute log, nothing stored: one per player per table save (one command, all or none), live edits grouped by time. Each diff is against the previous snapshot only, per number, `null` where either side is unknown.

Rejected: a separate snapshot resource; one batch for everyone in a table on every save; accumulated diffs; per-cell saves in tables.

### Statistics read peladas and championships

One projection serves the group's, a pelada's, a championship's and a player's numbers, so they agree. Its unit is an **occasion**: a pelada, or a championship's games on one calendar day. Only games whose goals count are read. Tallies, presence, polls and "winner stays" are pelada-only. Group insights read finished peladas only. A person sees only their own numbers across groups.

### Minutes played

Only where both a real start and end were seen; each player of a timed match gets its whole length, and rates divide by timed games only. The set match length is never read as a duration.

Rejected: the planned length for untimed matches (a guess shown as a fact); minutes from substitution minutes.

### The logging review

`logging-review.ts` projects, for organizers, what to complete or check in a log, with a 0-100 score, judged against the level the log already reached ("Detail is derived, never chosen"): a detail nobody started is a suggestion, one logged in some matches and not others is a gap, a contradiction is an error. Logging more never lowers the score.

Rejected: a stored completeness flag; a per-group logging mode to judge against.

### The best of the session

- Best player is a **ranked ballot**; best goal is one choice per voter.
- Organizers and anyone at the session vote once it finishes; only those there are ranked; nobody ranks themselves.
- **Two voices** (`bestOf`): points by place; organizers' ballots averaged into one voice, the players' share growing with their ballots, never past 80%. A shared first crowns nobody. Ballots are never shown (section 10, "What the mock fakes").
- **A day's polls close 48 hours after the later of the day's end and its finish**; an organizer may close earlier, and nothing reopens a poll.
- **The close is written, not derived**, so every device learns it. A late vote is refused before the close is written. The server writes due closes in the request path, only for the reader's groups, idempotently (`apps/api/src/polls.ts`), since Vercel runs no worker.
- **A ballot is a row of its own** (`ballots`, C30.11): a poll that stores no array keeps one row per voter, so two people voting at once never write the same row. A poll keeps one way, array or rows, and every vote on it is written that way. A ballot row never travels: whatever sends a poll folds its rows in first and sends the poll, cut as before (`foldingRows` in `@repo/rules` `subjects.ts`), and the change feed names the polls, never `ballots`. The day's and the championship's polls stay two tables beside one ballot table. Shape 16 was learned first; since the release that writes it, a new poll opens with no array and the upgrade `20261217_ballot_rows` (`ballotsToRows`) moved every array to rows. A voter id with a colon cannot key a row, so the upgrade stops on one, writing nothing.
- **An application is a row of its own** (`callApplications`, C30.12): an open call that stores no `applications` array keeps one row per person on it, its group on the row. A call keeps one way, array or rows, and every write of it goes through `storeCall` (`@repo/rules` `call-applications.ts`), which writes it that way. An application row never travels: `foldingRows` folds it into its call for every reader, the change feed names `openCalls`, and the API finds a hired reader's row calls by `call_applications_by_accepted` as it finds an array call's by `open_calls_by_accepted`. A row call's own change moves the `calls:` head of everyone on it, found by `applicationsOfCall`. The row names its applicant `applicantId`: the Person who answers, or the Player a guest with no account answers as; the array and the inputs say `playerId` until C30.15. Shape 17 was learned first, with no row call made; since the release that writes it, a new call opens with no array, and its upgrades make every applicant who stands for a Person that Person (`20261218_applicants_to_people`, with the erased people the API's log of `erasePerson` names) and then move every array to rows (`20261218_application_rows`). Each stops before it writes: on an applicant id that names nobody, two applicants of one call who are one Person, an id with a colon, or an applicant twice on one call.
- **A championship's awards' vote closes 7 days after its champion is known** (`awardVote`), or earlier by an organizer (`voteClosedAt`). For a group's championship the close by its days is written too, in the same request-path close, at the deadline itself, so it counts the organizers the group had then. A championship of no group has no reader's group to close it: its close stays read from the deadline.

Rejected: Borda over the whole roster; the organizer's ranking as decisive or as display only.

## 19. Live editing: realtime, ways back and toasts

Several organizers may manage the same session at once. **Management edits have no Save button, draft or leave-blocker.** Forms that create something still submit. Three exceptions: a player table's attribute edits, saved together (section 18, "Attribute snapshots"); a pelada's settings sheet (section 18, "One settings sheet for a pelada"); and an about text (section 23), a draft ended by "Salvar" or "Descartar", where leaving with changes asks first, since a write-up is composed and half a paragraph must not reach everyone.

### Writing and reading together

- **One ordered write queue per client** (`send`, `sendWaiting`): commands reach the API in the order made. A command unanswered for 20 seconds fails as a lost connection.
- **A read never erases a tap** (section 9).
- **Signals carry no data**; the client reads once for those arriving together. A tab does not hear its own.
- **Contended edits are compare-and-set** (section 5): the second edit of the same thing is refused and reads the truth back.
- **A suggestion is not data**: it is stored by its first use or change.

### Ways back, without a history

There is no undo history.

- **The way back is the opposite action, in sight**: finishing a day and reopening it, calling it off and putting it back.
- **What cannot be put back by hand asks first** (section 8, "Deleting").
- **Money and trust have no way back but a new statement**: a reversal, a void ruling, a withdrawn review.

Four places keep a way back of their own, because one unasked tap loses real work: the live board's "Desfazer" (voids the last line); the shoot-out's undo and kick removal; "Voltar ao jogo" under a pelada's last result while the day is live; and the "Desfazer" toast after a one-tap removal, whose action is one ordinary command. A new command that removes something at once either asks first or passes a `removed` label.

### Toasts

One toast at a time (`@/lib/data/toast-store`). Two kinds only: **failure** and **removed** (with "Desfazer"). A failure whose refusal names a reason this build knows says that reason (`refusal.*`, section 5) in place of the code's words. **No success toast**: a write that worked shows in the screen. A toast sits at the top of whatever the person is working in, never over the bottom nav, a footer or the main action: the `ToastAnchor` mounted last wins.

Rejected: last write wins for teams (silent loss); CRDTs (heavy for a handful of organizers, and teams have rules); snapshot-based undo (erases other people's work); an undo and redo history per tab.

## 20. The caixa: parties, expenses and splits

The caixa is track-only, after Splitwise's model: what was spent, who paid, who shares it. No money moves through the app (section 16).

### Parties and entries

- Money moves between **parties**: players and the group's **pot**. Every entry is postings that add up to zero.
- Entries are append-only: a **charge** (a player owes the pot), an **expense** (one party paid, shares say who carries it), a **payment** (between parties), the **opening** (the pot's cash when the group began here, nobody's debt) and a **reversal** (takes an entry out, which stays in the log).
- An expense's split is **resolved by the server** (`resolveSplit`, which the form previews with); shares are centavos and always add up, leftovers to the parties listed first.
- **Editing an expense or a payment** appends one that replaces it; a replaced or reversed version cannot be edited. A fee's payment is reversed, not edited.
- **One opening stands at a time**, adding to the pot's cash only. Debts from before the app are ordinary charges.
- **Who outside the group was paid** is a name on an expense, never a party.
- A **rateio** is a name and its members; its entries involve only them and the pot.
- **A fee is paid by a payment** from the player to the pot naming it; no method assumed.
- Monthly fees are keyed by month, so charging twice is harmless; drop-in fees and the court split charge those present (confirmed within the capacity, not marked absent), never the waiting list.
- **A pelada's court price** is a planned line outside every total until the day: finishing the day records it as the court split, unless one stands, nobody came or the actor may not edit the caixa. Once it stands, a different amount is a reversal.
- Balances, the pot's cash, debts and the fewest payments to settle are projections. Money is confirmed first, never optimistic.

### Paid, said and confirmed

- **The caixa holds only money someone who manages it saw arrive.** A player who paid says so ("Paguei"): a payment claim (`payment-claim.ts`), never a ledger entry. Only an organizer confirms or refuses it; confirming writes the payment an organizer would have recorded by hand, under the same checks. The same for Pix and cash.
- **A claim moves once**: pending, then confirmed, refused (maybe with a reason) or withdrawn by its payer, keeping who decided and when. Until confirmed it moves no balance. One pending claim per fee; a refused fee may be claimed again.
- **Who**: anyone in the group (a guest too) claims for themself, to the pot only; read by the payer and who manages the caixa.
- **A provider confirms the same record.** Identity verification and automatic Pix confirmation stay out of production until each has a real provider (`simulated`, section 10). A Pix provider's confirmation will move the same claim and write the same payment, changing only who decided.

### Who may do and see what

A group's caixa settings, live:

- **Recording**: organizers (default) or members. A member records only an expense they paid (never involving the pot) or a payment they made to another player, and corrects only their own; charges are the organizers'.
- **Visibility**: own, spending (default: own entries plus what the pot spent) or everything. Organizers see everything; guests their own position. The API applies it (section 10).
- A pelada's, championship's and player's pages show the same caixa narrowed to them.

Rejected: several payers per expense; editing rows in place; a stored balance; a server-side simplified debt graph.

### Members and how they pay

- **Every way into a group makes a member**, unless the organizer chose another role; a guest is only someone an organizer marked as one. Exceptions: a group's creator is its admin; someone accepted from a call into a group's championship is its guest.
- **Nobody pays by default**: billing starts unset, so no fee reaches it and no label shows. Read and write it only through `billingOf` and `storedBilling`.
- **The court split** (`court-split.ts`, one expense paid by the pot): everyone present counts for an equal part; monthly members and a hired keeper are left out and their parts go to the pot; everyone else present pays theirs. With nobody to charge, the pot carries it all. The wrap step says who is left out and why.

Rejected: converting the guests imported from the old app; dividing the whole court among those who pay per day (more monthly members would charge them more, and the monthly fee would cover none of it).

## 21. The group page and shared venues

### One place for the group itself

`/app/grupo/$groupId/sobre` is the group's page, for its people and outsiders; `/app/grupo/$groupId` is the home, for its people only. Its settings show each block to who holds that block's permission. The person's place is `/app/voce`; `/app` opens the group last opened, and the address always says which group is shown.

### A group's clock

**A group keeps its days in its own time zone** (`groupTimeZone`, default Sao Paulo), never the browser's: caixa dates, schedules, typed times, statistics periods and times shown. Changing it keeps a scheduled day at its wall-clock time; what is begun or past keeps its instant.

**A championship's clock comes from the venue** (`competitionTimeZone`, C30.5): a copy of its main venue's zone, taken when it is created and when its main venue changes; with no venue, its group's. A copy, so its fixtures keep their time when a venue's zone changes later, as a match keeps its place. Its caixa card stays on the group's clock.

**A page across groups shows each item on its own clock**, naming the zone only when it differs from the device's. Order stays by instant.

**A venue has its own clock** (`setVenueTimeZone`, C30.5): its hours, prices, agenda and bookings are read on it. Changing it keeps the venue's own holds still ahead at their day and time; what a group asked for keeps its instant, as the group's days do, and no price moves.

### Hub bars

On a phone a pelada's or championship's areas replace the app's bottom bar; from a tablet up they are chips in the hub header.

### Jogadores

One destination for the people and their numbers in three scopes (group, pelada, championship), sharing `routes/app/-shared/players/`.

### Usual days

A group has at least one usual day; the first is the main one. A new pelada copies the court, length and team size of the usual day that comes round first.

### The group's pelada link

`/app/grupo/$groupId/pelada` is one address for good, for the group's chat. It stores nothing and opens the day the group's home leads with. It previews as a pelada, never naming the group.

### How a group plays: the court says

- **A group has no format.** Format and players a side are facts of a **court**; a usual day may play another number a side, never another format. One reader, `play.ts`; with no court, society, seven a side.
- A session keeps its players per team and reads its format from the court; a championship keeps what it was created with.

Rejected: a group format overriding the court's (two places for one fact); a format on the session (a stale copy).

### Venues are shared, so edits are accountable

- A venue (a *local* in the UI, at `/app/local/...`; the old `/app/campo/...` addresses redirect for good) has courts, address, location, time zone, opening hours (empty is "not known", never "closed"), amenities, contact and a claim by a club.
- **Who edits** (`mayEditVenue`): once claimed, its club's managers (section 25); until then whoever added it and an admin of any group with a usual day there. Anyone signed in may create one. Every edit is logged and shown on the venue page. A venue keeps at least one court.
- The venue never shows a group's members or money.

Rejected: a group-owned copy of each venue (the club side needs one page per place); open editing by anyone; a field-by-field revision history.

### Where a venue is: the geocoder

Only `apps/web/src/lib/geocode.ts` geocodes, on public Nominatim under its usage policy: at most one request a second, cached, no search while typing, attribution shown, Brazil only, only the typed address or the pin sent. It fails quietly; the pin can always be set by hand. The backend replaces it with an endpoint of its own.

## 22. Hiring a goalkeeper and public contact

### The offer is a call

- A goalkeeper offer is a call for a session, with an optional pay; keepers apply and the organizer decides, or the group invites first.
- **One counter-offer, fixed once sent**; the decision carries the price the organizer saw and is refused if it changed.
- **A booked place is outside the waiting line** (section 18, "Presence and answers"); withdrawing reopens the call.
- **Money stays a separate, confirmed act**: the organizer records the pay as an expense of the pot. The keeper sees only the agreed amount.
- An outsider is judged on the network card (section 10). Minors cannot post availability, apply across groups or be invited.

### Contact

A player's WhatsApp, phone and Instagram, each with its audience (nobody, groups, network), set only by the player; none stored for a minor. Read scoping: section 10.

## 23. Match lines and the app's Markdown

### Own goals, card colours and moments

- **An own goal is an event of its own**, on the team of whoever put it in; it counts for the other side through `scoreOf` and is credited to nobody. Every command that writes one says so, `recordMatch` too (`RecordedGoal`).
- **Cards** are yellow, red, or a group's own colours; discipline and tiebreakers count only yellow and red.
- **A moment tells without counting**: up to six players, who count as having been on the pitch; it feeds no score, ranking or rating.
- **Editing any line is one command**: a void and the whole new version. Every line is optimistic (section 9).

Rejected: own goal as a flagged goal; one event type per moment kind; card colours as free text.

### Markdown

- **What is stored is the Markdown source** (`markdown.ts`), never HTML; the server checks only its length.
- **Reduced syntax**: paragraphs, two heading levels, emphasis, links, lists, quotes, dividers, inline code. Images, tables and code blocks show as text; raw HTML never.
- **One renderer**, `MarkdownText`, builds React elements from an allow-list, links only `http`, `https`, `mailto`, so nothing is sanitised after the fact. Every client renders the same allow-list.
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

For later; bookings stay closed in production until their area is opened (section 10). The design in force:

- No venue area's address ends in `/ao-vivo` or `/placar` (the shell's immersive session screens).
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

**The Nota, not the attributes**: one voice per reviewer, extremes dropped, weighing more with more reviewers up to a cap.

### Who reviews whom

`reviewRefusal`, for screens and API: never oneself; both in the group; **organizers** review anyone; **members and guests** only someone they were at a finished pelada with, or took part in what the review is about with. **A minor is reviewed by organizers only.**

### Who reads what

`reviewAccess` and `readsReview`; a review's row goes only to its author and to `reviews.view` in its group:

| Viewer | Reads |
| --- | --- |
| Organizers (`reviews.view`) | Every current review with author, date, subject and attributes; the whole trend; outliers marked |
| Anyone else in the group, the player included | From **three** reviewers: the consensus, the count, the attributes' consensus and the trend; before that only the count. Never who, never when, never a trend point from fewer than three |
| The reviewer | Their own reviews of the player |
| Outside the group | Nothing |
| Anyone but organizers, about a minor | Nothing |

Anonymous to players, accountable to organizers; the form says so before anything is sent. These rules are the anti-abuse defence.

### Trust: confirmed, not undone

Reviewing and withdrawing are confirmed first, never optimistic: others read them and the Nota moves with them. The way back is withdrawing, after a short question. Base register everywhere.

## 27. The retrospective

One player's year in one group, told as a story: `/app/grupo/$groupId/retrospectiva?jogador=&ano=` (by default the viewer and their newest year). One idea per screen, in the celebration register.

- **Nothing is stored.** `retrospectiveOf` projects the year from the statistics' own answers; who reads the group's statistics reads this, an outsider nothing.
- **Places come from the Rankings tab's lists**, so the two never disagree, and are told only when they say something.
- **Almost every figure says where it puts them in the group** (`standingsOf`, beside `placesOf`), from the same lists: never a ranking of its own. A rate counts only from the statistics' minimum of games, a count of nothing is not ranked, a ranking of fewer than four is no contest, and a place shared by more than three says nothing. Ties share a place ("divide o 3º lugar"). The upper half is told by its place; below it only "à frente de N", from three; the bottom never. No place for what is no contest or would shame: a day, a game, positions, partners and rivals, a title, defeats, draws, goals let in, games in goal and streaks of attendance.
- **A chapter with no data is left out**, never shown as zeros; an empty year says so and offers the player's other years.
- **Never in it**: money, trust, ties, reviews, or a photo the app would not show (`shownPhoto`, the share card too).
- **It costs the other pages nothing**: a lazy route with its own messages and CSS.
- **Motion is the scroll's**, off with reduced motion; keys, buttons and the chapter list move by chapter, and a status line says which.
- It owns the whole screen (`isImmersive` in `routes/app/route.tsx`): no other address may end in `/retrospectiva`.
