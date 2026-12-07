> Research notes from 2026-11-22, kept as written: inputs to the competition engine, not rules. Where they differ from docs/architecture.md (section 11; section 19: there is no undo history), the architecture wins.

# Championship formats and a stage-based model

Scope: amateur football (campo, society, futsal) first, pro formats as presets. Everything a
format needs is built from four stage kinds plus shared pieces (tie rules, tiebreakers,
points, qualification). Presets are data, not code.

## 1. Building blocks

| Block | Choices | Amateur default |
| --- | --- | --- |
| Points | win/draw/loss (3-1-0, 2-1-0), extra for a shootout win (e.g. 2 for SO win, 1 for SO loss), bonus point (scored >= N, lost by 1) | 3-1-0, no shootout points |
| Draw in a league game | stands; or penalties for an extra point | stands |
| Tie (knockout pairing) | 1 leg or 2 legs; neutral or home | 1 leg |
| Level after a tie | extra time (minutes), golden goal or not, penalties; or the better-placed team goes through (Brazilian state style); or replay; or coin/draw | straight to penalties |
| Two legs, level on aggregate | away goals (historical), extra time in 2nd leg, penalties; better-placed team advances | penalties, no away goals |
| Tiebreakers (ordered) | points, wins, goal difference, goals for, goals against (fewer), head-to-head (points, GD, goals among the tied), away goals, fewer red cards, fewer yellow cards (fair play), fewer losses, draw of lots / organizer decides | points, wins, GD, goals for, head-to-head, fewer reds, fewer yellows, draw |
| Seeding | registration order, by ranking/rating, random draw, pots (draw one from each pot), manual | registration order (editable on the board) |
| Generation | all upfront (league, groups); as results come in (knockout next round, swiss next round, winner stays) | — |

The organizer's "draw" must be reproducible and auditable: a seeded PRNG whose seed is stored
on the stage (`drawSeed`) so the same draw is derived again; a redraw is a new seed (undoable).

## 2. Format catalogue

Legend: MUST = must-have preset for amateur organizers; NICE = offered under "Mais formatos".
"Upfront" = all fixtures created when the stage starts; "As it goes" = next fixtures appear
when results arrive.

### Leagues
1. **Pontos corridos (turno único)** — MUST. Single round-robin (circle method), upfront.
   Params: legs=1, points, tiebreakers. Champion = top of table.
2. **Turno e returno** — MUST. Double round-robin, second turn mirrors home/away. Brasileirão
   is this with 20 teams (38 rounds). Params: legs=2.
3. **Brasileirão (com rebaixamento)** — NICE. Double RR + zones: top N "Libertadores", bottom N
   relegated. Zones are display labels + qualification into next season/division.
4. **Pontos corridos em potes / grupos que se cruzam (Paulistão)** — NICE. Teams in groups but
   each team plays every team of the OTHER groups (cross-group), tables are per group, top 2 of
   each group to knockout. Generation: inter-group pairings, upfront.
5. **Liga em potes (round-robin in pots)** — NICE. Each team plays k opponents from each pot
   (a partial schedule); this is how the new Champions League league phase is drawn.
6. **Escada / Ranking contínuo (ladder)** — NICE. Teams challenge those up to K places above;
   winner takes the place. No fixed end; games created on demand. Fits recurring peladas.
7. **Divisões com acesso e rebaixamento** — NICE. Several leagues (Série A/B) in one season;
   bottom N of A swap with top N of B for the next season. Model: one competition per
   division, linked by `seasonOf` + promotion rule; next season is "created from" the previous.

### Knockouts
8. **Mata-mata** — MUST. Single elimination, byes to top seeds for non power of two, as it goes.
   Params: legs per round (final may differ), decider, 3rd-place match, seeding.
9. **Mata-mata ida e volta / Estilo Copa do Brasil** — MUST. Two-legged ties on aggregate;
   historically away goals; penalties; final also two legs. Early rounds once had "win the
   first leg away by 2+ goals and skip the second leg" — NICE rule (`skipSecondLegMargin`).
10. **Disputa de 3º lugar** — option of any knockout (MUST as a toggle).
11. **Dupla eliminação (chave dos perdedores)** — NICE. Winners bracket + losers bracket; grand
    final, optional "bracket reset" if the losers-bracket team wins. As it goes.
