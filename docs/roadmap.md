# Roadmap

The single place where progress is tracked. Update it in the same commit as the work. Decisions and their reasoning live in [architecture.md](architecture.md); this file only says what is done and what is next.

Build order (architecture.md section 2): whole-product UI on web against mocks → backend → native app.

**Where the work is:** everything is on `main` (the `skeleton` and `depth` branches point at older or the same commits). Nothing is pushed: there is no remote. Run `pnpm dev` and open http://localhost:3000/dev for the screen index.

## 1. Foundation

- [x] Monorepo: pnpm workspaces, Turborepo, strict TypeScript
- [x] Web app running (TanStack Start, Tailwind v4, react-intl, pt-BR)
- [x] `AGENTS.md` with the project principles; `CLAUDE.md` imports it
- [x] Type-aware lint (`strictTypeChecked`), `exactOptionalPropertyTypes`, no default exports, function declarations
- [x] Domain purity enforced by lint and type-check
- [x] Token pipeline: DTCG JSON → generated CSS, four themes, status, celebration and kit colours, contrast tested per theme
- [x] Lint bans: raw colours, palette classes, arbitrary values, inline style, literal JSX text
- [x] Type-checked message ids
- [x] 17 UI primitives hand-written on Base UI or native inputs, all in the catalog, snapshot-tested per component in four themes
- [x] Every pick-one field is a searchable `Combobox` (Base UI): accent-insensitive search that also matches group names, Enter picks the first match, typing on the closed field opens it already searching. Filter chips, view and lens menus and the caixa shortcuts open the same searchable list (`ComboboxMenu`). The native `SelectField` is gone
- [x] TanStack DB collections (browser storage, seeded) behind `@/lib/data`
- [x] CI workflow file
- [ ] shadcn CLI: not run (blocked for the agent). Primitives follow its structure by hand
- [x] Mock Service Worker, OpenAPI contract and typed `@repo/api-client`
- [x] Contract tests over HTTP, the handoff suite for the backend
- [ ] Semantic spacing and type scales in tokens; final licensed display typefaces
- [ ] GitHub remote; CI run for the first time
- [ ] Linux visual baselines, so CI compares screenshots
- [ ] Vercel project with preview deployments (build target untested)

## 2. Navigable skeleton

Every route of all six slices as a working screen with seeded mock data. The list of screens is `apps/web/src/lib/screens.ts`; the dev index is generated from it (the route-walk browser test also was, until browser tests were removed for prototyping).

