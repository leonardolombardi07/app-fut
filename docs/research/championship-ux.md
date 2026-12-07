> Research notes from 2026-11-22, kept as written: inputs to the competition engine, not rules. Where they differ from docs/architecture.md (section 11; section 19: there is no undo history), the architecture wins.

# Championship UX: organizers and viewers (round 4 design)

Scope: create, run and repair a championship from 360 to 1920 px. Base register everywhere except table leaders and the champion moment, scorers and the public page hero, which use the celebration register. Every edit is live: no Save buttons, undo instead of confirm. Two exceptions confirm first:
- structural changes that reach other people (reformat, withdraw a team);
- anything with money.

Drag is a shortcut only. Every drag has a tap and a keyboard path through the same domain move.

---

## 0. Model the UX assumes

Domain additions (to be decided by the parent):

**Championship**
- A list of `stages`. A stage is `league | groups | knockout | swiss`, with legs 1|2, and qualifiers that feed the next stage.

**Games**
- A game has `status`: `scheduled | live | finished | postponed | abandoned | walkover | discarded`.
- A postponed game keeps its round and loses its time. It shows "Adiado" with the original date struck through.
- An abandoned game keeps its events. The organizer picks the outcome: replay (creates a linked game), keep the score, or award the result.
- A W.O. is a result with a fixed score. The preset default is 3x0; the organizer can change it in Ajustes.

**Teams**
- A team is `active | withdrawn`.
- On withdrawal, the organizer chooses the rule:
  - **(a) Anular** voids all of the team's games, so standings are recomputed.
  - **(b) W.O. nos restantes**: played games stand and the rest become W.O. for the opponents.
  - **(c) Manter jogados**: played games stand and the rest are discarded.
- Late joining: in a league stage the new team gets fixtures generated against everyone (preview first). Knockout stages take late teams only before the draw.

**Changes, undo and records**
- Reformatting is a command with a preview, produced by a pure `planReformat(current, next)`. It returns games kept, removed and created, plus standings before and after.
- All of these are undoable while nothing played depends on them. Once a game created by the change is played, undo is refused with a reason.
- Suspensions are derived from cards: N yellows or one red means out for the next game. They show on the roster and the game sheet. Never stored as mutable data; the organizer can waive one with a logged note.

## 1. Creation: preset picker, then a short wizard

Entry: "Criar campeonato" on /campeonatos (FAB on phone, header button from md).

### Step 1: format (the main choice), a grid of FormatCards

Each card has:
- a name;
- a one-line description;
- a FormatPreview mini-diagram drawn with tokens: group boxes, then bracket lines;
- "x jogos · y datas" for the chosen team count.

Presets, grouped:

| Group | Presets |
| --- | --- |
| Populares | **Estilo Champions** (groups of 4 home and away, top 2, two-leg knockout, single final); **Estilo Copa do Mundo** (groups of 4 single leg, top 2, single-leg knockout, 3rd-place game optional); **Pontos corridos** (league, 1 or 2 turns); **Mata-mata** (single elimination, byes for top seeds) |
| Mais | **Copa do Brasil** (two-leg knockout, away goals off, pens); **Liga + Playoff** (league, then top 4 semis and final); **Suíço** (n rounds, pair by points, then optional top-4 final); **Dupla eliminação** (later); **Grupos + Repescagem** (later); **Rachão relâmpago** (one-day: groups of 3, short games, then final; for one evening) |
| Personalizado | Stage builder (section 8) |

Layout:
- The team count stepper sits above the grid: "Quantos times? [−] 8 [+] (pode mudar depois)".
- Cards that do not fit the count are dimmed, with the reason: "Precisa de 6+ times".
- Cards that fit with byes or uneven groups say so: "2 grupos de 5".
- On a phone the grid is 1 column of compact cards: diagram left, text right. On md it is 2 columns; on lg, 3 columns, with a sticky summary panel on the right.

