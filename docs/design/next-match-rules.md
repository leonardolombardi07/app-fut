# Who plays the next match: rules, "Entra" and "Sai"

Design proposal, 2026-12-06. Nothing here is built. It follows `docs/design/dynamic-teams.md` (built 2026-12-05) and amends it and architecture.md section 18 only where section 4 below says so. It is written against the code as it stands: `packages/domain/src/next-match.ts`, `rotation.ts`, `day-line.ts`, and `apps/web/src/routes/app/pelada/$sessionId/-shared/next-match/`.

It answers four pieces of feedback from the product owner, after testing:

1. Remove the "Você fica" phrase.
2. Do not move people by itself. The organizer says who enters and who leaves, easily; and how the app helps is a setting: random, most matches played, or by hand. Help with the formation too.
3. Do not call it "Reforço". It is "Entra" and "Sai".
4. "Próxima partida" becomes "Preparar próxima partida", with configurable criteria: what happens after a draw, a limit of wins in a row, who enters, who leaves.

## The proposal in short

1. **Five rules, set once for the group and changeable for one day**: the usual change of match, what a draw does, a limit of wins in a row, who leaves when only part of a team leaves, who comes in. They are stored (`RotationRules`), with defaults that ask instead of deciding.
2. **A rule only prepares the screen. It never starts anything and never writes anything.** It decides which option is selected and whose names are listed under "Sai" and "Entra" when the panel opens. Every match still starts with a tap on "Começar jogo", and until then nothing about the teams or the match exists.
3. **"By hand" is the default for who leaves.** With it the panel lists nobody under "Sai": it says how many must leave and the organizer taps them. One tap per person, on the person, no sheet in between.
4. **Every rule is overridden for one match by one tap** (a chip, a name). The override is the plan that already exists (`NextMatchPlan`); it dies with the match. Changing the rule for the rest of the day is the day's settings, one tap away from the panel.
5. **When the facts contradict a rule, the rule steps aside and says so in one line.** "Saem os dois" with one team waiting, a win limit with nobody waiting: the panel shows what can be played and why the rule was not used. A rule can never make the next match unstartable.
6. **The panel shows the change, not only the result**: a "Sai" row, the two sides, an "Entra" row. Someone coming in takes the place of someone going out who plays in the same position; a side is never left without a goalkeeper while one is available; a small pitch per side shows it and fits a phone.
7. **The word "reforço" leaves the day's flow.** Someone playing for a shirt that is not theirs shows their own team's badge beside their name. "Você fica" is removed.

## 1. The tension with what was approved, and how it is resolved

architecture.md section 18 rejects "a rotation engine with configured rules (real peladas change the rule in the middle of the night...)", and makes "the day's habit" the default so that "a day's house rule is never configured". The feedback asks for configured criteria and for nobody to be moved automatically. Both are right, about different things:

| | What was rejected | What is proposed |
| --- | --- | --- |
| Does a rule start a match, or move someone on the board? | That was the fear: an engine. | No. Nothing starts by itself. A rule changes what the panel shows before "Começar jogo". |
| What does the organizer do when the group ignores its own rule tonight? | Fight the configuration. | One tap on another chip, for this match. Or the day's rules, for the rest of the day. |
| What does a rule do when it cannot apply? | Undefined. | It is skipped for that match, with a line saying which rule and why (section 3.4). |
| Who decides people, by default? | The app (first proposal automatic: who rested longest, who played least). | The organizer ("by hand"). The app's order is a help that a group turns on. |

So three layers, from most lasting to least:

| Layer | What it holds | Where | Who | How long |
| --- | --- | --- | --- | --- |
| **Group rules** | The five rules, the group's usual way | `Group.rotation`; "Como a gente joga" on the group's Sobre page | organizers | until changed |
| **Day rules** | The same five, only when today differs | `Session.rotation`; "Rodízio" in the pelada's settings, opened from the panel's cog | organizers | that day |
| **The plan** | Overrides for one match: a rule chip, who stays, who enters, who leaves, both sides by hand | `nextMatches` (exists) | whoever runs the board | one match |

What replaces what:

- **The configured rule replaces the day's habit** (`habitOf`) as the default option. Today a one-off exception (both out after a draw) becomes the default of the next match because it was "the last change". With a rule set, an exception stays an exception.
- **The first proposal is no longer silently complete.** Under the default rules, after a draw nobody is chosen to stay and nobody is listed to leave.

## 2. Scenarios

Six a side unless said. "Line" is the order of `byTurn`: rested longest, then fewest games today. Rules are the defaults (winner stays, a draw asks, no win limit, who leaves by hand, who enters by the line) unless said. Taps are counted from the panel being open to the match starting.

### A. Two teams and a few waiting

Azul 6 and Laranja 6 on the pitch; Caio and Zé outside, with no team. Azul wins 3 x 1.

- **Proposed**: Azul stays whole. Laranja keeps its shirt and gives two places. "Entra (2)": Caio, Zé, listed by the line. "Sai": "Escolha 2 do Laranja", nobody listed. "Começar jogo" is off and reads "Escolha quem sai (2)".
- **The organizer** taps Dudu and Léo in Laranja's column. They move to "Sai", Caio and Zé take their places (and their positions, section 5.4). Start. **3 taps.**
- With **who leaves: most matches played**: Dudu and Léo are already listed under "Sai". Start. **1 tap.** A tap on Dudu puts him back and the next one by the criterion is listed.
- With **who leaves: random**: two of Laranja are listed, the same two on every device. A dice button beside "Sai" draws again.
- **Rule "same teams"** (two fixed teams all day, the people outside take turns): each team gives places in turn, the loser first: one of Laranja and one of Azul leave. Someone outside who is of a team on the board (Azul has seven for six places) comes in for their own team.

### B. Three or more full teams

Azul beats Laranja; Verde 6 waits; Preto 6 waits behind it.

- **Proposed**: Azul x Verde. "Sai: Laranja (6)", "Entra: Verde (6)", each one line with the team's badge, not twelve names. Nothing to choose. **1 tap.**
- A tap on the name of the side coming in lists the teams outside in order (Verde, Preto), as today.
- Rule **both out**: Verde x Preto. With only Verde waiting, the rule cannot apply: Azul x Verde is shown, with "Só um time de fora: quem ganhou fica" (section 3.4).

