# How a match is decided beyond normal time

Design, 2026-12-06 (backlog C12.46). Nothing here is built. It is written against the code as it stands (`packages/domain/src/match.ts`, `championship.ts`, `competition.ts`, `stats.ts`, `rotation.ts`, `rotation-rules.ts`, the mock backend, and the screens named in section 3) and is meant to be built from without further questions: step 1 is backlog C12.47, step 2 is C12.48 (section 4). The product owner was not available while it was written: every choice that was theirs to make is listed in section 5 with the alternative in one line.

The product owner's words: "Partidas podem ter penalties, prorrogação, shoot out, golden goal, etc. Isso é mais comum em jogos de campeonatos, mas pode existir em sessões também. É importante ter uma UX incrível para essas coisas também - por exemplo inputar o placar de penalties e tudo mais."

## The design in short

1. **Three new lines in a match's log, none of them play**: `period` (extra time began), `shootout` (a shoot-out began, or its score written down) and `kick` (one kick of it). The `decider` line that exists stays, for "who went through, score unknown" and for lots. Goals gain `extraTime`.
2. **The score is still every goal.** Extra-time goals count in it. A shoot-out never changes it: it is shown apart, "2-2 (4-3 pên.)".
3. **Two different questions, two different readers.** "What was the score's outcome" (`statOutcomeOf`: win, draw, loss) is what statistics read: a game decided in a shoot-out is a draw there. "Who won the game" (`matchResultOf(...).winner`) is what a pelada's "who stays" reads. "Who goes through" is a knockout tie's (`settleTie`), because a two-legged tie is level on aggregate, not on the game.
4. **A rule only prepares the screen** (as the rotation rules do). A stage's rule or a pelada's draw rule says what the screen offers first when the whistle goes on a level score; what the log says happened is what counts.
5. **The match stays live** through extra time and the shoot-out. "Fim de jogo" on a level score that something may settle opens a question instead of ending; nothing ends by itself, a golden goal included.
6. **Every level of logging stays valid**: a shoot-out is its score alone ("Pênaltis 4 x 3"), or kick by kick with optional kicker and keeper, or only who went through. Extra time written down afterwards without saying which goals were in it leaves the regular-time score unknown (`null`).

## 1. The cases

What exists today, checked in the code:

- A goal may be `penalty: true` (scored from the spot, in play) and a `moment` may be `penaltyMissed` (in play). Both are play and stay as they are. Neither is a shoot-out kick.
- `decider` (`match.ts`): "knockout only: who goes through after a draw (penalties). It does not change the score". Written by `recordDecider`, read only by `settleTie` (`championship.ts`), offered by the game sheet's "Empate. Quem avança nos pênaltis?" box and listed by `attention.ts`.
- `TieRule` (`competition.ts`): `legs` 1 or 2, `level` `penalties` or `betterPlaced` (the better seed goes through with no game event). A two-legged tie is settled on aggregate over both legs by `settleTie`; there is no away-goals rule.
- Lots exist only for a table (`RulingBody` `lots`: the order of teams nothing separates). There is none for a knockout tie.
- A pelada's draw: `DrawRule` (`longerLeaves`, `newerLeaves`, `bothOut`, `ask`), an enum left open for this design (`next-match-rules.md` section 8). `rotation.ts` reads `outcomeOf(scoreOf(...))` of the last match.
- No extra time, no golden goal, no shoot-out score, no kicks anywhere.

The cases, and what each is in this design:

| Case | In real life | In the model |
| --- | --- | --- |
| **Extra time** | Two halves or one period after a level game; its goals count in the score | One `period` line. Goals logged while it stands carry `extraTime: true`. Halves are not modelled (no half is, today). The clock counts up from the line's time. |
| **Golden goal** | In extra time, the first goal ends the game. In peladas: "quem fizer, ganha" after a draw | The same `period` line with `goldenGoal: true`. The first goal makes "Fim de jogo" the primary button; it still takes the tap. |
| **Silver goal** | Whoever leads at the break of extra time wins | Not a value of its own: it is extra time that the organizer ends at the break (decision 5). |
| **Penalty shoot-out** | After a level game (and extra time, if any): best of five, alternating, then sudden death one kick each; best of three in peladas; someone kicks first | One `shootout` line (best of how many, who kicks first) and one `kick` line per kick, or the `shootout` line alone with the score. `shootoutState` says who kicks next and when it is decided. |
| **"Shoot-out" (society / fut7)** | A run at goal from distance, one on one with the keeper, instead of a kick from the spot | The same lines with `style: 'running'`. Only the words change: "Shoot-out", "s.o." (decision 8). |
| **Lots** | A coin, or "par ou ímpar", for a tie nothing else settles | Knockout tie: a `decider` line with `by: 'lots'`. A table's places: the `lots` ruling that exists. A pelada: the "Sortear" chip of the next-match panel that exists (a plan, not a result). |
| **The better seed** | "Passa o melhor colocado" | `TieRule.level: 'betterPlaced'` that exists: no line in the log. A shoot-out or decider recorded anyway wins over it (decision 11). |
| **Two-legged tie** | Level on aggregate after the second leg: extra time in the second leg, then penalties | Decided on the second leg only: its `period`, its `shootout`. The second leg may end 1-0 and still need penalties; a level second leg may need nothing. `settleTie` owns this. |
| **Group game that cannot end level** | Common in Brazilian amateur leagues: a draw goes to penalties, the winner takes an extra point | A table stage's `shootout` points (off by default). The game is a draw in the table; the shoot-out's winner and loser take those points instead of the draw's. |
| **A pelada match that ends level** | A quick shoot-out to say who stays | The live screen asks at the whistle on every level score, whatever the day's draw rule (decision 9, changed 2026-12-06): the card says what the rule does when it ends level and offers extra time, golden goal and the shoot-out. The rule only says what comes first: `penalties` and `goldenGoal` their own way, the others ending level. Whoever wins it stays, as a winner does. |

## 2. The model

### 2.1 Events

All in `packages/domain/src/match.ts`, added to the `MatchEvent` union. **None is added to `PlayEvent`, `PlayContent` or `playTypes`**: `effectiveEvents`, `scoreOf`, `tallyPlayers`, `participantsOf`, `timelineOf` and `lastUndoable` therefore never see them, and no existing reader can count a kick as a goal by accident.

```ts
/** A kick from the spot, or a run at goal as society football does it. Only the words differ. */
export const ShootoutStyle = z.enum(['penalty', 'running'])
export type ShootoutStyle = z.infer<typeof ShootoutStyle>

/** `saved`: the keeper stopped it. `missed`: wide, over, the post, or nobody said how. */
export const KickOutcome = z.enum(['scored', 'saved', 'missed'])
export type KickOutcome = z.infer<typeof KickOutcome>

export const minShootoutKicks = 1
export const maxShootoutKicks = 5
/** The most kicks one shoot-out holds: sudden death ends long before. */
export const maxKicks = 60

/** What a kick says, apart from its identity and order. */
const kickContent = {
  type: z.literal('kick'),
  /** The `shootout` line it belongs to. */
  shootoutId: MatchEventId,
  /** The kicker's team. */
  teamId: TeamId,
  /** Its place in the shoot-out, from 1, both teams together. */
  order: z.number().int().min(1).max(maxKicks),
  outcome: KickOutcome,
  takerId: PlayerId.optional(),
  /** Who was in goal against it. */
  keeperId: PlayerId.optional(),
}
export const KickContent = z.object(kickContent)
export type KickContent = z.infer<typeof KickContent>

// New members of MatchEvent:

/*
 * Extra time began. Goals logged while it stands carry `extraTime`.
 * `goldenGoal`: the first goal ends it. `untracked`: written down afterwards
 * without saying which goals were in it, so the regular-time score is unknown.
 */
z.object({
  ...eventBase,
  type: z.literal('period'),
  period: z.literal('extraTime'),
  goldenGoal: z.literal(true).optional(),
  untracked: z.literal(true).optional(),
}),
/*
 * A shoot-out: the latest standing one is the match's. With `score` it is the
 * result as written down, and it has no kicks. Without, its kicks say it.
 */
z.object({
  ...eventBase,
  type: z.literal('shootout'),
  style: ShootoutStyle.optional(),          // absent: 'penalty'
  bestOf: z.number().int().min(minShootoutKicks).max(maxShootoutKicks),
  /** Who kicks first. Absent: not said (the first kick's team). */
  first: TeamId.optional(),
  score: z
    .object({ home: z.number().int().min(0).max(maxKicks), away: z.number().int().min(0).max(maxKicks) })
    .refine((score) => score.home !== score.away, 'A shoot-out has a winner')
    .optional(),
}),
z.object({ ...eventBase, ...kickContent }),
```

Changed members:

- `goalContent` and `ownGoalContent` gain `extraTime: z.literal(true).optional()` ("scored in extra time"). They are in `PlayContent`, so `amendEvent` can set or clear it with no new command.
- `decider` gains `by: z.enum(['penalties', 'lots']).optional()`. **Absent reads as `penalties`**: that is what every stored `decider` means today. Its comment changes from "knockout only" to "who won a level game, when no shoot-out score is known, or by lots".

New exported types beside the existing ones: `PeriodEvent`, `ShootoutEvent`, `KickEvent`, `DeciderEvent`.

### 2.2 One source of truth per fact

