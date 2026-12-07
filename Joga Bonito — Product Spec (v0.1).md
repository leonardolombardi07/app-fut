# Joga Bonito — Product Spec (v0.1)

Nov 19, 2026 · @Leonardo Lombardi

## Summary

Joga Bonito (working name) is a soccer-native app that lets amateur organizers run peladas and championships with zero chasing, and turns every game into stats and bragging rights for players. It launches in Rio, free, and grows into a trusted network where groups find players, goalkeepers, opponents and courts.

The thesis: attendance, team draws and Pix are commodities that competitors already offer. We win on zero-install participation, AI-assisted operation and the best session-day experience, and we stay through a network moat — portable player history, trust signals and cross-group play that cannot be copied without density.

This spec records the decisions taken in the design interview of 2026-11-18. Each section states the decision first, then the reasoning that matters for building it. Where the product has since moved on, a **Superseded** note at that spot points to the section of `docs/architecture.md` that holds the current rule.

## Users and core loop

The organizer is the primary user and the one who adopts us; everyone else must be able to participate with zero friction, from any channel.

| Role | What they need | Hard rule |
| --- | --- | --- |
| Organizer (admin) | A confirmed, balanced, paid-up roster without chasing anyone | Can admin several groups; can always override any rule |
| Regular player | Know if there is a game, confirm, pay, see results and stats | Everything works from a link, no install, no signup wall |
| Guest player | Be added fast, play, pay | Can exist without an account; claims the profile later |
| Goalkeeper (often hired) | Get booked, get paid on time, build a reputation | Separate profile, rating, stats and payout |
| Venue | Fill its courts | First-class entity; claimed page later |

The core loop is **roster → teams → play → pay → stats**, for weekly, periodic or one-off sessions and for championships. Stats, ratings and bragging rights are built at the same time, not later — they are why players come back between games.

Links are channel-agnostic: WhatsApp is the most likely channel today, but nothing assumes it.

## Domain model

The Group is the root; the Match is the shared atom that sessions and championships both produce, so stats work identically everywhere.

&#91;embedded content: domain model · Group as root, Match as the shared atom\]

- **Player** is a global identity with a career across groups; a guest can exist without an account and claim the profile later.
- **Membership** carries the role (admin, regular, guest) and the group-specific rating. One user can admin several groups.
- **Session** is one match day: a pool of players, many teams formed and re-formed, many matches.
- **Lineup** is who actually played a match, and each match keeps its own: teams within a session are throwaway and change all night without changing history. A persistent **Team** (with staff roles such as coach) is referenced only when it adds meaning, as in championships.
- **Entry policy** is set per context (session, championship, open call): who can join and which trust signals they need.
- **Access is context-scoped**: an outside player or team sees the session or competition they are in, never the group's members, history, ledger or ratings.
- A player may sit on several teams in one competition when the organizer allows it.

> **Superseded** (architecture.md section 11, "Who plays a championship", and section 18, "Reforcos"): a player is on one roster per championship; lending a hand to another team is a reforco mark, never a second roster.)

## Trust, safety and moderation

"Verified" is not one badge but a set of signals that admins compose into entry policies, with an override always available. Safety matters especially in Brazil, where people do not want strangers in their games.

| Signal | How it is obtained | Proves |
| --- | --- | --- |
| Phone | OTP at signup, mandatory for any account | A reachable person |
| Identity | Document + selfie liveness via a KYC provider; AI guides capture | Who they claim to be |
| Vouched | A member of the group (or a trusted group) vouches, and is accountable | Someone known knows them |
| Experience | Games played, distinct groups | A real player, not a fresh account |
| Reliability | Show-up rate, late dropouts; collected from day one, private by default | They show up |

- **Policies compose signals**, e.g. "identity OR vouched, AND ≥10 games, AND reliability ≥85%". Payment status can be part of a policy.
- **Invite links are explicit exceptions**: limited-use, expiring, and the invited person signs up in seconds.
- **Admins can always override** their own policy, per person or per context; overrides are logged.
- **We store verification results, never documents**, and absorb the KYC cost. Nobody can pay to be verified.
- **Reliability stays private** but is usable indirectly (admins filtering for reliable players); the model allows making it public later.