### C. A short team coming in

Azul beats Laranja; Verde waits with four.

- **Proposed**: Azul x Verde, Verde with four names and two open places. Under Verde: "Entra: escolha 2". Candidates when a place is tapped: the people outside first (none here), then Laranja, who just lost. "Começar jogo" is on (a short side may play, as today) and Verde's header reads "4/6, faltam 2".
- **The organizer** taps a place, then Dudu; the next place, then Léo. They show Laranja's badge beside their names. **5 taps.** Faster: tap Dudu and Léo straight in "Sai: Laranja (6)", which is open as a list here because Verde is short. **3 taps.**
- With **who leaves: most matches played** (or random): the two of Laranja with the fewest games are already in Verde, listed under "Entra". **1 tap.**
- Later, when Laranja itself comes in, its people go back to it first (unchanged from today), and the side that stays is short again: the same question, for that side.

### D. A draw

Azul (on since two matches ago) 2 x 2 Verde (came in for this one); Laranja waits.

| Draw rule | What the panel proposes |
| --- | --- |
| **Ask** (default) | Nobody stays yet. The two "fica" chips come first, with a third, "Sortear" (a coin, the same on every device, shown as the chip it picked). The sides are greyed until one is tapped. "Começar jogo" reads "Empate: quem fica?". Penalties are this case: play them, tap who won. **2 taps.** |
| **Leaves who was on longer** | Verde stays, Azul leaves, Laranja comes in. One line: "Empate: sai quem estava há mais tempo". **1 tap.** |
| **Leaves who came in last** | Azul stays. **1 tap.** |
| **Both leave** | The next two teams come in. With one team waiting: falls back to "ask", with the line "Só um time de fora". |

A draw in the day's first match (both came in together) has no "longer": the two rules that need it fall back to "ask". The app does not record a penalty shoot-out as a result; the draw stays a draw in the statistics (not part of this design).

### E. A win limit

Limit of 2. Azul beats Laranja (first win), then beats Verde (second). Laranja waits.

- **Proposed**: Azul leaves. Verde, who just lost, stays; Laranja comes in. One line: "Azul ganhou 2 seguidas e sai". **1 tap.**
- The chip "Azul fica" is still there: one tap keeps the champion on tonight.
- With two teams waiting, the alternative is that both leave. Which of the two is the default is open question 3.
- **Nobody waiting** (two teams only): the limit cannot apply, and nothing is said about it: there is nobody to give the pitch to.
- **No team waiting, a few people outside**: the limit is not applied (it would empty a team for two people). The usual exchange of scenario A is shown.
- A streak counts wins by the same shirt in a row. A draw after which the team stays breaks it.

### F. Someone arrives late

Caio is marked present during the second match. He has zero games, so he is first in the line.

- Under **who enters: the line**, he is first under "Entra" in the next match that has a place: one more place for someone to give ("Escolha quem sai (3)" where it was 2). If the organizer does not want a third change, a tap on Caio under "Entra" returns him to "De fora".
- Under **who enters: by hand**, nobody is listed; he is first in "De fora", marked "chegou agora". One tap on him enters him.
- If a short team is waiting and he has no team, he is the first candidate for its open place.

### G. Someone leaves in the middle of the day

Rafa (Azul) is marked absent between matches.

- He is gone from every side, as today. Azul's column has a "Vaga" where he played, his position kept (section 5.4).
- Under **who enters: the line**, the first person outside is proposed for it. If nobody is outside, the place stays open and Azul's header reads "5/6": playing five against six is the organizer's call, and the start is allowed.
- During a match it is a substitution, as today. Not part of this design.

### H. Goalkeepers

- **A goalkeeper of two teams** (already modelled: one player in two session teams): plays for the first side picked, as today; the other side's goal is an open place, flagged "Sem goleiro".
- **Fixed goalkeepers who do not rotate**: two keepers stay in goal whoever plays in front of them. No setting is needed if the rule below holds, and it is the same rule that protects every side:
  1. A goalkeeper is the last person proposed to leave, and only for another goalkeeper.
  2. A team coming in with no goalkeeper gets one before anyone else: the keeper of the side going out, shown under "Entra" with his own team's badge.
  3. A side that would start with nobody in goal shows "Sem goleiro" on its header. A tap lists the goalkeepers available, then anyone ("alguém vai pro gol"). It does not block the start: many peladas rotate the goal among outfield players.
- Under "by hand" rule 1 only orders the candidates; the organizer may still send a keeper out.

### I. Everyone plays, nobody waits

Two teams, nobody outside, no third team.

- **Proposed**: the same teams. No "Sai", no "Entra", no rule chips that cannot apply ("Saem os dois" is not offered). **1 tap.** The draw rule, the win limit and both people rules are never mentioned: there is nothing for them to decide.
- "Misturar tudo" and "Escolher times" remain, as today.

### J. Fixed teams all day

Three or four fixed teams: scenario B, where a whole team leaves and a whole team enters and nobody is ever chosen. Two fixed teams: scenario I. Rule "same teams" with people outside: the last line of scenario A. In all of them the people rules never ask anything, because no team gives part of its places. This is the case that must not get harder, and it does not: it is one tap, as today.

### What the scenarios need

| Decision | Scenarios | Setting |
| --- | --- | --- |
| Which teams play next | B, I, J, both out | the usual change of match |
| Who stays after a draw | D | the draw rule |
| The winner leaves after N wins | E | the win limit |
| Who gives a place when only part of a team leaves | A, C, F | who leaves |
| Who takes a free place | A, C, F, G | who comes in |
| Who is in goal | H | none: derived |

## 3. The settings

### 3.1 The five rules

