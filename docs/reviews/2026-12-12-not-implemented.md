# What is not implemented (C26.3)

2026-12-12, from `staging` at `59f29c8`. Analysis only: no code changed, nothing run. Each gap below was read in the code; the file named is where it shows. A gap that an open row of `docs/backlog.csv` already covers is only pointed at.

The people: **Ana** organizes the Quinta group. **Bruno** is a member, **Fabio** a guest Ana added, **Hugo** a guest who owes money. **Wesley** is a goalkeeper hired from outside. **Carla** runs a championship. **Marta** manages a venue. **Leo** is someone who was never invited. **The owner** operates the product.

## 1. The gaps

### Money and trust

- Ana moves Quinta into the app with R$ 800 already in the pot: there is no opening balance, so the caixa starts at zero and every total is wrong until she invents a fake payment (`packages/domain/src/ledger.ts`; no entry kind for it).
- Bruno owes R$ 40 and opens the caixa: he finds no Pix key, no "copia e cola", no QR; he asks in WhatsApp, pays, then comes back to tap "Paguei" (`LedgerSettings` in `packages/domain/src/ledger.ts:509` holds only `recording` and `visibility`).
- Ana presses "Lembrar todos": the label changes to "Lembretes enviados" and nothing is sent; in production the button is hidden (`apps/web/src/routes/app/-shared/ledger/balances.tsx:239`).
- Ana wants the monthly fee charged on the 5th: `chargeMonthly` and `chargeDropIns` run only when she presses a button; nothing is scheduled (`apps/web/src/routes/app/grupo/$groupId/caixa/index.tsx:491`).
- Ana pays the court to the club's owner, who is not in the group: an expense is paid by the pot or by a player of the group, never to a named outsider; no recurring expense, no comments on an entry (`packages/domain/src/ledger.ts:31`).
- Ana accepts Wesley for R$ 60: nothing enters the caixa, she records the fee by hand, and Wesley's page shows reputation but no earnings, in this group or across groups (`apps/web/src/routes/app/goleiro/index.tsx`; `hire.payout.description` says the group pays outside the app).
- Money moving through the app (a provider, splits, refunds, the per-Pix fee): absent, by decision; `registerPayment` by the payer is refused as `simulated` (`packages/mocks/src/backend.ts:4267`).
- Bruno taps "verify identity": refused as `simulated`, hidden in production; there is no phone code either, and "Conta confirmada" only means he signed in (`packages/mocks/src/backend.ts:4722`, `packages/domain/src/stats.ts:743`).
- Ana wants to keep a troublemaker out for good, or Bruno wants to report someone from another group: no ban, block or report exists anywhere (no command in `packages/domain/src/contract.ts`).
- Fabio cancels two hours before every game: reliability counts only who did not show; late dropouts are not tracked (`packages/domain/src/stats.ts:719`).
- Ana sees one reviewer hammering a player: she is shown the outlier but cannot set that reviewer's reviews aside; no cooldown, no weighting (`packages/domain/src/review.ts`).
- A 15-year-old signs up: age is ignored (`isMinorOn` answers false, `packages/domain/src/minor.ts:19`), no guardian link, no consent. Decided (C24.2); waits for the legal consultation.
- Bruno asks for his data or to be erased: no command, endpoint or screen; `/privacidade` says to write an email and it is done by hand; deleting the account and changing its email are switched off (`apps/api/src/auth.ts:368`).

### The match day

