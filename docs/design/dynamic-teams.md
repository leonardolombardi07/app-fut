# Teams that change during the day (C10.7)

Design proposal, 2026-12-05. Nothing here is built. It is written against `main` at `ed6d88f` and against architecture.md sections 11, 18 and 19, which it amends only where section 3 says so.

## The proposal in short

1. **The model of the past does not change.** A session team is the present, a match's sides are the past, and nothing new is stored about who played. A team's story over the day is derived from the sides of its matches. No team versions.
2. **The next match becomes a thing.** Today it is a few `useState`s inside one screen, visible only between matches, on one device. It becomes a small shared plan ("Próxima"): a suggestion until someone touches it, then a stored set of overrides (who comes in, who is borrowed, who sits out), resolved against the facts when the whistle blows. It can be prepared while a match is being played, which is when people really decide it.
3. **Who is outside is derived and shown.** "De fora": everyone present who is not on the pitch, in the order they deserve a place (rested longest, then played least), with how many games they have today. Never stored.
4. **A borrowed player is a reforco of that match, marked without anyone asking.** The team keeps its shirt and its name; the board does not change; the loan lasts while that team stays on the pitch. "Fica no time" (one tap) makes it a board move.
5. **One panel, two places.** The same "Agora / Próxima / De fora" panel is a one-row strip on Times and the whole between-matches screen in Dia do jogo. Groups whose teams never change see one line more than today, and can ignore it.

## 1. What really happens at a pelada

From most to least common. "Size" is the day's players per team. The names are the seed's style, not real data.

**S1. The short team borrows to play.** Eighteen were expected and sixteen came: Azul and Laranja have six, Verde has four. Azul beats Laranja. Verde comes in against Azul with two of Laranja, usually the two who ran least or whoever raises a hand. People still call that team Verde. If Verde wins, it stays with the two; when it loses, the two go back to being Laranja.

**S2. Winner stays, the next team comes in.** Three or four full teams. The winner stays, the loser goes to the end of the line. After a draw someone decides who stays (who came in last leaves, or the older team, or a coin). Many groups add "won twice, leaves anyway".

**S3. People outside without a team.** Fourteen came for teams of six: two teams and two people outside. After each match the two come in, usually for two of the losing team (or the two who have played most). No third team ever exists; the line is of people, not of teams.

**S4. Someone arrives late.** Caio arrives during the second match. He goes to the front of the line (he has not played), or completes the short team, or a team that had five now has six.

**S5. Someone leaves early or gets hurt.** Mid-match: a substitution with someone from outside, who was not in that team. Between matches: the team is one short and S1 starts for it.

**S6. The winner picks from the loser; the loser splits.** Azul wins and stays; the captain of the team coming in picks two of the losers by name, not by turn. Or: the loser of six splits three and three to complete two teams of three waiting.

**S7. Redraw in the middle of the day.** After three lopsided matches: "mistura tudo". New teams from everyone present. From then on the old teams mean nothing.

**S8. One swap to balance.** Two teams all day; after 5 x 0 one player trades sides with another. The teams are still "the same teams".

**S9. The goalkeepers do not rotate.** Two goalkeepers stay in goal all day whoever plays in front of them, or one goalkeeper plays for both sides (already modelled: a player may be in two session teams).

**S10. Written down afterwards.** Nobody ran the app at the pitch. At night the organizer enters the scores, and for some matches who played.

**S11. Teams never change.** Two fixed teams, one or several matches. Or a day with only a total. This is the case that must not get harder.

Not in this proposal: two matches at the same time on two courts (the backend refuses a second live match per session today; see the open questions).

## 2. What the app does today, and where it falls short

What exists is a good base, and most of the gap is in what is shown and when, not in what is stored.

- **Model**: `SessionTeam` (mutable, the board) and `MatchSide` (a copy at kick-off). Stats, recap, table and affinity read `sideStart`, `sideNow` and `participantsOf` only. This already represents every scenario above correctly once the right lineup reaches `startSessionMatch`.
- **Rotation** (`rotation.ts`): `proposeNextMatches` gives "X fica", "Saem os dois", "Misturar tudo", "Mesmos times", plus "Escolher times", "Times da partida N" and "Só o placar" in the picker. Priority is rested longest, then played least, then a stable coin.
- **Screens**: the proposals live in `useMatchUp`, used by Dia do jogo's step 3 (`play-step.tsx`) and by the record sheets. Times (`BoardEditor`) knows nothing about matches.
- **Reforcos**: a mark for the day on the team, or for one match through a lineup fix, asked from the match page after it started.