- [x] App shell, bottom navigation, immersive mode for the board
- [x] "Act as" personas (organizer, player, guest, goalkeeper), seed scenario, reset
- [x] Screen index at `/dev`
- [x] Slice 1: entry page, invite links (session, group with phone step, expired), home, schedule a game, session detail, roster, list import, settings and entry policy, create group
- [x] Slice 2: session-day board (presence, teams, play, wrap-up), ledger
- [x] Slice 3: ranking, player profile with rating breakdown, rate a teammate, recap and best-player poll
- [x] Player profile as a card and tabs: Visão geral (facts, rating, peer rating, trust, editors), Atributos, Estatísticas (totals, rates, best-player crowns, days played in the last 12 months), Parecidos (members and guests most alike by attributes, `mostSimilar` in `@repo/domain`); the tab is in the address (`?aba=`)
- [x] Group statistics (2026-11-26, `/app/grupo/$groupId/estatisticas`, `groupStats` in `@repo/domain`): a period in the address (last 12 months by default, each year played, everything) and three tabs. **Visão geral**: tiles with trend lines (days and people per day, matches and draws, goals and goals per match, assists and cards, time with the ball rolling, players), a calendar heatmap of the days and a bar per day (measured by presence, goals or matches, each day a link), records (biggest win, match and day with most goals, most goals by one player in a day, longest winning run) and how the days were logged. **Rankings**: top five per statistic with shared places, the viewer's own row pinned below when outside it, pairs who win most together, and "see in the table". **Tabela**: every player and statistic (days, games, W/D/L, points, aproveitamento (points over points possible), win rate, goals and per game, assists and per game, G+A, goals for and against, difference on the pitch, keeper clean sheets and conceded per game, crowns, best goals, longest run, cards, last five results), sortable, searchable, the name column sticky. Rates rank only from a minimum of games (a quarter of the most regular player's, adjustable per visit) and are shown muted below it. What a level of logging cannot say is a dash, never zero. Minutes are only those the match clock timed, with the coverage stated; per-player minutes are not computed. Checked in Chrome at 360, 768, 1280 and 1920 (the built-in browser pane cannot register the mock service worker)
- [x] Statistics highlights (2026-11-26, Destaques tab): cards in the celebration register, one per bragging right, each with its sample and a share button (text and a link to the tab and period): artilheiro, melhor aproveitamento, melhor dupla, trio and quarteto (aproveitamento together, then more games, then more wins), tabelinha (most goals one player set up for another), em chamas (current winning run), carrasco (most lopsided head-to-head), o clássico (met most often on opposite sides), garçom, muralha (fewest goals let in per game), rei do hat-trick, craque do período and nunca faltou. Every rate and group uses the screen's minimum of games, adjustable; a card nothing qualifies for says why. Equals share a card (up to three named) instead of one being picked. `groupStats` now also returns line-up combos of 2 to 4 (quartets skipped for squads over 14), head-to-head records and assist links, and players' hat-tricks and current run (also table columns). Sharing was text and a link; it is now an image (next entry)
- [x] Statistics periods and full rankings (2026-11-26): a "Personalizado" chip opens a sheet with quick ranges (este mês, mês passado, últimos 30 dias, últimos 3 meses) or two dates; the range is in the address (`periodo=2026-10-01_2026-10-31`) and the chip then shows it. Every highlight is the top of a full ranking built from the same rows (`use-boards.ts`), opened by "Ver ranking": shared places, the viewer's lines marked, a player filter and "só os meus" (so "my best partners" is one tap), 50 lines at a time. Every ranking (a highlight's "Ver ranking", and the header of each card on the Rankings tab, which used to jump to the table) opens in the resizable side panel beside the page, a sheet on phones; a statistic's panel has "Abrir na tabela" (desktop only: the phone sheet shows no header actions). Card grids count columns by their container (`@container`), so they reflow when the panel opens
- [x] Statistics worth sharing (2026-11-26, `group-awards.ts` in `@repo/domain`): **Voce** tab, the period from the viewer's side: six tiles with their place in the same rankings the Rankings tab shows (or how many games it takes to enter), cards for parceiro ideal, dupla de sempre, carrasco, fregues, garcom, who they serve, melhor dia and their place as amuleto (`playerStory`; equals share a card), and the next round numbers counted over the whole history (`nextMilestone`). **Amuleto** highlight (`lifts`): how many percentage points the teammates' aproveitamento rises with a player against the same teammates' games without them, weighted by games together; only positive lifts are listed, so the ranking has no bottom to be shamed in, and with fixed teams nobody qualifies and the card says why. **Selecao do periodo** (`bestTeam`) on a pitch in the group's usual formation: in goal the fewest conceded per game there, outfield the best score (points plus goals and assists, per game), ties to more games then more goals, the rule written on the card. **Image export**: every card's share button opens a preview of a 1080x1920 poster drawn on a canvas from the tokens (`poster.ts`: award, team and summary layouts), with share (where the browser shares files), download and copy image. Checked in Chrome at 360, 768, 1280 and 1920; the share sheet itself and the download were not clicked. Not built: rating, decisive goals, ranking race, hall of fame, seasons; the personal tab is the viewer's only (no player picker); on very wide windows the Selecao card leaves empty room beside the pitch
- [x] Mano a mano and historic games (2026-11-26): **Mano a mano** tab, two players side by side over the period (`a` and `b` in the address; the first defaults to the viewer): ten statistics from the same metrics as the table, who is ahead in each (a rate below the minimum of games is a dash and counts for nobody), the count as the card's score, and what happened between them (`headToHead`: record on opposite sides, record on the same side, goals each set up for the other). Bars beside the numbers from tablet width, numbers alone on a phone. Shares as a poster (`duel` layout). It compares statistics only; attributes stay in `/comparar`, and the two do not link to each other yet. **Jogos historicos** under the highlights: maior virada (largest deficit a winner came back from, by the order the goals were logged in), maior goleada, jogo com mais gols, rei da quadra (most wins in a row by one team in one day) and show individual (most goals by one player in one match); each card links to its day and shares as a poster. The first of equals stands, as records do. `groupStats` records gained `biggestComeback`, `longestStay` and `bestMatch`. Checked in Chrome at 360, 768 and 1536
- [x] Player facts (preferred foot, weak foot, height, weight, other positions), stated by the player or by an organizer for a guest; not asked of minors. Playstyles (Habilidades tab): up to three per player and group, marked by organizers, live with undo, feeding nothing
- [x] Slice 4: pay by Pix (simulated), register payment, reversal, connect-account state
- [x] Slice 5: championship list and creation, table, fixtures, match sheet, scorers, public page
- [x] Slice 6: discovery with entry policies, applications, verifications, goalkeeper agenda
- [x] Route-walk test: every listed screen loads for its persona with no console error and no accessibility violation
- [x] Flow tests: invite confirm, group invite with phone, drop out and return, list import, full session day, payment, guest settles by Pix then confirms, vote, peer rating, schedule, championship result, entry policy
- [ ] **Your review of the screen map and the screens** (nothing here was reviewed before it was built)

## 3. Depth, slice by slice

For each slice: contract, mock handlers, contract tests, all component states, polish.

- [ ] Slice 1
- [ ] Slice 2
- [ ] Slice 3
- [ ] Slice 4
- [ ] Slice 5
- [ ] Slice 6

### Depth plan, in order

Ticked at each green commit on branch `depth`. This is the resume state for an unattended run.

