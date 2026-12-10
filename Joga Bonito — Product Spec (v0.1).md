# Joga Bonito — Product Spec (v0.1)

This is the product intent. `docs/architecture.md` is the technical source of truth and wins on technical matters.
The full v0.1 text is in git: `git log -- "Joga Bonito — Product Spec (v0.1).md"`.

## Summary

Joga Bonito (working name) is a soccer-native app that lets amateur organizers run peladas and championships with zero chasing, and turns every game into stats and bragging rights for players. It launches in Rio, free, and grows into a trusted network where groups find players, goalkeepers, opponents and courts.

The thesis: attendance, team draws and Pix are commodities that competitors already offer. We win on zero-install participation, AI-assisted operation and the best session-day experience, and we stay through a network moat: portable player history, trust signals and cross-group play that cannot be copied without density.

## Users and roles

The organizer is the primary user and the one who adopts us; everyone else participates with zero friction, from any channel. Links are channel-agnostic: WhatsApp is the most likely channel today, but nothing assumes it.

| Role | What they need | Hard rule |
| --- | --- | --- |
| Organizer (admin) | A confirmed, balanced, paid-up roster without chasing anyone | Can admin several groups; can always override any rule |
| Regular player | Know if there is a game, confirm, pay, see results and stats | Everything works from a link, no install, no signup wall |
| Guest player | Be added fast, play, pay | Can exist without an account; claims the profile later |
| Goalkeeper (often hired) | Get booked, get paid on time, build a reputation | Separate profile, stats and payout |
| Venue | Fill its courts | First-class entity; claimed page later |

## Trust and moderation

"Verified" is a set of signals that admins compose into entry policies, with an override always available.

| Signal | How it is obtained | Proves |
| --- | --- | --- |
| Phone | Verified phone | A reachable person |
| Identity | Document + selfie liveness via a KYC provider; AI guides capture | Who they claim to be |
| Vouched | A member of the group (or a trusted group) vouches, and is accountable | Someone known knows them |
| Experience | Games played, distinct groups | A real player, not a fresh account |
| Reliability | Show-up rate, late dropouts; collected from day one, private by default | They show up |

- We store verification results, never documents, and absorb the KYC cost. Nobody can pay to be verified.
- Reliability stays private but is usable indirectly (admins filtering for reliable players).

Moderation has three tiers: **group bans** (local, private) → **network reports** (structured categories, only from co-present players, acting only on patterns from independent reporters) → **platform review** (human, AI-assisted triage, bans tied to verified identity). The reported person can respond and appeal, mutual reports after one session go to human review, reporters stay anonymous, and reports involving minors always get priority human review.

## Minors

