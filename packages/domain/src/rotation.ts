import { balanceTeams, type BalancerInput, type BalancerPlayer } from './balancer'
import { activityOf, byTurn, runsOf, streakOf } from './day-line'
import { matchResultOf } from './decider'
import { stableHash } from './hash'
import { type MatchId, type PlayerId, type TeamId } from './ids'
import {
  emptyLineup,
  sharedPlayers,
  squadOf,
  startersOf,
  withoutPlayers,
  type Lineup,
  type TeamSize,
} from './lineup'
import {
  effectiveEvents,
  sideNow,
  sideStart,
  type Match,
  type MatchEvent,
  type Side,
} from './match'
import { placedBy, type NextMatchPlan, type NextPick } from './next-match'
import { reinforcementsOf, withReinforcement } from './reinforcement'
import { arrangeLineup, substituteInto } from './seating'
import { type EntersRule, type LeavesRule, type RotationRules } from './rotation-rules'
import {
  freePaletteEntry,
  maxReinforcements,
  paletteColours,
  type TeamSheet,
  wornAgainst,
} from './session'

/*
 * The next match, built from the ones already played. Nothing here decides for
 * the organizer: it turns the usual rules of a pelada into ready proposals,
 * which are previewed and edited before anything starts.
 */

export type NextPlan =
  /** One side stays (the winner, or either after a draw); whoever rested comes in. */
  | { kind: 'stays'; teamId: TeamId }
  | { kind: 'rematch' }
  | { kind: 'bothOut' }
  /** Everyone mixed and balanced; whoever rested is guaranteed a place. */
  | { kind: 'remix' }
  | { kind: 'repeat'; matchId: MatchId }

/** What the screen still asks before the next match can be what it shows. */
export type NextNeed =
  /** A draw with nobody named to stay. Holds the start. */
  | { kind: 'stays'; between: readonly [TeamId, TeamId] }
  /** People listed to come in on a side wait for as many of it to leave. Holds the start. */
  | { kind: 'leaves'; side: Side; count: number }
  /** A side has places free and people who could take them. A short side may play. */
  | { kind: 'enters'; side: Side; count: number }
  /** Nobody of the goal in goal while a goalkeeper is free. Does not hold the start. */
  | { kind: 'keeper'; side: Side }

/** A rule that decided something, or could not, said in one line. */
export type NextNote =
  | { kind: 'winLimit'; teamId: TeamId; wins: number }
  | { kind: 'draw'; rule: 'longerLeaves' | 'newerLeaves' | 'bothOut' }
  /** A rule that could not apply, and why. */
  | { kind: 'skipped'; rule: 'bothOut' | 'drawBothOut'; why: 'oneTeamWaiting' }

/** What changes for one shirt between the last match and the next: "Sai" and "Entra". */
export type NextChange = {
  /** The shirt: a side of the next match, or one of the last that leaves. */
  team: TeamSheet
  /** The side it plays next. Absent: the shirt leaves the pitch. */
  side?: Side
  /** Who wore it and is in neither side of the next match. */
  out: PlayerId[]
  /** Who plays for it next without having worn it in the last match. */
  in: PlayerId[]
  /** Who is listed to come in on it and waits for someone to leave. */
  queued: PlayerId[]
  /** The whole team leaves, or comes in as itself: one line, not a list of names. */
  wholeTeam: boolean
}

export type NextMatch = {
  plan: NextPlan
  home: TeamSheet
  away: TeamSheet
  /**
   * The teams themselves changed (a mix, or a team made of the people
   * outside), as opposed to a team borrowing someone for one match: the
   * board's teams follow. A new team never does while a side carries a loan.
   */
  keepAsTeams: boolean
  entering: PlayerId[]
  leaving: PlayerId[]
  changes: NextChange[]
  /** What this way of playing still asks; never a draw's question, which is the decision's. */
  needs: NextNeed[]
  /**
   * Where a criterion's cut fell among people level on its numbers: lots were
   * drawn among that many, and can be drawn again (`NextOverrides.draw`).
   */
  lots: NextLots
  /**
   * The people outside the criterion brings in for one of a side who leaves:
   * how many it brings and how many it could. Absent when a whole team comes
   * in, or nobody is brought without being named.
   */
  fromOutside?: NextCount
}

export type NextLots = { leaves?: number; enters?: number }
type NextCount = { count: number; most: number }

/** A finished (or live) match with its log. */
export type PlayedMatch = { match: Match; events: readonly MatchEvent[] }

export type RotationInput = {
  /** Everyone who can play now, in priority order. */
  players: readonly BalancerPlayer[]
  /** The board's teams, in its order. */
  teams: readonly TeamSheet[]
  /** Finished matches of the session, oldest first. */
  played: readonly PlayedMatch[]
  playersPerTeam: TeamSize
  /**
   * Both goals are kept by the day's shared goalkeepers (two or more), who are not among
   * `players` (architecture.md 18, "Shared goalkeepers"): a side fills one
   * place fewer, never looks for a goalkeeper, and leaves its goal for them.
   */
  goalKept?: boolean
  /** How the day usually decides its next match (`rotationRulesOf`). */
  rules: RotationRules
  balance?: Pick<BalancerInput, 'keepApart' | 'prefer'>
  /**
   * The id a team made of the people with no team would take ("Time de
   * fora"). Ids come from the caller; without one no such team is proposed.
   */
  outsideTeamId?: TeamId
}

/**
 * What the organizer said about who plays, over what the rules propose. Read
 * tolerantly: a pick for someone who left or for a team that is not playing,
 * an entering team that is gone, are ignored and never refused.
 */
export type NextOverrides = {
  /** The teams coming in, in order. Absent: longest rested first. */
  entering?: readonly TeamId[]
  picks?: readonly NextPick[]
  /** People kept out of this match. */
  out?: readonly PlayerId[]
  /** How many times the lots were asked again. */
  draw?: number
  /** This match's criteria, over the day's. */
  leaves?: LeavesRule
  enters?: EntersRule
  /** How many of the people outside the criterion brings in. Absent: as many as fit. */
  count?: number
}

/**
 * A side with whoever is not of its board team marked as a reforco of this
 * match: a loan is a mark, never a board move. With `keepAsTeams` nobody is
 * borrowed (they are the team), so only the marks the board team already has
 * stay. A side with no team on the board lends whoever has a team of their own.
 */
export function withLoansMarked(
  sheet: TeamSheet,
  teams: readonly TeamSheet[],
  keepAsTeams: boolean,
): TeamSheet {
  const team = teams.find((row) => row.id === sheet.id)
  const squad = squadOf(sheet.lineup)
  const carried = new Set(team ? reinforcementsOf(team) : [])
  const own = new Set(team ? squadOf(team.lineup) : [])
  const marks = squad
    .filter((id) => {
      if (keepAsTeams) return carried.has(id)
      if (team) return !own.has(id) || carried.has(id)
      return teams.some((row) => squadOf(row.lineup).includes(id))
    })
    .slice(0, maxReinforcements)
  return {
    id: sheet.id,
    ...(sheet.name === undefined ? {} : { name: sheet.name }),
    ...(sheet.colours === undefined ? {} : { colours: sheet.colours }),
    ...(sheet.avatar === undefined ? {} : { avatar: sheet.avatar }),
    lineup: sheet.lineup,
    ...(marks.length === 0 ? {} : { reinforcements: marks }),
  }
}

