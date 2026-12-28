# How the app loads data

The design of reads by subject, the outbox, named queries and signals. It is built and switched on: every live read and write goes through the subject layer, and the old whole lists and the contract's `touches` are gone. `docs/architecture.md` section 9 states the outcome and section 10 the read rules; where they differ from this file, architecture.md wins. The server side is in `docs/backend.md` ("Reading", "Signals").

## 1. The stack

| Layer | Choice |
|---|---|
| Client store | TanStack DB, pinned exactly, one collection per resource, fed by a sync adapter of our own (section 16) |
| Device storage | TanStack DB's SQLite persistence: OPFS in the browser, one file per account; memory where the browser has none |
| App offline | A service worker for the shell and an opened day (`docs/design/offline-day.md`) |
| Writes | The library's optimistic transactions and an ordered, durable outbox of our own (section 6) |
| Read API | Hono over Postgres: subject snapshots, "since" reads, history pages, named queries with `ETag`s |
| Projections | `@repo/domain`, the same functions in the browser, the API and the mock |
| Signals | AWS AppSync Events behind the `signals` port; the poll as fallback |
| Sync engine | None (section 9) |

## 2. Why

A group grows by about 1 MB and a few thousand rows a year, so whole lists re-downloaded on every change, screens that cross groups and a server holding every row in memory are what break first. Reading by subject keeps what travels bounded by what a screen opens.

## 3. Subjects

Rows are sorted by **subject**, the thing a screen opens: a group's core (`core:<group>`, bounded by the roster: the group, its members and the sessions not yet finished), one day (`day:<session>`), one championship (`cup:<competition>`), a group's history (`history:<group>`, paged: past sessions, the ledger, reviews, the attribute log, media) and a person's own rows (`me:<person>`). Which resources each holds is `subjectContent`, and where a row goes is `placementOf`, both in `packages/domain/src/subjects.ts`.

- **A subject is a key beside a row's stored scope, not a new scope.** The scope keeps deciding who may read, which lock a write takes and who hears of it (`docs/backend.md`, "Locks"). The subject says which rows travel together.
- **A row may sit in two subjects**: a session's own row is in its day and in the core or the history; a championship's row is in the core and in its own subject. A write to it moves both versions.
- **Past sessions and the ledger are history.** A balance needs the whole ledger, and nobody needs the raw rows to see a balance.
- **A row belongs to a subject by its own fields only** (its group, session, championship or player), so one write moves a known, small set of versions and "since" sees every change.
- **Rows a subject only names travel beside it, not in it**: the people, photos, venues and leagues its rows name. A snapshot carries the named rows the reader may see; a "since" answer carries those written after `since` or named for the first time by a changed row. A person editing their name moves no day's version, yet every open subject that names them picks the change up at its next read.
- **Nothing in a subject slides with time.** The core holds the sessions not yet finished; "the latest finished days" and the shell's view of a person's other groups are named queries (`groupFacts`, `myGroups`).
- **The directory has no subject**: venues, the agenda, Descobrir and the calls are named queries, paged, since nobody holds the country's venues. Choosing a place asks `venueDirectory`; the venues a held subject names travel beside it instead.

Who may open which subject is architecture.md section 10 ("Who reads what"). A hired outsider reads a reduced day on a channel of that day alone; a visitor and an invite link holder read named queries only. A subject a person may no longer open answers as a missing one, and the device drops its rows.

## 4. Reads

### A subject's snapshot and what changed since

```
POST /api/v1/subjects
  { "epoch": "e1",
    "subjects": [ { "key": "core:G" },
                  { "key": "day:S", "since": 1841, "access": "a3f9" } ] }

200 { "epoch": "e1",
      "subjects": [ { "key": "core:G", "version": 1902, "access": "a3f9",
                      "rows": { "groups": [...], "memberships": [...] } },
                    { "key": "day:S", "version": 1907, "access": "a3f9",
                      "changed": { "matchEvents": [...] },
                      "gone": { "teams": ["T7"] } } ],
      "named": { "players": [...], "photos": [...] } }
```