Minors are allowed by design, under one rule: no stranger can ever reach a minor or invite them to a physical game. The ECA Digital (Lei 15.211/2025, in force since 2026-03-17) applies to products likely accessed by minors and ends self-declared age, so we are in scope either way ([Machado Meyer summary](https://www.machadomeyer.com.br/pt/inteligencia-juridica/publicacoes-ij/direito-digital/estatuto-digital-da-crianca-e-do-adolescente-lei-n-15-211-2025-entra-em-vigor-em-17-de-marco-de-2026)).

- **Teen accounts (13–17)**, modeled on Instagram Teen Account defaults: reliable age assurance (no checkbox), never discoverable, joined only through an invite from a verified admin, no contact from adults outside their groups, profiles and rankings visible only inside the group, location never exposed, no Pix charges in their name (a linked guardian pays), guardian link required under 16 and optional at 16–17.
- **Under 13**: only through institution-led groups (soccer schools, youth leagues) where the institution and guardians hold the accounts.
- **LGPD**: purpose and retention limits for reports and notes, access rights for every user. A lawyer specialising in digital law and LGPD reviews minors, payments and moderation before launch.

## Money and venues

- Splits reach every payee: the organizer, a hired goalkeeper and, later, the venue each connect their own provider account. Goalkeepers see their earnings across all groups.
- The provider's per-Pix fee is passed through at cost at launch.
- A claimed-venue product (page, availability, booking, Pix split, venue-run open sessions) is the B2B side. We integrate with court-management software rather than compete with it.

## Business

The core is free forever and everything is free at launch; revenue comes later from payments, organizations and venues, never from taxing the network engine.

**Revenue, in order**

1. Small fee on Pix collected through the app (only where it saves the organizer work).
2. Organization Pro for championship and league organizers: advanced formats, branding, staff roles, exports.
3. Venues as the B2B side: claimed pages, slot filling, booking, demand data.
4. Organizer-chosen sponsorship on public championship pages, with optional revenue share. No ads in the player or session experience; no paid player tier at first.

**Competition**: Chega+, Fechai, Appito, Sorteio de Times, PeladaOrg, Futebol Society, FutMatch, PeladaPRO, Boleiragem (championships first), and Goleiro de Aluguel for hired goalkeepers. None combines a trust layer, cross-group play under policies, and sessions and championships on one model.

**Wedge** (why organizers switch): no install for players; AI import of the WhatsApp list in seconds; the best session-day board; a free core that never gets paywalled after the fact; real support.

**Moat** (why they stay): portable player history, accumulated reliability, vouches and verification, and cross-group play that only works with local density.

**Go-to-market**: city by city, starting in Rio; win organizers group by group, starting with the founder's own pelada; switch on cross-group discovery in a region once density is enough.

**Exit**: build to be valuable on its own; brand partnerships (sponsored tournaments) first. Grupo SBF (Fisia distributes Nike in Brazil until 2034) is the more plausible strategic partner than Nike Inc. Betting companies clash with having minors on the platform.

## Metrics

**North star: Weekly Played Sessions**: sessions that actually happened with at least one recorded result. Support metrics: organizer retention at 4 and 8 weeks, invite-opened → confirmed conversion, time from group creation to first session (target under 10 minutes), and share of sessions with more than results only.

## Notifications and AI

**Notifications are intents, not channels.** The domain emits `confirm_request`, `waitlist_promoted`, `payment_due` and so on, each with a priority, and a router picks per user: native push → web push → WhatsApp direct message (important intents only) → SMS (critical fallback). Organizer broadcasts stay free: a share button produces a message and link for whatever channel the group uses. Users control channels and frequency; no marketing on paid channels.

**AI moments**

| Moment | AI capability |
| --- | --- |
| Onboarding | Paste a WhatsApp list, spreadsheet or screenshot → roster with positions |
| Session day | Push-to-talk voice: "Azul venceu 2 a 1, gols do Pedro e do Léo"; on-device transcription where possible |
| Balancing | Natural-language constraints and explanations |
| Organizer assistant | Same commands and permissions as the UI, confirmation before messages, charges or policy changes |
| Content | Recaps and highlight cards in carioca slang |
| Trust and support | KYC capture guidance, report triage, fraud signals, first-line support with human handoff |

Guardrails: AI sees only what the acting user can see, never decides moderation outcomes, and uses small models for parsing with per-group budgets. Free text about people is personal data: admin-only by default and never used in moderation.

## Name and brand

"Joga Bonito" is the working name, with no brand investment until a trademark lawyer clears it; Nike relaunched the name commercially in 2026.

| Check | Finding |
| --- | --- |
| INPI, radical search "joga bonito" (12 results; 11 reviewed) | Nike's 2005 filings (classes 25, 28, 41) extinct or archived; a 2010 filer's marks in classes 9, 35, 38, 41, 42, 45 all extinct; active marks only in class 32 (beverages, 2015) and class 25 (clothing/accessories, 2022) |
| Our classes (9, 41, 42, 35) | No active registration found |
| Nike's current use | Nike Air Max Joga Bonito "R9" released 2026-07-02, more colorways through holiday 2026 ([Sneaker News](https://sneakernews.com/2026/10/26/nike-air-max-joga-bonito-camo-iq0217-900/)): strengthens a well-known-mark claim (LPI art. 126) |
| App stores | A small "JogaBonito" team app exists |

- Merchandise under the exact name is blocked by the active class 25 mark.
- Backups: **Fominha**, **Tabelinha**, **Firula**. Not yet checked at INPI.
- Naming criteria: clear at INPI in 9/41/42, ownable domain and handles, works in a sentence ("confirma no \_\_\_"), not tied to a format or channel, short, fits organizers and players.
- Until cleared: no store listing or ads under the name. The visual direction is close to Nike's style and the 2006 campaign mood: include the landing page in the legal review. Never used: Nike's logo, proprietary typefaces, the original "Joga Bonito" lettering, or photos of professional players.
- Themes: Light, Dark, Court (sunlight, AAA contrast, heavier type, bigger targets), Court Night (floodlit, low glare).
- Voice: native pt-BR, national football slang by default, regional terms by user region; never shame players. WCAG 2.2 AA everywhere.

## Founder and company

- Founder's existing obligations reviewed with counsel: IP ownership of side work, confidentiality, and any limits on recruiting co-founders or early hires.
- Clean separation from day one: personal machine, accounts, repos and AI subscriptions; no code, prompts or tools from any client or employer.
- Separate company for the product once it has users' data, revenue or a co-founder (ask the accountant about timing and tax).
- Wanted: a community-side co-founder embedded in Rio's amateur soccer scene, owning organizer acquisition, community and support.
- Final name after clearance.
