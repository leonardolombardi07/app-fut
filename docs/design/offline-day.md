# The match day offline (stage E, C22.7)

How the app itself gets onto the device and stays there for a match day. [data-loading.md](data-loading.md) says what is kept on the device and why there is no sync engine. `docs/architecture.md` section 9 carries the outcome; where they differ, architecture.md wins. Built; still open: the proofs on real phones and a deployed build (sections 8 and 11).

Three things make a day work with no connection:

| What | Where it lives |
|---|---|
| The day's rows | The subject store's SQLite file (OPFS), per account (`apps/web/src/lib/data/subjects/`) |
| The taps not yet sent | The outbox (IndexedDB), led by one tab |
| The app: its page, code, texts, fonts and faces | The service worker's caches (`apps/web/worker/sw.ts`, `apps/web/src/lib/offline/`, `apps/web/vite/offline-worker.ts`) |

## 1. Journeys

Ana organizes Thursday's pelada. Bruno plays in it.

- **At home, on Wi-Fi.** Ana opens the app, then Thursday's day. Nothing asks her anything. In the background the phone keeps the app's page and, because she opened a day, that day's screens, sheets, texts and the faces of its players.
- **At the court, no signal.** Ana opens the app from her home screen. The board opens as at home. She makes teams, starts and ends games, records goals. A pill says "3 a enviar"; tapping it lists what waits. Nothing else looks different.
- **The phone restarts at half-time.** Still with no signal, the board, the score and the waiting actions are there.
- **Back in range.** The waiting actions go in the order she made them; the pill counts down and leaves. Goals are appends with ids made on the device, so two phones never refuse each other.
- **A new release came out on Wednesday.** Ana's phone fetched it in the background and set it aside. It takes over the next time she opens the app with a connection, nothing waiting and no match under way: never at the court in the middle of her day, never by reloading a screen she is using.
- **Ana signs out, or leaves the group.** The faces kept for her days go with her rows. The app's own page and code stay: they are the same for everyone.

## 2. What is cached, and when

One worker, `/sw.js`, scope `/app`: the signed-in area only. The landing page, public pages, sign-in and legal pages are never touched by it.

| Set | Holds | Fetched | Removed |
|---|---|---|---|
| **Shell** (per release) | The one page for every address under `/app`; the first script and what it imports; the `/app` layout and what its own files open on demand; the data layer with all it loads; the stylesheet and Latin fonts; icons and manifest; the device store's SQLite worker and WebAssembly | At install, all or nothing | When a later release has taken over |
| **Day** (per release) | The code of every screen under `/app/pelada/$sessionId` and all they load on demand (sheets, side panels, message areas, celebration fonts). Not the map: it is nothing without its tiles | The first time a day is opened under that release; at a new release's install if the one before held a day | With its release |
| **Faces** | The photos of the players of the held days, by photo id and width | When a day is opened, and when its people change | When no held day names them; at sign-out; when another account signs in |
| **Used code** (per release) | Any other hashed file under `/assets/` a screen fetched | As fetched | With its release |

The worker never keeps anything under `/api/` but a photo by id (immutable: a new picture is a new id). Rows and answers belong to the device store, which checks `access`; a copy in a cache would be read under no rule.

It answers a navigation under `/app` with the release's shell from the cache; a hashed file under `/assets/` from the cache, else the network (and keeps it); a photo from the faces if held, else the network. Nothing else.

### Why the shell is one page

`/app` is rendered in the browser only, and its page holds nothing of the person (the share card is told from the address alone, `appCard`). The worker keeps TanStack Start's shell (its `spa` option, written by the build as `/app-shell.html`): only the root route is rendered, and the browser matches the real address, so no screen hydrates against another screen's HTML. Whether someone is signed in is told from the viewer cookie; the first request that reaches the API says whether the session still stands.

## 3. A new release

Taken on the next open, never in the middle of a day with unsent commands. The plain service-worker lifecycle is wrong for this: a waiting worker takes over as soon as no tab is open (Ana closing the app at half-time), and a release that changes what the device keeps (`keptFormat`) reads its subjects whole again, which with no connection empties the day.