```ts
/** How a pelada usually decides its next match. Every field only prepares the panel. */
export const RotationRules = z.object({
  /** The usual change of match. */
  rule: z.enum(['winnerStays', 'bothOut', 'rematch']),
  /** After a draw under `winnerStays`. */
  draw: z.enum(['ask', 'longerLeaves', 'newerLeaves', 'bothOut']),
  /** Wins in a row after which the winner leaves. Absent: no limit. */
  winLimit: z.number().int().min(2).max(9).optional(),
  /** Who gives a place when only part of a team leaves. */
  leaves: z.enum(['byHand', 'mostPlayed', 'random']),
  /** Who takes a free place. */
  enters: z.enum(['line', 'byHand']),
})
export const defaultRotationRules: RotationRules = {
  rule: 'winnerStays', draw: 'ask', leaves: 'byHand', enters: 'line',
}
```

| Rule | Label (pt-BR) | Options, the default first | What it prepares |
| --- | --- | --- | --- |
| `rule` | Troca de partida | **Quem ganha fica** / Saem os dois / Mesmos times | the chip selected when the panel opens |
| `draw` | Empate | **Perguntar na hora** / Sai quem estava há mais tempo / Sai quem entrou por último / Saem os dois | who stays after a draw; "perguntar" selects nobody |
| `winLimit` | Limite de vitórias seguidas | **Sem limite** / 2 / 3 / 4 / 5 (a stepper, up to 9) | the winner leaves once it reaches it |
| `leaves` | Quem sai | **Escolho na hora** / Quem jogou mais partidas / Sorteio | the names listed under "Sai" when only part of a team leaves; "escolho" lists nobody |
| `enters` | Quem entra | **Ordem da fila** / Escolho na hora | the names listed under "Entra"; "escolho" lists nobody |

Notes on the options:

- `draw` and `winLimit` are read only under `winnerStays`; the form disables them, with the reason in their "?", under the other two rules.
- "Misturar tudo" is not a usual rule: it stays a chip for one match. A group that redraws every match taps it every match; the board's own generate does the same before the first.
- `mostPlayed` orders by games today, most first; ties by most matches in a row on the pitch, then a stable coin. `random` is a stable coin seeded by the session and the number of matches played, so every device lists the same people; the plan's `draw` counter (3.3) draws again.
- The same criterion chooses, in reverse, who of a team that just played completes a short team coming in (scenario C): under `mostPlayed` those with the fewest games play on.
- The line (`byTurn`) is unchanged: rested longest, then fewest games, then who ended on the bench, then a stable coin.
- There is no "automatic" master switch and no rule for goalkeepers (scenario H).

### 3.2 Where they are stored

- **`Group.rotation?: RotationRules`**. Absent: `defaultRotationRules`. Written by `setGroupDefaults` (it gains an optional `rotation`), permission as that command has today.
- **`Session.rotation?: RotationRules`**. Absent: the day follows the group, including a later change of the group's rules. Present: the day has rules of its own. Written by `setSessionRules` (it gains `rotation: RotationRules.nullable().optional()`; `null` returns the day to the group's). Unlike team size, the rules are **not copied** into the session when it is scheduled: they are read only to prepare the next match of a live day and never say anything about the past, so a day left alone should simply follow its group.
- **One reader**: `rotationRulesOf(session, group): RotationRules` in `@repo/domain` (new file `rotation-rules.ts`). Nothing else reads the two fields.
- **Why on `Session` and not beside the plan**: the plan is its own resource because it is written optimistically under `board.operate` many times a night. The rules are settings, written rarely, by organizers, confirmed first (not optimistic), through commands that already touch `sessions` and `groups`. No new resource, no new command, no new permission.
- **No upgrade of saved data**: both fields are optional and absent reads as the defaults.

### 3.3 What changes in `NextMatchPlan`

Almost nothing: it already says everything "by hand" needs.

| Field | Today | After |
| --- | --- | --- |
| `rule`, `stays`, `entering`, `outside`, `sides` | overrides | unchanged |
| `picks` | people named for a side | unchanged: this is "Entra", and also "fica" for someone the criterion listed under "Sai" and the organizer put back (a pick for their own side) |
| `out` | people kept out of this match | unchanged: this is "Sai" |
| `draw` (new) | - | `z.number().int().min(0).max(99).optional()`: how many times "sortear de novo" was tapped; it varies the coin of `leaves: 'random'` and of the draw's "Sortear" |

`isEmptyNextPlan`, `sameNextPlan`, `planNextMatch` and its compare-and-set are unchanged apart from the new field. The plan still lives one match and is still read tolerantly.

### 3.4 How `resolveNext` uses the rules

`ResolveInput` gains `rules: RotationRules` (required; the web hook passes `rotationRulesOf`). `proposeNextMatches` takes the same. What changes inside `rotation.ts`:

1. **The default option is the rule, not the habit.** With no `plan.rule`, `chooseProposal` is asked for `rules.rule`. `habitOf` stops ordering the proposals (it stays exported for nothing else; delete it if nothing reads it after the build).
2. **A draw**: with no `plan.stays`, `rules.draw` names the stayer (`longerLeaves`, `newerLeaves`, read from which of the two shirts played the match before), or asks for both out, or asks. On `ask`, and whenever the rule has nothing to go by, the preview is **undecided** (below) instead of quietly taking the home side as today.
3. **The win limit**: when the winner's `streakOf` has reached `rules.winLimit`, and a team is waiting, the default is the proposal in which the winner leaves (the "upset" proposal that already exists, moved first).
4. **Who leaves and who enters are no longer always filled.** `topUp` and the `queue` are split in two: places taken by people **outside** follow `rules.enters` (`line`: filled in the line's order as today; `byHand`: left open), and places that someone who **just played** must give or keep follow `rules.leaves` (`mostPlayed`, `random`: chosen; `byHand`: left to the organizer). A team coming back whole, a team's own people returning to it, and `plan.picks` and `plan.out` are honoured before either, as today.
5. **A partial exchange keeps the shirt.** With no team to come in and people outside (scenario A), the side that gives places is its own team less who leaves plus who enters, instead of today's rebuilt side. Under `rule: 'rematch'` both sides give places in turn, the loser first.
6. **Positions are kept** (section 5.4): `joining` is replaced by `substituteInto`, which gives someone coming in the place of someone going out.

The preview says what is still owed and what was skipped:

```ts
export type NextNeed =
  /** A draw with nobody named to stay. Blocks the start. */
  | { kind: 'stays'; between: readonly [TeamId, TeamId] }
  /** A side has more people than places: `count` of `from` must leave. Blocks the start. */
  | { kind: 'leaves'; side: Side; count: number }
  /** A side has places free and candidates for them. Does not block: a short side may play. */
  | { kind: 'enters'; side: Side; count: number }
  /** Nobody in goal while a goalkeeper is available. Does not block. */
  | { kind: 'keeper'; side: Side }

export type NextNote =
  | { kind: 'winLimit'; teamId: TeamId; wins: number }
  | { kind: 'draw'; rule: 'longerLeaves' | 'newerLeaves' | 'bothOut' }
  /** A rule that could not apply, and what was shown instead. */
  | { kind: 'skipped'; rule: 'bothOut' | 'drawBothOut' | 'drawNoLonger'; why: 'oneTeamWaiting' | 'firstMatch' }

export type NextChange = { side: Side; out: PlayerId[]; in: PlayerId[]; wholeTeam: boolean }

// NextPreview gains:
//   needs: NextNeed[]; notes: NextNote[]; changes: NextChange[]
//   startable: boolean   // no 'stays' and no 'leaves' need, and nothing waits for a result
```

`settled` keeps its meaning (nothing waits for the result of the match being played). `MatchUpHint` in `use-match-up.ts` is replaced by `notes`.

**What a rule does when reality contradicts it**, in one table. In every row the next match can still be started or decided with one tap.

| Rule | Reality | What is shown | Line said |
| --- | --- | --- | --- |
| Both out | one team waiting | winner stays against it | "Só um time de fora: quem ganhou fica" |
| Both out, or winner stays | nobody waiting | the same teams | nothing |
| Draw: longer or newer leaves | both came in together (first match, or after both out) | ask | nothing: the question is the line |
| Draw: both leave | fewer than two teams waiting | ask | "Só um time de fora" |
| Win limit reached | no team waiting | the usual change | nothing |
| Who enters: the line | more people outside than a side can take | the first by the line, up to the team size | nothing |
| Who leaves: a criterion | the person listed has left the day | the next by the criterion | nothing |
| Any | the organizer taps another chip or name | that, for this match | nothing |

**While a match is being played** the panel still prepares the next one. Today it resolves the two possible winners and shows what they share. With a draw rule and a win limit there are three results; the resolver does the same over the three: what all share is shown as known, the rest as open ("quem ganhar", "de quem perder"). A need never blocks anything while a match is live; needs are counted once it ends.

### 3.5 On the screens, and behind which "?"

No explanatory text is always visible (AGENTS.md). Each rule is one control whose `help` prop holds its explanation; the form's header has the section's "Sobre o rodízio" button.

- **Group**: a new block "Rodízio" in `grupo/$groupId/sobre/-index/how-we-play.tsx`, beside team size. Five controls: three `Select`s, a stepper with "Sem limite" at zero, a `Select`. At 360 one column; from `@2xl` two columns.
- **Day**: a fourth part, "Rodízio", in the pelada's settings sheet (`-shared/settings/settings-sheet.tsx`), after Geral, Datas and Locais. A switch first: "Seguir as regras do grupo" (on by default; the five controls are then read-only and show the group's values). Off: the five controls, saved with the sheet's Save button like the other parts (the sheet is a form by the product owner's choice, section 18, "One settings sheet for a pelada").
- **Panel**: a cog in the panel's header, "Regras do rodízio", opens the day's sheet at that part. Only for who may change the pelada's settings; others do not see the cog. Changing the rule for the rest of the day is cog, option, Save: three taps. Changing it for one match is one tap on a chip.

The text behind each "?" (pt-BR, to go in `@repo/i18n`):

| Control | Help |
| --- | --- |
| Section ("Sobre o rodízio") | "Estas regras só preparam a próxima partida: quem aparece escolhido quando você abre a tela. Nada começa sozinho, e na hora dá para mudar tudo com um toque." |
| Troca de partida | "O que costuma acontecer quando uma partida acaba. Quem ganha fica: o vencedor joga de novo e o próximo time entra. Saem os dois: entram os dois próximos. Mesmos times: os dois times jogam de novo, e quem está de fora reveza." |
| Empate | "Quem continua em campo depois de um empate. Perguntar na hora serve também para pênaltis ou par ou ímpar: decidam lá e toquem em quem ficou." |
| Limite de vitórias seguidas | "Depois de tantas vitórias seguidas, o time sai mesmo ganhando, para todo mundo jogar. Só vale quando há um time esperando." |
| Quem sai | "Vale quando só uma parte do time sai, por exemplo quando entram dois de fora. Escolho na hora: você toca em quem sai. Quem jogou mais partidas: sai quem mais jogou hoje. Sorteio: o app sorteia. Goleiro só sai para outro goleiro entrar." |
| Quem entra | "Ordem da fila: entra primeiro quem está há mais tempo de fora e, no empate, quem jogou menos. Escolho na hora: você toca em quem entra." |
| Seguir as regras do grupo | "Desligue para a pelada de hoje ter regras próprias. As do grupo não mudam." |

## 4. What changes from dynamic-teams.md and architecture.md section 18

A diff of decisions. Everything not listed stays as built.