Moderation has three tiers: **group bans** (local, private) → **network reports** (structured categories, only from co-present players, acting only on patterns from independent reporters) → **platform review** (human, AI-assisted triage, bans tied to verified identity). The reported person can respond and appeal, mutual reports after one session go to human review, reporters stay anonymous, and reports involving minors always get priority human review.

## Match data and session day

Every match is an append-only event log that starts as a single score and can grow to any detail; the session-day board is the most important screen in the product.

**Progressive enhancement of data**

- Minimum per day: how many goals there were, optionally whose, with no teams and no matches. It is the whole day's number, never added on top of the matches.
- Minimum per match: the result. One tap, by anyone with the role. It drives rotation and win-rate stats.
- Levels are never a mode to choose: they mix within a day and any of them can be completed later, with or without the minute.
- Optional detail: goals, assists, cards, fouls, goalkeeper saves, possession — any new stat type is a new event type, no schema change.
- Every event records its **source** (admin, scorekeeper, player claim, peer confirmation) and **status** (official, pending, rejected). The admin chooses which sources a context accepts and which need approval.

> **Superseded** (architecture.md sections 5 and 18): events carry a `source` and a `status`, and only official events count, but no setting chooses which sources a context accepts. Claims are their own events (`claim`, `confirm`, `reject`): anyone else on the pitch confirms, whoever operates the board confirms or rejects.)
- Post-session claims: players claim goals; a claim becomes official when the admin approves it or a co-present player confirms it.
- Data quality is visible (results only, partial, full) and rankings can weigh by it.

> **Superseded** (architecture.md section 18, "The logging review"): how complete a log is shows to organizers only, as the data assistant's score; statistics and rankings do not weigh by it.)
- Live views (e.g. a championship table) use managed real-time subscriptions, not hand-written WebSockets.
- In-app polls (best player, best goal) are configurable by the admin.

**Session-day board**

1. **Who is here.** The confirmed list is the present list by default; the admin fixes it in one quick pass. Check-in, QR and arrival order are optional extras.
2. **Teams.** The balancer runs on whoever is present and can re-run at any moment; the admin can simply say what changed ("Pedro and João left, rebalance").
3. **Play.** Huge timer and score, one tap to end a match, optional detail logging that adapts to how the group logs (simple scoring vs. detailed). Offline-first, high contrast, one-handed, multi-device sync, optional scoreboard mode on a tablet or TV.

> **Superseded** (architecture.md section 18, "Detail is derived, never chosen", and section 9): there is no simple or detailed mode; the level is read off the data. Offline-first and multi-device sync are intended, not built.)
4. **Wrap-up.** Summary, polls, claim prompts, who still owes, and a shareable recap card.

**A session (pelada)** has four areas: overview, matches, teams and players. Its venue, court, team size and match length start from defaults (the court's size, else the group's) and can differ every time.

> **Superseded** (architecture.md section 21, "How a group plays: the court says"): a group has no team size or format; both come from the court, with society seven a side as the one fallback.)

**Rotation** (designed 2026-11-22, still to be tested at a real pelada): the app never enforces a rule. After each match it proposes the next from the previous ones — winner stays, both out, remix, rematch, repeat an older match — showing who enters and who leaves, and the organizer picks or edits. With an exact head count and one match, none of this appears: two teams and a start button.

## Ratings and team balancing

All four rating sources are used and blended by confidence, and the result is fully transparent to every player — hiding ratings would fail because admins share them anyway.

| Source | Weight early on | Weight with data |
| --- | --- | --- |
| Admin rating (attributes, 0–100) | High (seeds newcomers) | Low |
| Peer rating (aggregated, anonymous, outliers trimmed) | High | Medium |
| Results-based skill (OpenSkill-style, mean + uncertainty) | Low | High |
| Stat-based (goals, assists, saves) | Low | Low to medium |

> **Superseded** (architecture.md section 18, "Skill and friendship", and section 26): peers are reviews (a 0-100 main score per reviewer, latest counts), results move a player around their attributes by a placeholder formula (not OpenSkill), and statistics do not feed the rating.)

- Weights come from the model's confidence, not a fixed date. Ratings are per group.
- Every player can open "How is my rating calculated?" and see the breakdown and trend. Admin overrides for a session ("injured today") are visible.
- Goalkeepers have a separate goalkeeper rating; outfield and goalkeeper level do not translate.