12. **Repescagem** — NICE. Losers of round N play each other for a place back (a mini knockout
    feeding the main one); modelled as an extra knockout stage fed by "losers of stage X round N".

### Groups + knockout
13. **Estilo Copa do Mundo (1998-2022)** — MUST. Groups of 4 single RR, top 2 → R16, 3rd-place
    match. Group draw with pots; teams of the same pot never share a group.
14. **Estilo Copa do Mundo 2026** — NICE. 12 groups of 4, top 2 + 8 best thirds → R32.
    Needs "best N of position P across groups" (ranked by a cross-group table), and a fixed
    mapping of which third goes where (FIFA table; amateur: re-seed by ranking).
15. **Estilo Libertadores / antiga Champions** — MUST (as "Grupos + mata-mata ida e volta").
    Groups of 4 double RR (home and away), top 2 → two-legged knockout, single-leg final.
    Old Champions League: group winners play runners-up, second leg at the winner's home,
    same-group teams don't meet in R16.
16. **Torneio relâmpago** — MUST. One day, short games (8-15 min), 2-4 groups single RR → semis
    and final, ties decided straight to penalties (or "mais escanteios"/sudden death).
    Strong scheduling need: courts × time slots, rest between games.

### Swiss / league phase
17. **Estilo Champions League (2024-)** — MUST (as preset name, popular). League phase: one
    table of all teams, each plays N games (8) against opponents drawn from pots (2 per pot,
    1 home 1 away). Top 8 → R16, 9-24 → knockout play-off (two legs: 9-10 vs 23-24 etc.),
    25+ out. Amateur default: 8-16 teams, N = 3-5 games, top 4 straight to semis... (param).
18. **Sistema suíço** — NICE. Rounds paired as it goes: teams with equal points meet, never twice;
    N rounds fixed upfront (~log2 teams). Final table (+ optional knockout after).

### Playoffs after a league
19. **Pontos corridos + mata-mata (estaduais / NBA)** — MUST. League (single or double RR) →
    top N (4 or 8) to a knockout seeded 1vN, 2v(N-1); better-placed team has an advantage:
    plays second leg at home and/or goes through on aggregate draw ("vantagem do empate").
20. **Hexagonal / quadrangular final** — NICE. Top N of the first phase play a new RR
    (points reset or carried, param `carryPoints`), top of that is champion. Classic in
    Brazilian state/série B/C formats.
21. **Dois turnos com campeões (Taça Guanabara + Taça Rio)** — NICE. Turn 1 winner and turn 2
    winner play a final; same team wins both → champion directly. Model: two league stages on
    the same teams + a conditional final.

### Pelada formats (one session, many short games)
22. **Quem ganha fica (rei da quadra)** — MUST for peladas, but it already exists in the
    session rotation (rotation.ts). In a championship: "Rei da quadra" ranking by wins over a
    day; draws → both leave or the newest stays (param), max consecutive stays (2 games).
23. **Todos contra todos curto (rodízio)** — same as #16 without knockout.

### Rules variants (toggles, not formats)
- Extra time (2×5 / 2×15), golden goal / silver goal, penalties (5 then sudden death; amateur
  3 then sudden death), "melhor de 3 pênaltis".
- Points for a shootout winner in a league (MLS-style, Copa do Nordeste once).
- W.O. (walkover): forfeit scored 3-0 (configurable), points to the opponent.
- Cards: suspension after N yellows / 1 red (display only in v1, affects eligibility later).

## 3. Real-world problems the model must absorb

