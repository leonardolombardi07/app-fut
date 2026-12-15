# Performance: the ten critical problems (C26.1, analysis)

2026-12-12, from `staging` at `0b8b3864`. **Analysis only: nothing is fixed here** (what was measured again and fixed on 2026-12-15 is the next section). The fixes wait for the coordinator's word, because two branches in flight change the data path:

- **The switch**: data-loading.md "Building order", piece 9, after the live-reads pieces up to 8. Every live read and write moves; `preloadAll`, `warm`, the read barrier and every whole-list hook go.
- **The scoped command runner**: C22.8 step 5. It is built beside `execute`, which does not use it yet. Commands read only their scope from step 7; lists and queries leave the per-instance cache at step 9.

Each finding says whether one of the two already removes it.

People, as in architecture.md:
- **Ana** organizes Quinta.
- **Bruno** plays there.
- **Carlos** is a keeper hired from outside.

All three are on phones on 4G, in Rio.

## Measured again, 2026-12-15

From `staging` at `33c57f52`, after the switch (f849ab12: screens read by subject, signals, the offline worker). Same method as below, with these changes:
- **4G through a proxy.** A 60 ms round trip per request and one 10 Mbps downlink, charged at each response's gzip size. Not modelled afterwards.
- **Headless Chrome.** The browser pane was hidden, and a hidden page holds its timers back. So the browser timings come from headless Chrome driven over its debugging pipe, with background throttling off. Before each measured first visit, the device's file, its databases, the service worker and its caches are cleared. The workers are traced and profiled too.
- **The API.** The real API over PGlite at 1x, its development build (the production build has no development mailer to sign in with). Every request answered 2xx or 3xx (739 of them). The 10x and 100x stores were not run again.
- **Width.** 1280 wide, and the caixa at 360 too.

| # | Finding | Review | Now | Status |
|---|---|---|---|---|
| 1 | A cold API reads the whole database | first answer 0.4 s at 1x, 5 to 6 s at 100x | the poll, `/signals` and subjects read SQL; named queries, files and account checks still read the cache, loaded whole (`wholeLoad` is `'each'`) | **Smaller for the poll and subjects. Not measured for named queries, expected still there at scale** (C22.8, 9d to 9g) |
| 2 | JavaScript before the first data request | root 233 KB gzip, `/app` 521 KB | root 202 KB (298 KB before this change), `/app` 543 KB; on a first visit the device's SQLite (528 KB gzip) must also arrive and open | **Worse on a first visit**, see "Left" |
| 3 | The home waits for 41 lists, then three queries in a row | modelled about 1.2 s on 4G, network only | first visit: first subject at 4.3 to 5.9 s, home at 6.8 to 9.7 s; a return visit: home at 3.2 s | **Still there on a first visit**, for finding 2's reason; the 41 lists are gone |
| 4 | Every write makes every phone read whole lists | a "vou": 48 KB to every phone | a "vou": 1.4 KB, the day "since" the version held (the whole day is 17 KB) | **Gone** |
| 5 | "Vou" waits | | | Not measured: C28.1 |
| 6 | The 1.5 s poll | 6 to 7 statements, 5 to 28 ms | 3 statements (4 or 5 in 19 of 217 polls), 5 ms median | **Smaller.** Still every 1.5 s where no socket is configured, as here |
| 7 | Lists walk the store under the lock | up to 340 ms CPU at 100x | the web app asks no list | **Gone for the app.** The endpoints stay for agents until stage E; their cost was not measured again |
| 8 | Venue lists grow with the platform | 2.26 MB at 100x | no venue or booking list; a subject holds the venues it names | **Gone** |
| 9 | The API ships 6 MB unminified | 6 MB + 12 MB maps | 2.88 MB minified + 11.8 MB maps; `node.mjs` loads 49 KB before anything else | **Smaller.** The seed costs about 20 ms of a cold start; left as it is |
| 10 | The day and the board in the data layer | 575 ms of main thread, 43% in the data layer; a goal tap 165 ms | board to day 354 to 593 ms, the data layer 25 ms of it; the goal tap not run again | **Still there.** Its cause moved out of the data layer; the profile shows no single hot spot |

**Fixed here**, worst for the user first:
- **Bruno opens the caixa.** The skeleton stayed up while six past peladas were read one after another, each twice: 13 round trips. With 300 ms added to each on the development server, that was the 8 to 13 s seen there, so it was real. Two causes:
  - `useReady` opened a list of subjects one at a time, since `use` stops at the first that has not arrived.
  - A subject read for the first time is not ready until its rows are on the device. In that window the next render asked it again "since" what had just come.
  - Now the five days go in one request (131 to 198 ms, 57 KB). The caixa shows at 674 ms at 1280 and 314 ms at 360; before, the history alone arrived at 1,504 ms.