/** Who on a side is there on loan: not of the board team it plays for. */
function loansOf(sheet: TeamSheet, teams: readonly TeamSheet[]): PlayerId[] {
  const team = teams.find((row) => row.id === sheet.id)
  const squad = squadOf(sheet.lineup)
  if (!team) return squad.filter((id) => teams.some((row) => squadOf(row.lineup).includes(id)))
  const own = new Set(squadOf(team.lineup))
  return squad.filter((id) => !own.has(id))
}

/** A team that can come in: of the board, or made of the people with no team. */
type Entrant = {
  team: TeamSheet
  /** Its own people who are here. */
  own: PlayerId[]
  /** Made now from the people outside: not on the board yet. */
  fresh: boolean
}

/** How many people with no team it takes to make a team of them: half a side. */
export function outsideTeamNeeds(playersPerTeam: number): number {
  return Math.ceil(playersPerTeam / 2)
}

/** How the board follows a match: not at all, a new team joins it, or both sides are a mix. */
type Follow = 'none' | 'new' | 'mix'

type Outcome = Side | 'draw'

/** What the rules make of a result: the proposal to show, what they said, and whether a draw still asks. */
type Decision = { chosen: NextMatch | undefined; notes: NextNote[]; asks: boolean }

type Survey = {
  /** Every way to play the next match, the rules' own first. */
  proposals: NextMatch[]
  /** The last match's result as it stands. */
  outcome: Outcome
  /** The two shirts of the last match. */
  between: readonly [TeamId, TeamId]
  /** What the rules make of a result of the last match; `rule` overrides the day's usual one. */
  decide: (outcome: Outcome, rule?: RotationRules['rule']) => Decision
}

/**
 * Proposals for the next match, the one the day's rules ask for first. Empty
 * before the first match and when the last one recorded no lineups: then teams
 * are simply picked.
 */
export function proposeNextMatches(
  input: RotationInput,
  overrides: NextOverrides = {},
): NextMatch[] {
  return surveyNext(input, overrides)?.proposals ?? []
}

