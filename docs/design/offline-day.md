# The match day offline: stage E's plan (C22.7)

Written on 2026-12-12 for stage E of [data-loading.md](data-loading.md) (its sections 6, 8, 11 and 16). That file says what is kept on the device and why there is no sync engine; this one says how the app itself gets onto the device and stays there for a day. `docs/architecture.md` section 9 carries the outcome; where they differ, architecture.md wins.

Three things make a day work with no connection, and each has one owner in the code:

| What | Where it lives | Built by |
|---|---|---|
| The day's rows | The subject store's SQLite file (OPFS), per account | Piece 9 (`apps/web/src/lib/data/subjects/`) |
| The taps not yet sent | The outbox (IndexedDB), led by one tab | Piece 9 |
| The app: its page, code, texts, fonts and faces | A service worker's caches | This stage (`apps/web/src/lib/offline/`, `apps/web/vite/offline-worker.ts`) |

Stage E adds the third, holds the first for as long as a day is not finished, and shows the second to the person.

## 1. Journeys

Ana organizes Thursday's pelada. Bruno plays in it.

- **At home, on Wi-Fi.** Ana opens the app, then Thursday's day. Nothing asks her anything. In the background the phone keeps the app's page and, because she opened a day, that day's screens, sheets, texts and the faces of its players. The day's rows are already on the device (piece 9).
- **At the court, no signal.** Ana opens the app from her home screen. The board opens as it did at home. She makes teams, starts the match, records goals. A pill at the foot of the screen says "3 a enviar"; tapping it lists what waits. Nothing else looks different.
- **She closes the app at half-time and the phone restarts.** She opens it again, still with no signal: the board, the score and the three waiting actions are there.
- **Back in range.** The waiting actions go in the order she made them; the pill counts down and leaves. Bruno's phone shows the goals within a second.
- **Bruno, on his own phone, also offline**, marked himself present and recorded a goal for his team. His actions go when his phone has signal; goals are appends with ids made on the device, so the two phones never refuse each other.
- **A new release came out on Wednesday.** Ana's phone fetched it in the background on Wednesday night and set it aside. It takes over the next time she opens the app with a connection, nothing waiting to be sent and no match under way. It never takes over at the court in the middle of her day, and never by reloading a screen she is using.
- **Ana signs out, or leaves the group.** The faces kept for her days are removed with her rows. The app's own page and code stay: they are the same for everyone and say nothing about her.

## 2. What is cached, and when

One worker, `/sw.js`, registered with scope `/app`: it controls the signed-in area only. The landing page, public pages (`/c`, `/i`, `/p`), sign-in and the legal pages are never touched by it, online or offline.

| Set | Holds | Fetched | Removed |
|---|---|---|---|
| **Shell** (per release) | The app's one page for every address under `/app`; the first script and what it imports; the `/app` layout and what its own files open on demand (its menus and sheets); the data layer with all it loads in turn; the stylesheet and the Latin fonts it names; the icons and the manifest; the device store's SQLite worker and WebAssembly | When the worker installs: all or nothing | When a later release has taken over |
| **Day** (per release) | The code of every screen under `/app/pelada/$sessionId` and everything those screens load on demand: sheets, side panels, message areas, the celebration fonts. Not the map: it is nothing without its tiles | The first time any day is opened under that release; and at a new release's install, if the release before it held a day | With its release |
| **Faces** (not per release) | The photos of the players of the days held on the device (section 5), by photo id and width | When a day is opened, and again when its people change | When no held day names them; at sign-out; when another account signs in |
| **Used code** (per release) | Any other hashed file under `/assets/` a screen fetched | As it is fetched | With its release |

What the worker never keeps: anything under `/api/` other than a photo by id (which is immutable: a new picture is a new id), a named query's answer, a subject, a command. Rows and answers belong to the device store, which checks `access`; a second copy in a cache would be read under no rule at all.

What it answers:

- **A navigation to an address under `/app`**: the shell of the release in use, from the cache, without the network. The page then reads its own address, as it does today (the area is `ssr: false`).
- **A hashed file under `/assets/`**: from the cache; on a miss, from the network, and kept.
- **A photo**: from the faces if held; otherwise the network, untouched.
- **Everything else**: not answered by the worker. The browser does what it does without one.

### Why the shell is one page

