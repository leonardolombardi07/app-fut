> Research notes from 2026-11-22, kept as written: inputs to the competition engine, not rules. Where they differ from docs/architecture.md (section 11; section 19: there is no undo history), the architecture wins.

# Championships in real life: circumstances, rules, storage, UX

Written for the championship round. It fits AGENTS.md and architecture.md sections 5, 11 and 19:
- Facts are append-only. Standings, brackets and suspensions are projections.
- Management edits are live: no Save button, undo instead of confirm.
- Money and trust are never optimistic and never in the history.
- Celebration styling never goes near money, fines, discipline or tribunal.

Frequency labels: **C** common (most championships), **O** occasional, **R** rare.

---

## 0. The model that makes all of this possible

Most "hard" cases become easy if the following five things hold.

### 1. A championship is a graph of stages

A **stage** is one of these:
- league, single or double round-robin;
- groups (N groups of a round-robin);
- knockout, with one or two legs, optional third place and optional away goals (default off);
- Swiss or "league phase" (the Champions League 2024 model: one table, each team plays K opponents drawn by pot);
- a final series or a "playoff", best of N.

A **transition** says who goes on and in what order. Examples: "top 2 of each group", "best 4 third-placed teams", "places 1-8 of the table, crossed 1v8".

Each stage has its own:
- points rule;
- tiebreaker chain;
- W.O. rule;
- legs;
- extra time;
- penalties.

The stage list is also the format template. Templates include:
- "Brasileirão" (double round-robin);
- "Copa do Mundo" (groups of 4, top 2, knockout);
- "Champions" (league phase of 8 games, 9-24 into a playoff, knockout of 16, two legs);
- "Libertadores";
- "Copa do Brasil" (two-leg knockout, no away goals);
- "Paulistão" (groups then knockout);
- "Mata-mata" (single elimination);
- "Dupla eliminação";
- "Pontos corridos + final" (league then a top-4 knockout);
- "Rachão de um dia" (groups of 3 or 4 with short games, then semis and final the same day);
- "Liga de várzea" (two divisions with promotion), for later.

### 2. Fixtures are planned rows; results are facts

A `Match` row holds the plan: who plays, the round, when, where, and the leg. The organizer can change the plan until the game is played.

The outcome lives in the event log (`goal`, `card` and so on), plus **new outcome events**:
- `walkover`;
- `abandoned`;
- `ruling` (a tribunal or organizer decision that overrides or adjusts the result);
- `forfeit` (loss by an irregular player).

The score shown is always a projection of the log.

### 3. A ruling is a fact with a reason and an author

Rulings include:
- points deductions;
- results changed after a protest;
- a team excluded;
- a draw of lots.

Each is an append-only `CompetitionRuling` row: `{id, competitionId, at, by, kind, payload, reason}`. Standings read it.

A ruling is undone by a `void` ruling, the same way the match log is undone. Because of this, the public page can show "Resultado alterado pela organização em 12/11: jogador irregular".

### 4. The format version is stored per stage, and rules apply from a point in time

If points or tiebreakers change mid-season, the organizer chooses one of two options:
- **apply to everything (recompute)**, which is the default for tiebreakers;
- **from round N**, which is the default for points.

Store the rule with an `effectiveFromRound`. The standings projection uses the rule for each game's round.

### 5. An audit trail comes for free

The append-only parts already give an audit trail: events, rulings and ledger rows. Plan edits (time, court, pairing) and team changes are rows updated in place, so they need a `competitionLog` of who changed what and when, written by the handler in the same transaction.

This is the "Histórico" tab. It is not the undo history: undo stays per tab and per person.

---

## 1. Scheduling