> **Superseded** (architecture.md section 18): not built. A membership has one rating; a goalkeeper's overall is read from the goalkeeping group of their attributes.)
- **Attributes follow the EA Sports structure**: six main groups (pace, shooting, passing, dribbling, defending, physical) plus goalkeeping. Seeing and editing the groups is the normal case; the details are one tap deeper and optional.

**The organizer decides the teams; the app assists.** Level and friendship are hard to put into numbers, so both are shown while deciding: every team side by side (lists or pitches, drag or tap between them), each average and its groups, and who knows or likes whom.

**Managing teams is live.** The board works like Trello: cards and columns drag, every change is saved and seen by the other organizers at once, and undo and redo cover it, as they do most of the app. Each team has a page with its lineup. Any two players can be compared, also from the board.

> **Superseded** (architecture.md section 19, "Ways back, without a history"): there is no undo and redo history. The way back is the opposite action in sight; a few one-tap removals offer "Desfazer".)

**A lineup is drawn on a real pitch** (green, marked), and a menu chooses what each player shows: performance in that match, rating, age, country, position, goals, games or an attribute group. Performance is explained from what was logged and never feeds the rating. A minor's age is never shown.

**The balancer is a constraint solver**, not "sort by rating":

- Balance total skill and positions (one goalkeeper per team, defenders spread).
- **Affinity**: newcomers and guests play with people they know — especially their inviter — using co-play history, invites, vouches and declared friendships. The admin tunes affinity against pure balance.
- Keep-together and keep-apart pairs; anti-panela penalty for repeated compositions.
- Natural-language constraints via AI, plus an explanation of why teams came out as they did.
- Generates options, the admin drags to adjust with live balance feedback, and each session reports how balanced it actually was.

## Championships

A competition is a graph of stages built from a few primitives, so any professional or amateur format — World Cup, Champions League league phase, Carioca, várzea weekend cup, internal pelada league — is a template, not code.

| Primitive | Options |
| --- | --- |
| Pairing generator | Round-robin (n legs), cross-group round-robin, Swiss / pot-based draw, knockout (single, double, triple elimination; legs; byes; seeding; third place), Page playoff, ladder, manual |
| Grouping | None, groups with seeded pots and separation constraints, cross-group |
| Match rules | Draw allowed, extra time, golden goal, penalties, aggregate, higher seed advances, replay |
| Points and tiebreakers | 3-1-0 or custom, shootout points, W.O. score; ordered tiebreakers incl. head-to-head mini-table, fair play, draw |
| Transitions | Ranking slots → next stage (best thirds, play-off band, consolation for losers, promotion, relegation, relegation playoff) |
| Awards | Trophies bound to a stage (e.g. best record in stage 1) |

- **Seasons chain competitions**, feeding next season's divisions.
- **Context is participants + policy**: internal (teams from one group, optionally drafted by the balancer), inter-group, open registration, leagues with divisions.
- **Registration**: captain registers by link, roster checked against the entry policy, fee by Pix per team or per player, waitlist, roster lock and optional transfer window; players on several teams allowed when the organizer says so.

> **Superseded** (architecture.md section 11): players are on one roster per championship. Registration today is sign-ups by the organizer, teams through open calls, a closing date with late-entry rulings, and roster limits; fees by Pix, a waitlist and a transfer window are not built.)
- **Scheduling is decoupled from pairing**: venue and time slots, reschedule flow, automatic forfeit rules.
- **Discipline**: card accumulation into automatic suspensions.
- **Public pages**: table, fixtures, top scorers, discipline, live matches; shareable and indexed.
- Engineering note: the most-tested module, with simulation tests running thousands of random tournaments per template. Evaluate open-source bracket libraries before writing our own.

## Money

We never hold anyone's money: a track-only ledger for everyone, plus opt-in Pix collection through a payment provider that settles straight into the payee's own account.

- **Ledger (everyone, free)**: fees for mensalistas and avulsos, court-cost split, debts carried across sessions, managed by the admin.
- **Pix collection (opt-in)**: a Pix charge per player, confirmed by webhook; Pix Automático for monthly fees; automatic reminders sent by the app, not by the organizer.

