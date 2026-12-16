# Roadmap

What waits for a decision, a date or a backlog row, and ideas for later. Work ready to be built is a row of [backlog.csv](backlog.csv); finished work leaves both. Rules live in [architecture.md](architecture.md); update this file in the same commit as the work.

## Next

- **Notifications outside the app**: in-app notices per person, then push, then paid channels (WhatsApp, SMS) with a budget; needs the worker (below).
- **The model changes** (C30.1 to C30.10), those that touch every handler after C22.8.
- **Names that hold a Person, inputs and rows together** (after C30.10): `playerId` on calls, applications, availabilities and the club and invitation commands, `addedBy`, `managers`, and `membershipId` meaning "which member" on `removeMember`, `restoreMember` and the attribute commands. A stored rename: shape change, rehearsal, a fold in the row upgrade, and the inputs on a deprecation hop.
- **Remove `updateSession` and `setSessionRules` after 2027-01-15** (C30.9): the release of 2026-12-16 stops the web sending them; the day moves if that release does.
- **A join moves who uploaded a group Player's photo** (repointGroup audit): `photos.uploadedBy` holds the uploader's Player in the group, but photos sit outside any group and a join's scope reads none of them, so it is left naming the Player joined away (erasure then does not count the photo as theirs). Needs a scope part for the photos of a group's Players, or the uploader stored as their Person.
- **Every refusal says why, beyond conflicts** (after C30.8): `invalid` and `forbidden` refusals still show the code's words; the queries' own refusals (`queries.ts`) carry no reason.
- **What C30.1 B left** (a game is stamped with its court's size, formations are kept per size): a match lineup at another size offered that size's kept formations (`kept-formations.tsx` steps the lineup alone); both sides lined up at the court's size when a game starts on a smaller court (the rest to the bench); a day's size optional (`Session.playersPerTeam`), its own pair of releases.
- **The fixed pelada link** (`/app/grupo/{id}/pelada`): owner to decide whether its preview should name the group or date, and whether there is one link per usual day (each needs a stored shape).
- **Security review**: what is open, including the invite codes' second step, is in [reviews/2026-12-12-security.md](reviews/2026-12-12-security.md).

## Before leaving beta

Production is a beta: Google sign-in only, invite only.

- **Publish the Google client**, with invite links and accounts (C21.15); whether Google accepts a `*.vercel.app` domain.
- **Its own domain**, once, at the launch, with a sending domain for email: it changes `AUTH_URL`, `VITE_SITE_URL` and the cookies' host, so everyone is signed out, connectors break and shared links need redirects.
- **Neon's paid plan** (history beyond 6 hours): Free is enough while in beta.
- **The legal consultation**: minors (ECA Digital, Lei 15.211/2025; LGPD art. 14, while age is ignored), a group keeping a deleted account's Player and debts under LGPD, whether a person's own data (C29.5) should hold the reviews others wrote of them (left out for now, the reviewers' privacy first), the no-custody question if money ever moves, and the terms.
- **Account erasure switched on** (C27.14), after the S3 test file is gone (from 2026-12-20).
- **The tests come back** (architecture.md section 12): the Playwright suite (git history up to `1ef24ab`), the parked unit tests, Linux visual baselines in CI.
- The owner's settings still to do are in [owner-setup.md](owner-setup.md).

## Person and Player, left open

- What the tick list on accepting a link names, without the group's values (needs a new read rule).
- The owner to confirm the built 30-day block after "Nao sou eu".
- Two more doors against duplicates: asking at a group link, and flagging a new Player that resembles an unlinked one.

## Backend, no date

- **A worker** (a Postgres queue, scheduled jobs, the OAuth sweep, an outbox publisher), and with it containers instead of Vercel functions (architecture.md section 14).
- **Ballots as rows, the array arm** (after C30.11's write release): once `20261217_ballot_rows` has run and no build before the write release is served, a later release can drop the array arm (`Poll.ballots`/`votes`, `CompetitionPoll.ballots`, the array branches of `ballots.ts`), with its own shape step.
- **Applications as rows, the write release** (C30.12, after its learn release is served everywhere and C30.11's write release ships): raise `rowShape.writes` to 17, open new calls with no array, list `applicationsToRows` in `upgrades.ts`, with the pre-check for applicant ids with a colon or a person twice on one call. Later, as with ballots, a release can drop the array arm.
- **Applicants as People, then rows** (C30.15, in the release above): list `applicantsToPeople` just before `applicationsToRows`, passing the ids the API's log of `erasePerson` commands names (`Upgrade.run(db, at)` cannot read that log, so `runUpgrades` or the `Upgrade` type changes to hand them in), so no application row is ever keyed by a Player that stands for a Person. Run the two pre-check queries of the C30.15 report first (who each applicant is; two applicants who become one Person); it stops, writing nothing, on an id that names nobody and on such a pair.
- **Availabilities name their Person, the write release** (C30.15, after its learn release at row shape 18 is served everywhere): name the field `personId` in `PlayerAvailability`, raise `rowShape.writes` to 18 and store every post again under the new name in an upgrade; later drop `player_id` from `availabilities` and the old name from its scope check.
- **The old input names of C30.15** (`playerId` meaning a Person or an applicant, `membershipId` meaning a member): remove them after 2027-01-17, with the `renamedField` checks that hold them.
- `recordMatch` still takes the goal shape from before C30.4 (`GoalBeforeC304`: an own goal on the team it counts for) from an older web build: remove it once no such build can be served.
- **The typed store's last two steps**: stop writing `store_rows`, then drop it (`docs/backend.md`, "What later releases remove").
- **Files**: multipart uploads, a CDN, a copy of the bucket; pruning uploads no row names.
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

- A first visit pays for WebAssembly and the device file; the home waits for the last day played; display fonts are not preloaded.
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