- **One request for any number of subjects**, each read at one version inside one database snapshot. Named rows travel once per answer in `named`; the device counts a named row as held by every subject in the answer whose rows name it.
- **Without `since`**: every row of the subject the reader may see. **With `since`**: rows changed after that version and keys removed, from `subject_changes` (subject, sequence, resource, key, gone), which the write transaction fills. A row leaving a subject (a finished session leaving the core) is a `gone` for that subject.
- **A match event knows only its match**, and a media note only its media item: they are read through their parent, and a media item by its context on an expression index. Not stored `session_id` or `competition_id` columns: a previous build writing during a release or after a rollback would leave them empty for good. A snapshot is one indexed query per resource.
- **A whole snapshot comes back instead** when `since` is older than the log keeps (30 days), when `access` differs, or when the epoch differs. `access` is a short digest of what this reader may see in the subject (section 14); it changes with a role or a setting, which is not a row change "since" would show.
- **A version** is the latest sequence number (`store_meta.seq`) of a write that touched the subject, kept in `subject_heads` by the same transaction. It is a cursor, not a projection.
- **A write the log did not see is never answered as "nothing changed".** The log is whole up to the last write that kept it (`store_meta.subjects_seq`). Anything else that moves the head (a previous build during a release or after a rollback, the rows engine, a move) leaves it behind; everything up to the head is then treated as before the floor (`subjects_floor`), so a device holding less reads its subjects whole. A version is never reported below the floor, in a read or in `wrote`.
- **Any write outside a command** (a migration, a backfill) writes `subject_changes` too or moves the epoch; otherwise devices keep the old rows for good.
- **Versions stand on one fact: writes commit in sequence order** (architecture.md section 9). The number is taken with `UPDATE store_meta SET seq = seq + 1` inside the write's transaction, so a reader that has seen 1907 is never later handed 1905. Reopened when a write waits more than 50 ms for its number at the 95th percentile; the replacement is a sequence per stored scope under the scope's lock, never a plain database sequence, whose numbers commit out of order.
- **Every answer carries the store's `epoch`**, which changes when the database is restored to another timeline. A device holding another epoch drops what it knows of versions, reads its subjects whole, and holds its outbox until then; its queued commands are then sent as usual, safe because each carries its own id.
- **`subject_changes` is pruned** past 30 days, in batches, raising the floor to what it dropped; never inside a person's write. A GitHub Actions workflow (`subjects-prune.yml`) calls `POST /api/admin/subjects/prune` daily (`docs/backend.md`, "Reading").
- `POST` because the keys and versions are a body; it is a read and is never retried as a write.

### A page of history

`GET /api/v1/{resource}?subject=history:<group>&before=<cursor>&limit=50` answers `{ rows, next }`, newest first. The cursor is the row's own date (a session's start, an entry's date, a change's time) with the id as tie-break, both compared byte by byte, on an expression index. Never the id alone: ids are time-ordered now, but a phone's clock can be wrong and the imported group's ids are not UUIDs. A page is cut as the history subject is; where the cut leaves it short it reads on, so a page is full unless the history ends, and the cursor is always a row the reader got. Opening a past session opens its `day:` subject, exactly as a live one.

### A named query

The registry is `packages/domain/src/queries.ts`, answered at `GET/POST /api/v1/queries/{name}`. An answer of a query that names what it reads carries an `ETag` (section 15); the browser asks again with `If-None-Match` and gets `304` without anything computed. An untagged answer is asked again when half a minute old and shown again, and at once when a resource it is answered from changed (`askAgain`: this page's own write, or the feed's `changed`). The browser keeps the last answer per query and input, shows it at once while it asks, and keeps it on the device (section 8). Several queries opened together travel as one request.

### In the browser

- **One collection per resource**, fed by our adapter. **A screen names the subjects it opens** (`useReady('day', sessionId)`, a route loader, a prefetch); the subject store makes the request, writes each resource's rows into its collection in one transaction, and lets go of a subject nothing holds.
- **"Is it loaded" is per subject.** A screen suspends on the subjects it opens. The `/app` loader asks the person's own subject.
- **A row that fails the contract is dropped and reported** (`/api/v1/telemetry`); its subject still loads.
- **Commands read the day's rows through the subject**, never a whole list.

## 5. Projections

Where each projection runs is architecture.md section 9: a live or opened day and a championship in the browser, from their rows (instant with optimistic writes, works offline); everything over history or across groups in the API, as named queries, on request and never stored.

