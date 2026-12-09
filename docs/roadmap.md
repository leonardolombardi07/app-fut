# Roadmap

What is open. Rules and their reasons live in [architecture.md](architecture.md); this file does not repeat them. Update it in the same commit as the work.

Build order (architecture.md section 2): the whole-product UI on web against mocks (done), the backend (in production since 2026-12-08), then the native app.

The item-by-item screen backlog is [backlog.csv](backlog.csv), edited by the coordinating session. History is in git (`git log -p -- docs/roadmap.md`; last full versions at commits `c6d6e62` and `252f6e8`).

## 1. What exists

- **Production**: `app-fut-beta.vercel.app` on the real API: Google only, invite only, one real group (Fut Macacos); every push to `main` releases. [owner-guide.md](owner-guide.md), [operations.md](operations.md).
- **Backend**: its own app (`apps/api`), typed store, migrations, previews, observability, sign-in, agent access with OAuth, custom addresses and link previews. [backend.md](backend.md), "Status".
- **Screens**: groups and people, peladas and the match day, statistics, caixa, championships, discovery and hiring, venues and bookings, media. [architecture.md](architecture.md); `/dev` lists every screen.
- **Prototype**: the same screens on a mock backend (`pnpm dev`), with an invented group and a real one (`packages/mocks/src/macacos`, real names and photos). No longer public.
- **Foundation**: monorepo, strict types and lint, design tokens, component catalog at `/catalog`, typed messages. `AGENTS.md`.

## 2. Open items, by urgency

### Safety net