- **Ana taps a player.** The panel's frame opened at once, but its statistics, trust profile, review options, reviews and contacts were asked one after another, each card waiting for the one above. The panel now asks the overview's answers before its first read waits. All five leave together (129 to 374 ms), and the content shows at 608 ms instead of 703 to 1,064. Measured at 1280; at 360 it is the same component.
- **Every page's first script carried every entity schema again.** The `/app` route's loader read who is signed in from `persona.ts`, which reads the subject store since piece 9. Who is signed in now lives in `lib/data/account.ts`. The root went from 298 to 202 KB gzip (49 files to 27). The public pages pay for that root too.

**Left, with the reason:**
- **A first visit asked no data until the device's file was open, and opening it was slow.** Fixed after this review; see "The first visit" below. (An earlier version of this section said fewer syncs would cost the outbox durability: wrong, the outbox is in IndexedDB, apart from the rows file.)
- **The home on a first visit** draws about 1 s after its last subject, with the main thread busy in the data layer, React and the schemas. Not broken down further.
- **The day's main thread (finding 10).** Reading the `viewer` cookie on every `useViewer` render costs 16 to 22 ms per navigation on the desktop; a user would not feel that.
- **Findings 1 and 7 at scale** are C22.8's and were not run again at 10x or 100x.

## The first visit, 2026-12-15

What a person invited to a group meets: the group home, on a device that has never opened the app. Same setup as "Measured again": production build, the API on PGlite, headless Chrome through the 4G proxy (60 ms round trip, one 10 Mbps link), the device cleared before each run. One change of method: the proxy now keeps production's caching for `/assets/` (immutable), and a first visit clears the HTTP cache, so a return visit is a real one.

**Where the time went.** The first data request left at 4.45 to 4.84 s and the home drew at 6.99 to 7.47 s. The worker fetched SQLite's WebAssembly (about 2.1 to 2.6 s), then made the new file: 1.4 s of that was `jSync`, one sync of the file per statement, because the library makes its tables and registers each collection in many small transactions. A ceiling run with no syncs at all drew the home at 4.5 to 4.7 s.

| Step | First request (s) | Home (s) | Kept? |
|---|---|---|---|
| Before | 4.45 to 4.84 | 6.99 to 7.47 | |
| 1. A new file is made in one transaction | 2.80 to 3.09 | 5.23 to 5.68 (five runs) | **Kept** |
| 2. Ask before a new file is open | at most one round trip (70 to 130 ms) | | Left out |
| 3. Fetch the WebAssembly as the store starts | 2.67 to 2.99 | 4.93 to 5.65 | Left out |
| 4. Less JavaScript before the first request | about 30 ms | | Left out |

1. **One transaction (`subjects/device.ts`).** A file with no tables is new, or a creation that never committed. It is made in one `BEGIN IMMEDIATE`: the library's own transactions become savepoints inside it, and it commits once, as soon as the collections are open, before anything is read into it. A file that exists keeps one sync per write, as before. A first version committed after the first answers too, which saved about 80 ms more; it was dropped because a commit that fails then leaves rows the page already counts on in a file with no tables, and the library wrote into it again and again (57 transactions, the home never drew). Proven in the browser:
   - First visit, then a return visit: the file is 1.66 MB and the return visit asks only "since".
   - A tab killed while its file is being made (only `BEGIN IMMEDIATE` sent): the file is left at 0 bytes, is made again on reopening (home in 2.8 s, the first visit's "whole" then "since"), and the return visit asks only "since". No errors.
   - Two tabs opening together (run again on the final build): one asks, the other follows it on the file (not memory), and both draw the home; the return visit asks only "since".
   - A tap made with no connection, the tab killed, the rows file removed, then reopened (run again on the final build): the tap is sent (200), because waiting commands live in IndexedDB.
   - A tap at the first moment the pelada offers one, on a first visit, on the final build, after the merge that lifts a tap's layer only once its rows are visible: the creation has committed before the button shows (nothing on screen is read before it), the answer changes within 50 ms and stays, the command is sent (200), and reopening shows it from the file ("since").
   - Sign-out, then another account on the same browser with its creation cut: sign-out leaves no file; the cut leaves the new account's file at 0 bytes; it is made again on reopening for that account (home in 1.7 s, then 0.4 s on its return visit, "since"). No errors.
   - The creation's commit made to fail (the page's `COMMIT` replaced by a failing statement): it is rolled back, the collections are dropped and made again in memory, and the page works from there: the home draws (3.8 to 4.7 s), a pelada opens and a tap is sent (200) and shows. Four transaction statements in all, no loop, no telemetry, no console errors. The file stays at 0 bytes, and the next open makes it (1.66 MB) and reads "since" after that.