- Ana has two courts on Saturday: a second match is refused while one is live ("A match is already being played", `packages/mocks/src/backend.ts:3599`). See C26.4, which reviews the court model.
- Ana enters three matches afterwards in the wrong order: nothing reorders them.
- Ana pastes the WhatsApp list to make the roster or the day's list: nothing reads it; people are added one at a time (`apps/web/src/routes/app/-shared/add-person-sheet.tsx`; the only "Cole a lista aqui" is a catalog demo, `routes/catalog/-index/registry.tsx:1387`).
- Ana dictates "Azul venceu 2 a 1": no voice, no assistant in the app (agents reach it only from outside, through `/api/mcp`).
- Ana logs a missed chance: saves, woodwork and missed penalties count; a chance and the other moments feed no number (`packages/domain/src/stats.ts:354`).
- Bruno scores a hat-trick: no achievement of any kind.
- Ana loses signal at the court: three tries in 20 seconds, then "Sem conexao. Nada foi salvo" (`apps/web/src/lib/data/send.ts:20`). Covered by C22.7 (open).
- Bruno wants the sunlight theme on the caixa screen: Court and Court Night are a toggle on the pelada's Campo screen only; the profile offers light and dark (`apps/web/src/lib/theme.ts:4`).

### Championships

- Carla's teams want to sign up and pay the entry fee: only the organizer adds players and teams; `entryFee` is shown on Descobrir and nothing charges it (`packages/domain/src/competition.ts:480`, absent from the commands).
- Carla starts a game that had no date: it stays undated in the lists and the schedule (`startMatch`, `packages/mocks/src/backend.ts:4046`).
- An agent (or any API caller) creates a championship with no group: it exists and nobody can ever operate a game of it ("This competition has no organizer", `packages/mocks/src/backend.ts:502`). The web app never creates one.
- Carla wants the final on the bar's TV, a result image to post, and a vote for the best of that game: a pelada has `/placar`, a share image and day polls; a championship game has none of the three (`apps/web/src/lib/screens.ts:324`; no `placar` under `campeonatos`).
- Carla records the second leg: the quick result uses the aggregate to know the game is level but does not show it (`campeonatos/$competitionId/jogos/$matchId/-index/kick-off.tsx:178`).
- Carla draws the groups in front of everyone: a stage can be seeded by draw with a re-draw button; no pots, no draw on screen (`campeonatos/-shared/stage-builder.tsx:888`).
- The referee wants his own games and his pay: a referee is a name on a game; no role, no view, no money per referee (`packages/domain/src/competition.ts:401`).
- A player suspended in the last game of the season: the suspension dies with the championship (`packages/domain/src/discipline.ts:117`).

### Players and people

- Bruno wants to leave Quinta: no command lets a member leave; only an organizer removes him (`packages/mocks/src/backend.ts:2430`).
- Ana removed Hugo by mistake: `restoreMember` exists and no screen calls it; there is no list of removed members.
- Fabio has two Players in Quinta, or Ana wants to hand a guest his profile with what Quinta recorded: `linkPlayer`, `unlinkPlayer` and `mergePlayers` have wrappers and no screen; the log of links is not built (`apps/web/src/lib/data/commands.ts:1258`; `docs/design/notes/w25-link-players.md`, whose four questions wait for the owner).
- Ana adds a player who plays in her other group: the sheet copies only from a member of this group; `addPlayers` with `from` another group has no screen (same note).
- Bruno wants his goal video on his profile, or to react to a photo: media belongs to a pelada or a championship only; no comments, reactions, outside links or trimming (`packages/domain/src/media.ts:107`).
- Ana's ratings disagree with who actually wins: the app shows who wins together and suggests no correction (`routes/app/-shared/stats/leaderboards.tsx:337`).
- Five commands are dead names kept for the previous release (`addExistingPlayer`, `setPlayerCode`, `updateMember`, `updatePlayerDetails`, `setSessionTimes`): they leave with C24.16.

### Venues and bookings

- Marta wants to take over her club's page: nothing creates a club or a claim; managers exist only where the seed put them (`addClubManager` needs an existing manager, `packages/mocks/src/backend.ts:2883`).
- Ana books a court: hidden and refused in production (`apps/web/src/lib/unfinished.ts:24`, `OPEN_BOOKINGS` in `apps/api/src/store.ts:968`); even in the prototype a booking cannot be moved or paid, and its price does not become the pelada's court cost.
- A venue in Manaus: `Venue.timeZone` is read by the agenda and prices, and no command sets it (`packages/domain/src/venue.ts:184`).
- Ana looks for a court near her: no distance, no "near me", no picking from Google Maps; the geocoder is the browser calling OpenStreetMap's public Nominatim directly (`apps/web/src/lib/geocode.ts:13`).
- Marta wants to publish an open pelada of the venue: a session needs a group (`contract.ts`, `createSession`).

