# Large opportunities (C26.5)

2026-12-12. Analysis only, from `staging` at `59f29c8`; no code changed, nothing run. Read: `AGENTS.md`, `docs/architecture.md`, `docs/roadmap.md`, `docs/backlog.csv`, `docs/backend.md` ("Agents"), the product spec, `apps/web/src/lib/screens.ts`, `packages/domain/src/contract.ts` and `queries.ts`, and the pt-BR messages. Facts about the outside world (Pix rules, WhatsApp pricing, iOS push) are from general knowledge, not checked against a primary source today; each is marked **to verify**. No market number is invented.

The people of this report. Those of architecture.md stay who they are: **Ana** organizes Quinta, **Bruno** plays there, **Carlos** is a keeper hired from outside, **Edu** plays only in Sabado. Added: **Tiago** keeps Quinta's caixa, **Fabio** comes as a guest, **Seu Jorge** owns a society venue with three courts, **Renata** runs a neighbourhood cup, **Marcia** is the mother of **Theo** (15), **Lia** moved to Rio last month.

## The one finding behind all the others

The app is deep where the week is short. It holds an unusually complete record (answers, presence, lineups, events, money, reviews, careers, venues) and a rule engine most competitors do not have, but **nothing ever leaves it**: no push, no email, no message. The roadmap says it in one line ("notifications of any kind outside the app": not built; "reminders are a button"; no worker). So the week of a pelada still runs in the WhatsApp group and the bank app, and this app is a place Ana must remember to open and persuade nineteen people to open. Every opportunity below either closes that gap or depends on it being closed. That is why the first two are about the week and the money, and not about anything new.

## 1. The large opportunities, best first

### 1.1 The week that runs itself

**Before.** Monday: Ana creates Thursday's pelada by hand (the form starts from the usual day, `create.session.from.usual`, but she must do it). She pastes the link in the group. Tuesday: eleven answered; she opens the home, reads "8 pessoas ainda não responderam" and taps "Mandar link", which shares the same link to the same group again. Wednesday night Bruno drops out; nobody on the waiting list knows they are in until they open the app. Thursday 17h she is two short and asks in three other WhatsApp groups. After the game she must remember to finish the day, open the vote, charge the drop-ins. Each step exists as a screen. None happens without her.

**After.** Ana sets Quinta once: "open the list Monday 9h, close Thursday 12h, ask for reinforcements below 12, finish and charge at 23h". Monday at 9h the pelada exists and each member gets one message with two buttons. Wednesday night the app tells the first on the waiting list "você entrou" the moment Bruno leaves. Thursday at noon it tells Ana "faltam 2: abrir vaga em Descobrir?" with the call pre-filled. At 23h the day is finished, the court split is recorded, the vote is open and each player gets "resenha, vote no craque, você deve R$ 28". Ana's week becomes three taps of approval.

**Why this app.** The schedule has every input already: `Group.slots` and `setMainSlot` (usual days), the derived waiting list (`rosterOf`), `finishSession` recording the court split by itself, `chargeDropIns` and `chargeMonthly` idempotent by month, polls with `poll-close.ts`, open calls. The spec already models notifications as intents with a router. The architecture already plans the outbox and worker (section 4, section 14). Commands are idempotent on a caller id, so a job is just an actor sending commands.

**What it takes.**
1. The worker and a Postgres queue (already an open decision in architecture.md section 17). This is the gate; it also forces the move off Vercel functions the record already expects.
2. A `GroupAutomation` setting per usual day (when the list opens and closes, the reinforcement threshold, finish-and-charge), edited in the pelada settings sheet. Jobs send existing commands as a system actor on behalf of the group, logged like an agent's.
3. Intents as domain events from the outbox (`confirm_request`, `waitlist_promoted`, `spot_open`, `payment_due`, `result_ready`), and a router with three channels in this order: web push (the manifest route exists; a service worker arrives with stage E), email (needs the sending domain already on the roadmap), and the **organizer-sent WhatsApp fallback**: where a person has no channel, Ana's to-do shows a `wa.me` button per person that opens their chat with the message written (their contact is already readable by her at the `groups` audience). No WhatsApp Business API at first.
4. Per-person preferences (the hidden notification switches already exist as screens, `@/lib/unfinished`).