function surveyNext(input: RotationInput, overrides: NextOverrides): Survey | undefined {
  const { played, playersPerTeam, teams, rules } = input
  /* A goal kept by a shared goalkeeper is a place nobody here takes. */
  const goal = input.goalKept === true ? 1 : 0
  const perSide = playersPerTeam - goal
  /* The criteria of this one match, when someone said them; else the day's. */
  const leaves = overrides.leaves ?? rules.leaves
  const enters = overrides.enters ?? rules.enters
  const last = played.at(-1)
  if (!last) return undefined
  /*
   * A side wears its team's colours now, not what it wore last time: a
   * match's own colours (other shirts in a clash) were for that match only.
   */
  function dressed(side: TeamSheet | undefined): TeamSheet | undefined {
    const team = teams.find((row) => row.id === side?.id)
    if (!side || !team) return side
    const worn: TeamSheet = { ...side }
    delete worn.colours
    return team.colours === undefined ? worn : { ...worn, colours: team.colours }
  }
  /*
   * A side as it ended, without whoever a substitution took off: they do not
   * ride its bench into the next match, they are outside again (and in the
   * line). Who started on the bench or joined it stays (architecture.md section
   * 18, "Teams now and lineups then are different data").
   */
  function ended(side: Side): TeamSheet | undefined {
    if (!last) return undefined
    const now = sideNow(last.match, last.events, side)
    const start = sideStart(last.match, last.events, side)
    if (!now || !start) return now
    const kept = new Set(start.lineup.bench)
    for (const event of effectiveEvents(last.events)) {
      if (
        event.type === 'substitution' &&
        event.teamId === now.id &&
        event.change.kind === 'join'
      ) {
        kept.add(event.change.inId)
      }
    }
    const bench = now.lineup.bench.filter((id) => kept.has(id))
    return bench.length === now.lineup.bench.length
      ? now
      : { ...now, lineup: { ...now.lineup, bench } }
  }
  const lastHome = dressed(ended('home'))
  const lastAway = dressed(ended('away'))
  if (!lastHome || !lastAway) return undefined
  const lastSides: Record<Side, TeamSheet> = { home: lastHome, away: lastAway }
  const lastOnes = new Set([...squadOf(lastHome.lineup), ...squadOf(lastAway.lineup)])
  if (lastOnes.size === 0) return undefined

  const byId = new Map(input.players.map((player) => [player.id, player]))
  const board = new Map(teams.map((team) => [team.id, team]))
  /*
   * A reforco for the day plays with their team all day, on the day's list or
   * not (someone of the group who never answered): never taken out as gone.
   */
  const lending = new Set(teams.flatMap((team) => reinforcementsOf(team)))
  const sitting = new Set(overrides.out)
  function here(id: PlayerId): boolean {
    return (byId.has(id) || lending.has(id)) && !sitting.has(id)
  }
  function hasTeam(id: PlayerId): boolean {
    return teams.some((team) => squadOf(team.lineup).includes(id))
  }
  function isKeeper(id: PlayerId): boolean {
    return byId.get(id)?.position === 'goalkeeper'
  }
  function known(ids: readonly PlayerId[]): BalancerPlayer[] {
    return ids.flatMap((id) => byId.get(id) ?? [])
  }
  /** Who deserves a place most, by `byTurn`. */
  const byPriority = byTurn(played)
  /** A coin that is the same on every device, and another one each time it is asked again. */
  function coin(id: PlayerId): number {
    /* The id on both ends: this hash keeps the order of texts that share an ending or a start. */
    return stableHash(`${id}:${played.length}:${overrides.draw ?? 0}:${id}`)
  }
  function byCoin(a: PlayerId, b: PlayerId): number {
    return coin(a) - coin(b)
  }
  const activity = activityOf(played)
  const runs = runsOf(played)
  function gamesOf(id: PlayerId): number {
    return activity.get(id)?.games ?? 0
  }
  /*
   * What a criterion compares, lowest first. People level on it are in the
   * order of the coin: lots, the same on every device, drawn again on request.
   */
  type Rank = (id: PlayerId) => readonly number[]
  function leavesRank(id: PlayerId): readonly number[] {
    if (leaves === 'mostPlayed') return [-gamesOf(id)]
    if (leaves === 'longestOn') return [-(runs.get(id) ?? 0), -gamesOf(id)]
    return []
  }
  /* Those with no team before those of teams outside, under every criterion. */
  function entersRank(id: PlayerId): readonly number[] {
    return [Number(hasTeam(id)), ...(enters === 'leastPlayed' ? [gamesOf(id)] : [])]
  }
  function byRank(rank: Rank): (a: PlayerId, b: PlayerId) => number {
    return function compare(a, b) {
      const first = rank(a)
      const second = rank(b)
      for (let index = 0; index < first.length; index += 1) {
        const difference = (first[index] ?? 0) - (second[index] ?? 0)
        if (difference !== 0) return difference
      }
      return byCoin(a, b)
    }
  }
  /** How many are level where the cut falls, when taking the first `take` splits them. */
  function tiedAtCut(sorted: readonly PlayerId[], take: number, rank: Rank): number | undefined {
    const inside = sorted[take - 1]
    const outside = sorted[take]
    if (inside === undefined || outside === undefined) return undefined
    const edge = rank(inside).join()
    if (rank(outside).join() !== edge) return undefined
    return sorted.filter((id) => rank(id).join() === edge).length
  }
  /* What the proposal being built drew by lots and brings in from outside; read and cleared by `proposal`. */
  let lots: NextLots = {}
  let fromOutside: NextCount | undefined
  /* "Fila" is an order of its own; the other criteria draw lots among those level. */
  const entersByLots = enters === 'leastPlayed' || enters === 'random'

  const everyone = input.players.map((player) => player.id).filter((id) => !sitting.has(id))
  const waiting = everyone.filter((id) => !lastOnes.has(id)).sort(byPriority)
  const justPlayed = everyone.filter((id) => lastOnes.has(id)).sort(byPriority)
  /*
   * The people outside, in the order they come in: by the line, or by this
   * match's criterion; those with no team, then those of teams outside.
   */
  const outsiders = entersByLots
    ? [...waiting].sort(byRank(entersRank))
    : [...waiting.filter((id) => !hasTeam(id)), ...waiting.filter((id) => hasTeam(id))]
  /* Everyone who could make a team of the people with no team, the line first. */
  const line = [...outsiders, ...justPlayed]
  /** Who gives a place first under the criterion; a goalkeeper last. */
  function leaversFirst(ids: readonly PlayerId[]): PlayerId[] {
    const sorted = [...ids].sort(byRank(leavesRank))
    return [...sorted.filter((id) => !isKeeper(id)), ...sorted.filter(isKeeper)]
  }
  /*
   * Who takes a free place without being asked. The people outside, unless
   * who enters is "by hand"; then those who just played, unless who leaves is
   * "by hand": the reverse of its criterion says who plays on. With both by
   * hand the place stays open.
   */
  const auto = [
    ...(enters === 'byHand' ? [] : outsiders),
    ...(leaves === 'byHand' ? [] : leaversFirst(justPlayed).reverse()),
  ]

  /** The last word on each person named: the side they play for. */
  const picked = new Map<PlayerId, TeamId>()
  for (const pick of overrides.picks ?? []) {
    if (here(pick.playerId)) picked.set(pick.playerId, pick.teamId)
  }
  function pickedFor(teamId: TeamId): PlayerId[] {
    return [...picked].flatMap(([playerId, team]) => (team === teamId ? [playerId] : []))
  }

  /** Add up to `size` from a queue: a goalkeeper if there is none, then outfield first. */
  function topUp(chosen: readonly PlayerId[], from: readonly PlayerId[], size: number): PlayerId[] {
    const result = [...chosen]
    if (result.length >= size) return result
    const free = from.filter((id) => !result.includes(id))
    if (goal === 0 && !result.some(isKeeper)) {
      const keeper = free.find(isKeeper)
      if (keeper !== undefined) result.push(keeper)
    }
    for (const id of [...free.filter((id) => !isKeeper(id)), ...free.filter(isKeeper)]) {
      if (result.length >= size) break
      if (!result.includes(id)) result.push(id)
    }
    return result
  }

  /**
   * People coming in on a side that stays itself: each takes a free place, in
   * the position of whoever left it. For those with no place, someone of the
   * side leaves by the day's criterion; under "by hand" nobody is chosen and
   * they wait (`queued`), which is what the screen asks the organizer.
   */
  function seat(
    lineup: Lineup,
    entrants: readonly PlayerId[],
    teamId: TeamId,
  ): { lineup: Lineup; queued: PlayerId[] } {
    const coming = entrants.filter((id) => !squadOf(lineup).includes(id))
    if (coming.length === 0) return { lineup, queued: [] }
    const free = lineup.slots.filter((id) => id === null).length
    let base = lineup
    if (coming.length > free && leaves !== 'byHand') {
      /* Someone the organizer put back ("fica") is not chosen again. */
      const candidates = startersOf(lineup).filter((id) => picked.get(id) !== teamId)
      const order = leaversFirst(candidates)
      const take = coming.length - free
      const level = tiedAtCut(
        order.filter((id) => !isKeeper(id)),
        take,
        leavesRank,
      )
      if (level !== undefined) lots = { ...lots, leaves: Math.max(lots.leaves ?? 0, level) }
      const leaving = new Set(order.slice(0, take))
      /* The place is left as it is, for who comes in: nobody of the bench moves up. */
      base = {
        ...lineup,
        slots: lineup.slots.map((id) => (id !== null && leaving.has(id) ? null : id)),
      }
    }
    const seated = substituteInto(
      base,
      coming.map((id) => ({ id, position: byId.get(id)?.position })),
    )
    return { lineup: seated.lineup, queued: seated.left }
  }

  function lineupFor(members: readonly PlayerId[], size: number, from?: Lineup): Lineup {
    /* A team coming back whole keeps the formation and places the organizer gave it. */
    if (from?.slots.length === size && !from.slots.includes(null)) {
      const same = squadOf(from)
      if (same.length === members.length && same.every((id) => members.includes(id))) return from
    }
    const arranged = arrangeLineup(known(members), size, from?.formation)
    /* A reforco off the day's list is unknown to the balancer: they take a place left. */
    return members
      .filter((id) => !byId.has(id))
      .reduce((lineup, id) => withReinforcement({ lineup }, id).lineup, arranged)
  }

  /**
   * A side coming in: whoever was named for it, its own people wherever they
   * just played, then whoever takes a free place without being asked. Never
   * someone taken by the other side or named for it. Someone named for a
   * team that is already whole waits for a place like anyone else.
   */
  function comingIn(
    teamId: TeamId,
    otherId: TeamId,
    own: readonly PlayerId[],
    size: number,
    taken: ReadonlySet<PlayerId>,
    from: Lineup | undefined,
  ): { lineup: Lineup; queued: PlayerId[] } {
    function free(id: PlayerId): boolean {
      return !taken.has(id) && picked.get(id) !== otherId
    }
    const named = pickedFor(teamId).filter(free)
    const theirs = own.filter((id) => free(id) && !named.includes(id))
    if (named.length + theirs.length > size - goal) {
      return seat(lineupFor(theirs, size, from), named, teamId)
    }
    const members = topUp([...named, ...theirs], auto.filter(free), size - goal)
    return { lineup: lineupFor(members, size, from), queued: [] }
  }

  function proposal(
    plan: NextPlan,
    home: TeamSheet,
    away: TeamSheet,
    follow: Follow,
    queued: Record<Side, readonly PlayerId[]> = { home: [], away: [] },
  ): NextMatch {
    const drawn = lots
    const brought = fromOutside
    lots = {}
    fromOutside = undefined
    const overlap = new Set(sharedPlayers(home.lineup, away.lineup))
    const fairAway =
      overlap.size === 0 ? away : { ...away, lineup: withoutPlayers(away.lineup, overlap) }
    /* A loan never leaks into the board: with one on either side the teams do not follow. */
    const keepAsTeams =
      follow === 'mix' ||
      (follow === 'new' &&
        loansOf(home, teams).length === 0 &&
        loansOf(fairAway, teams).length === 0)
    const sides: Record<Side, TeamSheet> = {
      home: withLoansMarked(home, teams, keepAsTeams),
      away: withLoansMarked(fairAway, teams, keepAsTeams),
    }
    const next = new Set([...squadOf(home.lineup), ...squadOf(fairAway.lineup)])
    const waits = new Set([...queued.home, ...queued.away])

    const changes: NextChange[] = []
    for (const side of ['home', 'away'] as const) {
      const sheet = sides[side]
      const before = [lastHome, lastAway].find((row) => row?.id === sheet.id)
      const wore = new Set(before ? squadOf(before.lineup) : [])
      const change: NextChange = {
        team: sheet,
        side,
        out: [...wore].filter((id) => byId.has(id) && !next.has(id)),
        in: squadOf(sheet.lineup).filter((id) => !wore.has(id)),
        queued: [...queued[side]],
        wholeTeam: before === undefined && loansOf(sheet, teams).length === 0,
      }
      if (change.out.length + change.in.length + change.queued.length > 0) changes.push(change)
    }
    for (const before of [lastHome, lastAway]) {
      if (!before || before.id === sides.home.id || before.id === sides.away.id) continue
      const wore = squadOf(before.lineup).filter((id) => byId.has(id))
      const out = wore.filter((id) => !next.has(id))
      if (out.length > 0) {
        changes.push({
          team: before,
          out,
          in: [],
          queued: [],
          wholeTeam: out.length === wore.length,
        })
      }
    }

    const needs: NextNeed[] = []
    /* Who could still take a place: here, in neither side, not told to rest, not already listed. */
    const spare = everyone.filter((id) => !next.has(id) && !waits.has(id))
    for (const side of ['home', 'away'] as const) {
      const { lineup } = sides[side]
      if (queued[side].length > 0) needs.push({ kind: 'leaves', side, count: queued[side].length })
      if (squadOf(lineup).length === 0) continue
      const open = Math.max(0, lineup.slots.filter((id) => id === null).length - goal)
      if (open > 0 && queued[side].length === 0 && spare.length > 0) {
        needs.push({ kind: 'enters', side, count: Math.min(open, spare.length) })
      }
      const inGoal = lineup.slots[0] ?? null
      if (goal === 0 && (inGoal === null || !isKeeper(inGoal))) {
        const other = sides[side === 'home' ? 'away' : 'home'].lineup
        const elsewhere = new Set(squadOf(other))
        if (everyone.some((id) => isKeeper(id) && !elsewhere.has(id))) {
          needs.push({ kind: 'keeper', side })
        }
      }
    }

    return {
      plan,
      home: sides.home,
      away: sides.away,
      keepAsTeams,
      entering: [...next].filter((id) => !lastOnes.has(id)),
      leaving: [...lastOnes].filter((id) => !next.has(id)),
      changes,
      needs,
      lots: drawn,
      ...(brought === undefined ? {} : { fromOutside: brought }),
    }
  }

  function lastPlayed(teamId: TeamId): number {
    return played.reduce(
      (latest, { match }, index) =>
        match.homeTeamId === teamId || match.awayTeamId === teamId ? index : latest,
      -1,
    )
  }

  /**
   * The teams that can come in, longest rested first: a short team is still
   * that team, so one free person is enough. Then a team of the people with
   * no team, when they make half a side. Teams named to come in go first.
   */
  function entrants(busy: ReadonlySet<PlayerId>): Entrant[] {
    const list: Entrant[] = teams
      .filter((team) => team.id !== lastHome?.id && team.id !== lastAway?.id)
      .map((team) => ({
        team,
        own: squadOf(team.lineup).filter((id) => here(id)),
        fresh: false,
      }))
      .filter(({ own }) => own.some((id) => !busy.has(id)))
      .sort((a, b) => lastPlayed(a.team.id) - lastPlayed(b.team.id))
    const { outsideTeamId } = input
    if (
      outsideTeamId !== undefined &&
      !board.has(outsideTeamId) &&
      outsideTeamId !== lastHome?.id &&
      outsideTeamId !== lastAway?.id
    ) {
      const own = line.filter((id) => !hasTeam(id) && !busy.has(id)).slice(0, perSide)
      if (own.length >= outsideTeamNeeds(playersPerTeam)) {
        list.push({
          team: {
            id: outsideTeamId,
            colours: paletteColours(freePaletteEntry([...teams, lastHome ?? {}, lastAway ?? {}])),
            lineup: emptyLineup(playersPerTeam),
          },
          own,
          fresh: true,
        })
      }
    }
    const named = (overrides.entering ?? []).flatMap(
      (id) => list.find((entrant) => entrant.team.id === id) ?? [],
    )
    return [...named, ...list.filter((entrant) => !named.includes(entrant))]
  }

  function stays(side: Side): NextMatch | undefined {
    lots = {}
    fromOutside = undefined
    const staying = lastSides[side]
    const outgoing = lastSides[side === 'home' ? 'away' : 'home']
    const stayingTeam = board.get(staying.id)
    const stayingOwn = new Set(squadOf((stayingTeam ?? staying).lineup))
    /* Who stays whatever comes in: the side's own people who are here. */
    const core = new Set(squadOf(staying.lineup).filter((id) => here(id) && stayingOwn.has(id)))
    const entrant = entrants(core)[0]
    const incomingId = entrant?.team.id ?? outgoing.id
    const theirs = new Set(entrant?.own)

    /*
     * A loan lasts while the borrowing team stays on and the lender is not
     * playing: when the lender itself comes in its people go back to it,
     * unless they were named to stay.
     */
    const leaving = new Set(
      squadOf(staying.lineup).filter(
        (id) =>
          !here(id) ||
          picked.get(id) === incomingId ||
          (theirs.has(id) && !stayingOwn.has(id) && picked.get(id) !== staying.id),
      ),
    )
    const base = withoutPlayers(staying.lineup, leaving)
    const kept = squadOf(base)
    const reserved = new Set([...theirs].filter((id) => !kept.includes(id)))
    const named = pickedFor(staying.id).filter((id) => !kept.includes(id))
    /* Its free places first: whoever was named, then whoever comes in without being asked. */
    const open = Math.max(0, base.slots.filter((id) => id === null).length - goal)
    const theirOwn = new Set(squadOf(outgoing.lineup))
    const filled = topUp(
      [...kept, ...named],
      auto.filter(
        (id) =>
          !reserved.has(id) &&
          picked.get(id) !== incomingId &&
          /* With no team coming in, the other side keeps its people. */
          (entrant !== undefined || !theirOwn.has(id)),
      ),
      kept.length + Math.max(open, named.length),
    )
    const stayed = seat(
      base,
      filled.filter((id) => !kept.includes(id)),
      staying.id,
    )
    const taken = new Set([...squadOf(stayed.lineup), ...stayed.queued])

    let incoming: { lineup: Lineup; queued: PlayerId[] }
    if (entrant) {
      incoming = comingIn(
        incomingId,
        staying.id,
        entrant.own,
        entrant.team.lineup.slots.length,
        taken,
        entrant.team.lineup,
      )
    } else {
      /*
       * No team to come in: the side that gives places stays itself. Its own
       * people, less who leaves, plus who enters: the people outside by the
       * line, each for one of the side who leaves.
       */
      const gone = new Set(
        squadOf(outgoing.lineup).filter(
          (id) => !here(id) || taken.has(id) || picked.get(id) === staying.id,
        ),
      )
      const theirBase = withoutPlayers(outgoing.lineup, gone)
      const asked = pickedFor(outgoing.id).filter((id) => !taken.has(id))
      const fromLine =
        enters === 'byHand'
          ? []
          : outsiders.filter(
              (id) => !taken.has(id) && picked.get(id) !== staying.id && !asked.includes(id),
            )
      /*
       * More people outside than a side can take: the first by the criterion.
       * `count` asks for fewer; whoever was named by hand is never counted.
       */
      const most = Math.min(fromLine.length, Math.max(0, theirBase.slots.length - asked.length))
      const count = Math.min(overrides.count ?? most, most)
      if (most > 0) fromOutside = { count, most }
      const level = entersByLots ? tiedAtCut(fromLine, count, entersRank) : undefined
      if (level !== undefined) lots = { ...lots, enters: level }
      incoming = seat(
        theirBase,
        [...asked, ...fromLine.slice(0, count)].slice(0, theirBase.slots.length),
        outgoing.id,
      )
    }
    if (squadOf(incoming.lineup).length === 0) return undefined
    const identity = entrant?.team ?? outgoing
    /*
     * A team that would wear the stayer's shirt changes into an alternative of
     * its own; with none, it takes the colours of the one leaving.
     */
    const own = wornAgainst(identity.colours, staying.colours)
    const clash = own?.[0] !== undefined && own[0] === staying.colours?.[0]
    const dress = clash ? outgoing : { ...identity, ...(own === undefined ? {} : { colours: own }) }
    const incomingSheet: TeamSheet = {
      id: identity.id,
      ...(identity.name === undefined ? {} : { name: identity.name }),
      ...(identity.avatar === undefined ? {} : { avatar: identity.avatar }),
      ...(dress.colours === undefined ? {} : { colours: dress.colours }),
      lineup: incoming.lineup,
    }
    const stayedSheet = { ...staying, lineup: stayed.lineup }
    return proposal(
      { kind: 'stays', teamId: staying.id },
      side === 'home' ? stayedSheet : incomingSheet,
      side === 'home' ? incomingSheet : stayedSheet,
      entrant?.fresh === true ? 'new' : 'none',
      side === 'home'
        ? { home: stayed.queued, away: incoming.queued }
        : { home: incoming.queued, away: stayed.queued },
    )
  }

  function bothOut(): NextMatch | undefined {
    lots = {}
    fromOutside = undefined
    const [first, second] = entrants(new Set())
    if (first && second) {
      /* Someone of both teams (a shared goalkeeper) plays this one for the first. */
      const reserved = new Set(second.own.filter((id) => !first.own.includes(id)))
      const home = comingIn(
        first.team.id,
        second.team.id,
        first.own,
        first.team.lineup.slots.length,
        reserved,
        first.team.lineup,
      )
      const away = comingIn(
        second.team.id,
        first.team.id,
        second.own,
        second.team.lineup.slots.length,
        new Set([...squadOf(home.lineup), ...home.queued]),
        second.team.lineup,
      )
      return proposal(
        { kind: 'bothOut' },
        { ...first.team, lineup: home.lineup },
        { ...second.team, lineup: away.lineup },
        first.fresh || second.fresh ? 'new' : 'none',
        { home: home.queued, away: away.queued },
      )
    }
    if (waiting.length < perSide * 2) return undefined
    return balanced({ kind: 'bothOut' }, waiting.slice(0, perSide * 2))
  }

  function balanced(plan: NextPlan, ids: readonly PlayerId[]): NextMatch | undefined {
    lots = {}
    fromOutside = undefined
    if (ids.length < 4) return undefined
    const result = balanceTeams({
      players: known(ids),
      teamCount: 2,
      variant: played.length,
      ...input.balance,
    })
    const [first, second] = result.teams
    if (!first || !second) return undefined
    const size = Math.max(2, Math.min(playersPerTeam, Math.ceil(ids.length / 2) + goal))
    return proposal(
      plan,
      { ...lastSides.home, lineup: arrangeLineup(known(first.playerIds), size) },
      { ...lastSides.away, lineup: arrangeLineup(known(second.playerIds), size) },
      'mix',
    )
  }

  function remix(): NextMatch | undefined {
    /* Nobody waited, everybody was in a squad: mix the benches in too. */
    if (waiting.length === 0) return balanced({ kind: 'remix' }, justPlayed)
    const everybody = [...waiting, ...justPlayed]
    const keepers = goal === 1 ? [] : everybody.filter(isKeeper).slice(0, 2)
    const field = everybody.filter((id) => !keepers.includes(id))
    return balanced({ kind: 'remix' }, [
      ...keepers,
      ...field.slice(0, perSide * 2 - keepers.length),
    ])
  }

  /* Who won the game, a shoot-out or a golden goal included: the winner stays (architecture.md section 18, "Rotation rules"). */
  const outcome: Outcome = matchResultOf(last.match, last.events).winner ?? 'draw'

  /**
   * The same two again. The board is read for teams that still exist, so a
   * swap made on it between the two matches is in the rematch; the last side
   * is read only for people the board places in neither team (a loan stays
   * while its team stays on). The people outside take turns: each comes in
   * for their own team, the others for each side in turn, the loser first,
   * and each for one of the side who leaves ("the same teams" is the same
   * number of people, never seven against five).
   */
  function again(): NextMatch {
    lots = {}
    fromOutside = undefined
    const order: readonly Side[] = outcome === 'home' ? ['away', 'home'] : ['home', 'away']
    const base: Record<Side, Lineup> = { home: lastSides.home.lineup, away: lastSides.away.lineup }
    const coming: Record<Side, PlayerId[]> = { home: [], away: [] }
    const back: Record<Side, PlayerId[]> = { home: [], away: [] }
    for (const side of order) {
      const sheet = lastSides[side]
      const other = lastSides[side === 'home' ? 'away' : 'home']
      const mine = new Set(squadOf(board.get(sheet.id)?.lineup ?? emptyLineup(2)))
      const theirs = new Set(squadOf(board.get(other.id)?.lineup ?? emptyLineup(2)))
      const leaving = new Set(
        squadOf(sheet.lineup).filter(
          (id) => !here(id) || picked.get(id) === other.id || (theirs.has(id) && !mine.has(id)),
        ),
      )
      const lineup = withoutPlayers(sheet.lineup, leaving)
      const kept = squadOf(lineup)
      const named = pickedFor(sheet.id).filter((id) => !kept.includes(id))
      const own = [...mine].filter(
        (id) =>
          here(id) && !kept.includes(id) && !named.includes(id) && picked.get(id) !== other.id,
      )
      /* Someone moved here from the other side on the board comes with the move. */
      const moved = own.filter((id) => lastOnes.has(id))
      base[side] = lineup
      coming[side] = [...named, ...moved]
      back[side] = enters === 'byHand' ? [] : own.filter((id) => !lastOnes.has(id))
    }
    if (enters !== 'byHand') {
      /* Whoever the criterion brings in: each team's own people first, then the rest in turns. */
      const spoken = new Set([...coming.home, ...coming.away, ...back.home, ...back.away])
      const turns = outsiders.filter((id) => !spoken.has(id) && !picked.has(id))
      const most = Math.min(
        back.home.length + back.away.length + turns.length,
        base.home.slots.length + base.away.slots.length,
      )
      let left = Math.min(overrides.count ?? most, most)
      if (most > 0) fromOutside = { count: left, most }
      for (const side of order) {
        const theirs = back[side].slice(0, left)
        left -= theirs.length
        coming[side].push(...theirs)
      }
      const level = entersByLots ? tiedAtCut(turns, left, entersRank) : undefined
      if (level !== undefined) lots = { ...lots, enters: level }
      turns.slice(0, left).forEach((id, index) => {
        const side = order[index % 2]
        if (side !== undefined) coming[side].push(id)
      })
    }
    const home = seat(base.home, coming.home.slice(0, base.home.slots.length), lastSides.home.id)
    const away = seat(base.away, coming.away.slice(0, base.away.slots.length), lastSides.away.id)
    return proposal(
      { kind: 'rematch' },
      { ...lastSides.home, lineup: home.lineup },
      { ...lastSides.away, lineup: away.lineup },
      'none',
      { home: home.queued, away: away.queued },
    )
  }
  const rematch = again()

  const teamsOutside = entrants(new Set())
  /* With nobody resting, "winner stays" would only be a rematch. */
  const nobodyRests = waiting.length === 0 && teamsOutside.length === 0
  const staying: Record<Side, NextMatch | undefined> = nobodyRests
    ? { home: undefined, away: undefined }
    : { home: stays('home'), away: stays('away') }
  const both = bothOut()
  const mixed = remix()
  const between = [lastHome.id, lastAway.id] as const

  /** Which of the two shirts was already on the pitch in the match before, when only one was. */
  function onLonger(): Side | undefined {
    const before = played.at(-2)
    if (!before) return undefined
    const then = new Set([before.match.homeTeamId, before.match.awayTeamId])
    const home = then.has(between[0])
    const away = then.has(between[1])
    return home === away ? undefined : home ? 'home' : 'away'
  }

  function winnerStays(result: Outcome, notes: NextNote[]): Decision {
    /* Nobody to give the pitch to: the same teams, and no rule has anything to decide. */
    if (!staying.home && !staying.away) return { chosen: rematch, notes: [], asks: false }
    const ask: Decision = { chosen: staying.home ?? staying.away, notes, asks: true }
    if (result === 'draw') {
      /* Under penalties or a golden goal, a level match nothing settled is asked about. */
      if (rules.draw === 'ask' || rules.draw === 'penalties' || rules.draw === 'goldenGoal') {
        return ask
      }
      if (rules.draw === 'bothOut') {
        if (both) {
          return { chosen: both, notes: [...notes, { kind: 'draw', rule: 'bothOut' }], asks: false }
        }
        return {
          ...ask,
          notes: [...notes, { kind: 'skipped', rule: 'drawBothOut', why: 'oneTeamWaiting' }],
        }
      }
      /* Both came in together (the first match, or after both out): nothing to go by. */
      const longer = onLonger()
      if (longer === undefined) return ask
      const newer = longer === 'home' ? 'away' : 'home'
      const stayer = staying[rules.draw === 'longerLeaves' ? newer : longer]
      if (!stayer) return ask
      return { chosen: stayer, notes: [...notes, { kind: 'draw', rule: rules.draw }], asks: false }
    }
    const loser = result === 'home' ? 'away' : 'home'
    /* A limit of wins in a row: the winner leaves, whoever lost stays for the next in line. */
    if (rules.winLimit !== undefined && teamsOutside.some((entrant) => !entrant.fresh)) {
      const teamId = between[result === 'home' ? 0 : 1]
      const wins = streakOf(played.slice(0, -1), teamId) + 1
      const upset = staying[loser]
      if (wins >= rules.winLimit && upset) {
        return { chosen: upset, notes: [...notes, { kind: 'winLimit', teamId, wins }], asks: false }
      }
    }
    return { chosen: staying[result] ?? staying[loser], notes, asks: false }
  }

  function decide(result: Outcome, rule: RotationRules['rule'] = rules.rule): Decision {
    if (rule === 'rematch') return { chosen: rematch, notes: [], asks: false }
    if (rule === 'bothOut') {
      if (both) return { chosen: both, notes: [], asks: false }
      /* One team outside: the winner stays against it, and the screen says why. */
      const someoneRests = staying.home !== undefined || staying.away !== undefined
      return winnerStays(
        result,
        someoneRests ? [{ kind: 'skipped', rule: 'bothOut', why: 'oneTeamWaiting' }] : [],
      )
    }
    return winnerStays(result, [])
  }

  const winner = outcome === 'draw' ? [staying.home, staying.away] : [staying[outcome]]
  /* Against the rule: the side that lost stays. Offered last. */
  const upset = outcome === 'draw' ? [] : [staying[outcome === 'home' ? 'away' : 'home']]
  const ordered = (
    nobodyRests ? [rematch, mixed, both] : [...winner, both, mixed, rematch, ...upset]
  ).filter((option) => option !== undefined)
  const usual = decide(outcome).chosen
  return {
    proposals: usual ? [usual, ...ordered.filter((option) => option !== usual)] : ordered,
    outcome,
    between,
    decide,
  }
}