### Discovery and public pages

- Leo opens a pelada link from WhatsApp without an account: he is sent to sign in, and in production cannot sign up without a claim link. The spec's "no signup wall" is not true today. Tracked: C21.15 (blocked on publishing the Google client).
- Ana looks for players in Tijuca: the feed filters by kind and role only; no city, region or distance (`packages/domain/src/queries.ts:1431`).
- Ana wants a friendly against another group: nothing offers or finds an opponent (no call kind for it, `contract.ts:1680`).
- Bruno shares the pelada link: the preview is a title and the site's generic image; only a championship has its own preview. No public page for a group, a venue or a player; no `sitemap.xml` or `robots.txt` (`apps/web/src/routes/p/$address/index.tsx:40`, `apps/web/src/lib/head.ts:130`).
- Quinta wants one address for its weekly pelada: each day needs its own (`setSessionAddress`).
- Leo lands on `/`: "Abrir meu grupo" leads to a sign-in that refuses him; no waitlist, nothing to leave (`apps/web/src/routes/index.tsx`).

### Notifications and messaging

- Bruno is promoted from the waiting list at 17h: nothing tells him, in the app or outside it. Notices exist for a championship's log only (`packages/domain/src/competition-log.ts:120`); groups and peladas have none.
- No push, email (other than the sign-in link), WhatsApp or SMS; no intent or router in the domain; the profile's three switches are local state and hidden in production (`apps/web/src/routes/app/perfil/index.tsx:187`).
- The members of a group cannot talk in the app: no chat or comments ("Resenha" is the recap). Probably right as it is; listed for completeness.

### Accounts and sign-in

- Google only in production; the email link is built and waits for a sending domain (`apps/api/src/email.ts:33`); no phone sign-in.
- Bruno changes his email address, or wants his account gone: both switched off (`apps/api/src/auth.ts:368`); the operator rebinds by hand.
- Portuguese only; no second locale (fine for the launch).

### Admin and operations

- The owner lets someone in, reads who did what, or counts groups: command line only (`apps/api/scripts/backend.mjs`), and `FOUNDERS` is a Vercel variable; no admin screen.
- Ana asks "who changed this score?": every command is stored (`store_commands`) and no screen shows it.
- The north-star metric (weekly played sessions), retention, the invite funnel: nothing measures them.
- Bruno finds a bug: the only contact is a mailto on the legal pages (`apps/web/src/routes/-shared/legal-page.tsx:46`).
- No worker: nothing runs on a schedule except GitHub workflows, three of them gated off or never run (`export.yml`, `subjects-prune.yml`, `uptime.yml`); a poll closes inside someone's request (`apps/api/src/polls.ts:12`).
- The release rehearsal runs on Windows PowerShell and a local PGlite only (`scripts/rehearse.ps1:106`); the Neon dress-rehearsal tooling is not built (`docs/owner-setup.md:23`); the workflow's rollback has never run.
- Tests: the money and trust suite only; the browser suite is removed and the other Vitest files are stale (`AGENTS.md`).
- Files: the API stores what it is sent. No derived photo sizes (`?w=` ignored, `apps/api/src/http.ts:495`), no video transcoding, no scan, no multipart or resumed upload, no cleanup of unreferenced files. S3 itself is C23.4 (open).
- Agents: sensitive commands use a confirmation token, not a person's approval per action; no real connector has been tried (`apps/api/src/mcp.ts:120`).

### Offline and performance