- [x] 1. API contract: command and resource schemas in `@repo/domain`; actor from the request, not the input; client-generated command id for idempotency
- [x] 2. Mock server in `@repo/mocks` (Mock Service Worker handlers over a store) enforcing `can()`; contract tests under Node
- [x] 3. Typed client in `@repo/api-client` plus a generated OpenAPI document
- [x] 4. Web data layer on the client: API-backed collections, optimistic session-day events, one loading gate
- [x] 5. Playwright on its own server, against the production build
- [x] 6. Loading, error and not-found states; tablet and desktop shell (side rail from tablet width; screens got their wide layouts on 2026-11-22)
- [x] 7. Members, sessions and groups: add, edit, remove, edit and cancel a game, group switcher, logged policy override (profile merge NOT built: it needs a design decision, see gaps)
- [x] 8. Board: cards, match clock with horn, scoreboard mode; goal claims with peer confirmation (assist input NOT built)
- [x] 9. Payments: monthly charges, court split
- [x] 10. Championships: single-elimination knockout with byes and a penalties decider; venue page
- [x] 11. Final gate, docs reconciled (your review of the screens is still pending)

Left for you, not in this plan: refunds, moderation and reports, teen accounts and guardian links.

### The caixa as a shared expense book (2026-11-25)

Architecture section 20. Splitwise's model, on the group's pot.