So **the worker's code and the release it serves are two things.**

- The worker script updates freely and activates at once: a small loader with no screen code.
- Each release is a set of caches with its own list. The worker records which release is **in use** and which is **set aside**. A new release is downloaded whole into its own caches at install (the shell, and the day's code if the release in use holds a day) and set aside. Release state is changed under a Web Lock every worker of the origin shares, and an activating worker puts its own release back as set aside if its caches are whole and none is (`standBy`), so a release set aside is never lost between two workers.
- **It takes over only at an open**: a navigation into `/app` with no page of the app alive. A reload or a link inside the one open tab is not an open, unless the app itself announced it was leaving (back in front after thirty minutes, or `stale-build.ts`). And only when all hold:
  1. no other tab of the app is open;
  2. nothing waits in the outbox and no held day is live, as the page last told the worker;
  3. the server answers a small probe within 1.5 s (so a changed `keptFormat` can read its subjects again).
  Then that navigation is answered with the new shell: no reload, no prompt. Otherwise the release in use answers and the new one waits.
- **An app never closed is also opened**: back in front after thirty minutes or more, with a release set aside, online and nothing busy, the page reloads into it before the person touches anything.
- The page tells the worker when it is busy every time that changes. A page that dies busy leaves the mark set: the update waits one more open. The mark can delay a release, never lose a tap: the outbox is apart from rows and caches and shared by every release.
- **A screen whose code is neither cached nor on the server** (an old release asking for a file a deploy removed): `stale-build.ts` asks for the new release, waits for it to be set aside, and reloads under the same three conditions. With taps waiting, that screen fails until they are sent; the day's own screens are all cached. Such a screen says it could not load, not that something broke, and files no report while offline (`code-load-failure.ts`).
- An old release keeps talking to a newer API: the contract only adds (`docs/backend.md`, "Version skew"), and a queued command carries its contract version.

Rejected: a "new version, update now" prompt. It asks the person something the app can decide, and toasts are for failures and removals only.

## 4. How the build's list reaches the worker

`apps/web/vite/offline-worker.ts`, a plugin on the browser build only, in `generateBundle`:

- walks the bundle's graph. **Shell** = what the entry imports statically, the `/app` layout with what its own files (`route.tsx`, `-route/`) open on demand, and the non-screen code the first script loads on demand (the data layer) with all it loads. **Day** = all the route files under `routes/app/pelada/$sessionId/` import, statically or on demand, minus the shell. Neither follows an import on demand into another screen or into code that needs the network (the map); following every such import from the layout would reach megabytes of sheets, since a sheet opens a sheet. Each chunk brings its stylesheets and named files; a stylesheet brings its Latin fonts.
- writes `sw.js`: the worker's source (`worker/sw.ts`, one classic script with no imports) with the lists and the release's name (the commit and a hash of the lists) in front.
- fails the build if a list is empty, names a file not in the bundle, or the shell or day passes its size budget, so a stray import that drags the app into either is seen at once. `scripts/offline-worker-check.mjs` checks a build's lists and prints their sizes.

The lists follow the routes: a new screen or sheet of a day is listed with nobody editing one. The worker has no source map and imports nothing, so nothing of the prototype can be in it. Under the Vercel preset `sw.js` and the shell page are static files, and the worker script is fetched past the HTTP cache on every check (`updateViaCache: 'none'`).

## 5. The day held on the device

- **Which days**: a day is held from when it is opened on the device (its read-ahead before kick-off included) until its row says finished (`held-days.ts`). Only a day the server opens to this reader is held, and one it takes away is released: having the day's row (which reaches someone who left, beside their career) is not having the day.
- **What holding means**: the day's subject, its group's core and the reader's own subject are never released by the store, at any start (`hold-days.ts`). The day is read whole when opened and again before kick-off.
- **Against eviction**: the first hold asks the browser to keep the site's storage (`navigator.storage.persist()`); the queue's sheet says when that was refused.
- **Everyone, not only organizers**: a role removes actions, nothing else.
- **A held day blocks a release only while it is live.** A game started offline makes the day live at the tap, as the server will; a start refused on replay is undone, and the day may show scheduled until its rows are read again.
- **The day holder never takes a day down**: it sits in its own error boundary, holds the day from the day's own row, and reads the group's faces apart.

**Kept answers** (`kept-answers.ts`): the last answer of each named query and the first page of each history list, in IndexedDB of their own, under the account signed in and the build's `keptFormat`. The `/app` loader waits for the keeper's code, then puts them back, 300 ms at most; a copy put back is stale and asked again at once, and a failed ask leaves the copy on screen. At most 200 per account, none older than thirty days or larger than 400 KB. Another account's go at start, all go at sign-out.

- **They belong to the account signed in**, not to the viewer a key names (inside a group the key carries the person's Player there, which may not be the account's id).
- **An answer is kept only while the server would still give it.** At an open with a connection, once the account's own subject is there, the keeper asks again (`confirmKept`) for every kept answer about a group where the account's role changed since its last review, every answer about a day or championship of no group, and every answer read from a subject the store has just lost. A refusal removes it; no connection leaves it for the next review. The device never decides alone: a hired outsider rightly keeps answers from a group whose rows he is not sent.

## 6. The queue indicator

- One pill in the shell, where the uploads line is, on every screen: how many actions wait. Nothing shows while nothing waits. Plain register.
- **On the board it sits in the header** (icon and count): the board's lower edge is the goal buttons, pressed precisely with no connection. A screen offers the place (`QueueIndicatorHome`) and the layout draws the indicator there.
- Tapping it opens a sheet: what waits, in order, with when; actions kept more than thirty days unsent (`NotSentActions`), with "send again" and "discard"; and whether the day is kept on this device.
- Screens look the same online and offline. A confirmed write without a connection fails at once ("Sem conexao. Nada foi salvo") and keeps nothing. Starting and ending a pelada's game wait in the outbox; still needing the signal on the board: "Voltar ao jogo" (`reopenMatch`), changing the next game's minutes on the start screen, entering a game afterwards (`recordMatch`) and closing the day.

## 7. Development and the prototype

- **The worker is registered only by a real production build** (`import.meta.env.PROD` and `VITE_PROTOTYPE === '0'`, as literals). The prototype's mock server is itself a service worker at scope `/`; ours on `/app` would take its requests.
- **`pnpm dev` and prototype builds serve a `/sw.js` that retires** (`worker/retire.ts`): it removes our caches, unregisters itself and reloads its pages. A browser that met a real build on the same address is clean one reload later.
- Proofs run the production build on a port of its own against the real API (`pnpm local`'s setup), never the mock, in a real Chrome: the Claude desktop browser pane cannot register a service worker.
- A browser killed within seconds of signing in loses the session cookie; the app, signed out at the next open, rightly lets go of the held days.

## 7b. When the server goes back

A web rollback can put a build that knows nothing of workers on the address (it answers 404 at `/sw.js`). A browser keeps a registered worker whose script answers 404 and goes on serving it, so the worker itself asks, and steps aside.

- **The signal** is the server's answer for the worker's own script, past the HTTP cache (`probe` in `worker/sw.ts`). Only 404 or 410 counts: no answer, a slow one, a 5xx or a redirect change nothing. Nothing is asked of the build rolled back to.
- **When it is asked**: beside every open under `/app` (an open never waits on it), and on a page's word (`look`: connection back, tab back in front, every 5 minutes in front; `register.ts`).
- **What holds the device**: only the outbox (waiting or "not sent"), as a page last counted it, and for at most an hour from the first "not found". A live held day does not: the older build shows it from the server. After the hour the device leaves anyway; queued actions stay in the outbox, unseen by the older build, and are sent when a build that knows the outbox serves again.
- **Leaving** (`leave`): the pages load again from the server, then everything kept for this release goes: files, faces, kept answers and the device store, since the build now served can neither review nor remove them. The registration goes last. **The outbox is never touched.** What stays besides it is the list of held days and the stored standing (`localStorage`): ids and roles, no answers.
- **A server that serves a worker again** before the device left clears the mark; after, the next page registers afresh.
- By the spec Safari and Firefox behave the same; only Chrome was run (section 8).

## 8. What can and cannot be proven here

Proven on this machine in Chrome, on production builds against the real API: the worker and its lists, a release set aside and taken at an open, the held day and its whole board with both servers stopped (reloads, the browser killed, the outbox sent in order when the servers return), a release whose `keptFormat` changed under a held day, kept answers and their review (another account on the device starts with only its own), a second reader's device seeing the goals, and the way back (section 7b). The kept answers' rules are in section 5.

Not yet proven:

- faces (the sample data has no photos);
- the reload into a release after thirty minutes away, and the `stale-build.ts` path, in their own code;
- kept answers: the limits, the wait and first paint on a real phone;
- the way back on Safari, Firefox, a phone, a deployed build, the hour itself, two tabs;
- a deployed Vercel build: the headers its static files get, and the page really served at `/app-shell.html`.

Known and left: a person's own answers (their week, calls, career) are keyed by the viewer, their Player in the group picked, so after picking another group "Voce" needs one open with a connection before it opens without one. A screen of the day never opened with a connection on this device has its code but not its answers, and says it could not load.

Not provable without phones (section 11): iOS Safari and the installed app surviving close and restart, what `persist()` answers, storage after days away; the same on Android Chrome; two phones offline at once, then online; real loss of signal (captive Wi-Fi, a slow connection).

## 9. What the app says of it

1. **Installing on an iPhone.** iOS clears a site's storage after seven days without a visit unless the app is on the home screen. So on an iPhone or iPad outside the home screen (`install.ts`), once a day is kept, the "Neste aparelho" block of the sheet says how to add the app and why. One line where what is kept is read; never a prompt on opening a day.
2. **Mobile data.** A day is downloaded on any connection: a day not kept is the failure this stage prevents, and Safari cannot say what the connection is. Nothing waits for Wi-Fi (sizes: `scripts/offline-worker-check.mjs`).
3. **Saying a day is kept.** The day's header carries a phone mark, "Pelada guardada neste aparelho" once code, faces and rows are on the device, "Guardando a pelada neste aparelho" until then (`kept-day.tsx`); where the header has no room, a line of the "..." menu; someone from outside, with no "...", keeps the mark. It opens the sheet of what the device keeps, which "Voce" also opens. Nothing is said where nothing is kept (a day that is over, a browser or build with no worker). The board carries no mark.

## 11. The proof on two phones

Open. Needs a real build on HTTPS (production, or a preview whose protection is off), an iPhone and an Android phone, each signed in as an organizer of the same group, and a day of that group not finished.

1. **Install.** On each phone open the address, sign in, add the app to the home screen (Safari: Share, "Add to Home Screen"; Chrome: the menu, "Install app"). Open it from the icon and wait half a minute on the group's home.
2. **Hold the day.** On each phone open the day and its board. Wait a minute: the day's code is fetched in the background.
3. **No network.** Airplane mode on both (Wi-Fi off too). Close the app from the app switcher and open it from the icon. Expected: the app's own screens, not the browser's "no connection" page.
4. **A restart.** Still in airplane mode, turn each phone off and on, open the app. Expected: as step 3.
5. **Record offline.** On the iPhone two goals on the board; on the Android phone one goal for the other side and a substitution. Expected: each shows at once, and the pill counts what waits.
6. **Close with actions waiting.** Close the app on both, restart the Android phone, open both, still offline. Expected: goals still on each board, the pill still counting.
7. **Back online, one at a time.** Airplane mode off on the iPhone only. Expected within seconds: its pill goes, nothing refused. Then the Android phone: its pill goes, nothing refused, and each shows the other's goals in order.
8. **A release in the middle.** With a goal waiting offline on one phone, deploy any change to the same address. Bring that phone online and keep using the board. Expected: no reload or change under the finger; the new release is there at the next open from the icon after the pill is gone.
9. **A week away (iPhone, not installed).** In Safari itself, hold a day, then do not open the site for eight days. Expected: the day is no longer kept; the installed app on the same phone still has it.

Send back for each step: the phone, what showed, and a screenshot where it differed from "expected".