- [ ] **Neon Launch plan**: Free keeps 6 hours of history ([operations.md](operations.md), "Switch-over and what is set up where").
- [ ] **A bucket for the nightly export**: none yet, so there is no backup outside the database (same place).
- Later, not now: an uptime check on `/api/health`; a rollback rehearsal (the release workflow's rollback steps have never run).

### Before inviting the group

- [ ] **Publish the Google client**: it is in "Testing", so each person must be added by hand as a test user. Publishing needs a privacy policy page, which does not exist.
- [ ] **Scoped reads**: `READ_SCOPE` is off, so every player reads every list. Nine screens must change how they read first ([backend.md](backend.md), "Typed store", "Reading"). Required before a second group or open sign-up.
- [ ] **Everyone in Fut Macacos shows as "Avulso"**: decided on 2026-12-08 that a player added to a group is a member, never a guest by default, and nobody is charged a drop-in price (the app charges nobody by itself today). Not built, and the 54 existing memberships need converting.
- [ ] A group address that does not exist renders a blank page instead of "not found".
- [ ] The sign-in page's description still mentions email with only Google offered.

Vercel's own preview of each branch (the prototype with the Macacos seed) is behind Vercel Authentication: read back on 2026-12-08, the web project protects every deployment but the production address.

### Wave 20 (organized 2026-12-08, rows C20.1 to C20.11 in [backlog.csv](backlog.csv))

The open items above and below that an agent can build, each as one pull request with its preview; merging is the owner's word, since it releases.

- **Round 1** (started): the hub header on desktop (C20.1); a missing group address and the sign-in text (C20.2, C20.3).
- **Round 2**: members instead of "Avulso" and the court split (C20.4, C20.5); the privacy policy page (C20.6); match day details (C20.9).
- **Round 3**: scoped reads, then the Descobrir paging (C20.7, C20.8).
- **Round 4**: adult at 18 (C20.10); the "?" sweep, last and alone (C20.11).
- **One writer at a time on the contract** (`contract.ts`, the handlers, the generated client): C20.4, then C20.7, then C20.10. The first pull request with a migration is watched alone.
- **Two sessions at once, about four open pull requests**: memory is the limit on this machine, and each pull request holds a Neon branch (4 of 10 in use).
- **The owner's, no session**: the Neon Launch plan and the export bucket; an export by hand before C20.4 merges; reading the privacy text, then publishing the Google client; `READ_SCOPE=on` in production after C20.7; a sending domain for email.

### Wave 21 (organized 2026-12-09, rows C21.1 to C21.13 in [backlog.csv](backlog.csv))

Asked by the owner after testing wave 20 on its previews. One pull request per stream.

- **Round 1** (from `main`, touches nothing wave 20 has open): small fixes (C21.1 to C21.3: group versus pelada wording, the contact switch, a new championship's players); the shared stepped form (C21.4).
- **Round 2** (after wave 20 is released, or stacked on its branches): group setup (C21.5, C21.6); the headers (C21.12, on pull request 6); the contract additions (C21.8, after pull request 10).
- **Round 3**: adding and editing a player (C21.9, C21.10, shown to the owner at a first cut); creating a championship (C21.11).
- **Round 4**: the championship settings sheet (C21.13); the group wording (C21.7, once the owner picks the names).
- **The contract queue** is now C20.4, C21.8, C20.7, C20.10: one writer at a time.
- **Open with the owner**: releasing wave 20 first; the names for C21.7; the request about championships with several phases, which was cut short; whether "Regras" stays as a read-only area (C21.13); the step names of C21.9.

### Decided on 2026-12-08, not built

- The court split leaves monthly members out.
- Explanations go behind a "?" in every sheet and section; only warnings (money, trust, what cannot be undone) stay visible. About 88 `description`s to move.
- A minor becomes an adult at 18 without anyone acting: needs a private "adult from" date, since a minor's birth date is not kept.

### Never tried (later, not now)

- A real Claude or ChatGPT connector on `/api/mcp`.
- Two devices in real time.
- Real phones: drag (iOS Safari especially), video preparation on an iPhone, the webcam path.
- The typed store's releases N+1 (stop writing `store_rows`, after a week on `typed`) and N+2 (drop it).
- Raising the row shape's `writes` to 2 and then 3 in later backend releases (`apps/api/src/store.ts`).
- Email sign-in: needs a sending domain.
- Squawk and the migration rehearsal: no pull request has carried a migration yet; watch the first.

### Backend, no date

- Bot protection on asking for a sign-in link; children's accounts with a parent's consent and guardian links.
- A person's approval per sensitive agent action (elicitation); the OAuth decisions listed for the owner in [backend.md](backend.md), "Status".
- Field-level read rules (architecture.md section 10) and loading per scope instead of every row per instance; the decisions under backend.md, "Typed store", "For the owner to confirm" (among them, `search` cuts its list before sorting it).
- A worker (queue, scheduled jobs, the OAuth sweep), and with it the move from Vercel functions to containers.
- An address for a group's weekly pelada (today each day needs its own).
- The first script grew by about 1.2 KB gzip with sign-in.

### Tests (before they are needed again)

- [ ] **Bring the tests back.** Restore the Playwright suite (flows, route walk, accessibility, catalog visual baselines in four themes) from git history up to commit `1ef24ab` plus the local branch `parked/e2e-browser-test-edits`; put the Vitest unit and contract tests (`packages/*/src/*.test.ts`) back into lint, type-check and CI and bring them up to date (they still name removed commands such as `setGroupDefaults`); add Linux visual baselines so CI compares screenshots. The black-box HTTP contract suite is parked and stale too.

### Not built (product)

- Merging two profiles of one person (design open); a per-group display name (architecture.md section 6, "One person, many groups").
- Closing a pelada's best-of poll (no command), so new days never crown anyone.
- Two matches at once in one session; reordering matches entered afterwards.
- Moments feed no statistic (saves per keeper, chances missed).
- Caixa: an opening balance; a payee outside the group named on an expense; recurring expenses on a schedule; comments on an entry; refunds (wait on the provider); monthly charges and reminders are buttons, not schedules.
- Championships: groups drawn from pots on screen; a referee's own view; money per referee; suspensions carried across seasons; a TV scoreboard, the night theme and a result share image for a game; a vote about one game; the "Agregado" line in the quick result.
- Venues: the flow by which a club claims a venue; moving a booking; paying for a booking; a booking's price as the pelada's court cost; picking a venue from Google Maps; search by distance; times in the venue's time zone.
- Media: links to footage elsewhere, trimming, media on a player's profile, comments and reactions.
- Reviews: setting a reviewer's reviews aside, a cooldown, weighting reviewers.
- Achievements; moderation and reports; minors' accounts and guardian links; notifications of any kind outside the app.
- LGPD erasure as an anonymisation command (not in the contract).
- Page metadata per entity (titles are per screen, a championship's public page aside); signed-in screens get their title only after hydration.
- Semantic spacing and type scales in tokens; final licensed display typefaces.

### Seen and left open (screens)

- At 360 the live scoreboard cuts team names to one letter beside the lineup buttons; "Por partida" wraps to two lines in the Times view switch; the pelada header cuts its place on a phone.
- An undated championship game can be started, as a secondary action.
- To look at: on a championship, "Fim de jogo" after a decided shoot-out was seen to end the game without asking first, though a championship game cannot be reopened.
- The icon sweep outside the navigation surfaces (backlog C15.3) was not done.
- The Descobrir feed is neither windowed nor paged; it needs paging from the API before real volume.
- The product owner's review of the screens built before wave 4 (the skeleton and the depth slices) is not recorded; waves 4 to 8 were reviewed on 2026-12-05.

### Waiting for a product decision

- A minor can appear untagged in a group photo; only naming them is refused.

### Not exercised

- At a real pelada: the rotation proposals and the one-handed board.
- Most screens of waves 12 to 16 were looked at only at 360 and 1280 wide, and none with a side panel open.
- Days whose teams change: the players' table on an unstable day, a draw, a third team coming in, two people changing the plan at once, who leaves and who comes in with a team waiting.
- Match deciders: extra time, golden goal, entering a decider afterwards, the settings, a pelada's shoot-out, `/placar`, brackets.
- Wave 12 to 14 flows: the place picker's map and court choice, the reservation return, toasts at each viewport, adding an existing person, the rotation settings with a draw and the win limit, the court cost, the group avatar, creating and using a team draft, pausing through extra time and on the TV scoreboard, the assist step, a team colour change during a match, the scroll kept between profile tabs, bulk edits from the Elenco list, creating a group to the end.
- From wave 16: typing a colour, the lineup faces toggle, using a championship draft, rescheduling a postponed round, the dates control in the header, the dates sheet with games outside, closing the awards vote, the pin moving after an address suggestion, 768 and 1920 wide.
- From wave 18, round 1 (merged 2026-12-08, opened only at 1280 wide, nothing clicked): the usual-day sheet and scheduling a pelada from a usual day, the court pickers with several courts, the format colours in each theme, the group about tabs on a phone, the three Rankings views and their default per width, "Todos os numeros" in Voce, the Mano a mano groups, the affinity paint mode and filters, the team weights sliders and the bulb in a team column, media filters and tagging by match, the bracket arrows with a knockout phase, the conflicts popover and its fixes, the championship header chips folding into "Mais".
- From wave 18, round 2 batch A (merged 2026-12-08, opened at 1280 wide only): every sheet whose intro moved behind a "?", the data assistant badge, the look-alike warning, picking a professional and copying from a goalkeeper, the participants add in a championship form, Salvar and Descartar with the leave question, the full-screen editor on a phone and from the three sheets, the Ver mais fold.
- From wave 18, round 2 batch B (merged 2026-12-08, opened only at about 1024 wide, nothing clicked): the create-group steps past the first, its summary sheet on a phone and what each step sends after createGroup; the shield in Saira Condensed at every width and its spacing on phones; the scroll staying put when opening a player's Afinidade and Caixa tabs (the virtual list now reserves its height at once); the position chip by tap, hover and inside larger tap targets, and lineup drops with its tooltip; the sidebar quick-link cards by hover, keyboard and hold; group, team and brand marks opening enlarged (no seed group or team has a picture) and nested-button warnings where a mark sits in a control; the group home tiles as a guest.
- From wave 18, round 3 (merged 2026-12-08): the shell column as the scroller (C18.37) was not exercised at 1920 wide, with a drag near the top or bottom edge, or on the TV placar; the championship parity pass (C18.35) was opened only at about 1024 wide: "Ver inscritos" in the next steps, the format icons in a new championship and in a game's court picker, the auto-schedule windows taking each usual day's duration, lineups filling a player's other positions first, knockout round names in media.
- From wave 19 (C19.1 to C19.4, merged 2026-12-08, opened only at about 1024 wide): seen were the "Partida acaba por gols" field in the group's Rodizio tab, the new defence numbers listed in Rankings and the attribute guide opening from a player's Atributos tab. Not exercised: a match reaching its goal limit (horn, notice, pulsing "Fim de jogo", undo), the per-match picker and chip, the TV placar and strip clock with a target, the full-screen "Quem fez" and assist steps and shoot-out kicks on a phone, the defence numbers in Tabela, Lideres, Mano a mano and Voce with and without lineups, the guide over the add-player drawer and the table sheet, the first-time offer card, the distribution aid under a moved slider. Known and open: an older web client calling setGroupRotation clears the goal limit; neutralScore was 70, below the typical band of 72 to 76, until C19.5 made it 74; the seeded ratings may not fit the new band; /app/voce/estatisticas has no defence tile.
- From wave 19, C19.5 and C19.6 (merged and released 2026-12-08): the rating scale ("Regua de notas", docs/rating-editor.md) was opened at 1280 on the Macacos seed, nothing moved or saved by the coordinator; its session exercised it at 360, 768, 1280 and 1920 but not the conflict warning with a second organizer, touch-hold drag, the guide from inside it, dark theme, or its speed on a production build (a one-point step took 217 to 542 ms with 55 players on the dev server). Owner decisions open: neutralScore is now 74 (it changes the Nota of unrated players in live groups), the band edges, the name "Regua", last-write-wins with a warning. The rail header with the brand (C19.6) was seen open and closed at 1280; a touch tablet, the skeleton on reload and a person with no group were not.

### Tooling

- The shadcn CLI has not been run; primitives follow its structure by hand.
- The seed is created relative to the first load: once its Thursday kick-off passes, the home has no next game (schedule one, or reset the data in `/dev`).

## 3. Architecture decisions still open

- **Offline scope of the session day**: local-first with PowerSync is the intent (architecture.md section 9); the app is online-only with a 20-second lost-connection failure.
- **Real-time vendor** (the client polls the change feed), **file storage provider**, **Postgres queue library**, **infrastructure-as-code tool** (section 17).
- **Where projections run**: clients project from raw rows today; whether the API serves projections, and with what caching, is not decided.
- **Server-side jobs**: which of fixtures due after a championship command, `finishedAt` stamping, vote closing, booking and court give-back on cancel and notices stay in the command's transaction and which move to the worker.
- **The command-to-permission map** lives in the mock's handlers (`allow` in `packages/mocks/src/backend.ts`), which the API runs: move it into `@repo/domain` beside the contract, or restate it in the API.

## 4. Performance measurements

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

## 5. Native app

Not started. Preceded by the throwaway Expo spike on a low-end Android phone (architecture.md section 2).

## Outside the code

- [ ] Ask Asaas: individual subaccount holders, split on Pix, fees, lifting the evaluation limits (architecture.md section 16).
- [ ] Legal consultation, including the no-custody question.
- [ ] Verify the items marked **Unverified** in architecture.md.