- Offline day, the service worker, device storage: C22.6 and C22.7 (open). The app has a manifest and no install prompt.
- All 41 lists are still preloaded on entering `/app` (`apps/web/src/lib/data/warm.ts:12`): leaves with C22.6.
- The roster's list view renders every row (`routes/app/-shared/players/roster.tsx:385`): for C26.1.
- Native app: not started.

## 2. The next backlog rows, in order

Columns: `id, status, wave, stream, title, requirement, depends_on, area, owner, notes`. The order: first what is wrong today for the one real group, then what a second group and open sign-up need, then the spec's wedge, then depth.

```csv
"C27.1","todo","27","caixa","A caixa starts from what the group already has","An organizer records the pot's opening balance and each person's opening debt or credit, dated, as ledger entries of their own kind (append-only, reversible like any entry); every total and balance counts them, and the caixa says since when it counts. In the money and trust suite","","domain;mocks;api;app","","C26.3"
"C27.2","todo","27","caixa","A player sees how to pay","The group stores its Pix key (who holds it named); wherever a person sees what they owe, they copy the key or a Pix copia e cola for that amount and see its QR, then say they paid (C24.8). No provider, no custody; the key is read by the group only","C27.1","domain;mocks;api;app","","C26.3"
"C27.3","todo","27","ops","A release is rehearsed on a copy of production, on any machine","One command, on Linux and Windows, branches production on Neon, runs a release's migrations and row upgrades on it, checks the shape and the rollback, and deletes the branch; the release workflow's rollback steps have run once against it","","scripts;workflows","","C26.3; owner-setup.md says the tooling is not built"
"C27.4","todo","27","people","A member leaves; a removed member comes back","A member leaves a group by themselves (asked first; refused for the last organizer and while they owe or are owed, saying which); organizers see who left or was removed, since when, and restore them with one action. leftAt is written both ways","","domain;mocks;api;app","","C26.3"
"C27.5","blocked","27","people","Link, unlink and join Players, on screen","The journeys of docs/design/notes/w25-link-players.md are built: an organizer hands a guest their Player, the person reads what comes with it before accepting, either side unlinks, an organizer joins two Players, a Player starts from another group's, and each link is in the group's log","C24.16","domain;mocks;api;app","","C26.3; blocked on the owner's answers to the note's four questions"
"C27.6","todo","27","championship","A game started without a date is dated by its start","startMatch gives an undated championship game its start as scheduledAt, so lists, the schedule and statistics agree; a game outside the championship's dates widens them or is refused with the reason","","mocks;api;app","","C26.3; roadmap, Seen and left open"
"C27.7","todo","27","notices","What concerns a person reaches them in the app","The domain names each intent (confirm request, promoted from the waiting list, a payment to confirm or refused, an invitation, a hiring answered, a charge, a day cancelled or moved) with a priority; each person has one list of theirs across groups, unread counted in the shell, seen once read. Peladas and groups get what championships have","C22.6","domain;mocks;api;app","","C26.3"
"C27.8","todo","27","backend","Work that is due happens without anyone opening the app","A worker runs scheduled and queued jobs from Postgres: closing polls, stamping finished days, the OAuth sweep, pruning, the nightly export; a job runs once, retries, and is seen in health. Nothing due waits for a request any more","","api;workflows","","C26.3; roadmap, Backend, no date; decides the queue library"
"C27.9","todo","27","notices","Notices leave the app, and reminders are real","Each intent is routed per person: push on the device first, then the next channel the person allowed; the profile's switches are stored and obeyed; Lembrar todos and a monthly charge on its day are schedules an organizer sets, sent once, never twice. No marketing","C27.7;C27.8;C22.7","domain;mocks;api;app","","C26.3; the paid channels wait for the owner"
"C27.10","todo","27","privacy","A person takes their data, or leaves for good","From the profile a person downloads everything about them, and deletes their account: the Person is anonymised by a command (name, photo, contact, code gone; history kept as a nameless Player; money rows untouched), sessions and agents revoked. /privacidade says so","C24.16","domain;mocks;api;app;legal","","C26.3; before leaving beta"
"C27.11","todo","27","trust","A group keeps someone out, and a person reports another","An organizer bans a person from the group (private, logged, undone by the opposite action): invites, calls and links refuse them. A person blocks another's contact. A report with a category, only from someone who shared a day, reaches a review queue the owner reads; the reported never learns who","C27.10","domain;mocks;api;app","","C26.3; before open sign-up"
"C27.12","todo","27","onboarding","A pasted list becomes the roster or the day's list","An organizer pastes a WhatsApp list (numbered, with emojis, goalkeepers apart, a waiting list): the app shows who it matched to existing players and who is new, each line editable, and adds them in one command; the same sheet fills a day's answers","","domain;app","","C26.3; the spec's wedge"
"C27.13","todo","27","caixa","A hired goalkeeper's fee is in the caixa, and they see what they earned","Accepting a keeper for a price writes what the group owes them; the organizer says it was paid and the keeper confirms or disputes; the keeper's page shows earned, paid and pending per day across every group","C27.1","domain;mocks;api;app","","C26.3"
"C27.14","todo","27","caixa","Expenses to someone outside, and ones that repeat","An expense names a payee outside the group (kept as a group contact, reused); a recurring expense or charge is a schedule with a next date that writes its entry on the day and can be paused; an entry carries dated comments","C27.8","domain;mocks;api;app","","C26.3"
"C27.15","todo","27","championship","Teams sign up and pay their entry","While registration is open a captain signs a team up from the public page or Descobrir and names its players; the organizer accepts or refuses; the entry fee is charged to the team in the championship's caixa and paid as any charge is","C27.2","domain;mocks;api;app","","C26.3"
"C27.16","todo","27","championship","A championship game has its scoreboard, its image and its vote","A game has a TV scoreboard like a pelada's /placar, a result image to share, an optional best-of-the-game vote that closes by itself, and the aggregate shown in the quick result of a second leg","C25.15","domain;mocks;api;app","","C26.3"
"C27.17","todo","27","championship","A championship always has someone who can run it","Creating a championship with no group names its organizers (people), who may operate its games, caixa and settings; one that already exists without any gets its creator. No championship can be made that nobody can operate","","domain;mocks;api","","C26.3"
"C27.18","blocked","27","match-day","Two courts, two matches at once","A day with more than one court runs one live match per court, each with its own clock, board and next match; rotation and the day's line account for both; matches entered afterwards can be reordered","C22.6","domain;mocks;api;app","","C26.3; blocked on what C26.4 decides about a pelada's courts"
"C27.19","todo","27","discovery","Discovery knows where things are","Calls, free players and venues carry a place; Descobrir filters by city and by distance from a point the person picks or allows; the geocoder is an endpoint of the API (cached, rate-limited), never the browser calling a public service; a group offers or looks for a friendly against another group","C22.6","domain;mocks;api;app","","C26.3"
"C27.20","todo","27","public","Every shared link shows what it is","A pelada's link previews its group, day, place and how many are in, with its own image; a group and a venue have a public face their organizer or manager publishes; a group has one address for its next pelada; the site serves robots.txt and a sitemap of what is public","C21.15","domain;api;app","","C26.3"
"C27.21","todo","27","files","The server finishes what is uploaded","After an upload the API derives photo sizes (?w= answered), transcodes a video to one playable format with its poster, refuses what is not what it claims, uploads large files in parts with resume, and removes files nothing refers to","C23.4;C27.8","api;app","","C26.3"
"C27.22","todo","27","venue","A club claims its venue","A person asks to manage a venue with proof; the owner approves in the admin; the club gets its managers, sets the venue's time zone and details, and prior edits stay in its log","C27.24","domain;mocks;api;app","","C26.3"
"C27.23","todo","27","venue","Bookings are finished and open in production","A booking is moved (asked and answered like a new one), its price becomes the pelada's court cost when confirmed, cancelling gives the court back and reverses the cost; then OPEN_BOOKINGS and the agenda are on in production. Paying a booking waits for a provider","C27.22","domain;mocks;api;app","","C26.3"
"C27.24","todo","27","ops","The owner runs the product from a screen","A signed-in operator page: let a person in and see who is waiting, groups and accounts with their last activity, weekly played sessions and the invite-to-confirmed funnel, the report queue, venue claims, a command's trail; organizers see their own group's log of who changed what. A person sends a problem from any screen and it arrives with its context","","api;app","","C26.3"
"C27.25","todo","27","quality","The tests come back before open sign-up","The Playwright suite (flows, route walk, accessibility, catalog baselines on Linux) and the stale Vitest and contract tests are restored, brought up to date and run in CI; AGENTS.md's no-tests section is removed","C22.6","all","","C26.3; roadmap, Tests"
```

