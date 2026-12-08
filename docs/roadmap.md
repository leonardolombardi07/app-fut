# Roadmap

What is done and what is next. Rules and their reasons live in [architecture.md](architecture.md); this file does not repeat them. Update it in the same commit as the work.

Build order (architecture.md section 2): whole-product UI on web against mocks (done as a prototype), then the backend (next), then the native app.

The item-by-item backlog of the frontend waves is [backlog.csv](backlog.csv), edited only by the coordinating session. The detailed history of each wave (what was built, seen and fixed) is in git: `git log -p -- docs/roadmap.md`, last full version at commit `c6d6e62`.

## 1. What exists now

A frontend prototype of the whole product on `main`, against a mock backend, deployed from `main` to Vercel. `pnpm dev`, then http://localhost:3000/dev for the screen index.

- **Foundation**: pnpm and Turborepo monorepo, strict TypeScript, type-aware lint with the bans in `AGENTS.md`, domain purity enforced, design tokens in four themes with contrast checks, a component catalog at `/catalog`, type-checked pt-BR messages loaded by area.
- **Data path**: the contract in `@repo/domain` (41 resources, 154 commands), Mock Service Worker handlers in `@repo/mocks`, the typed `@repo/api-client` and its OpenAPI document, TanStack DB collections in `@/lib/data` with confirmed and optimistic writes, an ordered write queue, a read barrier, progressive loading and real-time signals between tabs of one browser.
- **Groups and people**: groups with usual days and venues, members and guests, one person across groups (search by name or code, invitations), entry policies with overrides, invite links, player profiles with photos, attributes with their history, playstyles, ties, reviews.
- **Peladas**: scheduling, answers and presence, the board (Quadro and Campo, formations, spots, pictures, drafts), the next match as a plan with rotation rules, the live match (clock, lines of every kind, substitutions, extra time and shoot-outs), matches written down afterwards at every level of logging, the logging review, the resenha with the ranked vote.
- **Statistics**: one projection for a group, a pelada, a championship and a person across groups; rankings, highlights, duels, a player's games, minutes played.
- **Caixa**: charges, expenses with splits, payments, reversals, rateios, visibility settings, the court price of a pelada.
- **Championships**: every stage kind, presets and hand-built formats with simulation, rulings, W.O. and abandoned games, discipline, registration, referees, local dates and times, assisted scheduling, phases, the overview, the awards vote, seasons and divisions, a game page that plays like a pelada's match.
- **Discovery and hiring**: open calls, "free to play" posts, the network card, goalkeeper offers with one counter-offer, public contact.
- **Venues**: shared venues with an edit log, courts with format and team size, the geocoder and map, clubs and managers, the price list, bookings and the agenda, venue media.
- **Media**: photos and videos of peladas and championships, linked to matches and lines, with notes.
- **Deleting**: tombstones everywhere, confirmed before they are made.
- **Seed**: an invented group with every way of logging a day, a neighbouring group, championships, and a real group imported from an earlier app (`packages/mocks/src/macacos`, real names and photos).

## 2. Open items

### Before a public release