| # | Circumstance | Freq | Rule options | Default | Stored | UX |
|---|---|---|---|---|---|---|
| S1 | Game postponed, no new date ("adiado") | C | No date or keep the old one with a flag | `scheduledAt: null` plus `postponed: {from, reason}` on the plan | Plan edit, plus a log row | On the game card: **⋯ → Adiar**. One tap. An optional reason chip appears (Chuva, Quadra indisponível, Pedido do time, Outro). The game goes to the "A remarcar" list at the top of the schedule. Undo is in the toast. |
| S2 | Rescheduled to a new date or time | C | - | - | Plan edit (compare-and-set), plus a log row | Drag the bar on the Gantt (desktop), or **⋯ → Remarcar** opens the sheet (date, time, court) on any device or keyboard. A clash warning appears inline before applying, and it does not block. The game carries a "Remarcado" badge for 7 days and on the public page. |
| S3 | Moved to another court or venue | C | The court belongs to the championship's venue, or a game-level venue override | Court; a per-game venue override is for later | `courtId` (and later `venueId`) | Same sheet. Gantt lanes are courts. |
| S4 | Rain: the whole round or day is off | C | Postpone all games of a day or round at once | - | One command, `postponeMatches {matchIds, reason}`, with one undo entry | Gantt and schedule: a day header with **⋯ → Adiar o dia**, and a round header with **⋯ → Adiar a rodada**. The toast says "6 jogos adiados" with Undo. |
| S5 | Court unavailable for a period | O | Mark a blackout on a court | Later: a court blackout row. For now, a manual move with a clash warning | - | Later: an availability lane on the Gantt |
| S6 | Games played out of order (round 5 before round 4) | C | Allowed | Allowed: the round is a label, not a gate | - | Standings say "Jogos: 4" per team, so uneven totals are visible. Keep the "with games in hand" column (J). |
| S7 | Back-to-back games of one team, and minimum rest | O | Minimum rest in minutes per championship | Warning only, with a setting of 0 (off) to 240 min | `minRestMinutes` on the championship | `clashesOf` grows a `rest` reason. The bar gets an amber edge and the sheet lists "Azul joga 20 min depois". |
| S8 | Team cannot play in a time window ("só depois das 20h") | O | Team availability windows | Later: windows on the team; auto-scheduling respects them | - | Later: the auto-scheduler |
| S9 | Referee availability, and who refs | O | A referee is a person on the game | Later: `officials` on the plan; a clash with their own game is warned | - | Later |
| S10 | Generate dates automatically ("every Saturday 9h-13h, courts 1 and 2, 50-minute slots") | C | Auto-schedule the unscheduled games into slots | A pure `scheduleSlots(matches, slots, constraints)` with clashes, rest and fairness of early slots | Plan edits as **one** command with one undo | Schedule: **Gerar horários**. A sheet shows the slots, then a **preview** (games on the Gantt in ghost style), then "Aplicar". Undo puts everything back. |
| S11 | A game is set with only a date, no time | O | `scheduledAt` with a "time unknown" flag | Later | - | - |
| S12 | Game time in the past but not played | C | Show "Sem resultado" | A projection: a scheduled game whose time has passed is **overdue** | - | Schedule filter "Pendentes". Home of the organizer: "3 jogos sem resultado". |

---

## 2. Results