2. **Asking before a new file is open** would save at most the first request's own time. Its answer can only be written once the collections exist, which is now about 0.3 s after the WebAssembly arrives. Not done.
3. **Fetching the worker and the WebAssembly as the store starts** made the file open 0.3 s earlier. But the store then opened before the screen had said what it needs, so the first request carried one subject and the rest went in rounds. The 528 KB also came in ahead of `/signals` (1.9 to 2.3 s). The home did not draw sooner. Not done.
4. **What `/app` downloads before its first request** is 83 preloaded files, 546 KB gzip (448 ms at 10 Mbps). Most of it is the framework (117 KB) and the data layer (97 KB), which the first request needs. Pieces a first visit does not use, such as `matchContext` (20 KB) and `field` (13 KB), add up to about 30 ms. Not done.

**Then the home's reads in a chain.** After the group's core, the home read one block at a time, each read waiting below the one before: `groupForm` (3.3 s), then `myCalls` (3.7 s), then the facts, the money and the year's numbers (4.0 s), then the answer panel's `trustProfile` (5.2 to 5.7 s, after the last day played). A suspended block runs no hook below the one that waits, so each was asked only once the read above it answered. The home now asks all of them together as soon as the core is in (`-index/ask-ahead.ts`: the same inputs and the same gates as the blocks, `trustProfile` only when there is a pelada ahead), and the code of its two lazy cards with them. They need the core: whether the reader is a member decides what is asked, and the money and the year's numbers are on the group's clock. Each block keeps its own `Suspense`.

Five runs each, before (50c1d2d6) and after, the device cleared before each, held days included:

| First visit | Before | After |
|---|---|---|
| Group home drawn | 5.42 to 5.95 s | 4.48 to 4.90 s |
| Group home, from its first request | 2.53 to 3.00 s | 1.55 to 1.86 s |
| Pelada, answer buttons shown (four runs) | 5.81 to 6.11 s | 5.44 to 6.01 s |
| Pelada, from its first request | 1.49 to 1.78 s | 1.40 to 1.63 s |
| Return visit, home | 0.64 to 0.67 s | 0.63 to 0.80 s |

The first request moves by up to 0.5 s from run to run on this machine, so the time from it is the figure to compare. The home's requests after its core now leave in one step instead of four. Return visits read from the file and are unchanged. Left, each of them seen in the runs:
- **The last day played** (`day:session-past-1`) is picked from the facts' answer, and the home's to-dos wait for it. It is now the home's last request (4.0 to 4.5 s).
- **`me` then the core.** The core is asked after `me` has answered, because the shell waits for `me` before any screen reads (data-loading.md). A day the device holds for offline use goes with `me`, its group's core too. Tried on 2026-12-15 (see "Measured again over HTTP/2" below) and left out.
- **The pelada page** had a shorter chain: `trustProfile` left 0.6 s after the rest, and now leaves with them (`index.tsx`, beside the day's money). After that, the open days the group's form has not counted (`day:session-unrecorded`) are known only from `groupForm`'s answer, 0.45 s later. It seemed to pay more before its first request (`/signals` at 2.9 s against the home's 1.7 s); that was the measuring proxy, see "Measured again over HTTP/2" below.
- **The code.** Every block's code except the two lazy cards is in the route's own chunks, there by 1.6 s, long before the data. What loads after the home is the idle prefetch of the lead pelada's page, as meant. `named-query-client` (1 KB) is imported when the first named query is asked, about 70 ms before the asks leave.

## Measured again over HTTP/2, 2026-12-15

The proxy above speaks HTTP/1.1, so Chrome opens at most six connections to it and charges a round trip per file. Production is served over HTTP/2, where the files share one connection. The pelada page asks about 180 code files at once as its route starts (1.15 MB, about 300 KB gzip), and the 240-byte module that sends the first request waited behind them: asked at 0.58 s, in at 2.73 s, against 0.95 s on the home. With the round trip charged only for the page and the API, and the files still sharing one 10 Mbps link, that wait goes: the pelada's `/signals` leaves at 0.95 to 1.72 s (home 0.55 to 0.81 s), and the pelada draws its answer buttons at 3.4 to 4.4 s, the home at 3.5 to 3.8 s (four runs each). The pelada is not slower to start than the home. What is left of it is bytes: its editors and tables (`attribute-table` 119 KB and the editors around it) come with the page on a link that needs only the answer panel, about 60 ms at 10 Mbps. Not worth a change. The absolute times earlier in this review were taken over HTTP/1.1 and are slower than production's for that reason; the comparisons stand, each made under one model.