> **Superseded** (architecture.md section 16): Pix Automatico can only be received by a legal entity with a qualifying CNPJ, so monthly fees default to ordinary Pix charges on a schedule. No Pix collection is built; the caixa is track-only (section 20).)
- **Splits to every payee**: the organizer, a hired goalkeeper and, later, the venue each connect their own provider account; one session payment is split automatically. Goalkeepers see their earnings across all groups.
- **Payment status can feed entry policies** (e.g. overdue players cannot confirm), overridable like everything else.
- **No custody, ever.** A stored-balance wallet means issuing electronic money, which requires Central Bank authorization. If a concrete need appears (refunds as credit, prepaid credit, prizes, on-demand goalkeeper payouts), it goes through a regulated BaaS partner after legal review.
- Provider choice depends on sub-account support for individuals (CPF), since most organizers are not companies. The provider's per-Pix fee is passed through at cost at launch.

## Venues, notifications and AI

**Venues** are first-class from day one. At launch a venue is a Google Maps place (we keep the place ID plus our own data: courts, formats, the groups that play there). A claimed-venue product — page, availability, booking, Pix split to the venue, venue-run open sessions — is ready to switch on as the B2B side. We integrate with court-management software rather than compete with it.

> **Superseded** (architecture.md sections 21 and 25): a venue is our own record, shared by the groups that play there and edited with a log; its address and pin come from OpenStreetMap's geocoder or a tap on the map. `placeId` is kept but nothing fills it yet.)

**Notifications** are intents, not channels. The domain emits `confirm_request`, `waitlist_promoted`, `payment_due` and so on, each with a priority, and a router picks per user: native push → web push → WhatsApp direct message (important intents only, a deliberate cost) → SMS (critical fallback). Organizer broadcasts stay free: a share button produces a message and link for whatever channel the group uses. Users control channels and frequency; no marketing on paid channels.

**AI is an interface layer over a deterministic domain.** It turns intent into the same typed commands the buttons produce, shows a confirmation chip, and never owns rules or money.

| Moment | AI capability |
| --- | --- |
| Onboarding | Paste a WhatsApp list, spreadsheet or screenshot → roster with positions |
| Session day | Push-to-talk voice: "Azul venceu 2 a 1, gols do Pedro e do Léo"; on-device transcription where possible |
| Balancing | Natural-language constraints and explanations |
| Organizer assistant | Same commands and permissions as the UI, confirmation before messages, charges or policy changes |
| Content | Recaps and highlight cards in carioca slang |
| Trust and support | KYC capture guidance, report triage, fraud signals, first-line support with human handoff |

Guardrails: AI sees only what the acting user can see, never decides moderation outcomes, and uses small models for parsing with per-group budgets.

**Text vs schema principle**: structured where it is enforced (money, permissions, policies, minors, ratings, competition engine), text or JSON where it is interpreted (house rules in natural language, session narratives, voice transcripts, new stat types, organizer notes). Recurring text patterns get promoted to schema. Free text about people is personal data: admin-only by default and never used in moderation.

## Minors and compliance