/** The lineups an earlier match started with, less whoever left. */
export function repeatMatch(
  match: Match,
  events: readonly MatchEvent[],
  present: ReadonlySet<PlayerId>,
): NextMatch | undefined {
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  if (!home || !away) return undefined
  const left = new Set(
    [...squadOf(home.lineup), ...squadOf(away.lineup)].filter((id) => !present.has(id)),
  )
  return {
    plan: { kind: 'repeat', matchId: match.id },
    home: { ...home, lineup: withoutPlayers(home.lineup, left) },
    away: { ...away, lineup: withoutPlayers(away.lineup, left) },
    keepAsTeams: false,
    entering: [],
    leaving: [],
    changes: [],
    needs: [],
    lots: {},
  }
}

/** One side of the next match while it may still wait for a result. */
export type PreviewSide =
  /** A team, with the places still to be filled from whoever loses the match being played. */
  | { kind: 'team'; sheet: TeamSheet; open: number }
  /** Whoever wins the match being played. */
  | { kind: 'winner'; of: readonly [TeamSheet, TeamSheet] }

export type NextPreview = {
  /** The ways to put the next match together, the rules' own first, as the plan's picks shape them. */
  proposals: NextMatch[]
  /** The one the plan, or else the day's rules, ask for. Absent with both sides by hand. */
  chosen: NextMatch | undefined
  /** Both sides were spelled out by hand. */
  byHand: boolean
  home: PreviewSide
  away: PreviewSide
  keepAsTeams: boolean
  /** Nothing in it waits for a result: `home` and `away` are teams with no open place. */
  settled: boolean
  /** What the screen still asks. Empty while a match is being played: nothing is owed before it ends. */
  needs: NextNeed[]
  /** The rules that decided something, or could not. */
  notes: NextNote[]
  /** Who leaves and who comes in, by shirt. */
  changes: NextChange[]
  /** Where lots were drawn among people level on a criterion ("sorteio entre N empatados"). */
  lots: NextLots
  /** How many of the people outside the criterion brings in, and how many it could. */
  entering?: NextCount
  /**
   * The match can be started as shown: nothing waits for a result, a draw was
   * decided and nobody listed to come in waits for someone to leave. Both are
   * questions the screen asks, never states a stored plan can cause: with
   * nobody listed, every side is a lineup that can play.
   */
  startable: boolean
  /**
   * While a match is being played and the rules choose the next one: what
   * ending it level would do. Absent once the plan itself names the match.
   */
  ifDraw?: DrawVerdict
}