**The group's core with `me`.** Tried: the group route's loader asks `core:<group>` the way a day's route asks the day (`warmGroup`). Under the HTTP/2 model, before and after built side by side and alternated run by run (four rounds), the device cleared before each first visit:

| | Before | After |
|---|---|---|
| Direct group link: the core asked after `me` | 222 to 248 ms | in the same request |
| `/app`: the core asked after `me` | 422 to 465 ms | 237 to 284 ms |
| Direct group link, home drawn | 2.89 to 3.41 s | 2.93 to 3.57 s |
| `/app`, home drawn | 2.97 to 3.36 s | 2.74 to 3.33 s |
| Return visit, home drawn | 0.72 to 0.81 s | 0.76 to 0.80 s |
| Pelada (unchanged code), buttons shown | 3.18 to 3.82 s | 3.14 to 3.64 s |

The core leaves earlier, but the home draws no sooner: what it waits for after the core (the days, then the last day played) takes the time back. Left out. A reader who is not in the group would have been answered `missing` for the core alone, beside `me` in the same answer, as the page's own read is today; signed out, `/app` sends the reader to sign in before any loader runs.

## How it was measured

**The front end.**
- **Build.** A production build with the real API (`VITE_PROTOTYPE=0 vite build`), served by `node .output/server/index.mjs`.
- **Bytes.** Per route, the route chain's `preloads` and their static-import closure, read from the start manifest, gzip -9. They are sizes, not timings.
- **Browser runs.** In the browser pane, against the real API on this machine (PGlite, the sample data), signed in as Ana's seed profile.
  - Network timings come from the Resource Timing API. Main-thread time comes from the JS Self-Profiling API (1 ms requested), with the `Document-Policy` header added by a small proxy.
  - These are **localhost numbers**: no network latency and no compression.
  - The profile is one run per action on a desktop VM, so only its shares by script are reported.
  - The pane reported itself hidden for most runs.
  - A first "vou" timing loop waited on `requestAnimationFrame`, which a hidden page holds back, and showed about 1 s. The re-run with a `MutationObserver` (`document.hidden` false) gave 22 to 31 ms, so only that run is reported.
  - The waterfall in finding 3 is Resource Timing, which a hidden page does not slow. The profiles in finding 10 are taken from samples; read them as shares only.

**The API.**
- **Harness.** The real API in process (`app.fetch`: its routes, Better Auth, rate limits, the typed store), over plain PGlite, bundled with rolldown.
- **Per request.** The request log gives the statements (`dbQueries`) and `durationMs`. PGlite runs a statement in about 1 ms, so in-process time is mostly the server's own CPU.
- **Production.** It adds one database round trip per statement, so the statement count is the number to read. A first try modelled a 5 ms round trip with timers, but Windows rounds each timer up to about 15 ms, so those times are discarded.
- **Four stores.** They scale two different things:

| Store | Rows (`store_rows`) | What grew |
|---|---|---|
| 1x | 1,431 | the sample: 3 groups, 85 players |
| 10x history | 6,887 | Quinta's own past: every finished day and championship again, a week earlier each time, and the caixa |
| 10x worlds | 13,334 | ten independent copies of the sample: more groups and people, not Ana's |
| 100x worlds | 132,050 | a hundred copies |

**4G** is modelled, not measured. The assumptions are:
- a 60 ms round trip from the phone to Vercel's `gru1`;
- 10 ms for each hop from the web function to the API function;
- 10 Mbps down.

None of these is verified on a real phone. Phone CPU is not modelled: the main-thread times here come from a desktop VM, and a mid-range Android is several times slower.

The harness and raw outputs are kept outside the repo, in the coordinator's notes (`c26-1-perf-harness/`).

## The ten, worst first

### 1. A cold API instance reads the whole database before it answers anything

- **Journey.** Thursday 19:00. Bruno is the first of the evening to open the app, and the API function has gone cold since the afternoon. He waits for the instance to load every table before his first list, and before the 1.5 s change poll, `/signals` or his avatar answers.
- **Measured.** Statements run one after another, about 50 in all (`dbQueries=50`). Time to the first answer, in process, with no network between the API and the database:

| Store | First answer | Of it, CPU |
|---|---|---|
| 1x | 0.4 s | 93 ms |
| 10x history | 0.75 s | |
| 10x worlds | 1.0 s | |
| 100x worlds | 5.2 to 6.2 s | 1.3 to 1.7 s |

  In production, each of the 50 statements also pays a database round trip.

  data-loading.md section 12 gives 3.2 s at today's data and 10.5 s at ten times. That is a different measure: every list of a fresh instance, over a modelled 5 ms round trip per statement. The two agree that this load grows with the whole store.