| # | Circumstance | Freq | Options | Default | Stored | UX |
|---|---|---|---|---|---|---|
| R1 | W.O.: one team does not show up | C | Score by rule (3x0, 1x0, or "goals don't count"); points to the winner; optional points penalty to the absent team; optional fine; after N W.O.s the team is eliminated | Per stage: `walkover: {score: [3,0], penalty: 0, eliminateAfter: null}` | Event `walkover {teamId absent}`; the game ends as finished. The score is a projection from the rule, and it **does not count toward scorer stats or player ratings**. The fine is a ledger entry: never optimistic, not in undo, and suggested as a separate confirm. | Game card **⋯ → W.O.** opens a sheet: "Quem não veio?" with the two teams plus "Os dois". It shows the resulting score and points ("Azul vence por 3x0 (W.O.)"). One more tap applies it, with undo (a void event). The fine is offered after it as a separate money action in the calm register. |
| R2 | Both teams no-show | O | 0 points each and the game counts as played; or annulled | Both lose, 0 points, no goals | `walkover {teamId: both}` | Same sheet, "Os dois". |
| R3 | Game abandoned (fight, light, injury, rain) at minute X | O | (a) the result stands; (b) replay from 0; (c) play the remaining minutes later from the same score; (d) tribunal decides (W.O. to one side) | Ask, defaulting to (d) "Decidir depois" | Event `abandoned {minute, reason}`. The game status becomes `suspended` (a new status, not finished). The choice: (a) a ruling `resultStands`; (b) a new game linked `replayOf`, the old one excluded from standings; (c) the same game resumed (`startMatch` again, the clock continues); (d) a ruling later. | Live game **⋯ → Interromper jogo**: minute plus reason. A "Pendências" card then sits on the championship home until it is decided. |
| R4 | Result changed after a protest (tribunal) | O | Override the score, award W.O., deduct points, ban players | A ruling with a mandatory reason and the author | `CompetitionRuling {kind: 'result', matchId, score, reason}`, or `points` | Game **⋯ → Decisão da organização**. Reason required. Public page note. **Not undoable** by plain undo: it is a statement others act on, like trust, so it gets a **confirm**. Reverse it with "Anular decisão", which is itself a ruling. |
| R5 | Irregular player fielded | O | Loss by W.O. score; also points deduction | W.O. score against the offending team, plus a ruling reason | A ruling `forfeit {teamId, playerId, reason}` | Same entry point as R4. The app can **detect** it: a suspended or unregistered player in a snapshot or event shows a warning on the game ("Rafa estava suspenso"), with a "Aplicar perda de pontos" button that opens the confirm. |
| R6 | Result entered wrong | C | Correct it | Normal event edit or void: already supported | Events | Already exists: the goal list, with undo. |
| R7 | Score unknown (nobody wrote it down) | O | Count the game but keep the score unknown? | Not counted until known; listed in "Pendentes". An unknown score is `null`, shown as a dash, never 0 (AGENTS). | - | - |
| R8 | Only the final score is known, not the scorers | C | Score-only goals | Already supported (goals without a scorer) | - | Quick result entry: "Placar rápido" with two steppers |
| R9 | Two-leg ties: aggregate, away goals, penalties after the second leg | C (knockout) | Per stage: aggregate, away goals on or off, extra time on or off, penalties | Aggregate, no away goals, straight to penalties | A `decider` event on leg 2 | The tie card shows "Ida 2x1 · Volta 0x0 · Agregado 2x1" |
| R10 | Knockout draw and penalties | C | Penalties score optional | `decider` exists; add an optional penalty score | Event | Already exists, plus an optional "pênaltis 4x3" |

---

## 3. Teams

| # | Circumstance | Freq | Options | Default | Stored | UX |
|---|---|---|---|---|---|---|
| T1 | Team withdraws mid-championship | C (várzea) | (a) **annul all its games** (as if it never played); (b) **keep played results, W.O. the rest**; (c) a rule by timing: annul if it played under half of its games, keep otherwise (the CBF and FPF practice) | (c), editable per championship | A ruling `withdrawal {teamId, mode, at}`. Standings and fixtures are projections: remaining games show as W.O. or are hidden. **Never delete games.** The team stays with a "Desistiu" badge. | Team page **⋯ → Desistência**. A **preview sheet** first: "4 jogos anulados, 3 viram W.O. 3x0. Tabela: Laranja cai de 2º para 3º" (a before/after mini table). Then confirm, because it is a public statement others act on. Reversed with "Desfazer desistência" (a void ruling). |
| T2 | Team expelled (unpaid fees, violence) | O | Same as T1 plus a reason | Same mechanics, `kind: 'expulsion'` | Ruling | Same, with a required reason |
| T3 | Team suspended until it pays | O | Games are not played or count as W.O. | Later: a manual W.O. per game | - | Later |
| T4 | Team joins late | O | (a) catch-up games (generate its missing pairings); (b) it only plays the remaining rounds | League: (a) catch-up games appended, unscheduled | Team change plus generated plan rows (one command, one undo) | Board: **+ Time**. In a running league, a sheet asks "Gerar os jogos que faltam? (5 jogos)". The games land in "A marcar". |
| T5 | Replacement team takes over a withdrawn team's place | O | Inherits the place's future games, past results stay with the old team, or inherits all | Future games only | A ruling `replacement {from, to, fromRound}`; the plan rows of future games repoint (team changes are compare-and-set) | Withdrawal sheet option: "Outro time assume a vaga" |
| T6 | Rename, recolour, change the badge | C | Live | Live, in undo; the history keeps the name used in each game (snapshot) | Team change; the snapshot holds the old name | The board column header (already exists) |
| T7 | Two teams merge | R | Treat as withdraw plus roster move | - | - | - |
| T8 | Odd number of teams (bye) | C | Bye per round; points for a bye: none | Already handled by the circle method | - | The schedule shows "Folga: Verde" per round |
| T9 | Delete a team created by mistake | C | Allowed only while it has no counting game (already the rule) | - | Team change | Board column **⋯ → Remover**, with undo |
| T10 | Seeding / pots for draws | O | Manual order, by ranking, random draw | Board column order = seed order? **No:** registration order is the seed. Use a separate "Sorteio" step. | Seed is stored on the stage | Stage setup: "Sortear grupos" with an animated preview, re-draw, then apply |