| Fact | The truth | Precedence, and what a void does |
| --- | --- | --- |
| Extra time was played | A standing (official, not voided) `period` line; the latest when several | Voided: the match has no extra time, and every goal's `extraTime` flag is ignored (the goals stay, as regular-time goals). |
| Which goals were in extra time | The goal's `extraTime` flag, read only while a `period` stands | `untracked` on the `period` wins: the split is unknown whatever the flags say. |
| Golden goal | `goldenGoal` on the standing `period` | - |
| The shoot-out's score | The latest standing `shootout` line. With `score`: that score, and any `kick` pointing at it is ignored. Without: counted from its standing kicks, **and only once `shootoutState` says they decide it**. Partial kicks never give a score or a winner | A new `shootout` line replaces the earlier one (its kicks stop counting: they point at the old id). Voiding the latest brings the earlier back, with its kicks. |
| Kicks of a shoot-out | Standing `kick` lines whose `shootoutId` is the shoot-out's, by `order`; two standing kicks with one `order`: the later in the log wins | A kick is edited by `amendKick` (a void and a new kick with the same `order`). |
| The decider of a match | Of all standing `shootout` and `decider` lines, **the latest in the log** (`at`, then `seq`, as `inOrder` sorts). One fact, whichever kind | A shoot-out started after a `decider` replaces it even while undecided; voiding it brings the `decider` back. |
| Whether the decider counts | Only while what it settles is level: the game's own score, or for a knockout tie's last leg the aggregate | A goal voided or added later that breaks the level makes the decider count for nothing and disappear from every screen; it comes back if the level does. Nothing is deleted. |

### 2.3 Projections

A new file, `packages/domain/src/decider.ts` (pure, like the rest of the package; exported from `index.ts`). `match.ts` keeps the schemas; this file reads them.

```ts
/** What a standing shoot-out says. */
export type Shootout = {
  eventId: MatchEventId
  style: ShootoutStyle
  bestOf: number
  first: Side | undefined
  /** Its kicks in order, each on its side. Empty for a declared score. */
  kicks: readonly (KickEvent & { side: Side })[]
  /** `undefined` for a declared score. */
  state: ShootoutState | undefined
  /** Declared, or counted once the kicks decide it. `null` while it goes on. */
  score: Score | null
  winner: Side | undefined
}

export type Decider =
  | ({ kind: 'shootout' } & Shootout)
  /** Who won, with no shoot-out score: penalties nobody counted, or lots. */
  | { kind: 'call'; eventId: MatchEventId; by: 'penalties' | 'lots'; winner: Side }

export type ShootoutState = {
  taken: Record<Side, number>
  scored: Record<Side, number>
  winner: Side | undefined
  /** Who kicks next; `undefined` once decided. */
  next: Side | undefined
  /** The round of the next kick, from 1. */
  round: number
  /** Past the first `bestOf` kicks each: one kick each until they differ. */
  suddenDeath: boolean
}

export type MatchResult = {
  /** Every goal, extra time included: `scoreOf`. */
  score: Score
  /** `undefined`: no extra time. `goals`: those scored in it, `null` when untracked. */
  extraTime: { goldenGoal: boolean; goals: Score | null } | undefined
  /** The score when regular time ended. `score` itself without extra time; `null` when untracked. */
  regular: Score | null
  /** The standing decider, only while `level`. */
  decider: Decider | undefined
  /** Who won the game: the score's winner; on a level one, the decider's. `undefined`: nobody (yet). */
  winner: Side | undefined
}

export type MatchPhase = 'regular' | 'extraTime' | 'shootout'

/** The standing extra time, if any. */
export function extraTimeOf(events: readonly MatchEvent[]): PeriodEvent | undefined
/** The latest standing `shootout` or `decider`, whatever the score: for the live screen and the editors. */
export function deciderOf(match: Pick<Match, 'homeTeamId' | 'awayTeamId'>, events: readonly MatchEvent[]): Decider | undefined
/** Pure: who is ahead, who kicks next, whether it is decided. */
export function shootoutState(kicks: readonly { side: Side; scored: boolean }[], bestOf: number, first: Side | undefined): ShootoutState
/**
 * `level`: whether what this game settles is level. Default: its own score is.
 * A knockout tie's last leg passes its aggregate's (`tie.aggregate.home === tie.aggregate.away`).
 */
export function matchResultOf(match: Match, events: readonly MatchEvent[], options?: { level?: boolean }): MatchResult
/** `shootout` when the latest standing decider is a shoot-out; else `extraTime` when one stands; else `regular`. */
export function phaseOf(match: Pick<Match, 'homeTeamId' | 'awayTeamId'>, events: readonly MatchEvent[]): MatchPhase
/** What statistics count a game as. Today the score's outcome: a shoot-out win is a draw (decision 1). */
export function statOutcomeOf(match: Match, events: readonly MatchEvent[]): Outcome
/** Shoot-out kicks per player: never goals. */
export function kickTallies(matches: readonly Match[], eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>): Map<PlayerId, KickTally>
export type KickTally = { scored: number; missed: number; saves: number }
```

`kickTallies` reads only the kicks of each match's standing shoot-out (`deciderOf`, whatever the level): `scored` and `missed` (saved or missed) for `takerId`, `saves` for `keeperId` of a `saved` kick. A declared score has no kicks and credits nobody.

**`shootoutState`, exactly.** Walk the kicks in order, counting `taken` and `scored` per side; after each kick test, and stop at the first kick that decides (later kicks are ignored):

```
h, a = taken.home, taken.away        H, A = scored.home, scored.away
left(side) = max(0, bestOf - taken[side])
if h >= bestOf and a >= bestOf:  decided = (h == a) and (H != A)
else:                            decided = H > A + left(away)  or  A > H + left(home)
```

- `next`: `undefined` once decided; else the side with fewer kicks taken; with equal counts, `first` (or `home` when `first` is not said and no kick was taken; the first kick's side once one was).
- `round` = `taken[next] + 1`. `suddenDeath` = `h >= bestOf && a >= bestOf` and not decided.
- Order is a help, never enforced: kicks out of turn are counted as they are.

Worked sequences, the builder's check (no tests are written). `H`/`A` scored, `h`/`a` not, home first:

| `bestOf` | Kicks in order | After | Result |
| --- | --- | --- | --- |
| 5 | `H A H a H a` | 6 kicks: 3-1, away has 2 left: 3 > 1 + 2 is false | goes on, `next` home, round 4 |
| 5 | `H A H a H a H` | 7 kicks: 4-1, away has 2 left: 4 > 3 | **home wins 4-1**, early |
| 5 | `H A H A h a H A H A` | 10 kicks: 4-4, five each | `suddenDeath`, `next` home, round 6 |
| 5 | the same, then `h` | 11 kicks: taken 6 and 5 | goes on, `next` away |
| 5 | the same, then `h A` | 12 kicks: taken 6 each, 4-5 | **away wins 5-4** |
| 3 | `H a H` | 3 kicks: 2-0, away has 2 left: 2 > 0 + 2 is false | goes on, `next` away, round 2 |
| 3 | `H a H a` | 4 kicks: 2-0, away has 1 left: 2 > 1 | **home wins 2-0**, early |
| 3 | `H A h A H a` | 6 kicks: 2-2, three each | `suddenDeath` |
| 1 | `H a` | one each, 1-0 | **home wins 1-0** |

**`matchResultOf`, exactly.**

1. `score = scoreOf(match, events)`.
2. `extraTime`: from `extraTimeOf`. `goals` is `null` when `untracked`, else the count per side (by `scoringSideOf`) of standing goals and own goals flagged `extraTime`.
3. `regular`: `score` with no extra time; `null` when untracked; else `score` less `extraTime.goals`.
4. `level = options.level ?? score.home === score.away`.
5. `decider = level ? deciderOf(match, events) : undefined`.
6. `winner`: the score's when it is not level (`outcomeOf(score)`); else `decider?.winner`; else `undefined`.

### 2.4 Who reads what

Every call site of `outcomeOf(scoreOf(...))` today, and what it becomes. "Keep" sites change only to call `statOutcomeOf(match, events)`, so decision 1 is overruled by changing that one function.

| Site | Reads | Change |
| --- | --- | --- |
| `stats.ts` `computeRecords` (line 83) | a player's won, drawn, lost | `statOutcomeOf` |
| `stats.ts` `dayLeaders` (362) | the day's wins and draws per player | `statOutcomeOf` |
| `stats.ts` `dayNumbers` (462) | draws and the biggest win | `statOutcomeOf`; also counts `shootouts` (games whose `matchResultOf(...).decider` is a shoot-out) |
| `stats.ts` `dayTable` (648) | the pelada's day table | unchanged: `scoreOf`, a draw's points (decision 3) |
| `group-stats.ts` (552) | draws, biggest win, comeback, unbeaten runs | `statOutcomeOf` |
| `performance.ts` (107) | a player's rating in a match | `statOutcomeOf`; kicks add nothing to a rating |
| `player-history.ts` (165) | a player's result in each game | `statOutcomeOf` |
| `day-line.ts` `streakOf` (302) | wins in a row, for the win limit | **`matchResultOf(...).winner`**: a shoot-out win counts (decision 4) |
| `rotation.ts` (715) | who stays | **`matchResultOf(...).winner ?? 'draw'`** mapped to `Outcome` |
| `apps/web` `day-panel.tsx` (200), `match-row.tsx` (57), `resenha/index.tsx` (218) | won, drawn, lost marks | `statOutcomeOf`; `match-row.tsx` also marks the decider's winner (section 3.6) |

**Statistics.** Extra-time goals are goals everywhere (they are `goal` lines). Shoot-out kicks are never goals, assists, or part of a rating, a scorer list or `dataQualityOf`. They are their own numbers, on the day and on the match page (decision 14):

- `DayPlayerRow` gains `kicksScored`, `kicksMissed`, `kickSaves` (from `kickTallies`); `DayStat` gains the same three names; `dayStats` lists each when someone has one; `statValue` returns them. `DayNumbers` gains `shootouts`.
- `penalties` and `penaltiesMissed` (in play) are unchanged and never mixed with them.

**Championship tables** (`championship.ts`):

- `Result` gains `shootout?: Side`: who won the shoot-out or call of a level game. Set by `ownResult` from `matchResultOf(match, events).winner` when the score it returns is level and there is no W.O.; never for an award or a W.O.
- `tableRules` (`competition.ts`) gains `shootout: z.object({ win: z.number().int().min(0).max(10), loss: z.number().int().min(0).max(10) }).optional()`. Absent: a draw is a draw, and a shoot-out recorded on such a game is shown and worth nothing.
- `tally` takes `rules: Pick<TableStage, 'points' | 'shootout'>` in place of `points`. A level game is still `drawn += 1` and `outcome: 'draw'` in the form. When `rules.shootout` is set and `result.shootout` says who won, that side gets `rules.shootout.win` and the other `rules.shootout.loss` **instead of** `points.draw`; with no decider yet, both get `points.draw` (provisional, and `attention.ts` lists the game).
- `TableRow` gains `shootoutWon: number`. `FormGame` gains `shootout?: 'won' | 'lost'`. `rate` is unchanged (points won out of `points.win` at stake).
- The head-to-head mini-table (`criterionKey`) passes the same rules to `tally`, so it follows. `dayTable` passes only `points`.
- No new tiebreaker.

**Knockout ties** (`settleTie`):

- The aggregate is unchanged: it sums each leg's `ownResult`, which is `scoreOf`, so extra-time goals are in it.
- On a level aggregate, in this order: the last leg's decider (`matchResultOf(last, events, { level: true }).decider`) if it has a `winner`; else `rule.level === 'betterPlaced'`: the home side; else the tie stays open (as today, and `attention.ts` lists it). `deciderOf` in `championship.ts` is deleted in favour of the one in `decider.ts`.
- `KnockoutTie` gains `decided?: { by: 'shootout' | 'penalties' | 'lots' | 'betterPlaced'; score: Score | null }`, set only when the aggregate was level. The last leg's home side is the tie's `home` for one leg and for two (`legsOf`), so a shoot-out's score needs no flip.
- `TieRule` gains `extraTime: z.enum(['full', 'goldenGoal']).optional()` (absent: none). It changes nothing in `settleTie`: extra-time goals are already in the score. It is read by `deciderRuleOf` below.
- A finished deciding leg is over: whatever is level then is settled by the rule. Extra time not played is not waited for.
- One new pure helper, the only place that adds a leg's score to a tie, so no screen flips home and away by itself (the first leg is hosted by the tie's `away`, `legsOf`):