- **Cause.**
  - `apps/api/src/typed-store.ts:537-544` (`loadAll`): one `SELECT` per resource, in a loop, plus every `processed_commands` id, which is never pruned.
  - Every `read()` triggers it. That includes the poll (`http.ts:277`, `:325`), `/signals` (`http.ts:349-353`, which builds the reader before it learns that the vendor is `none`), files and public channels.
- **Fix.**
  - Answer the poll and `/signals` from SQL. `readerFrom` already exists for the subject reads.
  - Check the vendor before building a reader.
  - Load what is left in one `UNION ALL` statement.
  - Prune `processed_commands`.
  - Trade-off: two ways to build a reader live side by side until step 9.
- **In flight.** Removed only at the scoped runner's **step 9** ("the cache goes", w25-handlers-move.md section 4). Step 9 itself waits for stage E and release N+2: "a cold instance's first answer loads one group".
  - The plan names lists and untagged queries as the cache's readers.
  - **It does not list moving the poll, `/signals`, files, poll closing and dry runs off the cache.** That is work of its own, and it ends this cost long before step 9.
  - Nothing prunes `processed_commands` but the move (`typed-store.ts:1912`).

### 2. About 530 KB of JavaScript (gzip) arrives before the first data request

- **Journey.** Ana opens the WhatsApp link to Quinta's home for the first time on a new phone. Nothing about her group can be asked for until the data layer has downloaded and run.
- **Measured.** Bytes come from the build; times are modelled.

| What loads | gzip | Files |
|---|---|---|
| Every page (root) | 233 KB | 26 |
| `/app`, before any screen: its layer over the root | +288 KB (521 KB in all) | 72 |
| Of it, the data layer: TanStack DB and the collections (`backend`, 109 KB), the whole command contract (`contract`, 42 KB), `data` (28 KB) | 179 KB | |
| Group home, whole cold load | 674 KB | 149 |
| Pelada day | 939 KB | 250 |
| Championship game | 862 KB | 226 |

  At 10 Mbps, the 521 KB before the first list is about 0.42 s of download, plus a round trip to find the `/app` chunks. On top come parsing and running them on the phone, not measured here.
- **Cause.** `apps/web/src/routes/app/route.tsx:56-60`: the loader starts reads only through `import('@/lib/data/warm')`, so the first request waits for the whole data layer.
- **Fix.**
  - Start the first request from a small plain-`fetch` module in the loader, and hand its promise to the store. Trade-off: that module must keep to what the store expects.
  - Load the contract's schemas only where a command is sent. `send.ts` reads only `touches` from it.
  - Lazy-load what the pelada day shows below the fold (`AttributeTable`, 34 KB gzip, `pelada/$sessionId/index.tsx:26`).
- **In flight.** Not removed. The switch adds SQLite's WebAssembly on a first visit (data-loading.md, piece 6).

### 3. The group home waits for 41 whole lists, then three named queries in a row

- **Journey.** Ana reloads the home on match day to see who is coming.
- **Measured.** Localhost, signed in:

| Step | Requests | Time |
|---|---|---|
| Whole lists | 41 (455 KB raw, 59 KB gzip) | 276 to 621 ms |
| `myGroups`, `groupForm` | | from 670 ms |
| `groupFacts`, `groupMoney` | | from 1,010 ms |
| `groupStats` | | to 1,160 ms |

  Each step waits for the one before it. On 4G, each step costs at least a round trip through two functions (about 80 ms) plus the server's time. With the lists, that is four steps after the JavaScript.
- **Cause.**
  - `lib/data/group-form.ts:42`: `useGroupForm` calls `useReady` on six lists before it asks `groupForm`.
  - `group-home.tsx:197-199`: the home suspends there, so `groupMoney` and `groupFacts` are asked only after it answers.
  - The lists themselves come from `preloadAll` (`lib/data/warm.ts`, `collections.ts`), held by `useLoadGrace` (`lib/data/ready.ts:95-116`).
- **Fix.**
  - Ask every named query of the home ahead, at the top (`useAskAhead`, as the pelada day does).
  - Let `groupForm` be asked before its `useReady`.
  - Trade-off: some answers are fetched for blocks below the fold.
- **In flight.** The switch removes the 41 lists. It does **not** remove the chain: piece 8 prefetches subjects, not named queries.

### 4. Every write makes every other phone download whole lists again