---

## 4. Players

| # | Circumstance | Freq | Options | Default | Stored | UX |
|---|---|---|---|---|---|---|
| P1 | Registration deadline ("inscrições até a 3ª rodada") | C | Date or round after which no new players join | Off; when set, adding later needs an override with a reason | `registrationClosesAt`, or a round | The board shows a lock on "+ Jogador" after the deadline. An admin override is logged. |
| P2 | Transfer between teams mid-championship | O | Allowed, limited (once, or before round N) | Allowed; past games keep their snapshots (already designed) | Team change plus log | Drag on the board, with undo. The player card shows "Jogou pelo Azul até a 4ª" from the snapshots. |
| P3 | Max (and min) roster size | C | Per championship | Max = 2 × size + 4, warned, not refused | `maxRoster` | The column header shows "12/18" |
| P4 | Guests or loaned players for one game | O | Allowed with a flag, or forbidden | Forbidden in championships unless allowed; when allowed, it counts against the roster | Later | - |
| P5 | One player in two teams | C (attempted) | Refused (already in the rule) | Refuse; a separate "two divisions" setting is later | - | The board refuses the drop with a toast: "Já está no Laranja" |
| P6 | Suspension from card accumulation (e.g. 3 yellows = 1 game) and red cards (1+ games) | C | Thresholds per championship; red = N games; reset at the knockout | 3 yellows → 1 game; red → 1 game; resets at a stage change: on | **Projection** `suspensionsOf(rule, events, fixtures)`: never stored. Manual extra games are a ruling `suspension {playerId, games, reason}`. | "Suspensos" list on the championship home and the team page. The pre-game lineup marks suspended players. The game warns (R5). |
| P7 | Minors | C | Age categories (sub-15 …); age never shown (AGENTS) | Category check uses birth year only server-side; the UI says "fora da categoria" without an age | Later | - |
| P8 | Goalkeeper exception (a keeper may join after the deadline, or play for two teams) | O | A flag on the registration rule | Later | - | - |
| P9 | Player registered but unknown to the app (a name only) | C | Quick add of a guest player record | Already: add people | - | Board "+ Jogador" with a name only |

---

## 5. Format changes mid-championship

Principle: **played games are facts and never change**. A reformat replaces the *plan* of games not yet played, and/or adds or removes stages. Before applying, always show a **preview diff**:
- games kept;
- games removed (only unplayed ones, which become `discarded` so they can come back);
- games added;
- the standings before and after.

Apply is one command, with one undo entry (reverse diff, compare-and-set).