**Money and network.** Earns nothing directly. It is what makes Weekly Played Sessions and organizer retention move, and what every paid thing later stands on: a charge nobody is told about is not collected. Mechanism for growth: each message carries the link, so the app is opened by players weekly without Ana pushing.

**Risks.** iOS delivers web push only to a site installed on the home screen (**to verify** current behaviour), so push alone will not reach most players: email and the WhatsApp fallback are not optional. WhatsApp Business API charges per conversation and requires approved templates and opt-in (**to verify** prices); do not start there. LGPD: a notification is processing for the service the person joined, but channel consent and an unsubscribe on every message are required; nothing to a minor's own contact (the domain already refuses to store it). Automation that charges people must be confirmed by a human the first times: default "propose, Ana approves", never silent money.

**Proof.** Share of sessions created by the schedule; answers within 24h of the first message; time from a drop-out to the waiting list filling; share of finished days with a result and a charge recorded the same night; Ana's own actions per week falling.

### 1.2 Pix that closes itself, in three steps, never holding money

**Before.** Tiago charges the month: 14 fees of R$ 80. The app shows who owes. Each player opens their bank, finds Tiago's key in an old WhatsApp message, types 80, pays, sends a screenshot to the group. Tiago matches screenshots to names and marks each paid. C24.8 improves one step (Bruno taps "Paguei", Tiago confirms), but the key, the amount and the matching still live outside. Nowhere in the domain is there a Pix key: `PaymentMethod` is only a label.

**After, step A (no provider).** Quinta's caixa has a Pix key. Bruno's "Você deve R$ 80" shows "Copiar Pix": a copia-e-cola code with the key, the exact amount and an identifier of the charge, and a QR for whoever is beside him. He pays in his bank and taps "Paguei"; the claim already names the fee. Tiago opens "Conferir": pending claims listed against his bank statement order, "confirmar todos" after a look. The `wa.me` nudge of 1.1 carries the same code.

**Step B (still no provider, no custody).** Tiago exports his bank's statement (or connects the account read-only through an Open Finance aggregator) and the app proposes matches: by the charge identifier where the bank shows it, else by amount and payer name. He approves; confirmed claims and payments are written by the existing commands.

**Step C (a provider).** Charges are created at a provider; its webhook confirms the same claim (architecture.md section 20 already says "a provider confirms the same record"). Payees: the venue for the court (1.5), Carlos for his fee, the organizer for the rest.

**Why this app.** The ledger is the hard part and it is done: zero-sum postings, charges, claims with one decision, court split, pools, reversal, visibility rules, money tests back in CI, dry-run and signed confirmation for agents. Step A is a pure function and a field; it changes no money rule.

**What it takes.** A: `pixKey` on the group's ledger settings (read by members only, rule 1; advise a random key so no CPF or phone is published to the group); a pure `pixPayload(key, name, city, amount, txid)` in `@repo/domain` (the static BR Code is a public format with a checksum; **to verify** against the Central Bank's manual, including the identifier's length and that banks show it to the receiver); "Copiar Pix" on every owed line and in the claim sheet; a batch confirm command or a loop of `confirmPaymentClaim`. B: a statement parser per bank format, or the aggregator behind a port; a matching projection; nothing new in the ledger. C: the payments port of architecture.md section 10, the "connect to receive" step, refunds decided first (section 16).

**Money.** A and B earn nothing and are the best retention feature in the product: the treasurer's hour a month disappears. C is where a fee is possible, and only "where it saves the organizer work" (the spec). Honest mechanism: the provider charges per Pix; the app adds a small amount per paid charge or absorbs it at first. Whether individuals will accept a fee on a R$ 28 court share is unknown and is the thing to measure in step A: the share of charges paid through "Copiar Pix" tells how much volume would ever pass through C.

**Risks.** Step C makes the product a participant in payments: no custody ever (already decided), a provider whose model counsel accepts, every payee onboarded and verified. Organizers are individuals: Pix Automatico is closed to them (section 16), and some will not want hundreds of small Pix on a personal account. Step B reads a person's bank statement: purpose limited to matching, lines not matched are discarded, never stored; an aggregator is a new operator under LGPD and costs per connection (**to measure**). A wrong automatic match is a trust failure: B proposes, a person approves; only C confirms by itself. Never optimistic, never the celebration register (AGENTS.md).