- **Journeys.**
  - Ana's phone is on the bench while the organizer at the side of the pitch logs Quinta's goals. Every goal makes her phone hear "matchEvents changed" on the next poll and download the whole `matchEvents` list: every event of every group she can see, back to the first day.
  - When Bruno answers "vou", every member's phone downloads `attendances` and `overrides`.
- **Measured.** Raw JSON. About 8x smaller gzipped, but every row is parsed and checked with Zod on the phone.

| Re-read after | 1x | 10x history |
|---|---|---|
| A goal (`matchEvents`) | 70 KB | 562 KB |
| A "vou" (`attendances`) | 48 KB | 449 KB |

  The 41 lists of the home weigh 457 KB at 1x and 2.0 MB at 10x history.
- **Cause.**
  - `lib/data/signals.ts:209`: a change heard reloads whole lists.
  - `lib/data/send.ts:110`: the sender reloads what the command `touches`.
  - `send.ts:114-117`: a conflict or a missing row reloads all 41 lists.
- **Fix.** The switch itself: what was written comes back with the command (`wrote`), and other phones read only what moved since their version ("since").
- **In flight.** **Removed by the switch.** Nothing to do before it.

### 5. "Vou" shows nothing until two round trips have finished

- **Journey.** Thursday 17:30. Bruno taps "Agora eu vou" on the bus. The button does not change until the command is confirmed and `attendances` and `overrides` have been read back. On a weak signal he taps again.
- **Measured.**
  - Localhost: the screen changes 22 to 31 ms after the tap, about 5 ms after the `attendances` re-read ends. The 22 to 31 ms is the command, then that read.
  - Server side: the command is 13 statements; the two re-reads are about 4 statements each.
  - Modelled on 4G: two round trips through two functions (about 160 ms), plus 13 database round trips, plus the `attendances` transfer. That is roughly 0.3 to 0.5 s with nothing on screen, and more at 10x history (449 KB raw).
- **Cause.**
  - `routes/app/-shared/session-panel.tsx:164-166`: `answer()` fires and forgets, with no pending state.
  - `lib/data/commands.ts:579-589`: `answerSession` is confirmed first through `send`.
- **Fix.**
  - Show the answer as pending at once. A pending state is not an optimistic write: the order of answers still comes from the server.
  - Making "vou" optimistic is a product question (below). The waiting list is derived from answer order, which is why it is confirmed first (architecture.md section 9).
- **In flight.** The switch removes the re-read: the reply carries `wrote`. It stays confirmed first, so the pending state is still needed.

### 6. The 1.5 s change poll: two functions and 6 to 7 statements, about 2,400 times an hour per open tab

- **Journey.** Every phone on the pelada screen during Thursday's game keeps asking "anything new?". Each ask also keeps Neon awake.
- **Measured.** Each poll is 6 to 7 statements and 5 to 28 ms of server time, warm. On a cold instance it is finding 1. Twenty phones for two hours make about 96,000 polls.
- **Cause.**
  - `lib/data/signals.ts:39` sets the pace.
  - On the server: a cache read for `readerOf` (`http.ts:277`), `changesSince`, `movedBetween`, and a second cache read for `heardBy` (`http.ts:325`).
- **Fix.**
  - Answer the poll from SQL alone (finding 1).
  - Merge `changesSince` and `movedBetween` into one statement.
  - Turn on the vendor (AppSync, C22.4), which moves the poll to 60 s while a socket is open. That last one is the owner's decision.
- **In flight.** Not removed. data-loading.md keeps the 1.5 s pace while the vendor is `none`.

### 7. The lists of people, groups and photos walk the whole store under the instance's lock

- **Journey.** At 100x, five of the home's lists each hold the instance's one lock for 140 to 340 ms of CPU. That is about 0.7 to 1.4 s per page load. Meanwhile Carlos's "vou" and Ana's goals on that instance wait behind Bruno's home.
- **Measured.** Server CPU per list:

| List | 1x | 10x worlds | 100x worlds |
|---|---|---|---|
| players, people, groups, photos, mediaFiles | up to 7 ms | 21 to 30 ms | 140 to 340 ms |
| any other list | up to 7 ms | 1 to 12 ms | 14 to 37 ms |

  The profile at 10x names `ownedByHidden`, `deletions`, `visibleRows` and `published`.
- **Cause.** `apps/api/src/scope.ts:91-108`: `factsFor`/`namedIds` reads every row of every naming resource through `visibleRows`, which works out what is hidden again (`deletions.ts`), on top of the list's own `listedRows` (`http.ts:688`, `scope.ts:160`).
- **Fix.** Work out the named ids once per instance version instead of once per request, or from SQL. Trade-off: one more cache to keep exact.
- **In flight.** The switch stops the web app asking for these lists. The endpoints stay until stage E, for agents and old pages.