Minors are allowed by design, under one rule: no stranger can ever reach a minor or invite them to a physical game. The ECA Digital (Lei 15.211/2025, in force since 2026-03-17) applies to products likely accessed by minors and ends self-declared age, so we are in scope either way ([Machado Meyer summary](https://www.machadomeyer.com.br/pt/inteligencia-juridica/publicacoes-ij/direito-digital/estatuto-digital-da-crianca-e-do-adolescente-lei-n-15-211-2025-entra-em-vigor-em-17-de-marco-de-2026)).

- **Teen accounts (13–17)**, modeled on Instagram Teen Account defaults: reliable age assurance (app-store age signal + our verification, no checkbox), never discoverable, joined only through an invite from a verified admin, no contact from adults outside their groups, profiles and rankings visible only inside the group, location never exposed, no Pix charges in their name (a linked guardian pays), guardian link required under 16 and optional at 16–17.
- **Under 13**: only through institution-led groups (soccer schools, youth leagues) where the institution and guardians hold the accounts.
- **LGPD**: verification results instead of documents, purpose and retention limits for reports and notes, access rights for every user.
- A lawyer specialising in digital law and LGPD reviews this before launch, together with payments and moderation.

## Technical architecture

The technical decisions were revised in the design interview of 2026-11-21 and now live in [docs/architecture.md](docs/architecture.md), which is the source of truth for architecture.

Main changes from v0.1 of this section: Neon Postgres replaces Supabase; clients never read the database directly (the API is the only door); authentication is self-hosted Better Auth; the client data layer is TanStack DB; the whole product UI is built on web against a mocked backend first, then the backend, then the native app as a full port.

## Business

The core is free forever and everything is free at launch; revenue comes later from payments, organizations and venues, never from taxing the network engine.

**Revenue, in order**

1. Small fee on Pix collected through the app (only where it saves the organizer work).
2. Organization Pro for championship and league organizers: advanced formats, branding, staff roles, exports.
3. Venues as the B2B side: claimed pages, slot filling, booking, demand data.
4. Organizer-chosen sponsorship on public championship pages, with optional revenue share. No ads in the player or session experience; no paid player tier at first.

**Competition** is crowded and feature parity is a commodity: Chega+ (team draws, attendance, finances; users angry about a paid change and slow support), Fechai (Pix collection, refunds, auto-repeat), Appito (peer ratings, court rental, find games), Sorteio de Times, PeladaOrg, Futebol Society, FutMatch, PeladaPRO, Boleiragem (championships first), and Goleiro de Aluguel for hired goalkeepers. None combines a trust layer, cross-group play under policies, and sessions and championships on one model.

**Wedge** (why organizers switch): no install for players; AI import of the WhatsApp list in seconds; the best session-day board; a free core that never gets paywalled after the fact; real support.

**Moat** (why they stay): portable player history, accumulated reliability, vouches and verification, and cross-group play that only works with local density.

**Go-to-market**: city by city, starting in Rio; win organizers group by group, starting with the founder's own pelada; switch on cross-group discovery in a region once density is enough.

**Exit thinking**: build to be valuable on its own. Brand partnerships come first (sponsored tournaments). Nike Inc. is not a realistic buyer — its Brazilian business is run by Grupo SBF's Fisia under a distribution deal extended to 2034 ([Meio & Mensagem](https://www.meioemensagem.com.br/marketing/grupo-sbf-distribuira-produtos-da-nike-no-brasil-ate-2034)), which makes SBF the more plausible strategic partner. Betting companies will knock; they clash with having minors on the platform.

## Team, build plan and metrics

One technical founder builds the whole product with AI agents, part-time at first; the missing piece is a community-side co-founder embedded in Rio's amateur soccer scene who owns organizer acquisition, community and support.

**North star: Weekly Played Sessions** — sessions that actually happened with at least one recorded result. Support metrics: organizer retention at 4 and 8 weeks, invite-opened → confirmed conversion, time from group creation to first session (target under 10 minutes), and share of sessions with more than results only.

**Build in vertical slices**, each shipped to real groups in Rio, starting with the founder's own:

| Slice | Hypothesis | Success bar |
| --- | --- | --- |
| 1. Group, invite links, AI import, confirmations, entry policies | Organizers leave the WhatsApp list if players need no install | ≥70% of invited players confirm via link; 4 sessions in a row without the WhatsApp list |
| 2. Session-day board and ledger | A one-hand board gets used during play | ≥80% of sessions record all results |
| 3. Ratings, stats, profiles, polls | Transparent ratings and stats bring players back between sessions | Profile or ranking opens between sessions; fewer blowouts |
| 4. Pix collection, reminders, payment policies | Automatic charging ends money chasing | More payments settled before the session; organizer stops manual reminders |
| 5. Championships | One engine serves championship organizers | One real championship run end to end with a public table |
| 6. Trust layer and cross-group discovery | Organizers fill gaps from other groups when trust signals exist | Open spots filled through the network within 24 hours |

**Kill rule**: if slice 1 fails with the founder's group and five others, stop and rethink before building slice 2.

> **Superseded** (architecture.md section 2): the build order changed: the whole product UI was built on web against a mocked backend first, then the backend, then the native app. Slices are not shipped to real groups one by one.)

## Name and brand

"Joga Bonito" is the working name, with no brand investment until a trademark lawyer clears it; the risk is high because Nike relaunched the name commercially in 2026.

| Check | Finding |
| --- | --- |
| INPI, radical search "joga bonito" (12 results; 11 reviewed) | Nike's 2005 filings (classes 25, 28, 41) extinct or archived; a 2010 filer's marks in classes 9, 35, 38, 41, 42, 45 all extinct; active marks only in class 32 (beverages, 2015) and class 25 (clothing/accessories, 2022) |
| Our classes (9, 41, 42, 35) | No active registration found |
| Nike's current use | Nike Air Max Joga Bonito "R9" released 2026-07-02, more colorways through holiday 2026 ([Sneaker News](https://sneakernews.com/2026/10/26/nike-air-max-joga-bonito-camo-iq0217-900/)) — strengthens a well-known-mark claim (LPI art. 126) |
| App stores | A small "JogaBonito" team app exists |

- Merchandise under the exact name is blocked by the active class 25 mark.
- Backups ready to swap in: **Fominha** (no soccer app found under the name), **Tabelinha** (the one-two between people who know each other — the product thesis), **Firula**. Not yet checked at INPI.
- Naming criteria: clear at INPI in 9/41/42, ownable domain and handles, works in a sentence ("confirma no \_\_\_"), not tied to a format or channel, short, fits organizers and players.
- Until cleared: no store listing or ads under the name; private test builds only. The visual direction is deliberately close to Nike's style and to the 2006 campaign mood, which adds trade-dress and unfair-competition risk on top of the name: include the landing page in the legal review.

## Design system

One identity with two registers — a calm, clear base for operating and an expressive layer reserved for celebrations — built on platform-native UI, one token source, and guardrails that AI agents cannot skip.

| Area | Decision |
| --- | --- |
| Personality | Base register: "the referee everyone respects" (clear, fast, fair). Celebration register: "the resenha" (recaps, goals, achievements, rankings, polls). Never playful near money, trust, safety, minors or moderation |
| Foundation | Web: shadcn/ui on Base UI + Tailwind v4. Native: Expo UI (SwiftUI / Jetpack Compose) for system controls; custom React Native views + Reanimated + Skia, styled with Unistyles 3, for signature surfaces. Platform conventions over identical pixels |
| Tokens | `packages/design-tokens` in DTCG JSON → CSS variables and Tailwind theme (web), typed Unistyles theme and native color assets (app). OKLCH primitives → semantic → component tiers; screens use semantic tokens only |
| Themes | Light, Dark, Court (sunlight, AAA contrast, heavier type, bigger targets), Court Night (floodlit, low glare). OS contrast and bold-text settings honored on top. Contrast of every pair checked in CI |
| Team colors | Free color picker with bib presets; persistent teams get primary and secondary kits. A deterministic color engine adapts each color per theme, detects clashes per match (perceptual distance + color-blindness simulation) and switches to the away kit or nudges the shade. Team identity never relies on color alone |
| Typography | System fonts for the base register; one licensed condensed display face for scoreboards and celebrations; tabular numerals; Intl formats (R$ 30,00, 21h30); semantic scale mapped to native text styles with full Dynamic Type; raised floor in Court themes |
| Space and ergonomics | 4-point semantic scale; targets 44 pt / 48 dp base, 64 pt+ on the court, 80 pt+ for primary game actions; thumb-zone layout; comfortable, compact and court density by screen type; flat surfaces, minimal elevation; tablet and desktop layouts |
| Pitch and player markers | A pitch is always green with white markings, in every theme. Position pills and rating boxes on team cards are green; performance uses three bands and always shows the number |
| Screen sizes | Designed for phones and for large screens alike: a rail with every area on desktops, boards at full height, two and three columns where content allows |
| Feedback | Motion, haptic and sound tokens per event; quiet motion in the base register; haptics on every session-day action; end-of-time horn; undo instead of confirmations except for money and irreversible actions; reduced-motion fallbacks |
| States | Skeletons, actionable empty states, non-blocking offline with a queue indicator, pending markers, quiet conflict notes, inline recoverable errors, one status badge, disabled-with-reason. Every component ships with all states. No optimism for money or trust |
| Voice | Native pt-BR with ICU message keys; national football slang by default, regional terms by user region; never shame players; AI-generated content follows the same guide |
| Visual vocabulary | One icon set plus platform icons for system controls and a custom football set; generated avatars and crests; no public photos of minors; one shared field spec; no stock or pro-player imagery; data-generated recap cards; one chart style |
| Accessibility | WCAG 2.2 AA everywhere, AAA contrast on court; labels in natural Portuguese; live score announcements; accessible equivalents for field, brackets and charts; full text scaling; no gesture-only actions; CI checks, per-component checklist, manual passes, real-user testing |
| Governance | Code is the source of truth; dev-only component catalogs in each app instead of Storybook, also used as visual-regression fixtures (Playwright, Maestro); lint bans raw colors, sizes, spacing and strings; design system packaged as an agent skill plus repo rules; colocate then promote; versioned tokens with codemods |

> **Superseded**, Team colors row (architecture.md section 18, "Teams now and lineups then are different data"): there are no bibs. A team has up to three shirts, the first worn by default and the next on a clash with the other side's (`wornAgainst`); a match keeps the shirt each side wore. No per-theme colour engine is built.)
>
> **Superseded**, Feedback row (architecture.md section 19): no undo history. What cannot be redone by hand asks first; only one-tap removals that lose real work offer "Desfazer".)
>
> **Superseded**, Visual vocabulary row (architecture.md section 18, "A player's photo"): adults may have a photo and teams and groups a picture; initials show where there is none. Minors never have a photo.)