| # | Before (dynamic-teams.md, section 18) | After |
| --- | --- | --- |
| 1 | "Rejected: a rotation engine with configured rules... nothing is configured on the group or the day" | Five rules are configured, on the group, with the day able to differ. Still rejected: anything that starts a match or changes teams by itself, and a rule the organizer cannot override in one tap. The rejected line is rewritten to say exactly that. |
| 2 | "The day's habit is the default rule (`habitOf`)... a day's house rule is never configured" | The configured `rule` is the default. The habit is not read. A one-off exception no longer becomes the next default. |
| 3 | The first proposal is complete: who completes a side is chosen by the order "people outside with no team, people of teams outside, then those who just played, fewest games first" | The same order exists only as a criterion that a group chooses. By default (`leaves: 'byHand'`) nobody who just played is chosen: the panel asks. People outside still come in by the line by default (`enters: 'line'`), listed under "Entra" before anything starts. |
| 4 | After a draw the first option is "home side stays", with a hint "Empate: quem fica?" | By default nobody is selected and the start waits for one tap (or the draw rule decides, and says so). |
| 5 | A streak is only a hint ("Azul já ganhou 2 seguidas") | With a win limit set, the winner leaving is the default and the line says why. With none set, the streak line is no longer shown (it was a hint for a rule the app did not know). |
| 6 | "With no team to come in, the line and the losers wear the shirt that goes out as loans" | With no team to come in, the side that gives places stays itself: its people, less who leaves, plus who enters. |
| 7 | "A plan cannot make the next match unstartable" | Still true of the plan. Two things now hold the start until one tap answers them: a draw nobody decided, and a side with more people than places. Both are questions the screen shows, not states a stored value can cause. |
| 8 | "A borrowed player is a reforco of that match, marked without anyone asking", shown as "ref." in the panel, "de reforço no {team}" in the call-out, "no Verde" on the board | The stored mark is unchanged (`TeamSheet.reinforcements`, `withLoansMarked`): it is how a match remembers who was not of that team. In the day's flow the word is gone: the panel shows "Entra" and "Sai", and someone playing for another shirt shows their own team's badge. What the match page and a team's day call them afterwards is open question 6. |
| 9 | Panel title "Próxima partida"; heading "Quem joga agora?" between matches | "Preparar próxima partida" in both places. The strip and the scoreboard keep the short label "Próxima". |
| 10 | The viewer's call-out says, among others, "Se o {team} ganhar, você fica" | That line is removed. The others are in open question 5. |
| 11 | A tap on a player opens `FillPlace` (swap by, sit out, keep in the team) | A tap on a player on a side sends them to "Sai"; a tap on someone outside sends them to "Entra". `FillPlace` stays for an open place, for the name of the side coming in and for the chips in "Sai" and "Entra". |
| 12 | Someone joining takes the first empty place, else the bench (`joining`) | Someone joining takes the place of someone leaving in the same position (`substituteInto`), and the goal is filled first. |
| 13 | `planNextMatch` is undoable; starting a match puts the plan back on undo | Undo and redo are being removed from the app: nothing here records or restores anything. Putting someone back is a tap on their chip; "Voltar à sugestão" clears the plan. |
| 14 | Team size is the only default copied from group to day | The rotation rules are not copied: the day follows the group until it is given rules of its own. |

Unchanged, and worth saying: a session team is the present and a match's sides are the past; no team versions; the plan is its own resource, compare-and-set, optimistic, read tolerantly, dead when a match starts; `recordMatch` never reads it; the day's line; "Time de fora"; a team coming in has first call on its own people; the rematch reads the board; `keepAsTeams` and the server's check on it.

## 5. The panel: "Preparar próxima partida"