- **What moves a group's history version**: a day finished, reopened or corrected after finishing; a ledger entry; a review; an attribute change; a membership change. A goal moves its day's version only, so a night of taps never discards the served history.
- **What is remembered** (per API instance, in memory) is the reader-free reduction, keyed on the versions of every subject the query reads (section 15). **The reader's rules run on every request.** An answer is never remembered per version alone.
- **The rating is split.** The API serves each player's results and their peer part as a trimmed mean and a count; the browser applies `computeRating` with the overall from the core's rows, so a live attribute edit moves the rating at once. The rule for any number a live edit feeds: the API serves the reduced history, the browser finishes it.
- **A day becomes history when it is marked finished**; until then it is not in the served history. A screen shows tonight's games as they end by counting the days the served answer has not counted yet on the device and adding them to it (`withOpenDays`); which days are counted is read from the answer, never from a session's status.
- **The mock answers every named query with the same code**, so the prototype keeps working.

## 6. Writes

Which commands are optimistic is architecture.md section 9 (the one list). This section is how the outbox behaves.

- **An optimistic command is a TanStack DB optimistic transaction.** Its rows live in a layer over the confirmed rows; a re-read never erases them; a refusal removes exactly them. There is no read barrier.
- **One ordered outbox per device**, our own, kept in IndexedDB apart from the rows: what was not sent survives a closed tab and a restart and is shown as waiting until sent. Every tab stores, the leader tab sends (H1); everything waiting goes in one request, up to 100, in order, each under its own command id (H3). No answer, a server failure, a lost session or `limited`: nothing is dropped, the same ids go again after a doubling wait (1 s to 30 s, or `Retry-After`), at once on `online` and when a tab becomes leader. Not `@tanstack/offline-transactions`: it sends one command per call and keeps nothing in a tab that does not lead.
- **A command's answer names what it wrote**: `{ "wrote": [ { "subject", "from", "version", "changed", "gone" } ] }`, the rows of exactly that write (H4). Each tab applies them to the subjects it holds: in place when held at `from` under the same `access`, else it asks "since". **An empty `wrote`** (the command id was already applied, so its reply was lost before) or a refusal asks "since" for every held subject. The same holds for confirmed-first commands.
- **Why `wrote` carries rows**: a command can write rows the device cannot predict (a game's result settles a championship's table, a handler stamps the time or fills fields). Confirming from the local row would mark the device as holding a version whose rows it does not have, and no later "since" would bring them.
- **Confirmed-first commands never queue**: they wait for the outbox to drain, then need the connection, and fail at once with a clear message without one. Money and trust are never optimistic and never queued.
- **A refusal on replay** (the day was closed by someone else, a team changed underneath): the command leaves the outbox, its optimistic rows are removed, the subject is read again, and one toast says how many actions could not be saved. Later commands that built on it are refused in turn and fall the same way. Match events are appends with ids made on the device, so two phones offline never refuse each other; compare-and-set commands can be refused, and the second person reads the truth back.
- **A tap waits thirty days at most.** A waiting command older than thirty days from when it was made (`tooOldToSend` in `@repo/domain`) is not sent: its rows come off the screen, it stays kept on the device marked as not sent (a clock moved back never sends it), and every tab lists it (`NotSentActions`) with "send again" or "discard". Sending again makes a new command with a new id and the same input, laying no rows over the screen; the swap is one IndexedDB transaction, so two tabs make one command. Its caller-made ids stay, so had the first try landed with its answer lost, the API refuses the second instead of applying it twice. The server remembers command ids for ever. The leader marks old commands before anything else, offline too. Counted as `notSent` in `client.data`; stated in the money and trust suite (`outbox-age.spec.ts`, `results.spec.ts`).
- **Per account**: the input carries no actor, so a command is stored under the account that made it and sent only while that account is signed in; another account's are set aside, kept, not shown.
- **The outbox waits while subjects are read again after another epoch.**
- **A queued command outlives the release it was made under.** The API keeps accepting its shape for as long as a device may hold one (the contract only adds, and a command's input is never narrowed without a new command name). A command the API can no longer read is refused like any other.

## 7. Signals

**A signal is `{ subject, version, origin }`, nothing else.** A page that holds that subject at a lower version asks "since"; one that does not hold it does nothing. `origin` is the page's client id, so a page ignores its own writes. A reconnect, a tab coming back and a returning visit ask the same question, so the vendor needs no message history, and no data or resource name passes through it. Channels, tokens and publishing after commit: `docs/backend.md`, "Signals".

- **The poll stays for good as the fallback**: `GET /api/v1/changes?since=` answers the subjects and versions that moved (`moved`, section 17), with backoff on errors and a cached session lookup. Its pace is section 17's rule: on a page in use, 1.5 s signed in and 5 s for a visitor while no socket is open and telling, about every 60 s while one is; on a page at rest, every 13 minutes.
- **A token is checked only when connecting and subscribing**, so the page opens a new connection with each new token (what a removal costs: `docs/backend.md`, "Signals").
- **The vendor**, AWS AppSync Events in `sa-east-1`, was chosen for Sao Paulo, tokens our API signs alone (our API is its OpenID Connect issuer, checked per channel at subscribe), publishing over HTTP after commit, a plain WebSocket protocol with no SDK, and the lowest cost at every size. It stays swappable behind the port.

## 8. Kept on the device, and offline

What is kept and the offline match day are architecture.md section 9 and `docs/design/offline-day.md`. What this design adds:

- **A subject is a covered read**: loaded whole while online; a query that never ran online does not work offline, which is why subjects are snapshots and not queries.
- **Restored rows do not prove the reader may still see them**: `access` is checked on the first request, and a subject that answers as missing is dropped.
- **The outbox is stored apart from the rows**, so a reset of the rows loses no unsent command.
- **Where the browser has no storage** (private browsing, no OPFS, a full disk, storage cleared underneath): the app runs from memory, every tab with its own store, says nothing, and reports it once. Offline then lasts as long as the tab.
- **Not encrypted in the browser**: nothing is kept that the reader could not already see, and sign-out and a lost membership remove it (section 17).
- **iOS Safari may clear a site's storage after seven days without a visit** unless the app is on the home screen: fine for an evening, and the reason unsent commands stay visible until sent.
- **The native app** needs its own storage for the rows (`expo-sqlite`) and for the outbox; not built.

## 9. Why no sync engine

A version per subject, the "since" read and idempotent commands are the sync, so the API stays the only door and read rules live in one place. Every engine looked at syncs reads only or sends writes through our endpoints, so the outbox is ours with any of them; moving later is cheap, since the commands, the outbox and the device storage are the same under any. Reopened by name:

- **Neon Realtime** in sa-east-1, generally available, with on-demand loading and persistence in its TanStack DB adapter: move the read half to it. Looked at again before the native app.
- **PowerSync**: if the proof on real phones fails, once its TanStack DB collection leaves Alpha.
- ElectricSQL and Zero are not candidates (section 13).

## 10. What a person must feel

Requirements, not polish:

| Moment | Requirement | How |
|---|---|---|
| Opening the app again | The last screen's data at once, no skeleton, then caught up | Section 8 |
| Opening a day or championship the first time | One request, started before the tap lands | Prefetch on intent (hover, touch start, focus) and when idle (section 17) |
| A tap that opens something | Its frame at the press, a skeleton shaped like it inside | architecture.md section 10, "Frames open at the press" |
| Going back to a screen | Never a skeleton twice | Subjects stay in memory and on the device |
| Statistics, rankings, balances | The last answer at once; a newer one replaces it in place | Answers kept per query, revalidated by `ETag` |
| A tap on the board | Never waits for the network | Optimistic over the day's rows |
| A goal on another phone | Under one second with the vendor; within the poll's turn without it | Signal, then a "since" read of a few rows |
| At the pitch with a bad connection | The day keeps working and sends when it can | Section 8 |

## 11. Where screens read, and what is open

| Area | Subjects | Named queries |
|---|---|---|
| Shell | `me`, the core | `myGroups` (the debt badge too) |
| Group home, peladas and championships lists | the core | `groupFacts` (paged), `groupForm`, `groupMoney` |
| Statistics, players, skills, compare, affinity | the core | `groupStats`, `groupForm`, `groupBonds` |
| Pelada day, board, scoreboard | the core, `day:`; the day's ledger pages (`session=`) | `groupForm`, `groupBonds` |
| Championship | the core, `cup:` | `groupForm` where a player's numbers show |
| Player profile | the core | `groupForm`, `groupStats`, `playerReviews`, `reviewOptions`, `trustProfile`, `groupMoney` |
| Caixa | the core; history pages of the ledger | `groupMoney`, `receipts` |
| Evolucao | the core; history pages of the attribute log | - |
| Media | history pages of media, every page (the gallery counts and filters what it shows) | - |
| Voce | `me` | `career`, `comingGames` |
| Venues, Descobrir, goleiro, public pages | `me` | the directory's queries, `freePlayers`, `championshipPage`, `sessionAt` |
| League | - | `seriesTable` |

No screen reads a list over history. A screen that needs every row of a history reads every page before it decides (media, the day's ledger, the attribute log for a batch's size and the years).

Still open:

- **Decision 11, the server's memory**: subject reads never go through the API's in-memory copy of every row; writes and the other requests that still load it leave it as the handlers move (C22.8, stage F), each declaring what it reads. The plan and the list of what still reads the copy: `docs/design/notes/w25-handlers-move.md`.
- **The native app**: device storage, the outbox's storage and React Native's WebSocket with AppSync are not tried.
- **The offline day on real phones**: `docs/design/offline-day.md`.

## 12. What is watched

Reopen thresholds: a named query whose cold answer passes 300 ms at real volume (then stored projections are looked at again), and a write waiting more than 50 ms for its sequence number at the 95th percentile (section 4). In production, the page counters of section 17 (`client.data`).

## 13. Rejected

- A sync engine for all data, and an own Server-Sent Events endpoint (architecture.md section 9).
- ElectricSQL (its cloud is winding down) and Zero (no offline writes); Neon Realtime for now (beta, not in South America, irreversible logical replication).
- Pusher (a call to our API per channel joined, native modules on React Native), Ably and PubNub (no Sao Paulo or tokens from their API), Supabase Broadcast (a second database platform), AWS IoT Core (AppSync Events does the same with less), Cloudflare Durable Objects and Momento (no South America), Vercel WebSockets (fan-out and tokens would be ours). Azure Web PubSub was the runner-up; Centrifugo self-hosted is the fallback once the API runs on servers of its own.
- `@tanstack/offline-transactions` as the outbox (section 6).
- Confirming a command from its local row instead of the rows `wrote` carries (section 6).
- Stored `session_id` and `competition_id` columns for subjects (section 4).
- Vercel's scheduler for pruning: it would need a secret of its own.
- A day carrying its group's core to a member's first open, to save a round trip on a cold deep link: rows not its own, an answer that depends on who asks, for one round trip once per device. The deep link stays at two round trips (the day's loader asks the day beside `me`).
- A flag back to whole lists; stored projection tables (section 12); one list request per resource of a subject.

## 14. Every resource and its subjects

The list is `subjectContent` and `placementOf` in `packages/domain/src/subjects.ts`; who may see what of each row is architecture.md section 10, applied by `subjects.ts` in `@repo/mocks` for the mock and the API alike and held by the money and trust suite. A subject is read by a stored column, an expression index on the row, or the parent's rows; no column is added for subjects (section 4).

What each kind of write moves (the store works it out from the rows written, never from the command's name):

| Write | Versions moved |
|---|---|
| A row of one day (a goal, an answer, a team) | That day |
| A row of one championship | That championship |
| A session's own row | Its day, and the core or the history it sits in; both when its status crosses between them |
| A day finished, reopened or corrected after finishing | Its day, the core, the history |
| A membership, an attribute change | The core, the history, the member's `me` |
| A ledger entry, an attachment, a review, an override, a media item outside a day | The history (a media item of a day or championship: that one too) |
| A person's own row or photo | Their `me`, and the core of every group they are in |
| A venue, a club | None: a venue beside a subject is picked up at that subject's next read |

- **A core's version moving makes the browser also ask its open days and championships of that group "since"**, so a renamed person reaches an open board without the write having to find every day that names them.
- **The rows a subject names** are found without a hand-kept list: every string a row holds, at any depth, is a candidate id, and the rows with those ids travel (`idsNamedBy`); ids are unique across kinds, so a stray match costs a lookup and nothing else. A row the answer already carries is not named again.
- **A history page is ordered by** an indexed generated column of the row's own date, the id as tie-break.
- **No backfill**: a row whose parent is gone is in no day or championship, in the mock and the API alike.
- **A subject's `access` digest** is a hash of the reader's role in the group, `ties.view`, what the caixa lets them see, whether they are an outsider playing that day, and the version of the field rules. Nothing else changes what a snapshot contains for the same rows.

## 15. The named queries

The registry is `packages/domain/src/queries.ts`, answered by `packages/rules/src/queries.ts` in the mock and the API alike; each query's input, answer, the domain function that computes it and its reader's rule are there. The screens' queries (`forScreens`) brand ids, name people by id (names and faces come from the core's rows), send maps as arrays of entries and money as integer centavos. Where a reader's rule here and architecture.md section 10 differ, section 10 wins.

- **The `ETag`** is made of the versions of every subject the query reads, its input, the reader's `access` to each, who the reader is, the store's epoch and the query's revision (raised when how it is computed changes); the remembered reduction is keyed the same way. The history version alone is not enough: a finished championship game moves only its championship, and an edited tie only the core.
- **A query names what it reads** in the registry: its subjects (`reads`); whether it asks who is a minor (`ages`: its tag holds the day `ageDayOf` gives, since a birthday turns the answer); whether it counts the history's finished days (`days`), whose rows stay in each day but whose corrections move the history too. The API answers it from those subjects' rows alone, in one snapshot, and decides a `304` before any row is read. The contract tests hold that this answer is the one the whole store gives. A query that names nothing is untagged (section 4).
- **A subject the reader cannot open** (a group they left): `unopened` says `own` (keep it, so the answer can hold the reader's own past there, read rule 2) or `skip`. Without it the answer is refused, never answered short.
- **The cups head.** A group's championships are few, so the highest version among them is kept beside the core's head (`cups:<group>` in `subject_heads`) and read in the same lookup; any write to a championship a group hosts, its games, their events or rulings moves it. It is a version, not a subject: nobody opens it, and a query that reads it reads the group's core too, which decides who may ask. It is signalled on the group channel, so a `groupStats` or `groupFacts` answer follows a cup game.
- **Tagged by content.** A query read by no subject and the same for everyone may name the heads it `follows`: its answer is tagged with a digest of itself (`contentTagged`) and asked again when a head moves. `championshipPage`, the public page's rows (exactly `publicRows`, the same to every reader, refused alike for an unpublished championship and an unknown address), follows `public:<championship>`.
- **A finished day's closed polls count in the history** (`historyDayContent`, `countsInHistory`): a crown is a career's and the statistics'. A poll still open stays its day's alone, so votes after the game move no history.
- **The peer part of a rating counts only from three reviewers, for everyone** (`minReviewersShown`), organizers included: with fewer, anyone who knows a player's overall and results could work a lone review's score back out of the rating. `RatingInput` takes `peer: { mean, count } | null`.
- **A period is local days and a zone**, not instants, so the API cuts the same days as the browser's calendar. The statistics' filters are part of the input; only sorting and tabs run in the browser.
- **A live or opened day still computes its own statistics in the browser** with the same `groupStats` function over the day's rows; the query is for finished history.
- **A review's options and labels** come from `reviewOptions` and `playerReviews`, never from the sessions and games on the device; "may I review this row" on lists stays on the device, by the same domain rule.

## 16. The client store

**Decision 12**: TanStack DB stays, with a sync adapter of our own on its documented sync interface, eager collections, one per resource, readiness kept per subject by our store (`loadSubset` is not used). What the adapter must do that the library's docs do not say:

- **Keep its own index**: which subjects hold each row and the version held of each subject. With persistence a sync commit applies later, never at once, so nothing is read back from the collections. The index is stored in the library's sync metadata (row metadata: the row's subjects; collection metadata: each subject's version, `access` and epoch, written in the same commit as that collection's rows) and read once at start. A subject's held version is the lowest over its collections, so a crash between two commits only makes the next "since" ask a little more.
- **One tab runs it (decision 12's condition, H2).** The tab holding a Web Lock leads and runs the subject store and the outbox's sending; the others read the rows the library's coordinator copies to them, forward what they open, and mirror its states.
- **Its state is outside React**: screens read it through `useSyncExternalStore`. The React Compiler froze a screen that read it directly.

## 17. The client's live layer

Built in stages: B the server (subjects, versions, "since", `wrote`, the named queries), C the signals, D2 the client below in pieces (the labels H1 to H4 and E1 are the owner's choices for it), E offline. Code comments cite them.

### One way in: "subject S is at version V"

Everything live goes through one function on the device, `heard(subject, version, origin)` (`lib/data/live.ts`). Three sources call it:

| Source | When | Notes |
|---|---|---|
| A signal from the vendor | Another page wrote | `origin` is this page's: ignored |
| A command's `wrote` | This page wrote | Applied in place when held at `from` (H4); an empty `wrote` asks "since" for what is on screen |
| The poll | Every turn, at once on reconnect, on the tab coming back, on `online`, on the first touch after a rest | The same signals the vendor would have carried |

Two things listen:

- **A held subject** below `version` asks "since" (signals within 60 ms are gathered into one request).
- **A named answer** whose query reads `S` is asked again with `If-None-Match`. Beside the `ETag`, `x-reads` names the subjects and heads it was read from, so the device needs neither the query's schemas nor its `reads`; past 2 KB it says `*`, and the answer is asked again on any move. A `304` keeps the answer as it is: no parse, no render. A paged answer's pages are tagged one by one. An answer still on its way when a subject it reads moves is asked again as soon as it is kept.

### The poll by subject, and its pace

`GET /api/v1/changes?since=` answers `moved`, the `{ subject, version }` pairs that moved after `since`, cut by the same rule as the token's channels, read from `subject_heads` by version. `changed` (resource names) stays for the untagged named answers. A first ask and a visitor get no `moved`; a cursor ahead of the store or more than 1,000 moved answer `everything`, and the device asks "since" for all it holds. Every read carries `x-change-seq`, named queries and `304`s included; a page's cursor is the lowest among its reads, never from an ask of its own, which could skip what moved between the two.

The pace is two rules. On a page in use: **fast while no live connection is open and telling, slow while one is.** Without a socket the poll asks every 1.5 s signed in and 5 s for a visitor, with its backoff; with a socket open and telling, every 60 s. On a page at rest, every 13 minutes, socket or not.

**A page at rest** (`lib/data/pace.ts`). Every ask on a timer is a database query, `/signals` included, and Neon suspends the database only after five minutes with none: until 2026-12-28 one visible, untouched tab kept it awake for as long as it was open, and the month's quota ran out. So:

- **In use** is touched (pointer, key, wheel, finger, focus, coming back on screen) in the last 5 minutes, or showing play. Everything else visible is at rest. The first touch after a rest asks the feed at once, connects at once if there is no socket, and asks again for what failed to load.
- **Showing play** keeps the pace of a page in use with no touch at all, since a screen on a table at the court is only looked at: a day or a championship this tab holds (or the public page shows) with a day or game not over, from 1 hour before its start to 6 hours after, or a championship game ended within the last hour. **Correctness wins over the saving here**: a tab open on a match day keeps the database awake.
- **The turns are the clock's**, the same 13-minute marks on every device plus up to 15 s, so any number of pages at rest wake the database once together. The token is renewed on the same marks, in use or not.
- **Each renewal asks the feed first**, waits 15 s and only then replaces the connection. A new connection starts coverage again (below), so without that ask a socket at rest would never be judged.
- **At rest with no socket, or a deaf one**, a turn that finds something moved brings the fast pace back for 5 minutes. With a socket that tells, it does not: the socket brings the next move.
- Failures at rest are tried again quickly a few times (five asks, six connections), then once a turn. A screen with nothing to show asks every 30 s in use and once a turn at rest.
- **A hidden tab asks nothing**: at its next renewal it lets the socket go, and connects and asks when it comes back.

What is left: a page at rest still wakes the database once a turn, about 5 minutes awake in every 13.

**A deaf socket.** "Open" means open and telling, proven by evidence, not trusted because it subscribed. A socket can subscribe and then hear nothing (a vendor key refused or expired, a wrong host, publishes timing out). So:

- Every signal the socket delivers is noted with its version, this page's own writes included (an echo proves delivery).
- Each poll answer's `moved` is compared with what the socket told (`untoldBySocket` in `@repo/domain` `deaf-socket.ts`, stated in the money and trust suite). A move the socket has not told within 5 s (`socketGraceMs`) makes it **deaf**: the poll goes back to its fast pace at once, and the page counts it (`deaf` in `client.data`).
- A socket that subscribed and never delivered anything is judged the same way, by the first slow poll that shows a move.
- **How long that takes**, from the first move it does not tell: up to about 65 s on a page in use or showing play (the 60 s poll and the grace), up to about 13.5 minutes at rest (the next turn), and about 5 s from a touch after a rest. What moved shows as soon as the feed answers, before the judgement.
- Only a window the socket covered end to end is judged; the first answer after it subscribes only marks where coverage starts. `everything`, a restored store or an API that names no `moved` start coverage again.
- Deaf is kept across reconnects, since a new token does not make a refused key work. Only a signal the socket delivers clears it.
- Being wrong costs only a fast poll. Only `moved` is evidence, never `changed`.
- **No socket on the rows engine**: there a write publishes nothing, so `/api/v1/signals` answers `vendor: none` unless `store_meta.engine` is `typed`, read on every ask (`connectionFor`).

### The public channel and the personal one (E1)

A published championship has a public channel, `public:<championship>`, a head like `cups:`, moved by its row while published and by its games, events and rulings, carrying only what its public page shows; anyone on its page hears it, signed out included (`?public=` on `/signals` and `/changes`). Rows the page only names do not move it. An open call's write moves `calls:<person>` for each person its applications name, told on their own channel. Only the Descobrir list refreshes on focus or every 30 s. Version skew: `/changes` tells the new keys only to a client that sends `feed=2`, and `?public=` is a parameter, not a header older builds already send.

### The store (piece 4)

- **One request in flight**, and what screens open in the same task goes in one request: two answers applied out of order could put an older copy of a shared row over a newer one. An answer is applied in one task, each collection in one sync transaction. A subjects answer older than what the device now holds is dropped and asked again.
- **Who holds a named row**: a subject holds every row of a nameable resource that its rows name, whichever part of the answer carried it, and what those name in turn. A named row only an older row names keeps its holders.
- **A subject is let go 30 s after nothing holds it**, so going back asks only "since"; its rows go unless another subject holds them.
- **A move heard while an answer was on its way asks again.**

### The outbox (piece 5)

Section 6. A refusal undoes exactly its tap, and the leader shows one toast with how many were not saved.

### Device storage (piece 6)

- **One SQLite file per account in OPFS**, opened before anything is asked; the package and its worker load on demand, never with the first script. Restored subjects are ready before any request and are asked "since" once, when first opened.
- **A subject restores only when all its collections agree** on its marker; one that does not lets its rows go and reads whole when opened.
- **What is let go is gone from the file.** It opens with SQLite's `secure_delete`, so a deleted or rewritten row is zeroed. A release whose read rules hide something thus removes it from the device at its first start: a subject still held reads whole under the new `access`, and one nothing holds is let go 30 s later.
- **A collection's `schemaVersion` follows its schema** (derived, never numbered by hand); a change empties that collection and its markers, so its subjects read whole. The outbox is apart and is kept.
- **What a device keeps belongs to one account.** Signing out (any link to `/sair`) removes the account's file and its waiting commands first, and tells the other tabs first so the leader closes its handle. A start under another account, or none, removes the other files; their waiting commands stay set aside, because an ended session is not a sign-out. A read answered `unauthenticated` removes the file; a lost membership arrives as `missing`, and its rows leave. A signed-out page keeps nothing. An answer or a `wrote` that lands after sign-out writes nothing. A page whose account changed under it reloads under the new one.
- **A page back from the back-forward cache reloads**: the database worker ended with it.
- **"Zerar dados"** removes every kept file and every waiting command before the reload.

### What the device keeps across builds

The kept file is named by the protocol between tabs and by the *kept format* (`keptFormat` in `@repo/domain`): a revision raised by hand and a digest of what each subject carries (`subjectContent`, `historyDayContent`, `namedResources`). A file of any other name is removed when the store opens, so a device holding a previous build's subjects reads every one whole, never "since" a version that meant something else. **Raise `keptRevision` when the meaning of a subject changes in a way its content lists do not show.** Within one format, a changed row shape empties its collection, and another epoch reads everything whole.

**Tabs of two builds or two accounts never lead or follow each other.** The leader lock, each tab's lock, the store's channel and the file carry one generation (`tabGeneration`: the tab protocol and the kept format) and the account. The outbox is shared across builds (one database), so sending takes one Web Lock every build shares (`outbox-send`): two leaders take turns, and a command sent twice is applied once.

### Reading ahead and the counters (piece 8)

- **Reading ahead** (`lib/data/subjects/prefetch.ts`). On intent, `intentProps(key)` asks a day's or championship's subject when the pointer comes over its link, a finger touches it or it takes the focus. When idle, `readAheadAround(group)` waits for the core, then asks what the home most likely leads to (the day being played, else the next; the latest finished day held; every running championship), again each time the core moves. A subject read ahead is kept 5 minutes, at most 8, oldest let go first; nothing is read ahead while the page is hidden or offline.
- **The production counters** (`lib/data/subjects/counters.ts`): once per page, as it goes, one report of kind `data` in a batch of its own: device kept or in memory and why, unsent commands and the oldest one's age, subjects read whole though held and why, commands refused on replay by code, the delay from a page's own write to its signal coming back, and read-ahead used. Counts and fixed reasons only, kept as `client.data` events (`docs/operations.md`).

### The switch (piece 9)

Every live read and write is on the subject layer. A write asks again what its answer's `wrote` names (`askAfterWrite`): the tagged answers read from a subject it moved, and the untagged answers and history pages of the resources it wrote; with no `wrote` to go by it asks every one. A cold deep link to a day costs two round trips: `me` with the day, then the day's group core.