`/app` is rendered in the browser only: the server answers every address under it with the document's head and the shell's skeleton, and nothing of the person (the head's share card is told from the address alone, `appCard`). The worker keeps one such page and serves it for every address under `/app`. That page is TanStack Start's own shell (its `spa` option): only the root route is rendered and handed to the browser, which then matches the address it is really at, so no screen is hydrated against another screen's HTML.

**A signed-in shell offline**: there is no such thing. The page holds no session and no data. Whether someone is signed in is told in the browser from the viewer cookie (`/app`'s `beforeLoad`), as today; with the cookie present the app opens on what the device holds, and the first request that reaches the API says whether the session still stands (a session the server no longer knows removes what the device keeps, piece 9).

## 3. A new release

The rule in data-loading.md: taken on the next open, never in the middle of a day with unsent commands. Two facts make the plain service-worker lifecycle wrong for it:

- A waiting worker takes over by itself as soon as no tab is open, which is exactly when Ana closes the app at half-time.
- A release that changes what the device keeps (`keptFormat`) removes the old file at start and reads its subjects whole again. With no connection that empties the day.

So **the worker's code and the release it serves are two things.**

- The worker script updates freely (it activates at once): it is a small loader with no screen code.
- Each release is a set of caches with its own list. The worker records which release is **in use** and which is **set aside**. A new release is downloaded whole into its own caches at install (the shell; and the day's code if the release in use holds a day) and set aside.
- **It takes over only at an open**: a navigation into `/app` with no page of the app alive. A reload or a link inside the one open tab is not an open (the page being left is still there, and the worker cannot tell it from a second tab), unless the app itself asked for it and said it was leaving (back in front after thirty minutes, or `stale-build.ts`). And only when all of these hold:
  1. no other tab of the app is open (one release at a time on a device);
  2. nothing waits in the outbox, and no held day is live, as the page last told the worker;
  3. the server answers a small probe within 1.5 s (so a changed `keptFormat` can read its subjects again).
  Then that navigation is answered with the new shell: no reload, no prompt, nothing to press. Otherwise the release in use answers and the new one waits for the next open.
- **An app that is never closed is also opened**: a phone keeps the installed app alive for days. Coming back to front after thirty minutes or more away counts as an open: if a release is set aside, the device is online and nothing is busy, the page reloads into it before the person has touched anything.
- The page tells the worker when it is busy (waiting commands, a live held day) every time that changes. A page that dies while busy leaves the mark set: the update waits one more open. The mark can delay a release, never lose a tap: the outbox is stored apart from both the rows and the caches and is shared by every release.
- **A screen whose code is neither cached nor on the server any more** (an old release asking for a file a deploy removed): `stale-build.ts` asks the registration to check for the new release, waits for it to be set aside, and reloads; the navigation takes it under the same three conditions. With taps waiting, that one screen fails until they are sent; the day's own screens are all cached and keep working.
- An old release keeps talking to a newer API: the contract only adds (docs/backend.md, "Version skew"), and a queued command is stored with its contract version (data-loading.md section 6).

Not chosen: a "new version, update now" prompt. It asks the person to decide something the app can decide, and toasts are for failures and removals only (`AGENTS.md`).

## 4. How the build's list reaches the worker

The worker must know the exact hashed names of this build's files, and which of them the shell and a day need. Both are known only when the browser's bundle is complete.

- **`apps/web/vite/offline-worker.ts`**, a plugin on the browser's build only, in `generateBundle` (before Nitro copies the output into `.output/public` or `.vercel/output/static`, as `source-maps.ts` does):
  - walks the bundle's graph. **Shell** = everything the entry imports statically; the `/app` layout with what its own files (`route.tsx`, `-route/`) open on demand; and what the first script loads on demand that is no screen (the data layer), with everything that code loads in turn. **Day** = everything the route files under `routes/app/pelada/$sessionId/` import, statically or on demand, minus the shell. Neither follows an import on demand into another screen or into code that needs the network to show anything (the map). A file shared between screens is not the layout's: what it opens on demand is kept when used (measured 2026-12-12: following every import on demand from the layout reaches 3.7 MB of screens' sheets, since a sheet opens a sheet). Each chunk brings its stylesheets and the files it names (workers, WebAssembly); a stylesheet brings its Latin fonts.
  - writes `sw.js`: the worker's source (`apps/web/src/lib/offline/worker.ts`, one file with no imports, so it is a classic script every browser takes) with the lists and the release's name in front. The release's name is the commit and a hash of the lists.
  - fails the build if a list is empty, names a file that is not in the bundle, or the shell or the day passes its size budget (so a stray import that drags the whole app into either is seen at once).
- The lists follow the routes: a new screen under the day's folder, or a new sheet a day's screen loads on demand, is in the next build's list with no one editing anything.
- **The shell page** is written by TanStack Start's prerender step at the end of the build (`/app-shell.html`), from the built server.
- **No source map**: the worker is emitted as it is, with no `sourceMappingURL`; `scripts/prototype-left-out.mjs` reads it like every other script. Nothing of the prototype can be in it: it imports nothing.
- **Under the Vercel preset** `sw.js` and the shell page are static files in `.vercel/output/static`. The worker script is fetched past the HTTP cache on every update check (`updateViaCache: 'none'`).

## 5. The day held on the device

- **Which days**: a day is held from the moment anyone opens it on that device until its row says finished. Opening includes the day's read-ahead before kick-off.
- **What holding means**: the day's subject, its group's core and the reader's own subject are never released (the store lets a subject go 30 s after nothing shows it, and at start for what no screen holds: a held day is held by the app itself at every start). The day is read whole when opened and again before kick-off.
- **Against eviction**: the first time a day is held the app asks the browser to keep the site's storage (`navigator.storage.persist()`); browsers grant it without asking when the app is installed or used often, and the queue's sheet says so when it was refused. Where it is refused, storage can still be cleared by the browser under pressure (and by iOS Safari after seven days without a visit, unless the app is on the home screen): fine for an evening, and the reason waiting actions stay visible until sent.
- **Everyone, not only organizers**: a role removes actions, nothing else.
- **A held day blocks a release from taking over only while it is live.**

## 6. The queue indicator

- One pill in the shell, where the uploads line is, on every screen: how many actions wait to be sent. Nothing shows while nothing waits. Plain register (it is about trust in what was recorded).
- **On the board it sits in the header**, as the icon and the count (its words are its name and tooltip): the board's lower edge is the goal buttons, the very thing pressed with no connection, and at 360 wide the floating pill covered "Gol" of the first team (seen 2026-12-13). A screen offers the place (`QueueIndicatorHome`) and the layout draws the indicator there instead of floating it.
- Tapping it opens a sheet: what waits, in order, with when each was made; the actions kept more than thirty days without being sent (`NotSentActions`), with "send again" and "discard"; and whether the day is kept on this device.
- The board, the scoreboard and every other screen look the same online and offline. A confirmed-first action (money, trust) without a connection fails at once with its clear message, as section 6 of data-loading.md says.

## 7. Development and the prototype

- **The worker is registered only by a real production build** (`import.meta.env.PROD` and `VITE_PROTOTYPE === '0'`, as a literal). The prototype's mock server is itself a service worker at scope `/` (`mockServiceWorker.js`); a worker of ours on `/app` would take the app's requests away from it.
- **`pnpm dev` and prototype builds serve a `/sw.js` that retires**: it removes every cache of ours, unregisters itself and reloads the pages it controlled. A browser that met a real build on the same address (a production build run on `localhost:3000` for a proof, then `pnpm dev` on the same port) checks `/sw.js` on its next navigation, gets the retiring one, and is clean one reload later. Shipping the same file in production removes the worker from every device, but the way back does not depend on it (next section).
- Proofs on this machine run the production build on a port of their own, with the real API (`pnpm local`'s setup), never the mock.

## 7b. When the server goes back

A web rollback puts a build on the address that may know nothing of workers (the build in production before this stage answers 404 at `/sw.js`). A browser keeps a registered worker whose script starts answering 404: the update check fails and nothing else happens (the Service Workers spec's Update removes a registration on a failed fetch only when it never had a worker; seen in Chrome: `update()` rejects with "A bad HTTP response code (404)", and after navigations, 90 seconds and a browser restart the tab still got the kept release's page). So the worker itself asks, and steps aside by itself.

**Journeys.**

- *Ana, the app closed, nothing waiting.* The release is rolled back at 19:00. At 20:00 she opens the app: the kept page answers at once and, beside it, the worker asks the server for its own script. "Not found": the page's first word to the worker makes it leave, and the tab loads again from the server. One extra load, once.
- *Ana at the court with no signal, three goals waiting.* Nothing is learnt without a connection; she goes on with the kept release. At home the app opens on the kept page, the worker learns the server left, and the kept page sends the three goals; the moment the outbox is empty the worker leaves and the tab loads the server's page.
- *Bruno, the scoreboard open all evening.* His tab never navigates. It asks the worker to look when the connection returns, when the tab comes back in front and every 5 minutes in front; the tab loads again by itself within that time.
- *The server cannot take her goals* (the API is down, or refuses). The device stays on the kept release, where they can still be seen and sent, for one hour from the first "not found". Then it leaves anyway: the goals stay in the outbox on the device, unseen by the older build, and are sent when a build that knows the outbox serves again.
- *A server in trouble is not a server that left.* No answer, a slow one, a 5xx or a redirect change nothing: only 404 or 410 for the script counts. Over HTTPS only the origin can say it.

**Rules.**

- **The signal** is the server's answer for the worker's own script, asked past the HTTP cache (`probe` in `worker/sw.ts`). Nothing is asked of the build rolled back to, and no header or file must be kept.
- **When it is asked**: beside every open under `/app` (never before the answer: an open does not wait on the network), and when a page says so (`look`: connection back, tab back in front, every 5 minutes in front; `register.ts`, outside the registration's own chain).
- **What holds the device**: only the outbox (waiting or "not sent"), as a page last counted it, and for at most an hour. A live held day does not: the older build shows it from the server.
- **Leaving** (`leave`): the pages load again from the server, then everything kept for this release's pages goes: the app's files, the faces, the kept answers and the device store, since the build now served can neither review them nor remove them at a sign-out. The registration goes last (a worker with no registration and no page is ended by the browser before it finishes). **The outbox is never touched.** What stays besides it is the list of held days and the stored standing (`localStorage`, which a worker cannot reach): ids and roles, no answers.
- **A server that serves a worker again** before the device left clears the mark; after it left, the next page registers afresh.
- By the spec this is the same in Safari and Firefox (the registration survives a 404, the worker and its `fetch` of its own script behave alike); only Chrome was run.

## 8. What can and cannot be proven here

Proven on this machine on 2026-12-12, on a production build (`VITE_PROTOTYPE=0`, Node preset, port 3410) against the real API on pglite (port 3411), in a Chrome with a profile of its own driven over its debugging port:

- the lists and their sizes (section 10), every file they name present in the output (`scripts/offline-worker-check.mjs`), and nothing of the prototype and no source map named in the output, the worker included (`scripts/prototype-left-out.mjs`);
- the worker registers on `/app`, takes the page, and keeps the shell at install (139 entries);
- opening a day marks it held for the account and keeps the day's code (710 entries, the worker's status says `dayKept`);
- with both servers stopped, a reload on the day's address, on another screen of the day and on a screen outside it is answered from the cache: the page, 243 scripts, the stylesheet and the fonts, and the app runs to its own "could not load" screen, because the lists it still reads are not on the device (see "Depends on piece 9").

- a second release (the next commit's build) on the same address: fetched whole into its own cache and set aside at the first open, the release in use still answering through two more navigations inside the tab; taken at the next fresh open, the day's code already kept in it, the old cache removed;
- the retiring worker served on the same address: one navigation later the page comes from the server, the registration and every cache are gone;
- a prototype build writes the retiring worker as `/sw.js`;
- the Vercel preset's output holds `app-shell.html` and `sw.js` as static files, routed by the filesystem before any function, and passes both scripts.

- the rule inside one tab, with a release set aside (a stand-in: the same build under another release name): a plain reload keeps the release in use; marked busy, a reload the page announced (`leaving`) is refused; a page that loads reports itself not busy; then an announced reload is answered by the new release;
- the held day's rows: after a reload the store asks the server about `day:<session>`, `core:<group>` and `me:<account>` with the version it kept (`since`), not whole; the same after 45 seconds open with both servers stopped (past the 30 seconds after which the store lets an unheld subject go), and again once they are back;
- the pill and its sheet at 360, 768, 1280 and 1920, with two actions put in the outbox by hand and commands kept from reaching the server: "2 ações a enviar", bottom left over the actions on a phone and bottom right from 768 up; the sheet lists them in order with their times and says the day is kept and that this browser may clear it. Let through, the outbox sent both at once and the pill went.
- the kept page against the server's answer for a day's address: they differ only in the link preview's title and picture and in the shape of the waiting skeleton.

Proven on 2026-12-13, after piece 9's block A (the day's live rows read from subjects, its optimistic commands through the outbox), on the build of the merge:

- a game started on the board marks the held day live and the page busy;
- with both servers stopped, a goal, naming its scorer and a goal for the other side each show at once (1-1, the two lines in the match's list), and the pill counts them: "3 ações a enviar";
- the browser killed and started again, still with no server: the three actions are in the outbox in the order they were made (`recordGoal`, `amendEvent`, `recordGoal`). The board itself does not open, see below;
- the servers back and the app opened: the outbox is empty, the pill is gone, the board shows both goals and the server holds them in that order.

The last answers of named queries, kept on the device (`apps/web/src/lib/offline/kept-answers.ts`, on piece 9's seam: `onNamedAnswer`, `seedNamedAnswer`, `seedHistoryPage`, `onSubjectLost`). The last answer of each named query and the first page of each history list go into an IndexedDB database of their own (`kept-answers`), under the account that asked; the `/app` layout's loader puts them back before a screen asks, waiting 300 ms at most, and a copy put back is stale, so it is asked again at once. The client drops an answer no screen watched for five minutes, a copy included, so the keeper holds the account's rows in memory and offers them again each time the layout loads (a navigation does it); one already there is left alone. A keeper that fails to load never fails the page. At most 200 answers per account, none older than thirty days, none larger than 400 KB. Another account's go at start, all go on the way to `/sair`, and an answer read from a subject the reader lost goes with it. Proven on 2026-12-13 on the build of the merge with the seam:

- opening the board keeps nine answers (`myGroups`, `groupForm`, `groupBonds`, `groupStats`, `groupMoney` and more), each with its tag where the server gave one;
- on a reload the first asks come back `304` (`groupForm`, `groupBonds`): the copy was put back with its tag before the screen asked;
- the sign-out link empties the database;
- **a failed ask leaves the copy on screen**: with every named query failing and the rest of the API up, the group home reloads whole (the days' levels, "Melhores da pelada"), the same with the CPU six times slower, so the 300 ms wait held there. The control, with nothing kept, ends in "Algo quebrou aqui";
- a paged named query (`groupFacts`) is kept and put back whole, untagged, as the seam hands it.

Not proven: a lost subject dropping its answers (no membership was removed; its key is the same text as a tag's reads, `core:<group>`), the limits, a second account on the same device, the copy offered again after the client dropped it, the wait on a real phone, first paint before and after the wait, and a kept answer on a screen with no connection at all (no screen opens offline yet).

**The day with no connection, proven on 2026-12-13** on the build of `e2b6d4e5` (piece 9's block B and its two fixes after it: the board's "Jogo" step off the old lists, the seam handing over a narrowed history read whole, which the keeper keeps as its third kind). Each screen opened once with a connection, then both servers stopped:

- a reload opens every screen of the day: the overview, Partidas, Times, Jogadores, Resenha, Caixa, Mídia, the scoreboard, and the board through "Quem veio", "Times" and "Jogo";
- on a game started before the connection went, after a reload with none: a goal, its scorer and a goal for the other side show at once (1-1) and the pill counts "3 ações a enviar";
- the browser killed and opened again, still with no server: the board opens live at 1-1 with both lines and the three actions waiting, in order;
- the servers back, the page left open and not reloaded: within 45 seconds the outbox is empty, the pill is gone and the server holds 1-1 (the outbox tries again at most every 30 seconds; a look at 25 seconds was too early).

**After piece 9's switch (the old layer gone, the kept format changed), proven on 2026-12-13** on real builds over the local API (PGlite), in a headless Chrome:

- **a device that held a live day under the old format** (the build of `e2b6d4e5`, file `subjects-v1-k1-1oqth9s-…`), the new build deployed: at its next open the new release is fetched and set aside, the old one keeps answering, online and with both servers stopped (browser killed and reopened: the board opens live at 1-1 from the old file). It is not taken while the day is live. Once the day was finished, the next open with a connection took the new release: the old cache and the old file were removed, a file of the new format made (`…-k1-8cosch-…`) and the day read whole and shown. With no connection the probe fails, so a release whose format differs never takes over where it could not read again;
- **online, on the switch's build, a fresh database and a clean device**: sign-in, the group's home, Peladas, Campeonatos, Caixa, Jogadores (and its tabs), Sobre, Habilidades, Comparar, Você, Descobrir, three championships, a player, and every screen of the day open with no error in the console but one, fixed here (below); teams made and a game started on the board;
- **with both servers stopped**, on the build of `9161d79b`: every screen of the day reloads (the overview, the board, Partidas, Times, Jogadores, Resenha, Caixa, Mídia, the scoreboard, Goleiro) and the group's home; a goal, its scorer and a goal for the other side show at once (1-1), three actions waiting (`recordGoal`, `amendEvent`, `recordGoal`); the browser killed and reopened: the same; the servers back and the page left alone: within 50 seconds the outbox is empty, the pill gone, and the day read whole from the server holds both goals and the scorer.

**Found by this run and fixed** (neither came from the switch):

- the page the worker serves is drawn for `/app`, and a day or a championship drew its own skeleton over it at hydration: React error 418 in the console on every such open (the screen still came up). The first skeleton now hydrates as the document holds it (`data-skeleton-for`), then becomes the address's own;
- the pill over the goal button on a phone (section 6).

**On everything there is (piece 9 at `6e456cc8`, `claude/w26-candidate-next` at `dd9879a5`), 2026-12-13**, the same way, on a fresh database and clean devices, last on the final build of `97fab954`:

- **a day held but not yet live when the kept format changes** (a stand-in build of the same tree with an older `keptRevision`, then the real one deployed over it): the new release is set aside at the first open; with both servers stopped the old release opens the board and Times from the old file; at the next open with a connection the new release takes over, the old file goes, a file of the new format is made and the day read whole; with the servers stopped again the board, the overview and Times open on the new release;
- **the member's whole pass**: the group's screens and every screen of the day online with a clean console; teams and a game; then with both servers stopped every screen of the day and the group's home reload, a goal, its scorer and a goal for the other side wait as three actions, survive the browser killed, and within 50 seconds of the servers' return the outbox is empty and the server holds both goals and the scorer;
- **a second reader sees them**: the hired outsider's device, opened after, shows 1-1.

**Found by this run and fixed here:**

- **a release set aside could be lost, and the device then never took it.** While a new worker installs, the one before it is still the active one and still hears the page; both rewrote the state, each in its own order, so the old one's write could land on the line that set the new release aside, and the new release's cache was tidied away at activation. The state is now changed under a lock every worker of the origin shares (Web Locks), and a worker that activates puts its own release back in its place if it is kept whole and has none (`standBy`). Seen failing on the build before the fix (nothing set aside after three opens), and passing after it;
- **the keeper of kept answers listens before any screen can ask**: the layout's loader waits for its code (the data layer every screen needs) and only bounds the read of the device. Before, a slow import could let the first screen's answers land unkept. The group's home once failed to open with no connection for want of its kept `groupFacts`; that did not recur after this change, but it was not reproduced before it either, so its cause is not proven;
- **a screen whose code is not on the device says it could not load**, not that something broke, and files no report while there is no connection (`code-load-failure.ts`): a screen that is neither the shell's nor the held day's, never opened on this release, has no code here;
- **the day holder never takes a day down**: it sits in its own error boundary, holds the day from the day's own row, and reads the group's faces apart, keeping the faces already held until they are read again.

**Under which format**: the answers on the device are kept under the build's kept format (`keptFormat`, which also names the device store's file); under another none is put back, as no row is.

**Whose kept answers they are, and for how long (found and settled by the same run; last seen on the final build of `97fab954`, piece 9 at `6e456cc8`, `claude/w26-candidate-next` at `c59e4818`):**

- **Kept answers belong to the account signed in, not to the viewer their key names.** Inside a group an answer's key carries the person's Player there. The keeper kept only keys naming the account's own id, so for anyone whose Player in a group is not that id (a second group, a player hired from outside) nothing asked on that group's screens was kept, and they could not open with no connection. Seen as Renan, hired for Thursday's game: his day said "Não deu para carregar" with both servers stopped. Now, after one open of his day with a connection, the overview, Partidas, Times, Jogadores, Resenha and the scoreboard reopen with both servers stopped (Goleiro, never opened, has nothing kept, and says it could not load). The store's part was piece 9's: the device remembers that the group's core is not his, so the screens do not wait for it.
- **An answer is kept for as long as the server would still give it to this reader** (`review` in `kept-answers.ts`). Caio is removed from Quinta while his phone is away; the phone may have let Quinta's rows go long before, so no loss is ever heard. At his next open with a connection, once the account's own subject is on the device, the keeper asks the server again (`confirmKept`, piece 9's seam) for every kept answer about a group where his role is not what it was when last reviewed, for every answer about a day or a championship that names no group, and for every answer read from a subject the store has just lost. A refusal removes the answer from the device and from the screen; an answer keeps it; no connection leaves it for the next review. The standing last reviewed under is kept per account and leaves at sign-out. The device never decides by itself: Renan rightly keeps answers read from a group whose rows he is not sent, so "the subject is missing" cannot be the test, and a lost subject now asks instead of dropping.
- **Only a day the server opens to this reader is held, and a held day it takes away is released** (`keep-day.tsx`, `hold-days.ts`): its faces go and, if it was live, it no longer keeps a new release waiting. Having the day's row is not having the day: the row reaches someone who left the group beside their own career, and that alone once held the day again, live, on a removed member's phone.
- **A review the server cannot be reached for waits**: it is tried again when the layout next loads or the connection returns, not on every change of the store, and not within 30 seconds. Another account's stored standing goes at the start of this one, as its answers do.

Seen on the real API, by what the device holds (the kept rows, the held list, the worker's state), not by the screen:

- Caio, a member, opens Quinta's home, caixa, list of days and a day: 15 answers about Quinta and a held day. His browser is closed; Léo removes him; Caio opens "Você" and nothing of Quinta: the answers about Quinta are gone (his own career stays, which the server still answers), the day is no longer held, the worker holds no day.
- The same with nothing holding the group (home and caixa only, 45 seconds for the rows to be let go), reopened on a screen that never asks for the group: the group's core was not asked once, the keeper asked each kept answer again, the server refused Quinta's (404) and they were gone; his calls and his list of groups, which it answered, stayed. While still a member, the same reopen left all of them in place.
- The same with a held live day (the worker busy): after the removal the day is released and the worker is neither busy nor holding a day; and when he then opens the day itself it says "Não achamos isso aqui" and is not held again.
- Renan, hired and not a member: after one open of his day his answers and held day are there; they are still there after an open elsewhere with a connection (the review ran: the server answered each) and with both servers stopped.
- Léo's 39 kept answers are the same before and after the whole day. What the review asks of a member at a start with a connection is only what names no group (his calls' days, contacts, the players free to play): about nine requests on the board's reopen, none about his own groups.
- With both servers stopped, twenty seconds on a day asked 13 named answers as Léo and 7 as Renan: one round, not one per change.
- Sign-out leaves no kept answer, no held day and no stored standing. Another account signing in on the same device without the first signing out (its session gone) starts with only its own.
- Renan after every screen of his day was opened once: all seven reopen with both servers stopped, and so does the group's face.

Known and left: an answer's key names the viewer, who is the person's Player in the group picked, so a person's own answers (their week, their calls, their career) are asked again under another key after they pick another group. "Você" then needs one open with a connection under that group before it opens without one; seen once as Renan after his visit to the group that hired him (the cause read from the two keys kept for the same answer, not isolated).

**The way back** (2026-12-13, Chrome, the real API on PGlite, production's real build `73e808bf` and this stage's on one address, a device holding a live day):

- No server, and a server answering 503 to everything: nothing changes, the day opens from the device.
- Rolled back with two goals waiting and the API out of reach: two opens stay on the kept release with the goals in the outbox. With the first sighting made 61 minutes old (the stored time edited, not waited for), the next open is production's page: no registration, no cache, no kept answers, no store file; both goals still in the outbox.
- Rolled forward: the worker registers afresh, the two goals are sent (the server holds them).
- Rolled back with one goal waiting and the API in reach: 3 seconds after the open the goal is sent, at 6 seconds the tab is on production's page with nothing kept, the outbox empty and the goal on the server.
- A tab left open with nothing waiting, the server rolled back under it: on the page's word (the connection's return; the same word the 5 minute timer gives) it is on production's page within 12 seconds.
- Production's page was judged by its script's name: against this stage's API it cannot load its lists, as the release rehearsal found.
- Not run: Safari, Firefox, a real phone, a deployed Vercel build (production's answer at `/sw.js` was read: 404 for GET and HEAD), the hour itself, two tabs.

A proof's trap worth knowing: a browser killed within seconds of signing in loses the session cookie, and the app, signed out at the next open, rightly lets go of the held days.


**What a day cannot do with no connection, by the rule of what is optimistic (architecture.md, section 9), not by a fault:** every confirmed write answers "Sem conexão. Nada foi salvo; tente de novo." and keeps nothing. Starting and ending a pelada's game are no longer among them (C27.11, the owner 2026-12-13): Ana, with no signal at the court, ends the game that is on, starts the next, records its goals and ends it, and all of it waits in the outbox in the order she tapped it. What still needs the signal on the board: putting an ended game back in play ("Voltar ao jogo", `reopenMatch`), changing the minutes of the next game on the start screen (the rules are written before the start, confirmed: with no connection the start stops there and says so; start without changing them), entering a game afterwards (`recordMatch`) and closing the day.

**What a game started offline does to the held day and the busy mark** (C27.11): a start from a day still scheduled makes it live at the tap, in the layer, as the server will (`sessionMatchStarted`); the day is held as before, from its opening until its row says finished, and the outbox not being empty already keeps a new release waiting. A start refused on replay is undone with what was logged in it, so the day may show scheduled again until the held rows are read again; nothing of that touches what is held.

Built and not yet proven here:

- a screen of the day never opened with a connection on this device: its code is kept, its named answers are not, so it says "Não deu para carregar" (seen for the day's tabs before their first visit);

- a second device seeing the goals arrive (one browser here);

- faces (the sample data has no photos);
- the app reloading itself into a release after thirty minutes away, and the `stale-build.ts` path, in their own code (the worker's answer to them is the announced reload above);
- `pnpm dev` itself on a port a real build used (the middleware serves the same retiring script);
- a deployed Vercel build: the headers its static files get, and the page really served at `/app-shell.html`.

Seen and left as it is: on a phone the pill sits where the uploads line already sat, over the bottom-left of the content above the actions; with both showing they stack. The proof screens under `/dev` are not in a real build, so the store was read through its requests.

The Claude desktop app's browser pane cannot register a service worker ("An unknown error occurred when fetching the script", for any script): a proof needs a real Chrome.

Not provable without phones, and written as steps for the owner:

- iOS Safari and the installed app: that the worker and its caches survive the app being closed and the phone restarted; what `persist()` answers; storage after days away;
- Android Chrome: the same, and a restart with waiting actions;
- two phones offline at once, then online: order, no refusal between appends, the second phone seeing the first's goals;
- real loss of signal (not a stopped server): `navigator.onLine`, captive Wi-Fi, a connection that answers slowly.

**Depends on piece 9.** Until the day's screens read the subject store and write through the outbox (piece 9, step 3), "with the network off, a reload on the board opens the board" cannot be true in the real app: the shell and the code arrive, and the old lists then fail to load. This stage does not cache lists to pretend otherwise.

## 9. What the app says of it (decided by the owner 2026-12-13, C27.12)

The three choices this stage left to the owner, as he took them.

1. **Installing the app on an iPhone.** iOS clears a site's storage after seven days without a visit unless the app is on the home screen. Bruno opens the app in Safari once a month: his held day may be gone the next time, and so may actions that waited more than a week. So on an iPhone or iPad outside the home screen (`lib/offline/install.ts`), once a day is kept, the "Neste aparelho" block of the sheet says how to add the app to the home screen and why. One line, where what is kept is read; never a prompt on opening a day.
2. **Mobile data.** A day is downloaded on any connection: a day that is not kept is the failure this stage exists to prevent, and Safari cannot say what the connection is. Nothing asks and nothing waits for Wi-Fi (the sizes are in section 10).
3. **Saying a day is kept.** Before leaving home Ana wants to know the court's bad signal will not matter. The day's header carries a phone mark named "Pelada guardada neste aparelho" once the screens' code, the faces and the rows are all on the device, and "Guardando a pelada neste aparelho" until then (`-shared/queue/kept-day.tsx`). Where the header has no room it is a line of the "..." menu; someone from outside, who has no "...", keeps the mark in sight. It opens the sheet of what the device keeps, which "Você" also opens ("Neste aparelho") whatever screen the day was kept from. Nothing is said where nothing is kept: a day that is over, a browser or a build with no worker. The board has no such header and carries no mark.

Seen on the real build in Chrome (2026-12-13): the mark at 768, 1280 and 1920, the "..." line at 360, the sheet as a bottom sheet at 360 and a side sheet from 768, the "Você" button at the four widths, and the install line with an iPhone's user agent (not on an iPhone).

## 10. Measurements

Build of 2026-12-12 (`scripts/offline-worker-check.mjs` prints them for any build):

| | Files | Bytes | Compressed (gzip) | Fetched |
| --- | --- | --- | --- | --- |
| The page | 1 | 14 KB | 3 KB | at install |
| Shell | 137 | 3553 KB | 1339 KB | at install, in the background, two seconds after the app is on screen |
| Day | 570 | 3893 KB | 1371 KB | the first time a day is opened; again only for the files a new release changed |

Of the shell, SQLite's WebAssembly is 1130 KB. Of the day's files, 259 are the flags of the phone field's countries (175 KB in all). A file whose name did not change between two releases is copied from the cache of the one before, not fetched again.

## 11. The proof on two phones

Needs this branch on staging (a preview is a real build on HTTPS, which a service worker requires), an iPhone and an Android phone, each signed in as an organizer of the same group, and a day of that group that is not finished. Steps 5 to 8 need piece 9's switch of the day's screens; until then they end at the app's "could not load" screen, which is itself the proof that the app, not the browser, answered.

1. **Install.** On each phone open the staging address, sign in, and add the app to the home screen (Safari: Share, "Add to Home Screen"; Chrome: the menu, "Install app"). Open it from the icon and wait half a minute on the group's home.
2. **Hold the day.** On each phone open the day and its board. Open the pill's sheet if the pill shows, or wait a minute: the day's code is fetched in the background.
3. **The app with no network.** Airplane mode on both phones (Wi-Fi off too). Close the app from the app switcher and open it from the icon. Expected: the app opens on its own screens, not the browser's "no connection" page. Note what each phone shows.
4. **A restart.** Still in airplane mode, turn each phone off and on, open the app from the icon. Expected: as step 3.
5. **Record offline.** On the iPhone record two goals on the board; on the Android phone one goal for the other side and a substitution. Expected: each appears at once on its own phone, and the pill says how many actions wait.
6. **Close with actions waiting.** Close the app on both phones, restart the Android phone, open both again, still offline. Expected: the goals are still on each board and the pill still counts them.
7. **Back online, one at a time.** Turn airplane mode off on the iPhone only. Expected within a few seconds: its pill goes, nothing is refused. Then the Android phone. Expected: its pill goes, nothing is refused, and each phone shows the other's goals, in the order they were made.
8. **A release in the middle.** With a goal waiting offline on one phone, merge any change to staging and wait for its preview. Bring that phone online and keep using the board. Expected: the board does not reload or change under the finger; the new release is there the next time the app is opened from the icon after the pill is gone.
9. **A week away (iPhone, not installed).** In Safari itself, not the installed app, hold a day, then do not open the site for eight days. Expected: the day is no longer kept (Safari clears it); the installed app on the same phone still has it. This is the first of the owner's choices in section 9.

What to send back for each step: the phone, what showed, and a screenshot where it differed from "expected".