```
┌ Formato ───────────────────────────────┐ ┌ Resumo ───────────┐
│ Times: [−] 8 [+]                       │ │ Estilo Champions  │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ │ │ 8 times, 2 grupos │
│ │▢▢ ▢▢ →⋔ │ │▢▢▢ →⋔    │ │═══ liga  │ │ │ 28 jogos, 10 datas│
│ │Champions │ │Copa Mundo│ │Pontos c. │ │ │ ~10 semanas (1/sem)│
│ │28 j · 10d│ │16 j · 5 d│ │28 j · 7 d│ │ │ [Continuar]       │
└────────────────────────────────────────┘ └───────────────────┘
```

### Step 2: details, prefilled, one screen

- Name. The suggestion is "Copa {grupo} {ano}".
- Venue and courts: chips for the venue's courts, multi-select. They drive auto-scheduling.
- Game length (minutes, prefilled 40), players per team (from the format: futsal 5, society 7, campo 11).
- Start date, usual weekday and time window (for example "Qui 20:00–23:00"). The preview updates live: "Termina em ~12 fev".
- Points 3/1/0 and tiebreak order. These sit behind "Regras", collapsed, with defaults shown as text.
- Entry fee: optional, in the money register (calm, no volt). It creates charges only when teams are registered.

### Step 3: teams (optional, skippable)

- "Adicionar times agora ou depois". Quick add by name.
- "Montar a partir do elenco" balances group members into N teams with the session balancer.
- Seeding order is by drag, by Mover para cima/baixo, or with "Sortear" (draw).

### Create

- "Criar campeonato". This is the only submit, because creation makes a new thing.
- It lands on the hub, on Overview, with a checklist (section 2).

Rules:
- The wizard is a full page from md and a stepped full-height sheet on phones.
- The Back step keeps its state.
- Leaving mid-wizard keeps a local draft. This is allowed because creation is not a management edit.

## 2. The championship hub (mirrors the session hub)

### Header (one row on lg)

- On the left: back, name (display font), and below it facts: "Society 7 · 40 min · Quadra do Aterro · Rodada 3 de 7".
- A status Badge: Inscrições / Em andamento / Encerrado.
- On the right: undo/redo, a share icon (opens the public link), and a settings icon (Ajustes) for admins.
- The area chips wrap at the right edge:
  - Visão geral · Tabela (or Grupos) · Chave · Jogos · Agenda · Times · Artilharia.
  - Chips appear by format: no Chave for a pure league, no Tabela for pure knockout.
- On a phone the header scrolls away and the chips wrap under the title (as in the session hub).

Each area has a toolbar: one compact row under the header, Trello-style.
- On the left: a view switcher Menu (for example, Agenda has "Por quadra / Por dia / Lista").
- Then filters as a Menu: stage, round, team, status.
- On the right: the primary action ("+ Jogo", "Agendar rodada").

Stages appear as StageTabs (Segmented) inside Tabela, Chave and Jogos when there are several stages, for example "Grupos | Mata-mata".

### Visão geral

**Next action card for admins** (calm), derived:
- "3 jogos sem data";
- "Jogo de ontem sem resultado";
- "2 conflitos na agenda";
- "Time Lapa sem 7 jogadores".

Each has a one-tap fix link.

**Setup checklist** until it is done: teams (n/N), rosters, schedule, invite scorekeepers, share public link.

Then:
- **Próximos jogos**: next 3 FixtureRows.
- **Últimos resultados**.
- **Mini table**: top 4, plus your team.
- **Artilheiro**: celebration register allowed here.

On lg this is a 3-column dashboard; on a phone, one column in priority order.

### Tabela / Grupos

- A StandingsTable: tabular numerals, sticky team column, horizontal scroll inside its own box at 360.
- Qualification zones are marked by a left rule plus a legend: "Classifica", "Repescagem". Never colour alone.
- A withdrawn team stays in the table, struck through, with a "Desistiu" badge. Its rule applies to the rows (for example, W.O. games count 3x0 for opponents).
- "Critérios de desempate" opens a popover explaining the order, and why tied teams are where they are (head-to-head computed).
- Groups mode shows a grid of group tables: 1 column on a phone, 2 on md, 3–4 on xl.