**Proof.** Share of charges paid via the code; median days from charge to confirmed; claims confirmed per minute of treasurer time; open debt per group at month end.

### 1.3 Championships as the growth engine and the first thing sold

**Before.** Renata runs a 12-team neighbourhood cup: a spreadsheet, a WhatsApp group of captains, registration fees by Pix to her account, results posted as photos of a sheet. 150 players, none of whom can see the table without asking.

**After.** Renata creates the cup, publishes its address, and each captain gets a registration link: roster, fee, deadline. The public page (`/c/...`) is the cup's home: table, bracket, scorers, the next round, live scores on game day, the sponsor's mark she sold to the local bakery. Each game ends with a result image in the celebration register that captains post. Every player on a roster sees "este é você?" and claims a profile that already has goals in it.

**Why this app.** The engine is the deepest thing in the repository: stages as data, leagues, knockouts, Swiss, double elimination, divisions with promotion and relegation, deciders, rulings, suspensions, walkovers, assisted scheduling (`auto-schedule.ts`), referees assigned evenly, registration windows, a public page served by a named query, calls for teams and players. A championship game is played on the same board as a pelada's match. Competitors that do championships do not have the pelada; those with the pelada do not have this.

**What it takes.** (1) Captain-led registration: a link per team, the captain fills the roster (`changeCompetitionPlayers` under a team-scoped permission), a team fee as a charge in the championship's caixa. (2) Finish what the roadmap lists: an open championship's games cannot be operated; a referee's own view; the result share image; the TV scoreboard for a cup game; several phases. (3) Live public page: the public channel already decided for stage D2. (4) A sponsor block on the public page: an image, a name, a link, chosen by the organizer. (5) "Turn this team into a group": one tap from a team page to a group with the roster as Players, the on-ramp to peladas.