- [ ] **Bring the tests back.** Restore the Playwright suite (flows, route walk, accessibility, catalog visual baselines in four themes) from git history up to commit `1ef24ab` plus the local branch `parked/e2e-browser-test-edits`; put the Vitest unit and contract tests (`packages/*/src/*.test.ts`) back into lint, type-check and CI and bring them up to date (they still name removed commands such as `setGroupDefaults`); add Linux visual baselines so CI compares screenshots; run CI.
- [ ] **The deployed prototype holds real people's names and photos** (the Macacos seed) and has no real authentication (the personas are the only identity). Decide its access before sharing the URL.
- [ ] Inspect a build with `VITE_PROTOTYPE=0` (never done); the personas stay the only identity until the backend.
- [ ] Page metadata: titles are per screen, not per entity (a championship's public page has its own, on the real API); signed-in screens get their title only after hydration; `og:image`, `og:url` and canonical links use `VITE_SITE_URL`, or the request's origin without it.
- [ ] Semantic spacing and type scales in tokens; final licensed display typefaces.

### Not built (product)

- Merging two profiles of one person; a per-group display name (architecture.md section 6, "One person, many groups").
- Closing a pelada's best-of poll (no command), so new days never crown anyone.
- Two matches at once in one session; reordering matches entered afterwards.
- Moments feed no statistic (saves per keeper, chances missed).
- Caixa: an opening balance; a payee outside the group named on an expense; recurring expenses on a schedule; comments on an entry; refunds (wait on the provider); monthly charges and reminders are buttons, not schedules.
- Championships: groups drawn from pots on screen; a referee's own view; money per referee; suspensions carried across seasons; a TV scoreboard, the night theme and a result share image for a game; a vote about one game; the "Agregado" line in the quick result.
- Venues: the flow by which a club claims a venue; moving a booking; paying for a booking; a booking's price as the pelada's court cost; picking a venue from Google Maps; search by distance; times in the venue's time zone.
- Media: links to footage elsewhere, trimming, media on a player's profile, comments and reactions.
- Reviews: setting a reviewer's reviews aside, a cooldown, weighting reviewers.
- Achievements; moderation and reports; minors' accounts and guardian links; notifications of any kind outside the app.

### Seen and left open (screens)

- A group address that does not exist renders a blank page instead of "not found"; the sign-in page's description still mentions email when only Google is offered.
- At 360 the live scoreboard cuts team names to one letter beside the lineup buttons; "Por partida" wraps to two lines in the Times view switch; the pelada header cuts its place on a phone.
- An undated championship game can be started, as a secondary action.
- To look at: on a championship, "Fim de jogo" after a decided shoot-out was seen to end the game without asking first, though a championship game cannot be reopened.
- The icon sweep outside the navigation surfaces (backlog C15.3) was not done.
- The Descobrir feed is neither windowed nor paged; it needs paging from the API before real volume.
- The product owner's review of the screens built before wave 4 (the skeleton and the depth slices) is not recorded; waves 4 to 8 were reviewed on 2026-12-05.

### Decided on 2026-12-08, not built

- A player added to a group is a member, never a guest by default; nobody is charged a drop-in price (the app charges nobody by itself today).
- The court split leaves monthly members out.
- Explanations go behind a "?" in every sheet and section; only warnings (money, trust, what cannot be undone) stay visible. About 88 `description`s to move.
- Media may use the celebration register (`AGENTS.md` updated).
- A minor becomes an adult at 18 without anyone acting: needs a private "adult from" date, since a minor's birth date is not kept.

### Waiting for a product decision

- A minor can appear untagged in a group photo; only naming them is refused.

### Not exercised

- At a real pelada: the rotation proposals and the one-handed board.
- On real phones: drag (iOS Safari especially), video preparation on an iPhone, the webcam path.
- Real-time across two devices (needs the backend and a vendor).
- Most screens of waves 12 to 16 were looked at only at 360 and 1280 wide, and none with a side panel open.
- Days whose teams change: the players' table on an unstable day, a draw, a third team coming in, two people changing the plan at once, who leaves and who comes in with a team waiting.
- Match deciders: extra time, golden goal, entering a decider afterwards, the settings, a pelada's shoot-out, `/placar`, brackets.
- Wave 12 to 14 flows: the place picker's map and court choice, the reservation return, toasts at each viewport, adding an existing person, the rotation settings with a draw and the win limit, the court cost, the group avatar, creating and using a team draft, pausing through extra time and on the TV scoreboard, the assist step, a team colour change during a match, the scroll kept between profile tabs, bulk edits from the Elenco list, creating a group to the end.
- From wave 16: typing a colour, the lineup faces toggle, using a championship draft, rescheduling a postponed round, the dates control in the header, the dates sheet with games outside, closing the awards vote, the pin moving after an address suggestion, 768 and 1920 wide.
- From wave 18, round 1 (merged 2026-12-08, opened only at 1280 wide, nothing clicked): the usual-day sheet and scheduling a pelada from a usual day, the court pickers with several courts, the format colours in each theme, the group about tabs on a phone, the three Rankings views and their default per width, "Todos os numeros" in Voce, the Mano a mano groups, the affinity paint mode and filters, the team weights sliders and the bulb in a team column, media filters and tagging by match, the bracket arrows with a knockout phase, the conflicts popover and its fixes, the championship header chips folding into "Mais".
- From wave 18, round 2 batch A (merged 2026-12-08, opened at 1280 wide only): every sheet whose intro moved behind a "?", the data assistant badge, the look-alike warning, picking a professional and copying from a goalkeeper, the participants add in a championship form, Salvar and Descartar with the leave question, the full-screen editor on a phone and from the three sheets, the Ver mais fold.
- From wave 18, round 2 batch B (merged 2026-12-08, opened only at about 1024 wide, nothing clicked): the create-group steps past the first, its summary sheet on a phone and what each step sends after createGroup; the shield in Saira Condensed at every width and its spacing on phones; the scroll staying put when opening a player's Afinidade and Caixa tabs (the virtual list now reserves its height at once); the position chip by tap, hover and inside larger tap targets, and lineup drops with its tooltip; the sidebar quick-link cards by hover, keyboard and hold; group, team and brand marks opening enlarged (no seed group or team has a picture) and nested-button warnings where a mark sits in a control; the group home tiles as a guest.
- From wave 18, round 3 (merged 2026-12-08): the shell column as the scroller (C18.37) was not exercised at 1920 wide, with a drag near the top or bottom edge, or on the TV placar; the championship parity pass (C18.35) was opened only at about 1024 wide: "Ver inscritos" in the next steps, the format icons in a new championship and in a game's court picker, the auto-schedule windows taking each usual day's duration, lineups filling a player's other positions first, knockout round names in media.
- From wave 19 (C19.1 to C19.4, merged 2026-12-08, opened only at about 1024 wide): seen were the "Partida acaba por gols" field in the group's Rodizio tab, the new defence numbers listed in Rankings and the attribute guide opening from a player's Atributos tab. Not exercised: a match reaching its goal limit (horn, notice, pulsing "Fim de jogo", undo), the per-match picker and chip, the TV placar and strip clock with a target, the full-screen "Quem fez" and assist steps and shoot-out kicks on a phone, the defence numbers in Tabela, Lideres, Mano a mano and Voce with and without lineups, the guide over the add-player drawer and the table sheet, the first-time offer card, the distribution aid under a moved slider. Known and open: an older web client calling setGroupRotation clears the goal limit; neutralScore and the slider resting point are 70, below the typical band of 72 to 76; the seeded ratings may not fit the new band; /app/voce/estatisticas has no defence tile.
- From wave 19, C19.5 and C19.6 (merged 2026-12-08, not released yet): the rating scale ("Regua de notas", docs/rating-editor.md) was opened at 1280 on the Macacos seed, nothing moved or saved by the coordinator; its session exercised it at 360, 768, 1280 and 1920 but not the conflict warning with a second organizer, touch-hold drag, the guide from inside it, dark theme, or its speed on a production build (a one-point step took 217 to 542 ms with 55 players on the dev server). Owner decisions open: neutralScore is now 74 (it changes the Nota of unrated players in live groups), the band edges, the name "Regua", last-write-wins with a warning. The rail header with the brand (C19.6) was seen open and closed at 1280; a touch tablet, the skeleton on reload and a person with no group were not.

### Tooling

- The shadcn CLI has not been run; primitives follow its structure by hand.
- The seed is created relative to the first load: once its Thursday kick-off passes, the home has no next game (schedule one, or reset the data in `/dev`).

## 3. Performance measurements

The `AGENTS.md` "Performance" rules come from these, measured on a production build on one desktop (a phone is several times slower), 2026-12-03.

- **First script**: every page preloaded 2.6 MB in 102 files; after making the root layout skip the data barrel, reading personas from `@repo/mocks/ids`, moving route search schemas into small files and declaring the packages free of side effects, 0.9 MB in 15. Messages loaded by area took it from 974 to 725 kB (305 to 232 kB gzipped; messages in it from 4,160 to 509).
- **Data with the code**: `/app`'s loader starts every collection while the screen's chunks arrive: first data on a warm cache from about 2.8 s to 0.6 s.
- **Formatting**: `@/lib/intl` caches compiled messages: a label with values from 16 to 0.4 microseconds.
- **Insights once per group**: eight player panels over the statistics, insights 8 passes (25 ms) to 0, `groupStats` 8 passes (31 ms) to 1 (5 ms). Board and presence taps cause no pass.
- **React Compiler**: renders per tap: board pin 450 to 114, player panel open 885 to 428, close 451 to 1. Tables stay out of the compiler.
- **Progressive loading**: the shell at about 1.25 s instead of 1.5 on uneven reads, with a 300 ms grace.
- **Sheets mount when opened**; a preloaded drawer appears in 129 ms instead of 421. Heavy features on demand: 200-570 kB less JavaScript on every `/app` screen (home 997 to 578 kB).
- **Long lists windowed**: on a 25x seed they had reached 15,000-24,000 DOM nodes.
- **Avatars fetch their size**: the roster loads 33 kB of photos instead of 362.
- **Tabs never block input**: statistics tab switch input delay from 78-435 ms to 11-50 ms.
- **Tried and taken back**, because measuring said no: one shared tooltip for the whole app (no change); tables rendering their first rows first (the total doubled: a table's cost is its header, toolbar and sheets).
- **Left**: the roster's rows (54 rows of 45 elements, no single cost dominating; windowing needs a way to keep a focused input mounted); each live-query hook compiles its query on mount (about 5% of a heavy screen).

Second pass, 2026-12-07, from production builds and Node benches over the seed (not yet profiled in a browser):

- **First script** 738 to 716 kB (238 to 229 kB gzipped): route schemas no longer pull the ledger, venue and lineup modules.
- **Shell**: eight labels moved to `nav-cards.ts`; 26 of 59 routes load 24 kB less.
- **Sheets on demand**: the day's settings sheet, the recording sheets (loaded when idle), the ties and playstyle sheets: partidas 329 kB less, pelada home about 245 kB less, times and campo about 180 kB less.
- **Projections**: the whole-history statistics pass skips pairs, trios and rivalries (49-60 ms to 12-15 ms at 10x the seed); a group's bonds are derived once and shared (12 ms per screen to 0.2 ms at 10x).
- **Re-renders**: no live query per row in championship lists and the affinity list; typing in a search no longer re-renders the shell; the match clock re-renders only its digits and an idle one not at all.
- **Left, unproven**: the jogadores tabs share one 173 kB chunk; `useView` draws list and table before measuring; `useLiveQuery` without a `queryKey`; Zod (about 98 kB) and the ICU parser in the first script.

## 4. Backend

Started 2026-12-07. The plan, the work packages and the status are in `docs/backend.md`.

- [x] Package 1, core wiring: a build with `VITE_PROTOTYPE=0` runs on the real API (interim generic store in Postgres, operator sign-in links, change feed polled by the client, one public championship for a visitor), proven end to end on a production build with a local PGlite database. The default build is still the prototype.
- [x] The `postgres` driver against Neon: proven on the branch `dev` (it found one real bug: a JSON parameter must go through `text`)
- [x] Package 2, observability: one wide JSON line per request, request ids shown as a code on failures, refusals, server failures and browser reports kept 30 days in `store_events`, `/api/health`, `backend.mjs find / commands / events` (`docs/operations.md`)
- [x] Package 3, migrations, environments, CI and previews: Drizzle Kit migrations behind one locked migrator, the row-shape guard, the restore epoch, row upgrades, health that says `current`, `ahead` or `behind`, a complete export and its import, replay after a restore; proven on PGlite and on Neon (`docs/backend.md`, "Status"). The workflows (checks, Squawk, rehearsal, release, previews on seed data, nightly export) are written and skip until the secrets exist
- [x] Production on the real API since 2026-12-08: `app-fut-beta.vercel.app`, Google only, invite only, the Fut Macacos group and its photos imported, the store on `typed` from the start (`docs/backend.md`, "Status"). Every push to `main` releases. Open: Neon Launch plan, a bucket for the nightly export, an uptime check, publishing the Google client (needs a privacy policy page), scoped reads before sign-up opens
- [ ] What is left of the switch-over (`docs/operations.md`): the Neon Launch plan (step 1), a bucket for the nightly export (step 9), an uptime check (step 10). Squawk and the migration rehearsal have never run: watch the first pull request with a migration
- [x] Package 4, custom addresses and link previews: an optional address for a championship (`/c/{slug}`) and a pelada (`/p/{slug}`), set in their settings; server-rendered `og:`, Twitter and canonical tags; a generated 1200x630 picture per championship (`docs/backend.md`, "Status")
- [x] Package 5, agent access: every command described for a model with money, trust and destructive flags; eleven named queries scoped to the caller; dry run; a confirmation bound to person, command, input and effect for money, trust and removals; the channel and client in the command log; an MCP endpoint at `/api/mcp` with 21 tools (`docs/backend.md`, "Agents")
- [x] Package 6, real sign-in: Better Auth in the same Postgres; a link by email (Resend) and Google, any OpenID Connect provider by configuration; claim links from an organizer of the guest's home group or the operator make an account a player; a reviewer's findings answered (one HIGH, three MEDIUM); sessions listed and ended by their owner; proven on PGlite and on a Neon branch (`docs/backend.md`, "Status"). The owner sets up the secrets (`docs/operations.md`, "Sign-in"). sign-up asks the birth date (12 to 17 become minors, under 12 is refused). Open: bot protection on asking for a link, children's accounts with a parent's consent, and the first script grew by about 1.2 KB gzip
- [x] OAuth for agents: the API is an OAuth 2.1 authorization server for `/api/mcp` (Better Auth's provider, CIMD and dynamic registration, PKCE, opaque hashed tokens bound to the MCP endpoint, refresh rotation, revocation); scopes `read`, `write`, `sensitive` from the commands' flags; consent at `/conectar`, connected assistants listed and disconnected at `/entrar`; no grants for minors (`docs/backend.md`, "Agents"). Spent tokens and unused clients are swept on OAuth traffic. Open: a real Claude or ChatGPT connector has never been tried (needs a deploy); elicitation per sensitive action; the sweep moves to a worker once there is one; the owner confirms the decisions listed in "Status"
- [x] Package 7, typed store (release N of three; merged into `main` on 2026-12-08 with OAuth for agents): a table per resource with deferred foreign keys, append-only histories enforced by triggers, unique rules and integer money checked by the database; writes lock their group, so different groups write at once; lists, files and the change feed scoped by the person (`apps/api/src/scope.ts`, off until `READ_SCOPE=on`); `backend.mjs move`, `verify` and `move --back`; proven on PGlite (every list and query the same on both engines, refusals for a stranger, another group's member and a visitor, exports round-trip) and on a Neon branch (timings in `docs/backend.md`, "Status"). Open: moving nine screens off the lists (network feed, goalkeeper offers, a public championship for a signed-in non-member, the invite link, network cards, finding by code, a venue's agenda and activity, a career after leaving a group; `docs/backend.md`, "Reading"), then `READ_SCOPE=on`; the move on `dev` then production (`docs/operations.md`, "Moving to the typed store"), release N+1 (stop writing `store_rows`, after a week on `typed`) and N+2 (drop it), the field-level read rules of architecture.md section 10, and loading per scope instead of every row per instance
- [x] Package 8, the API as its own app: the server is `apps/api` (Hono, a Node and a Vercel entry), the web app keeps only pages and reaches it over HTTP (one forward for `/api/*`, named queries for the public pages); release and preview workflows rewritten for two Vercel projects, API first; the version-skew rule written down; proven on PGlite and a Neon branch through the web origin (`docs/backend.md`, "Status"). Packages 5, 6 and 8 reach `main` together. Open: the first deploy of two projects (the switch-over in `docs/operations.md`), and the move to containers when the worker comes

It is built from:

- the contract, `packages/domain/src/contract.ts` (each command's input, `touches` and anonymity), and the OpenAPI document generated from it;
- `@repo/domain`, imported unchanged: schemas, permissions, projections and every rule;
- `docs/architecture.md`, above all sections 4 to 10, and section 10's "What the mock fakes", which is the list of requirements the mock does not meet;
- `@repo/mocks` (`packages/mocks/src/backend.ts`) as a description of each command's behaviour, never as a reference for storage, auth or transactions.

Decisions the docs leave open, to settle before or while building:

- **The contract tests**: the black-box HTTP suite meant as the handoff artifact is parked and stale. Revive it against the mock first, or build the API without it.
- **Offline scope of the session day**: local-first with PowerSync is the intent (section 9), but the prototype is online-only with a 20-second lost-connection failure. Decide whether the first backend release includes offline.
- **Real-time vendor**, **file storage provider**, **Postgres queue library**, **infrastructure-as-code tool** (section 17).
- **Authentication flow details**: how a link-in guest is bound to a browser session, and when an OTP is asked (section 6) - the mock has no sessions at all.
- **Read scoping as queries**: section 10 lists the rules; how each maps to scoped query helpers is not designed.
- **Where projections run**: the domain computes scores, standings, balances and statistics from logs; whether the API serves raw rows and lets clients project (as the prototype does) or serves projections, and with what caching, is not decided.
- **Server-side jobs**: fixtures due after a championship command, `finishedAt` stamping, stale vote closing, booking and court give-back on cancel, notices: which run in the command's transaction and which in the worker.
- **Stored-data upgrades**: the mock upgrades old blobs on load (championship `startsOn`/`endsOn`, review `sessionId`); the backend starts from the current schemas and needs none of them.
- **Deleting**: tombstone columns on every table, and LGPD erasure as an anonymisation command (not in the contract).
- **Merging profiles** (section 6): design open.
- **The command-to-permission map** lives in the mock's handlers (`allow` in `packages/mocks/src/backend.ts`), not in the contract: move it into `@repo/domain` beside the contract, or restate it in the API.

## 5. Native app

Not started. Preceded by the throwaway Expo spike on a low-end Android phone (architecture.md section 2).

## Outside the code

- [ ] Ask Asaas: individual subaccount holders, split on Pix, fees, lifting the evaluation limits (architecture.md section 16).
- [ ] Legal consultation, including the no-custody question.
- [ ] Verify the items marked **Unverified** in architecture.md.