**Visual direction** (settled 2026-11-20 with the [web landing page](https://claude.ai/artifact/UUFAJvu3CcxYdsDr4HFCpT)): the trusted surfaces follow a clean athletic-editorial style in the spirit of Nike's site, and the player-facing surfaces carry a restrained touch of the 2006 "Joga Bonito" pirate-broadcast mood.

|  | Base register (trust) | Celebration register (player) |
| --- | --- | --- |
| Where | Navigation, onboarding, lists, Pix and ledger, policies, championship admin, settings, footer | Scoreboard, recaps (resenha), achievements, rankings, polls, the "para quem joga" moments |
| Color | White, near-black #111111, greys #F5F5F5 / #707072; no accent | Dark #111111 surfaces with faint scanlines; **volt green #CCFF00** as the one accent |
| Type | Condensed uppercase headlines (Barlow Condensed 900 as placeholder), system sans for body | Stencil display (Big Shoulders Stencil), teletext labels and digits (VT323), at most one handwritten line per screen (Sedgwick Ave Display) |
| Shape | Pill buttons, flat cards, full-bleed photography | Hard offset shadow in volt, cards tilted 1–2°, "\[ CHYRON \]" labels, "● AO VIVO" |
| Rule | Never volt, graffiti or tilt near money, trust, safety, minors | Volt only on dark surfaces or as a fill under black text (it fails as text on white) |

Resolved taste decisions: the brand accent is volt green #CCFF00; display faces are a condensed sans for the base and stencil plus teletext for celebrations (final licensed faces to be chosen; current ones are free placeholders). Never used: Nike's logo, proprietary typefaces, the original "Joga Bonito" lettering, or photos of professional players.

## Pre-code checklist and open items

Six checks come before any production code; one legal consultation covers most of them.

> **Superseded** (architecture.md section 2): the prototype was built before these checks. The legal consultation and the Expo spike still come before a public launch and the native build; see the roadmap's "Outside the code".)

- [ ] Legal consultation (digital law, LGPD, fintech, trademark): no-custody payment structure, ECA Digital teen accounts, moderation and report retention, terms of use, and the Joga Bonito trademark question including Nike's 2026 use.
- [ ] Founder's existing obligations reviewed with counsel: IP ownership of side work, confidentiality, and any limits on recruiting co-founders or early hires.
- [ ] Clean separation from day one: personal machine, accounts, repos and AI subscriptions; no code, prompts or tools from any client or employer.
- [ ] Separate company for the product once it has users' data, revenue or a co-founder (ask the accountant about timing and tax).
- [ ] Technical spike: session-day board in Expo on a low-end Android phone, including offline logging and push-to-talk voice.
- [ ] Review the 7Fut code for parts worth porting (lineup and field visualization); the Firestore data layer is replaced.

**Open items**

- Rotation on session day — designed and prototyped; test at a real pelada.
- Payment provider selection (sub-accounts for individuals, splits, Pix Automático).
- KYC provider selection and gov.br login as a cheaper alternative.
- Co-founder search in Rio's organizer community.
- Final name, after clearance.