### Chave

- The existing BracketView is extended: two-leg ties show an aggregate, and "a definir" slots say where each team comes from ("1º Grupo A").
- Pan with mouse drag and scroll; the keyboard moves through the rounds.
- A phone shows one round at a time with Segmented round tabs, so no 2D scroll.
- Admin: tapping a slot opens the GameSheet. "Sortear confrontos" appears when the next stage is a draw.

### Jogos (the CRUD list)

- Grouped by round, then by date.
- A FixtureRow shows: time or "Sem data", court, home kit and name, score or "x", away, status badge, and a menu "⋯".
- Filters: round, team, status, "Só pendências" (no date, no result, conflicts).
- "+ Jogo": league and custom stages only. A knockout's games come from the bracket.
- Bulk select: long-press, or a checkbox mode from the toolbar Menu "Selecionar". The bulk bar offers "Adiar", "Mudar data", "Agendar automaticamente", "Descartar".

### Agenda (schedule)

ScheduleGantt:
- **Por quadra** (default): one lane per court; a time axis in the selected window; a day selector strip of dates with game counts.
- **Por dia**: columns are days, rows are courts, for a week overview.
- **Lista**: a chronological list, the accessible fallback, and the default on phones under 480.
- **Fit to window**: on a phone the Gantt scrolls horizontally inside its box at 360, with the lane labels sticky.
- **Bars**: teams' short names and kit dots. They are buttons: Enter opens the GameSheet, and arrow keys with Alt move by 15 min / to the next court (announced live).
- **Drag**:
  - Mouse drag moves time and court, snapping to 5 min.
  - Touch needs a hold first.
  - Dropping is live, with an undo toast: "Lapa x Glória movido para 21:15 · Desfazer".
- **Clashes**: a red outline and a warning icon. The tooltip and the sheet explain the clash: "Lapa joga às 21:00 em outra quadra"; "Quadra 1 ocupada".
- **Sem data tray**:
  - Unscheduled and postponed games, grouped by round.
  - On lg it is a side panel; on a phone, a bottom drawer with a count.
  - Drag from the tray onto a lane, or tap a game, then tap an empty slot, which shows "+" targets.
- **Agendar rodada automaticamente**:
  - Picks a round and a date, then fills court slots in the time window. It avoids a team playing twice in a row, and so avoids rest clashes.
  - A preview shows placed bars, ghosted, before applying. "Aplicar" applies it; it is one undo entry.

### Times

- The session's Trello board is reused: a column per team, cards per player, "Disponíveis" (group members not in any team) as the first column.
- Card facts: position, rating, cards, and a suspension mark ("Suspenso 1 jogo").
- Column header: kit colour (picker), name, roster count against minimum, menu.
  - The menu: Ver time, Renomear, Cor, Desistência…, Remover (only when it has no games).
- "+ Time" is available while the format allows joining (see section 5).
- The roster is live and compare-and-set. Moving a player never changes played games, because they were snapshotted at kick-off. The column hint says so once.

### Artilharia

- Scorers and assists, with a tab for cards (fair-play table).
- Celebration register allowed: display numbers and a volt accent on the leader.

### Ajustes (admin, a Sheet or page)

- Rules: points, tiebreaks, W.O. score, game length, courts, card suspension rule.
- **Formato**: shows the current stages with a FormatPreview, and "Mudar formato…" (section 4).
- Danger zone (calm red, never volt):
  - "Encerrar campeonato": confirm, because people are told.
  - "Cancelar": confirm.

## 3. Game CRUD: the GameSheet (one sheet for everything about a game)

Opened from a FixtureRow, a Gantt bar or a bracket slot. It is wide from md.