| Problem | How the model handles it |
| --- | --- |
| Game rescheduled / postponed | `scheduledAt` editable while scheduled (already: `editCompetitionMatch`); status `postponed` is just "no date"; history via undo + `MatchPlan` compare-and-set |
| Game abandoned midway (rain, fight) | finish as is, or `void`/discard and replay as a new game; organizer may also award a result (W.O.) |
| Walkover (team doesn't show) | `awardMatch { matchId, winner, score }` → a `result` override event in the log ("decisão administrativa"); score projection uses it |
| Team drops mid-championship | `withdrawTeam { teamId, policy }`: policy `annul` (all its games discarded, table recomputed — rule in Brazilian/UEFA regs when < 50% played), `forfeitRemaining` (remaining games W.O. to opponents, played ones stand), `keepPlayed` (played stand, remaining discarded). Team row stays with `withdrawnAt`; never deleted. Knockout: opponent advances by W.O. |
| Team joins late | league: add team + generate its missing fixtures (`fixturesFor(team)`); knockout: only before the stage starts |
| Reformat during the championship | stages are an ordered list; stages not yet started can be replaced/edited freely; a started stage can be "closed early" (its table as it stands qualifies) or changed in ways that keep played games (e.g. legs 2→1 for future rounds, add a 3rd-place match, change qualifiers count before the stage ends). Played matches are never rewritten; changes are new stage versions |
| Result corrected after the next round was drawn | knockout derived from results: correction flows through; a next-round game already played between "wrong" teams is flagged as orphaned (bracket.ts already ignores a stored match that no longer fits) and the organizer chooses to keep/discard |
| Player in two teams / transfers | roster moves allowed; matches snapshot sides at start (done); transfer window optional later |
| Ineligible player fielded | `awardMatch` with W.O. after the fact (organizer decision, logged) |
| Tied on every criterion | last tiebreaker `draw` (seeded lot, stored) or `organizer` (manual order, stored as `manualOrder` on the stage) |
| Odd number of teams | league: bye per round (circle method); knockout: byes to top seeds; swiss: bye = win (param) |
| Same court, time clashes, rest | schedule view flags clashes (`clashesOf`, done); `autoSchedule(stage, courts, start, slotMinutes, restMinutes)` pure helper proposes times; organizer edits |
| Group sizes uneven | best-thirds ranked by points-per-game or discard results vs last place (FIFA 2026 rule for 5-team groups) — tiebreaker option `perGame` |
| Points deducted (penalty) | `adjustPoints { teamId, points, reason }` append-only ledger, shown in table |
| Final at a neutral venue | per-game court/venue (done via `courtId`); later `venueId` per game |

## 4. Domain model

### 4.1 Schemas (sketch, Zod 4)

```ts
export const StageId = z.string().min(1).brand<'StageId'>()

export const PointsRule = z.object({
  win: z.number().int(), draw: z.number().int(), loss: z.number().int(),
  /** Extra points when a level league game goes to penalties. Absent: no shootout. */
  shootout: z.object({ win: z.number().int(), loss: z.number().int() }).optional(),
})

export const Tiebreaker = z.enum([
  'points', 'wins', 'goalDifference', 'goalsFor', 'goalsAgainst',
  'headToHead', 'awayGoals', 'fewerReds', 'fewerYellows', 'fewerLosses', 'draw', 'organizer',
])

/** How a level knockout tie is settled, in order. */
export const TieRule = z.object({
  legs: z.union([z.literal(1), z.literal(2)]),
  awayGoals: z.boolean(),                     // two legs only
  extraTime: z.object({ minutes: z.number().int().min(1).max(30), goldenGoal: z.boolean() }).optional(),
  /** Level after all that: */
  then: z.enum(['penalties', 'betterPlaced', 'replay', 'draw']),
  /** Two legs: the better-placed team plays the second leg at home. */
  betterPlacedHostsSecond: z.boolean(),
})

/** Where a stage's teams come from. */
export const Entry = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('registered') }),                               // the competition's teams
  z.object({ kind: z.literal('table'), stageId: StageId, from: z.number().int().min(1), to: z.number().int().min(1) }), // 9th-24th of league phase
  z.object({ kind: z.literal('groupPlaces'), stageId: StageId, places: z.array(z.number().int().min(1)) }), // 1st and 2nd of each group
  z.object({ kind: z.literal('bestOfPlace'), stageId: StageId, place: z.number().int(), count: z.number().int() }), // 8 best thirds
  z.object({ kind: z.literal('winners'), stageId: StageId }),                // of a knockout stage (play-off → R16)
  z.object({ kind: z.literal('losers'), stageId: StageId, round: z.number().int().optional() }), // repescagem, double elim
])

export const Seeding = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('order') }),          // as they enter (registration / table order)
  z.object({ kind: z.literal('draw'), seed: z.number().int() }),
  z.object({ kind: z.literal('pots'), pots: z.number().int().min(2).max(8), seed: z.number().int() }),
  z.object({ kind: z.literal('manual'), order: z.array(TeamId) }),
])

const stageBase = {
  id: StageId,
  name: z.string().trim().min(1).max(40),       // "Fase de grupos", "Mata-mata"
  entries: z.array(Entry).min(1),               // concatenated, in order
  seeding: Seeding,
  status: z.enum(['pending', 'running', 'finished']), // derived? see 4.3: stored only 'closedEarly'
  closedEarly: z.boolean().optional(),
}

export const Stage = z.discriminatedUnion('kind', [
  z.object({ ...stageBase, kind: z.literal('league'),
    legs: z.number().int().min(1).max(4),       // turno, turno e returno
    points: PointsRule, tiebreakers: z.array(Tiebreaker).min(1),
    zones: z.array(z.object({ from: z.number().int(), to: z.number().int(), label: z.string() })).default([]),
    /** Each team plays only this many games (league phase, pots). Absent: everyone. */
    gamesEach: z.number().int().optional(),
  }),
  z.object({ ...stageBase, kind: z.literal('groups'),
    groupCount: z.number().int().min(1).max(16),
    legs: z.number().int().min(1).max(2),
    /** Paulistão: play the teams of the other groups instead of your own. */
    crossGroups: z.boolean(),
    points: PointsRule, tiebreakers: z.array(Tiebreaker).min(1),
  }),
  z.object({ ...stageBase, kind: z.literal('knockout'),
    tie: TieRule,
    final: TieRule.optional(),                  // when the final differs (single leg)
    thirdPlace: z.boolean(),
    /** Double elimination: a losers' bracket and a grand final. */
    doubleElimination: z.boolean(),
  }),
  z.object({ ...stageBase, kind: z.literal('swiss'),
    rounds: z.number().int().min(1).max(15),
    points: PointsRule, tiebreakers: z.array(Tiebreaker).min(1),
  }),
])

export const Competition = z.object({
  ...existingFields,                 // id, name, groupId, venueId, format, status, teams, playersPerTeam, matchMinutes, entryFee
  stages: z.array(Stage).min(1).max(8),   // in play order
  /** The preset it was created from, for the UI only. */
  preset: PresetId.optional(),
})
```

Teams gain `withdrawn?: { at: Instant; policy: 'annul' | 'forfeitRemaining' | 'keepPlayed' }`.

Match competition context gains `stageId: StageId`, `group?: number` (0-based), `leg?: 1 | 2`,
`tie?: number` (knockout slot, replaces `slot`), keeping `round`. A new event type
`award` (`{ teamId winner | null, home: number, away: number, reason: 'walkover' | 'decision' }`)
overrides the score projection when official (append-only like the rest).

Ladder (#6) and divisions (#7) are NOT core this round: a ladder is a league with
`gamesEach` undefined and challenge games added by hand; divisions are separate competitions
plus a later "season" link.

### 4.2 Pure functions

```ts
/** Teams entering a stage, resolved from earlier stages' derived state. undefined = not known yet. */
entrantsOf(competition, stage, state: CompetitionState): TeamId[] | undefined

/** Group membership: snake seeding over pots or seeded draw (mulberry32(seed)). */
drawGroups(entrants, groupCount, seeding): TeamId[][]

/** Fixtures the stage should have now, given what exists. Idempotent: existing games are matched by (stage, group, round, tie, leg), never duplicated. */
fixturesDue(stage, entrants, matches, events): Pairing[]   // Pairing = { round, group?, tie?, leg?, home, away }

roundRobin(teams, legs)                 // extends generateRoundRobin with mirrored returno
crossGroupRobin(groups, legs)
leaguePhasePairings(teams, pots, gamesEach, seed)   // each team: gamesEach/pots opponents per pot, half home
swissRound(table, previousPairings)     // pair equal scores, avoid rematches (greedy + backtrack)
bracketOf(stage, entrants, matches, events): BracketTie[][]   // generalises deriveBracket: legs, aggregate, betterPlaced
tieWinner(tie, legs: Match[], eventsByMatch, rule, betterPlaced?): TeamId | undefined
tableOf(teams, matches, events, points, tiebreakers, adjustments): StandingRow[]  // generalises computeStandings; head-to-head as a mini-table among the tied
bestOfPlace(groupTables, place, count, tiebreakers): TeamId[]
stageState(...) : { kind: 'pending' } | { kind: 'running', ... } | { kind: 'finished', ranking: TeamId[] }
championOf(competition, state): TeamId | undefined
withdrawalEffects(team, policy, matches): { discard: MatchId[]; award: MatchId[] }
autoSchedule(games, courts, startAt, slotMinutes, restMinutes): Map<MatchId, { at, courtId }>
```

Scores, tables, brackets, entrants and status are always derived; rows are only
competitions (with stages config), matches and events. The mock server calls `fixturesDue`
after every command that touches results (generalising `advanceCup`).

### 4.3 Commands (contract)

- `createCompetition` gains `stages` (from a preset, editable before saving).
- `changeStages { competitionId, before: Stage[], after: Stage[] }` compare-and-set; refused if
  it would change a started stage in a way that invalidates played games (rule
  `stageChangeProblem(before, after, matches)`): allowed on a running stage = change future legs,
  thirdPlace, qualifiers count, zones, tiebreakers, points (recomputed, warned in UI).
- `closeStage { stageId }` (undo: reopen) - "encerrar fase agora": remaining games discarded.
- `withdrawTeam { teamId, policy }` / `reinstateTeam` (undo).
- `awardMatch { matchId, eventId, winner, home, away, reason }` (undo: void the event).
- `adjustPoints { stageId, teamId, points, reason }` (append-only, undo by reversal entry).
- existing: `scheduleCompetitionMatch`, `editCompetitionMatch`, discard/restore, `changeCompetitionTeams`.

### 4.4 Migration

- `template: 'league'` → `stages: [{ kind: 'league', legs: 1, entries: [registered], seeding: order, points, tiebreakers: defaults }]`.
- `template: 'cup'` → `stages: [{ kind: 'knockout', tie: { legs: 1, then: 'penalties', ... }, thirdPlace: false, ... }]`.
- matches: `stageId` = that single stage; `slot` → `tie`. Mock db version bump; seed rewritten.
- Keep `template` derivable for the list screen (`summaryOf(stages)`).

## 5. Presets (pt-BR picker)

| Preset | Stages | Tier |
| --- | --- | --- |
| Pontos corridos | league legs 1 | MUST |
| Turno e returno (Estilo Brasileirão) | league legs 2, zones | MUST |
| Mata-mata | knockout 1 leg, penalties | MUST |
| Mata-mata ida e volta (Estilo Copa do Brasil) | knockout 2 legs, final 2 legs, penalties | MUST |
| Estilo Copa do Mundo | groups of 4 → top 2 → knockout + 3º lugar | MUST |
| Estilo Champions League | league phase (pots, N games) → play-off 9-24 (2 legs) → knockout from R16 | MUST |
| Estilo Libertadores | groups double RR → 2-leg knockout, single final | MUST |
| Pontos corridos + mata-mata (Estilo Estadual) | league → top 4/8 knockout, vantagem do melhor colocado | MUST |
| Torneio relâmpago | groups single RR → semis + final, short games, penalties | MUST |
| Copa do Mundo 2026 | groups → top 2 + best thirds → knockout | NICE |
| Estilo Paulistão | groups crossing → top 2 → knockout | NICE |
| Sistema suíço | swiss N rounds | NICE |
| Dupla eliminação | knockout doubleElimination | NICE |
| Hexagonal final | league → top 6 league | NICE |
| Dois turnos (Taça Guanabara/Rio) | two leagues + conditional final | NICE |
| Escada / Ranking | league, games on demand | NICE |
| Personalizado | stage builder | MUST (the builder backs every preset) |

The preset picker asks only what the preset needs: team count (with a hint like "funciona
melhor com 8, 16 ou 32"), legs, qualifiers, game length, and shows a live preview: number of
games, rounds, days needed at N courts, and a mini diagram of stages.

## 6. Core vs later in one round

Core this round: Stage union (league, groups, knockout incl. legs/aggregate/3rd place/
betterPlaced, swiss as league-phase engine), Entry kinds registered/table/groupPlaces/
bestOfPlace/winners, seeding order/draw/pots, tiebreakers incl. head-to-head, `fixturesDue`,
`tableOf`, `bracketOf`, presets 1-9 + Personalizado, withdraw/award/closeStage, migration.
Later: double elimination, losers/repescagem entries, cross groups, ladder, divisions and
seasons, suspensions, autoSchedule (can be a simple greedy now).