- [x] Parties (players and the pot), zero-sum postings; expenses with equal, by-amount and by-unit splits resolved by the server; payments between any two parties; edits as replacing expenses
- [x] Notes and up to six photos or PDFs on every entry; images shrunk on the device; a file upload path in the contract (`PUT /files/{id}`) and the `attachments` resource
- [x] Projections: positions, the pot's cash, pairwise debts and a simplified plan, months already charged
- [x] Caixa settings per group: who records expenses (organizers, or members for what they paid) and what members see (own, the pot's spending, everything)
- [x] Laid out like Splitwise: it opens on a summary (the pot, the month's fees, spending by category, what each pelada and championship cost, the last entries); a left pane picks the view (summary, everything, one pelada, one championship); period, person and category filters sit on top of the list; the right pane holds that view's balances; both panes close and resize, remembered per browser; everything is in the address; on phones the views are a sheet and the balances a tab; the list draws 30 lines at a time
- [x] Rateios (Splitwise groups): a churrasco or a trip with only some players, its own view, balances and settling up, its members chosen and changed
- [x] Fees are marked paid or not paid, one tap per person; no payment method is assumed and the Pix sheet and account card are gone
- [x] Status colours, always with words: amber for what is still missing, green once it is paid (fees in the feed and their sheet, "faltam R$ X" / "tudo pago" in the view header, beside each pelada, championship and rateio in the left pane and the summary, the settle-up amounts); red stays for a pot below zero and errors. What is missing per view is shown only to who sees everyone's money. A fee marked paid now counts in its pelada's or championship's view, so it leaves that view's balances; there "Marcar pago" (in who owes and in the settle plan) marks the person's unpaid fees paid, one payment per fee, and the header counts unpaid fees like the left pane
- [x] Payments may belong to a pelada or championship (`sessionId`, `competitionId` on `registerPayment`), as they do to a rateio: one recorded from that view counts in its balances, so split shares (the campo split among those present) clear there too. The per-view "faltam" in the left pane, the summary and the header all come from the same balances
- [x] "Campo" instead of "quadra" everywhere: messages, seed and addresses (`/app/campo/...`, `/pelada/.../campo`, `?campo=`); the list import still recognizes "quadra" in pasted text
- [ ] The browser flows for the caixa (`flows-caixa.spec.ts` and the caixa edits to the other flows) are parked in `stash@{0}` with the rest of the browser tests; the real API must page the ledger instead of sending it whole
- [x] Screen: activity feed by month (a month's fees and a day's payments to the pot are one line each), entry detail with shares, note and files, edit and reverse; expense form with category, session, payer and split; settle up; shortcuts for the month's fees, court, goalkeeper and equipment; member view with what they owe or are owed
- [ ] Still open: an opening balance for groups that already have money in the pot; a payee outside the group (the court's owner, a hired goalkeeper with no profile) named on an expense; recurring expenses (the monthly court rent) on a schedule; comments on an entry; showing reversed and replaced versions; a year in the month headers of older entries

### Sessions (peladas), teams and attributes

Asked for on 2026-11-22. The design and its reasoning are in architecture.md section 18.

- [x] History fix: a match keeps its own lineups, so re-mixing teams no longer rewrites who played earlier matches
- [x] A list of every session of the group, and a session hub with four areas: overview, matches, teams, players
- [x] Venue, court, team size and match length per session, with court and group defaults
- [x] Every level of detail, mixable and upgradeable: day total, scorers, score per match, minute, assist, card, substitution, note
- [x] The next match from earlier ones: winner stays, both out, remix, rematch, repeat an older match, all editable
- [x] Match page: timeline, both lineups on a pitch, numbers; lineup correction
- [x] Team board: every team at once, drag or tap to move, benches, shared goalkeepers, undo and redo
- [x] Balancer: team-size cap with a waiting list, friendship against balance, other options
- [x] Affinity: declared ties next to what the history shows
- [x] Attributes from 0 to 100: six groups plus goalkeeping, details on demand, a comparison table
- [ ] **Your review of these screens**
- [ ] **A test at a real pelada**: the rotation proposals and the one-handed board are untested on a court
- [ ] Drag on a real phone: tests cover mouse and emulated touch only
- [x] Attribute table on TanStack Table v9 (approved 2026-11-22)
- [x] Attribute table as a working tool (2026-11-25): search (accents ignored), chips for who (organization, players, hired keepers, guests, outside the group) and position, a filters sheet with payment and min-max score ranges on any column (they add up, show as removable chips, clear together), sort by any column best or worst first plus tiebreak columns (shift-click or the column menu), place numbers shared by equal scores, hide and show columns (a hidden group takes its details), wrap long names, full screen. Organizers type scores straight into group and detail cells (Enter and arrows move down and up the column, Escape reverts; one save is one undo step) and the order holds still while they edit until "Reordenar agora". View state is per visit, not in the URL. The roster (/elenco) is now only this table, with add as a header icon (later a labelled button) (someone from outside the group keeps the plain list). The position column shows the preferred position as a chip (+N when there are alternatives); hovering opens a card listing every position as a pill beside its name, preferred first and marked (Tooltip gained a card form), a tap filters to who plays it as main or other position, again to undo. Organizers also type the attributes' overall in a Geral column beside Nota (setOverall moves the rated groups together; Nota, the blend, stays read-only). The pencil is a menu: Editar atributos (the scores sheet) or Editar jogador (the profile's member and details editors in a sheet). Pressing a name shows the player beside the table: a resizable side column on desktop that opens to full screen, full screen at once on a phone; ctrl/cmd-click still opens the page. The profile body is a shared PlayerView laid out by container queries, used by the page, the panel and its full screen. Every column resizes: drag its edge (mouse or touch), arrow keys on the focused edge, or wider / narrower / original width in its menu; widths go on a colgroup from TanStack sizing state, not as inline style. Tooltips sit above every layer (sticky bars, rail, sheets, full screen) and stay inside the window; the rail's open to the right. Ranks 1 to 3 get gold, silver and bronze trophies while the order is a score, best first (medal-* tokens per theme, 3:1 as graphics, 4.5:1 on court themes)
- [x] Compare from the roster's side panel (2026-11-26): the panel beside the table has a compare button that stacks the comparison over the player, with a back arrow to return (same tab, focus back on the button). The player is the first side; the second is chosen in the panel or, beside the table, by clicking another row, so people can be held up against one after another. Works the same in the panel's full screen and on phones. The comparison body (pickers aside) is shared with /comparar from `routes/app/-shared/compare/` and laid out by container queries; SidePanel gained an optional `back`
- [x] Sessions list as cards (2026-11-25): optional day name (`renameSession`, undoable), average level of who plays, area chips, the best-player poll's clear winner on a gold strip; search (accents ignored), filters (phase, with you, venue) and order (date, level, goals, players) kept in the URL
- [x] "O dia em números" ranks the day by any stat it can back (2026-11-26): the headline numbers (gols, partidas, assistências, cartões) are the switch to their ranking (artilharia, vitórias em jogos, garçons, cartões), each offered only when the data supports it (wins only when every finished match has both lineups; a tally-only day keeps the static card), five rows then "ver mais". `dayLeaders`, `dayStats` and `rankDay` in `@repo/domain`, kept out of `summarizeDay` so session lists do not pay for them. The choice is per view, not remembered
- [x] "Classificação do dia" (2026-11-26): a championship-style table of the day's teams (a team is the bib a match gives a side, named as its latest match remembers it), from finished matches only, 3 for a win and 1 for a draw, ties broken by wins, goal difference, goals and head-to-head. Shown from two finished matches on, under the day in numbers on the overview, Partidas and the wrap-up. `dayTable` in `@repo/domain` reuses the championship's `tableOf`; `StandingsTable` now takes any team sheet
- [ ] A session's end time or duration: the model has only `startsAt`, so cards show the start time alone

### Live teams, fields and wide screens

Asked for on 2026-11-22, after the round above. Reasoning in architecture.md section 19.

- [x] 1. Fields: green, striped, marked; a match lies down on wide screens
- [x] Detailed positions (2026-11-25): a player's main and other positions are the thirteen Brazilian ones (GOL, ZAG, LD, LE, VOL, MC, MEI, MD, ME, PD, PE, SA, CA). The broad line (goalkeeper, defender, midfielder, forward) is derived with `lineOf`, never stored, so overall weights, attribute groups, the balancer, lineups and playstyle suggestions keep working by line. New players with nothing said default to MC (GOL for keepers). The roster toolbar offers only positions someone in the group plays; the filters sheet, the member editor and the other-positions picker group all thirteen by line
- [x] 2. Lineup lenses: performance, rating, age, country, position, goals, games, attribute groups
- [x] 3. A session's areas as chips at the side, wrapping
- [x] 4. Trello-like board: insertion between cards, column drag, pinning, panning, auto-scroll, hold to drag on touch
- [x] 5. Realtime (simulated across tabs) and undo/redo across the app, with the exclusions in section 19
- [x] 6. A page per team with its lineup
- [x] 7. Compare two players; the reference's card, without a grip
- [x] 8. Every screen laid out for tablet and large desktop; overflow tested at 360, 768 and 1440
- [ ] **Your review of these screens**
- [ ] Drag on a real phone, iOS Safari especially: only emulated Chromium touch was tested
- [ ] Realtime across two devices: waits for the backend and the vendor

### Toolbars, formations, colours and championships

Asked for on 2026-11-22, after the round above. Reasoning in architecture.md sections 11 and 19; the three studies behind the championship work are in docs/research.

- [x] 1. One toolbar for teams: view menu (Quadro/Campo), "show" menu, balance in a popover, auto-build
- [x] 2. Every formation a pitch can draw: up to 5 lines of up to 5, the usual ones first, grouped by lines
- [x] 3. Headers and screens use the whole width, controls at the edges
- [x] 4. A team colour by colour picker (shades, hue, hex, a colour's name, common colours), over the bib
- [x] 5. Compare from a player's profile and from your own
- [x] 6. Lineups standing up or lying down, at any width
- [x] 7. A side rail that opens and closes, remembered per device
- [x] 8. Championships: stages (league, league phase, groups, knockout with one or two legs, third place, playoffs from a table), 11 formats in a gallery with estimates, a hub with Visão geral, Tabela, Chave, Jogos, Agenda, Times, Artilharia and Formato
- [x] Games: add, move, postpone (one or a whole round), re-pair, W.O., quick result, penalties, discard and restore, all undoable
- [x] Agenda: lanes per court, a tray of games without a date, drag or Alt+arrows, clash and rest warnings, auto-scheduling with a preview
- [x] Teams: the session's board, a late joiner gets its games, removal only without games
- [x] Rulings: withdrawal (annul, W.O. the rest, or by half), points taken, draws of lots, voids; each with a reason, confirmed
- [x] Format changes during a championship with an impact preview; played games never change
- [x] Every format simulated to a single champion across team counts, with W.O.s, withdrawals and voided results
- [ ] **Your review of these screens**
- [x] A late joiner is refused once the first stage is complete or registration closed; contract tests refuse outsiders and plain members every organizer command
- [x] Format changes inside the simulations (a final four added to a league, a two-leg final), never touching a played game

### Everything else a championship meets (2026-11-23)

Reasoning in architecture.md section 11 ("More stage kinds" onwards).

- [x] Swiss system: paired round by round from the table, no rematches, byes, Buchholz, a played round frozen
- [x] Double elimination: upper and lower brackets, byes, a grand final replayed when the lower-bracket team wins it
- [x] Groups that play the other group (Estilo Copa do Nordeste); 15 presets, every one simulated
- [x] Abandoned games: pending, resume from the score, replay as a new game, the score stands, awarded
- [x] Discipline: suspensions from yellows and reds, served by the team's next games, rulings that add or take off games, warnings when a suspended player is in a lineup
- [x] Registration: a deadline, late entries by ruling, roster maximum (refused) and minimum (warned)
- [x] Availability: court blackouts, periods a team cannot play, a team's hours in the competition's time zone; clashes warn and auto-scheduling avoids them
- [x] Referees: registered in Regras, on each game's plan, clashes for double booking and own team, shared out on the agenda
- [x] History ("Histórico") written by the server for every championship command, worded by the screens
- [x] Notices for a team's players on the overview, marked read
- [x] Divisions and seasons: a series links championships, promotion and relegation zones on the tables, the next season previewed and started in one step
- [x] A format built by hand (Personalizado, and in Formato), tested by simulation before it can be applied or created
- [ ] **Your review of these screens**
- [ ] Notices outside the app (push, WhatsApp, e-mail): needs the real backend
- [ ] Still open: groups drawn from pots by the organizer on screen, a referee's own view, money per referee, suspensions carried from one season to the next

### A group's own look (2026-11-25)

- [x] A group has a name, an icon from a fixed set (or its initial) and an optional colour, edited live in Ajustes with undo (`setGroupIdentity`, permission `group.edit`)
- [x] Every header wears a group: a group's screens, session and championship hubs, player, league and match screens wear their own; every other screen (Descobrir, Mais, Perfil...) the group the app is showing; an open league or championship none. Controls and status badges follow through re-pointed tokens (`group-paint`)
- [x] Pick icon and colour when creating a group; the header previews the group as it is made
- [ ] Immersive board and scoreboard keep their own look: no group colour there
- [ ] **Your review of the header at 360, 768, 1280 and 1920**

### Roster header (2026-11-26)

- [x] Elenco's header shows "Adicionar jogador" as a labelled button, like Peladas and Campeonatos
- [x] The WhatsApp list import is gone: the paste screen (`/importar`), its parser (`parseRosterText`), the group home shortcut and the redirect after creating a group, which now lands on Elenco. People are added one at a time from Elenco (`addPlayers` stays)

Known gaps to close in depth, by slice:

- **1**: edit or remove a member; edit or cancel a session; group switcher for people in several groups; admin override of the entry policy for one person; merging two profiles of the same person (architecture.md says this command exists from the start; it is not built).
- **2**: multi-device and offline sync are not simulated, so scoreboard mode only mirrors a board in the same browser; one match at a time per session (no two courts at once); no clock pause or halves; matches entered afterwards are ordered by when they were entered and cannot be reordered; minutes played per person are not computed.
- **Teams and skill**: players cannot declare friendships themselves; attributes have no history or trend; players cannot be locked in place before a re-balance; formations are presets, with no free placement on the pitch; a court's default team size has no editor (venue pages are read-only, so only the seed sets it); roster, ranking and profile screens built earlier still show a group's ratings to an outsider who types the URL, because read scoping waits for the real API.
- **3**: achievements. The group statistics have hand-drawn SVG charts (no chart library); the profile's stat tiles still have no trend lines. Group statistics do not count championship matches, and `/ranking` overlaps the new Rankings tab. Similar players are only the group's own (no professionals: the spec forbids pro-player imagery).
- **4**: refunds (wait on the provider); monthly charges are a button, not a schedule; reminders are a button that changes label; payment policy feeding entry is only the "no debt" rule.
- **5**: round-robin and single-elimination only; no groups stage, two legs, third place, registration, scheduling, discipline or seasons; team rosters cannot be edited; seeding is the order the teams were entered.
- **6**: vouching exists but has no accountability flow; reports and moderation have no screens; teen accounts and guardian links have no screens; the venue page is read-only (no claiming, availability or booking).
- **All**: loading skeletons and error states; empty states exist only where a list can be empty in the seed.
- **Tests**: the Playwright browser suite (flows, route walk, accessibility, catalog visual baselines) was removed while the app is a prototype; it is in git history up to commit 1ef24ab, and the last uncommitted edits to it are in a git stash named "e2e: uncommitted browser-test edits". The Vitest unit and contract tests are kept as files but excluded from lint, type-check and CI. Bring both back before a public release.
- **Prototype tooling**: `VITE_PROTOTYPE=0` stops the mock server and hides `/dev`, but the personas remain the only identity and the seed code still ships. No build with the flag off has been inspected; do not deploy this publicly yet.
- **Seed dates**: the seed is created relative to the first load. Once that Thursday's kickoff passes, the home has no next game: schedule one, or reset the data in `/dev`.

## 4. Backend

Not started. Built from the contract, `@repo/domain`, the contract tests and architecture.md.

## 5. Native app

Not started. Preceded by the throwaway Expo spike on a low-end Android phone.

## Decided while you were away

Choices made without you during the skeleton build. Each is cheap to change now.

- **Data path.** The skeleton first read browser-storage collections directly; it now goes through the typed API client to a mock server, as architecture.md section 10 describes.
- **The mock lets a player confirm their own Pix payment**, standing in for the provider's webhook. A cash payment still needs an admin.
- **A link-in guest acts with no account**: the invite link is their only credential, so the API accepts their answer without an actor as long as the profile is unclaimed.
- **An admin answering for someone is the policy override.** It is logged as an appended record and listed in the group settings.
- **Waitlist is derived, not stored.** An answer is only "in" or "out" with a time; confirmed and waitlisted come from the order of answers and the capacity. Dropping out and coming back sends you to the end of the line.
- **Match events carry a sequence number** (`seq`) besides the timestamp. Found by a test: two goals in the same millisecond made "undo" cancel the wrong one.
- **Naming a scorer after the fact** voids the score-only goal and appends a goal with the scorer in the same position, because the log is append-only.
- **Rating formula is a placeholder** (weighted blend of attributes, peers and results by amount of data), not OpenSkill. The screen depends only on its shape: a value plus weighted parts.
- **Entry policy editor is five switches** mapped onto the rule tree, not a free-form builder.
- **Invite links bypass the entry policy** and ask only for what the link itself requires (nothing, phone, or identity).
- **The entry policy binds by standing.** Trust rules (phone, identity, vouching, games, reliability) apply to guests and outsiders only; regular members answer only to the debt rule; admins are never gated.
- **A group-level invite leads to the group's next game.** With no game scheduled it says so and asks the person to come back.
- **Someone who joins by invite becomes a guest member of the group**, not a participant of that one session only.
- **The invite page shows the first names of who is already confirmed** to anyone holding the link. No profiles, group history or money are reachable from it.
- **A finished session cannot be reopened** from the board.
- **A claim attributes an existing goal; it never adds one.** Only a player of the scoring team can claim; a player who was in that match, or the organizer, confirms (since 2026-11-22, when the match has no lineup both mean anyone who was at the session); only the organizer rejects; a rejection wins over a confirmation.
- **Match length is a setting of the session** (it was a setting of the device until 2026-11-22). When time runs out the horn sounds and the clock says so; the match continues until someone ends it.
- **The court split charges everyone present an equal share**, monthly members included, once per session. Whether monthly members should be exempt is your call.
- **Monthly fees are charged per calendar month**, keyed by "YYYY-MM", so charging the same month twice is harmless.
- **Cup seeding is the order the teams were entered**, best first; the best seeds get the byes.
- **A hand-added guest who would fail the policy logs an override when the organizer confirms them**, every time. Accepting an applicant from discovery confirms them too, but logs no override.
- **Mock shortcuts written into tests are labelled "MOCK ONLY"** in the contract suite: a link-in guest acting with no session, and a player confirming their own Pix. The real API must not do either.
- **The knockout bracket is derived, never stored.** Only matches are rows; correcting an earlier result reopens the later rounds by itself. A drawn knockout match cannot finish until a decider says who goes through; the decider does not change the score.
- **Peer ratings are whole numbers from 1 to 5**, one per rater and player; rating again replaces the earlier one.
- **Profiles show the home group's numbers.** There is no cross-group career view yet.
- **Navigation**: the rail (tablet and up) holds Início, Peladas, Campeonatos, Caixa, A Tropa, Estatísticas, Descobrir, with Admin (managers only), Perfil and Configurações at its foot and the open/close toggle at its top. The phone bar holds Início, Peladas, Caixa, A Tropa and Mais, which lists the rest. Admin and Configurações are placeholders for now; Ranking is reached from the home screen.
- **URLs are in Portuguese** (`/app/pelada/…`, `/i/…` for invites, `/c/…` for public championships); code stays in English.
- **Base register everywhere except** the scoreboard, recap cards and the poll, which use the celebration register. Ledger, trust, discovery and settings never use it.
- **Board themes**: the board opens in Court (sunlight) with a toggle to Court Night.
- **Compiler flag dropped**: `noPropertyAccessFromIndexSignature` fought environment variables and route search params.
- **Formatter added**: Prettier (`pnpm format`), not part of the gate.
- **Seed content**: a Thursday society pelada in Flamengo with 19 people, six past sessions (one per way of logging a day), a futsal day nobody wrote down, a four-team cup and one neighbouring group. All names are invented.

Choices made while building sessions, teams and attributes (2026-11-22). Please veto any of them:

- **Attributes replace the 1 to 5 organizer rating.** There is one scale, 0 to 100. Teammates still rate in 1 to 5 stars, converted as 46, 58, 70, 82, 94.
- **Two numbers, named apart**: "Geral dos atributos" is what organizers set; "Nota" is the blend used for teams.
- **Results count as form**, around the attributes, so a star who wins half the games stays a star.
- **An unknown player balances as 70** and is shown as "no score".
- **Attribute weights inside each group and by position are my own numbers**, in the spirit of EA Sports and not copied from it. "Finalização" the detail is called "Conclusão", to differ from its group.
- **Organizers can set their own attributes**: they play too, and a sole organizer would otherwise have none.
- **Attributes are visible to the whole group**, like ratings. **Ties are visible to organizers only**, and so are the "knows nobody in this team" warnings.
- **With no teams saved, the balancer's suggestion is shown at once**, unsaved. The default is one game with benches; rotation is one tap away.
- **Friendship defaults to the middle setting**: it groups people only when that costs little balance.
- **Only goalkeepers get "also in another team"** on the board.
- **Recorded afterwards, a match after a rotation defaults to score only**, rather than a guessed lineup.
- **Who played is implicit**: logging a side's first substitution switches it from "whole squad played" to "starters and who came in".
- **Removing a line and discarding a match have undo, and neither asks first** (discarding asked first until the live-editing round).
- **Kits gained red and purple.**
- **Drag uses pointer events, with no library.** The one package added for this work is `@tanstack/react-table`, which you approved.
- **The drag ghost is positioned with `style.setProperty`**: a position that follows the pointer cannot be a class. It and the side panel's width (2026-11-25), which follows the pointer too, are the exceptions to the inline-style ban, and lint does not see them.
- **Trust change: "games played" in entry policies** also counts turning up to a finished session that has no recorded matches, one game per session.
- **Trust change: goals of a match with no lineup** can be claimed, and confirmed, by anyone who was at that session.
- **An outsider playing a session** sees its overview, matches and plain team lists; never players, attributes, ratings or the group's list of sessions.
- **The mock data version was bumped**, so data entered in the prototype before this change is replaced by a fresh seed.

Choices made in the live-editing round (2026-11-22). Please veto any of them:

- **Card order is separate from positions**: dragging a card up a list does not change where that player plays. Positions change on the pitch.
- **Our own drag engine, no library.** Pragmatic DnD, which the reference uses, would be a new dependency and needs your approval.
- **"Performance" is a new derived score** from 3 to 10 with a placeholder formula, shown only on match lineups and explained there.
- **No photos on cards**: generated avatars, as the spec says.
- **Flags are drawn for 16 countries**; others show their code (flag emoji do not render on Windows).
- **Birth date and country are optional**, edited by the player or an organizer. Minors' ages are never shown.
- **Discarding and ending a session match no longer ask**: they offer undo.
- **Pinning a column is per screen visit**, not saved and not shared.
- **Undo is hidden on the ledger**, buttons and shortcut: it would take back something out of sight, next to money.
- **A teenager's birth date is neither asked for nor shown** in the editor, organizers included.
- **The court board's theme applies to the whole page while it is open**, so its menus and panels match.
- **The mock data version was bumped again** (v5).
- **The caixa's mock data version is v8**: payments now go from one party to another, so older stored data reseeds.
- **Who owes whom is shown pair by pair by default**, as you would say it ("João deve R$ 60 ao Pedro"); "Simplificar dívidas" switches to the fewest payments.
- **The month button charges the next month once this one is done**, so fees can be charged in advance; it never charges a month twice.
- **Caixa settings live with the group, not per session**: a session uses its group's.

Choices made in the championship round (2026-11-22). Please veto any of them:

- **"Estilo Champions League" is the 2024 league phase**: one table, each team plays some rounds, the next places play a two-leg play-off. The old groups format is "Estilo Libertadores".
- **A W.O. is 3-0 by default** and counts in tables, never for scorers. Both teams absent is a loss for both.
- **A withdrawal's default rule is "by half"**: annul if the team played under half its games, otherwise W.O. the rest.
- **A tie nobody can break is never drawn by the app on its own**: the organizer draws lots, recorded with a reason.
- **Rulings and format changes are confirmed and are not undone by undo**: they are public; a ruling is taken back by a void ruling.
- **Changing the format is drafted with a preview before it applies**: the one exception to "no drafts".
- **Knockout games cannot be added by hand or re-paired**: the bracket decides them; only time and court move.
- **Times are the organizer's browser clock** until venues carry a timezone.
- **Championship rosters are confirmed writes**, not optimistic: the server may create games from them.
- **Choosing a bib takes off a picked colour**: a bib is a colour.
- **The mock data version was bumped again** (v6).

Choices made in the second championship round (2026-11-23). Please veto any of them:

- **Suspensions default to 3 yellows or a red for 1 game**, served by the team's next games with a result, lineup logged or not.
- **Yellows in a game where the same player saw red do not add up.** Cards of a replayed game still count.
- **A bye in a Swiss round is a win with no goals**, given to the lowest-placed team that has not had one.
- **A double elimination's grand final is replayed** when the lower-bracket team wins it (on by default, switchable).
- **Abandoning a game and its decision are not undone by undo**: the teams act on them; a different decision is a new one.
- **A roster over its maximum is refused; under its minimum is only a warning.** Registration closing never removes anyone.
- **Team hours follow the competition's time zone** (São Paulo by default); blackouts and absences are fixed periods.
- **History is visible to the teams, not on the public page.**
- **A new season copies the last season's stages, settings and rosters**; promotion and relegation come from the final ranking, and an unsettled tie blocks the next season until lots are drawn.
- **The mock data version was bumped again** (v7).
- **Bug fixed on the way**: a field removed by an edit (a postponed game's time, a team's colour) stayed on screen, because rows were merged instead of replaced. Rows from the API and optimistic writes are now whole.

Choices made in the discovery round (2026-11-25). Please veto any of them:

- **Descobrir is a feed with two tabs**: Vagas (what other groups need, newest first, invitations to you on top, filter chips) and Reforços (organizers only: who asked, call by call, and who said they are free). The tab, the filters and what is open in the panel are in the address.
- **A call has three kinds**: a player for a pelada, a player for one of the group's championship teams, or teams for a championship. A team enters through its captain, who names it; accepting creates the team with the captain on its bench, and the championship gives it games.
- **Joining a championship from a call makes you a guest of the group**, as an invite link does; championship rosters only take the group's people.
- **"Livre para jogar" is opt-in discovery**: a player posts days, times of day and area for two weeks, one post at a time. Only someone who posted can be invited by an organizer outside their groups; the player answers the invitation, and accepting has the same effect as an accepted application. Minors cannot post, apply across groups or be invited, and the mock refuses it.
- **The server now checks a call's policy** when someone applies (it trusted the screen before). An outsider is judged on the network card; for an outsider, "games" are days played, never more. Accepting stays the organizer's override, with nothing logged, as before.
- **What an organizer sees of an outsider**: position, foot, days played, show-up, groups, phone and identity checks, how many groups vouch for them, and their post. Never another group's attributes, ratings, ties or money.
- **On desktop the details open in a resizable panel at the right** (drag the edge, or arrow keys on it; double-click resets; the width is kept on this device). The list stays usable, so people can open one thing after another. Up to four people are compared side by side. Below 1024 px wide the panel is a bottom sheet, and picking people to compare gathers them behind a "Comparar" button instead of opening the sheet at every tap.
- **Members do not see their own group's pelada calls in the feed**: they answer in the session.
- **The feed is not virtualized or paged yet**: it is fine for the seed, and needs paging from the API before real volume.
- **The mock data version was bumped** (v10): new people from the Sunday group with a history, a summer championship open for teams, calls of every kind, five "free to play" posts, an invitation waiting on the goalkeeper persona and a teenager in the Sunday group.

## Outside the code

- [ ] Ask Asaas: individual subaccount holders, split on Pix, fees, lifting the evaluation limits
- [ ] Legal consultation (see the spec's pre-code checklist), including the no-custody question
- [ ] Verify the items marked Unverified in architecture.md
- [ ] Reconcile the spec's build-plan and pre-code-checklist sections with the build order above