```
Rodada 3 · Grupo A                         [⋯]
Lapa United   2 x 1   Glória EC      [Ao vivo]
Quando  [Qui 04 dez] [21:00]   Onde [Quadra 1 ▾]
⚠ Glória joga às 21:30 na Quadra 2
[Iniciar jogo] [Lançar resultado]
Lances (goals/cards) … (existing match screen link)
⋯: Trocar times · Adiar · W.O. · Abandonado · Descartar
```

- **Edit**: date, time, court and pairing are inline fields and apply live (debounced, as with `useSettled`). Pairing only for league scheduled games. Fields that cannot change are read-only text with the reason ("Jogo já disputado").
- **Adiar**: clears the time and sets status postponed. Optional reason: chuva, quadra, falta de time. The game moves to the Sem data tray. Bulk: "Adiar rodada 4".
- **Remarcar**: setting a new time on a postponed game. The history shows "Remarcado de 27/11".
- **W.O.**:
  - Pick which team did not show. The score is the default W.O. score.
  - It is a result: standings move, and an undo toast is shown.
  - Two teams absent gives "W.O. duplo", which counts as a loss for both.
- **Abandonado**:
  - The score so far is kept. Choose: "Remarcar continuação" (creates a linked game starting from the current score), "Manter placar" or "Dar resultado".
- **Descartar**: league only. It is removed from standings, with an undo toast, and is restorable from the "Descartados" filter.
- **Excluir**: there is no hard delete. Discarded games can be hidden with a filter.
- **Lançar resultado (after the fact)**: a quick score entry with optional scorers (like the session tally), for organizers who do not log live.
- **Knockout ties**:
  - A level score requires a decider: pens winner (existing).
  - Two-leg ties show the aggregate, and only the second leg asks for a decider.

## 4. Reformatting mid-championship ("Mudar formato…")

This is a confirm-with-preview flow, because it changes everyone's fixtures. It is a full page (wizard-like):

1. Choose the new shape. The same FormatCards are shown, plus contextual quick options:
   - "Encurtar: turno único em vez de ida e volta"
   - "Adicionar mata-mata ao final (top 4)"
   - "Reagrupar (grupos de 3)"
   - "Transformar em pontos corridos"
2. Choose what happens to played games:
   - "Contam na nova fase" (default where compatible);
   - "Só para histórico";
   - for groups to league: "Somar pontos".
3. **Impact preview** (ImpactPreview):
   - three counters: kept, removed (only unplayed), new;
   - lists that expand;
   - standings before and after, side by side (on a phone, a toggle);
   - new dates needed, and a new estimated end date.
   - Red flags: "2 jogos já agendados serão removidos"; "Glória deixa de se classificar".
4. "Aplicar mudança" is one undoable change. Undo works until any new game is played; after that, the menu says why it cannot be undone.
   - Optional "Avisar times": a notification with a summary, explicit and off by default.

Played games are never deleted or altered by a reformat.

## 5. Teams leaving and joining

### Desistência (column menu, or the team page)

- Pick the rule: Anular jogos / W.O. nos jogos restantes / Manter jogados e descartar o resto. Each shows its impact on the table (a mini before/after) and the number of games affected.
- In a knockout: the opponent advances by W.O. (the bracket preview shows it).
- In a group: the organizer chooses W.O. or void, per the regulation.
- Money: a calm note says "Taxa de inscrição paga não é devolvida automaticamente" and links to Caixa. It never acts on money itself.
- The team stays visible as "Desistiu" with the date. Its players go back to Disponíveis, and their stats stay.
- Undoable until an affected game is played.

### Entrada tardia ("+ Time" while running)

- League stage: the preview generates the new fixtures, and the organizer chooses "Jogos contra todos" or "Só a partir da próxima rodada" (with a ranking note: points per game shown).
- Groups not yet played: the team goes into the smallest group.
- Knockout already drawn: refused, with the reason and the option to reformat.

### Substituição de time

- A team replaced by another keeps the slot, fixtures and results. This is a rename plus a roster change: "Assumir a vaga".

## 6. Public page (/c/{id})