One component still (`NextMatchPanel`), in the same three places (Dia do jogo between matches and behind the "Próxima" row during one, Times' side slot, read-only for players). It lays out by its own width (`@container`), so the phone layout is also what a narrow side panel on a wide window gets.

### 5.1 At 360 wide (and any panel under about 420px)

Scenario A, who leaves by hand, one of two chosen so far:

```
+----------------------------------------+
| Preparar próxima partida    [cog] [x]  |
| [Azul fica][Saem os dois][Misturar] >  |   rule chips, scroll sideways; the rule's is first
|                                        |
| SAI  falta 1 do Laranja         [dado] |   what is owed; the dice only under "sorteio"
| (a) Dudu x                             |   chips; tap = back to the team
|                                        |
| +- AZUL 7.1 ------+ +- LARANJA 6.9 --+ |
| | (a) Rafa        | | (a) Léo        | |   44px rows; tap = sai
| | (a) Caio G.     | | (a) Beto       | |
| | (a) Igor        | | (a) Fabi       | |
| | (a) Juca        | | (a) Raul       | |
| | (a) Lipe        | | (a) Caio  entra| |   green "entra"; took Dudu's place
| | (a) Pepe        | | [ Vaga ]       | |   Zé waits for the second to leave
| +-----------------+ +----------------+ |
|            [Lista | Campo]             |
|                                        |
| ENTRA (2)                              |
| (a) Caio x   (a) Zé x                  |   tap = back to De fora
| De fora (0)                            |
+----------------------------------------+
| [   Escolha quem sai (1)             ] |   fixed footer; "Começar jogo" when nothing is owed
+----------------------------------------+
```

- **The order is the order of the decision**: the rule, who leaves, the two sides as they will play, who enters, then the rest of the line. The start is in the fixed footer of the sheet (Times, the row's sheet) or first on the screen (Dia do jogo between matches, where the result sits above it, as today).
- **"Sai" and "Entra" are rows of chips** (avatar, first name, x), which wrap. A whole team is one chip with its badge: "Laranja (6)". Empty and with nothing owed, a row is not drawn: scenarios B, I and J show neither when no person is chosen, only "Sai: Laranja" and "Entra: Verde" as one line together.
- **Who leaves by a criterion**: the chips are already there, and the row's label says which: "Sai (2) · quem jogou mais". A tap on a chip puts that person back; the next by the criterion is listed. The dice (random only) draws again.
- **The need replaces a helper text**: "falta 1 do Laranja" is a count of what is owed, which the organizer must read before acting, so it is always visible; it is the only such text. Explanations stay behind the cog's "?".
- **Notes** (a rule applied or skipped) are one muted line under the chips: "Azul ganhou 2 seguidas e sai", "Só um time de fora: quem ganhou fica".

### 5.2 Taps

| To do | Tap |
| --- | --- |
| Send someone out | the person, on their side |
| Bring them back | their chip in "Sai" |
| Bring someone in | the person in "De fora"; they go to the side with a place free, or the side that owes a place; with both or neither, two buttons ask which side |
| Send them back outside | their chip in "Entra" |
| Swap one person for a named other | tap who leaves, tap who enters: the second takes the first's place |
| Fill one open place by name | the place ("Vaga"): the candidates, in order (`FillPlace`, as today) |
| Change the team coming in | the side's name (as today) |
| Keep someone in the team for good ("Fica no {team}"), rest someone outside ("Descansa esta") | a long press, or the "..." at the end of the chip, opens `FillPlace` with these; on the keyboard, the chip's menu key |
| Decide a draw | one of the "fica" chips, or "Sortear" |
| Change the rule for this match | a chip |
| Change the rule for the day | the cog |

Everything is a tap and reachable by keyboard: side rows and chips are buttons, in reading order. Dragging a chip from "De fora" onto a side is the same move and optional (not required by this build). The accessible name of a row contains its visible text plus what the tap does ("Dudu, tirar da partida"), as hidden text inside the button.

### 5.3 What is preselected under each setting

| Setting | "Sai" when part of a team leaves | "Entra" | Start |
| --- | --- | --- | --- |
| leaves by hand, enters by the line (default) | nobody; "falta N do {team}" | the people outside, by the line | waits for the N taps |
| leaves by hand, enters by hand | nobody, and nothing is owed until someone is brought in | nobody | on: the same people play unless someone is tapped |
| leaves most played or random, enters by the line | N people, listed | the people outside, by the line | on |
| leaves most played or random, enters by hand | nobody until someone is brought in; then one per entrant, listed | nobody | on |
| any, a whole team leaves for a whole team | "Laranja" | "Verde" | on |
| any, a draw under "ask" | - | - | waits for one tap |

### 5.4 The formation

What "assist on the formation" means here, in four rules, all in `@repo/domain` so every screen gets them:

1. **Nobody who stays is moved.** A side that stays keeps its formation and every place.
2. **Who comes in takes the place of who goes out.** `substituteInto(lineup, out, in, players)`: pairs each person coming in with a place being left, same position first (goalkeeper, defence, midfield, attack, from the players' positions that the balancer already reads), then the nearest line; with more coming in than places left, the rest go to the bench; with fewer, the places left stay open, as "Vaga", where the person played.
3. **The goal first.** If the goalkeeper leaves and a goalkeeper comes in, that pair is made before any other. If a side ends with nobody in goal and has a goalkeeper somewhere in its squad, the panel offers the swap in one tap ("Sem goleiro" on the header). If it has none, the same mark lists the keepers available (scenario H).
4. **A team coming in keeps the formation it was given** when the same people come back (today's rule), else its kept formation for its size, else the default for the size (`arrangeLineup`, as today).

**The small pitch.** A segmented control under the sides, "Lista | Campo" (remembered per device). "Campo" replaces the two columns by two half pitches side by side, each the width of a column (164px at 360) and about 200px tall: goal at the bottom, the lines of the formation above it, each place a small avatar with the first name under it. For eleven a side the avatars drop to the smallest size and the names to initials; it never scrolls sideways. Marks: a ring in the positive colour on who enters, a dashed circle for an open place, the goalkeeper's place marked with gloves.

- A tap on a player on the pitch is the same as on the list: "sai".
- A tap on an open place lists candidates, the same position first.
- Moving people between places, and changing the formation, stay in "Ajustar escalação", which opens the full `LineupEditor` as today (it turns the plan into both sides by hand).

So at 360 the whole decision is visible without scrolling on a 640px-tall phone in the list view (chips 44, "Sai" 52, six rows of 44, the toggle 40, "Entra" 52, footer 64: about 560px) and in the pitch view (two pitches of 200 instead of 264 of rows).

### 5.5 Wide

From about 420px of its own width the panel puts the two sides side by side with room (already so), and from about 640px (Dia do jogo at 1280 between matches, a widened side panel on Times) it uses three columns: "Sai" on the left, the two sides in the middle with list and pitch both visible (no toggle), "Entra" and "De fora" as one table on the right with games and matches outside. The rule chips and the cog share one toolbar row; notes sit beside the chips, not under them.

```
+-------------------------------------------------------------------------------------------+
| Preparar próxima partida  [Azul fica][Saem os dois][Mesmos][Misturar][Escolher]   [cog]   |
| Azul ganhou 2 seguidas e sai                                                              |
+----------------+---------------------------------------------+----------------------------+
| SAI  falta 1   |  AZUL 7.1             LARANJA 6.9           | ENTRA (2)      jogos  fora |
| do Laranja     |  (a) Rafa             (a) Léo               | (a) Caio  x      0     -   |
| (a) Dudu  x    |  (a) Caio G.          (a) Beto              | (a) Zé    x      1     1   |
|                |  (a) Igor             (a) Fabi              |----------------------------|
|                |  (a) Juca             (a) Raul              | DE FORA (1)                |
|                |  (a) Lipe             (a) Caio   entra      | 1 (a) Marcos     2  desc.  |
|                |  (a) Pepe             [ Vaga ]              |                            |
|                |  [   pitch   ]        [   pitch   ]         |                            |
+----------------+---------------------------------------------+----------------------------+
|                                   [ Escolha quem sai (1) ]                                |
+-------------------------------------------------------------------------------------------+
```

At 768 (a tablet upright, or the side slot at its default width) it is the phone layout with wider columns. At 1920 Dia do jogo keeps its three areas (last match, the panel, the line); the panel's own "Entra / De fora" column and the screen's line column are the same list, so the screen's column is dropped when the panel is wide enough to carry it.

### 5.6 Read-only, and the other places

Players see the same panel with nothing to tap: the rows "Sai" and "Entra", the sides, the line, no cog, no need counts ("falta 1" is the organizer's to-do). The strip on Times and the overview, the row under "Encerrar jogo" and the scoreboard keep their layout; only words change (5.7).

On the board (Times), a card of someone playing for another shirt keeps "no {team}" (it names a team, not the word). The column marks are unchanged.

### 5.7 Words

"Reforço" leaves every screen of the day's flow, and "Você fica" leaves the app. Ids in `packages/i18n/src/messages/pt-BR/`:

| Id (file) | Today | After |
| --- | --- | --- |
| `nextMatch.title` (next-match.ts) | Próxima partida | Preparar próxima partida |
| `play.pick` (board.ts) | Quem joga agora? | Preparar próxima partida (or the screen uses `nextMatch.title` and this id is deleted) |
| `nextRow.open` | Ver e mudar a próxima partida | Preparar a próxima partida |
| `nextMatch.reset` | Voltar à sugestão | Desfazer minhas escolhas |
| `nextMatch.reinforcement` | reforço | deleted; replaced by `nextMatch.fromTeam`: "do {team}" (hidden text beside the badge) |
| `nextMatch.reinforcement.short` | ref. | deleted (the badge of their own team is the mark) |
| `nextRow.you.lent` | Você entra na próxima, de reforço no {team} | deleted; `nextRow.you.enters` ("Você entra na próxima, pelo {team}") covers it |
| `nextRow.you.ifWins` | Se o {team} ganhar, você fica | deleted, and its branch in `CallOut` |
| `nextMatch.hint.draw` | Empate: quem fica? | kept, as the footer's label and the need's text |
| `nextMatch.hint.streak` | {team} já ganhou {wins} seguidas | replaced by `nextMatch.note.winLimit`: "{team} ganhou {wins} seguidas e sai" |
| `nextMatch.fill.auto` | Deixar o app escolher | Voltar ao critério do dia (shown only when a criterion is set) |
| `nextMatch.fill.sitOut` | Fica de fora desta | Sai desta partida |
| `nextMatch.fill.enter` | Entra no {team} | kept |
| `next.enters` (pelada.ts) | entra | kept (the mark on a row) |
| `next.leaving` (pelada.ts) | Saem: {names} | kept for the record sheets |
| `dayLine.story.hint` | "...Reforço é quem jogou pelo time sem ser dele..." | follows open question 6 |
| `reinforcement.*` (match-play.ts), `change.match.reinforcement` (change.ts) | Reforço, Pedir reforço... | untouched by this design: they belong to asking for a reforço on a match and to championships; see open question 6 |

New ids, all in `next-match.ts` under a new comment ("Rules, Sai and Entra"), prefix `nextMatch.` for the panel and `rotation.` for the settings:

- Panel: `nextMatch.leaves` "Sai", `nextMatch.leaves.count` "Sai ({count})", `nextMatch.enters` "Entra", `nextMatch.enters.count` "Entra ({count})", `nextMatch.leaves.owed` "{count, plural, one {falta #} other {faltam #}} do {team}", `nextMatch.enters.owed` "escolha {count}", `nextMatch.leaves.by.mostPlayed` "quem jogou mais", `nextMatch.leaves.by.random` "sorteio", `nextMatch.leaves.again` "Sortear de novo", `nextMatch.start.leaves` "Escolha quem sai ({count})", `nextMatch.start.stays` "Empate: quem fica?", `nextMatch.draw.coin` "Sortear", `nextMatch.keeper.none` "Sem goleiro", `nextMatch.keeper.pick` "Quem vai pro gol?", `nextMatch.row.out` "{name}, tirar da partida", `nextMatch.row.back` "{name}, voltar pro time", `nextMatch.row.in` "{name}, entrar na partida", `nextMatch.whichSide` "Entra em qual time?", `nextMatch.view.list` "Lista", `nextMatch.view.pitch` "Campo", `nextMatch.rules.open` "Regras do rodízio", `nextMatch.note.winLimit`, `nextMatch.note.draw.longer` "Empate: sai quem estava há mais tempo", `nextMatch.note.draw.newer` "Empate: sai quem entrou por último", `nextMatch.note.oneTeam` "Só um time de fora: quem ganhou fica".
- Settings: `rotation.title` "Rodízio", `rotation.about` "Sobre o rodízio", `rotation.about.text`, `rotation.followGroup` "Seguir as regras do grupo", and for each rule its label, its options and its help (`rotation.rule`, `rotation.rule.winnerStays`, `rotation.rule.bothOut`, `rotation.rule.rematch`, `rotation.rule.help`; the same shape for `rotation.draw.*`, `rotation.winLimit.*`, `rotation.leaves.*`, `rotation.enters.*`), with the texts of 3.1 and 3.5. The pelada's settings tab label is `rules.section.rotation` beside the three that exist.

## 6. Build plan

One session, in this order; each step leaves `pnpm check` passing. No tests are written (AGENTS.md) and no undo or redo is recorded for anything here: where today's code records it for `planNextMatch` or a start, this build leaves that as it finds it and adds none (its removal is another session's work). `pelada/` is `apps/web/src/routes/app/pelada/$sessionId/`.

| Step | What | Files |
| --- | --- | --- |
| **1. Rules in the domain** | `RotationRules`, `defaultRotationRules`, `rotationRulesOf(session, group)`; `Group.rotation?`, `Session.rotation?`; `NextMatchPlan.draw?` (and `isEmptyNextPlan`) | `packages/domain/src/rotation-rules.ts` (new), `group.ts`, `session.ts`, `next-match.ts`, `index.ts` |
| **2. The resolver** | `proposeNextMatches` and `resolveNext` take `rules`: default option by rule, draw rule, win limit, `enters` and `leaves` split, partial exchange keeps the shirt, `rematch` with people outside, three results while live; `needs`, `notes`, `changes`, `startable` on `NextPreview`; the stable coin with `plan.draw`; `habitOf` no longer read | `packages/domain/src/rotation.ts`, `day-line.ts` (`habitOf` removed if unused, a `mostPlayed` comparator beside `byTurn`) |
| **3. Positions** | `substituteInto`, the goal first, the keeper need | `packages/domain/src/lineup.ts`, `rotation.ts` |
| **4. Contract and mock** | `setGroupDefaults` and `setSessionRules` gain `rotation`; handlers store it (`null` on the session clears it); `pnpm --filter @repo/api-client generate` | `packages/domain/src/contract.ts`, `packages/mocks/src/backend.ts`, `packages/api-client` (generated) |
| **5. Data layer** | the two wrappers pass `rotation` through (confirmed writes, through `send`); a `useRotationRules(sessionId)` read hook (`useReady` on sessions and groups first); `useMatchUp` passes the rules to the resolver, exposes `needs`, `notes`, `changes`, `startable` in place of `hint`, and gains `leave(playerId)`, `comeIn(playerId, side?)`, `drawAgain()`, `decideDraw(teamId | 'coin')` over the existing plan writes | `apps/web/src/lib/data/commands.ts`, `queries.ts`, `index.ts`; `pelada/-shared/match-up/use-match-up.ts`, `use-live-match-up.ts` |
| **6. The panel** | "Sai" and "Entra" rows, tap to leave and to enter, need counts, notes, the draw's chips, the keeper mark, the small pitch and its toggle, the wide three-column layout, the cog; `FillPlace` loses "reforço", gains the long-press entry; the start buttons of the three hosts read `startable` and the need's label | `pelada/-shared/next-match/next-match-panel.tsx`, `fill-place.tsx`, `outside-line.tsx`, `option-label.ts`, new `change-rows.tsx` and `side-pitch.tsx` in the same folder; the three hosts' start buttons: `pelada/campo/-index/play-step.tsx`, `pelada/-shared/next-match/next-row.tsx`, `pelada/-shared/team-editor/day-board.tsx` |
| **7. The settings** | the "Rodízio" block for the group; the "Rodízio" part of the pelada's sheet with "Seguir as regras do grupo"; one shared form body for the five controls | `apps/web/src/routes/app/-shared/rotation-rules-fields.tsx` (new, used by both), `grupo/$groupId/sobre/-index/how-we-play.tsx`, `pelada/-shared/settings/settings-sheet.tsx`, `settings-section.ts` |
| **8. Words** | the table of 5.7: ids renamed, deleted and added; `CallOut` loses `ifWins` and `lent`; `match-up-picker.tsx` keeps its own ids | `packages/i18n/src/messages/pt-BR/next-match.ts`, `board.ts`, `pelada.ts`; `pelada/-shared/next-match/next-row.tsx`, `day-strip.tsx` |
| **9. Record and look** | architecture.md section 18 ("The next match is a plan": the rules, the diff of section 4; "Defaults": the rules follow the group; the rejected line rewritten), the glossary (rotation rules, Entra, Sai); then the app at 360, 768, 1280 and 1920, with Times' side panel open, walking scenarios A, B, C, D and E on the seed | `docs/architecture.md` |

If one session runs short, steps 1 to 6 and 8 are the feedback itself; step 7 can ship after, with the defaults in force until then (they already change the behaviour: nobody preselected to leave, a draw asks).

Risks worth knowing before the build:

- The wave 11 notes say none of the next-match screens was ever seen in a browser. This build should expect to fix layout it did not write.
- `use-match-up.ts` is 672 lines and serves both the live panel and the record sheets. The record sheets must keep their behaviour ("never guess a lineup", their own unshared state): they pass the default rules with `enters` and `leaves` by hand and ignore `needs`.
- The seed's past sessions and any saved browser data have no `rotation`: they must read as the defaults, with no upgrade step.

## 7. Open questions

1. **Who leaves, by default, when only part of a team leaves?** Recommended: **by hand** (the panel says "faltam 2 do Laranja" and you tap them), because it is what you asked for first and it never surprises anyone; groups that want speed switch to "quem jogou mais partidas" once. Alternative: default to "quem jogou mais partidas", listed before the start and changed with a tap: one tap per match instead of three, but the app proposes names nobody asked for.
2. **Where do the rules live?** Recommended: **on the group, and a day can differ** ("Seguir as regras do grupo" on by default in the pelada's settings; the panel's cog opens it). Alternative: only on the day, copied from the last pelada: simpler to explain, but a rule changed for one odd night leaks into every next one.
3. **When the winner reaches the win limit, who plays next?** Recommended: **the winner leaves, the team that just lost stays and plays the next team in line**: it works with three teams, the most common case, and the champion's exit does not also punish the loser. Alternative: both leave when two teams are waiting (and only the winner when one is): common too, and fairer to the line with four or more teams, at the cost of a rule with two behaviours.
4. **What does a draw do by default?** Recommended: **ask at the time**, with "Sortear" beside the two teams: draws are where groups differ most and argue most, and it also covers penalties. Alternative: default to "sai quem estava há mais tempo", the most common house rule: one tap fewer, but the app decides something on its first use that half the groups do differently.
5. **How much of the personal call-out goes with "Você fica"?** Recommended: **remove only "Se o {team} ganhar, você fica"** and keep the ones that tell a player something to do or wait for ("Você entra na próxima, pelo Verde", "Você é o 2º de fora", "Você descansa a próxima", "Você segue na próxima, pelo Azul"). Alternative: remove the call-out for anyone who is on the pitch (also "Você segue na próxima"), keeping it only for who is outside or coming in.
6. **Does "Reforço" also leave the record of the past, and the feature of asking for one?** Recommended: **no: it leaves the day's flow only** (the panel, the call-out, the board). The match page and a team's "Ao longo do dia" keep the "Reforço" mark for someone who played for a shirt that was not theirs, and "Pedir reforço" (on a match, and in championships) keeps its name: that is a different act, someone called in to help, and people use the word for it. Alternative: rename it there as well for a kick-off exchange (the match page would show the player's own team badge and no word), leaving "Reforço" only for people called through "Pedir reforço".

## 8. The user's answers (2026-12-06)

1. **Who leaves by default**: by hand, as recommended.
2. **Where the rules live**: on the group, and a day can differ, as recommended. It matters that every pelada has settings of its own.
3. **At the win limit**: the winner leaves, the team that just lost stays and plays the next in line, as recommended.
4. **A draw**: the default is that the team that was on longer leaves. "Both leave" is an option too, so the draw rule is configurable. Not "ask at the time" as the default.
5. **The personal call-out**: remove every sentence of it, not only "Você fica".
6. **"Reforço"**: leaves the day's flow only, as recommended. The record of the past and "Pedir reforço" keep the name.

Later (backlog C12.46): a match may be decided by extra time, a penalty shoot-out or a golden goal. When that lands, "decide on penalties" can become one more draw rule; leave room for it in the draw setting, build nothing for it now.