```ts
/**
 * Whether a tie would be level with `score` as the result of its last leg
 * (`score` from that leg's home side, which is the tie's `home`). For one leg:
 * the score itself. For two: the first leg's `ownResult` turned to the tie's
 * sides, plus `score`. `undefined` while the first leg has no result.
 */
export function tieLevelWith(
  tie: KnockoutTie,
  score: Score,
  events: EventsByMatch,
  walkover: WalkoverRule,
): boolean | undefined
```

  The live screen passes the running `scoreOf` of the last leg; the quick result passes the score being typed; a finished game's page and the result note use `tie.aggregate` when it is set and this helper otherwise. `undefined` is treated as not level (nothing is offered).

**Pelada** (`rotation-rules.ts`, `rotation.ts`):

- `DrawRule` becomes `['longerLeaves', 'newerLeaves', 'bothOut', 'ask', 'penalties', 'goldenGoal']`. The default stays `longerLeaves`; `recordRotationRules` stays `ask`.
- In `winnerStays`: a game with a decider is not a draw (line 715 reads `winner`), so the winner stays under every draw rule, and the win limit applies to it. A level game with no decider under `penalties` or `goldenGoal` falls back to `ask` (`if (rules.draw === 'ask' || rules.draw === 'penalties' || rules.draw === 'goldenGoal') return ask`), with no note. `NextNote`'s `draw` rule union is unchanged.
- The day table and every player number count the game as a draw.

**What a rule offers** (`decider.ts`), read by the screens only:

```ts
/** What may settle a level game. It prepares the screen; the log says what happened. */
export type DeciderRule = {
  extraTime: 'full' | 'goldenGoal' | undefined
  /** After a level score, and after extra time when there is one. `none`: the draw stands. */
  then: 'shootout' | 'betterPlaced' | 'none'
}
export const noDecider: DeciderRule = { extraTime: undefined, then: 'none' }

/** A championship game: by its stage, and for a knockout only on a tie's last leg. */
export function stageDeciderRule(stage: Stage, match: Match, tie: Pick<KnockoutTie, 'rule'> | undefined): DeciderRule
/** A pelada's match: by the day's draw rule. */
export function sessionDeciderRule(rules: RotationRules): DeciderRule
/** What the screen offers at the whistle, the first being the main button. Empty: end at once. */
export function levelOptions(rule: DeciderRule, extraTimePlayed: boolean): ('extraTime' | 'goldenGoal' | 'shootout' | 'end')[]
```

- `stageDeciderRule`: league, groups, swiss: `{ extraTime: undefined, then: stage.shootout ? 'shootout' : 'none' }`. Knockout and double elimination: the game's rule is `stage.final` for the final and `stage.tie` otherwise (the caller passes the `KnockoutTie` the game belongs to, and `tie.rule` is it; with no tie it is `noDecider`); when `(match.context.leg ?? 1) < rule.legs` it is `noDecider`; else `{ extraTime: rule.extraTime, then: rule.level === 'penalties' ? 'shootout' : 'betterPlaced' }`.
- `sessionDeciderRule`: `penalties`: `{ undefined, 'shootout' }`; `goldenGoal`: `{ 'goldenGoal', 'none' }`; the rest: `noDecider`.
- `levelOptions`: extra time in the rule and not played: `[rule.extraTime, ...(then === 'shootout' ? ['shootout'] : []), 'end']`. Else `then === 'shootout'`: `['shootout', 'end']`. Else `[]`.
- `sessionLevelOptions(rule, extraTimePlayed)` (added 2026-12-06, decision 9): what a pelada's whistle offers, never empty. Every way is in it (`shootout`, `goldenGoal`, `extraTime`; after extra time only `shootout`); what `levelOptions` would put first stays first, and where it would offer nothing `end` is first. `useMatchEnd` reads it when the screen passes `asksAlways` (`useSessionDeciders` does); a championship game keeps `levelOptions`.
- `resolveNext` gives `ifDraw` (`DrawVerdict`: `leaves` a team, `bothOut`, `rematch`, `asks`) while a match is being played and the rules choose the next one: what ending level would do, for the card to say. It is absent once the plan names the next match by hand.

### 2.5 What is configured where

| Where | Field | Says | Default |
| --- | --- | --- | --- |
| A knockout or double-elimination stage, for its ties and for its final | `TieRule.extraTime?` | extra time, or a golden goal, before `level` is applied | none |
| The same | `TieRule.level` (exists) | penalties, or the better seed | as today |
| A league, groups or swiss stage | `shootout?: { win, loss }` | a level game goes to a shoot-out, and the points of each | absent |
| A group, and a day when it differs | `RotationRules.draw` | `penalties` or `goldenGoal` among the draw rules | `longerLeaves` (unchanged) |
| One match | nothing stored as a setting | The stage's or the day's rule decides what the screen offers first; the organizer may pick any option, and the log says what was played. Best of how many, who kicks first and penalty or running are chosen when the shoot-out starts and stored on its line | best of 5 in a championship, 3 in a pelada; penalty, or the style of the championship's latest shoot-out |

No setting for the length of extra time, for the number of kicks or for the shoot-out's style (decisions 6, 7, 8).

### 2.6 Contract

In `packages/domain/src/contract.ts`. Command inputs never carry the actor; ids come from the caller. After the change run `pnpm --filter @repo/api-client generate`.

