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

1. **Whole-product UI on web, against a mocked backend.** Done.
2. **Backend**, built from the contract, `@repo/domain` and this file. In production (`docs/backend.md`).
3. **Native (Expo)**, a screen-by-screen port of the web app, after a throwaway spike on a low-end Android phone (session-day board, offline logging, push-to-talk).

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
packages/rules       the API's rules, which the API and the mock both run (C22.8): the scope guard now, the command handlers from step 8
packages/mocks       mock server (MSW), seed scenarios, provider simulators
packages/i18n        ICU messages, typed ids
packages/design-tokens
packages/config      shared TypeScript and lint settings
```

- `@repo/domain` is pure: no framework, database, network or Node imports; it compiles without DOM or Node globals. Lint and type-check enforce it.
- `@repo/rules` holds what the API runs over its store and the prototype's mock runs too, so the two cannot drift (the owner's decision 13, 2026-12-12: a package of the API's rules rather than a folder of `apps/api` that a package would import). Pure like the domain, and it never imports `@repo/mocks`: the mock imports the rules. Lint enforces both.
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

- **Every write is a named command** in `contract.ts`: a Zod-validated input and the resources it `touches` (decided 2026-12-09, not built: the command's answer names the subjects and versions it wrote instead, section 9), checked for permission and idempotent on the caller-generated id. UI, AI and offline sync send the same commands. Who may send each command is written once, beside the contract: `commandPermissions` in `@repo/domain` (`command-permissions.ts`, C22.8), one entry per command saying how it is gated (a group action, the match's or championship's, the caixa's rules, the venue's, the author's, the person's own, or a named rule). The handlers enforce it: `allow` in `packages/mocks/src/backend.ts`, which the API runs, fails loudly on an action the command's entry does not name. What each command reads is written beside it the same way: `commandScopes` (`command-scopes.ts`), from the input alone, in the subjects' vocabulary (a group's core, one day or championship, parts of a group's history, venues, other people, and probes for the few questions about the whole store). The scope guard (`@repo/rules` `guardStore`) watches every command against its entry: the API observes (a `scope.outside` log line, the command goes on); it enforces only after the observing and shadow periods (decision 14; [design/notes/w25-handlers-move.md](design/notes/w25-handlers-move.md)). A handler never scans the whole store: a question about it (an address or a code is free, a venue in use, the bookings a group gives back, a league's championships) is a probe (`@repo/rules` `Probes`), answered today from memory by `memoryProbes` with the same scan and later by an index; the rows a probe returns count as read by key. The three readers that needed a group's whole record or every group (the entry policy's trust profile, who may be a party in the caixa, an outsider's network card) ask a named fact instead (`@repo/rules` `Facts`, declared as `facts` in `commandScopes`): an answer computed with the same `@repo/domain` function, never rows.
  - Ids are generated by the caller (time-ordered UUIDs), so a retry repeats the same request and offline work has its final ids. New entity ids are UUID version 7, made by one generator in `@repo/domain` (`timeOrderedId`) that the caller hands the clock and random bytes (the web app's `newId`, the API's `newEntityId`). Command ids, request ids and epochs stay random UUIDs; an invite's code has its own random generator (`inviteCodeFrom`), 32 hex characters (128 bits) for the link; older 8-character codes stay valid until they expire, and the API takes a code of any length until a later release refuses new short ones, and the caller sends spare codes beside it: a code another invite holds is redrawn by the API from the first free spare, in the caller's order, so a resent or replayed command takes the same one, and the caller reads its group's invites to learn which (C24.4). Old ids stay as they are and every id schema accepts any id, so an id's order is a tie-break and an index's locality, never the order between devices ([design/data-loading.md](design/data-loading.md), section 1).
  - **A new row's id must be free.** A handler that stores a row under an id the caller sent refuses with `conflict`, before its first write, when a row of that table already has the id, whoever's it is (C23.12). The one exception is a row a command keeps by another key: someone's attendance at a session keeps its id whatever id a later answer sends, and a command that finds its row already there (a vouch, a session's poll, a day's court split) writes nothing new. A resent command is never refused by this: its command id is acknowledged before any handler runs. A command id is its caller's: only the same actor's repeat is acknowledged, and another caller's same id is a command of its own (C26.2; an id applied before that is still acknowledged for anyone). A file's id is one id across its kinds (attachments, photos, media): the bytes are kept by id alone, so an id one kind holds is refused to the others (C26.2).
  - **The actor is never in the input**: it comes from the authenticated request. Three commands are callable without one (`anonymous`), for a guest who came by an invite link: `joinByInvite`, `answerSession` and `claimProfile`.
  - A change to a shared, contended thing is **compare-and-set**: the input carries what the caller saw (`before`), and the server refuses if it no longer holds (teams, the next-match plan, a game's plan, dates, places, times).
- **Append-only where history matters**, projections for everything read from it:
  - **Match log** (`matchEvents`): every event carries the client's own time (`at`), a per-match sequence (`seq`) that breaks ties within one instant, who recorded it, its `source` (`admin`, `scorekeeper`, `claim`) and its `status` (`official`, `pending`, `rejected`); projections read official events only. An edit is a `void` of the line plus its new version (`amendEvent`), never a rewrite. Event types: play (`goal`, `ownGoal`, `card`, `substitution`, `moment`), corrections (`lineup`, `void`), goal claims (`claim`, `confirm`, `reject`), what settles a level game (`decider`, `period`, `shootout`, `kick`; section 11), the running clock (`clock`), and championship outcomes (`walkover`, `abandoned`). Scores, statistics, standings and who was on the pitch are projections in `@repo/domain`.
  - **Session tally** (`tallies`): a day's goals logged without matches. Append-only; the latest stands (section 18).
  - **Ledger**: entries whose postings sum to zero, corrected by appended reversals and replacements (section 20).
  - **Attribute edits** (`attributeChanges`), **rulings** and the **championship history** (`competitionLog`) are append-only logs too.
  - **Everything else** (groups, memberships, sessions, venues, settings) is a relational row updated in place, with an audit log for sensitive changes such as policy overrides (`overrides`). Deleting is a tombstone (section 8, "Deleting").
- Money is integer centavos (`Centavos`), never floats. A command sends at most R$ 100.000,00 in one entry, fee, court cost or price (`EntryCentavos`); stored rows are never capped, so an older one still reads. Timestamps are UTC instants except where a field is a `LocalDateTime` on purpose (championship dates, section 11).

Why append-only for matches and money: offline merges lose nothing, claims and disputes are a natural sequence, changes that feed public ratings are accountable, and statistics can be recomputed when formulas change.

Rejected: full event sourcing for every aggregate; plain CRUD with an audit table.

## 6. Identity and authentication

**Decided by the owner on 2026-12-10, built in P1 to P3e** (the design and its releases: [design/person-player.md](design/person-player.md)):

- **A Person is who someone is**: the same in every group, made by the person and edited only by them.
- **A Player is how one group sees and records someone**: made by the organizer, edited only by the group. It absorbs the membership and may be linked to a Person; at most one Player per group and Person. Linking and unlinking change only the link.
- **A trait may exist at both levels**: the Person's value is the default and the Player's applies inside that group (position is one).
- **A group's assessments never rise to the Person.**
- **On linking, what the group knew may complete the Person's empty fields** if the person confirms; after that the Person rules them.
- **Cross-group reads go by the Person** (the career, the network card, Descobrir, the person code, a hired keeper).
- **This replaces merging two profiles.**

**Also decided on 2026-12-10, from the design's questions** (its section 10):

- Only someone with an account has a Person. A Player belongs to one group for good and anchors its history, so it is never deleted: it is a member (with a role), a visitor (named in the group's rows without being a member, such as a hired keeper) or someone who left; someone who comes back is the same Player. Every championship belongs to a group.
- A link takes both sides: the group offers, the person accepts having seen what comes with it (days played, balance owed). The person may end it at any time, an organizer only within 30 days of the link; every change is logged and the person told.
- Who someone is (names, face, birth, body, contact) is the Person's alone while linked; how someone plays and what the group calls them are the traits a group may override. An unlinked Player holds the group's own record, and every Player keeps a name of its own, so an unlink or an account deletion never leaves it blank. One reader gives the shown value.
- Inside a group's rows a person is named by their Player there; outside any group, by their Person. The actor is the Person, acting in a group through its Player there. Cross-group reads follow the current link, never a past one.
- Opinions (attributes, playstyles, reviews, ratings, ties) and money never leave the group. A vouch is not an opinion but a statement made for the network: in favour only, and shown on the network card with who made it.
- A guest is never shared between groups; an organizer of both may start a Player from the other group's, copying what they choose (never history or money), warned before ratings are copied.

**Decided on 2026-12-12, from the link-players note's questions** ([design/notes/w25-link-players.md](design/notes/w25-link-players.md), section 3):

- Before accepting a link, the person reads a summary the API serves (the group, the name the group uses, the days played and the balance) and nothing else of the Player.
- An organizer never joins a linked Player. They offer the other one, and the person's acceptance joins the two.
- A Player started from another group's gets a copy of its picture, a file of its own.
- A join asks first, is logged, and tells no one else.
- **Who a Player is has a log of its own** (`playerLinks`): one line per link, undoing and join, never edited. The group's organizers read their group's lines; the person a line names reads it in their own subject, so an organizer's undoing reaches them after the link is gone. Você tells them of it for the 30 days after.
- Two Players of one person in one group are joined: one logged write makes the group's rows name one Player, the person confirming when linked. It is the one write allowed to rewrite who append-only rows name, never what happened; nothing reads through an alias.
- Deleting an account erases the Person and ends its links; each group keeps its Player under the name it recorded, with its history and money.

What is true now:

- **A `Player` is separate from the account.** A group's `Player` may be linked to no Person (a guest); linking it is the person's acceptance (`linkPlayer`, from an invitation or a claim link, `claimProfile`). Whether someone has an account, and verified who they are, is read from their Person. Admin-added guests and link-in guests are the same thing.
- **Tiered first click on an invite link.** By default name only: `joinByInvite` makes a guest `Player`, or, for someone signed in, their own Player in that group. A signed-in account (email link or Google) only when something needs it: the context's entry policy, claiming on another device, money, admin rights.
- **Entry policy and invite are separate records.** A policy (`EntryRule`, a rule tree in `trust.ts`, evaluated by `evaluateEntry`) is set per context; each invite link carries its own requirements (nothing, phone or identity) and bypasses the policy. The policy binds by standing (`ruleForStanding`): trust rules apply to guests and outsiders; regular members answer only to the debt rule; admins are never gated. An admin confirming someone the policy would refuse is an override, appended to `overrides`. Only who may set the policy (`policy.edit`) reads them, on the list and by subject alike.
- **Merging two profiles of one person** is replaced by linking (the decision above); two Players of one group are joined by `mergePlayers`.
- **Auth: Better Auth, self-hosted inside the API**, tables in our Postgres. It only proves who signed in; guests, minors and guardian links are domain logic. The ways in are a link by email and Google, extensible to any OpenID Connect provider; there is no phone code. An account meets a `Player` by a claim link or by making one, never by matching an email (`docs/backend.md`, package 6).

Rejected: OTP before confirming; Neon Auth (phone OTP signs in existing users only, beta); Clerk, WorkOS, Auth0.

### One person, many groups

- **A person belongs to the app, not to a group**: someone with an account is one `Person`, and in each group they are in, that group's `Player`. A guest is a group's `Player` linked to no Person.
- **Who someone is is their Person's**: the same in every group and edited only by them, including their account and whether they verified who they are. **How a group sees them is that group's Player**: its record of them and their standing there (role, billing, the organizers' assessment), edited only by the group. Reviews, ties, attendance and money are rows that carry their group. Nothing of one group's Player is copied to another group.
- **Who an organizer can find** (`reachOf`): by name, only adults they already share a group with; anyone else only by the person's own code (`Person.code`, eight characters, made and replaced by its owner, `setPersonCode`). A minor (`isMinorOn`) is never found.
- **What they see before the person joins** is `PersonCard`: names, shown photo, whether there is an account, groups in common. Nothing else.
- **A guest is one group's record and is never shared** (`addPlayers` may start one from another group's the organizer also runs). **Someone with an account is asked** (`inviteToGroup`, resource `groupInvitations`) and joins only on accepting (`answerGroupInvitation`), since joining opens their contact, birth date and reviews to the group. One invitation per person and group waits at a time; after a refusal the group may not ask again for `reinviteAfterDays` (30). An organizer may withdraw it (`withdrawGroupInvitation`).
- Someone removed keeps their Player in that group, standing `left`; `restoreMember` puts it back as it was, and someone brought back later is the same Player, member again, with the group's record of them. A removal keeps the day it happened (`leftAt` on the standing); putting it back drops that day.

Rejected: a `Player` per group linked to an account (every cross-group read needs the link, and merging becomes the normal case). **Reversed by the owner on 2026-12-10** (the decision above); built in P1 to P3e (docs/design/person-player.md, section 6.3): from P3b nothing reads a membership row or a global `Player`, P3c and P3d stop writing and knowing them, and P3e drops the membership tables. Also rejected: adding an account holder without asking; searching everyone by name; finding people by phone number (confirms an account to a stranger); a pending status on `Membership` (every reader would have to skip it).

## 7. Authorization

- **Roles and actions** are one pure table in `@repo/domain` (`permissions.ts`): `can(standing, action)`, where the standing is the actor's role in the context. Rules that need more than a role are pure functions beside the data they judge (`mayEditVenue`, `mayEditPlayer`, `reviewRefusal`, `awardBallotRefusal`, `mayBeTagged`, `reachOf`, ...). The API and the UIs call the same functions; the API is the enforcing authority, the UI only hides or disables.
- Every command checks a permission (section 5: the map is `commandPermissions` in `@repo/domain`, beside the contract). Every read answers the four read rules (section 10, "Who reads what"), deny by default; the API applies them on every request, the mock does not (section 10, "What the mock fakes").
- Entry policies are data (section 6). Overrides are logged.
- Minors: never found by search, never photographed, contact never stored, reviewed and tagged only as the rules say (sections 6, 18, 22, 24, 26). Who is one is `isMinorOn` alone; while age is ignored, nobody (section 6, "Age is ignored for now").

Rejected: CASL; an external authorization service (OpenFGA, Cerbos), kept as a later option behind the same functions.

## 8. Data

- **Database: Neon Postgres in AWS sa-east-1.** RDS or Aurora remains a valid later destination. Clients never hold a database credential; no row-level-security reads from clients.
- **Extensions**: PostGIS for geo search, JSONB for flexible payloads, pgvector for semantic search. No business logic in vendor-specific features.
- **ORM: Drizzle**, generated SQL migrations checked in, tested on a Neon branch per pull request.
- **Ids: UUID v7**, generated by the client or the API. Public links (invites, public pages) use separate short random slugs that can be revoked and expire.
- **Files** behind an adapter: AWS S3 in sa-east-1, uploaded by the browser straight to the store with a signed URL and confirmed by the API before a row points at them; bytes in Postgres where it is not configured (docs/backend.md, "Files"). Files are uploaded first and referred to by id; a command never carries bytes. Three stores with their own upload paths and scoping: `attachments` (caixa receipts, read-scoped by the caixa), `photos` (a player's picture, section 18) and `mediaFiles` (photos and videos of a pelada, championship or venue, section 24).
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
  - **Optimistic**: the row is written locally at once, then sent; a refusal reads the truth back (decided 2026-12-09, not built: as an optimistic transaction over the confirmed rows, below). Only: match events (`recordGoal`, `recordOwnGoal`, `recordCard`, `recordSubstitution`, `recordMoment`, `recordClock`, live `recordPeriod`, `recordShootout`, `recordKick`, `amendKick`, `voidEvent`, `amendEvent`), presence and answers (`markPresence`; `answerSession` by an organizer, or a player's own that the entry policy does not weigh: "out", or "in" where the rule for their standing is open; C28.1), who is signed up for a championship (`changeCompetitionPlayers`; its teams stay confirmed), team management (`changeTeams`, `planNextMatch`, the team-draft commands), live attribute edits (`setAttributes`, `setPlaystyles`), and a pelada's game starting, ending and going on again (`startSessionMatch`, and `finishMatch` and `reopenMatch` of a session's game; C27.11, the owner 2026-12-13; C28.1). A championship's start (`startMatch`) and end stay confirmed: its end writes the championship's history and may draw the next round. Ending a pelada's game moves no money and opens no poll (the court and the vote come with `finishSession`, confirmed). An answer stays confirmed where trust or money weighs it: a player's own "in" under an entry rule (the policy is a trust check on facts the device does not hold), a guest answering from a link (no account, so no outbox), and giving up a place booked through a call (it reopens the call). An answer moves no money (charges are `chargeDropIns`, `chargeMonthly` and the court of `finishSession`, all confirmed), and an organizer's override of the policy is written by the API and comes back with the answer. An answer is laid over only when the device holds the day itself (its list), never guessed from the group's core. An answer's row carries the device's time until the API's comes back with it. The API stamps an answer when it applies it, later than the device's time on a tap still waiting, so the answers laid over one day lift together, once every one of them is saved and its rows are shown: lifted one by one, a saved answer would sort behind those tapped after it and the waiting line would jump until they were saved too (C28.1, tried on the real API). A sign-up's championship row is exact; the line it leaves in the championship's history is the API's, stamped when it lands, and comes back with the answer. A championship's teams stay confirmed: every change to them settles the championship again, which may create or re-pair games. For events, presence and a game's start and end the row the client writes is exactly the row the server stores (a start's rows are `sessionMatchStarted`, one rule in `@repo/domain` the handler writes with, and the number of goals it is played to is sent as shown). A start the API refuses on replay (another game was on, the day was closed) is undone with everything logged in it and its end, which the API refuses too; these are kept on the device, never sent again, and listed beside the actions not sent for the person to read and let go, so none vanishes in silence. An optimistic command never refetches on success: several are in flight at once, and one answer would erase the others' local rows. Optimistic commands are made with `sendWaiting` (`@/lib/data/send-waiting.ts`, through the outbox); a refusal undoes exactly its rows and one toast says how many actions were not saved. A confirmed command (`send`) waits for the taps made before it to be sent, so the API sees them first (closing a day counts who was marked there, a charge who answered); with no connection it fails at once, as before. It also has the taps tried at once rather than at their next retry, and fails as soon as that try gets no answer (the API down while the phone reports a connection): the taps stay shown and kept and go later; nothing waits the full 20 seconds in silence (C28.1). A tap's layer is committed only once its outcome is in and its rows are shown: a committing transaction holds back every synced row of its collections, and the device's file shows a written version a moment after its marker.
- **Real-time is signals only**: "resource X changed". The backend publishes after commit, through a managed pub/sub vendor (not chosen) with short-lived channel tokens from the API; no data passes through the vendor. Clients refetch through the API. The prototype uses a `BroadcastChannel` (one browser only). Section 19 has the client rules.

Decided on 2026-12-09, not built (the plan, its wire shapes, its six stages and its measurements are in [design/data-loading.md](design/data-loading.md), whose section 1 says who decided what; until each step ships, "what is true now" above stands):

- **Rows are read by subject, not by resource.** A subject is what a screen opens: the reader's own rows (`me`), a group's core (`core:<group>`), one day (`day:<session>`), one championship (`cup:<competition>`), a group's history (paged). A subject is a key added beside a row's stored scope, not a new scope: the stored scope (`g:`, `k:`, `p:`, `v:`, `c:`) keeps deciding who may read, which lock a write takes and who hears of it; the subject only says which rows travel together. A row may sit in two (a session's row in its day and in the core or the history). A row belongs to a subject by its own fields only; the people, photos and venues a subject's rows name travel beside it, resolved when it is read.
- **Three ways to read, and no other**: a subject's snapshot (one request for any number of subjects, each whole and at one version, or what changed in it since a version); a page of history (a resource, a group and a cursor on the row's own date, with the id as tie-break); a named query (`queries.ts`) for anything computed over history or crossing groups, the directory included. Nothing preloads every list.
- **Collections stay one per resource**, fed by one adapter of ours on TanStack DB's sync interface from subject snapshots; a read waits for its subject.
- **Where projections run.** In the browser, from the subject's raw rows: everything of a live or opened day and of a championship (score, table, leaders, roster, rotation, standings, scorers, suspensions). In the API, on request, as named queries over the subject's rows, read from Postgres, with the same `@repo/domain` functions: records, show-up, the peer mean, bonds, statistics, recaps, balances, review summaries, a person's career and everything section 10 lists as crossing groups. Where a live edit feeds a number (a rating's overall), the API serves the reduced history (results, the peer mean and count) and the browser finishes it. A day joins the served history when it is marked finished.
- **Every subject has a version**: the latest sequence number of a write that touched it. Every read returns it and a signal carries it. A goal moves its day's version only; a group's history version moves when a day is finished, reopened or corrected, and on a ledger entry, a review, an attribute change or a membership change. The API remembers a served answer's reader-free reduction until the history version moves and applies the reader's rules (section 10) on every request: an answer is never remembered per version alone. The browser keeps each answer and revalidates it with an `ETag`.
- **Versions stand on writes committing in sequence order**: the store takes the number inside the write's transaction, so all writes run one at a time. That is the rule "what changed since" is safe by, and a ceiling; it is reopened by name when a write waits more than 50 ms for its number, and replaced then by a sequence per stored scope, never a plain database sequence. Every answer carries the store's `epoch`: after a restore a device reads its subjects whole again.
- **Optimistic writes are the library's optimistic transactions**: the rows live in a layer over the confirmed rows, a re-read never erases them and a refusal removes exactly them. This replaces writing the row as if confirmed, and the read barrier of section 19. One ordered outbox per device sends the commands; a command's answer names the subjects and versions it wrote, which replaces refreshing its `touches` by resource name (section 5). Only the optimistic commands above may wait offline; a confirmed-first command never queues.
- **A signal is a subject, its version and the page that wrote, nothing else.** The browser asks the API what changed in that subject since the version it holds; a reconnect, a tab coming back and a returning visit ask the same. A change in what the reader may see (a role, a removal, the caixa's visibility) is told by an `access` digest on every subject answer, and the browser then reads the subject again whole. Channels: one per group, one per person, and one per day for whoever reads a day without its group (a player hired from outside); a day's signal goes to its group's and its own. The `signals` port is built (`apps/api/src/signals.ts`, C22.4): publish after commit, tokens the API signs as their issuer, no vendor configured yet (backend.md, "Signals").
- **The vendor is chosen by trial** before the client is rebuilt: AWS AppSync Events first and Azure Web PubSub as the runner-up, behind the `signals` port ([design/data-loading.md](design/data-loading.md), section 7; Pusher was dropped: its tokens need a call per channel), by these criteria in order: a region in Sao Paulo, short-lived per-channel tokens the API signs, publishing over HTTP after commit, a price that tolerates idle connections, a light client for the browser and Expo. The poll stays for good as the fallback (about 60 s and on reconnect); until the client is rebuilt it stays as it is today.
- **Kept on the device.** The reader's subject, the core, the subjects last opened and the last named answers are persisted per account (TanStack DB's SQLite persistence) and caught up by version, so the app opens on its last data at once; signing out or losing a membership removes them. Nothing is kept that the reader could not already see; it is not encrypted in the browser; where the browser has no storage the app runs from memory as today.
- **The session day is local-first, through the API alone.** The day's subject is held whole on the device; the board reads and writes it; every action is a match event with a client id and time; the durable outbox sends the same commands when it can; the UI is the same online and offline, with a queue indicator. A service worker keeps the app's shell and an opened day's code, messages and photos, so the app also starts with no connection. A queued command is stored with its contract version and the API keeps accepting it. No sync engine: a version per subject, the "since" read and idempotent commands are the sync, so "the API is the only door" holds without exception. It has **not** been tried offline, across devices or after a restart: an early throwaway proof against the mock comes before the contract is touched, and the real one on phones before it ships. **PowerSync** (through its TanStack DB collection, for session-day data only) is the named fallback if that proof fails; it would bring back two constraints: its sync rules must mirror the authorization functions (a named exception to the one door), and its upload queue must call our command endpoints. It also needs logical replication on Neon, which cannot be turned off again and keeps the database awake.
- **The app itself is kept by a service worker** (stage E, C22.7, built 2026-12-12; the plan and its journeys are [design/offline-day.md](design/offline-day.md)). `/sw.js`, scope `/app`, registered by a real production build only: `pnpm dev` and the prototype serve a worker that retires instead, since the mock server is itself a service worker and a dev server must never be answered from a cache. A web rollback to a build without a worker undoes it by itself: the worker asks the server for its own script beside every open and on a page's word, and on "not found" it sends its pages to the server and removes what it kept, once the outbox (never touched) is empty or an hour has passed. It keeps the one page served for every address under `/app` (TanStack Start's shell, written by the build as `/app-shell.html`: the area is rendered in the browser, so the page holds nothing of the person), the first script, the `/app` layout with what its own files open on demand and the data layer, and, once a day is opened, the code of every screen under `/app/pelada/$sessionId` with its sheets and message areas, and the faces of the group's players. The build writes the lists from the bundle's own graph (`apps/web/vite/offline-worker.ts`), so a new screen or sheet of a day is listed with nobody editing one. It never keeps anything under `/api/` but a photo by id: rows and answers belong to the device store, which reads them under `access`. **The worker's code and the release it serves are two things**: a new release is fetched whole into a cache of its own and set aside, and takes over only at an open (a navigation into `/app` with no page of the app alive, or a reload the app itself announces: back in front after thirty minutes away, or a screen whose code the server no longer has; a plain reload inside the one open tab is not one), with nothing waiting in the outbox, no held day live and the server in reach. Never by a prompt, and never under a screen in use: a release that changes what the device keeps (`keptFormat`) reads its subjects whole again, which with no connection would empty the day. A day is held from when it is opened until its row says finished (`@/lib/offline/held-days`).
- **Built once, switched once** (the owner, 2026-12-09): no interim poll pace, no outbox in memory first, no signals through the poll first; screens move to served history area by area, then the live read and write path is built beside the old one and one pull request switches it and deletes the old layer. No flag leads back to whole lists: the way back is rolling the web app back while the old lists still answer. The contract tests return for the new reads only (who may read what), an exception to the no-tests rule (confirmed by the owner on 2026-12-09; `AGENTS.md` says so from the read API's step). Outbox depth, refused replays, forced re-reads and signal delay are counted in production.

Rejected: own Server-Sent Events endpoint (Vercel's WebSockets were ruled out as this on 2026-12-09); a sync engine for all data; ElectricSQL (its team joined Neon in 2026-08 and its cloud is winding down) and Zero (no offline writes) for the session day; Neon Realtime for now (beta, not in South America, needs irreversible logical replication), named as the engine to look at again for the read half once it is generally available in sa-east-1 with on-demand loading and persistence in its TanStack DB adapter ([design/data-loading.md](design/data-loading.md), section 9); an online-only board; stored projection tables (reopened only by name, once the worker exists, for a named query whose cold answer passes 300 ms at real volume); parameters on all 39 lists with projections left in the browser; one list request per resource of a subject; named queries as the only read.

**Verified on 2026-12-09** (each product's own pages): TanStack DB is a release candidate (latest 1.0.0-rc.1.7, no stable 1.0); its sync interface for an adapter of our own is in the installed version; SQLite persistence (browser OPFS, Expo) and `@tanstack/offline-transactions` are shipped but not installed or tried here; PowerSync's docs label its TanStack DB collection Alpha. **Unverified, to prove before the contract changes**: that the library's persistence wraps an adapter of ours; the outbox across a restart and several tabs; optimistic transactions with several commands in flight on the match day; the signal vendors, known from their own pages only.

## 10. The mock phase

**What is true now (2026-12-07, docs/backend.md):** the mock is the default build. A build with `VITE_PROTOTYPE=0` starts no mock server: the app's own server answers the contract from Postgres, running the handlers of `@repo/mocks` one command at a time on a private copy and storing the difference (the interim store). Sign-in there is real (email link, Google; docs/backend.md, "Sign-in"); there are no personas. Since package 7 (2026-12-08, docs/backend.md "Typed store") that store is a table per resource with foreign keys, append-only histories and per-group locks (writes to different groups run at once), and every list, file and change answers by the four read rules ("Who reads what" below); the generic `store_rows` is kept current beside it until release N+1.

- **The UI only calls `@repo/api-client`.** Mock Service Worker handlers in `@repo/mocks` answer, including delays, errors and permission denials. The handlers validate input, enforce permissions and entry policies, and are idempotent on the command id.
- **Fidelity is split on purpose:**

| Part | Fidelity |
| --- | --- |
| The contract and Zod schemas | Exact: the specification the backend must satisfy |
| Domain logic in `@repo/domain` (balancer, competition engine, policies, ledger arithmetic, projections) | Real; the backend imports it unchanged |
| Mock storage, auth and sync internals | Deliberately crude, **not a reference** |

- **A served answer is as fresh as the last time it was asked** (owner, 2026-12-11): a state that changes on the server (a game starting, a goal, a day finishing) reaches a screen that holds an answer at its next refresh, the same refresh that brings any other change; no screen works it out on the device to arrive sooner. Signals (stage C) shorten that wait for every screen at once.
- **A count says the whole, not what is drawn** (owner, 2026-12-11): a list that loads in pages shows the true total of what it lists (every pelada of the group), never the number of cards loaded so far; the total comes from what the device already holds or from the served answer, and loading more never changes it.
- **Reads wait for their data** (built at the switch, 2026-12-13; section 9, [design/data-loading.md](design/data-loading.md)): every read hook in `@/lib/data` waits for the subjects it reads (`useReady(...subjects)`), or for its named answer or history page, so a screen suspends instead of reading "still loading" as "does not exist". Nothing reads a whole list. The `/app` route's loader asks the reader's own subject beside the screen's code (`warm`); a screen holds the subjects it reads (a group's core, a day, a championship), and the shell reads ahead, when the page is idle, the days and championships the shown group's home most likely leads to; a link to a day or championship asks its subject on hover, touch or focus. A failed read shows a retry where it is read (`DataBoundary`, `RouteError`); public pages ask named queries only, under one page-wide skeleton (`DataGate`). The mock answers subjects, versions, the "since" read and every named query with the same domain code, so both builds keep one read path.
- **Frames open at the press** (C28.2, 2026-12-15): what a tap opens (the player panel, a side view, a sheet, a drawer) draws its frame at once, with its title, close button and actions, and what it reads waits inside it under a skeleton shaped like the body, so nothing blanks the screen, freezes it or jumps when the data lands. The frames carry the boundary: `Sheet` and `Drawer` bodies and `SideView` (its `skeleton` prop for the shape) wait in their own `Suspense`; a title not known yet is `undefined` and drawn as a bar. The shell's side hosts fall back to `SideLoading`, and the player panel to its light `PlayerFrame`, only for the time the code arrives, which is read ahead on idle and on intent. Code split with `lazySheet` still slides in only once its code is there (`fallback={null}`); the press itself preloads it. The skeleton primitives are `@/components/ui/skeleton` (`Bar`, `Block`, `Loading`, `TitleLoading`). A screen already does this through the `/app` outlet's skeleton.
- **The last answers of named queries are kept on the device**, per account, by `@/lib/offline/kept-answers` (its own IndexedDB database; the named-query client only hands answers over and takes them back). The `/app` loader waits for the keeper's code (the data layer every screen needs), so it listens before any screen asks, and then for the answers to be put back, 300 ms at most: the one thing it waits for. A copy put back is stale and is asked again at once. An answer is kept under the account signed in, and only while the server would still give it: when the account's role in a group changes (its own subject says so), at a start with a connection and when a subject is lost, the keeper asks the server again for the answers concerned (`confirmKept`) and removes what is refused; it never decides that from the device alone ([design/offline-day.md](design/offline-day.md), section 8).
- **Signed-in routes render client-side** in the prototype; public pages are server-rendered from seed data there, and in the real build from the API's named queries (`api-link/ask.ts`).
- **Seed and personas**: named seed scenarios and an "act as" switcher (organizer, player, guest, goalkeeper), plus any member of a real group imported from an earlier app (`packages/mocks/src/macacos`, with real names and photos, so the prototype must not be public). The organizer persona is an admin of every seeded group.
- **AI inside the app is not built.** What exists is agent access: an MCP endpoint with OAuth where an agent acts as the person through the same commands (docs/backend.md, "Agents"). A model only ever proposes or sends commands, validated like any other.
- **External providers are simulated** inside the mock (a player confirms their own Pix; `verifyIdentity` passes at once; an invite's phone step takes any code). Only the prototype simulates them (`simulatedChecks` on `createMockBackend`, on in the browser only): the real API refuses both commands with the code `simulated` (C23.6, unless `SIMULATED_CHECKS=1`, never in production), takes a signed-in account where an invite asks for a phone, and the screens there do not offer them; an organizer records what reached the pot. The backend puts each provider behind a port of its own (payments, identity verification, messaging, signals); only signals' exists in code (C22.4).
- **One switch**, `VITE_PROTOTYPE` (on by default): off, the mock server does not start and `/dev` answers 404. The app imports `@repo/mocks` by value only as `@repo/mocks/ids`; the server and seed load through one dynamic import in `@/lib/data/backend`.
- **Unfinished areas follow it** (C23.7, `@/lib/unfinished`): the notification switches, identity verification and court bookings are shown in the prototype and hidden with `VITE_PROTOTYPE=0`, each overridable by its own `VITE_SHOW_*` for a preview. Hidden is hidden for every group (`AGENTS.md`, one experience in every group): the screens answer not-found, shared screens drop the blocks and say what is true. The API keeps the same areas closed (C24.11, `open` on `createMockBackend`, one variable per area such as `OPEN_BOOKINGS`, opened in the prototype exactly when it shows the area): a closed area's commands are refused with the code `unavailable`, except giving something up (cancelling or declining a booking), so nothing stored is ever trapped. Where sign-in is real, the `phone` trust signal (a claimed profile) reads as a confirmed account, and an invite's requirement is not offered: every link asks for an account.

### Who reads what

**Decided by the owner on 2026-12-10, built (C24.6).** Four rules answer every read, in `@repo/domain` `read-rules.ts`, applied by the API to every list, file and change (`@repo/mocks` `list-as-read.ts`, which the money and trust suite runs too) and by the named queries to what they serve. Nothing is read that no rule allows. There is no switch and no second mode.

1. **A group's data is read only by its members.** Its days, matches, money, media, calls and its own record of each player. Some of it only to roles inside it: ties to `ties.view`, drafts to who may make them, everyone's payment claims to the caixa's managers, invitations to the roster's managers.
2. **What is about you is yours**: your own record in every group, your invitations, your payment claims, what you posted, your games and the events you take part in, a career in a group you left and a day played as a guest or a hired keeper (the last two by query).
3. **What an organizer published is read by everyone**, signed out included: a published championship's page, and the venue directory with its agenda. A group's championship is published when an organizer gives it an address, not by being created; without one its page opens to its group alone, by any link (the owner, 2026-12-11). An open championship is published from the start: since C27.2 its creator gets a group made for it, as its organizer (decision 5 of docs/design/person-player.md), and it is created with its address. Rows from before, of no group, stay published.
4. **A Person's minimal card** (names and the shown photo) **is read by any signed-in person; the full profile only by members of a group in common.** Playing one pelada as a hired keeper or a guest opens no profiles, in either direction.

A day someone from outside was hired to play through a call is theirs (rule 2; C24.5, C24.21, C24.24): they read that day's own rows alone (the day without its court cost, its matches and their events, teams, answers, next match, tally and polls, where they vote too). A player hired for an outfield spot always; a goalkeeper only when the group opens the day to its hired keepers (the owner, 2026-12-10: `keeperView`, off by default, set by an organizer under Autorizações), and with the switch off his job alone on every path, by subject too (the owner, 2026-12-11). Answering "in" opens nothing by itself. Never its media or money, nor any other day of the group.

Whatever else applies, **a group's assessments and records never leave the group** (attributes, playstyles, standing, ratings, reviews, ties, money). Outside a group its rows read as its face (name and picture; not its usual days, the owner, 2026-12-11). A person's code and the day they come of age are theirs alone; each contact channel goes only to its audience. There is no access list and no public or private profile setting; one is added only if someone asks. Postgres row security comes after beta.

The people of these examples: Ana organizes Quinta, Bruno plays there, Carlos was hired once as Quinta's keeper from outside, Duda left Quinta, Edu is signed in and plays only in Sabado.

- **Ana** reads all of Quinta, ties included, and Bruno's full profile with the contact he shows to his groups; never his code.
- **Bruno** reads Quinta's days, matches and caixa as the caixa's visibility says, but not its ties or the board's drafts. He reads Carlos as a card, with what Quinta recorded of him, never Carlos's contact or birth date.
- **Carlos** reads the day he was hired for (its facts, his fee, the organizers' contact for the job) by query, and his own record in Quinta. If Quinta opens that day to its hired keepers, he also reads its matches, teams, answers and polls, votes in them and sees its tabs, never its caixa or media; if it does not, the day is not there for him on any path, only his job. He reads Quinta's people as cards, and nothing else of Quinta.
- **Duda** reads her own record in Quinta and her career there by query, never Quinta's days after she left or its people's profiles, unless she shares another group with them.
- **Edu** reads Sabado whole, every published championship and the venues, and Bruno as a card only where something he reads names Bruno (an open championship, an invitation). An invitation from Quinta shows him Quinta's face, not its fees or rules.

### Handoff to the backend build

The backend is built from the contract, `@repo/domain` and this file; the frontend is a consumer to keep working, not the specification. The contract tests in `@repo/api-client` were meant as a black-box HTTP suite that runs against the mock now and the real API later; they are parked while prototyping and stale (`AGENTS.md`).

### What the mock fakes

This list is a backend requirement list. Everything here is crude or missing in the mock and must be real in the API.

- **Transactions and concurrency.** A command that fails half-way can leave partial writes; two admins editing one roster are not serialised beyond compare-and-set.
- **Read scoping.** Every list returns every row to anyone; scoping is done by the screens. The API answers every read by the four read rules ("Who reads what" below). The sensitive cases, as the rules apply them; those the API does not cut yet are marked:
  - **Ties** between players: only to whoever has `ties.view`.
  - **The caixa**: ledger rows and attachments by `LedgerSettings.visibility` (own, the pot's spending, everything). Ledger rows are cut by the API in every read (a list, a subject, "since", a history page, a command's `wrote`) by the one rule the caixa's answer and the screens follow (`ledgerSeenBy`, C27.4): under the pot's spending, one's own entries, what the pot spent and the opening, never an expense between other players; a reversal travels with what it reverses. A receipt goes where what names it goes (C27.5): to whoever is sent an entry or a payment claim that names it, and to whoever uploaded it, nobody else; it is written before what names it, so it travels with that entry or claim, and a reversed or replaced entry keeps its receipt as it keeps its place. Its file follows its row: a download refused is answered as a file that does not exist, and a signed read from the file store is made only after that check (a signed address, made per day, stays usable until it ends).
  - **Reviews**: a review's `reviewerId` (and its row, with `about`) only to its author and to `reviews.view` in its group; to the rest of the group only the projections (`reviewSummary`, `reviewTrend` without points of fewer than three reviewers); nothing outside the group; nothing about a minor to anyone but organizers. The API cuts it in every read, the list and the subjects by one rule (`readsReview`, C27.6).
  - **Invite links**: an invite's row only to who hands links out (`session.manage`), on the list and the subjects by one rule (`readsInvites`, C27.7): its id is the link's code. Anyone else joins by a link they were given, through the invite's own query.
  - **Ballots**: a person their own vote or ballot, and everyone who may read the poll what all of them add up to, computed by the server on every read and never stored (the tally, or `bestOf` with each voice's part); never who voted for whom, organizers included, open or closed. One rule on every path (`pollAsRead`, C27.9): the subjects, a "since", a command's rows, the list. The screens read the server's count (`tallyPoll`, `bestOfServed`, `pollWinner` take it from the row). A ranked vote shows everything (scores, first places, each voice's part, the counts) only while each voice has two ballots or more; otherwise every reader, the voter included, is sent the combined places alone (`bestShown`, the owner's decision 60, C27.21), so no part is one person's ballot and none can be worked back from the rest. With exactly two organizers each can still deduce the other's ballot from their own: accepted. A group of fewer than two organizers has one voice (the owner's decision 68, C27.24): its lone organizer's ranking counts as any player's, there are no parts and no "Organizadores" or "Democracia" views, and the ranking with its scores shows from `oneVoiceShownBallots` ballots in all (3: with two, each voter would work out the other's; the owner, 2026-12-15), the order alone below. The voices are counted with the organizers the group has (`Group.organizers`, a server-only log of how many it had and since when, written after every command that writes one of its Players): now while a vote is open, and fixed when it closes (a closed vote's `voices`, stamped by `closePoll` or by the deadline's close with the organizers at its deadline), so a role changed later never changes a closed vote. A vote with no line in force at its close (closed before the log, an imported day) is counted with two voices, as it was: never guessed. A championship of no group has no organizers: one voice. An organizer is someone who organizes now (`inCharge`): one whose Player is held by a request to be erased organizes nothing while it waits, so the log counts them out, and in again if they cancel; a vote that closed in between keeps the count it closed with, as any closed vote does. The log and the stamp are row shape 14 and written once the API writes that shape (`OpenAreas.voiceCount`, from C27.25, whose row upgrade `20261215_organizer_logs` starts every group's log at its run). A build with the count shut that serves after the logs exist (the release before, until promotion, or after a rollback) changes roles without a line: the next write here that touches the group's Players adds it, from then, and a vote closing in between counts the line before. It never shows more than the rules allow either way. The row also carries `result.best` for the web app of f849ab12, scores and counts at 0 while the order alone shows (`bestOfBefore`): optional in the contract from C27.25 and still sent, since the web app of the release before it parses it as required; the release after C27.25 may stop sending it.
  - **Personal data**: never a minor's; an `adultFrom` and a person's code to its person only; of a birth date only its year to a group in common, enough for an age, and the whole date to its person and to who keeps an unlinked Player's record (`roster.edit`); height, weight and country to a group in common (rule 4); attributes and their edit log to the group. Enforced by the API (`playerAsRead`, `personAsRead` in `read-rules.ts`).
  - **Contact**: each channel (WhatsApp, phone, Instagram) only to its audience (`nobody`, `groups`, `network`) as `contactRelation` defines (shared groups, plus the people of a group the player is booked to play for while that session is scheduled or live). A minor's contact is never stored (`setContact` refuses it). A contact phone is what the player typed, not the verified phone. A list cuts every channel to the `groups` audience for a group in common and drops the contact from a card; the booked clause, and a channel shown to the network, hold only where a query serves the contact (`keeperJob`, and `contacts` for any screen: the network only to whoever may read the person's network card).
  - **The network card**: an outsider applying to a call is judged on `networkCardOf` (days played, show-up, groups, verifications, vouches). It goes to the player, to a group in common, to whoever runs the calls of a group they answered, and to whoever runs calls anywhere once they post that they are free (`readsNetworkCard`); anyone else is answered as for an unknown id. The API serves the card, never the rows behind it, never another group's attributes, ratings, ties or money, nothing about a minor. For an outsider, "games" in a policy are days played.
  - **"Free to play" posts**: only to organizers (`call.manage` somewhere); refused for minors.
  - **An open call asked for by id** (`callSessions`, `callCompetitions`): to its group, to whoever it names (in any state of their answer) and to whoever the feed offers it (`readsCall`); anyone else is answered as for an unknown id. Of the group, an outsider deciding is told only the totals that help decide (the days it finished, the people it hired for them), never its detailed record (the owner, 2026-12-11).
  - **Usual days**: a group's own (rule 1). The venue agenda tells them only to the group's members and the venue's managers, and a group's face goes without them (`slots` is optional on `Group`, absent on a face; read through `mainSlot` and `usualVenueIds`). A championship a group has not published is named on the agenda only to the same people.
  - **A person's history across groups** (`/app/voce/estatisticas`): the API serves a person their own history and never another group's rows or another person's cross-group history.
  - **Finding people**: the search runs on the server (by name or code, rate-limited, the same answer for "does not exist" and "may not be reached") and returns `PersonCard`s only. An invitation goes to its group's organizers and the person invited. A `code` is returned only to its owner and minted by the server.
  - **Media**: a pelada's to its group alone, never to someone hired for the day (the owner, 2026-12-11); a championship's to its group and its teams' players. A team's picture is a group media file that whoever may see the team must be able to read, without opening the group's other files.
  - **Team drafts**: only to whoever may operate the board (a championship's: whoever manages it). Enforced by the API (`read-rules.ts`).
  - **The invite page** (C24.3): while the link is open, someone signed in holding it sees who is confirmed for its session as minimal cards (rule 4: names and the shown photo, no ids), and nothing else (no profiles, history or money); a card's photo is fetched by its id alone (`readsCardPhoto`). Access to the pelada comes from taking part in it (rules 1 and 2), not from the link: a closed link answers its state, and to a member of the group or someone who answered for that day also which pelada it is, so closing the link takes nothing from them. Their own place only for a player who is the asker.
  - **An outsider playing a session** (a hired keeper, someone from a call): its overview, matches and plain team lists; never the group's players' attributes, ratings or its list of sessions. A player hired through a call reads them always, a hired keeper only where the group opens the day (`keeperView`), and their job by query otherwise; with the day, its polls (they vote in them), never its media.
  - **Bookings**: a pelada's name and a booking's note only to that group's people and the venue's managers; the price and who asked only to managers and the group's organizers (`seesBookingPrice`). Not cut by the API yet: the agenda's bookings are the directory's (rule 3), and court bookings are a closed area in production.
- **Authentication and sessions.** The actor is a header the client sets. No login, OTP delivery or guest session.
- **Link-in guests.** A request with no actor may answer for, or claim, any unclaimed profile. The real API binds a guest to the browser that joined and never accepts this.
- **Payments.** A player confirms their own Pix to the pot, standing in for the provider's webhook (the prototype only: the real API refuses it, `simulated`). No splits, settlement or refunds.
- **Files.** Uploads are a `PUT` of the bytes, kept in browser storage. The real API hands out signed upload URLs, checks and re-encodes what the bytes claim to be, scans them, transcodes videos to one playable format and makes posters itself, derives photo sizes, and removes uploads nothing refers to.
- **Multi-device sync, offline and conflict detection.**
- **Outbox, background jobs and notification delivery.** Reminders are a button.
- **Real-time signals.** A `BroadcastChannel` reaches tabs of one browser only, with no reconnect or tokens. The real adapter must read everything again when it reconnects.
- **Geocoding** goes from the browser to OpenStreetMap's public Nominatim (section 21); the backend replaces it with an endpoint of its own.

Real in the mock: input validation, command authorization, the entry policy with logged overrides, idempotency on the command id, compare-and-set, and the append-only rules of the match log and the ledger.

## 11. Competition engine

The engine is ours, in `@repo/domain`: pure functions over matches, the match log and rulings. Open-source libraries are only references and test oracles.

### A championship is a list of stages

A competition holds its teams (the shape of a session's board team, so the same board manages them) and an ordered list of **stages** (`kind`: `league`, `groups`, `knockout`, `swiss`, `doubleElimination`), each with its **entry** (where its teams come from), seeding and rules.

- Points (win, draw, loss, optional shoot-out points) and an ordered **tiebreaker chain** belong to each table stage. A tie nothing breaks is never broken by chance in a projection: rows keep a stable order and are flagged; a cut line inside it leaves the place undecided until a ruling draws lots.
- **Presets are data** (`presets.ts`). Only a preset `simulateChampionship` can finish across team counts is offered.
- Every stage kind is an exhaustive `switch` over `kind`, in the domain and the screens.
- **Swiss** rounds are paired as they go, never twice against the same team, deterministic; a round is frozen once any of its games is played; a bye is a win with no goals. **Double elimination** adds `bracket` to a game's context and key suffix, so existing keys never change; it is a final stage.

### Derived, never stored

- Tables, brackets, who enters a stage, whether a stage is finished, the champion, suspensions, notices, phases and zones are projections.
- **Fixtures due** (`fixturesDue`) lists the games that should exist now; the server creates the missing ones after every command that can change them. A fixture's id comes from its key (stage, group, round, tie, leg), so generating twice adds nothing. A game added by hand (league stages only) has a caller id and no key.
- The domain never reads the clock: `now` is passed in, and the server enforces deadlines.

### Games: the plan and the facts

- A game row is the **plan**: who, round, when, where, which leg, referee, reforcos asked for it (section 18, "Reforcos"). It changes until the game is played, compare-and-set (`planMatches`).
- **Postponing** clears the time and keeps when it was and why; it is plan, not a status. Any plan that sets a date clears it.
- What happened is the **match log**. A **W.O.** is an event (`walkover`, naming who did not come); its score comes from the stage's rule and counts in tables, never in scorers, records or ratings.
- `Match.status` gains no championship statuses: every session screen reads it.
- A game snapshots both teams when it starts, so a later roster change never rewrites who played.
- A two-leg tie is settled on aggregate; only its deciding leg needs a decider.

### A level game: extra time, shoot-outs, golden goal

- **Three log lines that are not play**: `period` (extra time began), `shootout` and `kick`, outside `PlayEvent`, so `scoreOf`, `effectiveEvents`, `tallyPlayers`, `participantsOf` and the timeline never see them. A goal's `extraTime` counts only while a `period` stands. `decider` (penalties or lots) stays for a level result with no shoot-out detail. `untracked` extra time leaves the regular-time score unknown (`null`).
- **The score is every goal**, extra time included. A shoot-out never changes it and is shown apart ("2-2 (4-3 pen.)").
- **One fact per thing** (`decider.ts`): the latest unvoided `period` (`extraTimeOf`), the latest standing `shootout` or `decider` (`deciderOf`); a declared shoot-out score wins over kicks. A decider counts only while what it settles is level (`matchResultOf`), so a later goal change can make it disappear and come back.
- **Two readers**: statistics read `statOutcomeOf` (a shoot-out win is a draw for wins, ratings and records; a pelada's day table gives both the draw's point); who won is `matchResultOf(...).winner` (who stays, the win limit, knockout ties).
- **Tables**: a stage's `shootout` points (off by default) replace a draw's; the form still shows a draw.
- **Knockout ties**: the aggregate sums each leg, extra time included; if level, the last leg's decider settles it, else `betterPlaced`, else the tie waits. Screens never sum legs (`tieLevelWith`, `settleTie`).
- **A rule only prepares the screen** (`stageDeciderRule`, `sessionDeciderRule`); the log says what was played.
- **The whistle on a level score**: a championship game offers `levelOptions` (none: it ends at once); a pelada always asks (`sessionLevelOptions`). Opening the question writes nothing.
- **Nothing ends by itself**: a golden goal or a decided shoot-out is announced on "Fim de jogo", which still takes a tap.
- **`shootoutState`**: later kicks are ignored; the kick order is never enforced; a shoot-out still going has no score (`null`).
- **Kicks** credit taker and keeper (`kickTallies`; a declared score credits nobody), are never goals or rating input, and show only on the day's numbers and the match.
- **What a result says beyond its score** is worded only by `match-result.tsx`.
- **Writes**: `recordPeriod`, `recordShootout`, `recordKick`, `amendKick` are optimistic; `recordMatch` takes `period`, `shootout` or `decider` afterwards (confirmed).

Rejected: away goals; a silver goal or a set extra-time length as settings; best-of or shoot-out style as settings (chosen when it starts); the app drawing lots for a knockout tie (the organizer records the coin).

### Rulings: decisions others act on

A **ruling** is an append-only row with author and reason: a team's **withdrawal** (`annul`, `walkover`, or `byHalf`, the default: annul if it played under half its games), a **points deduction**, a **draw of lots**, a **suspension** change, a **late entry**, the **void** of an earlier ruling. Tables and fixtures read them. Confirmed first, never optimistic; taken back only by a void ruling.

### Changing the format during the championship

Played games never change. A change of stages (`changeStages`) is the one change drafted before it applies, with an **impact preview** (games kept, discarded, created; tables before and after) from the same projections. Unplayed games that no longer fit are discarded, so they can come back. Confirmed first. `stagesProblem` returns typed codes; a draft the simulation cannot finish is refused.

### Scheduling

- **A championship starts and ends at a local date and time**: `startsAt` and `endsAt` are `LocalDateTime` (fixed width, compared as text) on the championship's `timeZone` (IANA, default `America/Sao_Paulo`), never instants. The end is after the start, at most two years on (`CompetitionDates`). A date with no time is 00:00 for a start, 23:59 for an end (`wholeDayDates`). Required on `createCompetition`; changed by `setCompetitionDates` (compare-and-set). A new season keeps its source's length and hours (`datesFrom`).
- **Every planned game kicks off between them, both included**: one rule, `gameDateProblem` (`competition-dates.ts`), for screens and server; only the kick-off is checked. `planMatches` and `scheduleCompetitionMatch` refuse a new date outside; a game kept where it was is not checked again.
- **A change of dates never moves a game and is never a dead end**: `setCompetitionDates` carries `unschedule`, exactly the planned games that would fall outside (`gamesOutside`); the server clears only their date and refuses if the list no longer matches. A game played or in progress outside the new dates blocks the change.
- `clashesOf` warns, never refuses (double-booked team, court or referee, too little rest, blackouts, availability, hours, a referee of their own team).
- **Assisted scheduling** (`proposeSchedule`, `auto-schedule.ts`) never squeezes: a game that does not fit is left out with a reason. Applying goes through `planMatches`, confirmed.

### Abandoned games

An abandoned game is a match event (`abandoned`, minute optional), not a status. Its **decision** is part of the event, the latest standing: `pending` (stage stays open), `resume` (back to the schedule with its log), `replay` (counts for nothing; a new game for the same fixture, id suffix `~2`), `stands` (the score counts), `awardHome` or `awardAway` (the W.O. score). Its cards stand even when replayed; its goals count only if its score does. Confirmed and logged.

### Discipline: suspensions

`discipline` (default: 3 yellows or a red suspend for 1 game) feeds `suspensionsOf`, a projection over cards (only yellow and red, section 23). Yellows in a game where the same player saw red do not add up. A suspension is served by the team's next games with a result, in the order played, lineups logged or not. A suspended player in a logged lineup is a warning, never a refusal. A `suspension` ruling adds or takes off games.

### Registration, availability and referees

`changeCompetitionSettings` (compare-and-set) holds:

- `registration`: `closesAt` (after it nobody new joins a roster without a `lateEntry` ruling for that player), `maxPlayers` per roster (refused), `minPlayers` (a warning). A team joins only while the first stage is not complete and registration is open.
- `availability`: court **blackouts**, periods a **team cannot play** (instants), a team's **hours** (wall-clock, competition time zone).
- `referees`: names, optionally tied to a team; a game's plan carries `refereeId`; `assignReferees` proposes an even share. Fees stay out.

### History and notices

- The server appends a **history entry** (`competitionLog`) for every championship command: actor and data, never text. Organizers and the teams' players read it; the public page does not.
- **Notices** are derived: entries touching a player's team newer than their `seenAt` (`noticesSeen`, `markNoticesSeen`).

### Divisions and seasons

A **series** links competitions (`seriesId`, `season`, `division`, 1 the top) and says how many go up and down. `finalRanking` refuses ties lots have not settled; `nextSeason` proposes each division's teams; `startSeason` copies stages and rosters, confirmed. Zones are a projection (`zonesOf`).

Rejected: a bracket library as the engine; storing tables, brackets, suspensions or notices; W.O., postponed or abandoned as match statuses; deleting a withdrawn team's games.

### Building a format by hand

The Formato screen edits stages as a draft with the impact preview; `simulateChampionship` must finish it before applying or creating.

### The championship's areas

Each area has its own URL (`championship-hub.tsx`); areas a viewer may not use are filtered out before grouping. Shared links never break: regroup areas, never move their URLs (old ones redirect).

### Who plays a championship

- **`Competition.players`** holds who the organizer signed up, on a team or waiting; screens read `competitionPlayers` (it adds everyone on a roster). With no list, the rosters are who plays.
- Creating picks teams (at least three) and players from the group, none by default. `changeCompetitionPlayers` signs up or off, confirmed and logged; taking off someone on a roster is refused. Registration closes rosters, not sign-ups.
- **A championship's Times is the pelada's board** (`-shared/team-editor/board-editor.tsx`): the signed-up wait, no attendance; "Montar times" only while registration is open and no game is played. Rosters change only through `changeCompetitionTeams` (web: `editCompetitionTeams`), confirmed first.
- A new season carries over only who was waiting; players move with their team.

Rejected: rosters with no list (someone picked but not placed would be lost); the whole group by default.

### Phases

- **`phasesOf(view, matches)`** (`championship-phases.ts`) reads stages as phases: `upcoming`, `running` or `done`. Stages are not always a chain: who a stage sent on is read from every later stage whose entries name it.
- A phase's view takes `?fase=<stage id>`; none or unknown shows `currentPhase`, so old links keep answering.

### The championship's overview

Follows the pelada's: what waits on someone first, cards ordered by where the championship is (before, during, over), then media and the resenha. Every block always shows; an empty one says so or offers its first action. "Sobre o campeonato" is `Competition.description` (`setCompetitionDescription`, "Salvar", section 19). "Avalie quem jogou" is the review card with `about: { kind: 'competition' }`. The caixa card follows the caixa's visibility rules; a championship of no group has no caixa, reviews or media.

### The best of a championship

- **Resource `competitionPolls`** (`award`, `ballots`), with the session poll's `RankedBallot` and `bestOf` (section 18). Awards: `bestPlayer`, `bestKeeper`; counted things are shown, never voted. Separate from `Poll`, whose readers stay pelada-only.
- **Who votes and who is named** (`awardVoting`, `awardBallotRefusal`, server and screen): voting opens when `finished`; organizers and anyone on the pitch of a finished game vote; only those who played are named (goalkeepers for the keeper's award); nobody ranks themselves.
- **`submitCompetitionBallot`** sends the whole ranking, confirmed first; empty takes it back; the first ballot creates the poll.
- **The vote closes** (`awardVote(competition, now)`) when an organizer closes it (`closeCompetitionVote`) or `awardVoteDays` after `finishedAt` (stamped by the server when the champion is known); nothing is written when the days run out. A corrected result that reopens the championship clears both stamps. Nothing reopens a closed vote.

### A championship game is played like a pelada's match

- A game uses the pelada match's page and code (`routes/app/-shared/match/`), reviews with `about: { kind: 'match' }`.
- `correctLineups` and `recordSubstitution` take a game once it has sides, checking newcomers against the championship's people.
- **`reopenMatch` is refused for a championship game**, so "Fim de jogo" asks first there.
- The game sheet keeps the plan (when, where, postponing, W.O., abandoning, a tie's decider); results are entered on the page.

## 12. Quality gate

While prototyping (see `AGENTS.md`), a change is done when `pnpm check:branch` passes on its branch and `pnpm check` on `staging` (lint, build, type-check; `docs/operations.md`, "Checks") and it was looked at in the running app at 360, 768, 1280 and 1920 wide. Lint enforces: domain purity, no raw colours, palette classes, arbitrary values or inline style, no literal text in JSX or text props, named exports only, and no reach into collection internals.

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
| `Person` | Who someone with an account is, the same in every group; edited only by them. The actor of every command |
| `Player` | How one group sees and records someone: belongs to one group, holds the membership (`standing`), may be linked to a Person (`personId`). A Person's Player in a group is found with `playerIn` |
| `adultFrom` | A minor's first day as an adult, recorded on some rows by C20.10 and written by nothing since age is ignored; whether someone is a minor is `isMinorOn` |
| `Group` | A set of people who play together. It has no format or team size: those are its court's (`Play`) |
| `Membership` | A member Player's standing, read as a membership: derived from the Players (`membershipsOf`), never stored |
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
| `MatchTimes` | A match's planned and real start and end, as one value |
| `SessionTiming` | A day's start and duration, as one value |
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

**What is true now (2026-12-08, docs/backend.md "The backend as its own app"):** the API is its own app, `apps/api` (Hono), deployed as a **second Vercel project** (a Node function on Fluid compute in `gru1`, Sao Paulo) with Neon Postgres, and run locally as a plain Node server on PGlite in a folder (`DATABASE_URL=pglite://...`). Vercel is a named interim chosen by the owner on 2026-12-07: the app uses no host's API outside its two thin entries (`src/node.ts`, `src/vercel.ts`), so the move to the containers below is a change of deploy, made when the worker is built. The browser calls only the web app's address; the web app's server passes `/api/*` on to the API (`API_URL`) and asks it for the public pages' data over HTTP. Releases go API first, then the web app, and the API of release N serves the web app of release N-1 (`docs/operations.md`, "Deploying"). No worker or queue yet; logs are one JSON line per request on the API's stdout; the operator works through `apps/api/scripts/backend.mjs`. Errors go to Sentry (errors only, from the browser and the API, off unless a DSN is set; `docs/operations.md`, "Errors to Sentry"); of the person an event carries only the account's id (`auth_user.id` as `user.id`, absent when signed out), never a name, an email, the player id or an IP address.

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
- Real-time signal vendor: AWS AppSync Events or Azure Web PubSub, chosen by trial before the client is rebuilt (section 9; [design/data-loading.md](design/data-loading.md), section 7). KYC provider (and gov.br login); infrastructure-as-code tool; Postgres queue library. File storage is AWS S3 in sa-east-1 (the owner, 2026-12-09).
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
- **Colours are a team's shirts**: up to three, the first worn by default, the others for a clash (`wornAgainst`); no bibs. A new team takes the first `teamPalette` colour no team wears first. Adding a team with the same name and first colour as an existing one is refused. **A match keeps the one shirt each side wore** (`setMatchColours` rewrites the match's copy only).
- **A team may have a picture** (`avatar`); it and a group's (`Group.avatar`, `setGroupIdentity`) must be an image among the group's media files, checked on write (an unchanged one is not checked again). A championship with no group has no pictures.
- A **fix to a past lineup** is an appended `lineup` event (`correctLineups`), with substitutions on top. It rewrites who started, so a change during play is always a `substitution`.
- **A side changes during its match through `substitution` events** only (`recordSubstitution`, optimistic), live or afterwards, each one `LineupChange` replayed over `sideStart` by `sideNow`. None moves the board ("Fica no time", a board move, does). The server checks that whoever comes in may play and is not on the other side's pitch. A side staying on does not carry whoever was taken off. An `arrange` applies only when its slots hold exactly who is on the pitch.
- **Who counts as having played**: a side's whole squad until a substitution (`swap`, `in`, `out`: `isSubstitution`) is logged; from then on the starters and whoever came in.
- A **Lineup** is one value: formation, one nullable slot per place, bench, optional `spots`, so membership and position cannot disagree. A player may be in two session teams (a floating goalkeeper, or anyone playing for both sides of a short day), and the suggestions say so; never on both sides of one match. A championship roster never shares a player.
- **Spots and zones** (`pitch-zones.ts`): moving someone renumbers the formation; more than five in a band is refused; spots that disagree with their formation are ignored, never refused.
- **A team keeps several formations** (`team-formations.ts`): `BoardTeam.formations` stores only the ones not in use, so the formation in use is never stored twice. Read tolerantly, never refused.