**Money and network.** This is the plausible first revenue (the spec's Organization Pro): championship organizers already handle money (fees, referees, trophies) and already sell sponsorship. Charge per championship above a free size, not per month: a cup is an event. Network mechanism, stated plainly: one organizer brings a hundred or more named players to a public page with their own numbers; some share claim. Peladas grow one group at a time; cups grow a neighbourhood at a time.

**Risks.** Public pages name people: the whitelist (`public-view.ts`) must stay the only door, and a minor on a public roster needs the legal answer before open sign-up (the roadmap's consultation). Sponsorship never from betting companies (the spec; minors). A paywall after the fact breaks the spec's promise: decide what is Pro before anyone depends on it free. Championship organizers are demanding and seasonal; support load is real for one founder.

**Proof.** Players per championship who claim a profile within 30 days; share of teams that become groups; public page visits per game day; one organizer who pays.

### 1.4 The boleiro's card: the career as something people show

**Before.** Bruno has 41 days, 23 goals, a 6-win streak and a "parceiro ideal" in the app. He sees it on "Você em 2026" and on the group home's pulse. He shows nobody, because there is nothing to show: sharing exists for a day and for lineups, not for a person or a season.

**After.** In December each player gets "Sua temporada 2026": five cards (days played, goals and assists, best night, the duo, the streak), drawn in the celebration register, one tap to WhatsApp status or Instagram stories, with the group's name and a link. The group gets its own ("A temporada da Quinta"). Through the year, a milestone (100th day, a record broken; `home.pulse.run.record` already detects it) produces one card. Fabio, a guest with no account, gets his card through the invite link and claims his profile to keep it.

**Why this app.** The facts are served already: `career` (every group, the ones left included), `groupStats`, `groupForm`, `groupBonds`, `group-awards.ts`, `best-of.ts`, `recap.ts`. The image pipeline exists (the share sheet draws images; the `og` route renders pictures on the server). Person and Player makes the career follow the person. It is the spec's moat ("portable player history") turned from a stored thing into a seen thing.

**What it takes.** A `seasonCard` named query (facts only); card templates in the existing share renderer; a share entry on Você and on the group home; milestones as intents once 1.1 exists. Rule to write down first: a card carries **facts only** (days, goals, results), never a group's opinion (attributes, Nota, reviews: "a group's assessments never leave the group"), and names another person only if that person is in the same group and the card is shared by its owner; a public link to a card shows the owner alone.

**Money and network.** No revenue. It is the cheapest growth loop available: each card is an advertisement made by a user, addressed to people who play football with them. The honest uncertainty is whether amateur players post statistics; one group in one December answers it for the cost of a week. It is also what the achievements on the "not built" list should become: moments that produce a card, not a badge cabinet.

**Risks.** Sharing a duo or a rivalry publishes another person's data: keep the rule above. Minors never on a card that leaves the group. Shaming ("pior aproveitamento") is against the voice; cards are only ever flattering or funny about oneself.

**Proof.** Share of active players who open their card; share who export it; sign-ins and claims arriving from a card's link.

### 1.5 The court paid at source: the venue as payee, then as customer

**Before.** Seu Jorge rents Thursday 20h to Quinta for R$ 420 a month. Ana pays him from her own account on the 5th and spends the month collecting it back. When four people stop coming, the gap is hers. Seu Jorge keeps his agenda in a notebook and learns on Thursday that Tuesday 22h will be empty again. Lia, new in the city, wants to play this week and knows nobody: Descobrir shows calls from closed groups, which rarely invite a stranger.

**After.** Seu Jorge claims his venue. Quinta's weekly slot is a booking series with a price. Each present player's court share is a Pix **to the venue**, not to Ana; the caixa shows the court as settled by its payers and Ana never fronts it. Seu Jorge sees which slots are paid, which groups are thinning (he reads only occupancy and payment, never a group's people), and his empty Tuesday 22h becomes a **pelada aberta** he runs: 14 places, R$ 25 a head paid to hold the place, entry by trust signals. Lia finds it in Descobrir by distance, pays, plays, and is in the network with one day and a show-up rate.

**Why this app.** The venue is already an app of its own (architecture.md section 25): clubs and managers, rates as a list with `priceOf`, bookings with series and clash rules, the agenda's one projection (`occupancyOf`), venue media, the map. The court split (`court-split.ts`) already computes each person's part and who is left out. Entry policies and the network card already judge a stranger. An open session is a session whose group is the venue's own: one model.

**What it takes.** The claim flow (not built); bookings opened in production (`OPEN_BOOKINGS`); a booking's price as the pelada's court cost (listed as not built); step C of 1.2 with the venue as the first payee type, which is the easy one: a company with a CNPJ, one onboarding serving many groups, and eligible for recurring Pix where organizers are not (section 16); a venue-owned group for open sessions; search by distance (PostGIS is already the plan); a public venue page.

**Money and network.** This is the B2B side with a real mechanism: the venue already pays to receive money and loses money on empty hours and on defaults. Options, in 3. It also removes the organizer's largest personal risk, which no competitor that only records can do. Growth: a venue brings every group that plays there, the densest acquisition there is.

**Risks.** Venues with management software will not change agenda: integrate or import (the spec says so), and start with venues that run on a notebook. Paying strangers into a game is where no-shows, refunds and disputes live: refunds must be designed with the provider first. A venue reading groups: only what rule 3 and the booking rules allow; "which groups are thinning" must stay occupancy, never people. A pelada aberta is where an adult stranger meets others in person: the trust and moderation tiers of the spec (reports, bans) are a precondition, not a later polish, and minors stay out entirely.

**Proof.** Venues claimed; share of a venue's slots visible in the agenda; court value paid at source per month; occupancy of slots offered as open sessions; newcomers who play a second time.

### 1.6 "Faltou um": reinforcements and keepers that arrive in an hour

**Before.** Thursday 17h, Quinta has no keeper. Ana opens a call; Carlos would take it, but nothing tells him: he sees it only if he opens Descobrir. She ends up phoning the keeper she always phones.

**After.** The call reaches free keepers within range at once (1.1's `spot_open`), ordered by distance and show-up. Carlos accepts from the notification, with his one counter-offer. After the game Ana rates the job in two taps; Carlos's public keeper card ("Carlos, goleiro: 63 jogos contratados, 98% de presença, 9 grupos") is a link he puts in his own WhatsApp profile, and organizers who are not on the app hire him through it.

**Why this app.** Calls, applications with one fixed counter-offer, the booked place outside the waiting line, `freePlayers`, `keeperJob`, the keeper's agenda, the network card with `booked` and `reliability`, entry policies including `minReliability`: all built. The missing pieces are the ones section 22 lists: notifications, the group rating a hired keeper, a default price, the payout.

**What it takes.** Notifications (1.1); distance on `freePlayers` and the feed; a keeper's default price and usual area; a job review (facts for the network card: hired, showed up, would hire again; not the group's Nota, which stays in the group); the public keeper card as a published page (rule 3 extended by the keeper's own choice); the payout with 1.2 C.

**Money and network.** A take on a keeper's fee is small and easy to bypass in cash: do not plan revenue here. The value is supply-led growth: keepers are few, play for many groups, and have a reason to bring organizers to the app. A marketplace with no density is an empty room; with one group in production this waits for the city to have some, but the keeper card can come first because it works with one keeper.

**Risks.** Density (above). A public card is the person's choice and reversible. Paying a person for work repeatedly raises a labour-law question nobody has asked yet: for counsel, one line.

**Proof.** Time from a call to a confirmed keeper; share of calls filled; keepers with a card; organizers arriving from a card.

### 1.7 The assistant: paste, speak, ask, on rails that already exist

**Before.** Ana's first ten minutes: typing 22 names. Her Thursday: logging goals one-handed between games, or not at all (most days end as a tally, which the model rightly allows). Her question on Friday, "quem não paga há dois meses?", is three screens away.

**After.** She pastes the WhatsApp list ("1. Pedro 2. Léo (G) 3. ...") and gets a roster with positions, and next week the same paste sets who is in. At the pitch she holds a button: "Azul 2 a 1, gols do Pedro e do Léo"; the app shows the lines it will record and she confirms. On Friday she asks and gets the answer with the charge button under it.

**Why this app.** This is the part of the code competitors would need a year to match: every write is a self-describing command (`command-docs.ts` with money, trust and destructive flags), dry-run returns the exact effect, flagged commands need a signed confirmation bound to the person and the effect, named queries answer as the caller, and there is an MCP endpoint with OAuth. An in-app assistant is a client of rails that are already safe; a model can only propose.

**What it takes.** A small-model parser for the list (the spec's wedge, not built; much of it is not even a model: the numbered list is regular); a voice capture to text to `recordMatch` dry-run on the board; a chat surface that calls named queries and proposes commands; per-group budgets; the first real connector test (never tried, roadmap).

**Money and network.** Saves the first ten minutes (the spec's target for creation to first session) and raises "sessions with more than a result", which is what makes statistics, cards and recaps exist at all. Could be the content of a paid organizer tier later, but selling it early would tax the wedge.

**Risks.** Names and money sent to a model provider: an operator under LGPD, likely an international transfer; text about people is personal data (the spec already restricts it). Cost per group is real: budgets from day one. Connectors for general assistants are a niche among pelada organizers; build the in-app surface on the same rails and treat the connector as a free by-product.

**Proof.** Time from group creation to first session; share of days logged with events; assistant proposals confirmed without edit.

## 2. UX: the ten highest-value improvements to what exists

1. **Invite link** (`/i/...`). Fabio taps the link in the group and meets a Google sign-in before he can say "vou". Change: answer first with a name, bound to the browser (the model's guest), and ask for the account only when something needs it, as architecture.md section 6 intends; C21.15 goes the other way and costs the spec's main wedge.
2. **Group home, "Para resolver"**. Ana reads "8 pessoas ainda não responderam" and "Mandar link" shares one link to everyone. Change: the to-do opens the eight names, each with a `wa.me` button and one "copiar mensagem para o grupo" that names them.
3. **Pelada page, the list**. The group thinks in the numbered WhatsApp list. Change: "Copiar lista" writes the classic text (confirmed in order, waiting list, keepers, the link), beside the existing day and lineup shares.
4. **Caixa, a player's own line**. Bruno sees what he owes and nothing to pay it with. Change: the Pix key and "Copiar Pix" on the owed line (1.2 A), with "Paguei" right after.
5. **Caixa, for the group**. Members suspect a caixa they cannot read at a glance. Change: a monthly "Prestação de contas" share (in, out, pot balance, the three biggest expenses) in the base register, one tap to the group; it uses `groupMoney` and the visibility rule as they are.
6. **Caixa, "Conferir"**. Tiago confirms claims one by one. Change: pending claims as one checklist ordered by time with "confirmar selecionados".
7. **Session-day board, ending the day**. Ana closes the last game and forgets finish, vote and charge. Change: the wrap step ends on one screen with three switches already on (finish, open the vote, charge drop-ins) and one button.
8. **Recap** (`/resenha`). The result leaves the app as text or a table image. Change: a "craque do dia" card and a final-table card in the celebration register, sized for stories, with the link.
9. **Você, in no group** (`/app/voce`, newcomer). Lia signs in and reads "Procurar onde jogar", which leads to calls she may not be offered. Change: say what exists near her (venues, published championships, open calls) and let her post "estou livre" from that screen in one step.
10. **Venue page, "Este local é seu?"**. Seu Jorge reads "Em breve". Change: a form that takes his name, role and contact and tells him what happens next; it costs one command and starts the list of venues to call.

## 3. Business

**Who would pay, for what, when.**

| Who | For what | When it becomes true |
| --- | --- | --- |
| Championship organizer | Registration, a public page with a sponsor, more teams, staff, exports | After 1.3's registration and live page; the earliest |
| Venue | Being paid at source and reconciled per group; filling empty hours | After a provider and the claim flow (1.5) |
| Pelada organizer | Nothing for the core, ever (the spec). Possibly automation at volume or the assistant | Not before the network exists; maybe never |
| Player | Nothing | Never at first (the spec) |
| Sponsor or brand | A cup's page, a sponsored tournament | When public pages have an audience that can be counted |

**Three models compared.**

| Model | Needs from the product | Earns when | Damages |
| --- | --- | --- | --- |
| **A. Take on payments** (per paid charge, or on court value paid to venues) | A provider, onboarding of payees, refunds, support for money problems, counsel on the no-custody design | Volume is high and people pay through the app, not beside it | Trust if the fee is felt on small amounts; pushes payers back to plain Pix; puts a one-person company in a regulated flow early |
| **B. Per organization** (per championship, per venue per month) | 1.3 and 1.5 complete enough to be depended on; invoicing; a clear free limit | The first organizer or venue depends on it; independent of density | Little, if the free limit is set before anyone uses the paid part; a paywall added later breaks the spec's promise |
| **C. Sponsorship** (organizer-chosen marks on public pages, sponsored cups, revenue shared) | Public pages with measurable visits; a sales effort, which is a person, not code | An audience exists in one city | The calm register and the no-ads promise if it leaks into the player's or session's screens; betting money is excluded |

**Recommendation.** B first, on championships: it needs no provider, no density and no legal novelty, and it tests willingness to pay with the user who already handles money. A second, and only with the venue as payee (one verified company per many payers, a customer who already pays to be paid), not as a fee on a player's R$ 28. C is opportunistic and belongs to the co-founder the spec wants, not to the roadmap. Per-group subscriptions for peladas are rejected: the organizer is a volunteer spending their own evening, and every competitor's free tier is one tap away.

**What to measure before believing any of it** (none is known today): charges created per group per month and the share paid through "Copiar Pix" (the ceiling of A); court value per group per month and how many groups share a venue (the size of 1.5); teams and fee per championship and whether one organizer pays (B); public page visits per game day (C); the provider's real cost per Pix and per onboarded payee.

## 4. The future: what the architecture makes cheap, and expensive

**Cheap.**

- **Anything that is "someone else sends the same commands"**: scheduled jobs, the assistant, voice, imports, a provider's webhook, a venue's integration. Commands are named, idempotent, permissioned in one map, self-described, with dry-run and signed confirmation.
- **New read surfaces**: a named query with an output schema and `reads` is one entry; season cards, a keeper card, a venue's dashboard, a sponsor's report are queries, not new stores. Public ones go through one whitelist.
- **Live anything**: a signal is a subject and a version. A live public cup page, a TV scoreboard, a parent watching a game are channels on what is being built for D2.
- **Statistics that change their formula**: history is append-only and projections are pure; a new rating, a new award, the app checking ratings against results (on the not-built list) recompute over the past for free.
- **The career graph**: once Person and Player lands, "who played with whom, where, how often" is a query. It feeds trust (vouches weighted by co-play), fair teams across groups for a cup of all-stars, and "people you played with" as the only friend graph the product needs.
- **The match day offline** (stage E) and the **native port**: the domain, client, messages and collections are shared by design.
- **Another sport**: the sport-free modules are kept apart on purpose; possible, and not worth doing (5).

**Expensive.**

- **Anything on a clock or outside the app** until the worker exists: reminders, vote closing, schedules, notifications, file processing. This is the single most valuable piece of infrastructure not built.
- **Money moving**: by choice. No custody means every payee is onboarded; refunds, chargebacks and a provider's model shape the product.
- **Cross-group opinion**: "a group's assessments never leave the group" makes a network-wide skill level impossible by design. A matchmaking product ("find me a game at my level") would need a new, consented, person-level signal; do not smuggle one in.
- **Heavy analytics and search** over all groups: projections run on request with no stored tables, and writes commit in one sequence. Both are named ceilings with named exits; a feed ranked for millions is not what this is built for.
- **Chat and social**: no message model, no moderation queue, no notification fan-out. It would be a second product.
- **Minors done properly**: age assurance, guardian links and institution accounts are a model of their own, today switched off (`isMinorOn` answers nobody).

## 5. What not to do, and why

- **A group chat.** The group already has one and will not move; a second chat splits attention and brings moderation of free text about people. Send the right message into WhatsApp instead (1.1, UX 2 and 3).
- **Betting, fantasy with money, bolão.** Excluded by the spec for minors and brand; also a regulated activity. Friendly guessing with no money (the abilities deck is the pattern) is fine.
- **Football schools and under-13 as a segment, now.** A real business (a CNPJ that bills monthly) and the heaviest regulation in the product. Marcia's need today is small and concrete: know where and when Theo plays and pay for him; that is a guardian link when minors are switched on, not a vertical.
- **A cross-group public rating or leaderboard.** It would break the rule that makes organizers rate honestly (numbers are relative to the group, private to it) and invite gaming and humiliation.
- **Holding money** (a wallet, a pot balance inside the app). It removes onboarding friction and adds a licence question, fraud and a founder's personal liability.
- **Competing with court-management software.** Venues that have one keep it; be the demand side and the payment reconciliation, and import their agenda.
- **Ads in the player or session experience, and selling data** ("demand data" to venues must be occupancy of their own courts, nothing about people).
- **More statistics before more reach.** The app already computes more than a group reads. Each new number is worth less than the first message that leaves the app.
- **Native before the week runs itself.** The port is a screen-by-screen cost; push is its main gain, and 1.1 gets most of it with email and WhatsApp links first.
- **Other sports.** The modules allow it; density in one sport in one city is the whole game.

## 6. A proposed order for two quarters, and three questions

It assumes what the roadmap already commits to (the sixteen releases, stages B to D2, Person and Player, the domain and Google client, legal consultation) continues first: none of the below is worth more than leaving beta safely.

**Quarter 1 (January to March): reach and money without a provider.**

1. UX 1 to 4 and 6 to 7: the invite answer, named nudges, "Copiar lista", the Pix key and "Copiar Pix" (1.2 A), batch confirm, the one-screen wrap. Small, no infrastructure, and they make the beta group's week visibly shorter.
2. The season card for the one real group (1.4), as the test of whether people share. Late for December; "A temporada da Quinta" in January still answers the question.
3. The worker, the queue and the outbox's first consumers; email and web push; the weekly schedule with "propose, the organizer approves" (1.1).
4. Championship registration by captains and the result card (the start of 1.3), so the second kind of organizer can be invited when sign-up opens.

**Quarter 2 (April to June): the first thing sold, and the provider decided.**

5. The live public championship page, sponsor block and the Pro limit decided and announced (1.3). Find the one organizer who pays.
6. Statement matching (1.2 B) if step A shows people pay through the code.
7. The provider conversation finished with counsel, and step C built for one payee type only: the venue (1.5), with the claim flow and bookings opened for the venues the beta groups already use.
8. The list paste and voice result on the board (1.7), on the rails as they are.

Left for after: 1.6 beyond the keeper card (needs density), pelada aberta (needs C, moderation and counsel), native.

**The three questions.**

1. **Does the invite link ask for an account before the first "vou"?** C21.15 says yes once Google is published; the spec's wedge says no. Everything about growth depends on this answer more than on any feature here.
2. **Who is the first payee when money moves: the organizer or the venue?** This report argues the venue (one company, many payers, a customer with a reason to pay). It decides the provider questions, the order of 1.2 and 1.5, and whether the venue area leaves "hidden" next quarter.
3. **What is free forever in a championship, and what is Pro?** It must be said before the first outside organizer builds a cup on it, or model B is closed by the product's own promise.