Why each sits where it does:

1. C27.1: the one real group already has money, and every balance it sees is wrong without it.
2. C27.2: it closes the loop C24.8 opened (owe, pay, say so, confirmed) without waiting for a provider.
3. C27.3: sixteen releases wait to go out on real data, and the only rehearsal runs on one Windows machine.
4. C27.4: small, and today a mistaken removal or a wish to leave needs the operator.
5. C27.5: the contract is built and paid for; only four answers and the screens are missing.
6. C27.6: a known wrong result on screen, an afternoon's work.
7. C27.7: "zero chasing" starts with the app itself telling people; it needs D2's personal channel.
8. C27.8: reminders, schedules and the file pipeline all stand on it.
9. C27.9: the product's first promise, possible only after 7, 8 and the service worker.
10. C27.10: the law asks for it and the policy already promises it by email.
11. C27.11: the gate for strangers meeting through the app; needs a person to be removable first.
12. C27.12: the spec's reason an organizer switches; it needs nothing else.
13. C27.13: the keeper is a named role in the spec with nothing of their money in the app.
14. C27.14: the caixa's everyday leftovers, after the worker.
15. C27.15: the fee is already shown to the public and charged nowhere.
16. C27.16: brings a championship game level with a pelada's celebration.
17. C27.17: a hole only the API reaches today; cheap to close before agents are used.
18. C27.18: wanted, but its shape is C26.4's question.
19. C27.19: needed when a second city or density arrives, not for one group.
20. C27.20: growth through shared links; waits on how invite links and accounts fit.
21. C27.21: quality of media; S3 and the worker come first.
22. C27.22: venues are the B2B side, later by the spec's own order.
23. C27.23: opens an area hidden today; pointless before a club can own its venue.
24. C27.24: the operator's command line is enough for one group, not for ten.
25. C27.25: the roadmap sets it before a real release; it follows the client's rewrite so it is written once.