/** What the day's rules make of a level match, for the screen that asks at the whistle. */
type DrawVerdict =
  /** One shirt gives the pitch; the other stays. */
  | { kind: 'leaves'; teamId: TeamId }
  | { kind: 'bothOut' }
  /** The same two play again: nobody waits, or the day plays rematches. */
  | { kind: 'rematch' }
  /** Nothing to go by: who stays is asked once it ends. */
  | { kind: 'asks' }

function drawVerdictOf(
  decision: Decision,
  between: readonly [TeamId, TeamId],
): DrawVerdict | undefined {
  if (decision.asks) return { kind: 'asks' }
  const way = decision.chosen?.plan
  switch (way?.kind) {
    case 'stays':
      return { kind: 'leaves', teamId: between[way.teamId === between[0] ? 1 : 0] }
    case 'bothOut':
    case 'rematch':
      return { kind: way.kind }
    case 'remix':
    case 'repeat':
    case undefined:
      return undefined
  }
}

export type ResolveInput = RotationInput & {
  /** The match being played: the next one is then prepared before anyone knows who lost. */
  live?: PlayedMatch
}

/** The plan's fields the proposals read. */
function overridesOf(plan: NextMatchPlan | null | undefined): NextOverrides {
  return {
    ...(plan?.entering === undefined ? {} : { entering: plan.entering }),
    ...(plan?.picks === undefined ? {} : { picks: plan.picks }),
    ...(plan?.out === undefined ? {} : { out: plan.out }),
    ...(plan?.draw === undefined ? {} : { draw: plan.draw }),
    ...(plan?.leaves === undefined ? {} : { leaves: plan.leaves }),
    ...(plan?.enters === undefined ? {} : { enters: plan.enters }),
    ...(plan?.count === undefined ? {} : { count: plan.count }),
  }
}