| Scenario | What happens today | Shortfall |
| --- | --- | --- |
| S1 short team (4 of 6) | "Azul fica" tops Verde up from the people outside, then from the losers, by priority. `keepAsTeams` is false, so the board is untouched. | Works by luck, invisibly. Who was borrowed is not marked (section 18 lists this as not built). Choosing which two means "Ajustar escalação", a full lineup editor. Nothing says "Verde, faltam 2" before the whistle. If Verde then wins and stays, Laranja comes back short of its own two and silently borrows two of Azul. |
| S1 very short team (2 of 6) | A team under half size is not a challenger: the side coming in takes the **loser's** id, name and shirt, filled with Verde's two and four losers, with `keepAsTeams: true`, so `teamsFollow` rewrites the board: Verde's column is emptied and Laranja's becomes the new mix. | The board is silently rewritten and the day's table credits "Laranja" with a match that Verde's people think they played as Verde. |
| S2 winner stays | One tap, correct. | Only visible after "Encerrar jogo", only on the device at the pitch, only in Dia do jogo. Nobody else can see who is next. No streak hint for "won twice, leaves". |
| S3 people outside | "X fica" with no rested team builds the other side from the line and the losers, as the loser's team, `keepAsTeams: true`. | Right people, but the board churns every match, and who is outside (and for how long) is shown nowhere. |
| S4 late arrival | Marked present, they join the pool with zero games, so they are first in line. | Nothing shows that. On Times they are one more card among the people waiting. |
| S5 leaves or hurt | Marked absent: dropped from proposals. Mid-match: the substitution sheet. | A substitute from outside the side's squad is not marked as borrowed. |
| S6 picks by name | "Ajustar escalação" (lineup editor, drag or tap). | Slow at the pitch: a full editor for "these two instead of those two". |
| S7 redraw | "Misturar tudo" (balanced, `keepAsTeams: true`), or the board's own generate. | Fine. The day's table then mixes the records of teams that no longer mean anything. |
| S8 one swap | A board move, then "Mesmos times" (which re-reads the last match's sides, not the board). | The rematch ignores the swap just made on the board; it must be redone in "Ajustar escalação". |
| S9 goalkeepers | A shared goalkeeper plays for the first side picked. `topUp` adds a keeper if a side has none. | Acceptable; not part of this work. |
| S10 afterwards | Record sheets default to "Só o placar" after a rotation, on purpose. | Fine; unchanged. |
| S11 never change | Suggestion, "use these", play. | Fine; must stay so. |

Three structural gaps sit under that table:

1. **The next match is not data.** It cannot be prepared during the live match (the screen shows either the match or the setup), it is lost on reload, a second organizer cannot see or change it, players cannot see it, and Times cannot show it.
2. **Times has no clock.** The board is a picture of "now" with no idea of who is on the pitch, who just played, or who is next. On a dynamic day that is the main thing the organizer is looking for.
3. **Borrowing is implicit.** The app already does it, but cannot say it: not before, not during, not afterwards.

## 3. The proposed model

### 3.1 What does not change

- `SessionTeam`, `MatchSide`, `Lineup`, the event log, `changeTeams`, `correctLineups`. Append-only stays exactly as it is: match events, tallies, ledger.
- **No team versions, and no per-match team rows.** A team's composition over the day is a projection: for a team id, the sides with that id in the day's matches, in order, with who came in and who left between consecutive ones. Section 18 already rejected a new row per mix; versions are the same idea with a counter.
- Nothing about the past reads session teams. Nothing about the past reads the plan either.

### 3.2 The day's line: derived (`day-line.ts`, new, in `@repo/domain`)

One pure function over what `proposeNextMatches` already takes (it promotes the private `activityOf` there):

```ts
type Standing =
  | { where: 'playing'; side: Side }
  | { where: 'next'; side: Side }          // in the resolved next match
  | { where: 'outside'; turn: number }     // 1 = first to come in
type DayLineRow = {
  playerId: PlayerId
  standing: Standing
  games: number            // finished matches today
  outsideFor: number       // matches in a row not played; 0 when just played
  teamId?: TeamId          // their board team, when they have one
  lentTo?: TeamId          // playing or next for a team that is not theirs
}
function dayLine(input: RotationInput & { live?: PlayedMatch; next?: NextMatch }): DayLineRow[]
```

Also derived there: `teamLine` (teams not on the pitch, longest rested first, with how many of their own people are free: "Verde 4/6"), `streakOf(teamId)` (wins in a row, for the "ganhou 2 seguidas" hint) and `habitOf(played)` (what the last change of match was: one side kept, both out, same teams, a mix; this is the default rule for the next one, so the day's house rule is never configured).

On a day with no lineups (score only) none of this exists: the functions return empty, as `proposeNextMatches` does today.

### 3.3 The next match: a plan of overrides, resolved late

```ts
/** What the organizer said about the next match. Every field is an override of the proposal. */
const NextMatchPlan = z.object({
  sessionId: SessionId,
  /** Absent: the day's habit (`habitOf`), else winner stays. */
  rule: z.enum(['winnerStays', 'bothOut', 'rematch', 'remix']).optional(),
  /** After a draw, or against the rule: the team that stays. */
  stays: TeamId.optional(),
  /** The teams coming in, in order. Absent: longest rested first. */
  entering: z.array(TeamId).max(2).optional(),
  /** People named for a side beyond its own team, and people kept out of this match. */
  picks: z.array(z.object({ teamId: TeamId, playerId: PlayerId })).max(22).optional(),
  out: z.array(PlayerId).max(40).optional(),
  /** Both sides spelled out by hand ("Escolher times" then edited): wins over everything above. */
  sides: z.object({ home: TeamSheet, away: TeamSheet, keepAsTeams: z.boolean() }).optional(),
})
```

- **A suggestion is not data** (section 19's rule for teams, reused): with no plan stored the next match is the proposal. The first change stores a plan holding only that change.
- **Resolved late**: `resolveNext(plan, input): NextPreview` in `rotation.ts`. While a match is live the result may have **open places** ("2 de quem perder") and an open side ("quem ganhar"); once it ends, the same call returns a concrete `NextMatch`. This is why the plan is overrides and not two team sheets: before the whistle nobody knows who lost.
- **Read tolerantly**: a pick for someone who left, an `entering` team that was deleted, a `stays` for a team that did not play: ignored, never refused. A plan cannot make the next match unstartable.
- **It lives one match**: the server deletes it when a match of that session starts. It is not a setting and never applies twice.
- **Stored as its own resource** (`nextMatches`, at most one row per session, keyed by `sessionId`), not as a field of `Session`, for two reasons: section 19's read barrier is per resource, so an optimistic plan edit in flight would hold every read of `sessions`, which nearly every screen reads; and the plan is written under `board.operate`, while most of `Session` is the organizers' settings.
- **Why this is not the rejected "rotation engine with configured rules"**: nothing is configured on the group or the day, nothing starts by itself, the rule names are the chips that already exist, and the plan dies with the match it describes. The organizer changing the rule in the middle of the night is one tap on a chip, which is the reason the engine was rejected.

Changes to `proposeNextMatches` that the resolver needs, all in `rotation.ts` (eight; the build may order them as it likes):

1. **A short team is still that team.** Any team of the board with at least one free person can be the challenger (today: at least half the size). It keeps its id, name and shirt; `keepAsTeams` is false. This removes the silent board rewrite of the very short case.
2. **Who completes a short side**, in order: people outside with no team; people of teams not playing next; the losers, fewest games today first, the keeper last unless the side has none. A `picks` entry replaces the automatic choice for that place.
3. **Borrowed players are marked**: anyone on a side who is not in that id's board team is added to the side's `reinforcements` (the existing field; `sideOf` already copies it into the match). So the match, its page and the resenha can say "Dudu (reforço)" with no new data.
4. **A loan never leaks into the board.** When `keepAsTeams` is true (a mix, or a team made from the people outside) nobody is borrowed: they are the team, and the side carries only the marks the board team already had. Today `teamsFollow` would write a match's marks back as whole-day reforcos; the resolver never emits both together, and the server check is "a side with `keepAsTeams` may only mark who its board team marks".
5. **A loan lasts while the borrowing team stays on and the lender is not playing.** A side that stays keeps its lineup (as today, from `sideNow`), so its reforcos stay with it. When it goes out, the next resolve starts from the board, where they were never moved. When the **lender itself comes in** against it, its people go back (change 7) and the staying side is completed again, from the losers: the same number of loans on the pitch, and no team playing against its own people. One tap on a returned player ("Fica no Verde") keeps them where they were, as a pick.
6. **"Mesmos times" reads the board for teams that still exist** and the last sides only for people the board no longer places, so a swap made on Times between two matches (S8) is in the rematch.
7. **A team coming in has first call on its own people**, wherever they just played. Today a challenger's members leave out anyone who played the last match (`!lastOnes.has(id)`), so after Verde loses with two of Laranja, Laranja would come in without its own two and the top-up would rank Verde's four ahead of them (fewer games). The challenger's members become everyone of its board team who is here and is not staying on the other side by a pick.
8. **A team of the people outside** ("Time de fora"): when the people with no team are enough for half a side, the resolver can make a new team from them (palette colour, no name, `keepAsTeams: true`) instead of pouring them into the loser's shirt.

### 3.4 Results and statistics when a "team" is a changing set of people

- **People**: unchanged. Games, wins, goals, minutes, "played with" and affinity read `participantsOf`. A borrowed player's win counts for them like any other; section 18's "reforcos count as anyone who played" stays.
- **The team of the day is its shirt**: the day's table (`dayTable`) keeps counting by team id, so "Verde" has Verde's record, borrowed players included. That is how people talk about it.
- **The table steps aside when teams stop meaning anything**: `dayTable` gains `stable: boolean`, true when every team's consecutive sides share at least half their people. When false (a redraw, people rotating one by one) the pelada's overview and the resenha lead with the **players' table** (games, wins, aproveitamento; the existing `dayLeaders` rows, shown only when lineups are known, as the `wins` stat already requires) and the teams' table moves behind "Por time". Derived, never chosen, and it works on days recorded before this.
- **A team's page on a dynamic day** gains "Ao longo do dia", a projection of the sides with its id (`teamStory`, in `day-line.ts`): each match, the score, who was in, who was a reforco. The resenha's side view already reads matches' sides; this is the same read for the group, during the day.

### 3.5 Contract

| Change | What |
| --- | --- |
| New resource `nextMatches` | `NextMatchPlan`, one per session. |
| New command `planNextMatch` | `{ sessionId, before: NextMatchPlan \| null, after: NextMatchPlan \| null }`, compare-and-set like `changeTeams`, permission `board.operate`, touches `nextMatches`. Refused once the session is finished or cancelled. |
| `startSessionMatch` | Also deletes the session's plan; touches gains `nextMatches`. The input is unchanged: the client sends the resolved sheets, so the server still never guesses a lineup. |
| `recordMatch` | Unchanged, and it does **not** clear or read the plan: a match written afterwards never takes a guessed lineup from it. |
| Check on both | A side sent with `keepAsTeams: true` may only mark as reforcos who its board team marks. |
| `TeamSheet.reinforcements` | Unchanged; now also written by the client on a one-match loan. |

After the build: `pnpm --filter @repo/api-client generate`, a handler in `@repo/mocks`, a wrapper in `@/lib/data/commands.ts`.

### 3.6 Live editing and undo

> Superseded 2026-12-06 (C12.1): the undo and redo history was removed, so nothing below about undo is built any more. `planNextMatch` is a plain optimistic command, and starting a match no longer brings a plan back (architecture.md section 19).

- `planNextMatch` is **optimistic** (team management, section 19) and must not refetch on success.
- **Undo**: recorded with `reversible` (the same command backwards, refused if someone changed the plan since). One step per tap.
- **Starting a match** stays one undo step: discard the match, put the teams back (as today) and put the plan back if none stands. Redo restores the match and clears it again.
- "Fica no time" is a plain `editTeams` move, already in the history.
- Row to add to section 19's table, left column: "The next match's plan (`planNextMatch`): rule, who stays, who comes in, picks and who sits out, one step each; brought back when a match's start is undone".

### 3.7 What each scenario costs after this

Taps are counted from "Encerrar jogo" to "Começar jogo", both included.

| Scenario | Stored | Derived | Taps |
| --- | --- | --- | --- |
| S11 never change | nothing | "Mesmos times" preselected | 2 |
| S2 winner stays | nothing | who stays, who enters | 2 |
| S1 short team borrows | nothing | the borrowed, marked as reforcos on the match | 2 (4 to name one of them: place, person) |
| S1, then Verde loses | nothing | the two are Laranja's again; Laranja comes in whole | 2 |
| S1, then Verde wins and Laranja comes in | nothing (a pick to keep one) | the two go back to Laranja; Verde is completed from Azul, marked | 2 (+1 per player kept) |
| S3 people outside | nothing | the line, who comes in for whom | 2 |
| S4 late arrival | presence (as today) | front of the line | 2 |
| S5 leaves | presence (as today) | their place opens, S1 follows | 2 |
| S6 pick by name | plan `picks` | the rest | 2 + 2 per pick |
| S2 draw, other side stays | plan `stays` | the rest | 3 |
| S7 redraw | plan `rule: remix`; teams at kick-off | the mix | 3 |
| S8 one swap | the board move | the rematch reads the board | 2 + the move |
| Prepared during the match | the plan | open places until the whistle | 2 at the whistle |

## 4. The proposed UX

One component family, `-shared/next-match/` (session only), used in both places:

- **`DayStrip`**: one row: Agora, Próxima, De fora.
- **`NextMatchPanel`**: the rule chips, the two sides as rows of player chips (the same chip rows C10.6.1 brings to the quick score sheet), open places, the line.
- **`FillPlace`**: what a tap on a place or a player opens: the candidates in line order, one tap to choose.

Moves are taps first. Dragging a chip from "De fora" onto a side is the same domain move and optional; nothing is re-parented during a drag.

### 4.1 Times, 360 wide

The strip costs **one row**, under the hub header (which C10.3.2 keeps to two rows) and above the board's toolbar. It appears once the day has a match or is live; before that Times is exactly today's board.

```
+----------------------------------------+
| <  Pelada de sábado            [share] |
| Geral  Times  Partidas  Jogadores  ... |
+----------------------------------------+
| (o) AZU 2x1 LAR 06:12 | Próx VER 4/6 > |   <- DayStrip, one row, whole row taps
+----------------------------------------+
| [Quadro v]            [share][sug][..] |
| +--------------+ +--------------+      |
| | AZUL jogando | | LARANJA jog. |  >   |   <- columns scroll sideways as today
| | (a) Rafa     | | (a) Dudu     |      |
| | (a) Caio     | | (a) Léo      |      |
| | ...          | | ...          |      |
| +--------------+ +--------------+      |
```

Tapping the strip opens the panel as a **bottom sheet** with its action in a fixed footer:

```
+----------------------------------------+
| Próxima partida                    [x] |
| [Quem ganha fica][Saem os dois]        |
| [Mesmos times][Misturar][Escolher]  >  |   <- chips scroll sideways
|                                        |
| VERDE  4/6                  quem ganhar|
| (a)Bia (a)Gil (a)Nico (a)Tom           |   AZUL ou LARANJA
| [+ de quem perder] [+ de quem perder]  |   <- open places, dashed
|                                        |
| De fora (3)                            |
| 1 (a) Caio    0 jogos   chegou agora   |
| 2 (a) Zé      1 jogo    fora há 1      |
| 3 (a) Marcos  2 jogos   descansando    |   <- sits out: plan.out
+----------------------------------------+
| Azul x Laranja em jogo  [Ir pro jogo]  |   <- footer; "Começar jogo" between matches
+----------------------------------------+
```

- **Tap an open place** -> `FillPlace` (on a phone a sheet over the sheet; from tablet width up a popover anchored to the place, inside the panel, never a centred dialog): "De quem perder (automático)", then the people outside in line order, then everyone else by team. One tap picks; the place shows the person with a "reforço" mark. Two taps to complete a team from the waiting list.
- **Tap a player on a side** -> the same list as "Trocar por", plus "Fica de fora desta" and, for a reforco, "Fica no time" (a board move).
- **Tap a side's name** -> the teams outside in line order, plus "Time de fora (5)" when the people with no team can make one. Two taps to change who comes in.
- **Tap someone in De fora** -> "Entra na próxima" (pick the side) or "Descansa esta".
- After the whistle the open places are filled in, the footer is "Começar jogo", and starting from Times is allowed: it navigates to Dia do jogo's live match.

On the board itself, read-only marks that cost no room: the column header's count line says "jogando", "próximo" or "fora há 2"; a card of someone lent out is dimmed with "no Verde"; the people-waiting column sorts by the line when the day is live and shows each one's turn. "Jogos hoje" becomes one more optional card fact in the existing card display panel.

### 4.2 Times, 1280 wide

The strip is still one row but says more, and the panel opens **beside the board** in the resizable side panel that C10.4.1 gives Sugestões (the two share the slot; opening one closes the other), so the board stays usable and a card can be dragged from a column onto a side.

```
+-----------------------------------------------------------------------------------------------+
| <  Pelada de sábado   sáb 5 dez, 16h   Arena Tijuca                [config][pin][level][share] |
| Geral   Times   Partidas   Jogadores   Estatísticas   Caixa   Mídia                            |
+-----------------------------------------------------------------------------------------------+
| AGORA (o) Azul 2 x 1 Laranja 06:12 | PRÓXIMA Verde 4/6 x quem ganhar | DE FORA Caio, Zé +1   > |
+-----------------------------------------------------------------------------------------------+
| [Quadro v] [Campo]            [share][zoom][sug][filter][cards]  |  Próxima partida       [x] |
| +-----------+ +-----------+ +-----------+ +-----------+          |  [Quem ganha fica] [Saem  |
| | AZUL      | | LARANJA   | | VERDE     | | Esperando |          |   os dois] [Mesmos] [Mis- |
| | jogando   | | jogando   | | próximo   | | por vez   |          |   turar] [Escolher times] |
| | (a) Rafa  | | (a) Dudu  | | (a) Bia   | | 1 (a)Caio |          |                           |
| | (a) Caio  | | (a) Léo   | | (a) Gil   | | 2 (a)Zé   |          |  VERDE 4/6   | quem ganhar|
| | (a) Igor  | | (a) Beto  | | (a) Nico  | | 3 (a)Mar. |          |  (a) Bia     | AZUL ou    |
| | (a) Juca  | | (a) Fabi  | | (a) Tom   | |           |          |  (a) Gil     | LARANJA    |
| | (a) Lipe  | | (a) Raul  | | [+ Adic.] | | [+ Adic.] |          |  (a) Nico    |            |
| | (a) Pepe  | | (a) Edu   | |           | |           |          |  (a) Tom     |            |
| +-----------+ +-----------+ +-----------+ +-----------+          |  [+ quem perder] x2       |
|                                                                  |                           |
|                                                                  |  De fora (3)  jogos  fora |
|                                                                  |  1 (a) Caio     0     -   |
|                                                                  |  2 (a) Zé       1     1   |
|                                                                  |  3 (a) Marcos   2  desc.  |
|                                                                  |---------------------------|
|                                                                  |  [ Ir pro jogo ]          |
+-----------------------------------------------------------------------------------------------+
```

The panel lays out by its own width (`@container`): sides stacked when narrow, side by side from about 420px, the line as a small table when there is room for the two numbers.

### 4.3 Dia do jogo, 360 wide (the pitch side)

**During a match**, one row is added under "Encerrar jogo", in the thumb zone. It opens the same bottom sheet as 4.1, so the next match can be settled while the ball rolls:

```
+----------------------------------------+
| [x] MACACOS  DIA DO JOGO   [<][>][tv][m]|
| [1 Pres.][2 Times][3 Jogo][4 Fim]      |
|          AZUL  2 x 1  LARANJA          |
|                 06:12                  |
| +----------------+ +----------------+  |
| |   GOL AZUL     | |  GOL LARANJA   |  |
| +----------------+ +----------------+  |
|        (undo)   (troca)   (cartão)     |
| [          ENCERRAR JOGO             ] |
| Próxima: Verde x quem ganhar · faltam 2>|   <- new, 48px, opens the sheet
+----------------------------------------+
```

**Between matches** the screen is the panel itself, resolved, with the start button first so the obvious match is two taps from the whistle (as today):

```
+----------------------------------------+
| Azul 3 x 1 Laranja                     |   <- result (as today)
| [          COMEÇAR JOGO              ] |
| 10 min v   Arena Tijuca, quadra 1      |   <- length and place on one line
| [Azul fica][Saem os dois][Misturar] >  |   <- Azul já ganhou 2 seguidas (hint)
| +------------------+-----------------+ |
| | AZUL  7.1        | VERDE  6.8      | |
| | (a) Rafa         | (a) Bia         | |
| | (a) Caio         | (a) Gil         | |
| | (a) Igor         | (a) Nico        | |
| | (a) Juca         | (a) Tom         | |
| | (a) Lipe         | (a) Dudu  ref.  | |   <- borrowed, marked, tap to change
| | (a) Pepe         | (a) Léo   ref.  | |
| +------------------+-----------------+ |
| De fora: 1 Caio (0)  2 Zé (1)  +5    > |   <- one row; opens the line
| Partida 2: gols e autores ...          |   <- the last match's lines (as today)
+----------------------------------------+
```

- Every name is a 44px row and a tap target: tap -> `FillPlace` as a bottom sheet, candidates in line order with avatars, one tap, done. No lineup editor for a swap. "Ajustar escalação" (formation and places on the pitch) stays, behind the side's header, for who wants it.
- The rule chips are today's, with the hint line under them ("Azul já ganhou 2 seguidas", "Empate: quem fica?" which makes the two "fica" chips the first two).
- "Só o placar" and "Times da partida N" move into the chips' overflow; they are rare at the pitch.
- Step 2 (Times) is the board with the strip, as in 4.1.

### 4.4 Dia do jogo, 1280 wide (a tablet or laptop at the table)

Between matches, three columns by the room the step gets: the last match, the next match, the line. During a match the next match and the line stay visible beside the live score, since there is room, so nothing is behind a tap.

```
+-----------------------------------------------------------------------------------------------+
| [x] MACACOS  DIA DO JOGO                                              [undo][redo][tv][moon]   |
| [ 1 Presença ]        [ 2 Times ]        [ 3 Jogo ]        [ 4 Fim ]                           |
+-----------------------------------------------------------------------------------------------+
|  ÚLTIMA                     |  PRÓXIMA                               |  DE FORA (7)            |
|  Azul 3 x 1 Laranja         |  [Azul fica][Saem os dois][Misturar]   |  #  jogador  jogos fora |
|  Partida 2                  |  [Mesmos times][Escolher times][...]   |  1 (a) Caio    0    -   |
|  12' Rafa (Caio)            |  Azul já ganhou 2 seguidas             |  2 (a) Zé      1    1   |
|  19' Dudu                   |  +----------------+------------------+ |  3 (a) Beto    2    0   |
|  23' Igor                   |  | AZUL  7.1      | VERDE  6.8       | |  4 (a) Fabi    2    0   |
|  31' Rafa                   |  | (a) Rafa       | (a) Bia          | |  5 (a) Raul    2    0   |
|  [+ lance]                  |  | (a) Caio       | (a) Gil          | |  6 (a) Edu     2    0   |
|                             |  | (a) Igor       | (a) Nico         | |  7 (a) Marcos  2  desc. |
|  Classificação do dia       |  | (a) Juca       | (a) Tom          | |                         |
|  1 Azul    2j 6pts          |  | (a) Lipe       | (a) Dudu  ref.   | |  [+ Chegou alguém]      |
|  2 Verde   0j               |  | (a) Pepe       | (a) Léo   ref.   | |                         |
|  3 Laranja 2j 0pts          |  +----------------+------------------+ |                         |
|                             |  10 min v   Arena Tijuca, quadra 1     |                         |
|                             |  [          COMEÇAR JOGO             ] |  [ Encerrar pelada ]    |
+-----------------------------------------------------------------------------------------------+
```

### 4.5 Everyone else

- **Players** (no `board.operate`) see the strip read-only on the pelada's overview and on Times, with their own line called out: "Você entra na próxima, pelo Verde" or "Você é o 2º de fora". This is why the plan is stored and not a device's state.
- **The TV scoreboard** (`/placar`) gets one line under the score: "Próxima: Verde x quem ganhar".
- **The match page** shows a borrowed player with the existing reforco mark, with no one having asked for it.

## 5. How it stays simple when teams never change

- **Nothing to turn on.** There is no dynamic mode; a day is wherever its data puts it (section 18, "Detail is derived, never chosen").
- **Before the first match**, Times and Dia do jogo are exactly today's screens.
- **Two teams, nobody outside**: the strip reads "Agora Azul 2 x 1 Laranja" and "Próxima: mesmos times"; the between-matches screen preselects "Mesmos times" (as today) and "De fora" is not drawn at all. The start is the same two taps.
- **Score-only days** (no lineups): "Agora" shows the score, "Próxima" is the two shirts and "Só o placar"; there is no line and no players' table, since nobody is known to have played. A total-only day never sees the strip.
- **No plan is ever stored** unless someone changes the suggestion, and it is gone when the match starts.
- **Recording afterwards is untouched**: the record sheets keep their "never guess a lineup" default and never read the plan.
- The teams' table stays the day's table whenever teams keep their people (`stable`), which is always true for fixed teams.

## 6. Alternatives rejected

1. **Team versions (or a team row per mix).** Every change of a team's people makes "Verde v2", matches point at a version. It reads well on paper and answers "who was Verde in match 3" directly. Rejected: the match's side already is that version, taken at the only moment that matters; versions would be a second source for who played, dozens of rows a night, and section 18 already rejected both "matches pointing at teams by id" and "a new team row for every mix".
2. **The next match as a `Match` with status `scheduled`.** Reuses the match page, places and times. Rejected: a session match's `sides` are required and are "the past", so a planned match would be a mutable past that every reader must remember to skip (`participantsOf` would credit people for a match not played); it cannot say "whoever wins" or "two of whoever loses", which is exactly what is known before the whistle; and it would have to be discarded and remade whenever the result changes the plan.
3. **Per-match lineups as the only source, dropping session teams on dynamic days.** The day would be a pool of people and each match draws from it. Simple model, and right for S3 and S7. Rejected: most days have named teams people identify with (S1, S2, S6, S8, S11), the board, team pages, shirts and the day's table all hang on them, and it would need a mode switch per day, which section 18 refuses.

A configurable house rule on the group ("winner stays, at most 2 wins, loser gives 2") is not a fourth: section 18 already rejected it, and 3.3 says why the plan is not that.

## 7. Build plan

Step 0 changes no contract and can be approved and shipped alone. After step 1 lands, steps 2, 3 and 4 run in parallel: they share only what steps 0 and 1 created, and each owns its files. In the table, `app/` is `apps/web/src/routes/app/`, `shared/` is `apps/web/src/routes/app/-shared/` (pelada and championship) and `pelada/` is `apps/web/src/routes/app/pelada/$sessionId/`.

Two files every step would touch, and how they do not collide: **messages** go in one new area file per step in `packages/i18n` (`next-match.ts` from step 0, then ids prefixed `nextRow.`, `dayStrip.` and `dayLine.` added by steps 2, 3 and 4 at the end of it, each under its own comment), and **`docs/architecture.md`** is written once, by step 1 for the model and by the coordinator after the merge for the screens, never by steps 2 to 4. Each session leaves a `w11-<stream>-shared-files.md` note in the shared notes folder, as the earlier waves did.

| Step | What | Files | Depends on |
| --- | --- | --- | --- |
| **0. Derived line and the shared panel, device-only** | `day-line.ts` (`dayLine`, `teamLine`, `teamStory`, `streakOf`, `habitOf`); the eight changes to the proposals (3.3); `-shared/next-match/` (`DayStrip`, `NextMatchPanel`, `FillPlace`) driven by `useMatchUp`'s local state as today; Dia do jogo's between-matches screen rebuilt on it. | `packages/domain/src/day-line.ts` (new), `rotation.ts`, `index.ts`; `pelada/-shared/next-match/*` (new); `pelada/-shared/match-up/use-match-up.ts`, `match-up-picker.tsx` (kept for the record sheets' `select` layout, chips layout removed); `pelada/campo/-index/play-step.tsx`; `packages/i18n` (`next-match.ts`, new); catalog entry if a `components/ui` primitive is added (a player chip row, if C10.6.1 has not already made one) | C10.6.1 merged (chip rows), C10.4.6 merged (board edits work) |
| **1. The plan is data** | `NextMatchPlan`, `resolveNext` with open places; `planNextMatch`; `startSessionMatch` clears; the reforco check; mock handler; collection, `useNextMatch` read hook (`useReady` first), wrapper with `reversible`, start's undo puts the plan back; `useMatchUp` reads and writes the plan instead of `useState` for live mode. | `packages/domain/src/next-match.ts` (new), `rotation.ts`, `contract.ts`, `index.ts`; `packages/mocks/src/backend.ts` (+ storage of the new resource); `packages/api-client` (generate); `apps/web/src/lib/data/collections.ts`, `queries.ts`, `commands.ts`, `index.ts`; `pelada/-shared/match-up/use-match-up.ts`; `docs/architecture.md` (sections 18 and 19) | 0 |
| **2. Dia do jogo during a match** | The "Próxima" row under "Encerrar jogo" and its sheet; the wide layout of 4.4 (last, next, line); the hint line; players' own call-out. | `pelada/campo/-index/play-step.tsx`, `live-match.tsx`; `pelada/-shared/next-match/next-row.tsx` (new) | 1 |
| **3. Times** | The strip above the board; the panel in the side panel slot (sheet on phones); column marks (jogando, próximo, fora há N), lent-out cards, the waiting column in line order, "Jogos hoje" card fact; starting from Times. | `pelada/-shared/team-editor/team-editor.tsx`, `pelada/times/index.tsx`, `pelada/campo/-index/teams-step.tsx`; `shared/team-editor/board-editor.tsx` (two slots: `above`, column `status`), `shared/team-board/team-header.tsx`, `player-card.tsx`, `card-display.ts` | 1; C10.4.1 merged (side panel slot) |
| **4. Reads** | `dayTable.stable` and the players' table leading on unstable days; "Ao longo do dia" on the team page; the strip read-only on the overview; "Próxima" on `/placar`. | `packages/domain/src/stats.ts`; `pelada/-shared/day-table.tsx`, `pelada/-index/day-cards.tsx`, `pelada/resenha/index.tsx`, `pelada/times/$teamId/-index/team-matches.tsx`, `pelada/placar/index.tsx` | 1 (the overview strip and placar); the rest only 0 |
| **5. Record** | architecture.md: section 18 ("The next match is a proposal" rewritten; "Reforcos": the loan at kick-off moves from "Not built" to the table; the day's table), section 19 (the new row; the optimistic list), the glossary (line, plan, loan). `docs/roadmap.md` by the coordinator. | `docs/architecture.md` | the model with step 1; the screens once, after steps 2 to 4 merge |

Each step ends with `pnpm check` and a look at 360, 768, 1280 and 1920, with the side panel open on Times. No tests are written (AGENTS.md). The proposals have still never been tried at a real pelada (the roadmap's open item); step 0 is the right moment.

## 8. Open questions

1. **Is the next match shared and visible to players, or only the organizer's?** Recommended: shared and stored (step 1), read-only for players with their own turn called out. It is the difference between a tool for one phone and "who is next?" answered for everyone. If not, the work stops at step 0 plus Times reading the same device state.
2. **How long does a borrowed player stay borrowed by default?** Recommended: while that team stays on the pitch and their own team is not the one coming in (it carries them if it wins; they are back in their own team when it goes out, or when their own team comes in to play it), with "Fica no time" one tap away. The alternatives are "this match only" (a team that stays must borrow again) and "the rest of the day" (the board changes without anyone asking).
3. **Who is borrowed by default when nobody picks?** Recommended: people outside with no team first, then the losers with the fewest games today, never the loser's goalkeeper unless the side has none; the names are always shown before the start and one tap changes each. "The winner picks" is the same screen with nobody preselected: say if your group needs that as the default.
4. **What does the day's table show on a day of redraws or one-by-one rotation?** Recommended: derived: teams by shirt while each team keeps at least half its people between its matches, else the players' table first and "Por time" behind a tab. Reforcos count for the shirt they played in.
5. **Two matches at once on two courts?** Recommended: not now. The backend allows one live match per session and every screen assumes it. The plan is keyed by session so that keying it by court later is an addition, not a rewrite; say if your group does this weekly and it moves up.