Left out on purpose, to stay short: achievements, the rating check against results, review anti-abuse, media on a profile and reactions, pots drawn on screen, a referee's view and pay, suspensions across seasons, late dropouts in reliability, voice and an assistant inside the app, themes everywhere, venue-run sessions, a second language, the native app.

## 3. Questions for the owner

1. **The four questions of `w25-link-players.md`** (the served summary before accepting, joining only by acceptance, the photo copied as a new file, a join asked first and logged).
   Without them C27.5 stays blocked and guests keep double Players.

2. **Which channels leave the app, and who pays for them?** Push is free; WhatsApp and SMS cost per message and need a business account.
   C27.9 builds push first either way; the paid channels need your yes and a budget.

3. **Does a pasted list use AI (C27.12)?** A parser written by hand costs nothing and handles the usual lists; a model reads screenshots and odd formats but adds a vendor, a cost per paste and a privacy line.
   I would ship the parser and add the model later behind the same sheet.

4. **Who approves a venue claim and a report (C27.11, C27.22)?** Both need a human, and today that is only you.
   If yes, C27.24's queue is yours to read; if not, both wait for a second person.

5. **Identity, phone verification, minors and money through the app stay parked until a provider and the legal consultation?**
   I left all four out of the 25 rows on that reading; say so if one should come forward.