Rejected: matches pointing at session teams by id (a re-mix rewrites who played); a team row per mix; team versions.

### People are seated where they play

Building teams (`balanceTeams`), a fresh lineup (`arrangeLineup`, `seating.ts`), filling empty places (`substituteInto`) and joining a column (`movePlayer`'s `join`) all seat people by one rule (`position-distance.ts`, `placeCost`, `cheapestPairing`): **their own position, else another they play, else the nearest one**, matched together at the least total cost, never one by one. Each place is the position the pitch shows for it (`pitch-zones.ts`).

- **Nobody goes in goal to save a step elsewhere**: an outfield player is put in goal only when nothing else is left.
- **Filling empty places moves nobody already there**.
- **The balancer weighs three aims** (`BalanceWeights`): level, affinities (`prefer` pairs) and positions. Keep-apart and keep-together pairs are rules no weight turns off. The weights are the generate sheet's sliders, remembered on the device, never sent through the contract. Affinities weigh nothing for someone who cannot see ties.

### Team names

A team may have no name (`TeamSheet.name` optional); nothing stores a stand-in such as "Time 2". Screens resolve a label through `team-label.ts` (worded by `@/lib/team-label.tsx`, numbered by `TeamNamesProvider`): the name, else the team's **place** from 1 (a championship team's registration order, a session team's column). **A match side keeps the place it had** (`MatchSide.ordinal`, set by `sideOf` only when unnamed). Sorting and search use the resolved label.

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
- **Lineups are never guessed afterwards**: a match written down afterwards takes the sides the person picked, or none ("score only"). `recordMatch` neither reads nor clears the next-match plan.
- In a match with no lineup, anyone at the session may claim a goal (`claimGoal`): it attributes an existing goal, never adds one. Anyone else on the pitch or whoever operates the board confirms; only whoever operates the board rejects (`claimPermissions`); a rejection wins over a confirmation.
- For "games played" in entry policies, turning up to a finished session with no recorded matches is one game.
- A match recorded by mistake is `discarded`: kept and counted nowhere. An unknown score is `null`, shown as a dash, never 0.

Rejected: a per-group or per-session recording mode; a stored score for lazy results.

### The next match is a plan

- **The proposals** (`rotation.ts`: `proposeNextMatches`, `repeatMatch`): who rested longest enters first, then who played least; ties by a stable hash (`byTurn`). Nothing starts by itself.
- **A short team is still that team**: it keeps its id, name and shirt and is completed for that match. **A borrowed player is a reforco of that match**, marked without asking (`withLoansMarked`); the board is not touched. `keepAsTeams` is true only when the teams themselves changed (a mix); the server refuses a `keepAsTeams` side that marks anyone else as a reforco.
- **A team coming in has first call on its own people**, wherever they just played. A loan lasts while the borrowing team stays on and the lender is not playing.
- **"Mesmos times" reads the board** for teams that still exist, and the last sides only for people the board places in neither team.
- **"Time de fora"**: once the people with no team make half a side (`outsideTeamNeeds`), a new unnamed team can be made of them, with `keepAsTeams` unless a side carries a loan.
- **One live match per session**: `startSessionMatch` refuses a second.
- **The plan** (`next-match.ts`, resource `nextMatches`, at most one row per session, keyed by `sessionId`): with none stored the next match is the proposal; the first change stores a `NextMatchPlan` of overrides only.
- **Resolved late** (`resolveNext(plan, input)`): while a match is played the plan is resolved for each possible result and what they share is shown; hence overrides, not two team sheets.
- **Where people stand is not who plays** (`lineups`, `standingAs`, `arrangedPlan`): while the day is played, moving people between places in Posicoes (list or pitch) stores only how that team stands, laid over whatever the rules pick; someone moved to the other side, in or out is a pick or a rest, as a tap. Only what those cannot say (another shirt, an older match) makes both sides `sides`, which the rules no longer touch.
- **Read tolerantly**: a pick for someone who left, a deleted team, a `stays` for a team that did not play are ignored, never refused. The server checks nothing in the plan against the day.
- **It lives one match**: `startSessionMatch` deletes it. The client sends the resolved sheets, so the server never guesses a lineup.
- **Written by `planNextMatch`** (compare-and-set, `board.operate`, optimistic, refused once the session is finished or cancelled).
- **Its own resource, not a field of `Session`**: it is written under `board.operate`, not the organizers' settings.

Rejected: a rotation engine that starts matches or moves people by itself; the next match as a `scheduled` `Match` (a mutable past every reader must skip); dropping session teams on dynamic days.

### The day's line

`day-line.ts` (`dayLine`, `teamLine`, `streakOf`, `teamStory`, `dayTeams`): derived, never stored; empty on a day with no lineups. A team's story is read from the sides that wore its id.

- **Who waited during a past match is never derived**: presence has no times, so who is outside is shown only for the match being played and the next one.
- **The day's table** (`dayTable`) ranks teams by the ids their sides wore; when a team kept under half its people between matches (`stable` false), the players' table leads.

### Team drafts

- A draft (`TeamDraft`, resource `teamDrafts`) is **only teams** (`BoardTeam[]`), with a number, an optional name, author, time and `context` (a session or a championship). Who waits is never stored. Only the Times tab reads drafts.
- **Its number is given once** (one past the highest standing) and never changes. At most `maxTeamDrafts` per day or championship.
- **Using a draft is `changeTeams`** (or `changeCompetitionTeams`, if `competitionDraftProblem` accepts it) against the board as seen; no "apply" command. People not present are named first and left out of the day's teams, never out of the draft (`checkDraft`, `draftForDay`).
- **A draft's team with the id of a team of the day is that team**, changed; a team of the day the draft lacks is removed. Allowed with a match live; changes only the present.
- Shared by whoever may operate the board (`board.operate`; `competition.manage` for a championship's). Draft commands are optimistic and never refetch; removing is a tombstone, so "Desfazer" puts it back.

### Rotation rules

- **Six rules** (`rotation-rules.ts`, `RotationRules`): `rule`, `draw`, `winLimit`, `leaves`, `enters`, `goalLimit`. Defaults: on a draw under winner stays the team on longer leaves (`longerLeaves`), who leaves is picked by hand (`byHand`), who enters follows the line (`line`).
- **Stored on the group and optionally the session** (`Group.rotation`, `Session.rotation`); one reader, `rotationRulesOf(session, group)`: the day's, else the group's, else `defaultRotationRules`. Nothing is copied into a session, so a day left alone follows its group. Written by `setGroupRotation` and `setSessionRules({ rotation })` (`null` follows the group again).
- **Rules only prepare**: `resolveNext` returns the sides plus `needs`, `notes` and `changes`; every tap is still a plan override for one match. Only an undecided draw and people who must still leave hold the start (`holdsStart`, `startable`); free places and a side with no keeper do not.
- **Who leaves is owed, never a side over its size**: entrants who do not fit are queued and the side owes as many leavers. A coin toss is made on the tapping device and stored, so every device agrees. A tie in a criterion is drawn by lot, seeded by the last match, and said.
- **A level match settled on the pitch**: who stays reads `matchResultOf(...).winner`, so a shoot-out or golden-goal winner stays and counts for the win limit; statistics still count a draw.
- **The win limit** applies only when a team of the board waits: the winner leaves, the team that just lost stays to play the next in line.
- **A rule that cannot apply is skipped and the screen says why** (`skipped`). A draw falls back to asking when both teams came in together or nobody can take the leaver's place.
- **Under "Mesmos times"** the people outside come in by turns, each team's own first, the losing side first, each for one who leaves.
- **Goalkeepers**: a goalkeeper is the last proposed to leave; a side filled up with no goalkeeper takes one first.
- **The goal limit** (`goalLimit`) ends a match at a number of goals under every rule, or at `matchMinutes` if that comes first. **Each session match stamps its number** (`context.goalLimit`) at `startSessionMatch`; only `setMatchGoalLimit` (compare-and-set, confirmed, before the end) changes it, so a rule change never moves a started match; a match recorded afterwards has none. **Reaching it ends nothing**: `goalLimitReached` makes the screens offer "Fim de jogo", which glows on the clock's card with no sound (only time running out sounds the horn); extra time and a shoot-out are past it. A championship game has none.
- **Words**: in the day's flow a borrowed player is under "Entra" and whoever gives a place under "Sai"; "reforco" is the word in the record of the past.

Rejected: copying the group's rules into each session; a personal sentence per player.

### Defaults

A group has no format, team size or match length (section 21, "How a group plays"). A session's team size starts from its court's when scheduled and is editable; its format is always its court's (`sessionPlay`). Match length belongs to the session (`matchMinutes`), so every device shows the same clock.

### Places

- Every match has a venue and a court. `Session.venueId` and `courtId` are the day's default place, `Competition.venueId` the championship's main venue. **More places are an optional list**, `places: VenueUse[]` (no courts meaning all); `place.ts` lists them, the default first.
- **A session match is stamped with its place** (`context.place`) when it starts or is recorded (the server fills the default), so changing the default never moves a past match. Unstamped matches read as the default (`placeOfMatch`).
- **A championship game keeps only `courtId`**: its venue is the court's.
- **Commands**, compare-and-set: `setSessionPlaces` (the default moves only while the day is scheduled), `setCompetitionPlaces`, `setMatchPlace` (session matches; a championship game moves through `planMatches`). A match's place must be one in use.
- **Still in use stays**: a court or venue named by places or by a match cannot be removed or deleted.
- On screen a place is picked as a venue, then its courts, never one fused label.

Rejected: a list replacing `venueId` (hundreds of readers and bookings would change for a rare case); copying the venue onto championship games.

### When a day is played

- **A day is a start and a duration, never a start and an end** (owner, 2026-12-11): `startsAt` and `durationMinutes` (`SessionTiming`; absent duration is not said). One pair, the organizers' word on when the day is, edited before or after it is played; there is no separate plan and record. Every screen says a day's start and how long it lasts; its end is only ever derived (`sessionEndOf`).
- **One command, `setSessionTiming`**, compare-and-set on both, refused only once the day is called off. Creating a day sends its duration (a usual day's length by default); the create form requires it.
- `startSession` and `finishSession` do not touch the pair: a tap may come late, or a day after (a day recorded afterwards). What happened on the day is its record (matches, tallies, the "Como foi" of its home), not a second pair of times.
- Rows of the release before had four times (`endsAt`, `startedAt`, `endedAt` besides the start). The row upgrade `20261211_session_duration` folds them: the real start when recorded, else the planned one, and the length of that same pair; a pair with no end, or a length no day may have, leaves the duration unsaid. The three stay known but unwritten for one release, as does that release's `setSessionTimes` (four times in, the pair stored); both go once no release before is served (backend.md, rule 2).
- Where a day's length is needed and not said (the venue agenda, when a day is over for review), it is taken as `sessionBlockMinutes`.
- The players per team of a day is a default, required when creating it; it is filled from the court when exactly one court is chosen. When it differs from what the chosen courts are played with (`courtSizesApart`), its label carries a discreet warning: a day may differ on purpose.
- A championship's daily windows for assisted scheduling are said the same way: a start and a duration within the day.

### One settings sheet for a pelada

Everything an organizer sets about one pelada is one sheet (`pelada/$sessionId/-shared/settings/settings-sheet.tsx`). **It is a form with a Save button** (one of the three exceptions to live editing, section 19): each changed part goes as its own command on Save; a refused part stays to try again; closing with unsaved changes asks first. Cancelling and deleting the day act at once, each asking first.

### When a match is played

- Four optional times (`MatchTimes`): `scheduledAt`, `scheduledEndAt`, `startedAt`, `endedAt`. One command, `setMatchTimes`, compare-and-set, checked by `matchTimesProblem` (an end needs a start and comes after it; at most 4 hours). Correcting a live match's start moves its clock. A championship game's planned start is its plan's (`planMatches`).
- A match recorded afterwards shows no played span. `minute` is untouched by all of this.

### Home and away in a pelada

A session match's sides are home and away (home first). `swapMatchSides` (compare-and-set) swaps them. A championship game's are its plan's.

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

- An answer (`answerSession`, resource `attendances`) is only "in" or "out" with a time. **The waiting list is derived**: confirmed and waiting come from the order of answers and `capacity` (`rosterOf`); dropping out and coming back goes to the end. A booked place (a hired goalkeeper, section 22) is confirmed on top of the capacity. So a count against the capacity counts the other confirmed only and names the booked apart (`fillOf`: "16/16 + 1 pela vaga", never "17/16"); the list is full, and a new "in" waits, only when those others fill it. A named answer that counts a day's confirmed beside its capacity (`sessionBrief`, the history's days, `callSessions`, `invite`) says how many of them are booked (`booked`, optional: absent from an API before it, read as none), so every card reads like the list. `capacity` absent means no limit.
- Players answer only while the session is scheduled; an organizer may answer for someone on a live or finished day too, never a cancelled one. An organizer answering for someone the entry policy would refuse is an override, logged.
- Presence is `markPresence` (optimistic); answers are optimistic as section 9 says. A confirmed answer counts as present until someone is marked absent.
- Someone who joins by an invite link becomes a member of the group (section 20, "Members and how they pay"). A group invite leads to the group's next session.

### Skill and friendship

- **One scale, 0 to 100.** Attributes live with the player in the group (`setAttributes`, optimistic, or `saveAttributes` for a table's bulk save). A group of attributes is one number or its details. Absent means unknown, never zero.
- **The overall is stored: one number per player, the same at every position** (`Attributes.overall`). It is the organizers' word on the player's level; the groups say where they are stronger and weaker. A number moves only by its own control: the overall's slider sets only the overall and never moves a group; a group never moves another group; a detail moves only its own group. The one link is the editor's choice (`AttributeLink`, never stored): in "Geral fica" (`keep`, the default and first) moving groups or details never changes the overall; in "Geral acompanha" (`follow`) each such move sets it to what the groups add up to at the player's position (`computedOverall`, their weighted mean). Screens with no such choice (the table, the Régua) keep it.
- **Every reader reads the stored overall** (`overallOf`): the Nota, the balancer, rankings, the Régua, risers and fallers. The computed one is only the fallback while none is stored (a player rated by groups alone, a history snapshot from before it was stored) and the hint the editor shows beside a stored overall that differs, with a button to take it. Changing a player's position changes neither. Every write of attributes stores one (`writtenAttributes`): the one sent, else the one stored (nothing takes it away, and a tab from before it was stored sends none), else what the groups add up to (a client that sent groups alone). **A player has an overall from their first rating** (decision 9b, the owner, 2026-12-12): in the editor, the first group or detail rated on a player with none stores the typical player's (`neutralScore`, where the overall's slider rests), whatever was rated first; "Geral fica" then holds it and "Geral acompanha" moves it, as for anyone. So no screen shows the groups' sum standing in for a stored overall: the computed one is only the hint beside it and old history. A player never rated has none and stays unknown. A review's main score is its own field, never inside its attributes. Starting a player from someone else (`copiedAttributes`) takes their attributes as they are with their overall stored, any group they lack at that overall.
- **What ratings are for, and their scale**: attributes exist to build fair teams (the balancer reads the Nota, which starts from them, or by hand); they are not a public ranking. Organizers set them; peer reviews inform the Nota and the organizer, never the attributes. The scale is **relative to the group and deliberately narrow**: a typical player around 72 to 76, the group's best around 85, 90 and above almost never. 5 points is a difference seen over a match without one dominating; 10 is the typical player against the best. The swap test: if swapping two players between teams would not change the game, their numbers are close; an 85 and a 65 equal two 75s. A professional's numbers give a player's shape, never their level. The number stays relative to the group, with the place in the group shown beside it (`PlaceInGroup`); meaning across groups is a later product decision.
- **The guide and the aid** (`-shared/skill/attribute-guide`, loaded on demand): the guide says the above behind a "?" wherever attributes are rated or shown.
- **Rating a whole group is done on a scale** ("Régua", `-shared/skill/rating-editor`), which edits the attribute table's draft and writes nothing itself; every gesture is one move (`setOverall`, or `editGroup` keeping the overall). `fitToBand` is the one action that moves many players: asked first, order kept, it shrinks distances, never stretches them.
- **A draft knows what it started from.** When someone else saves a drafted player meanwhile, the save bar and the scale say so, and the organizer keeps theirs or takes the saved one. `saveAttributes` stays last write wins per player, both saves in the history.
- An unknown player balances as `neutralScore` (typical, not weak) and is shown as having no score. An unset slider rests there too.
- **The rating** ("Nota", `computeRating`) blends attributes, peers (each reviewer's latest main score, section 26) and results. Results move a player around their attributes within a cap; winning half the games moves nothing. It stays beside the overall.
- **Friendship is evidence for a person to judge**, not a score (`closenessOf`). The balancer treats "apart" as a constraint and "together" as a weighted preference.

Rejected for the scale: numbers derived from an order (one drag rewrites many players and floods the history); stored either-or comparisons; a continuous axis placed by pixel.

### Affinity is three levels

A tie (`Tie`, `setTie`) is `together` (a preference), nothing said (no row), or `apart` (a constraint). Only `ties.view` sees ties; only `ties.edit` changes them.

Rejected: a score or slider; a fourth level splitting "avoid" from "never".

### Who a player is

- A first name, an optional last name and an optional display name (`nickname`). Nothing stores a joined name: `fullName`, `displayName` derive it.
- The player's own facts are all optional; organizers may fill them in on a Player nobody is linked to (`updatePlayer`); the person edits their own (`updatePerson`).
- **A birth date is as precise as it is known** (`BirthDate`: year, month or full date). An age from a partial date assumes the latest possible birthday, so nobody is taken for an adult early (`ageOn`).
- **Age is ignored for now** (C24.2, the owner, 2026-12-10; it replaces C20.10's rule of 2026-12-08). Any age may use the app, and the app treats nobody as a minor. One question decides it, `isMinorOn(player, at)`, and every rule that protects a minor asks it: those rules stay written for whoever is a minor (sections 7, 10, 18, 22, 24, 26), and today they apply to nobody. An age rule comes back by answering that question, once the legal consultation (ECA Digital, Lei 15.211/2025; LGPD art. 14) has set it. What was recorded is a record, not a rule: `ageBand` (`teen` for whoever was under 18 when they signed up or was recorded as a minor) and C20.10's `adultFrom` on some rows, which nothing writes now and which only its person reads, since it tells a birthday (`playerForOthers`). Sign-up asks a birth date and keeps it, at any age.
- **A public page names, and offers no way in** (E4). A row served to a stranger there is a name and nothing else: no contact, photo, code, age or Person, and its `ageBand` is `withheld`, never stored (`stored()` refuses them), so nothing offers to claim it. Contacting or inviting that person goes through person search (`reachOf`), which reads the stored row: a shared group or their code.
- `addPlayers` takes all of it, attributes needing `ratings.edit` besides `roster.edit`, and the role (absent: `member`); billing starts not set (section 20, "Members and how they pay").
- **A position is optional and never assumed**: a player with none is an outfield player of no line (`lineOf` gives none, the computed overall is the mean of the outfield groups, sorts put them last). `updatePlayer` (or `updatePerson`, for their own) clears it with `position: null`.

Rejected: one `name` split on spaces; a club as a link to a team in the app.

### A player's photo

- **Standardise the output, not the input**: the client frames a square and encodes one standard (`photoPixels`, WebP or JPEG, at most `maxPhotoBytes`).
- The API serves only the fixed widths `photoWidths` (`GET /api/v1/photos/{id}?w=`); any other `w` is refused.
- **A photo belongs to the player** (`Photo`, resource `photos`), uploaded by someone allowed to edit the player; `addPlayers` checks a photo was uploaded for that very id. Set with `photo` on `addPlayers`, `updatePlayer` or `updatePerson` (`null` removes). Photos are immutable, so URLs are cacheable forever.
- **Never a minor's**: `mayHavePhoto` gates the editor and the API; `shownPhoto` gates display.
- Read scoping: the API serves a photo only to whoever reads its player, and to someone reading a card only the shown one (`read-rules.ts`). Open: re-encoding uploads, dropping photos never set.

Rejected: photos as group attachments; any `w` the client likes; a thumbnail uploaded by the client.

### The overall's rise or fall

Every attribute edit is logged (`attributeChanges`, append-only, with the caller's `changeId`): before, after, who, when. The membership keeps only the current attributes. `addPlayers` logs nothing: a first rating is not a change. The last move (`lastOverallChange`) is projected from the last two snapshots (their stored overall, else what their groups added up to at the player's current position); it sits beside the organizers' overall, never beside the rating.

Rejected: a stored diff or "previous attributes" field.

### Attribute snapshots

A snapshot is a reading of the `attributeChanges` log (`historyOf`), nothing stored:

- One snapshot per player per save: lines sharing a `batchId` were one save (`saveAttributes`, a table's bulk save: one command, all or none). Live edits with no `batchId` are grouped by time (`editBurstGapMs`).
- A snapshot's diff is against the previous snapshot only, per number, `null` where either side is unknown. Diffs are never accumulated. A row edited and put back is still saved, with a zero diff.
- The history starts from the first line's `before`, dated when the player joined.

Rejected: a separate snapshot resource; one batch for everyone in a table on every save; accumulated diffs; per-cell saves in tables.

### Statistics read peladas and championships

`groupStats` counts a group's championship games beside its peladas. Its unit is an **occasion**: one pelada, or one calendar day of one championship's games in its time zone (`occasionsOf`). Only games whose goals count are read (no W.O., award or replayed game). Tallies, presence, polls and "winner stays" stay pelada-only. The group's, a pelada's and a championship's numbers are one projection and agree; `playerHistory` is the same input from one player's side. Group insights (`useGroupInsights`) read finished peladas only, so a board tap recomputes nothing. A person sees only their own numbers across groups.

### Minutes played

A match's length is `endedAt - startedAt`, only where both were seen (`timedMinutes`), extra time and a shoot-out inside it. `matchMinutes` is never read as a duration. Each player of a timed match gets its whole length. Rates per goal or assist divide by timed games only and are `null` with nothing timed.

Rejected: the planned length for untimed matches (a guess shown as a fact); minutes from substitution minutes.

### The logging review

`loggingReview` (`logging-review.ts`): a pure projection for organizers of what to complete or check in a pelada's or championship's log, with a 0-100 score. Nothing is stored.

- **Judged against the level the organizer chose** ("Detail is derived"): a detail nobody started is a suggestion (`info`, never counted); a detail logged in some matches and missing in others is a gap (`warning`); a contradiction is `danger`.
- **Logging more never lowers the score**. A day to come has `null`.
- A championship is not judged on tally, presence or lineups.
- Fixes go through existing commands.

Rejected: a stored completeness flag; a per-group logging mode to judge against.

### The best of the session

- The `bestPlayer` poll holds **ranked ballots** (`submitBallot`, the whole ranking, confirmed first; empty takes it back); `bestGoal` keeps one choice per voter (`castVote`).
- **Who votes**: the group's organizers and anyone at the session; only those there are ranked; nobody ranks themselves. Voting opens when the session finishes; the first ballot creates the poll.
- **Points by place** whatever the ballot's length. **Two voices** (`bestOf`): organizers' ballots averaged into one voice, the players' share growing with their ballots, never past 80%. Each ballot's voice is stamped by the server when cast.
- Ties share a place; a shared first crowns nobody (`bestOfWinner`). Individual ballots are never shown.
- Statistics read a closed poll's winner (`pollWinner`).
- **A day's polls close by themselves 48 hours after the later of the day's end and its finish** (the owner and the coordinator, 2026-12-11; C25.15), so a day finished days late still gets its 48 hours. The deadline is stored on the poll when it opens (`closesAt`, `pollClosesAtOnOpen`; row shape 10, learned one release and written by the next). A poll opened before that has none: its deadline is 48 hours after its day ends (start and duration; a day with no duration ends at its start), derived, so it moves with the day's times while open, and such a day finished past it has its polls closed at once. An organizer may close them earlier (`closePoll`, confirmed first, asking first: nothing reopens a poll).
- **The close is written, not derived**: only a write moves the day's history, so the answers counted from it change and a device holding one learns it. A vote past the deadline is refused even before the close is written (`pollTakesVotes`). The server writes the closes in the request path, before answering (`closeDuePolls`: the mock on each request, the API at most once a minute per reader, `apps/api/src/polls.ts`), only in the groups the request's reader belongs to, never one they may not see; idempotent, and two racing requests write one close (the write lock orders them). Not on a schedule: Vercel runs no worker. The polls open at that release closed through the row upgrade `20261211_polls_closed`, votes as they were. A championship's vote (`competitionPolls`) is separate and unchanged.

Rejected: Borda over the whole roster; the organizer's ranking as decisive or as display only.

## 19. Live editing: realtime, ways back and toasts

Everything is assumed live: several organizers may manage the same session. **Management edits have no Save button, draft or leave-blocker.** Forms that create something still submit. Three exceptions, asked for by the product owner: a player table's attribute edits are a draft saved together (section 18, "Attribute snapshots"), a pelada's settings sheet is a form with a Save button (section 18, "One settings sheet for a pelada"), and an about text (a pelada's or a championship's "Sobre", section 23) is a draft that ends with "Salvar" or "Descartar", where leaving the screen with changes asks first: a write-up is composed, not tweaked, and half a paragraph must not reach everyone.

### Writing and reading together

- **One ordered write queue per client**: commands reach the API in the order they were made, through `send` (`@/lib/data/send.ts`) or `sendWaiting` (the outbox, `@/lib/data/send-waiting.ts`), a confirmed one after the taps before it. A command unanswered for 20 seconds fails as a lost connection.
- **A read never erases a tap** (section 9): an optimistic command's rows live in a layer over the confirmed rows until the API answers, kept in the device's outbox; a re-read, a "since" answer or a signal cannot erase them, and a refusal removes exactly them. The read barrier per resource that did this for the whole lists is gone with them (2026-12-13).
- **Signals carry resource names only** (section 9), published after commit. The client gathers signals that arrive together and refetches those resources. It subscribes before its first read (`startRealtime`, once per page). A tab does not hear its own signals. **Decided 2026-12-09** (section 9): a signal carries a subject and its version and the client asks what changed since; the read barrier is already gone (above).
- **Contended edits are compare-and-set** (section 5): two organizers editing different teams both succeed; editing the same team, the second is refused and reads the truth back.
- **A suggestion is not data**: it is stored by its first use or change (teams, the next match).

### Ways back, without a history

There is no undo history: a command is wrapped with plain `send` or `sendWaiting` and nothing is recorded about reversing it.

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

One toast at a time, from one store (`@/lib/data/toast-store`), drawn by `Toaster` with `Toast` from `components/ui/toast.tsx`; the root holds only the region and `ToastAnchor` (`@/lib/toast-region`), and the toast's own code loads once the page is idle, so every page's first script carries no tooltip code. Two kinds only: **failure** (`showFailure` through `reportFailure`, `role="alert"`, 9 s) and **removed** (`showRemoved`, with "Desfazer", `role="status"`, 7 s). **No success toast**: a write that worked shows in the screen. A toast sits at the top of whatever the person is working in, never over the bottom nav, a footer or the main action: a place declares itself with `ToastAnchor` and the one mounted last wins (the screen's column, a sheet under its header, a full-screen flow or view, the window on a public page).

Rejected: last write wins for teams (silent loss); CRDTs (heavy for a handful of organizers, and teams have rules); snapshot-based undo (erases other people's work); an undo and redo history per tab (noise on every screen, promised more than a tab's memory can keep).

## 20. The caixa: parties, expenses and splits

The caixa is track-only, after Splitwise's model: what was spent, who paid it, who shares it. No money moves through the app (section 16).

### Parties and entries

- Money moves between **parties**: players and the group's **pot**. Every entry is a set of postings that add up to zero (`postings`), so positions always balance.
- Five entry kinds, append-only:

| Kind | Meaning |
| --- | --- |
| `charge` | A fee: a player owes the pot (monthly, drop-in, other) |
| `expense` | One party paid an amount; `shares` say who carries it |
| `payment` | Money handed from one party to another: settling up, or the pot paying someone back |
| `opening` | What the pot held when the group began keeping its caixa here: its cash, nobody's debt |
| `reversal` | Takes an entry out; the entry stays in the log |

- An expense's split is sent as typed (`equal`, `amounts`, `units`) and **resolved by the server** with `resolveSplit` (the form previews with it). Shares are centavos and always add up; leftover centavos go to the parties listed first.
- **Editing an expense or a payment** appends a new one with `replacesId`; the replaced one stops counting. Editing a version already replaced or reversed is refused. A payment that marks a fee paid (`settles`) is not edited: the fee is unmarked (its payment reversed).
- **The opening balance** (`opening`, C27.3) moves no party's position: it adds to the pot's cash only, counts on its own date and belongs to the whole caixa, never to a pelada, championship or rateio. One stands at a time (`standingOpening`): a second is refused while one stands, a correction replaces it (`replacesId`) and a reversal takes it out. Only who manages the caixa sets it (`mayRecordOpening`); whoever sees the pot's cash (`spending`, `everything`) sees it. Debts from before the app are ordinary charges, not part of it.
- **Who outside the group was paid** is a name on an expense (`payee`), never a party: it moves no balance, the money having left the group. Whoever may record the expense names it; the form suggests the names of earlier expenses the recorder sees (`payeesOf`), kept nowhere else.
- An entry may carry a note and up to six attachments, and name its session or championship. A **rateio** (`Pool`) is a name and its members: its expenses and payments involve only them and the pot (checked by the server).
- **Paid or not, no method assumed**: marking a fee paid is a payment from the player to the pot naming the charge; `paidCharges` projects which are paid. A player saying they paid it is a claim, not this payment, until an organizer confirms it (below).
- Monthly fees are keyed by calendar month, so charging a month twice is harmless (`chargeMonthly`); drop-in fees and the court split charge those present (`presentAt`: confirmed within the capacity, not marked absent), never the waiting list.
- **A pelada's court price** (`Session.courtCost`, `setSessionCourtCost`) is not money until the day: a planned line outside every total. `finishSession` records it as the court split unless one already stands, nobody was present, or the actor may not edit the caixa. Once it stands, a different amount is a reversal in the caixa.
- Projections, nothing stored: `positions`, `balances`, `potCash` (the opening plus what came in, less what went out), `summarize`, `chargedPeriods`, `pairwiseDebts`, `settlePlan` (fewest payments).
- Money is confirmed first, never optimistic.

### Paid, said and confirmed

- **The caixa holds only money someone who manages it saw arrive.** A player who paid the pot says so ("Paguei"); that is a payment claim (`paymentClaims`, `payment-claim.ts`), a record of its own and never a ledger entry. Only an organizer confirms or refuses it; confirming writes the one payment an organizer would have recorded by hand, run through the same checks at that moment, and the claim names that entry. The ledger keeps its shape and stays append-only. This is permanent and the same for Pix and cash, not a stand-in for a missing provider.
- **A claim moves once**: pending, then confirmed or refused by an organizer, or withdrawn by its payer, keeping who decided and when (a refusal may say why, for the payer). While pending, refused or withdrawn it moves no balance; the payer's balance stays as it is and the claim is shown beside it. A fee may carry one pending claim at a time; a refused fee may be claimed again.
- **Who**: anyone in the group (a guest too) claims for themself, to the pot only; a claim is read by its payer and by whoever manages the caixa, never by the rest of the group. Organizers learn of one inside the app: the caixa's block of claims and a count on the caixa in the navigation. Nothing is sent outside the app.
- **A provider confirms the same record.** Identity verification and automatic Pix confirmation stay out of production until each has a real provider; until then the real API refuses a payer's own word recorded as money (`simulated`). When a Pix provider exists, its confirmation moves the same pending claim to confirmed and writes the same payment; only who decided changes.

### Who may do and see what

A group's `ledger` settings (`setLedgerSettings`, live):

- `recording`: `organizers` (default) or `members`. A member may record an expense they paid (never with the pot as payer or sharer) and a payment they made to another player; members correct only what they recorded; charges are the organizers'.
- `visibility`: `own`, `spending` (default: own entries plus what the pot spent) or `everything` (balances too). Organizers always see everything; guests their own position only. The API must apply it (section 10).
- A pelada's, championship's and player's pages show the same caixa narrowed to them, under the same rules.

Rejected: several payers per expense; editing rows in place; a stored balance; a server-side simplified debt graph.

### Members and how they pay

- **Every way into a group makes a member** (`addPlayers`, `inviteToGroup`, `answerGroupInvitation`, `joinByInvite`: `role: member` unless the organizer chose another). A guest is only someone an organizer marked as one. Two exceptions: a group's creator is its admin; someone accepted from a call into one of the group's championships is its guest (section 22).
- **Nobody pays by default**: every new membership's billing is `unset`, the creator's too. `chargeMonthly` charges only those marked `monthly`, `chargeDropIns` only those marked `dropIn`. An unset billing is no label: lists show nothing, a profile says "Não definido".
- **Read billing only through `billingOf`** (`group.ts`). `unset` was learned in one release and is stored from the next (`docs/backend.md`, rule 2), whose row upgrade `20261209_billing_unset` turns the `dropIn` rows stored meanwhile into `unset`; `dropIn` is a real mark an organizer sets. `billingOf` and `storedBilling` stay as the one reader and writer.
- **The court split** (`courtSplit`, `court-split.ts`; one expense paid by the pot): everyone present counts for an equal part; members billed `monthly` and a `hired` goalkeeper are left out and their parts go to the pot; everyone else present (unset billing or no member included) pays their part. With nobody left to charge, the pot carries it all and the expense is still recorded. The wrap step says who is left out and why before recording; `finishSession` and `splitCourt` record the same split.
- Rejected: storing `unset` before a release can read it (a rollback would break every write touching such a row); converting the guests imported from the old app; dividing the whole court among those who pay per day (more monthly members would charge them more, and the monthly fee would cover none of it).

## 21. The group page and shared venues

### One place for the group itself

`/app/grupo/$groupId/sobre` is the group's page, for its people and outsiders; `/app/grupo/$groupId` is the home, for its people only (others go to `/sobre`). Its settings tab shows to anyone with one of `group.edit`, `policy.edit`, `session.manage`, `ledger.edit`, each block gated by its own permission.

### Two places: the group's and the person's

- **The group's**: `/app/grupo/$groupId`. **The person's**: `/app/voce`, across groups. `/app` opens the group last opened, or Voce for someone in no group.
- **The address says which group the app shows** (`useShownGroupId`). The group last opened is a browser preference (`ui:group`), written only by the group's own routes.
- A group's colour (`Group.colour`) paints its mark only.

### A group's clock

**A group keeps its days in its own time zone** (`Group.timeZone`, IANA, read only through `groupTimeZone`, absent `America/Sao_Paulo`; C25.14), never the browser's or a fixed one. Every day boundary of the group follows it:

- the day and month an entry counts on in the caixa (`dayOfEntry`, `groupMoney`'s view, whose `zone` defaults to the group's, as does a ledger history page asked by day range), and the date the court split is recorded on;
- schedules and the dates and times typed in (`fromWallClock`, `wallClockIn`), calendars, statistics periods and the times shown (`PageClock` gives a group's or pelada's page and its side panel an `intl` on that clock);
- a group's new championship starts on it unless it names its own.
- a zone is shown by its city, accents and all (`useZoneName`).

An organizer sets it in the group's Geral tab (`setGroupTimeZone`, `group.edit`, confirmed first). A day still scheduled keeps the day and time it was set for, now on the new clock (`sameWallClock`), so it never parts from its usual day; everything begun or past keeps its instant: a new zone moves what falls near midnight to another day or month, while an expense keeps its own date.

**A championship is on its own clock** (`Competition.timeZone`, read through `competitionTimeZone`; decision 11 of 2026-12-12), group or none: its dates, team hours and scheduling rules, its pages and side panels (`PageClock`), its card on its group's pages, its games and days across groups. One clock, so what a rule refuses is what the screen shows. It starts as its group's and moves only when an organizer sets it. Its caixa card stays on the group's clock (`useMoneyZone`): the caixa is the group's.

**A page across groups shows each item on its own clock** (C25.16), a pelada's group's or a championship's own, never on one clock for the page: Voce, Descobrir, the group switcher and the keeper card. A Manaus pelada at 20h reads 20h there as on its group's page, and it belongs to the day it falls on in Manaus. Each row or card sits in an `ItemClock` (`routes/app/-shared/item-clock.tsx`), and a career's days in a `DayClock`. The zone comes from the group row when the reader has it, else from the answer that brought the item: `myGroups`, `career`, `discoverFeed` and `callSessions` serve each group's `timeZone`, and `callCompetitions`, `discoverFeed` and `groupStats`' days a championship's (absent from an API before it: the default). The zone is named beside the time ("hora de Manaus", `timeZone.note`) only when the item's clock reads other than the device's at that instant, compared by what the two clocks show, not by name, so Bahia beside Sao Paulo is never named. Order stays by instant. A career's period chips cut each day on its own calendar too (`career` asked with no `zone`; decision 10): a pelada's on its group's, a championship game's on its championship's.

### Hub bars

On a phone a pelada's or championship's areas replace the app's bottom bar; a match draws no bar. From a tablet up they are chips in the hub header.

### Jogadores

One destination for the people and their numbers in three scopes (group, pelada, championship), sharing tabs, components and search schema in `routes/app/-shared/players/`. Afinidade only for `ties.view`. `vista` is the person's choice; left out, the container width picks. Old addresses redirect.

### Usual days

`Group.slots` is a non-empty tuple of `UsualSlot`; the first is the **main** one. Scheduling a session starts from the usual day that comes round first and copies its court, length (as `durationMinutes`) and team size; each pelada may differ after. `slotMinutes` reads 90 for rows with no length. `removeGroupSlot` is refused for the last; slot commands need `group.edit`.

### How a group plays: the court says

- **A group has no format.** Format and players a side are facts of a **court** (`Court.format`, `Court.playersPerTeam`), set in the court editor only. A usual day may play its court with another number a side (`UsualSlot.playersPerTeam`), never another format.
- **One reader**, `play.ts` (`placePlay`, `slotPlay`, `groupPlay`, `sessionPlay`). **The one fallback**, when no court is found: society, seven a side.
- **What stores its own keeps it**: a session keeps `playersPerTeam` (from its court when scheduled) and reads only its format from the court; a championship keeps the `format` and `playersPerTeam` it was created with (`playsInUse`).
- Creating a group asks where and when it plays, not a format.

Rejected: a group format overriding the court's (two places for one fact); a format on the session (a stale copy).

### Venues are shared, so edits are accountable

- A venue (a *local* in the UI; addresses stay `/app/campo/...`) has courts, address, maybe a `placeId`, location, time zone, opening hours (empty is "not known", never "closed"), amenities, contact and a **claim** (`unclaimed` or `claimed` by a club).
- **Who edits** (`mayEditVenue`, UI and API): once claimed, its club's managers only (section 25); until then whoever added it (`Venue.addedBy`) and an admin of any group with a usual day there. Anyone signed in may create one (`createVenue`).
- **Every edit appends a `VenueChange`** (who, which part), shown on the venue page.
- `removeCourt` is refused for the last court and for a court anything points at.
- The venue never shows a group's members or money.

Rejected: a group-owned copy of each venue (the club side needs one page per place); open editing by anyone; a field-by-field revision history.

### Where a venue is: the geocoder

Only `apps/web/src/lib/geocode.ts` geocodes, on public Nominatim under its usage policy: at most one request a second, cached, no search while typing, attribution shown, Brazil only, only the typed address or the pin's point sent. It fails quietly and the pin can always be set by hand. **The backend replaces the module with an endpoint of its own.** Not built: search by distance, times in the venue's time zone.

## 22. Hiring a goalkeeper and public contact

### The offer is a call

- A goalkeeper offer is an `OpenCall` of kind `session`, role `goalkeeper`, optional `pays`; keepers apply (`applyToCall`), the organizer decides (`decideApplication`), or the group invites first (`inviteToCall`, `answerInvitation`).
- **One counter-offer, fixed once sent** (`PlayerApplication.asks`); `agreedPrice` is `asks ?? pays`. Only a session's goalkeeper call takes a price (`takesPrice`). `decideApplication` carries the price the organizer saw and is refused if it changed.
- **A booked place is outside the waiting line**: approving writes the attendance with `booked: callId`, confirmed on top of the capacity (`rosterOf`).
- **Taking it back** (`withdrawApplication`): the call opens again and the booked attendance becomes "out".
- **Money stays a separate, confirmed act**: approving moves no money; the organizer records the pay as a `goalkeeper` expense paid and shared by the pot. The keeper sees only the agreed amount.
- An outsider's policy is judged on the network card (section 10). Joining a group's championship from a call makes the person a guest of the group. Minors cannot post availability, apply across groups or be invited.

### Contact

`Player.contact` holds WhatsApp, phone and Instagram, each with its audience (`nobody`, `groups`, `network`), stored normalized; links come from `contactHref`. Only the player sets it (`setContact`); refused for a minor, and `visibleContact` returns nothing for a minor. Read scoping: section 10.

Not built: payout to the keeper, the group rating a hired keeper, notifications when an offer is answered, a keeper's default price.

## 23. Match lines and the app's Markdown

### Own goals, card colours and moments

- **An own goal is an event of its own** (`ownGoal`), not a flag on `goal`. `teamId` is the team of whoever put it in, like every line about a player; it counts for the other side through `scoringTeamOf`; every reader of the score goes through `scoreOf` or `scoringEvents`. It is outside `creditedGoals`, so scorers, assists, claims and ratings never credit it.
- **Cards are `CardColour`**: yellow, red, and a group's own colours. Discipline and tiebreakers count only yellow and red.
- **A moment tells without counting** (`moment`, `MomentKind`): up to six players, the protagonist first, who counts as having been on the pitch; some kinds are about the game and no one in it (`isAboutTheGame`). Moments feed no score, ranking or rating yet.
- **Editing any line is one command** (`amendEvent`): a void and the whole new version (`PlayContent`), which may change its kind. Substitutions are voided and logged again instead.
- Every line is optimistic (section 9).

Rejected: own goal as a flagged `goal`; one event type per moment kind; card colours as free text.

### Markdown

- **What is stored is the Markdown source**, trimmed, at most `maxMarkdownLength` (`markdown.ts`). Never HTML. `plainTextOf` gives one line for previews and notices.
- **Reduced syntax** (paragraphs, line breaks, two heading levels, bold, italic, strike-through, links, lists, quotes, dividers, inline code). Headings render as a larger or a bold line, never as headings of the page. Images, tables and code blocks render as plain text; raw HTML never.
- **One renderer**: `MarkdownText` (`components/ui/markdown.tsx`) on `react-markdown`, with an allow-list of elements, `skipHtml`, links only `http`, `https`, `mailto`. It builds React elements, so nothing is sanitised after the fact.
- **Two editors, one toolbar**: about texts in a Tiptap editor (`-shared/about/description-editor.tsx`, on demand, kept by "Salvar", section 19); line and media descriptions in `MarkdownEditor`. Both offer exactly the syntax above.
- **The server validates length only**; each client renders with the same allow-list (the native app needs its own).
- **Media are never in the text**: media point at the lines they show (section 24).

Rejected: storing HTML; a sanitiser (`marked` plus DOMPurify) instead of never producing HTML; images in the text.

## 24. Photos and videos

### Three things, kept apart

- A **media file** (`mediaFiles`) is bytes, uploaded first through its own path, owned by a group or a venue (`MediaFileOwner`). Photos are shrunk on the device (`mediaImagePixels`); videos are kept as shot, within `maxVideoMs` and a size cap.
- A **media item** (`media`) is what people see: its context (`MediaContext`), source, title, Markdown description, the match and lines it shows, and who is in it. Taking one down sets `removedAt` (`removeMedia`); it stays, so "Desfazer" (`restoreMedia`) puts it back.
- A **note** (`mediaNotes`) is a pin (`x`, `y` as fractions of the picture) with text, and a time span on a video. Notes are rows of their own, so two annotators never overwrite each other.

### The media points at the match, never the other way

`Media.match` names the match, optionally a minute someone said, and the lines it shows. The match log is untouched. A line edited later keeps the link (`lineNow`). Nothing is read from the file's metadata.

### Who and what

`media.add` (the group's people) adds media and notes; `media.manage` (admins) edits and takes down anyone's; otherwise only the author (`mayEditMedia`, `mayEditNote`). A championship without a group has no media. **Minors are never tagged** (`mayBeTagged`). Every write is confirmed first, edits live.

Rejected: media as attachments on match events (only organizers write the log, and one video covers several lines); notes inside the media row; positions in pixels; the minute from the file's time.

Not built: links to footage hosted elsewhere, trimming, media on a player's profile, comments and reactions.

## 25. The venue as an app of its own: agenda, bookings, prices and people

No venue area's address ends in `/campo` or `/placar`: the shell treats those as the immersive session screens.

### Managers are the club

A `Club` (`clubs`) has a name and a non-empty list of managers, who are accounts; `VenueClaim.claimed` names the club. `managesVenue` and `mayEditVenue` are the two rules. `addClubManager` and `removeClubManager` (managers only; the last stays) are confirmed first. **Staff are not accounts** (`Venue.staff`).

### Prices are a list; a price is a projection

`Venue.rates` (`CourtRate`, hourly prices in centavos). `priceOf` prices a span minute by minute; a court's own line wins over an all-courts line. **Any minute no line covers makes the whole price `null`**: to be agreed, never guessed or zero.

### Bookings

- A `Booking` (`bookings`) is one court, a start and an end, a status (`requested` and `confirmed` hold the court; `declined`, `cancelled`), who asked, the group (absent: the venue's own hold) and a purpose. It carries the price the list gave when asked. Nothing moves money.
- **The booking points at the pelada, never the other way.** When a booked pelada moves outside what was booked, `bookingOutOfStep` says so; nothing changes silently. Cancelling a pelada gives its court back.
- `requestBooking`: one span or a weekly series (`seriesId`), all or none; refused when it meets a booking that holds the court (`bookingClash`). **At a claimed venue a request waits for a manager** (`decideBooking`); at an unclaimed one, or by a manager, it stands at once. All confirmed first.
- Who sees what: section 10.

### The agenda

`occupancyOf` is the one projection of what takes the courts (bookings, unbooked peladas, unbooked championship games); nothing is drawn twice. The grid is in the venue's time zone. Dragging a span is only a shortcut to the same form.

### The venue's own media

`VenueMedia` (`venueMedia`) is apart from a pelada's `Media`: it shows no match, names no person, and is shown to anyone signed in. Whoever may edit the venue manages it.

### The map

`Venue.location` comes from the geocoder (section 21) or is set by hand. MapLibre on OpenFreeMap's public tiles: no key, loaded only when a map is shown.

Rejected: a manager list on the venue beside the club; a booking's end on the pelada; moving a booking with its pelada; Google Maps for the map.

Not built: the flow by which a club claims a venue; moving a booking (cancel and ask again); paying for a booking; a booking's price as the pelada's court cost; notifications of requests and answers; a public venue page; search by distance.

## 26. Player reviews

### A review replaces the peer star

- **`Review`** (`reviews`) is one person's view of a player in a group: who, whom, when (`at`, stamped by the server), optionally `about`, a required **main score** (`overall`, 0 to 100) and any **attributes** also rated.
- **Rows are kept**: reviewing again adds a row; only each reviewer's **latest** review counts (`currentReviews`). A review taken back keeps its row with `withdrawnAt` and counts nowhere.

Rejected: replacing in place (no trend, no history); counting one row per reviewer and pelada.

### What a review is about

`about: ReviewAbout` (`session`, `match`, `competition`, `day`); absent is an overall impression. The link says where an opinion came from and never makes it count twice. `aboutFacts` decides, for screens and API, whether what it names is of the group, over, and who took part.

### What they feed

**The rating, not the attributes.** The peer part of `computeRating` reads `peerScoresOf` (each reviewer's latest main score, one voice each, extremes dropped, `trimmedMean`); its weight grows with the number of reviewers up to a cap. Attributes stay the organizers': reviews never write them.

### Who reviews whom

`reviewRefusal`, for screens and API: nobody reviews themselves; both are in the group; **organizers** review anyone in the group; **members and guests** only someone they were at a finished pelada with (`presentBySession`), or, for a review about something, someone who took part in it with them. **A minor is reviewed by organizers only.**

### Who reads what

`reviewAccess`, by the viewer's standing:

| Viewer | Reads |
| --- | --- |
| Organizers (`reviews.view`) | Every current review with author, date, `about` and attributes; every point of the trend; outliers marked (`isOutlier`) |
| Anyone else in the group, the player included | From **three** reviewers (`minReviewersShown`): the consensus, the count, the attributes' consensus and the trend; before that only the count. Never who, never when, never a point of the trend from fewer than three |
| The reviewer | Their own reviews of the player |
| Outside the group | Nothing |
| Anyone but organizers, about a minor | Nothing |

Anonymous to players, accountable to organizers; the form says so before anything is sent.

### Anti-abuse

The rules above are the defence. Not built: setting a reviewer's reviews aside, a cooldown, weighting reviewers.

### Trust: confirmed, not undone

`reviewPlayer` and `withdrawReview` are confirmed first and never optimistic: others read them and the rating moves with them. The way back is withdrawing, after a short question. Base register everywhere.

## 27. The retrospective

One player's year in one group, told as a story: `/app/grupo/$groupId/retrospectiva?jogador=&ano=` (when left out: the viewer, and the newest year that player is in). One idea per screen, in the celebration register.

- **Nothing is stored.** `retrospectiveOf` (`@repo/domain`) projects the year from the answers the statistics already give: the year's `groupStats` with the player's own days, and `groupFacts` for championships won. No new query, table or permission: who reads the group's statistics reads this, an outsider reads nothing. The only addition to the contract is `position` on a player's games, optional, so an older API leaves that chapter out.
- **Places come from the Rankings tab's own lists**, so the two never disagree. A place is told only when it says something: among the first five, shared by few, in a list with enough people.
- **A chapter with no data is left out**, never shown as zeros; a year with nothing says so, keeps the pickers and offers the player's other years. A partner or a rival needs a real sample, and a rival a losing side.
- **Never in it**: money, trust, ties between players, reviews, or a photo the app would not show: faces follow `shownPhoto`, so never a minor's, on the share card too.
- **It costs the other pages nothing**: a lazily loaded route with its own message area (`retrospective.*`) and its own CSS, imported by the page. A link to it uses a message its host page already loads (`yearStory.action`).
- **Motion is the scroll's** (CSS scroll snap and view timelines, no library), off with reduced motion; without support everything is simply in place. Arrow keys, Page Up and Down, Home and End, the buttons and the chapter list move by chapter; a status line says which.
- It owns the whole screen, as the board and the scoreboard do (`isImmersive` in `routes/app/route.tsx`): no other address may end in `/retrospectiva`.
