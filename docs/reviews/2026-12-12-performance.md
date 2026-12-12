# Performance: the ten critical problems (C26.1, analysis)

2026-12-12, from `staging` at `0b8b3864`. **Analysis only: nothing is fixed here.** The fixes wait for the coordinator's word, because two branches in flight change the data path:

- **The switch**: data-loading.md "Building order", piece 9, after the live-reads pieces up to 8. Every live read and write moves; `preloadAll`, `warm`, the read barrier and every whole-list hook go.
- **The scoped command runner**: C22.8 step 5. It is built beside `execute`, which does not use it yet. Commands read only their scope from step 7; lists and queries leave the per-instance cache at step 9.

Each finding says whether one of the two already removes it.

People, as in architecture.md:
- **Ana** organizes Quinta.
- **Bruno** plays there.
- **Carlos** is a keeper hired from outside.

All three are on phones on 4G, in Rio.

## How it was measured

**The front end.**
- **Build.** A production build with the real API (`VITE_PROTOTYPE=0 vite build`), served by `node .output/server/index.mjs`.
- **Bytes.** Per route, the route chain's `preloads` and their static-import closure, read from the start manifest, gzip -9. They are sizes, not timings.
- **Browser runs.** In the browser pane, against the real API on this machine (PGlite, the sample data), signed in as Ana's seed profile.
  - Network timings come from the Resource Timing API. Main-thread time comes from the JS Self-Profiling API (1 ms requested), with the `Document-Policy` header added by a small proxy.
  - These are **localhost numbers**: no network latency and no compression.
  - The profile is one run per action on a desktop VM, so only its shares by script are reported.
  - Runs taken while the pane was hidden were thrown away. Chrome holds a hidden page's timers to 1 s, and that had made "vou" look like it took a second.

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
- **Measured.** Statements run one after another, about 50 in all (`dbQueries=50`). Time to the first answer, in process:

| Store | First answer | Of it, CPU |
|---|---|---|
| 1x | 0.4 s | 93 ms |
| 10x history | 0.75 s | |
| 10x worlds | 1.0 s | |
| 100x worlds | 5.2 to 6.2 s | 1.3 to 1.7 s |

  In production, each of the 50 statements also pays a database round trip.
- **Cause.**
  - `apps/api/src/typed-store.ts:537-544` (`loadAll`): one `SELECT` per resource, in a loop, plus every `processed_commands` id, which is never pruned.
  - Every `read()` triggers it. That includes the poll (`http.ts:277`, `:325`), `/signals` (`http.ts:349-353`, which builds the reader before it learns that the vendor is `none`), files and public channels.
- **Fix.**
  - Answer the poll and `/signals` from SQL. `readerFrom` already exists for the subject reads.
  - Check the vendor before building a reader.
  - Load what is left in one `UNION ALL` statement.
  - Prune `processed_commands`.
  - Trade-off: two ways to build a reader live side by side until step 9.
- **In flight.** The scoped runner's step 9 retires the cache for lists and queries only. **The poll, `/signals`, files, poll closing and dry runs are in neither plan**, so they keep paying for this after both branches land.

### 2. About 530 KB of JavaScript (gzip) arrives before the first data request

- **Journey.** Ana opens the WhatsApp link to Quinta's home for the first time on a new phone. Nothing about her group can be asked for until the data layer has downloaded and run.
- **Measured.** Bytes come from the build; times are modelled.

| What loads | gzip | Files |
|---|---|---|
| Every page (root) | 233 KB | 26 |
| The data layer, in `/app`: TanStack DB (`backend`, 109 KB), the whole command contract (`contract`, 42 KB) and `data` (28 KB) | +~300 KB | |
| Group home, whole cold load | 674 KB | 149 |
| Pelada day | 939 KB | 250 |
| Championship game | 862 KB | 226 |

  At 10 Mbps, the 530 KB before the first list is about 0.45 s of download, plus a round trip to find the `/app` chunks. On top come parsing and running them on the phone, not measured here.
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
  - Localhost, page in view: the screen changes 22 to 31 ms after the tap, about 5 ms after the `attendances` re-read ends. The 22 to 31 ms is the command, then that read.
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
- **Measured.** `apps/api/dist/chunks` holds 6.0 MB of `.mjs` and 12 MB of `.map`. Its largest chunks:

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
  - The navigation took 575 ms of main thread on the desktop VM. 43% of it was in the data-layer chunk (`backend`: TanStack DB and the collections), 19% in the root chunk (React and the router).
  - A goal tap on the championship board took 165 ms of main thread. The goal is optimistic, sent at 18 ms and confirmed at 48 ms (localhost).
  - Expect several times more on a phone.
- **Cause.**
  - `routes/app/pelada/$sessionId/-shared/use-session-play.ts:42-54` reads every match and filters in JavaScript.
  - `lib/data/match-log.ts:49-51` copies and filters every event two to three times per tap.
  - `pelada/$sessionId/campo/index.tsx:52` makes the whole board depend on `useSessionDay`, so a goal recomputes the day's numbers and redraws the tree.
  - Live queries are given no `queryKey`, so TanStack DB re-hashes them every render (from the library's code; not profiled).
- **Fix.** Give the board's parts their own slices, and keys to the hot live queries. Trade-off: a key that misses an input serves stale rows.
- **In flight.** The switch shrinks the scans: the store then holds only the day's rows. The re-renders stay.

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
  - Functions and the database are both in São Paulo.
  - A goal is optimistic and never read back.
  - A command's server time stays 10 to 30 ms even at 100x worlds.
  - Commands scale; reads don't.

## Questions for the owner

1. **Turn on the live socket (AppSync) in production?** It takes the poll from every 1.5 s to every 60 s while connected, and lets Neon sleep. It is a new AWS resource with its own cost.
2. **Should "vou" appear at once, before the server confirms it?** Bruno sees the answer immediately. But if two people take the last place in the same second, one of them sees "confirmed" turn into "waiting list". Today the order is decided before it shows.
3. **Keep one API instance warm on match evenings?** That removes Bruno's cold start (finding 1) at a fixed monthly cost. Or accept it until the poll and `/signals` no longer load the store.
4. **Longer-lived photo addresses?** Faces would load from the CDN without a function call, but an address once shared keeps working longer. That includes minors' faces.