| # | Circumstance | Freq | Default |
|---|---|---|---|
| F1 | Double round-robin cut to single (no time) | O | Discard the unplayed second-turn games. Teams that already played twice keep both results ("contam os jogos já feitos"). The option "count only the first game between each pair" is a stage rule `pairCounting: 'all' \| 'first'`. |
| F2 | Two-leg knockout becomes one leg | O | Ties with leg 1 played: leg 1 becomes the decider game (a ruling) or leg 2 still happens; ask per tie in the preview |
| F3 | Groups cut or merged | R | Re-derive group tables; played games keep counting in the new group if both teams are in it, otherwise they count only for head-to-head stats (shown in the preview) |
| F4 | Add a playoff or final after a league ("pontos corridos + final") | C | Append a stage with a transition from the table: always safe |
| F5 | Points rule change (e.g. 3-1-0 to 3-1-0 + bonus) | R | From round N (stored as `effectiveFromRound`); "recompute everything" offered |
| F6 | Tiebreaker change | O | Applies to everything (it only orders rows) |
| F7 | Number of teams going through changed | O | Transition edit; the preview shows who would be in |
| F8 | Stage start moved before the previous stage is finished | O | Allowed if the transition is decidable; otherwise the next stage's teams show as "A definir (1º do Grupo A)" |

UX: Championship **Ajustes → Formato** shows the stage graph as a horizontal flow of cards. Each card can be edited.
- Editing a running championship switches the screen into **"Modo de reformulação"**: a yellow calm bar reading "Mudanças ainda não aplicadas", with a preview panel (diff list plus standings before/after) and **Aplicar / Descartar**.
- This is the **one place a draft is right**, against the "no drafts" rule. It is justified because it is a multi-step structural change whose intermediate states are meaningless and would notify the public page. Write the exception in section 19.

---

## 6. Ties in the standings

- The tiebreaker chain is per stage, an ordered list chosen from:
  - points;
  - wins;
  - goal difference;
  - goals for;
  - head-to-head (points, then GD, then goals among the tied teams only, recomputed as a mini table);
  - fewest red cards, then fewest yellows (fair play);
  - away goals (two-leg only);
  - draw of lots.
- Default for Brazil: wins → GD → goals for → head-to-head → fewer reds → fewer yellows → lots.
- Templates set their own chain: UEFA puts head-to-head first.
- **Draw of lots** is a ruling `lots {teamIds, order}` with the author. The UI shows a "Sorteio necessário" chip on tied rows that are still tied after the chain. The organizer taps it to draw in the app (random, logged) or to enter the result of a physical draw. Confirm, then an appended ruling.
- **Tiebreak playoff game**: when a transition needs it (the last place that goes through is tied), offer "Jogo de desempate". It is a plan row in a special single-game stage.
- The standings row tooltip, or a details row, explains **why** a team is above: "à frente por confronto direto".

---

## 7. Money

These rules come from the codebase: never optimistic, not in undo, a calm register, ledger entries with reversal.
- **Entry fee per team.** Charged when a team registers. Status per team: pago / parcial / devendo. This is the existing `entryFee`; add ledger entries per team.
- **Fines.** W.O. fine, card fines (yellow R$10, red R$30). Default: suggested after the fact, as an explicit action ("Lançar multa de R$ 50 ao Azul?"). Never automatic in the mock round.
- **Debt blocks a team?** Rule option `blockIfOwing`, default off. When on, it is a warning on the team's next game, not an automatic W.O.
- Money screens show no undo. A correction is a reversal entry.

---

## 8. Communication, consistency, audit