/** Whether a need holds the start until one tap answers it. */
export function holdsStart(need: NextNeed): boolean {
  return need.kind === 'stays' || need.kind === 'leaves'
}

/**
 * The next match as the plan, the day's rules and the facts put it, resolved
 * late. The plan wins over the rules: a named stayer, a rule chip, both sides
 * by hand. Between matches it is concrete. While one is being played it is
 * resolved for each result (either side winning, and a draw the rules can
 * decide): what all of them share is known, and where they differ one side is
 * "whoever wins" and the team coming in may have places for whoever loses.
 * Read tolerantly: nothing in a plan can make the next match unstartable.
 * `undefined` when there is nothing to go by (no match yet, or none with
 * lineups) and no sides by hand.
 */
export function resolveNext(
  plan: NextMatchPlan | null | undefined,
  input: ResolveInput,
): NextPreview | undefined {
  const preview = resolveByRules(plan, input)
  if (!preview || plan?.sides || (plan?.lineups?.length ?? 0) === 0) return preview
  /* Where people were placed by hand is laid over whoever the rules pick. */
  function placed(side: PreviewSide): PreviewSide {
    if (side.kind === 'team') return { ...side, sheet: placedBy(plan, side.sheet) }
    return { ...side, of: [placedBy(plan, side.of[0]), placedBy(plan, side.of[1])] }
  }
  const home = placed(preview.home)
  const away = placed(preview.away)
  /* Someone placed in goal, or out of it, changes whether a side lacks a keeper. */
  const keepers = new Set(
    input.players.filter((player) => player.position === 'goalkeeper').map((player) => player.id),
  )
  function inGoal(side: PreviewSide): PlayerId | null | undefined {
    return side.kind === 'team' ? (side.sheet.lineup.slots[0] ?? null) : undefined
  }
  function holdsGoal(id: PlayerId | null | undefined): boolean {
    return id !== null && id !== undefined && keepers.has(id)
  }
  const needs = preview.needs.filter(
    (need) => need.kind !== 'keeper' || !holdsGoal(inGoal(need.side === 'home' ? home : away)),
  )
  for (const side of ['home', 'away'] as const) {
    const lost =
      holdsGoal(inGoal(preview[side])) && !holdsGoal(inGoal(side === 'home' ? home : away))
    if (lost && !needs.some((need) => need.kind === 'keeper' && need.side === side)) {
      needs.push({ kind: 'keeper', side })
    }
  }
  return { ...preview, home, away, needs }
}