- Read-only, no admin controls, never shows ratings, ties, birth dates or minors' ages.
- Hero in the celebration register: name, leader or champion, next game.
- Chips: Tabela/Grupos · Chave · Jogos · Agenda (list view only) · Artilharia.
- Postponed and W.O. games are clearly labelled. Withdrawn teams are struck through with the reason category only.
- Share button; a print-friendly table; an "Adicionar ao calendário" link per game (later).

## 7. States and constraints

**Empty states, each with one action**
- No teams: "Adicione os times" (+ Time, Montar do elenco).
- No dates: "Agende a 1ª rodada" (Agendar automaticamente).
- No games: "+ Jogo" (league), or the bracket waits for teams.

**Loading, errors and conflicts**
- Loading: skeleton table rows and Gantt lanes.
- Errors: the existing error states. A compare-and-set conflict says "Alguém mudou este jogo; mostramos a versão atual" and refreshes.
- A finished championship is read-only, with a champion banner (celebration).

**Minors, money and trust**
- Minors: names only (no age), and photos follow the existing rules.
- Money stays in Caixa, with no undo. Entry fees create charges only when the organizer says so.
- Trust: result claims by scorekeepers are pending until confirmed (existing claims).

**Accessibility**
- Gantt bars and bracket slots are buttons with full names ("Lapa x Glória, quinta 21:00, Quadra 1, conflito").
- The Lista view is equivalent to the Gantt.
- Moves are announced through a live region.

## 8. Custom stage builder (later round)

- A vertical list of stages, each with: type, legs, group size, and the qualifiers it passes to the next stage ("top 2 de cada grupo + 2 melhores 3º").
- A live FormatPreview and game count.
- Validation is inline, with plain reasons.

## 9. Components

**New**
- `FormatCard` + `FormatPreview`: an SVG made from tokens, scaled by team count.
- `StageTabs` (Segmented).
- `StandingsTable` (extracted, with zones).
- `GroupGrid`.
- `FixtureRow`.
- `GameSheet`: replaces the current MatchSheet and keeps the start/goal/decider actions.
- `ScheduleGantt`: lanes, bars, a now line, drop targets. Positions come from grid columns per 5 min, safelisted with `@source inline`, so there is no inline style.
- `UnscheduledTray`.
- `AutoScheduleSheet` (preview).
- `ImpactPreview`.
- `WithdrawSheet`.
- `NextActionCard`, `SetupChecklist`.
- `CompetitionHub` frame (a sibling of SessionHub, sharing a hub header and chips once reuse is real).

**Reuse**
- Chip, Menu, Sheet (wide), Segmented, Stepper, Badge, KitBadge (plus the colour), IconButton+Tooltip, EmptyState, BracketView (extend).
- TeamBoard and the drag engine, promoted to a shared location.
- HistoryControls, the undo toast, `useSettled`.

## 10. Priority

**Must ship this round (core of excellent)**
1. Presets: Pontos corridos (1/2 turns), Mata-mata, Copa do Mundo, Champions, Liga + Playoff, Rachão relâmpago. Also the FormatCard previews, the team-count fit and the wizard with a live summary.
2. A hub with areas as chips, Visão geral (next actions and checklist), Tabela/Grupos with zones, Chave and Jogos.
3. GameSheet CRUD: add (league), edit date/court/pairing, postpone/remarcar, W.O., discard/restore, quick result.
4. Agenda: Por quadra Gantt and Lista, the Sem data tray, tap and keyboard and drag reschedule, clash marks, auto-schedule a round with preview.
5. Times board with live rosters, snapshot-at-kickoff, add or remove teams per rules, and withdrawal with the three rules plus a preview.
6. Public page parity (read-only).

**Next round**
- Mid-championship reformat with ImpactPreview: specify it now; build it after stages exist.
- Swiss, Copa do Brasil two-leg aggregate.
- Abandoned with continuation.
- Suspensions from cards.
- The custom stage builder.
- Calendar export.
- Notifications to teams.
- Double elimination.