- **Who is told:** reschedules, postponements, W.O.s, rulings and withdrawals go to the players of the affected teams and to followers of the public page (later: push and WhatsApp share). For this round:
  - every plan change of a game within 48h of its time shows a "Avisar os times" share button (pre-filled WhatsApp text, with the user's own tap);
  - the public page shows the change badge.
- **Public page consistency:**
  - `/c/...` reads the same projections, with no editable controls;
  - a reformat draft is never visible publicly;
  - rulings show their public reason;
  - "Atualizado há 2 min".
- **Audit (Histórico):** in the championship menu, a chronological list built from four sources:
  - the plan-edit log;
  - team-change log rows;
  - rulings;
  - outcome events.

  Each entry shows who, when and what ("Leo remarcou Azul x Verde de 12/11 21h para 19/11 20h"). Filter by team or game.
- **Concurrency:** every plan and team edit is compare-and-set (already the case). A stale edit gets "Alguém mudou este jogo agora" and a refresh. That is fine.

---

## 9. Screen layout (how it all fits)

The championship screen is a hub like the session hub: chips at the side, header full width, controls at the extremes. Its areas:

1. **Visão geral:**
   - next games;
   - the "Pendências" card (games without a result, postponed games without a date, abandoned games undecided, ties needing a draw, suspensions this round, unpaid fees);
   - the leader or the bracket;
   - top scorers.
2. **Jogos:** list view (by round, with a sticky "A marcar / Adiados" section) and **Agenda** view (a Gantt with court lanes per day, a now line, clash edges, drag to move, ⋯ on each bar). Filters by team, round and status. Admin actions on each game: Remarcar, Adiar, W.O., Interromper, Decisão, Descartar or Restaurar; ⋯ also on a day or round header.
3. **Tabela / Chave:** per stage, with tabs when there are several stages. Tie explanation, a draw chip, and "Desistiu" rows greyed out at the bottom.
4. **Times:** the board (same UX as a session: columns, cards, drag, undo); "+ Time" with the catch-up sheet; a column ⋯ with Renomear, Cor, Remover or Desistência.
5. **Jogadores:** scorers, cards, suspensions.
6. **Ajustes:** name, venue and courts, durations, rest, points, tiebreakers, W.O. rule, card rule, registration deadline, roster size, fees, and **Formato** (stage graph with reformulation mode).
7. **Histórico.**

**Create flow ("Novo campeonato"):**
1. Template gallery: big cards with a mini diagram ("Champions League", "Copa do Mundo", "Brasileirão", "Mata-mata", "Pontos corridos + final", "Rachão de um dia", "Dupla eliminação", "Personalizado"). Each card shows the number of games for N teams, live as N changes.
2. Teams: count, names, or import from the group's players with auto-balance; this reuses the balancer.
3. Dates: first day, weekdays, time window, courts, then auto-schedule preview.
4. Rules, pre-filled from the template; it can be skipped.

There is a summary before "Criar". Creating cannot be undone (no delete exists). Instead, a new **"Arquivar"** keeps it out of lists. Offer that, or allow delete while it has no result.

---

## 10. Priority

**Must handle this round (core trust in the product):**
1. Postpone (S1), reschedule (S2) and move court (S3), with clash and rest warnings (S7); postpone a whole day or round (S4); the "A marcar / Adiados" list; overdue games (S12).
2. W.O. (R1, R2) as an outcome event with a per-stage rule; quick score entry (R8).
3. Team withdrawal (T1) with the three modes and a preview; late join with catch-up games (T4); remove a mistaken team (T9).
4. Rulings (R4, R5) with reason, author and public note; the points deduction ruling.
5. Card suspensions as a projection (P6), with the suspended list and warnings in games.
6. Tiebreaker chain with head-to-head and draw of lots (section 6).
7. Template gallery plus stage model, with at least: league single and double, groups → knockout, knockout with one or two legs and third place, league + final, league phase (Swiss-like, Champions), double elimination.
8. Auto-schedule into slots with a preview (S10).
9. Reformat with preview and undo, for the cases that matter most: double → single (F1), add playoff (F4), points or tiebreakers (F5, F6).
10. Histórico (audit) and the Pendências card.

**Later:**
- Court blackouts (S5), team availability windows (S8), referees (S9), date without a time (S11).
- Abandoned game resume or replay (R3): start with "Decidir depois" plus a ruling.
- Replacement team (T5), merges (T7), suspension for debt (T3).
- Registration deadline (P1), roster caps (P3), guests (P4), age categories (P7), goalkeeper exception (P8).
- Group merges (F3), mid-tie leg changes (F2).
- Fines automation, notifications by push or WhatsApp, divisions with promotion.

## 11. Codebase notes to carry over

- New outcome events (`walkover`, `abandoned`) and `CompetitionRuling` need these documented and updated:
  - the glossary entries;
  - section 5's event list;
  - section 19's undo table. W.O. goes in the history, like match events. A ruling or withdrawal does **not**: it is a public statement, with confirm, reversed by an appended void ruling.
  - Money is never in the history.
- Status `suspended` on `Match` needs every switch over `status` updated.
- Every new screen goes into `screens.ts`.
- The stage graph is domain-pure.
- Simulation tests for each template follow the 960-tournament knockout test pattern: random results must always produce one champion, or a finished table.