| Command | Input | Touches | Notes |
| --- | --- | --- | --- |
| `recordPeriod` (new) | `{ ...eventStamp, goldenGoal?: true, untracked?: true }` | `matchEvents` | extra time began |
| `recordShootout` (new) | `{ ...eventStamp, style?: ShootoutStyle, bestOf, first?: TeamId, score?: { home, away }, kicks?: { eventId, teamId, outcome, takerId?, keeperId? }[] (max 60) }`, refined: not both `score` and `kicks` | `matchEvents`, `matches`, `competitions`, `competitionLog` (as `recordDecider`) | neither: a shoot-out starts, live. `score`: written down afterwards. `kicks`: all of them at once, in order (`order` is the index plus 1; `seq` is the stamp's plus index plus 1) |
| `recordKick` (new) | `{ ...eventStamp, ...KickContent without type }` | the same four | one kick, live |
| `amendKick` (new) | `{ ...eventStamp (the void), targetId, replacementId, content: KickContent without type, shootoutId and order }` | the same four | mirrors `amendEvent`: the replacement keeps the target's `shootoutId` and `order` |
| `recordDecider` | gains `by: z.enum(['penalties', 'lots']).optional()` | unchanged | any match, not only a knockout's |
| `recordGoal`, `recordOwnGoal` | gain `extraTime: z.literal(true).optional()` | unchanged | |
| `recordMatch` | `goals[]` gain `extraTime?: true`; the input gains `period?: { eventId, goldenGoal?: true, untracked?: true }`, `shootout?: { eventId, style?, bestOf, first?, score?, kicks? }` (as `recordShootout`) and `decider?: { eventId, teamId, by? }`, refined: not both `shootout` and `decider` | unchanged | one all-or-nothing write of a pelada match written down afterwards |
| `voidEvent` | unchanged | unchanged | the mock's allow-list grows (below) |
| `setGroupDefaults`, `setSessionRules`, `changeStages`, `createCompetition` | unchanged: they take `RotationRules` and `Stage`, which grew | | |
| `finishMatch`, `reopenMatch`, `startMatch` | unchanged | | |

### 2.7 Mock handlers (`packages/mocks/src/backend.ts`)

- `recordPeriod`: `eventBase`; refuse `conflict` when a `period` already stands; put the line.
- `recordShootout`: `eventBase`; `first`, when given, is one of the two teams (`inMatch`); every kick's `teamId` is too and every kick `eventId` is new and unique; with `kicks`, `shootoutState` over them must be decided, else refuse `invalid` ("These kicks do not decide it"). Everything is checked before the first write. Put the `shootout` line, then each kick.
- `recordKick`: `eventBase`; the target `shootoutId` is this match's latest standing `shootout` line and has no `score`, else `conflict`; `inMatch(teamId)`; refuse `conflict` when the shoot-out is already decided, or when a standing kick has that `order`.
- `amendKick`: as `amendEvent`: the target is a standing `kick` of this match not yet replaced; put a `void` and the new kick with the target's `shootoutId` and `order`.
- `recordDecider`: stores `by` when given.
- `recordGoal`, `recordOwnGoal`: store `extraTime` when given (as `penalty` is).
- `recordMatch`: goals keep `extraTime`; after the goals, in this order and with the next `seq` each: the `period` line, the `shootout` line and its kicks, or the `decider` line. The same checks as `recordShootout`, before the first write.
- `voidEvent`: `voidable` (line 2771) also accepts `period`, `shootout` and `kick`.
- The championship's history: add `recordShootout`, `recordKick` and `amendKick` to `historied` (near line 4468) and to the `finishMatch` / `recordDecider` case of the switch (near line 4562), each writing a `result` line **only when the match's shoot-out is decided after the write** (a kick that does not decide leaves no line; compute `deciderOf` over the match's events after the put).
- **What moves the bracket needs no registration.** `run` (near line 4680) calls `settleCompetition` after every command for each championship found by `competitionsTouched`, which reads `matchId` from the command's input. Every new command carries `matchId`, so a shoot-out entered on a finished game creates the next round's game and keeps the championship's status in step by itself. Do not add a list for it.
- `finishMatch` is unchanged: a level game still finishes.
- `competition-log.ts`: no new kind. The comment on `voided` adds "a shoot-out".
- Seed (`packages/mocks/src/seed.ts`, or `macacos/seed.ts` where the championship lives): one finished knockout game level at 2-2 decided 4-3 kick by kick with kickers named; one finished pelada match level with a declared shoot-out 3-2; one championship game won in extra time (a `period` and one goal flagged). They are what step 2 is looked at with.

### 2.8 Data layer (`apps/web/src/lib/data`)

Every write goes through `send` or `sendOptimistic`. Live lines are optimistic like goals (the pattern is `takeOut` in `match-log.ts`: `sendOptimistic(name, input, () => collections().matchEvents.utils.writeInsert(event))`) and do not refetch on success; what is written down afterwards is confirmed first. None records a way back: the way back is the board's own button (section 3.3).

| Wrapper | File | Sends | How |
| --- | --- | --- | --- |
| `startExtraTime({ matchId, goldenGoal? })` | `match-log.ts` | `recordPeriod` | optimistic |
| `startShootout({ matchId, bestOf, style, firstTeamId })` resolves to the line's id | `match-log.ts` | `recordShootout` | optimistic |
| `recordKick({ matchId, shootoutId, teamId, order, outcome, takerId?, keeperId? })` resolves to the kick's id | `match-log.ts` | `recordKick` | optimistic |
| `amendKick({ kick, content })` | `match-log.ts` | `amendKick` | optimistic; keeps `replacedBy` in step as `replaceLine` does |
| `undoLastKick({ matchId })` | `match-log.ts` | `voidEvent` on the shoot-out's last standing kick | optimistic, no toast |
| `cancelDecider({ matchId })` | `match-log.ts` | `voidEvent` on the match's standing `shootout`, `decider` or `period` line (the caller says which id) | optimistic |
| `saveDecider({ matchId, ...DeciderInput })` | `commands.ts` | `recordPeriod` (when `period` is given and none stands), then `recordShootout` or `recordDecider` | confirmed (`send`), one after the other, stopping at the first refusal |
| `recordGoal`, `recordOwnGoal` | `match-log.ts` | gain `extraTime?: boolean`; **when not passed, they set it by themselves when `phaseOf` is `extraTime`** | optimistic, as today |
| `recordMatch` | `commands.ts` | passes `period`, `shootout`, `decider` and the goals' `extraTime` through | confirmed, as today |
| `recordResult` | `competition-commands.ts` | gains `...DeciderInput` and `extraGoals?: Score` (that many of each side's goals are sent with `extraTime: true`, the last ones): after the goals, `recordPeriod`; then `recordShootout` or `recordDecider`; **then** `finishMatch` (the decider before the end, so the bracket moves once) | confirmed, as today |
| `recordDecider` | `commands.ts` | gains `by` | confirmed, as today |

`DeciderInput` is declared in `commands.ts` and is command-shaped, so the data layer never knows a screen's draft (the draft and its mapping to this are step 2's, in `deciders/decider-draft.ts`). The wrappers generate the event ids (`stamp`, `newId`), as the others do:

```ts
/** What settles a game, as the commands take it. At most one of `shootout` and `decider`. */
export type DeciderInput = {
  period?: { goldenGoal?: true; untracked?: true }
  shootout?: {
    style?: ShootoutStyle
    bestOf: number
    first?: TeamId
    score?: Score
    kicks?: { teamId: TeamId; outcome: KickOutcome; takerId?: PlayerId; keeperId?: PlayerId }[]
  }
  decider?: { teamId: TeamId; by?: 'penalties' | 'lots' }
}
```

`recordMatch`'s wrapper takes the same three parts beside its goals.

Reads: no new resource and no new read hook. `matchResultOf` is called by the screens over the events they already read (`useReady` is already called by those hooks).

## 3. The UX

Designed for 360 wide first. Every new piece lays out by its container (`@container`), not the viewport, so a side panel gets the phone layout. Explanations sit behind a "?" (`FieldHelp`, or the `help` prop of a field): nothing explanatory is always visible, except the count of what is owed ("Vez do Verde, 3ª cobrança") which the organizer must read to act. Words are in section 3.8.

The shoot-out and the result notes are **scoreboard**: the celebration register (stage surface, volt, teletext and stencil type) is right for the live board and `/placar`. The after-the-fact fields and every settings field stay in the base register.

All new components live in `apps/web/src/routes/app/-shared/match/deciders/` so the pelada's Dia do jogo and the championship's live screen (being rebuilt to work like it) share them. Nothing is anchored on `game-sheet.tsx` internals.

### 3.1 The whistle on a level score: `LevelPanel`

`useMatchEnd({ match, events, rule, level })` (new, `deciders/use-match-end.ts`) is what an end button calls instead of `finishMatch`:

- `options = level ? levelOptions(rule, extraTimeOf(events) !== undefined) : []`.
- Empty: `finishMatch` at once, as today.
- Else it opens the panel (local state; nothing is written by opening it).

`rule` is `sessionDeciderRule(rotationRulesOf(session, group))` in a pelada and `stageDeciderRule(stage, match, tie)` in a championship. `level` is the game's own score being level in a pelada and in a table stage, and in a knockout `tieLevelWith(tie, scoreOf(match, events), events, stage.walkover) === true` (section 2.4; `tie.aggregate` is `undefined` until the leg has a result, so the screen never sums legs itself).

The panel replaces the two goal buttons and the action row of the live screen (same place, thumb zone), under the scoreboard, which stays:

```
+--------------------------------------+
|  AO VIVO                  Partida 3  |
|               12:00                  |
|  (A) Azul      2-2       Verde (V)   |
+--------------------------------------+
|  Empate. E agora?               [?]  |
| +----------------------------------+ |
| |          PRORROGAÇÃO             | |   the rule's first option: size "court", primary
| +----------------------------------+ |
| [   Pênaltis   ] [ Gol de ouro ]     |   the rest that the rule allows, secondary, 2 columns
| [        Terminar empatado         ] |   'end': ghost, full width
| [ Voltar ao jogo ]                   |   closes the panel: nothing was written
+--------------------------------------+
```

- **Prorrogação / Gol de ouro**: `startExtraTime`. The match stays live. The scoreboard's label reads "PRORROGAÇÃO" (or "GOL DE OURO") in place of "AO VIVO", the clock counts up from the `period` line's `at` (`useMatchClock(period.at, null)`: time played, no horn), goals are flagged by the data layer. The goal buttons and the action row come back. "Fim de jogo" ends it; on a level score it opens the panel again, now without extra time.
- **Golden goal**: after the first goal logged while a `goldenGoal` period stands, the notice line reads "Gol de ouro!" and "Fim de jogo" becomes the primary colour and pulses. It is still one tap, so a goal tapped by mistake is undone with "Desfazer" first.
- **Pênaltis**: opens the set-up of 3.2 in the same place.
- **Terminar empatado**: `finishMatch`. In a knockout with `then: 'betterPlaced'` the button reads "Terminar: passa o {team}" instead.
- **"?"**: what each option means and that the rule comes from the stage (or the day's "Empate" rule), with a link to it for who may change it.
- Any option the rule does not list is behind "Outra forma" (a ghost button that lists the missing ones of extra time, golden goal, penalties): the stage's rule prepares, the organizer decides.

In a pelada "Fim de jogo" on a level score always opens this panel (changed 2026-12-06, decision 9). Under the title one line says what ending level does by the day's rules, from the resolver's `ifDraw` ("Se terminar empatado, sai o Azul pela regra do dia", both leave, the same teams play again, or who stays is chosen afterwards). Under `penalties` or `goldenGoal` that way is the main button and the others are beside it; under the other draw rules "Terminar empatado" is the main button and "Pênaltis", "Gol de ouro" and "Prorrogação" are three buttons under it, none behind "Outra forma". After extra time only the shoot-out and ending level are left.

The result card between matches (`campo/-index/last-match.tsx`, `last-result`) is one line (both badges, the score, the note under it) and, while the day is live, is itself "Voltar ao jogo": back in the match, "Fim de jogo" asks again, so a level match ended by mistake is settled any way from there. A level match that cannot be reopened (written down afterwards) with no decider shows **"Decidir nos pênaltis"** beside its result, which opens the shoot-out of 3.2 in a `Sheet` (bottom sheet on a phone, a sidebar from the right from tablet up) over the finished match. "Preparar próxima partida" needs nothing new: until a decider exists the draw is handled by the day's rule as today, and once the shoot-out is decided the resolver sees a winner.

Wide (the live column from `@2xl`): the options sit in one row of equal buttons under the scoreboard, "Terminar empatado" and "Voltar ao jogo" in a second row.

### 3.2 The shoot-out: `ShootoutBoard`

**Set-up** (local state, one screen, written by its last tap):

```
+--------------------------------------+
|  Pênaltis                       [?]  |
|  Melhor de   [ 3 ] [ 5 ]             |   Segmented; 5 in a championship, 3 in a pelada
|  [ Pênaltis | Shoot-out ]            |   Segmented; only when the game format is society
|  Quem bate primeiro?                 |
|  [   (A) AZUL   ] [   (V) VERDE   ]  |   court-size buttons in each team's paint
|  [ Voltar ]                          |
+--------------------------------------+
```

Tapping a team is `startShootout`. The style's default is the style of the latest standing shoot-out among the championship's games, else penalty. The game format is `competition.format`, or the group's for a pelada.

**The board**, 360 wide:

```
+--------------------------------------+
|  PÊNALTIS  melhor de 5      [?] [..] |   teletext, volt; [..] = menu
|     (A) AZUL   3 x 2   VERDE (V)     |   display type; the game's score small under it
|             2-2 no jogo              |
+------------------+-------------------+
|  AZUL            |  VERDE            |
|  gol: (a) Beto v |  gol: (a) Raul v  |   the keeper facing this column's kicks; tap to change
|  1 (a) Rafa   G  |  1 (a) Léo    G   |
|  2 (a) Caio   X  |  2  -         G   |   G scored, X missed, D saved; no name: a dash
|  3 (a) Igor   G  |  3  .             |   the next kick's cell is ringed in volt
|  4  .            |  4  .             |
|  5  .            |  5  .             |
+------------------+-------------------+
|  Vez do VERDE  3ª cobrança           |
| +---------------+ +----------------+ |
| |      GOL      | |     PERDEU     | |   min-h-24, the kicker's team paint on GOL
| +---------------+ +----------------+ |
|  Quem bateu?   (a)Beto (a)Fabi (a).. |   optional; chips scroll sideways; who has not kicked first
|  [ Defendeu o goleiro ]              |   only after PERDEU: turns the kick into "saved"
|  [ Desfazer última ]                 |
+--------------------------------------+
```

- **One tap per kick.** GOL or PERDEU writes the kick (`recordKick`) for the side whose turn it is, with `keeperId` from that column's keeper line when one is set. The next side's turn follows by itself (`shootoutState.next`).
- **Kicker and keeper are optional, after the fact.** After a kick, "Quem bateu?" lists the kicking side's people (`sideNow(...)`'s squad, those who have not kicked yet first, avatar `sm` and first name); a tap is `amendKick`. Ignoring it and tapping the next GOL or PERDEU is fine. After PERDEU, "Defendeu o goleiro" turns the outcome into `saved` (`amendKick`).
- **The keeper line** at each column's head is prefilled from the opposing side's goal slot (`sideNow(match, events, other).lineup.slots[0]`) when there is a lineup, else "Goleiro: -". A tap lists that side's squad; the choice is local and stamps the kicks that follow (decision 16).
- **Out of turn**: tapping a column's header makes it that side's kick for the next tap ("Vez do AZUL", with a small "fora da ordem" mark). Reality is messier than the rule; the count never enforces order.
- **Editing a kick**: a tap on a row opens `KickSheet` (bottom sheet, sidebar from tablet up): outcome (Gol, Defendido, Perdeu as a `Segmented`), kicker, keeper, and "Remover cobrança" in its footer (`voidEvent`).
- **Sudden death**: past the first `bestOf` rows the header gains the badge "Alternadas" and rows are added as kicks are taken.
- **Who must still kick**: once every kick of a side has a kicker, a line under its column lists who has not kicked ("Faltam bater: Juca, Lipe"), and "Todos bateram: a ordem recomeça" when everyone has.
- **Decided**: the two big buttons are replaced by one banner in the stage register, "AZUL VENCEU NOS PÊNALTIS 4-3", and one primary button: "Fim de jogo" (`finishMatch`) while the match is live, "Fechar" in the sheet over a finished match. A haptic buzz as on a goal (`buzz`). "Desfazer última" stays, for a last kick tapped wrong.
- **"Desfazer última"** is `undoLastKick`: a button of the board, no toast, no history (architecture.md section 19, the live board's own way back).
- **Menu `[..]`**: "Recomeçar os pênaltis" (asks first when a kick exists, then `startShootout` again through the set-up: the new line replaces the old), "Só lançar o placar" (opens the fields of 3.4), "Voltar ao jogo" (asks first when a kick exists, then `cancelDecider` on the shoot-out line: play resumes).
- **Screen readers**: the score line is `role="status"`, `aria-live="polite"` ("Pênaltis: Azul 3, Verde 2. Vez do Verde, terceira cobrança"); each row is a button whose name holds what it shows ("Azul, primeira cobrança, Rafa, gol"); the outcome is never colour alone (a letter and an icon).
- **Read-only** (players, and anyone without the board): the same header and columns, no buttons.

Wide (from `@2xl` of its own width): three columns, home's kicks, the centre (score, turn, the two buttons, kicker chips as a wrapping grid, "Desfazer última"), away's kicks; rows 44px, never less. On Dia do jogo at 1280 and 1920 the board takes the live scoreboard's column and the day's other columns stay.

The board has two write modes behind one set of props (`kicks`, `state`, `onKick`, `onAmend`, `onRemove`, `onUndo`), so the component is the same:

| Mode | Hook | Writes |
| --- | --- | --- |
| live | `useShootout(match, events)` | each tap, through the data layer; a new kick's `order` is the highest standing `order` of the shoot-out plus 1 |
| draft | `useShootoutDraft(bestOf, first)` | nothing: a local list, saved whole by the fields of 3.4 |

### 3.3 Ways back

No undo and redo history (it was removed). In sight instead:

| To put right | The way back |
| --- | --- |
| A kick tapped wrong | "Desfazer última", or the row's sheet |
| A shoot-out started by mistake | the board's menu: "Voltar ao jogo" |
| Extra time started by mistake | the scoreboard's label "PRORROGAÇÃO" is a button: "Cancelar prorrogação" (asks first when a goal is flagged; `cancelDecider` on the period) |
| A game ended by mistake | "Voltar ao jogo" under the result (`reopenMatch`, a pelada's, exists). A reopened match with a standing shoot-out opens on the board, decided, with its menu |
| A shoot-out's score written wrong afterwards | the fields of 3.4 again: a new line replaces the old |

### 3.4 After the fact: `DeciderFields`

One block, used under the score in both quick sheets: the pelada's score sheet (`recording/score-entry.tsx`, inside `record-match-sheet.tsx`'s `Form`) and the championship's quick result (`game-sheet.tsx` today; the championship's own entry when it is rebuilt). It is also the body of "Desempate" on a finished game's page, replacing the game sheet's "Empate. Quem avança nos pênaltis?" box.

It holds a draft and writes nothing by itself; the sheet's save sends it (`recordMatch`, `recordResult`, or `saveDecider` on a finished game):

```ts
export type DeciderDraft = {
  extraTime: 'none' | 'full' | 'goldenGoal'
  /** Goals scored in extra time. `null`: not said (the period is stored `untracked`). */
  extraGoals: Score | null
  style: ShootoutStyle
  settle:
    | { kind: 'none' }
    | { kind: 'score'; home: number; away: number }
    | { kind: 'kicks'; bestOf: number; first: Side; kicks: { side: Side; outcome: KickOutcome; takerId?: PlayerId; keeperId?: PlayerId }[] }
    | { kind: 'winner'; side: Side; by: 'penalties' | 'lots' }
}
```

Collapsed it is one chip under the score, "Prorrogação ou pênaltis". It opens by itself when the score entered is level (for a tie's last leg: when the aggregate with it is level) and the rule's `then` is `shootout`, or the rule has extra time.

```
+--------------------------------------+
|   (A) Azul   [-] 2  x  2 [+]  Verde  |   the sheet's score, as today
+--------------------------------------+
|  Prorrogação   [ Não | Sim | Ouro ]  |   Segmented; "Ouro" = gol de ouro
|  Gols na prorrogação  [-] - x - [+]  |   only with extra time; starts unsaid ("-")
|  Pênaltis             [-] 4 x 3 [+]  |   only on a level score; 0 x 0 = none
|  Detalhar cobranças >                |   opens the board in draft mode, in place
|  Sem placar: só quem passou >        |   two team chips, and [ Pênaltis | Sorteio ]
+--------------------------------------+
```

- **"Pênaltis 4 x 3" is the whole entry** for most people: two `Stepper`s (the `ScoreSides` look, smaller). The label reads "Shoot-out" when the style is running (a small `Segmented` beside it, only for society).
- The save button is disabled, with the reason as its label, while the two numbers are equal and not both zero: "Pênaltis não terminam empatados".
- **Gols na prorrogação**: untouched, the period is saved `untracked` and the regular-time score is unknown. Touched, the client flags that many goals of each side as `extraTime`: the goals with no author first, then the named goals entered last. Each side's number cannot exceed its score. **This line exists only where the goals are being created** (the two quick sheets). On a finished game ("Desempate"), it is not shown: the goals already exist, the period is saved without `untracked`, and which goals were in extra time is said on each goal, with the "Na prorrogação" switch of the goal form (3.6).
- "Level", for showing the "Pênaltis" line and for opening by itself: the score typed is level, or for a tie's last leg `tieLevelWith(tie, typed, events, stage.walkover) === true`, shown with a muted line above it, "Agregado 2-2" (`deciderFields.aggregate`).
- **Detalhar cobranças** replaces the two steppers by `ShootoutBoard` in draft mode (set-up first: best of, who kicks first); the line above it shows the score the kicks add up to. The save is disabled until `shootoutState` says it is decided ("Faltam cobranças").
- **Sem placar: só quem passou** is the `decider` line: who, and penalties or lots.
- On a level score with nothing entered, the draw stands: saving is allowed. In a championship the game then waits for its decider where the rule asks for one, and `attention.ts` lists it, as today.

### 3.5 How a result reads: one note, used everywhere

One helper says what was beyond the score, so no screen words it by itself: `apps/web/src/lib/match-result.tsx` (in `src/lib` because `lib/competition` uses it too).

```ts
/** The parts after the score, in order, as text. Empty when the score says it all. */
export function useResultNote(): (result: MatchResult, names: Record<Side, string>, tie?: KnockoutTie) => string[]
/** "(pror., 4-3 pên.)", or nothing. */
export function ResultNote(props: { result: MatchResult; names: Record<Side, string>; tie?: KnockoutTie; className?: string }): ReactNode
```

The parts, joined by the comma and wrapped in the parentheses of `@/lib/punctuation` (add `comma` and a `parens(text)` helper there if missing):

| When | Part (pt-BR) | Example with the score |
| --- | --- | --- |
| The tie has two legs and this is its last leg, settled | "agr. {home}-{away}" from this game's home side | 1-0 (agr. 2-2, 4-3 pên.) |
| Extra time, not a golden goal | "pror." | 3-2 (pror.) |
| Golden goal and the score is not level | "gol de ouro" | 1-0 (gol de ouro) |
| A shoot-out with a score | "{home}-{away} pên." (running: "{home}-{away} s.o.") | 2-2 (4-3 pên.) |
| A shoot-out going on | "pên. {home}-{away}" with the count so far | 2-2 (pên. 2-1) |
| A call, penalties | "{team} nos pênaltis" | 2-2 (Azul nos pênaltis) |
| A call, lots | "{team} no sorteio" | 2-2 (Azul no sorteio) |
| The better seed (from `tie.decided`) | "{team} pela campanha" | 1-1 (Azul pela campanha) |

The big score never changes: it is `scoreText(result.score)`. An unknown score stays a dash. The shoot-out's numbers are never added to it.

### 3.6 Every place a score is shown

One row per place (the call sites of `scoreText` and of a bare `scoreOf` today). "Note" means `ResultNote` under or beside the score, small and muted (`text-xs text-text-muted`), wrapping onto its own line at 360.

| Place | File | What it shows |
| --- | --- | --- |
| Match page, pelada and championship | `-shared/match/scoreboard.tsx` (`Scoreboard`), used by `pelada/$sessionId/partidas/$matchId/index.tsx` and `campeonatos/$competitionId/jogos/$matchId/index.tsx` | Note under the score. Under the two sides, a new block `ShootoutSummary` when the result has a shoot-out with kicks: two columns of marks with kicker names (the board, read-only, no buttons); with a declared score, one line "Pênaltis: Azul 4 x 3 Verde". With extra time and `regular` known: a line "Tempo normal: 2-2". `Scoreboard` computes `matchResultOf` itself and takes an optional `tie` prop (the championship page passes it for `level` and the aggregate). |
| Match page, the lines | `-shared/match/timeline.tsx` | A divider "Prorrogação" before the extra-time goals: `timelineOf` sorts regular-time lines first, then the flagged ones, each group by minute as today. The kicks are not lines of the timeline: `ShootoutSummary` is rendered after it. |
| Match page, numbers | `-shared/match/match-numbers.tsx` | Two rows when there are kicks: "Cobranças convertidas" and "Defesas nos pênaltis", per side. |
| Goal form | `-shared/match/event-sheet.tsx` | A `Switch` "Na prorrogação" on a goal and an own goal, only when the match has a standing `period`. |
| Live board | `pelada/$sessionId/campo/-index/live-match.tsx` (and the championship's live screen) | 3.1 and 3.2. The thin bar that follows the scroll shows the score and, in a shoot-out, "pên. 3-2" in place of the clock. |
| Result between matches | `campo/-index/play-step.tsx` (`last-result`) | "Fim: Azul 2 x 2 Verde" plus the note as a second line: "Azul venceu nos pênaltis por 4-3"; and "Decidir nos pênaltis" (3.1). |
| The day's matches | `campo/-index/day-matches.tsx`, `-shared/match-row.tsx`, `times/$teamId/-index/team-matches.tsx` | Per side, the goals as today and, when a shoot-out has a score, its number small in parentheses after them: "Azul 2 (4)" / "Verde 2 (3)". The winner's mark (`resultOf` in `match-row.tsx`) follows `matchResultOf(...).winner`, so a shoot-out's winner is marked won while the stats still count a draw. A call with no score: the note under the two lines. |
| The day strip | `-shared/next-match/day-strip.tsx`, fed by `day-cards.tsx` (442) and `team-editor/day-board.tsx` (269) | `now` gains `note?: string`: "2 x 2" then "pên. 3-2" or "pror." in the muted size. |
| Scoreboard `/placar` | `pelada/$sessionId/placar/index.tsx` | Extra time: the header reads "PRORROGAÇÃO", the clock counts up. Shoot-out: the clock is replaced by "PÊNALTIS" in teletext and, under the game's score (which stays the big number), a second line in display type one size down, "4 x 3", with a row of marks per side (filled for a goal, hollow for a miss, the next one pulsing). Finished: the note under the score. The "Próxima" line is unchanged. |
| Championship lists | `lib/competition/fixture-row.tsx`, `campeonatos/$competitionId/times/$teamId/-index/team-games.tsx`, `-index/numbers-card.tsx` | Note under the score. `fixture-row.tsx` takes the note's parts from its caller, which has the tie. |
| Bracket | `lib/competition/bracket-view.tsx` | `TeamLine` gains `penalties?: number`: the aggregate, then the shoot-out's number small in parentheses, "2 (4)". The winner mark is unchanged (it reads `tie.winner`). `LegScores` adds the last part: "Pên. 4-3", "Sorteio" or "Melhor campanha" from `tie.decided`; a leg won in extra time reads "Volta 2-1 (pror.)". |
| Standings | `lib/competition/standings-table.tsx`, `standings-columns.ts` | When the stage has `shootout` points: one more column, "VP" (wins on penalties, `shootoutWon`), after the draws, with its explanation in the header's tooltip and the points rule behind the table's "?". The form dots are unchanged; a draw won on penalties gets the tooltip "Empate, venceu nos pênaltis". |
| Game sheet | `campeonatos/$competitionId/-shared/game-sheet.tsx` | Note under the score; the old decider box is replaced by `DeciderFields` under a "Desempate" heading, shown on a finished level game (or level aggregate) with no decider, and as "Editar desempate" once there is one. |
| What needs attention | `campeonatos/$competitionId/-shared/attention.ts` | `deciders` also lists finished level games of table stages with `shootout` points and no decider. The message is unchanged. |
| The day in numbers | `pelada/$sessionId/-shared/day-summary.tsx` | Three more stats a day can be ranked by (kicks scored, kicks missed, keeper's saves) and one number, "Decididas nos pênaltis". They need the entries in `captionOf` and the stat's row text. |
| Share text and image | `pelada/$sessionId/-shared/session-share-sheet.tsx` (lines 164 and 245) | The `score` value passed to `share.text.match.row` becomes the score and the note: "Azul 2-2 (4-3 pên.) Verde". |
| Histories and other lists | `-shared/stats/match-history.tsx`, `-shared/stats/day-panel.tsx`, `grupo/$groupId/-index/pulse-section.tsx`, `resenha/index.tsx`, both `media-scope.ts` | Note after the score where a score is shown as text; nothing else. |

### 3.7 Settings

- **Stage builder** (`campeonatos/-shared/stage-builder.tsx`): `TieRuleFields` gains a `Combobox` "Prorrogação" (Sem prorrogação, Prorrogação, Gol de ouro) between the legs and "Empate no agregado"; the grid becomes `grid-cols-1 sm:grid-cols-3`. The settings of a table stage gain a `Switch` "Empate vai para os pênaltis" and, when on, two `Stepper`s "Pontos de quem vence" (2) and "Pontos de quem perde" (1) in one row; the explanation is the switch's `help`. Wherever a stage's rules are read back (`regras/index.tsx`, `format-preview.tsx`, `format-card.tsx` if they word the tie rule), the same words are added.
- **Rotation rules** (`-shared/rotation-rules-fields.tsx`): the "Empate" `Select` lists `DrawRule.options`, so the two new values appear by themselves once they have messages; `rotation.draw.help` gains their sentence.
- Nothing per match (2.5).

### 3.8 Words

pt-BR, in `@repo/i18n`. A new area file, `packages/i18n/src/messages/pt-BR/deciders.ts`, exporting exactly one object `deciders` and registered in `pt-BR/index.ts` (the areas plugin, `apps/web/vite/messages-by-area.ts`, requires one export per file and unique ids). Ids are named as literals in the code.

The glossary (architecture.md section 13) gains: extra time (prorrogação), golden goal (gol de ouro), shoot-out (disputa de pênaltis; "shoot-out" for the running kind), kick (cobrança), decider (desempate).

| Id | Text |
| --- | --- |
| `decider.level.title` | Empate. E agora? |
| `decider.level.help` | O que aparece primeiro vem da regra da fase (ou da regra de empate da pelada). Você pode escolher outra forma: o que vale é o que aconteceu em campo. Prorrogação: o jogo continua e os gols contam no placar. Gol de ouro: quem marcar primeiro vence. Pênaltis: o placar do jogo não muda, as cobranças aparecem à parte. |
| `decider.option.extraTime` | Prorrogação |
| `decider.option.goldenGoal` | Gol de ouro |
| `decider.option.shootout` | {style, select, running {Shoot-out} other {Pênaltis}} |
| `decider.option.end` | Terminar empatado |
| `decider.option.endBetter` | Terminar: passa o {team} |
| `decider.option.other` | Outra forma |
| `decider.back` | Voltar ao jogo |
| `decider.phase.extraTime` | Prorrogação |
| `decider.phase.goldenGoal` | Gol de ouro |
| `decider.phase.shootout` | {style, select, running {Shoot-out} other {Pênaltis}} |
| `decider.extraTime.cancel` | Cancelar prorrogação |
| `decider.extraTime.cancel.ask` | Cancelar a prorrogação? Os gols marcados nela continuam no placar. |
| `decider.golden.scored` | Gol de ouro! |
| `shootout.setup.bestOf` | Melhor de |
| `shootout.setup.style` | Como é a cobrança |
| `shootout.setup.first` | Quem bate primeiro? |
| `shootout.setup.help` | Melhor de 5: cinco cobranças para cada lado e, se continuar empatado, alternadas até alguém errar. Shoot-out é a cobrança com a bola rolando, comum no society: muda só o nome. |
| `shootout.bestOf` | melhor de {count} |
| `shootout.inGame` | {score} no jogo |
| `shootout.turn` | Vez do {team} |
| `shootout.turn.round` | {round}ª cobrança |
| `shootout.turn.outOfOrder` | fora da ordem |
| `shootout.suddenDeath` | Alternadas |
| `shootout.kick.scored` | Gol |
| `shootout.kick.missed` | Perdeu |
| `shootout.kick.saved` | Defendeu o goleiro |
| `shootout.outcome` | {outcome, select, scored {Gol} saved {Defendido} other {Perdeu}} |
| `shootout.taker` | Quem bateu? |
| `shootout.keeper` | Goleiro: {name} |
| `shootout.keeper.none` | Goleiro: não informado |
| `shootout.keeper.pick` | Quem está no gol? |
| `shootout.undo` | Desfazer última |
| `shootout.left` | Faltam bater: {names} |
| `shootout.left.all` | Todos bateram: a ordem recomeça |
| `shootout.won` | {team} venceu {style, select, running {no shoot-out} other {nos pênaltis}} por {score} |
| `shootout.end` | Fim de jogo |
| `shootout.close` | Fechar |
| `shootout.menu` | Mais opções dos pênaltis |
| `shootout.restart` | Recomeçar os pênaltis |
| `shootout.restart.ask` | Recomeçar? As cobranças lançadas deixam de valer. |
| `shootout.scoreOnly` | Só lançar o placar |
| `shootout.cancel.ask` | Voltar ao jogo? As cobranças lançadas deixam de valer. |
| `shootout.row` | {team}, {round}ª cobrança, {name}, {outcome} |
| `shootout.row.unnamed` | {team}, {round}ª cobrança, {outcome} |
| `shootout.status` | {style, select, running {Shoot-out} other {Pênaltis}}: {home} {homeScore}, {away} {awayScore} |
| `shootout.kick.title` | {round}ª cobrança do {team} |
| `shootout.kick.remove` | Remover cobrança |
| `shootout.summary` | {style, select, running {Shoot-out} other {Pênaltis}}: {home} {homeScore} x {awayScore} {away} |
| `shootout.decide` | Decidir nos pênaltis |
| `deciderFields.open` | Prorrogação ou pênaltis |
| `deciderFields.title` | Desempate |
| `deciderFields.edit` | Editar desempate |
| `deciderFields.extraTime` | Prorrogação |
| `deciderFields.extraTime.none` | Não |
| `deciderFields.extraTime.full` | Sim |
| `deciderFields.extraTime.goldenGoal` | Ouro |
| `deciderFields.aggregate` | Agregado {score} |
| `deciderFields.extraGoals` | Gols na prorrogação |
| `deciderFields.extraGoals.help` | Opcional. Sem isso, o placar do tempo normal fica como não informado. |
| `deciderFields.shootout` | {style, select, running {Shoot-out} other {Pênaltis}} |
| `deciderFields.shootout.less` | Menos um para o {team} nos pênaltis |
| `deciderFields.shootout.more` | Mais um para o {team} nos pênaltis |
| `deciderFields.kicks` | Detalhar cobranças |
| `deciderFields.winnerOnly` | Sem placar: só quem passou |
| `deciderFields.by.penalties` | Pênaltis |
| `deciderFields.by.lots` | Sorteio |
| `deciderFields.problem.level` | Pênaltis não terminam empatados |
| `deciderFields.problem.open` | Faltam cobranças |
| `result.note.aggregate` | agr. {score} |
| `result.note.extraTime` | pror. |
| `result.note.goldenGoal` | gol de ouro |
| `result.note.shootout` | {score} {style, select, running {s.o.} other {pên.}} |
| `result.note.shootout.live` | {style, select, running {s.o.} other {pên.}} {score} |
| `result.note.call` | {team} {by, select, lots {no sorteio} other {nos pênaltis}} |
| `result.note.betterPlaced` | {team} pela campanha |
| `result.regular` | Tempo normal: {score} |
| `result.timeline.extraTime` | Prorrogação |
| `result.numbers.kicksScored` | Cobranças convertidas |
| `result.numbers.kickSaves` | Defesas nos pênaltis |
| `event.extraTime` | Na prorrogação |
| `bracket.decided.shootout` | Pên. {score} |
| `bracket.decided.lots` | Sorteio |
| `bracket.decided.betterPlaced` | Melhor campanha |
| `standings.shootoutWon` | VP |
| `standings.shootoutWon.help` | Vitórias nos pênaltis depois de um empate |
| `standings.form.shootoutWon` | Empate, venceu nos pênaltis |
| `standings.form.shootoutLost` | Empate, perdeu nos pênaltis |
| `builder.extraTime` | Prorrogação |
| `builder.extraTime.none` | Sem prorrogação |
| `builder.extraTime.full` | Prorrogação |
| `builder.extraTime.goldenGoal` | Gol de ouro |
| `builder.shootout` | Empate vai para os pênaltis |
| `builder.shootout.help` | Todo jogo empatado é decidido nos pênaltis. Na tabela ele conta como empate, mas quem vence e quem perde os pênaltis levam os pontos abaixo, no lugar do ponto do empate. |
| `builder.shootout.win` | Pontos de quem vence |
| `builder.shootout.loss` | Pontos de quem perde |
| `rotation.draw.penalties` | Decide nos pênaltis |
| `rotation.draw.goldenGoal` | Gol de ouro |
| `day.stat.kicksScored`, `day.short.kicksScored` | Pênaltis convertidos (disputa) / Pên. convertidos |
| `day.stat.kicksMissed`, `day.short.kicksMissed` | Pênaltis perdidos (disputa) / Pên. perdidos |
| `day.stat.kickSaves`, `day.short.kickSaves` | Defesas nos pênaltis / Def. pênaltis |
| `day.row.kicksScored`, `day.row.kicksMissed`, `day.row.kickSaves` | {count, plural, one {# cobrança convertida} other {# cobranças convertidas}}, and the same shape for "perdida(s)" and "defendida(s)" |
| `day.shootouts`, `day.short.shootouts` | Decididas nos pênaltis / Nos pênaltis |

Changed ids:

| Id (file) | Today | After |
| --- | --- | --- |
| `rotation.draw.help` (`rotation.ts`) | (as is) | gains: "Decide nos pênaltis e Gol de ouro: no fim de um jogo empatado, a tela oferece a disputa; quem vencer fica." |
| `competition.decider.title`, `competition.decider.done` (`network.ts`) | Empate. Quem avança nos pênaltis? / {team} avança nos pênaltis | deleted with the old box |
| `attention.decider` (`championship.ts`) | # confronto espera os pênaltis | "{count, plural, one {# jogo espera o desempate} other {# jogos esperam o desempate}}" |
| `builder.level` (`league.ts`) | (label of the level rule) | unchanged; `builder.level.penalties` stays "Pênaltis" |

The new `rotation.*`, `builder.*`, `day.*`, `standings.*`, `bracket.*` and `event.*` ids go in the files their neighbours are in (`rotation.ts`, `league.ts`, `pelada.ts` and `stats-more.ts`, `championship.ts`, `match-events.ts`); the rest in `deciders.ts`.

## 4. Build plan

Two steps, one agent each, in order. Each ends with `pnpm check` passing and with the app looked at (`pnpm dev`) at 360, 768, 1280 and 1920, and with a side panel open. **No tests are written or run** and the parked test files are not updated (AGENTS.md). **No undo or redo is recorded** for anything here. Each step updates `docs/architecture.md` and `docs/roadmap.md` in its own commit, and its backlog row.

### Step 1 (C12.47): domain, contract, mocks, projections

It changes what is stored and computed, and only as much of the web app as `pnpm check` needs. After it the app looks the same, except that a game with a decider in the seed already advances and stays correctly.

| What | Files |
| --- | --- |
| Events and content (2.1); `timelineOf` sorts flagged goals after the others (only while a `period` stands) | `packages/domain/src/match.ts` |
| `decider.ts` (2.3, the rule functions of 2.4), exported | `packages/domain/src/decider.ts` (new), `index.ts` |
| `statOutcomeOf` at the "keep" sites; `winner` at the two that change (2.4) | `stats.ts`, `group-stats.ts`, `performance.ts`, `player-history.ts`, `day-line.ts`, `rotation.ts` |
| Day numbers: `kicksScored`, `kicksMissed`, `kickSaves`, `shootouts` | `stats.ts` |
| `TieRule.extraTime`, table `shootout` points | `competition.ts` |
| `Result.shootout`, `ownResult`, `tally`, `TableRow.shootoutWon`, `FormGame.shootout`, `settleTie`, `KnockoutTie.decided`, `tieLevelWith`; delete the local `deciderOf` | `championship.ts` |
| `DrawRule` values; `winnerStays` falls back to `ask` | `rotation-rules.ts`, `rotation.ts` |
| Commands (2.6); then `pnpm --filter @repo/api-client generate` | `contract.ts`, `packages/api-client` (generated) |
| Handlers, `voidable`, `historied` and the log switch, seed (2.7) | `packages/mocks/src/backend.ts`, `seed.ts` (and `macacos/seed.ts` if the championship is there) |
| Data-layer wrappers (2.8) | `apps/web/src/lib/data/match-log.ts`, `commands.ts`, `competition-commands.ts`, `index.ts` |
| Messages the type-check needs now | `packages/i18n/src/messages/pt-BR/rotation.ts` (`rotation.draw.penalties`, `rotation.draw.goldenGoal`), `pelada.ts` and `stats-more.ts` (the `day.stat.*`, `day.short.*`, `day.row.*` kick ids) |
| The record | `docs/architecture.md`: section 5 (event types), section 11 ("Games: the plan and the facts": a game's decider, table points, the tie rule), section 13 (glossary), section 18 (rotation rules: the two draw values; who stays after a shoot-out), section 23 (the new lines are not play); `docs/roadmap.md`; `docs/backlog.csv` row C12.47 |

What breaks outside the domain when the types grow, to fix in this step:

- `rotation-rules-fields.tsx` builds `rotation.draw.${draw}` from `DrawRule.options`: the two messages above.
- `day-summary.tsx`: `captionOf` is `Record<DayStat, MessageKey>`, and its stat row and `count(...)` calls switch over `DayStat`: add the three kick stats. Any other `Record<DayStat, ...>` or switch over `DayStat` the type-check reports (`session-share-sheet.tsx`'s leader maps) gets the same three.
- Any switch over `MatchEvent['type']` the type-check reports as not exhaustive.
- `game-sheet.tsx` keeps calling `recordDecider` as today: nothing to do.
- The parked test files are excluded from lint and type-check: leave them.

Check by hand before calling it done: the table of sequences in 2.3 against `shootoutState` (a scratch script run with `node`, not kept); in the running app, the seeded knockout game shows its winner in the bracket and the next round has its team; the seeded pelada match keeps the shoot-out's winner on the pitch in "Preparar próxima partida"; a seeded group game with shoot-out points shows them in the table.

### Step 2 (C12.48): the screens

| What | Files |
| --- | --- |
| The shared pieces | new, in `apps/web/src/routes/app/-shared/match/deciders/`: `use-match-end.ts`, `level-panel.tsx`, `shootout-setup.tsx`, `shootout-board.tsx`, `use-shootout.ts`, `use-shootout-draft.ts`, `kick-sheet.tsx`, `shootout-summary.tsx`, `decider-fields.tsx`, `decider-draft.ts` (the `DeciderDraft` type and its mapping to command inputs) |
| The result note | `apps/web/src/lib/match-result.tsx` (new); `apps/web/src/lib/punctuation.ts` (`comma`, `parens` if missing) |
| Live: the pelada | `pelada/$sessionId/campo/-index/live-match.tsx` (the end button through `useMatchEnd`; the phase label and clock; the panel and the board in place of the goal buttons; the thin bar), `play-step.tsx` (the draw's line for the panel), `last-match.tsx` (the result card: the way back, the note, "Decidir nos pênaltis" and its sheet) |
| Live: the championship | the championship's live screen as the other session left it (search for where a championship game calls `finishMatch`; today `game-sheet.tsx`, `sheet-finish`): the same `useMatchEnd`, panel and board, with `stageDeciderRule` and `tieLevelWith` for `level` |
| After the fact | `pelada/$sessionId/-shared/recording/score-entry.tsx` and `record-match-sheet.tsx` (`DeciderFields` under the score; the draft goes into `recordMatch`), `campeonatos/$competitionId/-shared/game-sheet.tsx` (the quick result takes the draft; the old decider box becomes "Desempate") |
| Reading | every row of the table in 3.6 |
| Settings | `campeonatos/-shared/stage-builder.tsx` (and where the rules are read back), `-shared/rotation-rules-fields.tsx` (help only) |
| Words | `packages/i18n/src/messages/pt-BR/deciders.ts` (new), `index.ts`, and the neighbours' files named in 3.8; the two ids deleted from `network.ts` |
| The record | `docs/architecture.md`: section 18 (the live board's phases, the result note), section 19 (the ways back of 3.3 in the "kept" table: "Desfazer última" of the shoot-out), `docs/roadmap.md`, `docs/backlog.csv` row C12.48. `apps/web/src/lib/screens.ts`: no new screen (nothing here is a route) |

Walk these by hand, at 360 first:

1. A pelada with the draw rule "Decide nos pênaltis": play to 1-1, "Fim de jogo", "Pênaltis", best of 3, six kicks, an early finish; "Fim de jogo"; the winner is preselected to stay.
2. The same day with the default rule: end 0-0, "Decidir nos pênaltis" from the result, two kicks, undo one, finish.
3. A championship final with extra time and penalties: level at the whistle, "Prorrogação", a goal each, level again, "Pênaltis" to sudden death; the bracket shows "2 (5)" and "2 (4)", the champion is known.
4. A two-legged tie whose second leg ends 1-0 with the aggregate level: the panel still opens.
5. A group game with shoot-out points entered afterwards as "Pênaltis 4 x 3": the table shows 2 and 1 points and the "VP" column.
6. `/placar` during a shoot-out; the share text of a day with one; the match page of each seeded game.
7. A goal removed from a game that had a shoot-out: the note disappears everywhere and the bracket reopens; the goal put back: it returns.

## 5. Decisions made for the product owner

Each was decided without them. The alternative is one line; overruling it is a small change where the note says so.

1. **A game decided by a shoot-out is a draw in every statistic** (a player's wins, draws and losses, ratings, records, the day table); the shoot-out only says who advances or stays. All of it reads `statOutcomeOf`. *Alternative: it counts as a win and a loss (one change in `statOutcomeOf`).*
2. **In a table stage, penalties after a draw are off by default; when on, the winner takes 2 points and the loser 1** (both editable). *Alternative: on by default for groups, or a full win's points for the winner.*
3. **A pelada's day table does not change with a shoot-out**: both sides take the draw's point. *Alternative: 2 and 1, as a championship stage with the rule on.*
4. **A shoot-out win counts for the pelada's limit of wins in a row.** *Alternative: it breaks the run, as a draw does.*
5. **No silver goal as a setting**: it is extra time ended by hand at the break. *Alternative: a third value of `TieRule.extraTime`, with a prompt at the break when someone leads.*
6. **Extra time has no configured length and no halves**: the clock counts up and the organizer ends it. *Alternative: `extraTimeMinutes` per stage, counting down with the horn.*
7. **Best of how many is chosen when the shoot-out starts** (5 in a championship, 3 in a pelada; 1 to 5 stored) and is not a setting. *Alternative: a field on the stage and on the rotation rules.*
8. **The society "shoot-out" is the same thing with another name**, chosen when it starts (offered only for society), defaulting to what the championship used last. *Alternative: a setting of the championship.*
9. **In a pelada the app always asks at the whistle on a level score** (changed on 2026-12-06 by the product owner, who asked for the championship's "Empate. E agora?" card and every decider in a pelada match; it was the alternative here). The card says what the day's draw rule does and offers extra time, golden goal and the shoot-out; the rule only says what comes first. *Before: asked only under "Decide nos pênaltis" or "Gol de ouro"; under the other rules "Fim de jogo" ended at once and the result offered "Decidir nos pênaltis".*
10. **The pelada's default draw rule stays "Sai quem estava há mais tempo"**, as answered on 2026-12-06; penalties and golden goal are two more options. *Alternative: make "Decide nos pênaltis" the default.*
11. **A shoot-out or a call recorded on a game wins over "passa o melhor colocado"**. *Alternative: under that rule the better seed always goes through and nothing else is read.*
12. **No away-goals rule.** *Alternative: `awayGoals` on `TieRule`, read by `settleTie` before extra time.*
13. **Lots for a knockout tie are recorded, not drawn by the app**: the organizer says who won the coin. *Alternative: the app draws, with a stored seed, as "Sortear" does in the next-match panel.*
14. **Kicks scored, missed and saved are shown on the day and on the match page only**, not yet in the group's leaderboards or a player's profile, and never in a rating. *Alternative: three more metrics in the group statistics.*
15. **Nothing ends by itself**: a decided shoot-out and a golden goal make "Fim de jogo" the main button and still take the tap. *Alternative: end the match automatically, with "Voltar ao jogo" as the way back.*
16. **The keeper of each kick is prefilled from the lineup's goal slot** and can be changed at the column's head. *Alternative: empty until someone says.*
17. **Extra time written down afterwards leaves the regular-time score unknown** unless "Gols na prorrogação" is filled. *Alternative: assume every goal was in regular time.*
18. **The short forms are "pror.", "pên." and "s.o."**, and the shoot-out's score is in parentheses after the game's: "2-2 (4-3 pên.)". *Alternative: spell them out ("nos pênaltis 4-3") wherever there is room.*
19. **A match's minutes played include extra time and the shoot-out** (the clock runs from kick-off to "Fim de jogo"). *Alternative: stop the count at the shoot-out's first line.*
