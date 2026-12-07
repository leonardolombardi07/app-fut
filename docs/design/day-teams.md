# Teams across a pelada day: the Times tab, who goes in and out, lineup changes mid-match (C13.1)

Design proposal, 2026-12-06. Nothing here is built. It follows `dynamic-teams.md`, `next-match-rules.md` (its section 8 holds the product owner's answers) and `match-deciders.md`, and is written against the code as it stands on `c2de67f`. It changes architecture.md sections 18 and 19 only where the build plan (section 5) says so.

It answers three items of the wave 13 review:

- **(a)** item 2: what the Times tab of a pelada is called and shows, when teams change every match. **The product owner picks one of three options** (section 1).
- **(b)** item 1.3: a full-screen step that settles who leaves and who comes in after a match (section 2).
- **(c)** item 1.6: changing a side's lineup during a match, in every kind of match (section 3).

Decisions made here for the product owner are listed in section 4, each with its alternative. The questions only they can answer are in section 6.

In the paths below, `app/` is `apps/web/src/routes/app/`, `pelada/` is `apps/web/src/routes/app/pelada/$sessionId/` and `shared/` is `apps/web/src/routes/app/-shared/`.

## The choice for (a), at a glance

| | **A. "Times" with two views: Agora and Por partida** (recommended) | B. "Times iniciais", the rest in Partidas | C. One board with a match stepper |
| --- | --- | --- | --- |
| Tab name | Times | Times iniciais | Times |
| Before the first match | The board, as today | The board, as today | The board, as today |
| During the day | "Agora": the board with the day strip (today's). "Por partida": every match's two teams, read-only | The board (still editable, still changing) | The board, with a stepper: Partida 1 ... Partida N, Agora |
| After the day | Opens on "Por partida"; "Agora" is how the teams ended | The board as it ended, under a name that says "initial" | Opens on the last match; "Agora" is how the teams ended |
| Where a per-match team shows | "Por partida": a table, shirts by matches, who came in and who left marked | The Partidas tab (each row opens its two squads) and the team page | The board itself, one match at a time |
| Creating teams ahead | A column on "Agora" ("ainda não jogou"); it is offered to come in | The same | The same |
| Stored | Nothing new | Nothing new | Nothing new |
| Cost | Medium: one projection, one read-only view | Small: a rename, a link, squads in Partidas rows | Large: the shared board learns a read-only mode fed by match sides |
| Main risk | Two views to learn (the second only appears once a match exists) | The name is false as soon as someone moves a card or taps "Misturar tudo" | One match at a time: no way to see the day; who was waiting during a past match is not known, so only its two sides can be drawn |

## 1. The Times tab (a)

### 1.1 What the tab shows today

Read from `pelada/times/index.tsx`, `pelada/-shared/team-editor/team-editor.tsx` and `day-board.tsx`:

| When | What Times shows |
| --- | --- |
| Before the first match (scheduled, or live with no match) | The plain board (`BoardEditor`): a suggestion until "use these" or the first change, then the stored session teams. |
| Live, with at least one match | The same board, plus (`DayBoard`): the day strip above it (Agora, Próxima, De fora), a mark on each column ("jogando", "próximo", "fora há 2", "ainda não jogou"), each card's games today, a "no Verde" mark on someone lent, the waiting column in the order of the line. The strip opens "Preparar próxima partida" beside the board. |
| Finished | The plain board again: the session teams as they were left. No strip, no marks. |

And the fact under it, which is the source of the confusion: **the board is not "the starting teams" and it is not "the teams of each match". It is the teams as they stand now**, and during a day it changes only in two ways:

1. Someone edits it (`editTeams`: a card moved, a team added, "Fica no time").
2. A match starts with `keepAsTeams` (`teamsFollow` in the mock backend): "Misturar tudo", or a "Time de fora" made of the people waiting. Then the board is rewritten to the two sides, and a new team becomes a new column. Two sides picked by hand ("Escolher times") do not: they are sent with `keepAsTeams: false`, play that match and leave the board as it was.

Every other change of match leaves the board untouched: winner stays, a short team borrowing two, two people coming in for two of the losers. The match's sides hold who played (a copy at kick-off); the board does not move.

So today:

- On a day with rotation, **nothing on Times says who played each match**. That is on Partidas (a list of results), on each match's page (its lineups) and on a team's page ("Ao longo do dia", `teamStory`), one team at a time.
- After a "Misturar tudo" the starting teams are gone from the board. They survive only as the sides of the first matches.
- A side made by hand for one match, without becoming a team, has no column at all.
- The same component is step 2 ("Times") of Dia do jogo, and `BoardEditor` is shared with a championship's Times.
- Who sees it: the group's people get the board (editable only with `board.operate`); someone from outside the group who may see the pelada gets plain lists of the teams (`TeamLists`); a visitor gets nothing (not found).

What must hold in any option (architecture.md section 18): a session team is the present, a match's sides are the past, and nothing new is stored. Every team "made during the day" already exists as a match side; the options differ only in where it is shown.

### 1.2 What can be derived

One projection, new, in `packages/domain/src/day-line.ts`, over what `teamStory` already reads:

```ts
/** A shirt over the day: every side that wore one id, in match order. */
type DayShirt = {
  teamId: TeamId
  /** The board team, while it exists. Absent: a side made for a match, or a team since deleted. */
  team?: TeamSheet
  /** One per match it played: `teamStory`'s row (squad, joined, left, reinforcements, score). */
  matches: TeamStoryRow[]
}
type DayTeams = {
  /** Finished and live matches, oldest first, each with both sides as played. */
  matches: { match: Match; number: number; home: SideSheet; away: SideSheet }[]
  /** Board teams in board order, then shirts that no longer have a column, by first match. */
  shirts: DayShirt[]
}
function dayTeams(input: DayLineInput): DayTeams
```

Who was outside during a past match is **not** in it, on purpose: presence has no times, so "present and not playing match 1" would list someone who arrived for match 3. Who is outside is shown only for the match being played and the next one, where `dayLine` already knows it.

"The starting team of a shirt" is derived too: its side in its first match. It is exact for every team that played and unknown for a team that never did (its column on "Agora" is the only record, which is right: it never became the past). A match with no lineup (score only) shows its two shirts and "sem escalação"; a day with only a tally has no matches and none of this is drawn.

### 1.3 Option A: "Times" with two views (recommended)

- **Name**: Times. The tab is the home of every team of the day, so the name stays general.
- **Two views**, one segmented control at the start of the toolbar: **Agora** and **Por partida**. The control appears with the day's first match; before it the tab is exactly today's board, so the easy day sees nothing new.
- **Agora**: today's board with the day strip, unchanged. It is the present, it is editable, and it is what the next match draws from. Teams created ahead are columns here: a third team made from the waiting list is "ainda não jogou" and is offered to come in (it already is, through `teamLine`).
- **Por partida**: read-only, from `dayTeams`. Every match with both teams as they played, each person with their avatar, and what changed for that shirt since its match before: "entrou" (ring in the positive colour) and, on a muted line under the squad, "saíram: Dudu, Léo". Someone playing for a shirt that is not theirs shows their own team's badge. A tap on a match opens its page; a tap on a shirt's name opens the team as it played that day (the resenha's side view, which already exists); a tap on a person opens them beside the screen, as everywhere.
- **Per-match teams that have no column** (a side picked by hand for one match) show here like any other, under the name and colours the match kept.
- **"Guardar como time"** in a match side's menu on "Por partida", for whoever runs the board: makes that side a team of the board through `editTeams` (the people leave the teams they were in, as any board move). This is "creating a team from one that was made on the pitch", by an ordinary command.
- **After the day**, the tab opens on "Por partida" (the day is the past now); "Agora" is relabelled **Como terminou** and stays editable as today.
- **Dia do jogo, step 2** keeps only the board ("Agora"): the step is for making teams. **A championship's Times** is untouched: the switch lives in the pelada's wrapper, not in `BoardEditor`.
- **Who sees what**: the group's people see both views, "Agora" editable only with `board.operate`, "Por partida" read-only for everyone. Someone from outside the group who may see the pelada keeps today's plain lists in place of "Agora" and gets "Por partida" as well (it shows no more than the matches' pages do). A visitor still gets nothing. In options B and C the audiences are today's.
- **A team for later made of people who are playing now** is also a column on "Agora": moving them on the board does not touch the match being played (its sides are a copy), and the next match reads the board, so the new team is offered to come in once they are free.

360 wide, "Por partida":

```
+----------------------------------------+
| <  Pelada de sábado            [share] |
| Geral  Times  Partidas  Jogadores  ... |
+----------------------------------------+
| [ Agora | Por partida ]     [Todos v]  |   <- filter by shirt: Todos, Azul, Laranja...
+----------------------------------------+
| PARTIDA 3 · ao vivo            2 x 1 > |
| (A) AZUL            (V) VERDE          |
| (a) Rafa            (a) Bia            |
| (a) Caio            (a) Gil            |
| (a) Igor            (a) Nico           |
| (a) Juca            (a) Tom            |
| (a) Lipe            (o)(a) Dudu (L)    |   <- (o) = entrou; (L) = badge of his own team
| (a) Pepe            (o)(a) Léo  (L)    |
| de fora agora: Beto, Fabi, Raul +2  >  |   <- only on the live match: opens the line
+----------------------------------------+
| PARTIDA 2                      3 x 1 > |
| (A) AZUL            (L) LARANJA        |
| (a) Rafa            (a) Dudu           |
| ...                 (o)(a) Caio        |
|                     saíram: Marcos     |
+----------------------------------------+
| PARTIDA 1                      1 x 0 > |
| ...                                    |
+----------------------------------------+
```

Newest first while the day is live (what just happened is on top), oldest first once it is finished (the day reads as a story). Each match is one card, the two squads side by side at 164px each, 32px rows (`PlayerAvatar` `sm`): read-only rows need no 44px target; the card's header and each name are the tap targets.

1280 wide, "Por partida": a table, shirts down, matches across, so a team's day reads along its row and a match reads down its column. The first column is sticky; the table scrolls sideways past about six matches.

```
+-----------------------------------------------------------------------------------------------------+
| <  Pelada de sábado   sáb 5 dez, 16h   Arena Tijuca                              [..][share]        |
| Geral   Times   Partidas   Jogadores   Estatísticas   Caixa   Mídia                                 |
+-----------------------------------------------------------------------------------------------------+
| [ Agora | Por partida ]                                             [Tabela | Cartões]  [Todos v]  |
+--------------+------------------+------------------+------------------+------------------+----------+
|              | PARTIDA 1        | PARTIDA 2        | PARTIDA 3 (o)    | PRÓXIMA          |          |
|              | Azul 1 x 0 Lar.  | Azul 3 x 1 Lar.  | Azul 2 x 1 Verde | Verde x quem     |          |
|              |                  |                  | ao vivo          | ganhar           |          |
+--------------+------------------+------------------+------------------+------------------+          |
| (A) AZUL     | (a) Rafa         | os mesmos 6      | os mesmos 6      | se ganhar        |          |
| 3 jogos      | (a) Caio G.      |                  |                  |                  |          |
| 2V 0E 0D     | (a) Igor         |                  |                  |                  |          |
|              | (a) Juca         |                  |                  |                  |          |
|              | (a) Lipe         |                  |                  |                  |          |
|              | (a) Pepe         |                  |                  |                  |          |
+--------------+------------------+------------------+------------------+------------------+          |
| (L) LARANJA  | (a) Dudu         | (a) Dudu         |        -         | se ganhar        |          |
| 2 jogos      | (a) Léo          | (a) Léo          |                  |                  |          |
| 0V 0E 2D     | (a) Beto         | (a) Beto         |                  |                  |          |
|              | (a) Fabi         | (a) Fabi         |                  |                  |          |
|              | (a) Raul         | (a) Raul         |                  |                  |          |
|              | (a) Marcos       | (o)(a) Caio      |                  |                  |          |
|              |                  | saiu: Marcos     |                  |                  |          |
+--------------+------------------+------------------+------------------+------------------+          |
| (V) VERDE    |        -         |        -         | (a) Bia (a) Gil  | (a) Bia (a) Gil  |          |
| 1 jogo       |                  |                  | (a) Nico (a) Tom | (a) Nico (a) Tom |          |
|              |                  |                  | (o)(a) Dudu (L)  | [vaga] [vaga]    |          |
|              |                  |                  | (o)(a) Léo  (L)  |                  |          |
+--------------+------------------+------------------+------------------+------------------+          |
| DE FORA      |                  |                  | Beto Fabi Raul   | (a fila, na      |          |
| agora        |                  |                  | Edu Marcos       |  ordem)          |          |
+--------------+------------------+------------------+------------------+------------------+----------+
```

- The "De fora" row is filled only under the live match and the next one (see 1.2): for a past match the app does not know who was there waiting, and does not guess.
- A cell whose squad is the same as that shirt's match before reads "os mesmos 6" (one line; a tap opens the names), so a day of fixed teams is a short table and a changing day shows exactly where it changed.
- The "Próxima" column is the next match as it resolves now (`useLiveMatchUp`), read-only, and a link to the step of section 2 for whoever runs the board.
- "Cartões" is the phone layout in a grid (two cards per row at 1280, three at 1920) for who prefers matches to shirts. The choice is kept per device.
- At 768 the table shows with a narrower first column; with a side panel open (a player beside it) the view lays out by its own width (`@container/hub`): under about 640px it is the cards.

Cost: `dayTeams` in the domain; one view folder (`pelada/times/-index/by-match/`); the switch and its search param in `times/index.tsx`; "Guardar como time" is one `editTeams` call. No contract change. About one session.

Trade-offs: two views to learn, softened by the second only existing once there is a match. The "starting teams" are not a third view: they are the first column of the table. A group that wants to keep its starting teams intact while mixing can still not do so on "Agora" (a mix rewrites the board, by design); "Por partida" is where they stay visible.

### 1.4 Option B: "Times iniciais", and the rest in Partidas

- **Name**: Times iniciais (the product owner's first instinct).
- **The tab** is today's board, unchanged, strip included.
- **Per-match teams** go where matches already are: each row of the **Partidas** tab gains an expander with its two squads and the "entrou / saíram" marks; the team page keeps "Ao longo do dia". Times gains one line under the strip, "Ver os times de cada partida", leading to Partidas.
- **Creating ahead**: columns of the board, as in A.

360: Times is today's screen under a new tab label. Partidas:

```
+----------------------------------------+
| Geral  Times iniciais  Partidas  ...   |
+----------------------------------------+
| Partida 3 · ao vivo                    |
| (A) Azul   2 x 1   Verde (V)       [v] |   <- expander
|   (a) Rafa          (a) Bia            |
|   (a) Caio          (a) Gil            |
|   ...               (o)(a) Dudu (L)    |
| Partida 2                              |
| (A) Azul   3 x 1   Laranja (L)     [>] |
| Partida 1                              |
| (A) Azul   1 x 0   Laranja (L)     [>] |
+----------------------------------------+
```

1280: Partidas keeps its list at the left and shows the opened match's two squads beside it (list and detail side by side); no table of shirts by matches.

```
+----------------------------------------------------------------------------------------------+
| Geral   Times iniciais   Partidas   Jogadores   Estatísticas   Caixa   Mídia                  |
+------------------------------------+---------------------------------------------------------+
| Partida 3 · ao vivo   Azul 2x1 Ver.|  PARTIDA 2      Azul 3 x 1 Laranja        [Abrir]       |
| Partida 2  <          Azul 3x1 Lar.|  (A) AZUL               (L) LARANJA                     |
| Partida 1             Azul 1x0 Lar.|  (a) Rafa               (a) Dudu                        |
|                                    |  (a) Caio G.            (a) Léo                         |
|                                    |  ...                    (o)(a) Caio    saiu: Marcos     |
+------------------------------------+---------------------------------------------------------+
```

Cost: small. A label, the expander (the same squad component A would build), one link. No domain work beyond `teamStory`.

Trade-offs: the name is true only until the first card is moved or the first "Misturar tudo"; from then the tab called "initial" shows teams that are not. The honest fix would be to freeze the board once a match starts, but the board is what the next match reads (a team coming in has first call on its own people, "Fica no time", a late arrival completing a team), so freezing it breaks the day's flow. And the teams of the day are then explored in two tabs.

### 1.5 Option C: one board with a match stepper

- **Name**: Times.
- **One board**, and above it a stepper: `< Partida 2 de 3 >  [Agora]`. On "Agora" it is today's board. On a match, the board is read-only and drawn from that match: its two sides as columns, and nothing else. Who was waiting during a past match is not known (presence has no times; the other teams' columns of that moment were never stored), so the rest of the board cannot be drawn for it.
- **Creating ahead**: columns on "Agora".

360:

```
+----------------------------------------+
| Geral  Times  Partidas  Jogadores  ... |
+----------------------------------------+
| [<]  Partida 2 de 3  [>]      [Agora]  |
| Azul 3 x 1 Laranja                  >  |
+----------------------------------------+
| +--------------+ +--------------+      |
| | AZUL         | | LARANJA      |  >   |   <- read-only cards, scroll sideways
| | (a) Rafa     | | (a) Dudu     |      |
| | (a) Caio     | | (a) Léo      |      |
| | ...          | | (o)(a) Caio  |      |
| +--------------+ +--------------+      |
```

1280:

```
+----------------------------------------------------------------------------------------------+
| [<] Partida 2 de 3 [>]   Azul 3 x 1 Laranja                                     [Agora]      |
+----------------------------------------------------------------------------------------------+
| +-----------+ +-----------+                                                                  |
| | AZUL      | | LARANJA   |    (the other teams and who waited are not known for a past      |
| | (a) Rafa  | | (a) Dudu  |     match: only its two sides are drawn)                         |
| | (a) Caio  | | (a) Léo   |                                                                  |
| | ...       | | (o) Caio  |                                                                  |
| +-----------+ +-----------+                                                                  |
+----------------------------------------------------------------------------------------------+
```

Cost: large. `BoardEditor` (588 lines, shared with championships) would take a read-only mode with columns that are not teams; cards, menus, drag and the toolbar all need an "off" state.

Trade-offs: it looks like the tool people know, but shows one match at a time, so "how did Laranja change over the day" still needs stepping back and forth. The board "as it was" for teams that did not play that match is not stored and must not be invented, so a past match can only show two columns on a tool built to show the whole day's people.

### 1.6 Recommendation

**Option A.** It answers both halves of what the product owner said: the tab still builds the starting teams (nothing changes before the first match), and it becomes the place to explore every team that was used or made, without storing anything and without a name that stops being true. It costs one projection and one read-only view, and leaves the shared board alone. B is the fallback if the tab must not grow: then call it "Times" anyway, and take only the squads in Partidas.

## 2. Who goes in and who leaves: the full-screen step (b)

### 2.1 What is wrong today

"Preparar próxima partida" is one panel (`NextMatchPanel`) that is the whole between-matches screen in Dia do jogo, a sheet behind the "Próxima" row during a match, and a side panel on Times. Everything is on it at once: the rule chips, "Sai", both sides, "Entra", the line, a list/pitch toggle, the length, the place and the start button. Nothing says in which order to read it, the criterion in force (who leaves, who comes in) is visible only as a suffix on a row label, changing it means leaving for the settings sheet, and how many come in cannot be said at all: under "ordem da fila" everyone outside who fits is listed, and each one not wanted is sent back by hand.

The model under it is right and stays: rules that only prepare (`RotationRules`), a plan of overrides for one match (`NextMatchPlan`), resolved late (`resolveNext`), with `needs`, `notes` and `changes`.

### 2.2 The shape: a card, then a step

**Between matches, Dia do jogo shows a card, not the panel.** Under the last match's line (C13.2), one card with the next match in two lines and two buttons:

```
+----------------------------------------+
| PRÓXIMA PARTIDA                    [?] |
| (A) Azul  x  Laranja (L)               |
| Sai: escolha 2 do Laranja              |
| Entra: (a) Caio  (a) Zé                |
| [        QUEM SAI, QUEM ENTRA        ] |   <- primary while something is owed
| [ Começar jogo ]                       |   <- off, reads "Escolha quem sai (2)"
+----------------------------------------+
```

- **Nothing is owed** (fixed teams, a whole team for a whole team, a criterion that already listed everyone): "Começar jogo" is the primary, court-size button and "Quem sai, quem entra" is the secondary one. **The default path is one tap**, as today.
- **Something is owed** (who leaves by hand, a draw nobody decided): the primary button is the step, labelled by what is owed ("Escolher quem sai (2)", "Empate: quem fica?"), and the start is off and says why (`StartLabel`, unchanged).
- The length and the place stay on this screen, beside the card, as today.

**The step is a full-screen surface**: a `Dialog` whose popup is `fixed inset-0` with a `ToastAnchor at="top"` of its own, the pattern of `shared/data-table/table-pane.tsx` and the media viewer. Not a centred dialog, not a sheet. It opens over Dia do jogo (keeping its court theme) and over the pelada's hub, has a close button in its header, and its action sits in a footer that stays while the body scrolls. It has no Save: every tap is a live plan write (`planNextMatch`, optimistic, as today), so closing it loses nothing and a second organizer sees each tap.

The step asks **four questions in the order they are decided**, each a block with its question as the heading, the answer in large type, and its other answers one tap away. This is what "Empate. E agora?" does: one question, the rule's answer first, the others beside it.

1. **Quem fica?** The teams (the rule chips of today).
2. **Quem sai?** Who gives a place, when only part of a team leaves.
3. **Quem entra?** How many, and who.
4. **Posições.** Where each one plays.

Questions that have nothing to decide are not drawn: with two fixed teams and nobody outside the step is question 1 and the two sides; with a whole team for a whole team, 2 and 3 are one line each ("Sai: Laranja (6)", "Entra: Verde (6)").

### 2.3 At 360 wide

Scenario: Azul 3 x 1 Laranja, six a side, three people outside (Caio, Zé, Marcos), rules at their defaults (winner stays, who leaves by hand, who comes in by the line).

```
+----------------------------------------+
| PRÓXIMA PARTIDA                [cog][x]|   cog = the day's rules (Rodízio)
| Azul 3 x 1 Laranja                     |
+----------------------------------------+
| 1  QUEM FICA?                          |
| [ (A) AZUL FICA  ganhou             v ]|   the rule's answer; v = the other answers
|                                        |
| 2  QUEM SAI?        faltam 2 do Laranja|   what is owed, always visible
| [Escolho][Mais tempo][Jogou mais][Sort.]|  the criterion, for this match
| (L) LARANJA                            |
| [ (a) Dudu      3 jogos · há 3     ( )]|   44px rows; tap = sai
| [ (a) Léo       3 jogos · há 3     ( )]|
| [ (a) Beto      2 jogos · há 2     ( )]|
| [ (a) Fabi      2 jogos · há 2     ( )]|
| [ (a) Raul      2 jogos · há 1     ( )]|
| [ (a) Edu  G    3 jogos · há 3     ( )]|   keeper last
|                                        |
| 3  QUEM ENTRA?            [-] 2 de 3 [+]|  how many come in
| [Fila][Jogou menos][Sorteio][Escolho]  |
| [ (a) Caio   1º · 0 jogos          (x)]|   entra; x = fica de fora desta
| [ (a) Zé     2º · 1 jogo           (x)]|
| [ (a) Marcos 3º · 2 jogos   de fora ( )]|  tap = entra no lugar de quem não coube
|                                        |
| 4  POSIÇÕES              [Lista|Campo] |
| +-----------------+ +----------------+ |
| | (A) AZUL        | | (L) LARANJA    | |   the two sides as they will play
| |   [  pitch  ]   | |   [  pitch  ]  | |   tap two = trocam de lugar
| +-----------------+ +----------------+ |
| [ Ajustar escalação ]                  |
+----------------------------------------+
| [        Escolha quem sai (2)        ] |   fixed footer: "Começar jogo" when nothing is owed
+----------------------------------------+
```

- **Each block is short when it is decided.** Once two of Laranja are tapped, block 2 folds to its answer ("Saem: (a) Dudu (a) Léo  [Mudar]") and the footer turns into "Começar jogo". A block the rules already answered opens folded; a block that owes something opens unfolded. So the organizer who needs nothing sees four answered lines and the start button, and the one who must choose sees the question that waits, open.
- **The row says why**: each candidate to leave shows games today and for how many matches in a row they have been on ("há 3"); each candidate to come in shows their turn and games. These are the numbers the criteria use, so a criterion's choice can be checked at a glance.
- **A draw nobody decided** makes block 1 the open one: "EMPATE. QUEM FICA?" with the two teams as two court-size buttons, "Sortear" and "Saem os dois" under them. See 2.7 for how this meets "Empate. E agora?".
- **A side with nobody in goal** shows "Sem goleiro" on its pitch in block 4; a tap lists who can go in goal (today's `intoGoal`). It does not hold the start.

### 2.4 At 1280 wide

The blocks become columns: who leaves on the left, the two sides as they will play in the middle (list and pitch both in sight, no toggle), who comes in and the rest of the line on the right. Block 1 is the toolbar. The footer keeps the start, centred.

```
+-----------------------------------------------------------------------------------------------------+
| PRÓXIMA PARTIDA    Azul 3 x 1 Laranja                                                    [cog] [x]  |
| QUEM FICA?  [(A) Azul fica][(L) Laranja fica][Saem os dois][Mesmos times][Misturar][Escolher times] |
+----------------------------+----------------------------------------+-------------------------------+
| QUEM SAI?   faltam 2       |  (A) AZUL  7,1      (L) LARANJA  6,9   | QUEM ENTRA?     [-] 2 de 3 [+]|
| do Laranja                 |  (a) Rafa           (a) Dudu           | [Fila][Jogou menos][Sorteio]  |
| [Escolho][Mais tempo]      |  (a) Caio G.        (a) Léo            | [Escolho]                     |
| [Jogou mais][Sorteio]      |  (a) Igor           (a) Beto           |  #  jogador      jogos  fora  |
|                            |  (a) Juca           (a) Fabi           |  1 (a) Caio  (x)   0     -    |
|  jogador     jogos  há     |  (a) Lipe           (a) Raul           |  2 (a) Zé    (x)   1     1    |
| (a) Dudu       3     3  ( )|  (a) Pepe           (a) Edu  G         |  ---------------------------  |
| (a) Léo        3     3  ( )|                                        |  DE FORA                      |
| (a) Beto       2     2  ( )|  +-------------+   +-------------+     |  3 (a) Marcos ( )  2     0    |
| (a) Fabi       2     2  ( )|  |    pitch    |   |    pitch    |     |                               |
| (a) Raul       2     1  ( )|  |             |   |             |     |  [+ Chegou alguém]            |
| (a) Edu  G     3     3  ( )|  +-------------+   +-------------+     |                               |
|                            |  [ Ajustar escalação ]                 |                               |
+----------------------------+----------------------------------------+-------------------------------+
|                                    [ Escolha quem sai (2) ]                                         |
+-----------------------------------------------------------------------------------------------------+
```

The step lays out by its own width (`@container`), so at 768 it is the phone's order in two columns (blocks 1 to 3 at the left, block 4 at the right), and at 1920 the three columns are capped at a readable width and centred. Dragging a row from "De fora" onto a side is the same move as the taps and optional.

### 2.5 The default path and each override

Taps are counted from the card of 2.2 to the match starting.

| Case | Default | Taps |
| --- | --- | --- |
| Fixed teams, or a whole team for a whole team | nothing asked | **1** (Começar jogo) |
| Part of a team leaves, criterion set (mais tempo, jogou mais, sorteio) | leavers and entrants listed on the card | **1** |
| Part of a team leaves, by hand (the default rule) | the step opens on block 2 | **2 + one per person** (open, tap each, start in the footer) |
| A draw nobody decided | the step opens on block 1 | **3** (open, the team, start) |

| Override, for this match only | Where | What it writes |
| --- | --- | --- |
| Another team stays, both out, same teams, mix, pick teams | block 1 | `plan.rule`, `plan.stays`, `plan.sides` (today) |
| Another team comes in | block 1, the entering side's name | `plan.entering`, `plan.outside` (today) |
| How many come in | block 3, the stepper | `plan.count` (new) |
| The criterion for who leaves | block 2, the chips | `plan.leaves` (new) |
| The criterion for who comes in | block 3, the chips | `plan.enters` (new) |
| This person leaves / stays after all | a tap on their row | `plan.out`, `plan.picks` (today: `leave`, `putBack`) |
| This person comes in / waits | a tap on their row | `plan.picks`, `plan.out` (today: `comeIn`, `sendBack`) |
| Draw again | the dice beside a criterion that drew lots | `plan.draw` (today) |
| A place on the pitch, the goal, the formation | block 4 | `plan.sides` (today: `intoGoal`, `adjust`) |
| Back to what the rules say | "Desfazer minhas escolhas" in the header menu | the plan cleared (today) |
| The rule for the rest of the day | the cog: the pelada's settings at "Rodízio" | `setSessionRules` (today) |

**The criteria.** The product owner's list maps onto the rules like this:

| Who leaves (`LeavesRule`) | Label | Today | Order |
| --- | --- | --- | --- |
| `byHand` | Escolho | exists | nobody listed |
| `longestOn` | Há mais tempo em campo | **new** | most matches in a row on the pitch, then most games today |
| `mostPlayed` | Quem jogou mais | exists | most games today |
| `random` | Sorteio | exists | lots among everyone of the side |

| Who comes in (`EntersRule`) | Label | Today | Order |
| --- | --- | --- | --- |
| `line` | Fila | exists | out the longest, then fewest games |
| `leastPlayed` | Quem jogou menos | **new** | fewest games today |
| `random` | Sorteio | **new** | lots among everyone outside |
| `byHand` | Escolho | exists | nobody listed |

"Lots among the players level on matches played" is not a fifth criterion: it is what **every** criterion does at the cut. When the last place to give (or to take) falls among people level on the criterion's numbers, the app draws lots among them, says so on the block ("sorteio entre 3 empatados") and shows the dice to draw again. Today `mostPlayed` breaks that tie silently (by the run on the pitch, then a hash the organizer cannot re-draw); that tie-break becomes the visible, re-drawable coin, and the run on the pitch becomes the criterion of its own that the product owner asked for.

A goalkeeper is still the last to be listed to leave, and only for another goalkeeper, under every criterion.

**How many come in.** By default everyone outside who fits: `min(people outside, places the side can give)`. When more are outside than a team holds, the first by the criterion come in and the rest stay in "De fora", in order. The stepper lowers or raises the number for this match (from 0 to that maximum); a tap on a person overrides it for that person, as today. With a whole team coming in the stepper is not drawn: the team comes in whole.

### 2.6 Words

New and changed ids, in `packages/i18n/src/messages/pt-BR/next-match.ts` (prefix `nextStep.`) and `rotation.ts`:

| Id | Text |
| --- | --- |
| `nextStep.title` | Próxima partida |
| `nextStep.open` | Quem sai, quem entra |
| `nextStep.open.leaves` | Escolher quem sai ({count}) |
| `nextStep.stays.ask` | Quem fica? |
| `nextStep.stays.draw` | Empate. Quem fica? |
| `nextStep.stays.won` | {team} fica · ganhou |
| `nextStep.leaves.ask` | Quem sai? |
| `nextStep.leaves.answer` | Saem: |
| `nextStep.enters.ask` | Quem entra? |
| `nextStep.enters.count` | {count} de {total} |
| `nextStep.enters.less` / `.more` | Entra um a menos / Entra um a mais |
| `nextStep.places.ask` | Posições |
| `nextStep.change` | Mudar |
| `nextStep.lots` | sorteio entre {count} empatados |
| `nextStep.row.on` | há {count} |
| `nextStep.row.on.help` | Partidas seguidas em campo |
| `nextStep.help` | Aqui você decide a próxima partida. O que aparece escolhido vem das regras do rodízio da pelada; tudo o que você mudar vale só para esta partida. |
| `rotation.leaves.longestOn` | Quem está há mais tempo em campo |
| `rotation.enters.leastPlayed` | Quem jogou menos partidas |
| `rotation.enters.random` | Sorteio |
| `nextMatch.leaves.by.longestOn` | há mais tempo |
| `nextMatch.title`, `play.pick` | "Próxima partida" (the card and the step share it; "Preparar próxima partida" goes) |

The short chip labels in the step ("Escolho", "Mais tempo", "Jogou mais", "Sorteio", "Fila", "Jogou menos") are `nextStep.leaves.<rule>` and `nextStep.enters.<rule>`; the settings form keeps the long ones. The only always-visible texts are the questions and what is owed ("faltam 2 do Laranja"), which the organizer must read to act; the explanation is behind the header's "?".

### 2.7 How it meets the rest

- **"Empate. E agora?"** (C13.3, C13.4) settles the **match**: extra time, golden goal, a shoot-out, or ending level. The step settles the **next match**. They never ask the same thing: when the card gave the match a winner, `matchResultOf(...).winner` stays and the step asks nothing; when it ended level, the day's draw rule answers (`longerLeaves` by default, per the product owner's answer 4) and block 1 shows that answer folded, with its note ("Empate: sai quem estava há mais tempo"); only under the `ask` rule, or when the rule cannot apply (both came on together), does block 1 open as "Empate. Quem fica?".
- **During a match**, the "Próxima" row under "Fim de jogo" opens the same step, read as it is today while a match is played (open places "de quem perder", a side "quem ganhar"). Nothing is owed before the whistle, so its footer is "Pronto" (closes it). On a wide screen the next-match column of Dia do jogo shows the card of 2.2 instead of the whole panel.
- **On Times**, the day strip opens the same step, full screen, with "Começar jogo" in its footer as the side panel has today.
- **Whoever may not run the board** never sees Dia do jogo (it is for `board.operate` only). The group's people reach the next match from the day strip on Times and on the pelada's overview, which opens the step read-only: the answers, no chips, no counts owed, no footer action. Someone from outside the group and a visitor see no strip and no step, as today.
- **Writing a match down afterwards** is untouched: the record sheets keep `useMatchUp` with `recordRotationRules` and their own state.

### 2.8 What is reused and what is new

Reused as it is:

- `NextMatchPlan` and every field it has; `planNextMatch` (compare-and-set, optimistic, `board.operate`), `startSessionMatch`, the plan dying with the match.
- `resolveNext`, `NextPreview` with `needs`, `notes`, `changes`, `startable`, `holdsStart`; `substituteInto`; `dayLine`, `teamLine`, `byTurn`, `byMostPlayed`.
- `useLiveMatchUp` and what it already exposes: `leave`, `putBack`, `comeIn`, `sendBack`, `drawAgain`, `decideDraw`, `intoGoal`, `enter`, `adjust`.
- Components: `ChangeRows` (the person and team chips), `SidePitch`, `FillPlace` (an open place, the entering team), `OutsideLine`, `StartLabel`, `LineupEditor`.

New in the domain:

| Where | What |
| --- | --- |
| `rotation-rules.ts` | `LeavesRule` gains `longestOn`; `EntersRule` gains `leastPlayed` and `random`. Stored rules of before parse as they are. |
| `next-match.ts` | `NextMatchPlan` gains `leaves: LeavesRule.optional()`, `enters: EntersRule.optional()` (this match's criteria; absent: the day's) and `count: z.number().int().min(0).max(11).optional()` (how many of the people outside come in; absent: as many as fit). `isEmptyNextPlan` reads the three. Read tolerantly, as the rest: a count above what fits is what fits. |
| `rotation.ts` | `NextOverrides` carries the three; `surveyNext` reads `overrides.leaves ?? rules.leaves` and `overrides.enters ?? rules.enters`; `auto` and `leaversFirst` take the new orders; ties at the cut use the re-drawable coin (`coin`, which already reads `overrides.draw`). `NextPreview` gains `entering: { count: number; most: number }` (for the stepper) and, per `NextChange`, `lots?: { among: number }` (for "sorteio entre N empatados"). |
| `day-line.ts` | `byLongestOn` (the run on the pitch, which `byMostPlayed` computes today as its tie-break, lifted out) and `byLeastPlayed`. |

Contract: no new command and no new resource. `planNextMatch`'s input is the plan, which grows by three optional fields; `setGroupDefaults` and `setSessionRules` carry `RotationRules`, whose enums grow. After the change: `pnpm --filter @repo/api-client generate`. The mock handlers store what they are given and need no change.

New in the web app: `pelada/-shared/next-match/next-step.tsx` (the full-screen shell: `Dialog`, header, `ToastAnchor`, footer), `next-card.tsx` (the card of 2.2), `step-blocks.tsx` (the four questions, folded and open), `criterion-chips.tsx`; `use-match-up.ts` gains `setLeaves`, `setEnters`, `setCount`. `next-match-panel.tsx` is deleted once its three hosts use the card and the step; `rotation-rules-fields.tsx` lists the new options.

## 3. Changing a lineup during a match (c)

### 3.1 The answer

**It is an event, and it already exists.** A match's sides are a copy taken at kick-off; what happens to them afterwards is the match's own log, append-only: a `substitution` event carrying a `LineupChange`. `sideNow` replays them over `sideStart`. A session team (the board) is never touched by it, and a championship roster neither: the board is the present, the match is the past being written.

It is **not** a new concept and **not** a `lineup` event. A `lineup` event is a fix to who started ("the latest stands; substitutions apply on top of it"): it rewrites the beginning, with no moment. Using it for a change during play would say the newcomer started the match.

What exists (`LineupChange` in `packages/domain/src/match.ts`, written by `recordSubstitution`):

| Kind | Means |
| --- | --- |
| `swap` | one leaves, one comes in, in the same place |
| `out` | one leaves, nobody comes in: the side plays one short |
| `in` | one comes into an empty place |
| `position` | two on the pitch trade places |

What it cannot say, and what is added:

| Gap | Addition |
| --- | --- |
| Move someone to an empty place; change the formation; put people freely on the pitch (`spots`) | New kind **`arrange`**: `{ kind: 'arrange', formation, slots, spots? }`, a new arrangement of the **same people on the pitch**. Applied only when its slots hold exactly who is on the pitch at that point (else it changes nothing, like every change whose cause was undone). The bench is untouched. |
| A late arrival joining a side that is full (they wait on its bench) | New kind **`join`**: `{ kind: 'join', inId }`: joins the side's bench. |
| Someone brought in from outside the side's team is not marked as a reforço (a shortfall listed in `dynamic-teams.md`, S5) | `swap`, `in` and `join` gain **`reinforcement: z.boolean().optional()`**, stamped by the client when the person is not of that side's board team or roster at that moment, exactly as `withLoansMarked` does at kick-off. `sideNow` adds them to the side's `reinforcements`. It is stamped once and never re-read from the teams, so the past does not read the present. |

`recordSubstitution` keeps its name and its input (`change` is the union, which grows). No new command.

### 3.2 The four cases

| Case | Pelada | Championship |
| --- | --- | --- |
| **Swap a player in or out** | `swap`. Who comes in may be anyone who may play the day (`mayPlay`) and is not on the pitch for the other side: the side's bench first, then the people outside in the order of the line, then the other side's bench. | `swap`. Who comes in: the team's roster first (bench, then the rest of it), then, under "Reforço", anyone the championship knows (`mayPlayFor`). |
| **Move positions or the formation** | Two people trade: `position` (as today). A move to an empty place, a new formation, a drag on the pitch: `arrange`. | The same. |
| **A late arrival joins a side** | The side has a place: `in`. It is full: the sheet asks "No lugar de quem?" (a `swap`) or "Fica no banco" (`join`). In a pelada the usual answer is neither: a late arrival goes to the line and comes in at the next match (section 2); this is for "we were playing five, now we are six". | The same; they must be on the roster or come in as a reforço. |
| **Someone leaves** | `out` (plays one short) or `swap` (someone takes the place). Leaving the pelada for the day is a second, separate fact that the app cannot say well yet: see open question 5. | `out` or `swap`. An injury is logged as a moment (`injury`) beside it, as today. |

A mid-match change **never moves the board**. In a pelada, when the side stays for the next match it stays as it ended (`resolveNext` reads `sideNow` for a side that stays), so a swap made at minute 5 is still there in the next match; when the side goes out, the next resolve starts from the board, where nobody was moved. "Fica no time" (a board move) stays the one way to make it last.

One thing the build must settle here, because `swap` and `out` put whoever left on the side's bench: **a side that stays does not carry that bench into the next match.** Whoever was taken off goes back to the people outside (and to the line), so they are not counted as squad of a match they did not play; someone who left the pelada is out of both. `rotation.ts` builds a staying side from `sideNow`; C13.6 step 1 checks what it does with the bench today and makes it drop it.

A championship game has no sides until it starts (they are copied from the rosters at kick-off), so before kick-off there is nothing to change on the match: the roster and the game's plan (`MatchPlan.reinforcements`) are the tools, as today.

### 3.3 What the numbers read

Nothing changes in how statistics read a match; this is what they read, and what a lineup change does to it:

- **Who played** is `participantsOf`: the side's whole squad (pitch and bench) until a `swap`, `in` or `out` is logged on that side; from then on, who started plus who came in, plus any reserve named in a goal, card or save. `position`, `arrange` and `join` do not switch a side to "tracked". Someone who `join`s counts as squad.
- **This has an edge the easier entry point makes more common**: on a side with a bench, logging one substitution means every other reserve counts as not having played unless their entry is logged too. In a pelada it bites less: sides start at the team's size with the spare people outside, in the line, not on a bench; a bench appears there only through substitutions, which are logged by definition. In a championship it does. The sheet therefore says, on a side that has both a bench and a logged substitution, who counts ("Jogaram: 8 de 10") and marks each reserve "não entrou", with one tap to log that they did. That tap asks "No lugar de quem?" and writes a `swap`; its last answer, "Não sei", writes an `in` for them, which on a full side moves nobody (`applyChange` changes nothing without an empty place) and still counts them as having come in (`participantsOf` already reads it so). Within a match itself the same holds: whoever was swapped off started, so they keep their game.
- **Minutes** stay as architecture.md decided (section 18, "Minutes played"): each participant gets the match's whole timed length. A substitution's minute is not used to split it; that was rejected because minutes on substitutions are rarely logged, and stays rejected.
- **Games, wins, goals, "played with", affinity**: read `participantsOf`, so someone who came in counts for that side like anyone else, reforço or not.
- **The lineup shown**: the match page's "no início / agora (no fim)" switch reads `sideStart` and `sideNow`, as today; `arrange` makes "agora" show the new shape.
- **The logging review** is not judged on substitutions; unchanged.

### 3.4 The UI: "Escalação", in every match

Today the live screen's action row has "Troca", which opens `SubstitutionSheet`: two lists (Sai, Entra), two taps. It can swap, send out, bring into an empty place and trade two people; it cannot show where anyone plays, move someone to an empty place or change the formation, and who is a reforço is not said.

**The same button, a fuller sheet.** "Troca" stays the name on the action row (it is the word at the pitch) and opens `LineupSheet` (replacing `SubstitutionSheet`): a `Sheet`, so a bottom sheet on a phone and a sidebar from the right from tablet width up, with a close button in its header and "Pronto" in its footer. Each tap writes at once (session-day events are optimistic), so there is nothing to save.

A second entry point, where the eye already is: **the team bar over each half** of the live screen (name and badge) gains a small "Escalação" icon button that opens the sheet on that side.

Because `LiveMatch` and `LogEvent` are what every match screen mounts, the sheet is in **every instance of a match** with one change: a pelada's Dia do jogo, a championship's game page, a pelada match's page (live or finished, through "+ lance" then "Substituição"), and the data assistant's fixes. On a finished match it asks the minute, as today (optional, never inferred).

360 wide:

```
+----------------------------------------+
| Escalação                          [x] |
| [ (A) Azul ] [ (L) Laranja ]           |   which side
| Formação  [ 3-2 v ]                    |   the team's kept formations, then any
| +------------------------------------+ |
| |            (a)                     | |   the side's half pitch, standing up
| |         Rafa                       | |   tap one = selected (ring)
| |    (a)        (a)                  | |   then: another on the pitch = trocam
| |   Igor       Juca                  | |         an empty place     = vai pra lá
| |  (a)    (a)     (a)                | |         someone below      = entra no lugar
| | Caio   Lipe    Pepe                | |   drag = place freely
| |            (g)                     | |
| |           Edu                      | |
| +------------------------------------+ |
| Rafa selecionado   [ Sai sem troca ]   |   shown while someone is selected
|                                        |
| BANCO                                  |
| (a) Tom                                |
| DE FORA                                |
| (a) Caio    1º                         |   the line's order (pelada)
| (a) Zé      2º                         |
| DO OUTRO TIME / REFORÇO             >  |   folded
+----------------------------------------+
| Jogaram: 7                  [ Pronto ] |
+----------------------------------------+
```

1280 wide: the sheet is a sidebar from the right (about 480px), the same layout; the live screen stays in view at its left. On the match page of a finished match, where there is room, the pitch and the lists sit side by side.

```
+---------------------------------------------------------------+-------------------------------+
|  AO VIVO  Partida 3        12:40                              | Escalação                 [x] |
|  (A) Azul [esc]   2 x 1   Verde (V) [esc]                     | [ (A) Azul ] [ (V) Verde ]    |
|  +---------------------------+ +---------------------------+  | Formação [ 3-2 v ]            |
|  |        GOL AZUL           | |        GOL VERDE          |  | +---------------------------+ |
|  +---------------------------+ +---------------------------+  | |          pitch            | |
|     (desfazer)  (troca)  (cartão)  (+ lance)                  | +---------------------------+ |
|  [                   FIM DE JOGO                           ]  | BANCO     (a) Tom             |
|                                                               | DE FORA   (a) Caio 1º (a) Zé  |
|                                                               |-------------------------------|
|                                                               | Jogaram: 7        [ Pronto ]  |
+---------------------------------------------------------------+-------------------------------+
```

Taps, all also by keyboard (every marker and row is a button; a selected marker moves with the arrow keys, as on the board's Campo):

| To do | Taps | Writes |
| --- | --- | --- |
| Swap one for another | who leaves, who comes in | `swap` |
| Trade two places (the goal) | one, the other | `position` |
| Move to an empty place | the player, the place | `arrange` |
| Change the formation | the formation control | `arrange` |
| Place freely | drag, or tap then the grass | `arrange` (a run of moves is one line, written when the finger lifts) |
| Bring someone into an empty place | the person below | `in` |
| A late arrival on a full side | the person, then "No lugar de quem?" or "Fica no banco" | `swap` or `join` |
| Someone leaves, nobody comes in | the player, "Sai sem troca" | `out` |

Ways back (architecture.md section 19): the opposite action in the same sheet; the live board's "Desfazer" voids the last line, a lineup change included; each line is in the match's lines under the board, with its bin (which shows the "Desfazer" toast, as for any line). `arrange` lines are drawn in the timeline as one quiet line ("Azul mudou a formação: 3-2"), and a pure drag of positions is not drawn in the public timeline at all: it is in the log, not in the story.

Words: `lineupSheet.title` "Escalação", `lineupSheet.formation` "Formação", `lineupSheet.outAlone` "Sai sem troca", `lineupSheet.replace.ask` "No lugar de quem?", `lineupSheet.bench.join` "Fica no banco", `lineupSheet.bench` "Banco", `lineupSheet.outside` "De fora", `lineupSheet.others` "Do outro time", `lineupSheet.reinforcement` "Reforço", `lineupSheet.played` "Jogaram: {count}", `lineupSheet.played.of` "Jogaram: {count} de {total}", `lineupSheet.notIn` "não entrou", `lineupSheet.cameIn` "{name}, marcar que entrou", `lineupSheet.done` "Pronto", `timeline.arrange` "{team} mudou a formação: {formation}". `sub.*` ids that the old sheet alone used are deleted.

## 4. Decisions made for the product owner

Each was decided without them; the alternative is in italics.

1. **(a) The view of the past on Times is by match, not by team**, with a table of shirts by matches where there is room. *Alternative: by team only (a team's page already has "Ao longo do dia"), with no table.*
2. **(a) "The starting teams" are not a separate view**: they are each shirt's first match in "Por partida". *Alternative: store the board at the day's first whistle as a snapshot and show it as "Times iniciais" (new stored data, against "derive instead of storing", and a second source for who was in a team).*
3. **(a) After the day the tab opens on "Por partida"** and the board is relabelled "Como terminou". *Alternative: always open on the board.*
4. **(b) The between-matches screen shows a card and the step opens from a button**, as the product owner asked; it does not open by itself after "Fim de jogo". *Alternative: open it automatically whenever something is owed (one tap fewer, but a screen that jumps in after the whistle, over the result).*
5. **(b) One surface for the next match everywhere**: the full-screen step also replaces the side panel on Times and the sheet behind the "Próxima" row. *Alternative: keep the side panel on Times from tablet width up, so a card can be dragged from the board onto a side (two surfaces to keep in step).*
6. **(b) The step has no Save**: every tap is a live plan write, as team management is everywhere (architecture.md section 19). *Alternative: a draft applied by "Começar jogo" only (a second organizer and the players would not see the next match being decided, and a half-made choice is lost on close).*
7. **(b) Overriding a criterion for one match is three new optional fields of the plan** (`leaves`, `enters`, `count`). *Alternative: derive the count by sending the last of the line back one by one (`plan.out`), and change criteria only in the day's settings (no schema change, but "how many" breaks when someone arrives late, and the product owner asked for the criteria to be overridable per match).*
8. **(b) "Lots among those level" is the tie-break of every criterion, visible and re-drawable**, not a fifth option. *Alternative: a separate criterion "Sorteio entre os que jogaram mais" beside "Quem jogou mais".*
9. **(b) Two new criteria for who comes in** ("Quem jogou menos", "Sorteio"), to mirror who leaves, as asked ("the same choices for who comes in"). *Alternative: keep only the line and by hand: the line already puts who played least first among those out equally long.*
10. **(b) The title becomes "Próxima partida"** on the card and the step; the button names the act ("Quem sai, quem entra"). *Alternative: keep "Preparar próxima partida" as the step's title.*
11. **(c) A lineup change during play is a `substitution` event with two new kinds (`arrange`, `join`)**, not a new event type. *Alternative: a new `shape` event for formation and positions (cleaner name, but a second kind of line that `sideNow`, the timeline, undo and every reader must learn to replay in order with substitutions).*
12. **(c) Someone brought in mid-match from outside the side's team is marked a reforço by a flag on the event.** *Alternative: no mark (as today), and "reforço" stays only for kick-off loans and "Pedir reforço".*
13. **(c) Minutes stay the whole match per participant.** *Alternative: split by substitution minutes when every substitution of the match has one (rejected in architecture.md; it would need its own decision).*
14. **(c) "Troca" stays the action's name and opens the fuller sheet.** *Alternative: rename the action "Escalação" and keep a two-tap "Troca" beside it (five actions in a row at 360).*

## 5. Build plan

Three streams, matching backlog rows C13.5, C13.6 and C13.7. Each step leaves `pnpm check` passing and is looked at in the app at 360, 768, 1280 and 1920 (and with a side panel open where the screen has one). No tests are written (AGENTS.md). Each session leaves a `w13-<stream>-shared-files.md` note in the shared notes folder. `docs/backlog.csv` and `docs/roadmap.md` are the coordinator's.

### C13.5: the "who goes in, who leaves" step (after C13.2 and C13.3, which own the last-match card)

| Step | What | Files |
| --- | --- | --- |
| **1. Criteria and the plan's new fields** | `LeavesRule` + `longestOn`; `EntersRule` + `leastPlayed`, `random`; `NextMatchPlan.leaves`, `.enters`, `.count`; `isEmptyNextPlan` | `packages/domain/src/rotation-rules.ts`, `next-match.ts` |
| **2. The resolver** | `NextOverrides` carries the three; orders `byLongestOn`, `byLeastPlayed`; ties at the cut by the re-drawable coin; `count` caps who comes in by the line; `NextPreview.entering`, `NextChange.lots` | `packages/domain/src/rotation.ts`, `day-line.ts` |
| **3. Contract** | regenerate (`pnpm --filter @repo/api-client generate`); the seed's rules and the mock's stored plan need no change beyond types | `packages/api-client` (generated), `packages/mocks/src/seed.ts` only if types ask |
| **4. The hook** | `setLeaves`, `setEnters`, `setCount`; expose `entering` and `lots`; the record sheets untouched | `pelada/-shared/match-up/use-match-up.ts` |
| **5. The step and the card** | `next-step.tsx` (full-screen `Dialog`, `ToastAnchor`, header with cog, "?", "Desfazer minhas escolhas", footer), `step-blocks.tsx`, `criterion-chips.tsx`, `next-card.tsx`; folded and open blocks; the three layouts by container width | `pelada/-shared/next-match/` (new files; `change-rows.tsx`, `side-pitch.tsx`, `fill-place.tsx`, `outside-line.tsx`, `start-label.tsx` reused) |
| **6. The hosts** | Dia do jogo between matches shows the card (length and place beside it); the "Próxima" row and the wide next-match column open the step; Times' strip opens the step (the side-panel store and `PanelSide` go); `next-match-panel.tsx` and `panel-view.ts` deleted | `pelada/campo/-index/play-step.tsx`, `pelada/-shared/next-match/next-row.tsx`, `pelada/-shared/team-editor/day-board.tsx`, `pelada/-index/day-cards.tsx` |
| **7. Settings and words** | the new options in the rotation form; the ids of 2.6 | `shared/rotation-rules-fields.tsx`, `packages/i18n/src/messages/pt-BR/next-match.ts`, `rotation.ts`, `board.ts` |
| **8. Record** | architecture.md section 18: "Rotation rules" (the criteria, the per-match overrides, the count), "On the screens" (card and step replace the panel) | `docs/architecture.md` |

Steps 1 to 4 are domain and data and can be reviewed before any screen; 5 and 6 are the screens; 7 and 8 close it.

### C13.6: lineup changes during a match (after C13.5, which touches `play-step.tsx`)

| Step | What | Files |
| --- | --- | --- |
| **1. The change kinds** | `LineupChange` + `arrange`, `join`; `reinforcement` on `swap`, `in`, `join`; `applyChange` for both; `sideNow` adds flagged entrants to `reinforcements`; `participantsOf` treats `arrange` like `position` and `join` as squad | `packages/domain/src/match.ts` |
| **2. Contract and mock** | `recordSubstitution`: `join` is checked like `in` (may play, not on the other side's pitch); `arrange` is checked to hold exactly who is on the pitch; regenerate the client | `packages/mocks/src/backend.ts`, `packages/api-client` (generated) |
| **3. Data layer** | the wrapper stamps `reinforcement` (the side's board team or roster at that moment); still `sendOptimistic` with no refetch | `apps/web/src/lib/data/match-log.ts`, `commands.ts` |
| **4. The sheet** | `LineupSheet` replaces `SubstitutionSheet`: side switch, formation control (`KeptFormations` where the team exists), the half pitch with tap and drag, bench, outside, others; "Jogaram" and "não entrou"; the minute on a finished match | `shared/match/lineup-sheet.tsx` (new), `substitution-sheet.tsx` (deleted), `shared/match/live-match.tsx`, `log-event.tsx` |
| **5. Entry points and reads** | the "Escalação" button on each team bar of the live screen; the timeline's `arrange` and `join` lines; the match page's "agora" pitch draws the new shape; a championship game's sheet lists its roster and reforços | `shared/match/live-match.tsx`, `timeline.tsx`, `event-look.tsx`, `lineups.tsx`, `app/campeonatos/$competitionId/jogos/$matchId/index.tsx` |
| **6. Words and record** | the ids of 3.4; architecture.md section 18 ("Teams now and lineups then": the kinds; "Reforcos": the mid-match row; "who counts as having played") | `packages/i18n/src/messages/pt-BR/pelada.ts`, `match-play.ts`; `docs/architecture.md` |

### C13.7: the Times tab (after the product owner picks; independent of the two above)

For option A:

| Step | What | Files |
| --- | --- | --- |
| **1. The projection** | `dayTeams` beside `teamStory` | `packages/domain/src/day-line.ts`, `index.ts` |
| **2. The view** | cards (narrow) and the shirts-by-matches table (wide), the shirt filter, "os mesmos N", the "Próxima" column, "Guardar como time" | `pelada/times/-index/by-match/` (new: `by-match.tsx`, `match-card.tsx`, `shirts-table.tsx`, `squad-list.tsx`) |
| **3. The switch** | `?ver=partidas` validated in a small file (first-script rule), the segmented control in the toolbar's lead slot, the default view by the day's status, "Como terminou" | `pelada/times/index.tsx`, `pelada/times/-index/view.ts` (new), `pelada/-shared/team-editor/team-editor.tsx` (a `lead` slot passed to the board's toolbar), `shared/team-editor/board-editor.tsx` (the slot only) |
| **4. Words and record** | ids `teamsDay.*`; `screens.ts` if the view gets an entry; architecture.md section 18 ("On the screens") | `packages/i18n/src/messages/pt-BR/pelada.ts`, `apps/web/src/lib/screens.ts`, `docs/architecture.md` |

For option B: the tab label (`hub.teams`), the expander in `pelada/partidas/index.tsx` using the same `squad-list.tsx`, one link on Times. For option C: a read-only mode in `shared/team-editor/board-editor.tsx` and `shared/team-board/`, which should be planned on its own before anyone starts.

## 6. Open questions

1. **Which option for the Times tab: A, B or C?** Recommended: **A** ("Times" with "Agora" and "Por partida"). C13.7 waits for this.
2. **Should the step open by itself after "Fim de jogo" when something is owed?** Recommended: no, a button on the card (decision 4), as you described it. Say if you would rather save the tap.
3. **On Times, at a computer, is losing the side panel acceptable?** With one full-screen step (decision 5) the board is not in sight while the next match is prepared. Recommended: yes, one surface. The alternative keeps the panel beside the board from tablet width up.
4. **Do you want "Quem jogou menos" and "Sorteio" for who comes in** (decision 9), or is the line (out the longest, then fewest games) plus "Escolho" enough? Recommended: add them, since you asked for the same choices on both sides.
5. **What is "someone left" for the day?** Today the only way to say it is to mark them absent, which the data assistant then reports as a contradiction (absent, yet in a lineup). Recommended, as a small follow-up outside this design: a third presence answer, "Foi embora", that keeps what they played and takes them out of the line. Until then the lineup sheet only takes them off the pitch.
6. **Is a player brought in during a match from another team a "reforço"** on the match page (decision 12)? Recommended: yes, the same mark a kick-off loan gets, so the record of the past is consistent.

## 7. Team drafts (C14.11)

Added 2026-12-06, after sections 1 to 3 were built. A draft is a free sketch of how the teams could be: someone makes ten of them and at some point picks the fifth. It is the one thing in this document that **is** stored, because a sketch nobody applied exists nowhere else.

### 7.1 What a draft stores

A new resource, `teamDrafts`, one row per draft (`packages/domain/src/team-draft.ts`):

| Field | What |
| --- | --- |
| `id`, `sessionId` | A draft belongs to one pelada day. |
| `number` | Its number among the day's drafts, given once ("Rascunho 3"): one past the highest there is. It does not change when another draft is deleted. |
| `name` | Optional. Absent: it is called by its number. |
| `teams` | The teams, as `BoardTeam[]`: the very shape the board edits (name, colours, lineup, formations, order). At most `maxBoardTeams`. |
| `createdBy`, `createdAt` | Who made it (stamped by the server from the request) and when. |

It stores **only the teams**. Who waits without a team is not stored: it is whoever is present now and is in none of the draft's teams, exactly as on the board. At most 30 drafts per day.

A draft is never read by a match, a statistic or the next-match step. It becomes something only when it is used.

### 7.2 A draft and who is present now

A draft made at 14h is opened at 16h: some of its people went home, others arrived. Nothing is fixed behind anyone's back:

- **Someone in the draft who is not present any more** stays in the draft, and the board's own warning says so ("2 pessoas dos times não estão presentes", with "Tirar", which edits the draft). The list of drafts shows the same count on the draft's row.
- **Someone present who is in none of its teams** is in the waiting column, as on the board, and the draft's banner counts them ("3 presentes sem time"), so a draft made before they arrived does not look complete.
- **When it is about to be used**, the question names both: who is left out because they are not present (by name), and how many present people will be without a team. Whoever is not present is left out of the teams of the day, never out of the draft, and never without being named first.

### 7.3 "Usar estes times"

Makes the draft the teams of the day, through `editTeams` and nothing else (compare-and-set against the board as it is seen, so it never overwrites another organizer's move; refused, it says so and nothing changes).

- A draft's team that has the id of a team of the day **is that team**, changed: its shirt keeps its history of the day ("fora há 2", its matches in "Por partida"). A draft started from the teams of the day keeps their ids for this reason. A team of the day that the draft does not have is removed from the board; a team only the draft has is added.
- **It asks first** whenever the day already has teams or someone would be left out: replacing a board cannot be redone by hand. With no teams yet and nobody to leave out it is one tap.
- **On a day already in play, or with a match live**, it is allowed and changes only the present: a match's sides are a copy taken at kick-off (section 3.1), so the match being played and every match before it stay as they were, and the next match reads the new board. The question says so ("A partida em andamento não muda").
- The plan for the next match is left as it is: it is read tolerantly (a team it names that no longer exists is ignored).
- The draft stays after it is used, to be used again or changed. The list marks a draft whose teams are the teams of the day ("igual aos times de agora").
- The way back is another draft: before a risky use, "Novo rascunho" copies the teams of the day.

### 7.4 Who sees and changes drafts

Whoever may edit the teams (`board.operate`), and all of them see all of the day's drafts, each with who made it and when: a draft is the organizers' shared scratchpad, and the one picked may be someone else's. Any of them may change, duplicate, rename, use or delete any draft. The rest of the group, people from outside and visitors do not see drafts at all: a sketch is not the teams, and showing it would read as an announcement. (The mock server does not scope reads; the real API returns `teamDrafts` only to who may operate the board.)

A draft can be made on any day that is not cancelled, a finished one included (the board stays editable there too).

### 7.5 Beside "Agora" and "Por partida"

Drafts are not a third view of the switch: the switch is about the teams that exist (now, and in each match), a draft is about teams that do not. They are an entry of their own in the Times toolbar, right after the switch, for who may edit: a button with the number of drafts.

- The button opens **the list of drafts**: a bottom sheet on a phone, a sidebar from the right from tablet width up. Each row is one draft (name, who and when, how many teams and people, what is off about it) and opens it; its menu duplicates or deletes it. The footer starts a new one: from the teams of the day when there are any, or empty.
- **An open draft takes the place of the board**, in the same tab, at `?rascunho=<id>` (so it can be reopened, linked and left with Back). It is the same board (`BoardEditor`): drag, tap and keyboard through the same domain moves, Quadro and Campo, "Montar times automaticamente", sort, filter. Only where the edits go differs: the draft, not the day.
- **It cannot be mistaken for the teams of the day**: a banner above the toolbar says "Rascunho", its name (a tap renames it), who made it and when, and has the way out ("Voltar aos times"). The view switch is not drawn while a draft is open; the day strip, the marks of the day, "marcar ausente", adding people to the list from a column, the links to a team's page (which is the real team's) and sharing the lineups are not either, since they are about the real day.
- **"Usar estes times"** is the main action: in the banner from tablet width up, and on a phone a bar pinned at the foot of the screen, above the navigation, within the thumb's reach.
- Every edit of a draft is live, as team management is everywhere (architecture.md section 19): no Save. Deleting a draft is one tap and shows the "Desfazer" toast, since it loses real work.

360 wide, a draft open:

```
+----------------------------------------+
| <  Pelada de sábado            [share] |
+----------------------------------------+
| RASCUNHO  Rascunho 3            [..][x]|   tap the name = rename; x = Voltar aos times
| por Leo · há 2 h · 3 presentes sem time|
+----------------------------------------+
| [Quadro v] [Rascunhos 4]     [mix] [..]|
| ! 2 pessoas dos times não estão  [Tirar]|
| +--------------+ +--------------+      |
| | AZUL         | | LARANJA      |  >   |
| | ...          | | ...          |      |
+----------------------------------------+
| [         USAR ESTES TIMES           ] |   pinned above the navigation
+----------------------------------------+
```

### 7.6 Contract

Five commands, all for `board.operate`, all optimistic (team management), all touching only `teamDrafts`:

| Command | Input | Notes |
| --- | --- | --- |
| `createTeamDraft` | `draftId`, `sessionId`, `number`, `name?`, `teams`, `at` | Also how a draft is duplicated. The author is the actor; `at` is the client's time, as for match events. |
| `changeTeamDraft` | `draftId`, `changes: TeamChange[]` | Compare-and-set per team, exactly as `changeTeams`. |
| `renameTeamDraft` | `draftId`, `name` or `null` | `null`: back to its number. |
| `removeTeamDraft` | `draftId` | A tombstone: the row stays, out of every read. |
| `restoreTeamDraft` | `draftId` | The "Desfazer" of a removal: the draft as it was, author and time included. |

Using a draft is not a command of its own: it is `changeTeams`, sent by `editTeams`.

### 7.7 Decisions made for the product owner

1. **A draft keeps only teams, not who was present when it was made.** *Alternative: store that list too, to say "3 chegaram depois" instead of "3 presentes sem time" (more data for a slightly finer sentence).*
2. **All organizers share the day's drafts.** *Alternative: a draft is private to who made it until shared.*
3. **Someone not present is left out when a draft is used, after being named.** *Alternative: put them on the board anyway and let the board's warning handle it.*
4. **A draft lives in its pelada day.** *Alternative: drafts of the group, usable on any day (they would name people who are not coming much more often).*
5. **Using a draft is allowed with a match live.** *Alternative: refuse until the match ends.*

### 7.8 A championship's drafts (C16.18)

Added 2026-12-07. A championship's Times page keeps drafts too, the same feature on the same shared files (`routes/app/-shared/team-editor/drafts/*`); each page passes in only what differs (`DraftBoard`, `DraftUse`).

- **Whose**: a draft has a `context`, `{ kind: 'session', sessionId }` or `{ kind: 'competition', competitionId }` (named as a match's, so deleting a day or a championship hides its drafts). Who manages the championship (`competition.manage`) sees and changes them, while it is not finished.
- **Who waits** is who is signed up and on no team of the draft; "presente" becomes "inscrito" in its words. Someone on a roster who left the group is kept, as on the championship's board: never counted as gone, never dropped when a draft is used.
- **"Começar em branco"** starts from the championship's teams with nobody on them (same ids), so a blank sketch can be used; a draft that drops a team the championship may still lose says so in the question ("X sai do campeonato, com os jogos que ainda não jogou").
- **Made freely**: a draft may be generated at any time, at the championship's size and team count, even after games were played or registration closed.
- **Used through `editCompetitionTeams`**, compare-and-set against the stored teams. Games already played never change (each kept who played when it started), so rosters move freely. **The rule**: a draft can be used only as a change the championship itself accepts (`competitionDraftProblem`, the same checks as `changeCompetitionTeams`): every team that may no longer leave stays (it has played, or the first stage is under way; it leaves only by withdrawing), a team the championship does not have only while it still takes teams, every team at the championship's size, and nobody new on a roster after registration closed (unless a ruling lets them). A draft that breaks it says why on its banner, has "Usar estes times" disabled, and shows "Não dá para usar" on its row. The rule is also behind the list's "?".
- **Contract**: one more command, `createCompetitionTeamDraft` (`draftId`, `competitionId`, `number`, `name?`, `teams`, `at`). The other four work on either kind by the draft's id; the server checks `board.operate` or `competition.manage` from its context.
