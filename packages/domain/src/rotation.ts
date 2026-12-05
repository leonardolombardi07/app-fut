import { balanceTeams, type BalancerInput, type BalancerPlayer } from './balancer'
import { byTurn, habitOf } from './day-line'
import { type MatchId, type PlayerId, type TeamId } from './ids'
import {
  arrangeLineup,
  emptyLineup,
  sharedPlayers,
  squadOf,
  withoutPlayers,
  type Lineup,
  type TeamSize,
} from './lineup'
import {
  outcomeOf,
  scoreOf,
  sideNow,
  sideStart,
  type Match,
  type MatchEvent,
  type Side,
} from './match'
import { type NextMatchPlan, type NextPick, type NextRule } from './next-match'
import { reinforcementsOf, withReinforcement } from './reinforcement'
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

export type NextMatch = {
  plan: NextPlan
  home: TeamSheet
  away: TeamSheet
  /**
   * The teams themselves changed (a mix, or a team made of the people
   * outside), as opposed to a team borrowing someone for one match: the
   * board's teams follow. Never true while a side carries a loan.
   */
  keepAsTeams: boolean
  entering: PlayerId[]
  leaving: PlayerId[]
}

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
export function loansOf(sheet: TeamSheet, teams: readonly TeamSheet[]): PlayerId[] {
  const team = teams.find((row) => row.id === sheet.id)
  const squad = squadOf(sheet.lineup)
  if (!team) return squad.filter((id) => teams.some((row) => squadOf(row.lineup).includes(id)))
  const own = new Set(squadOf(team.lineup))
  return squad.filter((id) => !own.has(id))
}