function resolveByRules(
  plan: NextMatchPlan | null | undefined,
  input: ResolveInput,
): NextPreview | undefined {
  const { live } = input
  const played = live ? [...input.played, live] : input.played
  const outsideTeamId = plan?.outside ?? input.outsideTeamId
  const rotation: RotationInput = {
    players: input.players,
    teams: input.teams,
    played,
    playersPerTeam: input.playersPerTeam,
    rules: input.rules,
    ...(input.goalKept === undefined ? {} : { goalKept: input.goalKept }),
    ...(input.balance === undefined ? {} : { balance: input.balance }),
    ...(outsideTeamId === undefined ? {} : { outsideTeamId }),
  }
  const survey = surveyNext(rotation, overridesOf(plan))
  const proposals = survey?.proposals ?? []

  if (plan?.sides) {
    /* Whoever left since is out; with nobody marked present the day is being written up. */
    const lending = new Set(input.teams.flatMap((team) => reinforcementsOf(team)))
    const here = new Set(input.players.map((player) => player.id))
    const gone = new Set(
      here.size === 0
        ? []
        : [...squadOf(plan.sides.home.lineup), ...squadOf(plan.sides.away.lineup)].filter(
            (id) => !here.has(id) && !lending.has(id),
          ),
    )
    const { keepAsTeams } = plan.sides
    function cleaned(sheet: TeamSheet): TeamSheet {
      const lineup = gone.size === 0 ? sheet.lineup : withoutPlayers(sheet.lineup, gone)
      return withLoansMarked({ ...sheet, lineup }, input.teams, keepAsTeams)
    }
    return {
      proposals,
      chosen: undefined,
      byHand: true,
      home: { kind: 'team', sheet: cleaned(plan.sides.home), open: 0 },
      away: { kind: 'team', sheet: cleaned(plan.sides.away), open: 0 },
      keepAsTeams,
      settled: true,
      needs: [],
      notes: [],
      changes: [],
      lots: {},
      startable: !live,
    }
  }
  if (!survey) return undefined
  const { between } = survey

  /* What the plan itself names, which no rule and no result changes. */
  const kept =
    plan?.stays === undefined
      ? undefined
      : proposals.find(({ plan: way }) => way.kind === 'stays' && way.teamId === plan.stays)
  const asked =
    kept ??
    (plan?.rule === undefined || plan.rule === 'winnerStays'
      ? undefined
      : proposals.find(({ plan: way }) => way.kind === plan.rule))
  /* "Quem ganha fica" tapped for this match: the day's draw rule and win limit are still read. */
  const rule = plan?.rule === 'winnerStays' ? 'winnerStays' : undefined

  function concrete(decision: Decision): NextPreview | undefined {
    const { chosen } = decision
    if (!chosen) return undefined
    const needs: NextNeed[] = live
      ? []
      : [...(decision.asks ? [{ kind: 'stays' as const, between }] : []), ...chosen.needs]
    return {
      proposals,
      chosen,
      byHand: false,
      home: { kind: 'team', sheet: chosen.home, open: 0 },
      away: { kind: 'team', sheet: chosen.away, open: 0 },
      keepAsTeams: chosen.keepAsTeams,
      settled: true,
      needs,
      notes: decision.notes,
      changes: chosen.changes,
      lots: chosen.lots,
      ...(chosen.fromOutside === undefined ? {} : { entering: chosen.fromOutside }),
      startable: !live && !needs.some(holdsStart),
    }
  }

  if (asked) return concrete({ chosen: asked, notes: [], asks: false })
  const now = survey.decide(survey.outcome, rule)
  if (!live) return concrete(now)

  /* Before the whistle: what each result would make of it. A draw that would only ask says nothing. */
  const ifHome = survey.decide('home', rule)
  const ifAway = survey.decide('away', rule)
  const ifDraw = survey.decide('draw', rule)
  const preview = whileLive(ifHome, ifAway, ifDraw)
  const verdict = drawVerdictOf(ifDraw, between)
  return preview && verdict ? { ...preview, ifDraw: verdict } : preview

  function whileLive(
    ifHome: Decision,
    ifAway: Decision,
    ifDraw: Decision,
  ): NextPreview | undefined {
    const results = [ifHome, ifAway, ...(ifDraw.asks ? [] : [ifDraw])]
    if (results.every((result) => result.chosen === ifHome.chosen)) {
      /* Whatever happens, the same match: only what every result says is said. */
      const said = ifHome.notes.filter((note) =>
        results.every((result) =>
          result.notes.some((other) => JSON.stringify(other) === JSON.stringify(note)),
        ),
      )
      return concrete({ chosen: ifHome.chosen, notes: said, asks: false })
    }
    function parts(decision: Decision): { stayer: TeamSheet; incoming: TeamSheet } | undefined {
      const option = decision.chosen
      if (option?.plan.kind !== 'stays') return undefined
      return option.home.id === option.plan.teamId
        ? { stayer: option.home, incoming: option.away }
        : { stayer: option.away, incoming: option.home }
    }
    const first = parts(ifHome)
    const second = parts(ifAway)
    if (!first || !second) return concrete(now)
    if (first.incoming.id !== second.incoming.id) {
      /*
       * No team comes in: the same two shirts play, and who gives places to the
       * people outside is whoever loses. Both are shown whole until then.
       */
      return {
        proposals,
        chosen: now.chosen,
        byHand: false,
        home: { kind: 'team', sheet: first.stayer, open: 0 },
        away: { kind: 'team', sheet: second.stayer, open: 0 },
        keepAsTeams: false,
        settled: false,
        needs: [],
        notes: [],
        changes: [],
        lots: {},
        startable: false,
      }
    }
    /* Who comes in whoever wins is known now; the rest are places for whoever loses. */
    const either = new Set(squadOf(second.incoming.lineup))
    const known = squadOf(first.incoming.lineup).filter((id) => either.has(id))
    const waitsForResult = new Set(squadOf(first.incoming.lineup).filter((id) => !either.has(id)))
    const sheet = withLoansMarked(
      {
        ...first.incoming,
        lineup: {
          ...first.incoming.lineup,
          slots: first.incoming.lineup.slots.map((id) =>
            id !== null && waitsForResult.has(id) ? null : id,
          ),
          bench: first.incoming.lineup.bench.filter((id) => !waitsForResult.has(id)),
        },
      },
      input.teams,
      false,
    )
    const open = Math.max(
      squadOf(first.incoming.lineup).length - known.length,
      squadOf(second.incoming.lineup).length - known.length,
    )
    return {
      proposals,
      chosen: now.chosen,
      byHand: false,
      home: { kind: 'winner', of: [first.stayer, second.stayer] },
      away: { kind: 'team', sheet, open },
      keepAsTeams: false,
      settled: false,
      needs: [],
      notes: [],
      changes: [],
      lots: {},
      startable: false,
    }
  }
}