### 8. Lists of venues and bookings grow with the whole platform, not with the reader

- **Journey.** A year from now, the app has a hundred groups and their venues. Bruno's home still downloads every venue, booking, availability and venue photo of every city.
- **Measured.** The home's 41 lists:
  - 457 KB at 1x, 2.26 MB at 100x worlds.
  - At 100x, `bookings` is 864 KB, `venues` 311 KB, `availabilities` 124 KB and `venueMedia` 104 KB.
  - Ana's own group did not grow.
- **Cause.** These lists answer every row a reader may see, and venues are public. `preloadAll` asks for all of them on every open.
- **Fix.** Nothing separate: a subject holds only the venues its rows name (data-loading.md, piece 4).
- **In flight.** **Removed by the switch.** Until it lands, this grows with every new group.

### 9. The API function ships 6 MB of unminified JavaScript and 12 MB of source maps

- **Journey.** Each cold start (finding 1) first has to load the function's code.
- **Measured.** `apps/api/dist/chunks` holds 6.0 MB of `.mjs` and 12 MB of `.map`. That is the `--development` build, but `build.mjs` sets neither minify nor source maps differently for production, so production ships the same. Its largest chunks:

| Chunk | Size | What it is |
|---|---|---|
| `oauth-http` | 1.86 MB | Better Auth, with SQLite dialects that are never used |
| `src` | 1.41 MB | `@repo/mocks`, with the seed and `firestore-export.json` |
| `mcp` | 787 KB | the MCP server |
| `contract` | 347 KB | the command contract |

  Importing the mocks chunk alone took 134 ms on this machine.
- **Cause.**
  - `apps/api/scripts/build.mjs:65`: `sourcemap: true`, no minify.
  - `apps/api/src/http.ts:25-32` imports `isTaggedQuery` and `lookupIn` by value from `@repo/mocks`, which pulls the whole index, seed included, into every request's path.
- **Fix.**
  - Minify.
  - Import those two from small modules, and move `createSeed` out of the mocks index (only `/api/admin/seed` needs it).
  - Leave the SQLite dialects out.
  - Trade-off: stack traces then need the uploaded maps (C24.18 already uploads them).
- **In flight.** Not removed.

### 10. The pelada day and the board spend their main thread in the whole-store data layer

- **Journey.** Ana goes from the home to Thursday's pelada, then to the board, to log goals.
- **Measured.**
  - The navigation took about 575 ms of main thread on the desktop VM (one profile; samples about 16 ms apart on Windows). 43% of it was in the data-layer chunk (`backend`: TanStack DB and the collections), 19% in the root chunk (React and the router).
  - A goal tap on the championship board took 165 ms of main thread. The goal is optimistic, sent at 18 ms and confirmed at 48 ms (localhost).
  - Expect several times more on a phone.
