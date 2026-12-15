# Roadmap

What is still open, and ideas for later. Work ready to be built is a row of [backlog.csv](backlog.csv), kept by the coordinating session; this file holds what waits for a decision, a date or a row. Finished work leaves both; git keeps it. Rules live in [architecture.md](architecture.md); update this file in the same commit as the work.

## Next

- **Notifications outside the app**: in-app notices per person first, then push, then paid channels (WhatsApp, SMS) with a budget. Needs the worker (below). First: a hiring offer answered, payment claims, booking requests and answers.
- **The group's fixed pelada link, what it leaves open** (C29.4 built `/app/grupo/{id}/pelada`): its preview names neither the group nor the date, since the group has no public address (a group's own address would be a stored shape, and a date would freeze in WhatsApp's copy); one link per usual day needs a day to record the usual day it came from (a stored shape). Owner to decide whether either is wanted. The signed-out round trip (sign in, back to the link) is proved only on `pnpm local` or production.
- **Security review** ([reviews/2026-12-12-security.md](reviews/2026-12-12-security.md)): what is open is there. Next in code: refuse new invite codes under 32 characters once no build mints 8 (C29.3).

## Before leaving beta

Production is a beta: one invited group, Google sign-in only, invite only.

- **Publish the Google client** (it is in "Testing", so each person is added by hand), together with invite links and accounts (C21.15): the privacy policy's links on the consent screen, and whether Google accepts a `*.vercel.app` domain.
- **Its own domain**, once, at the launch, with a sending domain for email: it changes `AUTH_URL` (also the agents' OAuth issuer) and the cookies' host, so everyone is signed out, connectors break and shared links need redirects. `VITE_SITE_URL` changes in the same release.
- **Neon's paid plan** (history beyond 6 hours): Free is enough while in beta.
- **The legal consultation**: minors (ECA Digital, Lei 15.211/2025; LGPD art. 14, while age is ignored), a group keeping a deleted account's Player and debts under LGPD, the no-custody question if money ever moves, and the terms.
- **Account erasure switched on** (C27.14) and a person downloading their own data (LGPD access).
- **The tests come back** (architecture.md section 12): the Playwright suite from git history up to `1ef24ab` and branch `parked/e2e-browser-test-edits`, the parked Vitest unit and contract tests brought up to date, Linux visual baselines in CI.
- The owner's settings still to do are in [owner-setup.md](owner-setup.md).

## Decided, not built (2026-12-13)

The owner accepted these; none has a backlog row yet.

- **Money and trust first**:
  - A drop-in can be charged twice for one day (the wrap step offers the court split and "Avulsos de hoje" side by side). Decided: one way per group to charge per-day players (a court part, a fixed fee, or the group's choice); a usual day may have its own fee.
  - Finishing a day writes money depending on who taps: it should stop, the court split becoming its own tap (`splitCourt`). The "in case" ids of `decideApplication` and `answerInvitation` become a union.
  - `recordDecider` is accepted before kick-off: refuse it like the other match events, with a case in the suite.
  - One `Occasion` (a pelada or a championship, never both), the caixa first; an entry naming both is refused.
  - To confirm: whether a keeper hired from outside may be charged a court part (`courtLeftOut` answers nothing for someone with no membership).
- **The model**:
  - Formations kept per team size; a match sized by its court.
  - The venue owns the time zone (settable), the group keeps its calendar, `Competition.timeZone` goes. Bookings stay on the venue's clock.
  - Rename the fields that name a person: `PlayerId` fields that hold a Person (`Club.managers`, `Venue.addedBy`, applications, availabilities), `membershipId` in the contract, `groupId` beside a Player.
  - A typed `reason` on every refusal; `conflict` split into `stale` and `refused`.
  - `reopenSession` and `reinstateSession`; restore commands no screen calls leave the public contract.
  - The verb table applied to old commands (architecture.md section 5): `updateSession` and the duplicate capacity go, one compare-and-set command per pelada setting.
  - `recordMatch` takes its goals in the log's shape; an own goal's `teamId` means the same everywhere.
  - Ballots, applications and a championship's teams become rows of their own; one poll model with a context, the championship vote's close written, not derived.
  - One word per thing (invitation, guest, hired, "in contract", code), the glossary first; `competition` and `match` throughout the API (subject `cup` becomes `competition`); "campo" has one meaning on screen.
  - A `deprecated` mark with a removal release, enforced by lint; agent queries kept apart from page queries.
- A championship game started with no date gets its start as its date.

## Person and Player, left open

- What the tick list on accepting a link names, without the group's values (needs a new read rule).
- The owner to confirm the built 30-day block after "Nao sou eu".
- Two more doors against duplicates: asking at a group link, and flagging a new Player that resembles an unlinked one.

## Backend, no date

- **A worker** (a Postgres queue, scheduled jobs, the OAuth sweep, an outbox publisher), and with it the move from Vercel functions to containers (architecture.md section 14). Which server-side effects stay in the command's transaction and which move to it.
- **The typed store's last two steps**: stop writing `store_rows`, then drop it (`docs/backend.md`, "What later releases remove").
- **Files** (C23.4): later, multipart uploads, a CDN, a copy of the bucket; static keys or a role is the owner's call. Uploads no row names are pruned (the replaced photo first) only once that has a clear value.
- **Agents**: a yes per sensitive agent action (elicitation); the OAuth decisions in `docs/backend.md`, "Status".
- `search` cuts its list before sorting it; `groupTies`, `groupOverview` and `playerProfile` are unsorted too.
- Rotate the AppSync publishing key before 2027-12-01 (`docs/owner-setup.md`, item 13).
- `release-window.mjs` holds the last two-hop release's migrations and shapes: re-cut it before another two-hop release.
- The services move from the owner's personal accounts to accounts the project owns (`docs/operations.md`, "Where things are").
- A poll row still carries `result.best` for an older web build (`bestOfBefore`): stop sending it once no such build can be served.
- `setSessionTimes` and a session's three old time fields are read, never written: remove them.
- Photos: re-encode uploads; drop photos that were never set. Geocoding through an API endpoint instead of Nominatim from the browser.
- Bot protection on asking for a sign-in link; email sign-in needs a sending domain.
- A championship of no group created before groups were made for them is operated by nobody: whether production has any, and whether to give them an organizer, is the owner's.

## Performance

The rules are in `AGENTS.md`, "Performance". Open:

- A first visit is slower than before the subjects (WebAssembly and making the device file); the home still waits for the last day played; the display fonts are not preloaded.
- The pelada day's and board's main thread; the roster's rows (windowing needs a way to keep a focused input mounted).
- The named queries' cold load at scale (C22.8).

## Ideas for later (product)

- **Money moving through the app**: Vercel's paid plan first, a Pix provider (architecture.md section 16). Charging stays a button for now, not a schedule. Before that: a Pix key with "copia e cola" and QR on what a player owes; confirming several payment claims at once; recurring expenses; comments on an entry; refunds (wait on the provider).
- **Venues** (for the future): the owner approving venue claims from a queue; moving and paying for a booking; a booking's price as the pelada's court cost; picking a venue from a map; search by distance.
- **Achievements; reports and moderation** (for the future): an operator screen with the claim and report queue, an organizers' "who changed what" log, an in-app bug report, the key metrics.
- **Minors' accounts and guardian links**; identity and phone verification wait for a provider and the legal consultation.
- **Sessions**: two matches at once; reordering matches entered afterwards; moments feeding statistics (saves, chances missed); a pasted WhatsApp list read into the roster or the day's list (a hand-written parser first, AI later behind the same sheet).
- **Championships**: pots drawn on screen; a referee's view and money per referee; suspensions across seasons; a TV scoreboard, the night theme and a result share image; a vote about one game; the "Agregado" line in the quick result; captains signing their teams up, with an entry fee charged.
- **Hiring a keeper**: the payout (the screen says "Em breve"), the group rating a hired keeper, a keeper's default price.
- **People**: a member leaving a group by themselves; a list of removed members (`restoreMember` has no screen); a hired keeper's fee in the caixa and their earnings; season and career share cards.
- **Media**: links to footage elsewhere, trimming, media on a profile, comments and reactions.
- **Reviews**: setting a reviewer's reviews aside, a cooldown, weighting; the app checking ratings against results.
- **Link previews**: an invite naming its pelada; a public page for a championship game; a public venue page ([design/link-previews.md](design/link-previews.md), section 9).
- **Design**: page titles per entity (signed-in screens get theirs after hydration); semantic spacing and type scales in tokens; licensed display typefaces; the icon sweep outside navigation; a defence tile on `/app/voce/estatisticas`.
- **The native app** (architecture.md section 15).
- Free versus paid: a championship's essentials stay free; a paid tier would be branding, sponsors and advanced statistics.

## Never exercised

- A real unfurl of a shared link on a chat app ([design/link-previews.md](design/link-previews.md), section 8).
- A real Claude or ChatGPT connector on `/api/mcp`; two devices in real time; drag on real phones (iOS Safari); video from an iPhone.
- At a real pelada: rotation proposals, the one-handed board, days whose teams change, match deciders.
- The release workflow's rollback steps; an older build against a newer database; `rehearse.ps1 -Copy` on Neon.
