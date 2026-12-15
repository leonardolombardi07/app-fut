# How the app loads data: the plan

Planned on 2026-12-09 from the brief this file held before and the audit of 2026-12-09 (its items 4 and 8; the file is gone, its decisions are in the roadmap). The owner answered questions A to E, then delegated the rest ("the best stack and the best experience, never what is convenient; the hard path if needed"). Section 1 says who decided what. `docs/architecture.md` sections 5, 9, 10, 17 and 19 carry the outcome; where they differ from this file, architecture.md wins.

Needed before a second group or open sign-up. Nothing here is built; stage A's throwaway proof ran on 2026-12-10 and its findings are section 16. Scoped reads with the first field-level rules (C20.7) are planned apart and come first; this plan builds on them.

## 1. The decisions and the stack, for review

"Owner": answered by the owner in the session. "Session": decided by the planning session under the owner's delegation, open to a veto. "Changed": differs from what the owner answered, with the reason.

| # | Decision | Choice | Why | Who | Proven? |
|---|---|---|---|---|---|
| 1 | How rows are sorted | By subject (what a screen opens): a group's core, one day, one championship, a group's history, the directory, a person | Match events are live tonight and history every other night; a resource has no single cut | Owner | Design only |
| 2 | Ways to read | Three: a subject's snapshot, a page of history, a named query | Raw rows only where the browser must compute at once; small answers everywhere else | Owner | Design only |
| 3 | A subject's first read | **One request for the whole subject at one version** (`/api/v1/subjects`), not one list per resource | One round trip on a phone, and nine lists read at nine moments can disagree | **Changed** (owner agreed to "the list endpoint with a scope") | **Proven** (stage A, 2026-12-10), with two corrections to the wire shape (section 16) |
| 4 | Where projections run | A live or opened day and a championship in the browser; everything over history or across groups in the API, on request | Instant taps need raw rows; history and other groups' rows must not travel | Owner | The split exists in code today |
| 5 | Remembering served answers | The reader-free result is remembered until the history version moves; the reader's rules run on every request; the browser revalidates with an `ETag` | A cache keyed on version alone would hand an organizer's answer to a member | Session | Design only |
| 6 | Stored projection tables | Rejected, reopened by name only past 300 ms cold at real volume | "Never stored" (architecture.md section 5) holds; no worker exists | Owner | - |
| 7 | The rating | Split: the API serves results and the peer mean and count, the browser finishes with the live overall | A live attribute edit must move the rating at once; raw peer scores may not travel | Owner (split), Session (mean and count) | Design only |
| 8 | A signal | A subject and its version, nothing else; the browser asks the API what changed since | Reconnect, tab return and a returning visit are one question; nothing passes through the vendor | Owner | Design only |
| 9 | Signal vendor | Chosen by a one-day trial behind the `signals` port, before the client is built: AWS AppSync Events first; Azure Web PubSub only if it fails its first check (section 7) | In Sao Paulo, tokens our API signs alone, no SDK to carry, and the lowest cost at every size | Owner (a trial of two); **Changed**: Azure replaces Pusher, whose tokens need a call per channel and native modules on React Native | To prove (stage C) |
| 10 | The poll | Kept for good as the fallback, about every 60 s; no interim pace (lean order) | The database was awake 7.9 of its first 38.6 hours | Owner | Measured need |
| 11 | Server memory | Reads leave the in-memory copy with the cut; writes when the handlers move | The new reads are SQL by subject anyway; handlers do not yet say what they read | Owner | Design only |
| 12 | Client store | TanStack DB stays, with a **collection adapter of our own** on its documented sync interface, fed by subject snapshots | Live queries over local rows, optimistic state and device storage in one library shared with the native app; no other library offers all three on our own API | Session | **Proven** (stage A), with one condition: one tab runs the adapter (section 16) |
| 13 | The write path | **The library's optimistic transactions and one ordered outbox**, replacing rows written as if confirmed and the read barrier | Kept on a device, a row the server never got must not look confirmed; a re-read must not erase a tap | Session (**changes** architecture.md section 9's wording) | **Proven in one tab** (stage A). **Replaced in part** for a second tab: the package does not take another tab's commands; a proposal for the owner is in section 16 |
| 14 | Kept on the device | The core and opened subjects, per account, in SQLite; the app opens on its last data | Opening must not wait for the network | Session | **Proven in the browser** (stage A; OPFS, two tabs); the native app not tried |
| 15 | The offline match day | Through the API alone: device storage, the durable outbox, the "since" read. No sync engine | The only option with read rules in one place, nothing irreversible on Neon, a database that sleeps, and Sao Paulo today (section 9) | Session (**changes** the PowerSync intent; the owner agreed on 2026-12-09) | Stage A's part proven in the browser (section 16); stage E's on phones to prove |
| 16 | An early proof | A throwaway branch (stage A) proves decisions 3, 12, 13 and 14 against the mock **before** the contract is touched | The wire shapes must come from a client that ran, not from a guess | Session | - |
| 17 | The order | Six stages (section 11), each piece built once in its final form; one switch of the live read and write path | A stage that builds what is later thrown away buys nothing | Owner, 2026-12-09 ("jump to the right way"); **replaces** the fifteen cautious steps | - |
| 18 | Starting with no connection | A service worker caches the app's shell and an opened day's code, messages and photos | Rows on the device are useless if a reload shows the browser's error page | Session (found on review) | To prove (stage E) |
| 19 | A way back | Until the old lists are removed, a server flag sends every client back to whole lists and resource signals | The write path is rewritten on real people's data | **Dropped by the owner on 2026-12-09** with the lean order (section 11), after confirming it earlier that day | - |
| 20 | Tests for the new reads | The contract tests return for the subjects endpoint, history pages and new named queries only: who may read what | A wrong reader rule there is a leak; the no-tests rule (`AGENTS.md`) otherwise stands | Session; confirmed by the owner on 2026-12-09 (**changes a standing rule**: `AGENTS.md` is edited in stage B) | - |
| 21 | Encryption of what a device keeps | None on the web; sign-out and a lost membership remove it | The browser offers no key store that survives the threat (a person holding the unlocked phone) | Session; confirmed by the owner on 2026-12-09 | - |
| 22 | TanStack DB version | The proof (stage A) first moves the pin from rc.1.5 to the latest release candidate | The storage and outbox packages are released against the newer one; proving on an old pin proves little | Owner, 2026-12-09 | Done on the proof branch: rc.1.8 (section 16) |
| 23 | Ids | New entity ids become time-ordered (UUID version 7), under the conditions below the stack table | Compact indexes and a stable creation order for ties; makes architecture.md section 5 true | Owner, 2026-12-09, after an evaluation | - |

The stack this ends with:

| Layer | Choice | Status |
|---|---|---|
| Client store | TanStack DB (release candidate), our subject adapter, live queries | In use today with whole lists |
| Device storage | TanStack DB's SQLite persistence: OPFS in the browser, `expo-sqlite` in the native app; memory alone where the browser has none | Tried in the browser in stage A (section 16); not in the app |
| App offline | A service worker for the shell and an opened day's code and photos | Not in the repo today |
| Writes | TanStack DB optimistic transactions; `@tanstack/offline-transactions` as the durable outbox, or our own behind the same interface if the proof says so | Tried in stage A (section 16); a second tab needs ours (proposal there) |
| Read API | Hono, Postgres on Neon: subject snapshots, "since" reads, history pages, named queries with `ETag` | Named queries exist; the rest is new |
| Projections | `@repo/domain`, the same functions in the browser, the API and the mock | In use |
| Signals | AWS AppSync Events (first choice, by trial) behind the `signals` port; the poll as fallback | Poll only today |
| Sync engine | None. Neon Realtime is the one to look at again (section 9) | - |

Time-ordered ids (decision 23), evaluated in code on 2026-12-09:

- **Safe to switch**: every id is an opaque string to the contract (`z.string().min(1)`, `packages/domain/src/ids.ts`) and to the store (a `text` key), so old random ids, the imported group's ids and new ones mix freely. No migration. The few sorts that end in `a.id.localeCompare(b.id)` only break ties, which then fall in creation order.
- **One thing breaks, and must be fixed in the same change**: an invite's id is `newId().slice(0, 8)` (`apps/web/src/lib/data/commands.ts`). The first eight characters of a version 7 id are the clock, the same for about a minute: two invites would collide and the link would be guessable. An invite's code gets its own random generator. Any id that is also a secret stays random.
- **What switches**: entity ids made in the browser (`newId`, `apps/web/src/lib/data/clock.ts`) and those the API mints (`typed-store.ts`, `store.ts`), through one small generator in `@repo/domain` that is handed the time and the random bytes, so the package stays pure. **What stays random**: command ids, request ids, a page's client id, invite codes.
- **What it must never be used for**: order between devices. A phone's clock can be wrong and an offline goal keeps the id it was given, so history pages still page on the row's own date (section 4) and the order of a match's events stays the event's own time and sequence.
- **What it gives away**: an id says when its row was made, to anyone who sees it (a player's id on a public championship page says about when they joined). Accepted: the same pages already show dates.
- A change of its own, before stage B; it touches no contract.

## 2. What was found

Read from code:

| Fact | Where |
|---|---|
| Every page, public ones included, preloads all 39 lists whole; nothing is kept between visits | `apps/web/src/lib/data/warm.ts`, `ready.ts`, `data-gate.tsx` |
| Waiting for data (`useReady`), the read barrier and the refresh after a command are keyed by resource name | `ready.ts`, `write-queue.ts`, `send.ts` |
| An optimistic row is written into the collection as if the server had confirmed it (`utils.writeInsert`, `writeUpsert`); the read barrier exists so a re-read does not erase it | `match-log.ts`, `commands.ts`, `write-queue.ts` |
| `useGroupInsights` reads a group's whole finished history (10 resources) and feeds the group home, statistics, the player profile, championship overviews and the whole pelada day; it leaves the live match out on purpose | `insights.ts` |
| 16 hooks read a whole list across groups (`useMatches`, `useAllSessions`, `usePlayers`, `useGroups`, ...); the shell reads every session and the group's ledger on every screen; commands scan whole lists too (`eventsOf` in `match-log.ts`) | `queries.ts`, `routes/app/-shared/my-groups.ts` |
| The server gives every row a scope (`g:`, `k:`, `s:`, `p:`, `v:`, `c:`), a `version` and a `gone` mark, and records per write the keys and scopes it changed (`store_changes`); the feed answers resource names only | `apps/api/src/typed-schema.ts`, `typed-store.ts`, `store.ts` |
| The 12 named queries, the lists and "who may read" all run over each instance's in-memory copy of every row | `packages/mocks/src/queries.ts`, `apps/api/src/scope.ts` |
| A rating combines the overall (attributes, edited live), results (history) and peer scores (one per reviewer, raw) | `packages/domain/src/rating.ts`, `review.ts` |
| TanStack DB's sync interface (`begin`, `write`, `commit`, `markReady`, `loadSubset`, `unloadSubset`, a `snapshot` transaction) is in the installed version | `@tanstack/db` 1.0.0-rc.1.5, `types.d.ts` |

Measured in production (read-only SQL, 2026-12-09):

| What | Number |
|---|---|
| All 39 lists | about 224 KB of JSON; 21 are empty (no ledger, reviews or media rows yet) |
| Largest | match events 123 rows (41 KB), attribute changes 63 (40 KB), memberships 56 (35 KB), attendances 113 (25 KB) |
| One pelada as logged today | 11 to 20 events, 14 to 20 attendances, 1 to 8 matches: about 45 rows, 10 to 15 KB |
| Database awake | 7.9 of its first 38.6 hours |

By arithmetic, not measured: a weekly group adds 0.6 to 1 MB and 2,500 to 4,000 rows a year once the caixa, reviews and media are used; 100 groups for a year is about 100 MB of raw rows, 1,000 about 1 GB, held by every API instance and loaded on every cold start. One visible tab makes 2,400 polls an hour, two function calls each. So the first things to break are the server's memory and cold start, a change re-downloading a whole list, and the screens that cross groups; a member's own download breaks later.

Release status (each product's own pages, 2026-12-09): TanStack DB is a release candidate (latest 1.0.0-rc.1.7; the repo pins rc.1.5), with no stable 1.0. Loading by the query asked, paged live queries, SQLite persistence (browser, Expo, React Native) and `@tanstack/offline-transactions` (1.2.1) are shipped. None of the last three is installed here: what is said of them below comes from their docs and is **to prove**. On 2026-12-10 the latest was rc.1.8 (published that day, with `@tanstack/browser-db-sqlite-persistence` at the same number); stage A ran on it (section 16).

Not measured: download and first-screen time on a phone; database time per poll. Stage A takes them.

## 3. Subjects

Rows are sorted by **subject**, the thing a screen opens.

| Subject | Key | Rows | Size |
|---|---|---|---|
| Group core | `core:<group>` | the group, memberships, invites, groupInvitations, ties (with `ties.view`), pools, series, vouches, the competitions' rows, the sessions not yet finished | Bounded by the roster |
| One day | `day:<session>` | its session, attendances, teams, nextMatches, teamDrafts, matches, matchEvents, tallies, polls, its media rows | Bounded by one evening |
| One championship | `cup:<competition>` | its competition, matches, matchEvents, rulings, competitionLog, noticesSeen, competitionPolls, teamDrafts, its media rows | Bounded by its games |
| Group history | `history:<group>`, paged per resource | past sessions, ledger, attachments, attributeChanges, reviews, overrides, media, mediaNotes, mediaFiles | Grows without end |
| Directory | named queries | venues, venueChanges, clubs, venueMedia, bookings, openCalls, availabilities | Grows with the country |
| A person | `me` | the reader's own player row, their memberships, invitations and availabilities | Crosses groups |

Rules:

- **A subject is a key added beside a row's stored scope, not a new scope.** The stored scope (`g:<group>`, `k:` for an open championship, `p:`, `v:`, `c:`) keeps deciding who may read, which lock a write takes and who hears of it (`scope.ts`, docs/backend.md "Locks"). The subject says which rows travel together.
- **A row may sit in two subjects**: a session's own row is in its day and in the core or the history; a championship's row is in the core and in its own subject. A write to it moves both versions.
- **Past sessions and the ledger are history.** A balance needs the whole ledger, and nobody needs the raw rows to see a balance.
- **Reviews and ties** never travel raw to anyone but organizers (C20.7's field rules).
- **A row belongs to a subject by its own fields only** (its group, session, championship or player), so one write moves a known, small set of versions and "since" sees every change.
- **Rows a subject only names travel beside it, not in it**: the people and photos its rows name, and the venues, bookings and calls a group or a day names (the day's places and the group's usual days compute from venue rows). Each stored row keeps the sequence number of its last write; a snapshot carries the named rows the reader may see, cut by the field rules, and a "since" answer carries those written after `since` or named for the first time by a changed row. A person editing their name therefore moves no day's version, yet every open subject that names them picks the change up at its next read.
- **Nothing in a subject slides with time.** The core holds the sessions not yet finished; "the latest finished days" on the home and what the shell shows of a person's other groups (name, picture, next session) are named queries (`groupFacts`, `myGroups`).
- **The directory has no subject**: a venue page, the agenda, Descobrir and the calls are named queries, paged, since nobody holds the country's venues. Choosing a place asks `venueDirectory` (piece 9): by every word of the name, neighbourhood, city or address, nearest first from a point or by name, a page at a time on a cursor that is the last venue's place in that order; the venues a held subject names travel beside it instead.

Who may open a subject (architecture.md section 10, applied in `scope.ts`):

| Reader | Core | Day | Championship |
|---|---|---|---|
| A member of the group | Yes, by role and field rules | Yes | Yes |
| An outsider playing that session (a hired keeper, someone from a call) | No | Reduced: its overview, matches and plain team lists; no attributes, ratings or other sessions. Signals reach them on a channel of that day alone, named in their token | - |
| A signed-in person, not a member, on an open championship (`k:`) | - | - | What its public page shows, kept fresh by the poll (no channel) |
| A visitor, or the holder of an invite link | No subject: the named queries `championship`, `sessionAt` and the invite page's query | | |

A subject a person may no longer open answers as a missing one, and the browser drops its rows.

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

Corrected by stage A (section 16): the request names the epoch the device holds, so a device from another timeline gets whole snapshots without a second round trip (tried). **Proposed, not tried**: the rows the subjects name travel once per answer in `named`, not once per subject; the proof sent them per subject, and three subjects of one group carried 52 person rows for 19 people, about 8 KB of a 36 KB answer. The device then counts a named row as held by every subject in the answer whose rows name it, which is what releasing a subject needs.

- **One request for any number of subjects**, each read at one version inside one database snapshot. Opening the app is one request: the person's subject, their group's core and the subjects last open, each "since" what the device holds.
- **Which rows a subject holds** is section 14's table, resource by resource.
- **Without `since`**: every row of the subject the reader may see, and the rows it names. **With `since`**: rows changed after that version and keys removed, from a new `subject_changes` table the write transaction fills (subject, sequence, resource, key, gone), and the named rows as section 3 says.
- **A match event knows only its match**, and a media note only its media item: they are read through their parent (`match_id IN (the day's matches)`), and a media item by its context on an expression index. **Corrected in stage B**: not stored `session_id` and `competition_id` columns filled by the write path, because the previous build keeps writing during a release and after a rollback and would leave them empty for good, so a row it wrote would be missing even from a whole read. A snapshot is one indexed query per resource, the parent's a subquery.
- **A full snapshot comes back instead** when `since` is older than what `subject_changes` keeps (30 days), or when `access` differs. `access` is a short digest of what this reader may see in the subject (their role, `ties.view`, the caixa's visibility); it changes with a role or a setting, which is not a row change the "since" read would show.
- **A version** is the latest sequence number (`store_meta.seq`, already ordered by commit) of a write that touched the subject, kept in a new `subject_heads` table by the same transaction. It is a cursor, not a projection.
- **A write the log did not see is never answered as "nothing changed".** The log is whole up to the last write that kept it (`store_meta.subjects_seq`, moved in the statement that takes the head). Anything else that moves the head (the previous build during a release or after a rollback, the rows engine, a move) leaves it behind; the next write, and every read meanwhile, then treats everything up to the head as before the floor (`subjects_floor`), so a device holding less reads its subjects whole. A version is never reported below the floor, in a read or in `wrote`.
- **Versions stand on one fact: writes commit in sequence order.** The store takes the number with `UPDATE store_meta SET seq = seq + 1` inside the write's transaction (`apps/api/src/store.ts`), so every write in the app waits for the one before it to commit, and a reader that has seen 1907 can never later be handed 1905. That is also a ceiling: all groups' writes run one at a time. It is measured (how long a write waits for that row, stage A) and reopened by name when the wait passes 50 ms at the 95th percentile. The replacement is then a sequence per stored scope under the scope's own lock, with a subject's version taken from it; never a plain database sequence, whose numbers commit out of order.
- **Every answer carries the store's `epoch`** (it changes when the database is restored to another timeline). A device holding another epoch drops what it knows of versions, reads its subjects whole, and holds its outbox until then; its queued commands are then sent as usual, safe because each carries its own id.
- **`subject_changes` is pruned** past 30 days by a daily scheduled call to the API, in batches, raising the floor to what it dropped; never inside a person's write. **Corrected in stage B**: the schedule is a GitHub Actions workflow beside the nightly export (`subjects-prune.yml`, calling `POST /api/admin/subjects/prune` with the admin token the release already holds), not Vercel's scheduler, which would need a secret of its own; until the worker exists.
- `POST` because the keys and versions are a body, not an address; it is a read and is never retried as a write.

### A page of history

`GET /api/v1/{resource}?subject=history:<group>&before=<cursor>&limit=50` answers `{ rows, next }`, newest first. The cursor is the row's own date (a session's start, an entry's date, a change's time) with the id as tie-break, both compared byte by byte, on an expression index added in stage B. A page is cut as the history subject is; where the cut leaves it short it reads on, so a page is full unless the history ends, and the cursor is always a row the reader got. Not the id alone: `newId` makes random ids (`apps/web/src/lib/data/clock.ts`) and the imported group's are not UUIDs at all, though architecture.md section 5 calls ids time-ordered (a follow-up of its own). Used where a screen lists raw history: past sessions, the ledger's entries, the attribute log, media, reviews (organizers). Opening a past session opens its `day:` subject, exactly as a live one.

### A named query

As today (`packages/domain/src/queries.ts`, `GET/POST /api/v1/queries/{name}`), plus:

- every answer carries an `ETag` made of the version it was computed at and the reader's `access`; the browser asks again with `If-None-Match` and gets `304` without anything being computed;
- the browser keeps the last answer per query and input and shows it at once while it asks (and keeps it on the device, section 8).

### In the browser

- **One collection per resource stays** (the native app shares them, architecture.md section 15). They are fed by one adapter of ours on TanStack DB's sync interface. **A screen names the subjects it opens** (`useReady('day', sessionId)`, the route's loader, a prefetch); a shared subject store makes the snapshot request, writes each resource's rows into its collection in one transaction, and releases a subject nothing holds (least recently used first, after a grace). Live queries then filter local rows, as today. A subject cannot be inferred from a query's `where`, since a match event's row does not say its session; whether the library's `loadSubset` is of use at all is one of stage A's checks.
- **"Is it loaded" is per subject.** `useReady` takes subjects; a screen suspends on the subject it opens, not on 39 lists. `preloadAll`, `warm` and `useLoadGrace` go; the `/app` loader starts the person's subject and the core.
- **A row that fails the contract is dropped and reported** (`/api/v1/telemetry`); its subject still loads.
- **Several named queries opened together travel as one request** (the profile opens five): the queries endpoint takes a list and answers each with its own `ETag`.
- **Commands stop scanning whole lists**: `eventsOf` and the like read the day's rows through the subject.

## 5. Projections

| Projection | Runs | Why |
|---|---|---|
| Score, day table, leaders, roster, rotation, who is on the pitch, a day's own statistics | Browser, from the day's rows | Instant with optimistic writes; works offline |
| Championship table, scorers, suspensions, bracket | Browser, from the championship's rows; the public page keeps its named query | Bounded by its games |
| Records, show-up rate, the peer mean, bonds, statistics and rankings, recaps and facts, the trust profile | API | Whole history |
| Balances, the shell's debt badge | API | Money is confirmed first; the caixa's visibility rule runs on the server |
| Review summaries and trends | API | Raw reviews do not reach non-organizers |
| A person's career, network cards, contact, people search, Descobrir, a venue's agenda, addresses in use | API | Cross groups (architecture.md section 10) |

- **On request, never stored.** A named query runs the same `@repo/domain` function over its subject's rows, read from Postgres.
- **What moves a group's history version**: a day finished, reopened or corrected after finishing; a ledger entry; a review; an attribute change; a membership change. A goal moves its day's version only, so a night of taps never discards the served history.
- **What is remembered** (per API instance, in memory) is the reader-free reduction, keyed on the versions of every subject the query reads (section 15): every player's records, every balance. **The reader's rules run on every request.** An answer is never remembered per version alone.
- **The rating is split.** The API serves each player's results and their peer part as a trimmed mean and a count; the browser applies `computeRating` with the overall from the core rows, so a live attribute edit moves the rating at once. `RatingInput.peerScores` (one raw score per reviewer) becomes `peer: { mean, count }`, present from three reviewers (section 15): with one reviewer the raw array is the review itself, which section 10 gives to organizers only. The rule for any number a live edit feeds: the API serves the reduced history, the browser finishes it.
- **A day becomes history when it is marked finished.** Until then it is not in the served history, as `useGroupInsights` behaves today.
- **The mock answers every named query with the same code**, so the prototype keeps working.

The named queries to add, in short (section 15 has each one's input, answer and reader's rule):

| Query | Answers | Replaces |
|---|---|---|
| `groupForm` | per player: results, peer mean and count, show-up rate, records, the last overall move and attribute diff, the finished days they were at | `useGroupInsights` (ratings, reliability, records, changes) |
| `groupStats` | the statistics tables for a group and a period or one championship; sorting and tabs run in the browser over one answer | `useStats`, `groupStats` over raw history |
| `groupBonds` | pairs that play well together, and ties' effect for who has `ties.view` | `useBonds` |
| `groupFacts` | recaps and facts of recent days and finished championships, for the home and the lists | `useSessionFacts`, `useCompetitionFacts`, `useRecent` |
| `groupMoney` (exists, as it is) | balances, the pot, unpaid charges | `balances` over the raw ledger |
| `playerReviews` | a player's review summary and trend, by section 10's rules | `usePlayerReviews` over raw reviews |
| `trustProfile` | players' trust profiles (`networkCards` exists already) | `useTrustProfile` |
| `career` | a person's own history in every group | `useCareer` |
| `addressFree` | whether an address is free (`sessionAt` resolves one already) | `useSlugsInUse` |
| `myGroups` | for the shell: each of the reader's groups with its name, picture, next session and the reader's balance (the debt badge) | `useMyGroups`, `useNextSessions` over every session |
| `seriesTable` | a league's seasons and tables | `ligas/$seriesId` over every match |

## 6. Writes

Today an optimistic row is written as if the server had confirmed it, and a read barrier keeps re-reads from erasing it. Kept on a device that is wrong (after a restart a goal the server never got would look saved), and with a "since" read it is unnecessary.

- **An optimistic command is a TanStack DB optimistic transaction.** Its rows live in the optimistic layer over the confirmed rows; a re-read never erases them; a refusal removes exactly them. The read barrier (`write-queue.ts`, `readSettled`) goes.
- **One ordered outbox per device** sends commands in the order they were made, each under its one command id, as today. It is durable from the start (`@tanstack/offline-transactions`, or our own behind the same interface if the proof says so): what was not sent survives a closed tab and a restart, and is shown as waiting until sent.
- **A command's answer names what it wrote**: `{ "wrote": [ { "subject": "day:S", "from": 1906, "version": 1907 } ] }` in place of the empty answer. If the device holds the subject at `from`, nobody wrote in between: for a command whose local row is exactly the stored row (match events, presence), the optimistic rows are confirmed in place and the device is at `version` with no further request. Otherwise it asks "since". This replaces refreshing a command's `touches` by resource name. **Corrected by stage A** (section 16): each entry also carries the rows of exactly that write, `{ "subject", "from", "version", "changed", "gone" }`, and the device applies them when it holds `from`, for every command, not only those whose local row is the stored row. An answer with an empty `wrote` (the command id was already applied, so its reply was lost before) means "ask since" for the subjects on screen.
- **What may wait offline**: the optimistic commands of architecture.md section 9 only (match events, presence, team management, live attribute edits). **Confirmed-first commands never queue**: they wait for the outbox to drain, then need the connection, and fail at once with a clear message without one. Money and trust are never optimistic and never queued.
- **A refusal on replay** (the day was closed by someone else, a team changed underneath): the command leaves the outbox, its optimistic rows are removed, the subject is read again, and one toast says how many actions could not be saved. Later commands that built on it are refused by the API in turn and fall the same way. Match events are appends with ids made on the device, so two phones offline never refuse each other; compare-and-set commands (teams, the next match) can be refused, and the second person reads the truth back, as online.
- **A tap waits thirty days at most** (owner, 2026-12-12). A waiting command older than thirty days, counted from when it was made (`tooOldToSend` in `@repo/domain`), is not sent: its rows come off the screen, it stays kept on the device marked as not sent (a clock moved back never sends it), and every tab lists it as not sent (`NotSentActions`): which action and when, and per action "send again" or "discard". Sending again makes a new command with a new id and the same input, made now, laying no rows over the screen (the month-old rows would hide what changed since); swapping the old record for the new one is one IndexedDB transaction, so two tabs make one command. Its caller-made ids stay, so had the first try landed with its answer lost, the API refuses the second instead of applying it twice (every optimistic command either sets a value or carries an id the API refuses once taken); the server remembers command ids for ever and prunes nothing. The leader marks old commands before anything else, offline too, so a device opened after a month away shows no month-old tap as about to land. Counted as the refusal code `notSent` in `client.data`. Stated in the money and trust suite (`outbox-age.spec.ts`; a goal sent again after 31 days counts once, `results.spec.ts`); the wiring is proven on `/dev/outbox`. Where the list shows in the app is piece 9's to place (the shell, beside the uploads line).
- **A conflict no longer reloads all 39 lists**: it reads the subjects on screen again.
- **A queued command outlives the release it was made under.** It is stored with the contract version it was written for; the API keeps accepting that shape for as long as a device may hold one (the contract only adds, and a command's input is never narrowed without a new command name). A command the API can no longer read is refused like any other: removed, reported, the subject read again.
- **The way back** from the switch is Instant Rollback of the web app while the old lists answer; it loses commands still waiting in a device's outbox. There is no flag (the owner dropped decision 19, section 11).

## 7. Signals

**A signal is `{ subject, version, origin }`, nothing else.** A browser that holds that subject at a lower version asks the subjects endpoint "since"; one that does not hold it does nothing. `origin` is the page's client id, so a page ignores its own writes.

- A reconnect, a tab coming back and a returning visit ask the same question, so the vendor needs no message history, and no data or resource name passes through it.
- **Channels**: one per group (its days and championships are named in the message), one per person. A short-lived token signed by the API names exactly the channels of the reader's groups, subscribe only; it is refreshed before it ends and after a membership change.
- **Published after commit** by the API over HTTP, from the request that wrote (and from the outbox once the worker exists, architecture.md section 4). A lost publish costs at most one turn of the fallback poll.
- **The poll stays for good as the fallback**: `GET /api/v1/changes?since=` answers the subjects and versions that moved. It asks about every 60 s and at once on reconnect, with backoff on errors and a cached session lookup. Until D2 replaces today's client it stays as it is (every 1.5 s, by resource name).

The vendor is chosen in stage C, before the client is built: a one-day trial of the first choice behind the `signals` port, and of the runner-up only if the first fails its first check. Criteria, in order: a region in Sao Paulo; short-lived per-channel tokens the API signs without calling the vendor; publishing over HTTP after commit; a price that tolerates many idle connections; a light client for the browser and Expo; swappable behind the port.

Checked on 2026-12-09 on each vendor's own pages (docs, price lists); nothing was tried. Costs are arithmetic from those price lists for 200, 5,000 and 50,000 connections at peak (2,000, 50,000 and 500,000 people a month), with assumed message volumes.

| Candidate | Sao Paulo | A token the API signs alone, subscribe only, per channel | Client | Cost a month at the three sizes | Verdict |
|---|---|---|---|---|---|
| **AWS AppSync Events** | Yes: priced in sa-east-1 | Yes by its docs: our API as an OIDC issuer, a per-channel check in a subscribe handler. Whether our token's claims reach that handler is not documented: the trial's first check (a Lambda authorizer if not) | A documented plain WebSocket protocol: no SDK to carry, in the browser or Expo | About $0, $15 to $27, $200 to $320 | **First choice** |
| **Azure Web PubSub** | Yes: Brazil South | Yes, exactly: a signed token names the groups a client is in and it can join no other | A plain WebSocket subprotocol | $49, $245, $2,450 | **Runner-up** |
| Centrifugo, self-hosted on ECS | Ours | Yes, exactly | A small client, no native modules | About $120, $185, $650, plus running it | The fallback once the API is on ECS; not before (no servers of ours today) |
| Pusher Channels | Yes (`sa1`) | No: each channel joined costs a call to our API, with the live socket's id | Needs native modules on React Native | $49, $299, then a sales contract | Dropped |
| Supabase Broadcast | Yes | Partly (rules in its own database) | Not checked | $25, $85, then a sales contract | Dropped: a second database platform |
| AWS IoT Core | Yes | Only through a Lambda | Not checked | About $1, $18, $260 | Dropped: AppSync Events does the same with less |
| Ably | Not shown on its status page | Yes | Not checked | $79, $1,150, about $23,600 | Dropped: no Sao Paulo, priced per person |
| PubNub | Not listed | No: tokens come from its API | Not checked | $248, then a sales contract | Dropped |

What the one-day trial in stage C must answer: whether our token's claims reach AppSync's subscribe handler; what happens to an open connection when its token ends; whether keep-alives and handler runs are billed; the time from a publish on Vercel in Sao Paulo to a phone in Brazil on 4G; whether React Native's WebSocket accepts AppSync's connection header on iOS and Android and how it reconnects from the background; and that an Azure resource can be made in Brazil South.

**Stage C, 2026-12-11 (C22.4).** The port, the tokens and publishing after commit are built and proven locally against a fake adapter (docs/backend.md, "Signals"); a day got a channel of its own for players hired from outside (C24.21 came after this plan). The trial was run on 2026-12-11, below (docs/operations.md, "Signals trial": a template, a key script, `signals-trial.mjs claims|latency|expiry|phone` and a phone page). Read from AWS's pages that day: Sao Paulo is listed for AppSync (`appsync-realtime-api.sa-east-1`); OpenID Connect takes ES256 and finds keys by discovery under the issuer, which must be HTTPS; an `onSubscribe` handler can refuse with `util.unauthorized()` and reads the channel as `ctx.info.channel.path`; claims are documented in a handler's identity for Cognito, **not for OpenID Connect**, so the first check stands as written; HTTP publishing is documented with an API key, Cognito or Lambda, so the API publishes with the namespace's API key; at most five events per publish; a connection lasts at most 24 hours; $1.00 per million operations (handler runs, subscribes and pings counted) and $0.08 per million connection-minutes.

**The trial, 2026-12-11: AppSync Events passes.** Run by the owner in `sa-east-1` from the kit above, then deleted the same day (the stack, the bucket that served the trial's issuer and phone page, the key files). What it answered:

- **Sao Paulo**: the template deployed there as written, the API key on an Event API included.
- **Claims (the first check): they reach the handler.** With our ES256 token (issuer on HTTPS, keys by discovery) the connection was acknowledged; a subscribe to the channel the token names succeeded; one it does not name was refused (`Unauthorized`), and so was the wildcard `/signals/*`. A publish with the API key returned 200 and was heard once; a publish with a page's token was refused (401); a token with a broken signature got `connection_error`. No Lambda authorizer is needed.
- **Latency**: publish over HTTP to arrival over the socket, both on the owner's computer in Brazil, 30 times: median 205 ms, p95 300 ms, max 304 ms. Not measured from Vercel's `gru1`; it should be no slower.
- **Expiry: a token's end does not close the connection.** A connection whose token ended at 120 s was watched for 256 s: never closed, every publish heard (12 of 12), a keep-alive about every minute. The token is checked when connecting and subscribing only. So a page reconnects with each new token, and a person removed from a group keeps hearing that group's channel (subject and version, nothing else) until that page reconnects, at most one token's life when the client does; AppSync's own cap is 24 hours.
- **Phone, the done-when: met.** A phone on 4G, Wi-Fi off, page served from `sa-east-1`: 42 signals, the page's median 595 ms and p95 760 ms, all 42 under one second. Those figures compare the phone's clock with the sending computer's, which was 0.40 s behind (SNTP against `time.google.com`, three samples, 397 to 406 ms); the phone's was exact (time.is). Corrected: median about 195 ms, p95 about 360 ms. Put in the background for a minute, the phone's browser closed the socket (1006) and the trial page does not reconnect, which is why 42 of 90 arrived: the client reconnects when the page comes back and asks "since", as planned above.
- **Cost**: the bill is read the day after (Billing, filter AppSync), to see whether keep-alives and handler runs count. Not yet read.
- Not tried: React Native's WebSocket (with Expo), Azure (not needed).

Ruled out: Neon Realtime (a sync engine in beta, no South America), Cloudflare Durable Objects (none in South America), Momento (no Sao Paulo), Vercel WebSockets (fan-out and tokens would be ours: the rejected own endpoint under another name).

## 8. Kept on the device, and offline

- **Per account, in SQLite** (TanStack DB's persistence: OPFS in the browser, `expo-sqlite` in the native app): the person's subject, the core, the subjects last opened, the last answer of each named query. Signing out or losing a membership removes them.
- **Opening the app** shows what the device holds at once, then one subjects request catches everything up.
- **The match day offline**: the day's subject is loaded whole when the day is opened and again before kick-off, and is held against eviction while the day is not finished. The board reads and writes those rows; the outbox holds what was not sent; a queue indicator says so. The UI is the same online and offline.

What the proof (stage A), the switch (D2) and the phones (stage E) must show, from TanStack DB's own caveats:

- **The library's persistence wraps an adapter of ours**, restores its rows and lets it resume from the stored version. If it does not, the adapter keeps its own rows in the same SQLite file.
- **A subject is a covered read**: loaded whole while online; a query that never ran online does not work offline, which is why subjects are snapshots and not queries.
- **Restored rows do not prove the reader may still see them**: `access` is checked on the first request, and a subject that answers as missing is dropped.
- **A change of the row shape resets the device's copy** (the library has no migrations of it): the app loads again. The outbox is stored apart, so no unsent command is lost with it.
- **Several tabs**: one tab leads the outbox (Web Locks); the others hand it their commands. Stage A found that `@tanstack/offline-transactions` does not do the second half: a tab that is not the leader sends at once without keeping anything, and offline its tap is undone. Section 16 has the proposal.
- **The native app** needs its own storage adapter for the outbox (the package ships browser storage only).
- **Where the browser has no storage for it** (private browsing, no OPFS, a full disk, storage cleared underneath): the app runs from memory exactly as before this plan, says nothing, and reports it once. Offline then lasts as long as the tab.
- **The app itself must be on the device**: rows are no use if a reload shows the browser's error page. Stage E's service worker keeps the shell and, for an opened day, the code, message areas and photos its screens load on demand.
- **What a device keeps is not encrypted** in the browser: a person holding the unlocked phone could read what its owner could. So nothing is kept that the reader could not already see, sign-out and a lost membership remove it, and the account screen says what is kept and offers to clear it. The native app uses the platform's protected storage.
- **iOS Safari may clear a site's storage after seven days without a visit** unless the app is on the home screen: fine for an evening, and the reason unsent commands stay visible until sent.

## 9. Why no sync engine

Researched on 2026-12-09 from each product's own pages. Every engine below syncs reads only, or sends writes through our own endpoints, so the outbox is ours to build with any of them; what an engine adds is streaming rows to the device, which for one evening (about 45 rows today) the "since" read does.

| | The API alone | ElectricSQL | Neon Realtime | PowerSync | Zero |
|---|---|---|---|---|---|
| Status | TanStack DB persistence 1.0 rc; the outbox package 1.2.1 | Its team joined Neon (Databricks) on 2026-08-11; Electric Cloud is winding down; last service release 1.8.1, 2026-09 | Beta since 2026-10; "the protocol isn't stable"; called Electric's successor | Service generally available; its TanStack DB collection Alpha | Generally available |
| Logical replication on Neon (cannot be undone) | No | Yes; keeps the database awake | Yes; keeps scale-to-zero | Yes; keeps the database awake | Yes; keeps the database awake |
| Sao Paulo | Ours | Self-hosted only | No (four regions, none in South America) | Yes | Self-hosted |
| Where read rules live | The API | A proxy of ours that sets each shape | SQL our backend seals | Its Sync Streams SQL | A query endpoint of ours |
| Offline writes | Our outbox | Our outbox | Our outbox | Its upload queue, calling our endpoints | None: refused a minute after the connection drops |
| Offline reads | Subjects loaded while online | Through the same TanStack persistence | Not documented; its adapter loads eagerly only | Yes, local SQLite | Read-only |

Not checked: Convex, InstantDB and Triplit, left out on the assumption that each owns its database.

What would change the decision, by name:

- **Neon Realtime** in sa-east-1, generally available, with on-demand loading and persistence in its TanStack DB adapter: move the read half to it (rules stay in SQL our backend seals; scale-to-zero is kept). Looked at again at stage E and before the native app.
- **PowerSync** (Sao Paulo, offline complete): if stage E's proof fails, once its TanStack DB collection leaves Alpha.
- ElectricSQL and Zero are not candidates: the first has no future apart from Neon Realtime, the second has no offline writes.

Moving later is cheap: the commands, the outbox and the device storage are the same under any of them.

## 10. What a person must feel

Today everything is in memory, so moving between screens is instant once the app has loaded. Cutting the lists must not trade that away. These are requirements, not polish:

| Moment | Requirement | How |
|---|---|---|
| Opening the app again | The last screen's data at once, no skeleton, then caught up | Section 8 |
| Opening a day or championship the first time | One request, started before the tap lands | Prefetch on intent (hover, touch start) and when idle: the live or next day, the latest finished day, running championships, right after the core |
| A tap that opens something (a player, a side view, a sheet) | Its frame at the press, a skeleton shaped like it inside, never a blank or a frozen screen | Reads wait inside the frame (architecture.md section 10, "Frames open at the press") |
| Going back to a screen | Never a skeleton twice | Subjects stay in memory and on the device |
| Statistics, rankings, balances | The last answer at once; a newer one replaces it in place | Answers kept per query, revalidated by `ETag`; tabs, sorting and filters in the browser |
| A tap on the board | Never waits for the network | Optimistic over the day's rows |
| A goal on another phone | Under one second with the vendor; within the poll's turn without it | Signal, then a "since" read of a few rows |
| At the pitch with a bad connection | The day keeps working and sends when it can | Section 8 |
| Every group | The same screens and blocks; a block still loading keeps its place | `AGENTS.md`, "One experience in every group"; skeletons shaped per block |

## 11. The way there

Made lean on 2026-12-09 on the owner's word: "not to skip steps, but to jump to the right way". The planning session's reading of that: a stage is left out only when what it builds is later thrown away. Each piece is built once, in its final form. The owner, the same day: production holds nothing that matters yet. So the way back is the plain one (below). What guards against wrong code stays whatever the data is worth: the proof, the contract tests, the proofs on phones. If production holds data that matters by the time D2 ships, the way back is looked at again, by name. What left the plan:

| Left out | Was there for | Now |
|---|---|---|
| A slower poll by screen (old step 3) | Saving calls until the vendor | The poll stays as it is until D2 replaces it; with one group it costs nothing |
| Signals by subject through the poll first, the vendor later | A smaller first change | The vendor is chosen before the client is built, and the client is built on it |
| An outbox in memory first, durable later | A smaller first change | Durable from the start: the write path is written once |
| The match day on subjects first, the other screens after | Limiting what a bug could reach | One switch of live reads and writes (D2) |
| Old lists refused in one release and removed in the next | Two releases of warning | The lists answered for the releases after the switch (the version-skew rule, docs/backend.md); they went in one release, on the owner's word, without waiting for a week with none asked for (`docs/operations.md`, "The old lists") |
| The flag that leads back to whole lists (decision 19) | Undoing the switch without a deploy | Dropped by the owner. The way back is Vercel's Instant Rollback of the web app, which works while the old lists answer; commands still waiting in a device's new outbox at that moment are lost |

Kept, though the first lean draft dropped it: **screens move to served history area by area** (D1). Nothing in it is replaced later, so it is not an interim stage, and it shrinks the switch to the live read and write path.

What did not leave: the proof before the contract, the migration watched alone, the mock answering like the API, the contract tests for who may read what, the measurements, and the proofs on real phones.

Rules:

- **Merged in pieces, switched once.** Every stage lands on `main` as reviewed pull requests with previews. D2's new data layer is built beside the old one inside `@/lib/data`; the app does not import it until the switch, which moves every live read and write and deletes the old layer. Until then it is run and looked at through the prototype build on a route of its own under `/dev` (the match day on subjects, against the mock), which the switch deletes.
- **The mock moves with the API** (`@repo/mocks` answers subjects, "since", history pages, `wrote` and the new queries with the same domain code), so the web app has one read path in both builds.
- **One writer at a time on the contract.** The queue is C20.4, C21.8, C20.7, C20.10; stage B joins it after C20.7. The id change, stage A and stage C's trial touch no contract and can start now, side by side; C's publishing needs B's versions.
- **Merging is the owner's word**, since it releases. A tab left open keeps working through the switch, since the lists answer for one more release; it fails only when they are removed in stage E (the owner chose not to wait for a week with no list asked for), and a reload fixes it.

| Stage | What | Where | Done when | A person sees |
|---|---|---|---|---|
| A | **The proof and the baseline.** Section 12's measurements taken and written into the roadmap. Then, on a throwaway branch against the mock, never merged, with TanStack DB on its latest release candidate: the subject adapter on the library's sync interface, two subjects and a row both name, five optimistic commands in flight with latency and one refusal, restore from the device, the durable outbox after a restart, two tabs | A branch; findings written into this file | Decisions 3, 12, 13 and 14 are marked proven or replaced, and section 4's wire shapes are confirmed or corrected | Nothing |
| B | **The server, whole**: subjects and versions (section 14; the migration watched alone); the read API (snapshots, "since", `access`, the epoch, history pages, a command's `wrote`, pruning); the named queries with `ETag`s (section 15), after the four projections move into `@repo/domain`; the rating's new input, which reaches today's `insights.ts` in the web app, so the three-reviewer rule starts here; rate limits; the contract tests of who may read what; agents and the admin on the same reads. All from Postgres | `packages/domain` (contract, wire, queries, `rating.ts`), `packages/mocks`, `apps/api` (`typed-store.ts`, `typed-tables.ts`, `http.ts`, `scope.ts`, a migration), `packages/api-client`, `apps/web/src/lib/data/insights.ts`; `AGENTS.md` (the tests' exception) | The mock and the API answer alike; each query cold under 300 ms on ten times today's data; every write moves the versions section 14 says. No screen uses it yet | Nothing |
| C | **The signals**: first the trial, which needs only the owner's AWS account: AWS AppSync Events tried for a day against section 7's checklist (Azure Web PubSub only if it fails its first check); then, on B's versions, the `signals` port, channel tokens signed by the API, and publish after commit | `apps/api` (the port, the adapter, the token) | A signal reaches a phone in Brazil in under a second on 4G | Nothing yet |
| D1 | **Screens move to served history**, one area per pull request, as soon as B's queries are live: the shell, group home, statistics and players, the profile, the caixa, the pelada day (the split rating), championships, Voce, venues and Descobrir. Named answers are kept and revalidated. The poll gets its cached session lookup and error backoff | `apps/web/src/routes/app/**`, `apps/web/src/lib/data` | Nothing calls `useGroupInsights` or a whole-list hook over history | The same screens, equal or faster |
| D2 | **The switch of live reads and writes, in its final form**: the subject adapter and store; readiness per subject; optimistic transactions and the durable outbox; device storage per account; signals from the vendor with the poll as its 60 s fallback; prefetch on intent and when idle; public pages on named queries only; the production counters. Its last pull request moves every live read and write and deletes `preloadAll`, `warm`, the read barrier and every whole-list hook | `apps/web/src/lib/data/**`, `data-gate.tsx`, the route loaders, a `/dev` route until the switch; `AGENTS.md`, `docs/backend.md` ("Reading") | No screen reads a whole list; the match day with several commands in flight and a refusal behaves as section 6 says, on two devices; storage, the outbox after a restart and two tabs hold in the real app; a returning visit shows its last screen with no skeleton; a goal reaches another phone in under a second | A faster first load; the app opens at once; changes arrive in under a second; a failed tap undoes exactly itself |
| E | **Offline**: a service worker keeps the app's shell and, once a day is opened, that day's screens, sheets, message areas and faces (a new release is taken on the next open, never in the middle of a day with unsent commands); the day held on the device; the queue indicator. Proven offline on real phones, across two devices and after a restart. Then the old lists and `touches` are removed from the contract (C22.7) | `apps/web` (a service worker, the build's asset list), the board's screens; `packages/domain`, `apps/api`, `packages/mocks` | Section 8's list holds on real phones; with the network off, a reload on the board opens the board | The day survives a bad connection |
| F | **Writes load per scope**, as the handlers move out of `@repo/mocks` (decision 11, after C20.10): each declares the scope it reads; a per-group copy checked against the group's version; reaching outside fails loudly | `apps/api` | Before a tenth group exists or a cold start passes 5 s, whichever is first | Nothing |

The id change (decision 23) is a pull request of its own before stage B. Stages A to D2 are what a second group and open sign-up need; E is the product's promise for the match day; F closes it.

Where each screen reads after D2:

| Area | Subjects | Named queries |
|---|---|---|
| Shell | `me`, the core | `myGroups` (the badge too) |
| Group home, peladas and championships lists | the core; history pages of past sessions | `groupFacts`, `groupForm`, `groupMoney` |
| Statistics, players, skills, compare, affinity | the core | `groupStats`, `groupForm`, `groupBonds` |
| Pelada day, board, scoreboard, resenha | the core, `day:`; the day's ledger pages (`session=`) | `groupForm`, `groupBonds` (for making teams) |
| A past pelada | the core, `day:` | - |
| Championship | the core, `cup:` | `groupForm` where a player's numbers show |
| Player profile | the core | `groupForm`, `groupStats`, `playerReviews`, `reviewOptions`, `trustProfile`, `groupMoney` |
| Caixa | the core; history pages of the ledger | `groupMoney` |
| Evolucao | the core; history pages of the attribute log | - |
| Media | history pages of media | - |
| Voce | `me` | `career` |
| Venues, Descobrir, goleiro, people search, invite and public pages | `me` | C20.7's queries, `championship`, `sessionAt` |
| League | - | `seriesTable` |

## 12. What is measured, before and after

A baseline at stage A, then at stages B (the queries), D1 (per area), D2 and E, on a production build or a preview, never the dev server (`AGENTS.md`, "Performance"). The build runs in CI or on the preview: this machine is short on memory.

| Measure | Today | Target |
|---|---|---|
| Requests and bytes to the first screen, signed in, on a phone | Data: 40 lists, 458 KB raw at today's size, 582 KB at ten times; subjects: one request, 161 KB. The scripts' bytes are owed (a production build) | One subjects request |
| Time to the first screen, first visit and returning | Not measured | Returning: from the device, no skeleton |
| Opening a day: first time, and again | In memory after the full load. Every list on a fresh instance: 3.2 s (4.2 s at 20 ms); 10.5 s at ten times (14.4 s at 20 ms); warm, 0.2 to 0.9 s. Subjects, all five opened together: on a fresh instance 0.4 s (0.5 s at 20 ms), 0.6 s at ten times; warm 0.11 to 0.14 s (0.28 to 0.34 s at 20 ms); "since" with nothing new 80 to 100 ms (240 to 270 ms at 20 ms), 1 KB | One request, prefetched; again: instant |
| A goal reaching another phone | Up to the poll's 1.5 s plus a whole list | Under 1 s with the vendor |
| Polls and database-awake hours a day | 2,400 polls per tab-hour; 7.9 h awake of 38.6 | The database sleeps when nobody plays |
| A named query, cold, remembered and unchanged | `groupMoney` on a fresh instance 1.9 s (it loads every row first), 3.6 s at ten times and 20 ms; asked again 45 to 65 ms (130 to 170 ms at 20 ms); no `304` yet | Cold under 300 ms; remembered under 50 ms; unchanged: a `304` |
| How long a write waits for its sequence number | One writer: 7 ms. What holds the head for the others: 3 statements and the commit after it, as many as before stage B | Under 50 ms at the 95th percentile, or the rule in section 4 is reopened |
| In production, through `/api/v1/telemetry`, from D2 | Nothing | Counted: unsent commands and their age, commands refused on replay, whole re-reads forced (and why), time from a write to its signal arriving, devices running from memory |
| API cold start and memory per instance | Every row: heap +32 MB, 353 MB resident at today's size; +104 MB, 459 MB at ten times. A subjects read alone: heap +30 to 37 MB, about 305 MB resident. Production not measured | No load for reads; per group for writes after stage F |

**How the API's numbers were taken (2026-12-11, stage B).** The API in one process on a PGlite copy of the seed, at today's size and ten times it, with a pool of five and a modelled round trip of 5 ms per statement (and 20 ms, in brackets). Production runs in São Paulo next to the database, so 5 ms is on the safe side. Each statement costs a round trip, so a read is as fast as it has few of them: subjects take about ten whatever they ask, and three run before any read (the session, its user, the rate limit). Not measured here: the phone's side (scripts, the first screen, a goal on another phone, over 4G), polls and the database's awake hours (production's own figures above), and writes waiting on each other: the model reproduces no row locks, so a busy head is counted in statements, not in time.

## 13. What this plan reopened or changed, by name

| Record | Before | Now |
|---|---|---|
| architecture.md sections 9 and 19, "signals carry resource names" | "resource X changed" | A subject and its version |
| Section 9, "the row is written locally at once"; section 19, "a read barrier per resource" | Rows written as confirmed, guarded by a barrier | Optimistic transactions over confirmed rows; no barrier |
| Section 9, "the intended engine is PowerSync" | Intended, not built | The API alone; PowerSync the named fallback, Neon Realtime the one to look at again |
| Sections 5 and 9, a command's `touches` | Resource names to refresh | The subjects and versions in the command's answer |
| Section 10, "the `/app` loader starts every read" | Preload all | The person's subject and the core, then subjects on intent |
| `RatingInput.peerScores` (`@repo/domain`) | One raw score per reviewer, counted from the first review | The trimmed mean and the count, counted from three reviewers, for everyone (section 15). **A rule of the product changes**: yours to veto |
| `AGENTS.md`: writes through `send` or `sendOptimistic` with the read barrier; "an optimistic command never refetches"; `useReady` with every resource | The rules of today's data layer | Rewritten in D2: optimistic transactions, confirmation by `wrote`, readiness per subject |
| architecture.md section 5, "ids are time-ordered UUIDs" | Stated | Made true by decision 23 (a change of its own, before stage B); paging still does not rely on it |
| Section 5, "projections are never stored" | Held | Held |
| `AGENTS.md`, "do not run tests and do not write new ones" | No tests | An exception, confirmed 2026-12-09: contract tests for who may read what through the new reads (decision 20) |
| architecture.md section 4, agents and the admin read the API's in-memory rows | Every row in memory | They read through the same three reads, as a reader with their own rules, in stage B, before the old lists go |
| Section 9, rejected "own Server-Sent Events endpoint", "a sync engine for all data" | Rejected | Still rejected |

## 14. Stage B's spec: every resource and its subjects

Read from `apps/api/src/typed-tables.ts` and the entity schemas on 2026-12-09, **corrected by stage B** (2026-12-11) to the shape after Person and Player and to what was built. "Column" is what the subject is read by: a stored column, an expression index on the row, or the parent's rows (a match event knows only its match, a media note only its media item). No column is added for subjects (section 4 says why). The last column is this plan's reading of architecture.md section 10 and C20.7, as `subjects.ts` in `@repo/mocks` applies it to the mock and the API alike; the contract tests in the money and trust suite hold it.

| Resource | Subjects a row is in | Column | Who may not see it whole |
|---|---|---|---|
| groups | `core:<id>` | `group_id` | - |
| players | `core:<group>` while a member; named in that core otherwise; `me:<person>` for a linked Player | `group_id`, `personId` (expression) | A minor's date to themself only; outside their group, a Player loses the group's view of them (standing, attributes) |
| people | `me:<id>`; named in the core of each group where they have a Player | key | The profile to group-mates only (read rule 4); a minor's date to themself only |
| memberships (today's shape, until P3) | `core:<group>`; `me:<player>` | `group_id`, `player_id` | Attributes, billing and contact by C20.7's field rules |
| invites | `core:<group>` | `group_id` | Organizers only |
| groupInvitations | `core:<group>`; `me:<player>` | `group_id`, `player_id` | In the core: organizers only |
| ties | `core:<group>` | `group_id` | Only with `ties.view` |
| pools, series | `core:<group>` | `group_id` | - |
| vouches | `core:<group>` | `group_id` | - |
| bookings | `core:<group>` when it names one; else directory | `group_id` | - |
| openCalls | `core:<group>`; also the directory's queries | `group_id` | - |
| competitions | `core:<group>` when run by a group; `cup:<id>` always | `group_id`, key | - |
| sessions | `day:<id>` always; `core:<group>` while `scheduled` or `live`; `history:<group>` once `finished` or `cancelled` | key, `group_id`, a generated `status` | - |
| attendances, teams, nextMatches, tallies, polls | `day:<session>` | `session_id` | The outsider's reduced day (section 3); a poll as `pollAsRead` sends it: the reader's own vote and the server's count (C27.9) |
| matches | `day:<session>` or `cup:<competition>` | `session_id`, `competition_id` | - |
| matchEvents | its match's day or championship | its match's `session_id` or `competition_id` | - |
| teamDrafts | `day:<session>` or `cup:<competition>` | `session_id`, `competition_id` | Organizers only |
| rulings, competitionLog, competitionPolls | `cup:<competition>` | `competition_id` | An award vote as `competitionPollAsRead` sends it: the reader's own ballot and the server's ranking (C27.9) |
| noticesSeen | `cup:<competition>` | `competition_id`, `player_id` | The reader's own only |
| ledger | `history:<group>` | `group_id` | By the caixa's visibility: own entries, the spending, or all; a reversal travels with what it reverses |
| paymentClaims | `history:<group>` | `group_id` | Whoever records money sees all; everyone else their own |
| attachments | `history:<group>` | `group_id` | As the ledger |
| attributeChanges | `history:<group>` | `group_id` | As attributes in C20.7 |
| reviews | `history:<group>` | `group_id` | Organizers only, raw; everyone else through `playerReviews` |
| overrides | `history:<group>` | `group_id` | Organizers only |
| media | `history:<group>`; and its day or championship | `group_id`, its context (expression) | - |
| mediaNotes | as its media item | `group_id`; its media item's context | - |
| mediaFiles | as its owner: `history:<group>`, or the directory for a venue's | `group_id`, `venue_id` | - |
| photos | `me:<person>` for the reader's own; otherwise beside a row that names them | `personId` (expression), `player_id` | - |
| availabilities | `me:<player>`; also the directory's queries | `player_id` | - |
| venues, venueChanges, venueMedia, clubs | none (directory); a venue beside a subject that names it | - | - |

What each kind of write moves (the store works it out from the rows written, never from the command's name):

| Write | Versions moved |
|---|---|
| A row of one day (a goal, an answer, a team) | That day |
| A row of one championship | That championship |
| A session's own row | Its day, and the core or the history it sits in; both when its status crosses between them |
| A day finished, reopened or corrected after finishing | Its day, the core, the history |
| A membership, an attribute change | The core, the history, the member's `me` |
| A ledger entry, an attachment, a review, an override, a media item outside a day | The history (a media item of a day or championship: that one too) |
| A person's own row or photo | Their `me`, and the core of every group they are in (a handful) |
| A venue, a club | None: a venue beside a subject is picked up at that subject's next read |

- **A core's version moving makes the browser also ask its open days and championships of that group "since"**, so a renamed person or a new photo reaches an open board without that write having to find every day that names them.
- **The rows a subject names** are found without a hand-kept list. **Corrected in stage B**: every string a row holds, at any depth, is a candidate id, and the Players and venues with those ids travel (`idsNamedBy`); ids are unique across kinds, so a stray match costs a lookup and nothing else. Walking the schemas for fields typed `PlayerId` would miss ids inside unions and records the schema types as plain strings. A row a subject of the answer already carries is not named again.
- **What a history page is ordered by** (an indexed generated column, the id as tie-break): a session's `startsAt`; `at` for a ledger entry, an attribute change, a review and an attachment; `addedAt` for a media item, whose notes and files come with it; an override's own time, to confirm when stage B reads its schema.
- **Sizes to check in stage B on production data**: that a core with its bookings and calls stays under 100 KB for today's group, and that no day passes 50 KB. A resource that breaks either moves to history pages, by name.
- **No backfill.** The migration adds the two subject tables, two `store_meta` columns and, apart and `CONCURRENTLY`, the indexes the reads use; watched alone. A row whose parent is gone is in no day or championship, in the mock and the API alike.
- **A subject's `access` digest** is a hash of: the reader's role in the group, `ties.view`, what the caixa lets them see, whether they are an outsider playing that day, and the version of C20.7's field rules. Nothing else changes what a snapshot contains for the same rows.

## 15. Stage B's spec: the named queries

The registry stays `packages/domain/src/queries.ts`, answered by `packages/mocks/src/queries.ts` in both the mock and the API. It has 20 queries today, written for agents and public pages (names as text, ids as plain strings). The screens' queries below are added beside them, marked `forScreens`: ids are branded, people are ids (their names and faces come from the core's rows, so an answer never repeats them), maps are arrays of entries, and money is integer centavos. Three that the first write of this plan called new already exist and are reused: `groupMoney`, `networkCards`, `sessionAt`.

Every answer travels with an `ETag` made of the versions of **every subject the query reads**, the query's input (another group, another view of the caixa), the reader's `access` to each, who the reader is (an answer may hold their own balance), the store's epoch and the query's revision (raised when how it is computed changes); the remembered reduction is keyed the same way. The history version alone is not enough: a finished championship game moves only its championship, and an edited tie only the core. A query names its subjects in the registry (`reads`), whether it asks who is a minor (`ages`: its tag holds the day `ageDayOf` gives, since a birthday turns the answer), and whether it counts the history's finished days (`days`), whose rows stay in each day but whose corrections move the history too; the API answers it from those subjects' rows alone, read in one snapshot, and decides a `304` from the versions and the reader before any row is read. The contract tests hold that this answer is the one the whole store gives.

| Query | Subjects read (their versions make the `ETag`) |
|---|---|
| `groupForm` (done) | the history and the games, tallies and presence of its finished days, the core |
| `groupStats` | the history, and each championship whose games fall in the input |
| `career` (done) | for each group of the reader: the core, the history and its finished days, the `cups:<group>` head; a group they left by read rule 2 (`unopened: 'own'`) |
| `groupBonds` (done) | the history and the games and presence of its finished days, the core (ties, vouches, invitations) |
| `groupFacts` (done) | the core, the history and the presence, games, tallies and closed polls of its finished days, the cups head (the group's championships, their games and rulings) |
| `groupMoney` (done) | the history, the core (the names) |
| `playerReviews` (done) | the history and its finished days, the core, the `cups:<group>` head (revision 2: the days and games its reviews are about) |
| `reviewOptions` (done) | the history and its finished days, the core, and the games of the group's championships (`cups:<group>`) |
| `trustProfile` (done) | the history and its finished days, the core (vouches) |
| `myGroups` (done) | the reader's `me`, and the core and history of each of their groups |
| `seriesTable` (done) | the core and the `cups:<group>` head |
| `comingGames` (done) | for each group of the reader: the core and the `cups:<group>` head; a group they cannot open is skipped |
| `addressFree` (done), `networkCards` | no `ETag`: never remembered |

The review cards read no history (C22.5): a card is always about one thing, and who took part in it is in the rows its screen holds, the day's games and answers for a pelada or one of its games (`dayAbout`), the championship's own games for it, one of its days or games (`championshipAbout`). Never playing together, which needs every day, is asked where a review has no link: the players tables answer it from the served bonds (`useOverallReview`; a pelada's or championship's table offers its own link first, `useLinkedReview`), and the review sheet's list does the same: about its link from that link's own rows (`useAboutRows`), overall from the served bonds. Its form asks `reviewOptions`.

The pelada day reads its money from the ledger's history pages with `session=` (C22.5): the day's entries, their reversals and the payments that settle its charges, every page read before the screen decides (`useDayLedger`, over `useHistorySlice`). The overview's caixa card and quick actions, the hub's badge, the board's wrap step, the goalkeeper bookings and deleting a pelada read it; the day's caixa tab and a player's debt still read the whole ledger until the caixa moves. The question starts beside the day's other reads (`useAskDayLedger`), and each reader that waits for it sits under its own boundary, so the screen never blanks for it. Someone from outside the group asks nothing and gets no entries; a history that refuses the reader meanwhile reads as no entries too.

Voce reads `career` (C22.5): its numbers card and the career screen, every period and group chip one question, the last answer kept drawn while the next comes; the device turns the served days into the person's own rows (`careerOutsideInput`, `careerHistory`) for the games one by one. Nothing of Voce reads a list over history; `careerOutside` has no reader left in the web.

The screens read them (C22.5): the reviews tab, the quick review card and the review sheet's form ask `playerReviews` and `reviewOptions`; the answer panel, Descobrir and the profile ask `trustProfile`. Descobrir reads no whole list (C22.5): who is free to play is `freePlayers`, page by page, its count the served `total` from the first page, and one person's post for the panel by id; the reader's own post, the calls they manage and the groups and venues those name are narrowed reads. The keeper hiring (`goleiro`) asks `freePlayers` for goalkeepers outside its group (`role`, `outside`) and its candidates' posts by id: no screen reads every availability. A venue's page reads no list over history: its coming days are the agenda's (`venueAgenda`), and the booking sheet offers the booking group's own championships alone (`useGroupCompetitions`). The forms that start from a group's latest days, the place picker and scheduling a day, read its open days on the device and its latest finished ones from `groupFacts`' first page (`useGroupDays`); older days are not read. A group's league page reads `seriesTable`; a league of no group is not served and still opens its championships on the device, as a championship's page does. The group home reads no list over history: its recap is the last day as `groupFacts` counted it (no numbers until that day is in the answer), its to-do's championship games without a result are `groupFacts`' `awaiting` against the device's clock, its debt banner is the shell's `myGroups` balance, and "no stories yet" is no finished day served. A keeper offer's group record comes from the calls' `callSessions`, as an outsider reads it. Voce's week reads the open days alone (`useOpenSessions`); its championship games are `comingGames`. A review's day or game is named by what `reviewOptions` and `playerReviews` serve of it (`about-label.ts`), never by the sessions and games on the device. "May I review this row" on lists stays on the device, by the same domain rule, since one query per row is not acceptable. The peladas and championships lists and the home's day and championship cards read `groupFacts` a page of 20 days at a time (`useGroupFactsPages`), one question for all three; the peladas list asks for older pages as it scrolls, and reads every page before a search, a place, "mine" or another order. Days finished since the pages were asked, and the days still open, are counted on the device; the order on the home stays the device's (`recent.ts`). The rail's Peladas and Campeonatos cards and the home's order read the same pages without waiting on them (`useGroupFactsKept`, which never suspends or throws): a championship's games, its last and its scheduled dates come from them and the next game is picked with the clock; the matches on the device are read only to count the shown days the pages do not hold. If the question fails, the peladas show what the device counts and the Campeonatos card waits, asking again, since a championship's phase needs its games. The Sobre card reads only the sessions.

A group's championships are few, so "the highest version among them" is kept beside the core's head (`cups:<group>` in `subject_heads`, moved with any of them) and read in the same lookup. (Done.) A write to a championship a group hosts, to one of its games, to a game's events or to a ruling on it moves it, a championship no group hosts moves none; it is a version and not a subject: nobody opens it, subscribes to it or is told of it, so it has no log of its own, and a query that reads it reads the group's `core` too, which decides who may ask. Its rows are the group's championships, their games, the games' events and the rulings (`cupGames`, one statement), read only by a query that names the head.

A finished day's closed polls count in the history (`historyDayContent`, `countsInHistory`): a crown is a career's and the statistics'. A poll still open stays its day's alone, so votes after the game move no history.

A query that reads a reader's groups may name a subject the reader cannot open: a group they left. `unopened` in the registry says what then happens: `own` keeps the subject in the `ETag` and in the rows read, so the answer can hold the reader's own past there (read rule 2); `skip` leaves it out. Without it the answer is refused, never answered short.

The reader's rules below are this plan's reading of architecture.md section 10; each is held against `scope.ts` by its contract test (decision 20), and where the two differ, section 10 wins.

| Query | Input | Answer | Computed by | Reader's rule |
|---|---|---|---|---|
| `groupForm` | `groupId` | Per player of the group: `record` (games, won, drawn, lost, goals, assists, sessions, sessionIds), `peer` (`mean`, `count`), `reliability` (percent or absent), `overallChange` (from, to, delta, at) or absent, `attributeDiff` (per attribute: from, to, delta) or absent, `present` (the finished days they were at: answered in and not marked absent, or on the pitch in a finished game; revision 2) or absent. Anyone a finished day counts is in it, a player who only came too | `playerRecords`, the peer mean of `peerScoresOf`, `reliabilityOf` over `showUpHistory`, `lastOverallChanges`, `diffAttributes`, `presentBySession` (the reading reviews use for "played together") | Any member, one answer for all: `peer` is the trimmed mean (`trimmedMean`, as today) and the count, present only from `minReviewersShown` reviewers; `overallChange` and `attributeDiff` as attributes in C20.7 |
| `groupStats` (done) | `groupId`; `from` and `to` as local days with the browser's `zone`, or none for all time; `sessionIds` and `competitionIds` to keep or leave out; `weekdays`; `detail`: `full` or `players` (`StatsPeriod`); a `playerId` of the group for that player's days (`history`, what `playerHistory` gives their games list, each game with the position played where the lineup says it) | `GroupStats` as it travels (`GroupStatsAnswer`, maps and sets as lists and records; `groupStatsFrom` gives the screens their `GroupStats` back): `totals`, `days`, `players`, `combos`, `rivalries`, `assistLinks`, `records` (lists empty for `players`); and what the statistics screen picks from: `years`, `options` (the peladas, championships and days of the week in the period), `everPlayed`, `hasCompetitions`, and with a period and `full` the whole history's players (`allTime`) | `groupStatsView` (`group-stats-view.ts`: the cut of `use-stats.ts`, by the device's days in its zone), `groupStats` | Any member |
| `groupBonds` | `groupId` | Pairs with anything between them, in id order: `a`, `b`, `teammateMatches`, `sessionsTogether`, `invited`, `vouched`, and `tie` (absent when none). Finished days only, as `groupForm`: the pelada day adds tonight's own games on top | `groupBondsOf` (`group-bonds.ts`, over `pairBondsOf`, which `computeBonds` also uses) | Any member; `tie` only with `ties.view`, and a pair known by its tie alone is not in anyone else's answer |
| `groupFacts` | `groupId`, `limit` (the latest finished days, newest first, 1 to 100, default 8), `before` (a page's `next`: a history page's cursor, the last day's start and id) | `next`, where the next page starts (null: the oldest days); `days`: per finished day its session, who played, places confirmed, games, goals, scorers, how much was logged and the best player of its closed poll; `championships`: per championship of the group its games, results so far, whether one is live, its span, last game played, dated games still on the schedule, when each game still owed a result was planned (`awaiting`, revision 3: on the schedule or under way, not postponed), goals and champion once decided. No clock: no `recent` order, phase or next game, which the device picks over these facts with its own clock (as `myGroups`); no day still open (its subject has it). A later page holds days alone: no championships, and it does not read the cups head | `groupFactsOf` (`group-facts.ts`) | Any member |
| `groupMoney` (exists) | `groupId`; optionally a `view` (a pelada, championship or rateio, a period, a person, a category), the `zone` its days are read in, the asker's `month` | As today; `places`: what each pelada, championship and rateio spent and still misses; with a `view`, `inView`: the entries the asker sees, spent, positions, balances, pairwise debts, its fees (how many, how many paid, the amount) and what its players carry (`shared`, for the per-head figure); `claims`: the payment claims still open for the asker; with a `month`, `monthSpent` (the caixa's own spending, and by category) and `monthly` (that month's fee and the next's, `due` or `done`; `monthlyDue` stays for older readers); unpaid charges name their pelada or championship | `ledgerEntriesIn` (the caixa's one cut, in `@repo/domain` `ledger-view.ts`), `moneyPlaces`, `monthSpending`, `monthlyStates`, `viewTotals` (`money-view.ts`), `openClaims` (`payment-claim.ts`), `positions`, `balances`, `pairwiseDebts`, `chargedPeriods` | As today; spending counted only over what the asker may see; what a place still misses, and others' balances and debts in a view, only to who sees everything (`debtsAsRead`); with a `person`, that person's place in the whole caixa; `monthly` only to who manages the caixa; `claims`: every pending one to who manages the caixa, else the asker's own, and their own latest refusals (the device shows the recent ones by its clock) |
| `playerReviews` (done) | `groupId`, `playerId` | `access` (`everything`, `consensus`, `tooFew`, `none`), the reviewer count, the consensus overall, per group and per detail, whether some were held back, `trend` (points by day), each voice and the last date for organizers, and the reader's own reviews of that player (withdrawn ones included); `abouts` (revision 2): what names each day or game those reviews are about, the reader's own and for organizers every review's (`AboutNames`: when, a pelada game's number in its day, a championship game's championship and sides) | `playerReviewsOf`, `aboutNamesOf` (over `reviewSummary`, `reviewTrend`, `reviewAccess`) | Section 10's rule: under `minReviewersShown` reviewers only organizers get numbers, and the same for each group, detail and point of the trend; a minor's to organizers only; nobody gets another person's raw review, organizers included (they read them through history pages) |
| `reviewOptions` (done) | `groupId`, `playerId`, the sheet's `prefill` and `anchor` (what it was opened about, what is in hand) | The refusal of an overall impression if any (`self`, `neverPlayedTogether`, ...), and every link a send would accept in the sheet's order: the recent finished peladas both were at, the games of the pelada in hand, the championships and the days of the one in hand, each day or game with what names it (`names`, revision 2) | `reviewOptionsOf`, `aboutNamesOf` (the sheet's options, moved into `@repo/domain` `review-options.ts`, over `reviewRefusal`) | The reader's own |
| `trustProfile` (done) | `groupId`, `playerIds` (up to 40) | Per player the group holds (others left out), over its finished days: `phone`, `identity`, `vouched`, `games`, `reliability`, `hasDebt`; and `sessionIds`, the days counted, so the device adds the games of the others (as `groupForm`) | `groupTrustOf` (over `trustProfileOf`) | Any member; `hasDebt` only where the caixa shows the reader that balance |
| `networkCards` (exists) | `playerIds` | As today | `networkCardOf` | As today |
| `career` | `playerId` (default: the reader), `from` and `to` as local days with a `zone`, an optional `groupId` | Per group the person played in: days, whether they are out of it now, joined and left; the years they played; `numbers` (the record over the cut); the peladas and championships of the cut, as `careerOutside` serves them, with what only the whole day knows: a pelada's games in all, a championship day's first game and games in all (C22.5, additive) | `careerOutsideInput` and `groupStats` over the person's rows (`servedCareer` in `@repo/mocks`) | The reader's own, whole, a group they left included; another person's: only groups both are in now; a stranger's answer is a nobody's |
| `addressFree` | `address`, the `owner` id it may already belong to | `free`, and when not, `problem`: `shape`, `reserved`, `idShaped` or `taken` | `slugProblem` over `slugsInUseOf`, the rule `setSessionAddress` and `setCompetitionAddress` refuse by | Signed in |
| `myGroups` | none | Per group of the reader: `groupId`, name and face, role, `open` (every session still to play or being played: id, start, status), `myBalance`, and to who decides payment claims `toConfirm`, how many wait for them. The device picks the next one by its clock (a day stays next a while after kick-off), so the answer never goes stale while nothing moves | Memberships, groups, the next scheduled or live session | The reader's own |
| `seriesTable` | `seriesId`, `groupId` | The league's seasons, newest first, each division with its status, champion and final ranking; the next season's divisions with who goes up and down | `leagueSeasons` (moved into `@repo/domain` `series.ts`, which the screen calls), `finalRanking`, `nextSeason` | Any member of the league's group |
| `comingGames` | none | The reader's championship games still on the schedule: each dated game of a running championship of their groups where a side they are on plays, with `matchId`, `competitionId`, `groupId`, `scheduledAt`, `homeTeamId`, `awayTeamId`. No clock: the device keeps those ahead. A championship of no group is not in it | the query's handler over the core's rosters and the cups' games | The reader's own |

- **The peer part of a rating counts only from three reviewers, for everyone** (`minReviewersShown`), organizers included. Today `computeRating` counts it from the first review; served that way, anyone who knows a player's overall and results could work a lone review's score back out of the rating, and serving it to organizers only would give one player two ratings. `RatingInput.peerScores` becomes `peer: { mean, count } | null`; the weight still comes from the count and the value from the trimmed mean, so from three reviewers on the rating is the number it is today. Production has no reviews yet, so no rating moves.
- **Four projections move into `@repo/domain`** before their query can exist: the home's facts (`use-session-facts.ts`, `use-competition-facts.ts`, `recent.ts`), the career (`use-career.ts`), the review sheet's options and the league's seasons. They are pure already; the move is the first pull request of the queries' part of stage B.
- **A period is local days and a zone**, not instants: "this year" and a weekday are the browser's calendar today (`stats/period.ts`), and the API must cut the same days.
- **The statistics' filters are part of the input**, since choosing days, championships and weekdays changes every number; only sorting and tabs run in the browser over one answer. The last answer per input is kept, so going back to a filter is instant.
- **`groupStats` with `detail: 'players'`** is what the home and a profile ask; `full` only on the statistics screen.
- **A live or opened day still computes its own statistics in the browser** with the same `groupStats` function over the day's rows (section 5); the query is for finished history.
- **Raw history a screen still reads**, through history pages and not a query: the ledger's entries (caixa), the attribute log (Evolucao, a profile's attributes tab), reviews for organizers, media. Screens that today reach into `insights.history` (`group-home.tsx`, `use-stats.ts`, `player-panel`, the championship's history) take what they need from `groupStats` or `groupFacts` instead; each is named in its area's pull request in D1.
- **Done for each query**: the same answer from the mock and the API on the seed; cold under 300 ms on ten times today's data; a `304` when nothing moved; a contract test of its reader's rule (decision 20).

## 16. What the proof found (stage A, 2026-12-10)

Run on branch `claude/w22-client-proof-8cb659`, throwaway, never merged: a `/dev/proof` route on the prototype build, in the desktop app's browser pane, against `@repo/mocks`. The "API" was a SharedWorker running the mock's own command handlers and seed, with section 4's subjects, versions, "since" and `wrote` added on top and its state kept in IndexedDB, so two tabs shared one server as two devices would and it outlived every tab closing. Latency 1.5 s per request unless said. Packages: `@tanstack/db` and `@tanstack/react-db` 1.0.0-rc.1.8 (one copy installed), `@tanstack/browser-db-sqlite-persistence` 1.0.0-rc.1.8 with `@journeyapps/wa-sqlite` 1.7.2, `@tanstack/offline-transactions` 1.2.1. Their own docs were read from the installed packages (`skills/`, READMEs).

**Section 12's baseline:** the API's side was taken in stage B (2026-12-11, section 12). The phone's side needs a production build in CI or on a preview and is still owed.

### What was run, and what happened

| Check | Seen |
|---|---|
| Three subjects (`core:group-quinta`, `day:session-next`, `day:session-past-1`) opened together | One request. Whole: 133 rows, 36 KB, of which 52 person rows for 19 people (section 4's proposal). "Since" with nothing new: 245 B out, 263 B back |
| A row both subjects hold (`session-next`, in its day and, while not finished, in the core) | Starting it was one write, one sequence number, two `wrote` entries; both versions moved and the device applied both with no further request. Releasing a subject (its rows going unless another holds them) is built but was not exercised |
| Five optimistic commands at once (two presences, three goals, the fourth goal for a team not in the match) | All five on screen at the tap. Sent one at a time in the order made, about 1.5 s each. The refusal took away its own goal and nothing else; the four others stood and were confirmed |
| A reply lost after the server applied the command | The outbox retried under the same command id; the mock answered "already applied" with nothing written; the goal **vanished from the screen though the server had it**. Fixed by treating an empty `wrote` as "ask since" (section 6) |
| Section 6 as written (no rows in `wrote`, the local row taken as stored) | Worked for a goal (a presence was not run this way), because the client stamps the same fields the server does (`recordedBy`, `source`, `status`). See "Why `wrote` carries rows" |
| Restore from the device | About 100 rows from SQLite in 46 to 85 ms (dev build), the subjects' versions with them, before any request; then one "since" request for all three |
| Offline taps, then a reload, then every tab closed and the app reopened | The four waiting commands and their optimistic rows came back each time, still marked as not confirmed and absent from the stored rows. On reopening they were sent in their original order under their original ids, and the device caught up from v8 to v12 |
| Two tabs on one device | Both opened the same SQLite file through the library's tab coordinator. A tab put offline still received the other tab's goal, copied by the coordinator with no request of its own. The second tab is never the outbox's leader: offline, its tap was undone at once and nothing was kept |
| A refused command on a row a later waiting command also changes | Only the refused one was undone; the later one stood, was sent and was confirmed. The library rolls back other transactions on the same row only while they are not yet committed, and a command in the outbox is past that |
| Another device's goal (its own file, outbox and lock) while this device had four commands waiting | Read by "since" one round trip after its signal, but **not shown until this device's queue was empty**, 7.5 s after the taps. The library holds every sync commit on a collection while any of its transactions is persisting, and a command waiting in the outbox counts as persisting. (Between two tabs of one device it showed at once: the coordinator's copy takes another path) |
| A different epoch (the server reset) | Whole snapshots replaced the device's rows; the extra events went |

Not exercised: an `access` that differs, a subject answering as missing, releasing a subject, a `schemaVersion` reset, a browser without OPFS, sign-out, a production build, and the native app.

### The verdicts

- **Decision 3, one request for the whole subject: proven.** The request carries the epoch (section 4, corrected); named rows once per answer is proposed there, not tried.
- **Decision 12, TanStack DB with our own adapter: proven**, eager collections, one per resource, `markReady` at once, readiness kept per subject by our store; `loadSubset` is not used. One gap in the sync interface: it offers no way to list the rows a collection holds, and the proof read them at start through the private `_state.syncedData`. D2 keeps each subject's keys in the collection's own metadata (`k:<subject>`) instead, written in the same commit. What the adapter must do that the docs do not say:
  - **Keep its own index in memory**: which subjects hold each row and the version held of each subject. With persistence every sync `commit()` returns a receipt and applies later, never at once, so nothing may be read back from the collection after a commit. The index is stored durably in the library's sync metadata (row metadata: the row's subjects; collection metadata: `v:<subject>`, written in the same commit as that collection's rows) and read once at start. A subject's held version is the lowest over the collections, so a crash between two collections' commits only makes the next "since" ask a little more.
  - **One tab runs it.** Each tab runs its own sync, and the library copies one tab's committed rows into the other's collections (seen with the receiving tab offline), so the other tab's index goes stale: it asked again for what it already had. Harmless here, but by the library's docs an `insert` for a key already synced with a different value throws (`DuplicateKeySyncError`); not seen in the proof. The tab that leads (decision 13's lock) runs the subject store; the others read the rows the coordinator copies to them. **For the owner to confirm.**
- **Decision 13, optimistic transactions and one ordered outbox: proven in one tab**: ordered, durable across a reload and a full restart, idempotent by command id, a refusal undoing exactly itself (on its own row or one a later command shares), and the read barrier not needed. One cost found: while commands wait, other devices' changes wait too (below). **Replaced in part for several tabs**, by the proposal below.
- **Decision 14, kept on the device: proven in the browser** (OPFS SQLite, one file per device, two tabs on one file; the proof used fixed file names, and naming the file per account is D2's). The native app (`expo-sqlite`) was not tried.

### Why `wrote` carries rows

A command can write rows the device cannot predict: the mock's `run` settles a championship after a game's result (its table rows and matches change), `startSession` stamps the time, a handler fills fields. Confirming "in place" from the local row would then mark the device as holding a version whose rows it does not have, and no later "since" would bring them, since they are older than what it holds. The rows of one write are small (a goal's answer was 770 B, most of it the person it names), so every command's answer carries them and the device never guesses. The same rule holds for confirmed-first commands.

### Proposal for the owner: the outbox in a second tab

**A proposal, not decided.** Decision 13 named its fallback ("or our own behind the same interface if the proof says so"), and the proof says so for tabs only.

`@tanstack/offline-transactions` keeps the outbox in the leader tab alone; elsewhere `createOfflineTransaction` is a plain transaction (read in `OfflineExecutor.ts`, and seen: offline, the tap was undone). Options:

1. **Keep the package and forward to the leader (recommended).** A tab that does not lead posts each command (name, input, id, its optimistic changes) to the leader over a `BroadcastChannel`; the leader puts it in its outbox exactly as its own; the follower keeps the optimistic rows until the leader's confirmed rows reach it through the persistence coordinator, or a refusal comes back. About a hundred lines of ours over the package's public API; the native app (one process) never uses it.
2. Our own outbox in IndexedDB, any tab appending and the lock holder sending, each tab showing the queue's commands as its own optimistic layer. More code: retry, backoff, ordering and storage probing, all of which the package already does.
3. Accept that a second tab works online only and say so on screen. Cheapest; a second tab at the pitch is rare, but a tap undone offline breaks section 10's promise.

Nothing of stage B depends on the choice; D2 builds it.

### What else changes stages B to E

- **B, the change log.** `subject_changes` records a row leaving a subject as `gone` for that subject (a finished session leaves the core): the proof needed it. Every write that changes rows outside a command (a migration, a backfill) writes `subject_changes` too or moves the epoch; otherwise devices keep the old rows for good. (The proof's server found its changes by comparing stored rows, and after its own restart it reported one session row as changed by an unrelated goal; the cause was not examined, likely the mock re-parsing its stored rows. A real write path records what it writes and has no such guess.)
- **B, the answers.** `wrote` carries rows and an empty one means "ask since" (section 6); the epoch in the request, and the proposed `named` block (section 4). A repeated command id answers as today, with nothing written, so the server keeps no answer per command.
- **D2, the pin.** `@tanstack/db` rc.1.8 with `@tanstack/query-db-collection`'s collections dropped, as the adapter replaces them. rc.1.8 was published the day of the proof; pnpm's minimum release age had to be waived for five packages (`minimumReleaseAgeExclude` in `pnpm-workspace.yaml`, on the proof branch only).
- **D2, the download.** Device storage costs a worker of 40 KB and SQLite's WebAssembly, 530 KB gzipped, both loaded in a worker, not in the first script. It opened with no Vite configuration. The cost is a first visit's; stage E's service worker caches them.
- **D2, the outbox's pace, and other devices' changes behind it.** One command per round trip: five taps at 1.5 s took 7.5 s to send, and a long offline queue replays one by one. Nobody waits for their own taps, but another phone's goal is not shown until this device's queue is empty (the library's rule, above). Online with a tap or two waiting that is a second; back from offline with forty events it is the whole replay, against section 10's "under one second". **For the owner to confirm**, the recommended remedy: the outbox sends every waiting command in one request (a list in order, each under its id, refused one by one as today), so the queue drains in about one round trip. The package sends one command per call of its mutation function, so this is our code over it (or weighs toward option 2 of the proposal above). The alternative, ending a transaction once it is stored in the outbox, loses the undo of exactly its rows on a refusal, which section 6 needs. Decided in D2; the command endpoint takes a list from stage B.
- **D2, React.** The adapter's state is outside React: screens read it through `useSyncExternalStore`. The React Compiler froze a screen that read it directly.
- **D2 and E, a page restored from the back-forward cache**: the browser package ends its SQLite worker on `pagehide`, so the restored page opens the database again (its README).
- **E.** Nothing new, beyond caching the SQLite files above.

### For the owner to confirm

- The proposal above for a second tab (option 1 recommended).
- One tab runs the subject store (decision 12's condition).
- Waiting commands sent in one request, so other devices' changes are not held behind a long queue (D2; the endpoint in B).
- `wrote` carries the rows of the write, replacing section 6's "confirmed in place" from the local row.
- Moving to rc.1.8, a release candidate under a day old at the proof.

## 17. Stage D2's plan (C22.6, 2026-12-11)

What stage B left on the server and the web does not use yet: subjects whole and "since" (`POST /api/v1/subjects`), `wrote` with rows on every command, the command batch (`POST /api/v1/commands`, H3), history pages, the named queries with `ETag`s, the signals port with tokens (`GET /api/v1/signals`, vendor `none` everywhere until the AWS trial). The owner decided section 16's five points on 2026-12-10 (H1 to H5): a tab that does not lead forwards its commands to the leader; only the leader runs the subject store; waiting commands go in one request; `wrote` carries rows; TanStack DB pinned at rc.1.8 exactly. And E1: a published championship has a public channel carrying only what its public page shows, live for anyone, signed out included; what is about a person (an application, a hiring) arrives on their personal channel; only the Descobrir list refreshes on focus or every 30 s.

### One way in: "subject S is at version V"

Everything live goes through one function on the device, `heard(subject, version, origin)`. Three things call it:

| Source | When | Notes |
|---|---|---|
| A signal from the vendor | Another page wrote | `origin` is this page's: ignored |
| A command's `wrote` | This page wrote | Applied in place when held at `from` (H4); an empty `wrote` asks "since" for what is on screen |
| The poll | Every turn, at once on reconnect, on the tab coming back, on `online` | The same signals the vendor would have carried |

Two things listen:

- **A held subject** below `version` asks "since" (gathered: signals within 60 ms are one `POST /subjects`).
- **A named answer** whose query reads `S` is asked again with `If-None-Match`. Which subjects an answer was read from comes with it: beside the `ETag`, `x-reads` names them (the same keys the API tags), so the device needs neither the query's schemas nor its `reads`; past 2 KB (a reader in very many groups) it says `*`, and the answer is asked again on any move. A `304` keeps the answer as it is: no parse, no render. Built 2026-12-12 (`named-queries.ts`): the tag is kept beside the answer (a `WeakMap` keyed by the answer object, carried through structural sharing, so the query keys keep their shape); a tagged answer no longer follows its lists when the feed tells them, only its subjects, while this page's own writes still ask it again (with the vendor's socket open its own signals are not heard back), which costs a `304` when nothing it reads moved. Not sent in the prototype, where another tab's mock writes without moving this tab's versions. A paged answer's pages are tagged one by one and each offers its own `ETag`, found by the cursor it was asked with (a page whose cursor changed is asked plainly). An answer still on its way when a subject it reads moves is asked again as soon as it is kept (2026-12-12): each ask notes how many moves were heard when it left, and the last 64 moves are kept to compare with.

**The cups head is signalled.** Today it moves with a group's championship writes but is never in `wrote`, so never signalled, and a `groupStats` or `groupFacts` answer would stay stale after a cup game. It becomes a signalled version on the group channel (not a subject: nothing holds it; `Signal.subject` accepts the head's key). Same for any later head.

### The poll by subject, and its pace

`GET /api/v1/changes?since=` adds `moved`: the `{ subject, version }` pairs that moved after `since`, cut by the same rule as the token's channels (the reader's groups, their person, the days they were hired for). Additive: `changed` (resource names) stays: an untagged named answer (Descobrir, a venue's page, the calls) has no subject to wait for, and is asked again when a resource it is answered from changes. Read from `subject_heads` by version, which the heads and the subjects a write only `moves` (a history moved by a membership) are in, though `subject_changes` is not (an index on `version`: a migration file, run by the owner only). Built 2026-12-11: a first ask and a visitor get none; a cursor ahead of the store or more than 1,000 moved answer `everything` instead of `moved`, and the device then asks "since" for all it holds; an API from before subjects answers neither, and nothing is told by subject.

The pace is one rule, final, not a stopgap: **fast while no live connection is open, slow while one is.** With the vendor `none` (production today), or its socket down, the poll keeps today's pace (1.5 s signed in, 5 s a visitor) with its backoff, so the match day loses nothing while the trial waits. With a socket open, every 60 s as the fallback section 7 names. So D2 can ship before the trial, and the vendor's arrival only slows the poll down.

**A deaf socket** (2026-12-12, before AppSync's first release). "Open" means open and telling, proven by evidence, not trusted because it subscribed. A socket can subscribe and then hear nothing: the pages use the API's tokens, while the API publishes with the vendor's key, so a key refused or expired, a wrong HTTP host, or publishes timing out leave every socket subscribed and silent. Without a check every page would sit at the 60 s fallback and nothing would notice. So:

- Every signal the socket delivers is noted with its version, this page's own writes included (an echo proves delivery).
- Each poll answer's `moved` is compared with what the socket told (`untoldBySocket` in `@repo/domain` `deaf-socket.ts`, stated in the money and trust suite). A move the socket has not told within 5 s (`socketGraceMs`) makes it **deaf**. The poll goes back to its fast pace at once, and the page counts it (`deaf` in the `client.data` report).
- This covers the start as well: a socket that subscribed and never delivered anything is judged the same way, by the first slow poll that shows a move. It never waits at 60 s on trust alone.
- Only a window the socket covered end to end is judged. The first answer asked after it subscribes (the catch-up of what moved before it listened) only marks where coverage starts. `everything`, a restored store or an API that names no `moved` forget what the socket told and start coverage again.
- Deaf is kept across reconnects, since a new token does not make a refused key work. Only a signal the socket delivers clears it, and coverage then starts afresh.
- Being wrong costs only a fast poll, which is the pace without a vendor. Known false positives: a write that moves more than 40 publishes' worth tells none by design; a subject the feed names that no channel carried. Each makes a page poll fast until its next signal.
- Only `moved` is evidence, never `changed`, which names resources across the store.
- **No socket on the rows engine** (2026-12-12). There a write publishes nothing and the feed tells no subject, so a socket would subscribe and hear nothing, and no move would ever show it deaf. So `/api/v1/signals` answers `vendor: none` unless `store_meta.engine` is `typed`, read on every ask. This is in `connectionFor`, so no caller can forget it. After `move --back`, open pages poll at today's pace again from their next token (at most 14 minutes), a reload, or coming back on screen.
  Seen on a local PGlite with `SIGNALS=fake`, on one running API: a visitor's `/api/v1/signals?public=copa-aterro` answered `fake` on `typed`, `none` after `backend.mjs move --back`, and `fake` again after `move`.

Proof without AWS: the fake vendor's page side (`fake-vendor.ts`), on a local run with `SIGNALS=fake`. The API's fake keeps its publishes in its own process, so the tabs of one browser stand in for the vendor: the tab that applies a command's `wrote` tells the others over a `BroadcastChannel`, and itself as an echo. `/dev/subjects` shows the socket's state and a switch that makes the fake drop every publish.

Seen on 2026-12-12: a fresh local PGlite, seeded, `SIGNALS=fake`, two tabs; tab A on `/dev/subjects` reached from the app (a page needs a list read first, or it has no cursor and never polls), tab B leading on `/dev/outbox`.

- With the vendor carrying signals, tab A asked the feed once a minute.
- With the drop switch on, B marked a presence. A's next slow poll found the move. Five seconds later A was deaf and asked every 1.5 s.
- With the switch off, B marked another. Its signal reached A, A trusted the socket again, and the 1.5 s asks stopped.
- In the leading tab, which runs the subject store, its own dropped echo made it deaf too, and `deaf` counted 1. A follower tab does not open the store, so it counts nothing.

### Building order

Small first, each its own batch with `pnpm check` and a proof that needs no AWS:

| # | Piece | Where | Proof | Waits on |
|---|---|---|---|---|
| 1 | The poll's `moved`, cut per reader; the cups head signalled | `@repo/domain` (`Signal`, the feed's wire), `@repo/mocks`, `apps/api` (`changesSince`, the write's signals), a migration file (index) | Suite: who hears which subject (the token's rule, one test per persona); PGlite: mock and API alike | Nothing |
| 2 | The live channel: `heard`, its sources (the poll by subject; the vendor port with `none` and the prototype's `BroadcastChannel`; `wrote`), origin, gathering, the pace rule | `apps/web/src/lib/data/live.ts` (new) | The prototype in two tabs; `pnpm local` with two browsers | 1 |
| 3 | Named answers by subject: the `ETag` kept and sent, re-asked by what `x-reads` names, `304` kept (the header: done 2026-12-11; the web: 2026-12-12) | `apps/web/src/lib/data/named-queries.ts` (C22.5's: agreed first) | The network panel: a goal re-asks nothing of `groupStats`; a cup game re-asks it; a `304` renders nothing | 2 |
| 4 | The subject store and adapter on TanStack DB rc.1.8 (pinned, H5); readiness per subject (`useReady('day', id)`); the leader tab runs it (H2) | `apps/web/src/lib/data/subjects/` (new), a `/dev` route | The stage A proof's checks again, on the real API and the mock | The rc.1.8 bump (an install: the lockfile is shared) |
| 5 | The outbox: optimistic transactions, the batch (H3), `wrote` applied (H4), forwarding to the leader (H1), a refusal undoing itself | same | Five taps with a refusal, two devices, a restart, two tabs | 4 |
| 6 | Device storage per account (OPFS SQLite), cleared on sign-out and on a lost membership | same | Restore before any request; sign-out leaves nothing | 4 |
| 7 | The public championship channel and the personal channel's deliveries (E1) | `@repo/domain` (`SignalChannel` gains `public`), `apps/api` (a signed-out token for public channels, published only with what the public page shows), the web | Suite: a public channel carries nothing a public page hides; a signed-out page hears a goal | 1 |
| 8 | Prefetch on intent and when idle; public pages on named queries only; the production counters | the web | The counters in the logs | 4 |
| 9 | **The switch**: every live read and write moves; `preloadAll`, `warm`, the read barrier and every whole-list hook go; AGENTS.md and docs/backend.md "Reading" rewritten | the web, docs | The row's "done when" | Everything above; the remaining queries (groupFacts, career, reviews) and C22.5's screens |

The vendor adapter (AppSync's WebSocket) is built last, after the trial's first check, since that check may change how a token reaches AppSync. Until then the vendor answers `none` and the poll carries everything at today's pace. Built on 2026-12-11 after the trial passed (`lib/data/live-socket.ts`, docs/backend.md "Signals"): a new connection for every new token, a reconnect when the page comes back, and the feed asked at once after each (re)subscribe and each signal.

**Piece 4 as built (2026-12-12, beside the old layer; no screen reads it yet).** `lib/data/subjects/`: one collection per resource fed by our sync adapter (`collections.ts`), the store (`store.ts`), its index (`held.ts`), readiness (`ready.ts`: `useSubjectsReady`, named `useReady` since the switch, and `useSubject`) and the leader (`leader.ts`); the proof screen is `/dev/subjects`, also served on `pnpm local` in development. What it settled:

- **One request in flight**, and what screens open in the same task goes in one request: two answers applied out of order could put an older copy of a shared row over a newer one. An answer is applied in one task, each collection in one sync transaction, every row checked against its resource's schema (a row that fails is dropped and reported; its subject still loads).
- **Who holds a row the answer carries once.** A subject holds every row of a nameable resource (players, people, photos, venues) that its rows name, whichever part of the answer carried it, and what those name in turn: the core's own players are the day's named ones, and letting the core go must leave the day its players. A named row only an older row names (a "since" answer) keeps its holders.
- **A subject is let go 30 s after nothing holds it**, so going back asks only "since"; its rows go unless another subject holds them.
- **A move heard while an answer was on its way asks again**, as for named answers (piece 3 gaps).
- **The prototype reads whole after another tab's write**: its mock cannot say what moved, so "since" would answer nothing changed.
- **A subjects answer moves the change cursor**, as a list does (the API sends the sequence it was read at): a page that reads only subjects would otherwise never poll.
- **The leader lock is taken but gates nothing** until device storage (piece 6): without the persistence coordinator a tab that did not run its own store would have no rows. Pieces 5 (forwarding to the leader) and 6 switch it on.

Seen on `/dev/subjects`, on the mock and on the real API (local PGlite): core and day in one request; another tab's write read as "since" for the day alone (real API) or whole (prototype); another `access` and another epoch read whole, the epoch also re-asking what the answer left out; a missing subject settles as missing; letting a day go removes its own rows and keeps the shared ones; a second tab does not lead. Not seen: the in-flight re-ask, and a row that fails the contract.

**Piece 5 as built (2026-12-12, beside the old layer; no screen sends through it yet).** `lib/data/subjects/outbox.ts` and `outbox-storage.ts`; the proof screen is `/dev/outbox`. Section 16's proposal settled as option 2 in effect, our own over the library's optimistic transactions: `@tanstack/offline-transactions` sends one command per call (H3 wants one request) and keeps nothing in a tab that does not lead (H1 needed our code either way), so it is not installed. What it settled:

- **Every tab stores, the leader sends (H1).** A tap is an optimistic transaction (its rows over the confirmed ones) and a row in IndexedDB, apart from the rows, kept before anything is sent; the tab then nudges the others on a `BroadcastChannel`. Every tab shows every waiting command of the account as its own layer, so a tab that does not lead keeps its tap offline, and a new leader finds the queue where the old one left it.
- **One request for everything waiting (H3)**, up to 100, in the order made, each under its id. No answer, a server failure, a lost session or `limited`: nothing is dropped, the same ids go again after a doubling wait (1 s to 30 s, or `Retry-After`), at once on `online` and when a tab becomes leader.
- **Each outcome reaches every tab with what it wrote (H4)**, and each tab applies `wrote` to the subjects it holds: in place when held at `from` under the same `access`, else "since" (another `access`: whole). An empty `wrote` (a repeat) or a refusal asks "since" for every held subject. A subjects answer older than what the device now holds is dropped and asked again.
- **A refusal undoes exactly its tap**, and the leader shows one toast with how many were not saved.
- **Per account**: the input carries no actor, so a command is stored under the account that made it and sent only while that account is signed in; another account's are set aside, kept, not shown. Clearing them on sign-out is piece 6's.
- **The allow-list is a type** (section 9's optimistic commands); a confirmed-first command (`sendConfirmed`, and `send` since C28.1) waits for the outbox to drain, then fails at once without a connection.
- **The outbox waits while subjects are read again after another epoch.**

Seen on `/dev/outbox`. On the mock at 1.5 s latency: five taps and a refused one shown at once, sent as one request (six commands, five applied, one refused, one toast), the day's version moved by `wrote`; a refused tap alone showed and was undone when its answer came; a tap made and the page reloaded before its answer was shown again from the store at once and sent after the restart; a tap in a tab that does not lead was shown there, sent by the leader, and settled in both. On the real API (local PGlite, signed in as the organizer): the same six in one request (five applied, the refusal `notFound`), and a single tap moved the day 17 to 18 from its `wrote` with no "since" read. Not seen: two devices (one browser here), offline beyond the restart, `limited` and a lost session during a send, an epoch change with commands waiting.

**Piece 6 as built (2026-12-12, beside the old layer; no screen reads it yet).** `lib/data/subjects/device.ts`, with `collections.ts`, `store.ts` and `leader.ts` changed; the proof screen is `/dev/device`. `@tanstack/browser-db-sqlite-persistence` 1.0.0-rc.1.8 and `@journeyapps/wa-sqlite` 1.7.2 are pinned exactly, and wa-sqlite's only install script (a download of a native core the browser does not use) is denied in `pnpm-workspace.yaml`. What it settled:

- **One SQLite file per account in OPFS**, opened before anything is asked; the package loads on demand, never with the first script. Without OPFS the rows live in memory as in piece 4, every tab with its own store, reported once.
- **The index is kept with the rows.** Each row carries the subjects holding it; each subject's version, `access` and epoch are a marker in every collection it may be in, written in the same commit as its rows there. A commit that waits keeps the older marker, so the lowest one is never ahead of what was kept. A subject restores only when all its collections agree; one that does not lets its rows go and reads whole when opened.
- **Restored subjects are ready before any request**, and each is asked "since" once, when first opened; one nothing opens is let go after 30 s, as in piece 4.
- **What is let go is gone from the file.** It opens with SQLite's `secure_delete`, so a deleted or rewritten row is zeroed, not left in free space, and is vacuumed once (`user_version` 1) for what was freed before. A release whose read rules hide something (a rules version change) thus removes it from the device at its first start: a subject still held reads whole under the new `access`, and one nothing holds is let go 30 s later, opened or not (C27.21's proof, `docs/backlog.csv`).
- **A collection's `schemaVersion` follows its schema** (derived from it, never numbered by hand); a change empties that collection and its markers, so its subjects read whole. The outbox is apart and is kept.
- **Only the leader runs the store** where rows are on the device. Other tabs read what it writes through the library's coordinator, forward what they open and hold, and mirror its states. A tab that comes to lead rebuilds the index from the device and asks every tab for its holds; a closed tab's holds go on `pagehide`, or when its own Web Lock is gone.
- **The protocol between tabs is versioned** in the lock, channel and file names, so a tab left open across a release that changes it shares nothing with the new build's tabs; other versions' files are removed at start.
- **What a device keeps belongs to one account.** Signing out (any link to `/sair`) removes the account's file and its waiting commands first. A start under another account, or none, removes the other files; their waiting commands stay set aside, because an ended session is not a sign-out. A read answered `unauthenticated` removes the file. A lost membership arrives as `missing`, and its rows leave the device.
- **A page back from the back-forward cache reloads**: the database worker ended with it.
- **Owed by piece 5, done here**: `sendConfirmed` tries again under one command id and gives up after 20 s as a lost connection, applying what lands later; each tab matches what it shows as waiting to storage when the leader changes.

Seen on `/dev/device` and `/dev/outbox` (the mock, dev server). The first open made the file and read two subjects whole (96 rows); after a reload both were ready from the device about 340 ms before the first request, which asked "since" (the mock starts a new epoch each load, so it answered whole). A second tab followed: same states, the rows through the coordinator, no request of its own; a subject it opened was asked by the leader and its rows reached it. With the leader closed it led, rebuilt the index from the device, asked "since" for what it held, and let go after 30 s a subject no tab held. "Sign out here" left nothing in OPFS and no command waiting. Five taps showed at once over the kept rows; a tap made and reloaded before its answer showed again and was sent after the restart; a refused tap undid itself. On a production build (`vite build`, then `node .output/server/index.mjs`) the worker and the WebAssembly load from the bundle; after a reload the store opened in 575 ms (484 ms to read back the 40 collections) and the subjects were ready 768 ms after load, the first request at 1043 ms. On the real API (local PGlite, signed in): after a reload the subjects were ready before the first request, which asked "since 20" and "since 18" and carried 0 rows; a click on a link to `/sair` left nothing in OPFS before the page signed out. Then, from a review: a signed-out page keeps nothing on the device (memory only, no file for an empty account); sign-out from any tab tells the others first, so the leader closes its handle and the file goes (seen: a `/sair` click in a follower left OPFS empty with the leader open); an answer or a `wrote` that lands after sign-out writes nothing; and a page whose account changed under it (a sign-in in another tab, the prototype's switcher) reloads under the new one, checked on focus, on `storage`, on the switcher's event and once more when opening ends (seen: a switch removed the old file and made the new account's). A page that never opened the store (`/entrar`) does not remove the file on sign-out; the next start under another account, or none, removes it. Not seen: a browser without OPFS (the memory path is piece 4's, unchanged), a `schemaVersion` reset, a lost membership on the real API, two devices, the back-forward cache.

**Piece 7 as built (2026-12-12; in code only, no vendor anywhere).** E1's two deliveries, on the signals port and the poll alike (docs/backend.md "Signals"):

- **The public channel.** `public:<championship>` is a head, not a subject, like `cups:`: placed by `placementOf` (the championship's row while published, so publishing and unpublishing move it once each; its games, events and rulings while it is published), signalled on `{ kind: 'public' }` alone. Rows the page only names (a player's name, a venue) do not move it, as a subject's named rows do not move the subject: the page picks them up at its next read. Suite: over a run of steps (a game started before publishing, publishing, a goal, another championship's game and goal, a day's answer, the game finished, unpublishing, a write after) the head moved exactly at the steps where `publicRows` of the championship changed, and only those.
- **Who hears it.** `?public=<id or address>` on `/signals` and `/changes`: a signed-out page gets a token for that channel alone, a signed-in one gets it beside their own; an unknown and an unpublished championship add nothing, alike. Not the `x-public-competition` header, which builds from before already send: an older build would fail to parse a channel kind it does not know. The web sends it from `/c/$address` (`publicChannelQuery`), and the socket now opens for a visitor there.
- **The person's own calls.** An open call's write moves `calls:<person>` for each person its applications name (by their Player's Person), told on their own channel: an applicant outside the group hears their application answered, and nobody else does. Offers the network feed makes to many stay with the Descobrir list's own refresh.
- **Version skew.** `/changes` tells the new keys only to a client that sends `feed=2`; an older build's whole feed would fail on one key its `Moved` does not parse. Signals on the person channel with a new key are dropped by an older build's socket (it ignores what it cannot parse), so only the poll needed the gate.
- **Seen on the real API** (a fresh local PGlite, seeded, moved to the typed tables, `SIGNALS=fake`, a development build): the organizer published a championship and scored. A signed-out request for `/signals?public=<its address>` got a `fake` connection whose token (`sub` `visitor`) names exactly one channel, its public one; an unpublished championship and an unknown address both answered `none`; `/signals` with no parameter still answers 401. After the goal the write published to two channels (the group's and the public one, none failed), and the visitor's `/changes?since=&feed=2&public=` told `public:<championship>` at the goal's version, while the same ask without `feed=2` (an older build) or without `public=` told nothing. On the store before the move (`rows`) nothing is told by subject at all, as before.
- **From a review**: the socket asks for the channels of the page it is on now, comparing the path once a second (moving to another championship, or off one, reconnects); a visitor off a public page asks for nothing, since a refusal would read as a lost session; a signal on a public channel carries no `origin`. The suite also checks a write about the championship that its page hides (a call for one of its teams) moves nothing, and that a Player's application reaches the Person behind it when the ids differ.
- **Left to piece 8**: tagging the `championship`, `myCalls` and `keeperJob` answers with these heads. Not the `championship` answer for everyone at once: a group's members read more there than `publicRows`, so a tag made of the public head alone would serve them a stale `304`.

**Piece 8 as built (2026-12-12, beside the old layer; the screens use it since the switch, piece 9).** The proof screen is `/dev/prefetch`, also served on `pnpm local` in development.

- **Reading ahead** (`lib/data/subjects/prefetch.ts`, `prefetch` in `store.ts`). On intent: `intentProps(key)` asks a day's or a championship's subject when the pointer comes over its link, a finger touches it or it takes the focus. When idle: `readAheadAround(group)` waits for the group's core, then, once the page is idle, asks what its home most likely leads to (the day being played, else the next; the latest finished day the device holds; every running championship), again each time the core moves. A subject read ahead is kept 5 minutes though nothing holds it (not the 30 s of one let go), at most 8 such, the oldest let go first; nothing is read ahead while the page is hidden or offline, and a hold takes a subject out of the read-ahead set.
- **A public page on a named query** (`championshipPage`). Every public page was listed first: `/c/$address` reads whole lists through the visitor rows (`x-public-competition`); `/i/$inviteId` and `/p/$address` already read named queries (`invite`, `sessionAt`). The championship's existing `championship` answer is a summary the page's components do not draw from (they draw from rows: tables, brackets, fixtures), so a new query answers the page's rows in one answer: exactly `publicRows` for each public resource, the whitelist a visitor already reads there, the same to every reader signed in or not, refused alike for an unpublished championship and an unknown address. No new read rule.
- **Tagged by its content.** A query may name the heads it `follows` (`queries.ts`): its answer, read by no subject and the same for everyone, is tagged with a digest of itself (`contentTagged`, shared by the mock and the API), a device holding the same answer is told `304`, and `x-reads` names the heads, so the web asks again when `public:<championship>` moves (piece 7) and keeps the object it holds on a `304`. A move the head does not cover (a renamed player) shows at the next ask for another reason (focus, staleness). Not the subject-tagged path: that one reads by the reader's subjects and refuses a visitor.
- **The production counters** (`lib/data/subjects/counters.ts`). Once per page, as it goes (hidden or `pagehide`), one report of kind `data`, in a batch of its own (an API from before the kind refuses the whole batch, and the page's errors must not go with it): the device (kept or in memory, and why: nobody signed in or no storage), the store's mode, commands still unsent and the oldest one's age, subjects read whole though held by why (another epoch, the store behind the device, another `access`), commands refused when the outbox sent them by code, the page's own writes whose signal came back (count, total and longest ms after the answer, measured where the writing page drops its own signal), and read-ahead (asked, already known, skipped, then used by a screen). Counts and fixed reasons only. Kept as `client.data` events (docs/operations.md); `store_events.kind` is free text, so no migration.
- **Seen on `/dev/prefetch`** (the mock): once the core was ready and the page idle, the next day and the group's six running championships were read ahead; a day hovered was asked at once and, clicked, was ready 2 ms after the click (`used` 1). `championshipPage` for a championship published there answered its rows (3 games, 20 events, 19 players by name only, `withheld`), `x-reads: public:<championship>`; the same tag again was `304`; after a goal, `200` with a new tag; a visitor and the organizer got the same tag; an unpublished championship and an unknown address `404`. Suite: the answer equals `publicRows` for every reader, players by name only, the tag the same for all, `304` while it holds and a new one after a write, any other query untagged.
- **Seen on the real API** (the throwaway local PGlite of piece 7's proof, a development build): signed out, `championshipPage` for the published championship answered `200` with its tag and `x-reads: public:<championship>`, the same tag again `304`, an unpublished one `404`. A `data` report alone was kept as a `client.data` event with its counts; one with a code that is not a code was refused (`400`) and kept nothing. Not seen: a page sending its report as it goes (the prototype reports nothing; the reporter's beacon is the one vitals already use).
- **Left to piece 9**: `/c/$address` drawn from `championshipPage` (its components read rows from collections today), and asking the public channel from it; `myCalls` and `keeperJob` stay untagged (asked again when stale, as today), since their answer is the reader's own and the subject-tagged path reads no head alone.

**Piece 9's foundations (2026-12-12, on `claude/w26-piece-9`; no screen moved yet).**

- **What the device keeps across builds.** The kept file is named by the protocol between tabs and by the *kept format* (`keptFormat` in `@repo/domain`): a short name made of a revision raised by hand and a digest of what each subject carries (`subjectContent`, `historyDayContent`). A file of any other name is removed when the store opens (`forgetFiles`), so a device holding a previous build's subjects reads every one whole, never "since" a version that meant something else. Within one format, a collection whose row shape changed is emptied by its own `schemaVersion`, a subject that no longer exists or is no longer the reader's answers `missing` and its rows leave, and another epoch reads everything whole (as before). Raise `keptRevision` when the meaning of a subject changes in a way its content lists do not show. Suite: the format is the revision and the content, the same for the same subjects, different when a resource moves to another subject or the revision is raised.
- **"Zerar dados" forgets what the subject layer keeps.** Before, it cleared the mock's `mock:` keys and the files database only. The subject files (the origin's private file system) and the outbox's database stayed, which a private window does not have. It now also removes every kept file (each tab first closes its handle) and every waiting command, before the reload.
- **The outbox runs in every tab with the store.** Before, it started only in a tab that had queued a command or showed the not-sent list: a leading tab on a page that writes nothing never sent what the other tabs queued. It now starts when the store opens. A follower only shows what waits, and the leader sends.
- **Seen on the mock** (dev server, 2026-12-12). A previous build's file, holding real rows (1.5 MB, the old name `subjects-v1-player-leo.sqlite`), was the only one on the device. On `/dev/device` the store removed it, made `subjects-v1-k1-1oqth9s-player-leo.sqlite`, and asked both subjects whole (96 rows), never "since". "Zerar dados" then left nothing in the private file system, and a waiting command put in the outbox by hand was gone after it (count 1, then 0).
- **Tabs of two builds never lead or follow each other.** The leader lock, each tab's lock, the store's channel and the file carry one generation: the tab protocol and the kept format (`tabGeneration`). Before, the lock carried the protocol alone, so a tab of a new build could follow an old build's leader that writes a file it does not read, or runs old code for it. The outbox stays shared across builds (one database), so sending takes one Web Lock every build shares (`outbox-send`): two leaders, one per build, take turns, and a command sent twice is applied once. Seen on the mock: with another tab holding the old lock name (`subjects-leader-v1`), the new page led under `subjects-leader-v1-k1-1oqth9s` and read its subjects.
- **Tabs of two accounts never lead or follow each other.** The leader lock also carries the account, like the channel and the file already did. Before, a tab signed in as someone else could find another account's leader holding the lock, follow it, and wait on its own account's channel for rows no leader sends: the screen stayed on its skeleton with no error. Seen on the mock (piece 9): a hidden tab of the organizer led while a new tab of the keeper waited on "Carregando" until the hidden one reloaded. Each account now has its own leader; a tab whose account changes still reloads (`sameAccount`).
- **Why "Zerar dados" did not fix `/dev/prefetch` and a private window did.** Stale rows of the same format are not it: with the mock data started over and the device's file kept, `/dev/prefetch` re-read its seven subjects for the new epoch and showed the next day, both days and the six championships. What a private window also lacks is the normal window's other open tabs, and before the generation names, a tab still open on an older build led every newer tab under the same lock: the newer page followed a leader running old code. "Zerar dados" reloads its own tab only. Not seen in the owner's browser (it is no longer in that state), so this is the explanation that fits, not a replay. Both gaps are closed: the reset clears what is kept, and an old tab can no longer lead a new one.
- **The outbox in every tab, seen.** On the mock, with the leader on `/dev/device` (a page that queues nothing) and a follower on `/dev/outbox`: five taps in the follower were sent by the leader (five players present, the day at version 5, nothing waiting, no request from the follower).
- **Every read says where the store was.** A page's change cursor is the lowest `x-change-seq` among its reads. Lists and subjects answers carried it; named queries did not, so a page that reads only named queries (Descobrir, and a public championship once it reads `championshipPage`) would never have a cursor and never poll. The API now sends it with every named query, tagged or not, and the web also takes it from a `304` (what the page kept is as current as that). The cursor never comes from an ask of its own, which could land after a read and skip what moved between the two.

**Piece 9, the switch, as built (2026-12-13, on `claude/w26-piece-9`).** Every live read and write is on the subject layer; the old layer is deleted.

- **What went.** The whole lists (the old `collections.ts` and `@tanstack/query-db-collection`), the read barrier per resource (`beginWrite`, `readSettled`: optimistic rows live in the outbox's layer, section 6), `preloadAll`, the 300 ms load grace and the whole-list hooks. `useSubjectsReady` took the name `useReady`, and takes subjects. `warm` asks the account's own subject (`me`) from the `/app` loader. `DataGate` is a `DataBoundary` with a page-wide skeleton. A write asks again what its answer's `wrote` names (`askAfterWrite`): the tagged answers read from a subject it moved, and the untagged answers and history pages of the resources it wrote (a ledger entry or a payment claim asks the receipts too); with no `wrote` to go by (another account's, a late answer, an id applied before, a venue's write) it asks every one. C22.7 removed the lists, the contract's `touches` and the `lists` rate limit.
- **Where the last hooks read.** Player links: the group's core (an organizer's whole log) and the person's `me` (the lines that name them, from any group). A championship's polls: its cup. Receipts: the group's served history of receipts (C27.5: those the reader uploaded and those the entries and claims they read name), asked only for an entry or a form that names some; a new upload shows at once because its history is asked again. Open calls, memberships and free players: the cores. The recent rail: the open days in the cores, joined with the days the group's facts name.
- **Leagues beside what names them.** A league's row travels beside a championship's subject that names it (`named.series`, as players, venues and groups already do), whole: it is its group's, which the reader is in, or open to anyone signed in. `seriesCompetitions` answers the league itself beside its championships. The league page (`useLeague`) says "not found" for a league the reader may not see; rules and the table's zones read the named row (`useSeries`). No screen reads every league. Suite: a league beside the championships that name it (who may read it, and that it travels only when not already held). Which kinds travel named is part of the kept format (`namedResources`): a device that kept a championship before its league travelled beside it drops its file and reads every subject whole, instead of reading it "since" and never getting the league.
- **Read ahead, wired** (beyond the brief: piece 8 had left it to the switch). The shell reads ahead what the shown group's home most likely leads to once its core is in and the page is idle (`readAheadAround`); the session and championship cards, the recent rail, Voce's week and a league's championships ask their subject on hover, touch or focus (`intentProps`). Seen on the mock: a cold deep link to a day read the group's next and finished days and its six running championships after the core; hovering an older day asked it at once.
- **The guest persona is a Person.** The seed's guest (Vini) signed in with no Person, a state no production account can be in, so his `me` was empty and Voce showed no week. He now has one: his week lists the next Thursday and his day opens with "one step to confirm".
- **A cold deep link, from the code and what the mock showed.** A device holding nothing, opening `/app/pelada/<id>`, makes three requests one after another: `me` (the loader's), the day (the screen asks while `me` is in flight, and one request is in flight at a time), then the day's group core (only the day says which group). On the mock the device was not empty (it came from `/dev`, which holds a group's core), and after "Zerar dados" a new epoch reads whatever is held again whole, so the requests seen were `me`, then `me` with the day and that held core, then the day's core; the day's core always came after the day. Each is one statement set on the server (tens of ms); on a phone the round trip dominates, so the screen waits about three round trips. Two ways to shorten it: the day's route loader asks the day beside `me`, so both go in one request (two round trips, no server change); and the API sends the reader's core of the day's group with a day asked whole by a member (one round trip). The cost of the second: about 80 to 130 rows (the core of a seeded group) on every first open of a day, already held on a returning device, and a placement rule the suite would state (a day carrying its core only to a member, never to a hired keeper or a public reader). A device that keeps its subjects pays this once. **The one-round-trip option is declined** (the owner, 2026-12-13): the deep link stays at two round trips. A day would carry rows that are not its own to every member's first open, already held on a returning device, and its answer would depend on who asks in a way the read rules would have to state and the suite to check, for one round trip saved once per device.
- **Left as it is: one history read whole.** `useAttributeChanges` reads a group's whole served history of attribute changes, page after page (50 rows a page): a batch's size and the years need every row; about 8 pages a year for 30 players saving monthly. `useAttachments` no longer does (C27.15): it asks the named query `receipts` for the ids an entry or claim names (at most 50 a question), answered by subject from the group's core and history under the caixa's own rule (`caixaSeen`, C27.5), so a group's thousandth receipt costs what its first did. A file just uploaded is asked for at once (`learnReceipts`), so the files picked before it never wait on it. The served history of receipts stays, for a device that still pages it.

### What is shared with other sessions

- C22.5 owns `named-queries.ts` (`answeredFrom`, `askAgain`) and moves screens to named answers: piece 3 changes how those answers are asked again, so it is agreed with C22.5 before it is touched; the resource-name map stays for the queries that have no `ETag` (C20.7's, the rows engine).
- `signals.ts` in the web stays as it is until the switch; `live.ts` is new beside it.
- The feed's contract change (piece 1) is one writer at a time.

Approved by the coordinator on 2026-12-11, the pace rule included. The index on `subject_heads(version)` is a migration file; it runs on a real database only on the owner's word.