- **Cause.**
  - `routes/app/pelada/$sessionId/-shared/use-session-play.ts:42-54` reads every match and filters in JavaScript.
  - `lib/data/match-log.ts:49-51` copies and filters every event two to three times per tap.
  - `pelada/$sessionId/campo/index.tsx:52` makes the whole board depend on `useSessionDay`, so a goal recomputes the day's numbers and redraws the tree.
  - Live queries are given no `queryKey`, so TanStack DB re-hashes them every render (from the library's code; not profiled).
- **Fix.** Give the board's parts their own slices, and keys to the hot live queries. Trade-off: a key that misses an input serves stale rows.
- **In flight.** The switch shrinks the scans: the store then holds only the day's rows. The re-renders stay.

## The three journeys on 4G, modelled

These are built from the numbers above. Every assumption is in "How it was measured", and phone CPU is left out.

| Journey | Requests in a row before it shows | JS and data (gzip) | Modelled network time |
|---|---|---|---|
| Ana opens Quinta's home, first visit | HTML, then 521 KB of JS, then 41 lists, then `groupForm`, then `groupFacts` and `groupMoney` | 674 KB of JS; about 59 KB of lists, plus the answers | About 0.2 s connect, 0.55 s JS, then three rounds of about 0.1 to 0.2 s each: **about 1.2 s warm**, plus 0.4 s cold at 1x and 5 to 6 s cold at 100x |
| Bruno taps "vou" | The command, then `attendances` and `overrides` | 6 KB today; about 56 KB at 10x history | Two rounds through two functions plus 13 statements: **about 0.3 to 0.5 s** with nothing shown |
| A goal reaches Ana's phone on the bench | Waits for the poll (0.75 s on average), then `matchEvents` whole (plus `matches` and `competitions` in a championship) | About 9 KB today; about 70 KB at 10x history | **About 1 s** after the tap, each goal, per phone |

## What this covered, and what it did not

- **Covered:**
  - the first script and route splits;
  - what every page pays;
  - the data layer on open, on a tap and on a signal;
  - images (avatars) and fonts;
  - each journey's requests and statements at 1x, 10x history, 10x and 100x worlds;
  - cold start and the API bundle;
  - payload sizes, raw and gzip.
- **Cache headers.** Every list and command answer is `cache-control: no-store` with no ETag (`http.ts:68-75`). Named queries use `ETag` and `304`. Photos: see further findings.
- **Not measured:**
  - The "since" read: not run in this harness. data-loading.md section 12 has its numbers.
  - Hydration: `/app` is rendered on the client only (`ssr: false`), so it has no hydration step. The public pages were not profiled.
  - A real phone, a real 4G link, and Vercel's compression of function answers.
  - Neon's own statement times.
  - Long lists past what the sample holds.

## For C22.8: what still reads the whole-store cache

Finding 1 is held for C22.8. The table this review drew of the other request paths that still call `read()` or `operate()`, so that a cold instance loads the whole store for them too, and the note on `processed_commands`, now live in one list: `docs/design/notes/w25-handlers-move.md`, "What else reads the cache", with steps 9a to 9g and what is built and measured of each.

## Further findings

Verified in the code unless marked **unverified** (seen by the reading agents only).

- **The home's "Meus números" card reads the whole group's year.** `group-home.tsx:418` makes `MyNumbers` call `useStats` for every player, to show one line and a rank. That is 351 KB raw over 2 requests. A small `myNumbers` answer would do.
- **No pending state anywhere on confirmed-first buttons** that fire and forget (finding 5 is the worst case).
- **`/app` is not rendered on the server** (`ssr: false`), and there is no service worker. Repeat visits fetch the shell again. That is stage E.
- **A photo costs two function calls and an S3 redirect** with a private cache (`files.ts:278`, `:290`). Faces seen for the first time cost one pair each. **Unverified**: the S3 timing.
- **Every write is 13 statements.** The mirror (`store_rows`) and `store_commands` are separate from the change log's CTE (`typed-store.ts:1432-1506`). Folding them in saves 2 to 3 round trips per command. The mirror goes at release N+1.
- **The scoped runner filters on `scope`, which no migration indexes** (`sql-facts.ts:40`, `scoped-load.ts:170-203`). **Unverified**; it matters from step 7.
- **A cold instance runs its first command twice** (`typed-store.ts:1248`, `1329`): no scope is known, then `Again('scope')`. **Unverified**. The scoped runner removes it.
- **`hiredDaysOf` scans every open call with `jsonb_array_elements`** on every snapshot read, 304s included (`subjects.ts:585-599`). **Unverified**: no timing.
- **Every snapshot carries every tombstone** (`subjects.ts:204-209`), and the `subject_heads_by_version` index has not been run (backlog C22.6). **Unverified**.
- **Closing due polls takes the global write lock exclusively**, on the request path (`polls.ts:51-54`). **Unverified**: no timing.
- **The display fonts are not preloaded.** The four faces are 72 KB in all, `swap`, Latin subset. The scoreboard's stencil and teletext type swap in late.
- **Reading `document.cookie`** showed in the pelada-day profile (25 ms, one run). Worth finding who reads it on each render.
- **Already good; don't re-propose:**
  - The first script keeps the data layer out.
  - Messages load per area.
  - Avatars carry `srcset`, `loading="lazy"` and their size.
  - Long lists are virtualized.
  - Links preload on intent, and idle prefetch respects Save-Data.
  - The pelada day asks its queries ahead.
  - Named answers use `ETag`/`304`.
  - The poll pauses on hidden tabs.
  - The API function runs in `gru1`, São Paulo (`build.mjs:87`); the database's region was not checked here.
  - A goal is optimistic and never read back.
  - A command's server time stays 10 to 30 ms even at 100x worlds.
  - Commands scale; reads don't.

## Questions for the owner

1. **Turn on the live socket (AppSync) in production?** It takes the poll from every 1.5 s to every 60 s while connected, and lets Neon sleep. It is a new AWS resource with its own cost.
2. **Should "vou" appear at once, before the server confirms it?** Bruno sees the answer immediately. But if two people take the last place in the same second, one of them sees "confirmed" turn into "waiting list". Today the order is decided before it shows.
3. **Keep one API instance warm on match evenings?** That removes Bruno's cold start (finding 1) at a fixed monthly cost. Or accept it until the poll and `/signals` no longer load the store.
4. **Longer-lived photo addresses?** Faces would load from the CDN without a function call, but an address once shared keeps working longer. That includes minors' faces.