/** A team that can come in: of the board, or made of the people with no team. */
export type Entrant = {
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

/**
 * Proposals for the next match, the likeliest first: the day's habit
 * (`habitOf`), else winner stays. Empty before the first match and when the
 * last one recorded no lineups: then teams are simply picked.
 */
export function proposeNextMatches(
  input: RotationInput,
  overrides: NextOverrides = {},
): NextMatch[] {
  const { played, playersPerTeam, teams } = input
  const last = played.at(-1)
  if (!last) return []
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
  const lastHome = dressed(sideNow(last.match, last.events, 'home'))
  const lastAway = dressed(sideNow(last.match, last.events, 'away'))
  if (!lastHome || !lastAway) return []
  const lastOnes = new Set([...squadOf(lastHome.lineup), ...squadOf(lastAway.lineup)])
  if (lastOnes.size === 0) return []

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
  /** Who deserves a place most: rested longest, then played least, then a fair coin. */
  const byPriority = byTurn(played)

  const everyone = input.players.map((player) => player.id).filter((id) => !sitting.has(id))
  const waiting = everyone.filter((id) => !lastOnes.has(id)).sort(byPriority)
  const justPlayed = everyone.filter((id) => lastOnes.has(id)).sort(byPriority)
  /*
   * Who completes a short side, in order: people outside with no team, people
   * of teams that are outside, then those who just played, fewest games first.
   */
  const queue = [
    ...waiting.filter((id) => !hasTeam(id)),
    ...waiting.filter((id) => hasTeam(id)),
    ...justPlayed,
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
    if (!result.some(isKeeper)) {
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
   * Who a side coming in is made of: whoever was named for it, its own people
   * wherever they just played, then the queue. Never someone taken by the
   * other side or named for it.
   */
  function membersOf(
    teamId: TeamId,
    otherId: TeamId,
    own: readonly PlayerId[],
    size: number,
    taken: ReadonlySet<PlayerId>,
  ): PlayerId[] {
    function free(id: PlayerId): boolean {
      return !taken.has(id) && picked.get(id) !== otherId
    }
    const named = pickedFor(teamId).filter(free)
    const base = [...named, ...own.filter((id) => free(id) && !named.includes(id))]
    return topUp(base, queue.filter(free), size)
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

  /** Into the first empty place, else the bench: nobody already placed moves. */
  function joining(lineup: Lineup, ids: readonly PlayerId[]): Lineup {
    return ids.reduce((result, id) => withReinforcement({ lineup: result }, id).lineup, lineup)
  }

  function proposal(plan: NextPlan, home: TeamSheet, away: TeamSheet, follow: Follow): NextMatch {
    const overlap = new Set(sharedPlayers(home.lineup, away.lineup))
    const fairAway =
      overlap.size === 0 ? away : { ...away, lineup: withoutPlayers(away.lineup, overlap) }
    /* A loan never leaks into the board: with one on either side the teams do not follow. */
    const keepAsTeams =
      follow === 'mix' ||
      (follow === 'new' &&
        loansOf(home, teams).length === 0 &&
        loansOf(fairAway, teams).length === 0)
    const next = new Set([...squadOf(home.lineup), ...squadOf(fairAway.lineup)])
    return {
      plan,
      home: withLoansMarked(home, teams, keepAsTeams),
      away: withLoansMarked(fairAway, teams, keepAsTeams),
      keepAsTeams,
      entering: [...next].filter((id) => !lastOnes.has(id)),
      leaving: [...lastOnes].filter((id) => !next.has(id)),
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
      const own = queue.filter((id) => !hasTeam(id) && !busy.has(id)).slice(0, playersPerTeam)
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

  function stays(side: 'home' | 'away'): NextMatch | undefined {
    if (!lastHome || !lastAway) return undefined
    const [staying, outgoing] = side === 'home' ? [lastHome, lastAway] : [lastAway, lastHome]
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
    let lineup = withoutPlayers(staying.lineup, leaving)
    const size = staying.lineup.slots.length
    const kept = squadOf(lineup)
    const reserved = new Set([...theirs].filter((id) => !kept.includes(id)))
    const named = pickedFor(staying.id).filter((id) => !kept.includes(id))
    if (named.length > 0 || lineup.slots.includes(null)) {
      const filled = topUp(
        [...kept, ...named],
        queue.filter((id) => !reserved.has(id) && picked.get(id) !== incomingId),
        Math.max(size, kept.length + named.length),
      )
      lineup = joining(
        lineup,
        filled.filter((id) => !kept.includes(id)),
      )
    }

    const taken = new Set(squadOf(lineup))
    const members = membersOf(
      incomingId,
      staying.id,
      entrant?.own ?? [],
      entrant?.team.lineup.slots.length ?? size,
      taken,
    )
    if (members.length === 0) return undefined
    /* With no team to come in, the line and the losers wear the shirt that goes out. */
    const identity = entrant?.team ?? outgoing
    /*
     * A team that would wear the stayer's shirt changes into an alternative of
     * its own; with none, it takes the colours of the one leaving.
     */
    const own = wornAgainst(identity.colours, staying.colours)
    const clash = own?.[0] !== undefined && own[0] === staying.colours?.[0]
    const dress = clash ? outgoing : { ...identity, ...(own === undefined ? {} : { colours: own }) }
    const incoming: TeamSheet = {
      id: identity.id,
      ...(identity.name === undefined ? {} : { name: identity.name }),
      ...(identity.avatar === undefined ? {} : { avatar: identity.avatar }),
      ...(dress.colours === undefined ? {} : { colours: dress.colours }),
      lineup: lineupFor(
        members,
        identity.lineup.slots.length,
        entrant ? entrant.team.lineup : outgoing.lineup,
      ),
    }
    const stayed = { ...staying, lineup }
    return proposal(
      { kind: 'stays', teamId: staying.id },
      side === 'home' ? stayed : incoming,
      side === 'home' ? incoming : stayed,
      entrant?.fresh === true ? 'new' : 'none',
    )
  }

  function bothOut(): NextMatch | undefined {
    if (!lastHome || !lastAway) return undefined
    const [first, second] = entrants(new Set())
    if (first && second) {
      /* Someone of both teams (a shared goalkeeper) plays this one for the first. */
      const reserved = new Set(second.own.filter((id) => !first.own.includes(id)))
      const homeIds = membersOf(
        first.team.id,
        second.team.id,
        first.own,
        first.team.lineup.slots.length,
        reserved,
      )
      const awayIds = membersOf(
        second.team.id,
        first.team.id,
        second.own,
        second.team.lineup.slots.length,
        new Set(homeIds),
      )
      return proposal(
        { kind: 'bothOut' },
        {
          ...first.team,
          lineup: lineupFor(homeIds, first.team.lineup.slots.length, first.team.lineup),
        },
        {
          ...second.team,
          lineup: lineupFor(awayIds, second.team.lineup.slots.length, second.team.lineup),
        },
        first.fresh || second.fresh ? 'new' : 'none',
      )
    }
    if (waiting.length < playersPerTeam * 2) return undefined
    return balanced({ kind: 'bothOut' }, waiting.slice(0, playersPerTeam * 2))
  }

  function balanced(plan: NextPlan, ids: readonly PlayerId[]): NextMatch | undefined {
    if (!lastHome || !lastAway || ids.length < 4) return undefined
    const result = balanceTeams({
      players: known(ids),
      teamCount: 2,
      variant: played.length,
      ...input.balance,
    })
    const [first, second] = result.teams
    if (!first || !second) return undefined
    const size = Math.max(2, Math.min(playersPerTeam, Math.ceil(ids.length / 2)))
    return proposal(
      plan,
      { ...lastHome, lineup: arrangeLineup(known(first.playerIds), size) },
      { ...lastAway, lineup: arrangeLineup(known(second.playerIds), size) },
      'mix',
    )
  }

  function remix(): NextMatch | undefined {
    /* Nobody waited, everybody was in a squad: mix the benches in too. */
    if (waiting.length === 0) return balanced({ kind: 'remix' }, justPlayed)
    const line = [...waiting, ...justPlayed]
    const keepers = line.filter(isKeeper).slice(0, 2)
    const field = line.filter((id) => !keepers.includes(id))
    return balanced({ kind: 'remix' }, [
      ...keepers,
      ...field.slice(0, playersPerTeam * 2 - keepers.length),
    ])
  }

  /**
   * The same two again. The board is read for teams that still exist, so a
   * swap made on it between the two matches is in the rematch; the last side
   * is read only for people the board places in neither team (a loan stays
   * while its team stays on).
   */
  function again(side: TeamSheet, other: TeamSheet): TeamSheet {
    const team = board.get(side.id)
    const mine = new Set(team ? squadOf(team.lineup) : [])
    const theirs = new Set(squadOf(board.get(other.id)?.lineup ?? emptyLineup(2)))
    const leaving = new Set(
      squadOf(side.lineup).filter(
        (id) => !here(id) || picked.get(id) === other.id || (theirs.has(id) && !mine.has(id)),
      ),
    )
    const lineup = withoutPlayers(side.lineup, leaving)
    const kept = squadOf(lineup)
    const named = pickedFor(side.id).filter((id) => !kept.includes(id))
    const own = [...mine].filter(
      (id) => here(id) && !kept.includes(id) && !named.includes(id) && picked.get(id) !== other.id,
    )
    /*
     * Someone moved here from the other side comes with the move. One of the
     * team who sat the last match out only takes a place that is free: with a
     * loan in it, "the same teams" is the same people, not seven against five.
     */
    const moved = own.filter((id) => lastOnes.has(id))
    const room = Math.max(0, squadOf(side.lineup).length - kept.length - named.length - moved.length)
    const back = own.filter((id) => !lastOnes.has(id)).slice(0, room)
    return { ...side, lineup: joining(lineup, [...named, ...moved, ...back]) }
  }
  const rematch = proposal(
    { kind: 'rematch' },
    again(lastHome, lastAway),
    again(lastAway, lastHome),
    'none',
  )

  const outcome = outcomeOf(scoreOf(last.match, last.events))
  /* With nobody resting, "winner stays" would only be a rematch. */
  const nobodyRests = waiting.length === 0 && entrants(new Set()).length === 0
  const staying = nobodyRests
    ? []
    : outcome === 'draw'
      ? [stays('home'), stays('away')]
      : [stays(outcome)]
  /* Against the rule: the side that lost stays. Offered last. */
  const upset =
    nobodyRests || outcome === 'draw' ? [] : [stays(outcome === 'home' ? 'away' : 'home')]
  const ordered = (
    staying.length === 0
      ? [rematch, remix(), bothOut()]
      : [...staying, bothOut(), remix(), rematch, ...upset]
  ).filter((option) => option !== undefined)
  /* The day's habit goes first: what the last change of match was is the rule until it changes. */
  const habit = habitOf(played)
  const usual =
    habit === undefined || habit === 'winnerStays'
      ? undefined
      : ordered.find((option) => option.plan.kind === habit)
  return usual ? [usual, ...ordered.filter((option) => option !== usual)] : ordered
}

/** The proposal a rule and a named stayer ask for; the likeliest when neither is said. */
export function chooseProposal(
  proposals: readonly NextMatch[],
  choice: { rule?: NextRule | undefined; stays?: TeamId | undefined },
): NextMatch | undefined {
  const { rule, stays } = choice
  const kept =
    stays === undefined
      ? undefined
      : proposals.find(({ plan }) => plan.kind === 'stays' && plan.teamId === stays)
  if (kept) return kept
  if (rule === 'winnerStays') {
    const staying = proposals.find(({ plan }) => plan.kind === 'stays')
    if (staying) return staying
  } else if (rule !== undefined) {
    const asked = proposals.find(({ plan }) => plan.kind === rule)
    if (asked) return asked
  }
  return proposals[0]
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
  }
}

/** One side of the next match while it may still wait for a result. */
export type PreviewSide =
  /** A team, with the places still to be filled from whoever loses the match being played. */
  | { kind: 'team'; sheet: TeamSheet; open: number }
  /** Whoever wins the match being played. */
  | { kind: 'winner'; of: readonly [TeamSheet, TeamSheet] }

export type NextPreview = {
  /** The ways to put the next match together, the likeliest first, as the plan's picks shape them. */
  proposals: NextMatch[]
  /** The one the plan asks for. Absent with both sides by hand, or with nothing to propose. */
  chosen: NextMatch | undefined
  /** Both sides were spelled out by hand. */
  byHand: boolean
  home: PreviewSide
  away: PreviewSide
  keepAsTeams: boolean
  /** Nothing in it waits for a result: `home` and `away` are teams with no open place. */
  settled: boolean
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
  }
}

/**
 * The next match as the plan and the facts put it, resolved late. Between
 * matches it is concrete. While one is being played, "winner stays" has an
 * open side (whoever wins) and the team coming in may have open places (to be
 * filled from whoever loses); every other rule, a named stayer and sides by
 * hand are already concrete. Read tolerantly: nothing in a plan can make the
 * next match unstartable. `undefined` when there is nothing to go by (no match
 * yet, or none with lineups) and no sides by hand.
 */
export function resolveNext(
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
    ...(input.balance === undefined ? {} : { balance: input.balance }),
    ...(outsideTeamId === undefined ? {} : { outsideTeamId }),
  }
  const proposals = proposeNextMatches(rotation, overridesOf(plan))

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
    }
  }

  const chosen = chooseProposal(proposals, { rule: plan?.rule, stays: plan?.stays })
  if (!chosen) return undefined
  const concrete: NextPreview = {
    proposals,
    chosen,
    byHand: false,
    home: { kind: 'team', sheet: chosen.home, open: 0 },
    away: { kind: 'team', sheet: chosen.away, open: 0 },
    keepAsTeams: chosen.keepAsTeams,
    settled: true,
  }
  /* Only "winner stays" with nobody named to stay waits for the result. */
  if (!live || chosen.plan.kind !== 'stays' || plan?.stays !== undefined) return concrete
  const homeId = live.match.homeTeamId
  const awayId = live.match.awayTeamId
  function ifStays(teamId: TeamId): { stayer: TeamSheet; incoming: TeamSheet } | undefined {
    const option = proposals.find(
      (proposal) => proposal.plan.kind === 'stays' && proposal.plan.teamId === teamId,
    )
    if (!option) return undefined
    return option.home.id === teamId
      ? { stayer: option.home, incoming: option.away }
      : { stayer: option.away, incoming: option.home }
  }
  const first = ifStays(homeId)
  const second = ifStays(awayId)
  if (!first || !second) return concrete
  if (first.incoming.id !== second.incoming.id) return concrete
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
    chosen,
    byHand: false,
    home: { kind: 'winner', of: [first.stayer, second.stayer] },
    away: { kind: 'team', sheet, open },
    keepAsTeams: false,
    settled: false,
  }
}

/** The side of a preview someone is in, when it is a team. */
export function previewSideOf(preview: NextPreview, playerId: PlayerId): Side | undefined {
  for (const side of ['home', 'away'] as const) {
    const shown = preview[side]
    if (shown.kind === 'team' && squadOf(shown.sheet.lineup).includes(playerId)) return side
  }
  return undefined
}
