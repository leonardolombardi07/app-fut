import { balanceTeams, type BalancerInput, type BalancerPlayer } from './balancer'
import { stableHash } from './hash'
import { type MatchId, type PlayerId, type TeamId } from './ids'
import {
  arrangeLineup,
  sharedPlayers,
  squadOf,
  withoutPlayers,
  type Lineup,
  type TeamSize,
} from './lineup'
import {
  outcomeOf,
  participantsOf,
  scoreOf,
  sideNow,
  sideStart,
  type Match,
  type MatchEvent,
} from './match'
import { reinforcementsOf, withReinforcement } from './reinforcement'
import { type TeamSheet, wornAgainst } from './session'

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
   * The teams themselves changed (a mix), as opposed to a fixed team borrowing
   * someone for one match: the board's teams follow.
   */
  keepAsTeams: boolean
  entering: PlayerId[]
  leaving: PlayerId[]
}

export type RotationInput = {
  /** Everyone who can play now, in priority order. */
  players: readonly BalancerPlayer[]
  teams: readonly TeamSheet[]
  /** Finished matches of the session, oldest first. */
  played: readonly { match: Match; events: readonly MatchEvent[] }[]
  playersPerTeam: TeamSize
  balance?: Pick<BalancerInput, 'keepApart' | 'prefer'>
}

type Activity = { games: number; last: number }

function activityOf(played: RotationInput['played']): Map<PlayerId, Activity> {
  const activity = new Map<PlayerId, Activity>()
  played.forEach(({ match, events }, index) => {
    const { home, away } = participantsOf(match, events)
    for (const id of new Set([...home, ...away])) {
      activity.set(id, { games: (activity.get(id)?.games ?? 0) + 1, last: index })
    }
  })
  return activity
}

/**
 * Proposals for the next match, the likeliest first. Empty before the first
 * match and when the last one recorded no lineups: then teams are simply picked.
 */
export function proposeNextMatches(input: RotationInput): NextMatch[] {
  const { played, playersPerTeam } = input
  const last = played.at(-1)
  if (!last) return []
  /*
   * A side wears its team's colours now, not what it wore last time: a
   * match's own colours (other shirts in a clash) were for that match only.
   */
  function dressed(side: TeamSheet | undefined): TeamSheet | undefined {
    const team = input.teams.find((row) => row.id === side?.id)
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
  /*
   * A reforco for the day plays with their team all day, on the day's list or
   * not (someone of the group who never answered): never taken out as gone.
   */
  const lending = new Set(input.teams.flatMap((team) => reinforcementsOf(team)))
  function here(id: PlayerId): boolean {
    return byId.has(id) || lending.has(id)
  }
  const gone = new Set([...lastOnes].filter((id) => !here(id)))
  const activity = activityOf(played)
  const satOutTheEnd = new Set([...lastHome.lineup.bench, ...lastAway.lineup.bench])

  /** Who deserves a place most: rested longest, then played least, then a fair coin. */
  function byPriority(a: PlayerId, b: PlayerId): number {
    const first = activity.get(a) ?? { games: 0, last: -1 }
    const second = activity.get(b) ?? { games: 0, last: -1 }
    return (
      first.last - second.last ||
      first.games - second.games ||
      Number(satOutTheEnd.has(b)) - Number(satOutTheEnd.has(a)) ||
      stableHash(`${played.length}:${a}`) - stableHash(`${played.length}:${b}`)
    )
  }
  function isKeeper(id: PlayerId): boolean {
    return byId.get(id)?.position === 'goalkeeper'
  }
  function known(ids: readonly PlayerId[]): BalancerPlayer[] {
    return ids.flatMap((id) => byId.get(id) ?? [])
  }

  const everyone = input.players.map((player) => player.id)
  const waiting = everyone.filter((id) => !lastOnes.has(id)).sort(byPriority)
  const justPlayed = everyone.filter((id) => lastOnes.has(id)).sort(byPriority)

  /** Add up to `size` from a queue: a goalkeeper if there is none, then outfield first. */
  function topUp(
    chosen: readonly PlayerId[],
    queue: readonly PlayerId[],
    size: number,
  ): PlayerId[] {
    const result = [...chosen]
    if (result.length >= size) return result
    const free = queue.filter((id) => !result.includes(id))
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

  function proposal(
    plan: NextPlan,
    home: TeamSheet,
    away: TeamSheet,
    keepAsTeams: boolean,
  ): NextMatch {
    const overlap = new Set(sharedPlayers(home.lineup, away.lineup))
    const fairAway =
      overlap.size === 0 ? away : { ...away, lineup: withoutPlayers(away.lineup, overlap) }
    const next = new Set([...squadOf(home.lineup), ...squadOf(fairAway.lineup)])
    return {
      plan,
      home,
      away: fairAway,
      keepAsTeams,
      entering: [...next].filter((id) => !lastOnes.has(id)),
      leaving: [...lastOnes].filter((id) => !next.has(id)),
    }
  }

  /** Teams that did not just play and still have most of their people, longest rested first. */
  const rested = input.teams
    .filter((team) => team.id !== lastHome.id && team.id !== lastAway.id)
    .map((team) => ({
      team,
      members: squadOf(team.lineup).filter((id) => here(id) && !lastOnes.has(id)),
      lastPlayed: played.reduce(
        (latest, { match }, index) =>
          match.homeTeamId === team.id || match.awayTeamId === team.id ? index : latest,
        -1,
      ),
    }))
    .filter(({ members }) => members.length >= Math.ceil(playersPerTeam / 2))
    .sort((a, b) => a.lastPlayed - b.lastPlayed)

  function stays(side: 'home' | 'away'): NextMatch | undefined {
    if (!lastHome || !lastAway) return undefined
    const [staying, outgoing] = side === 'home' ? [lastHome, lastAway] : [lastAway, lastHome]
    let lineup = withoutPlayers(staying.lineup, gone)
    const size = staying.lineup.slots.length
    const challenger = rested[0]
    const busy = new Set(squadOf(lineup))
    const queue = [...waiting, ...justPlayed.filter((id) => !busy.has(id))]
    const reserved = new Set(challenger?.members)
    const spare = queue.filter((id) => !reserved.has(id))

    /* Someone left the team that stays: the first in line completes it. */
    if (lineup.slots.includes(null)) {
      const squad = squadOf(lineup)
      const filled = topUp(
        squad,
        waiting.filter((id) => !reserved.has(id)),
        size,
      )
      if (filled.length > squad.length) lineup = lineupFor(filled, size, lineup)
    }

    const taken = new Set(squadOf(lineup))
    const members = topUp(
      challenger?.members ?? [],
      spare.filter((id) => !taken.has(id)),
      challenger?.team.lineup.slots.length ?? size,
    )
    if (members.length === 0) return undefined
    const identity = challenger?.team ?? outgoing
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
      /* A reforco for the day stays one: read only while still in the lineup. */
      ...(identity.reinforcements === undefined ? {} : { reinforcements: identity.reinforcements }),
      lineup: lineupFor(
        members,
        identity.lineup.slots.length,
        challenger ? challenger.team.lineup : outgoing.lineup,
      ),
    }
    const kept = { ...staying, lineup }
    return proposal(
      { kind: 'stays', teamId: staying.id },
      side === 'home' ? kept : incoming,
      side === 'home' ? incoming : kept,
      challenger === undefined,
    )
  }

  function bothOut(): NextMatch | undefined {
    if (!lastHome || !lastAway) return undefined
    const [first, second] = rested
    if (first && second) {
      const spoken = new Set([...first.members, ...second.members])
      const queue = [...waiting, ...justPlayed].filter((id) => !spoken.has(id))
      const homeIds = topUp(first.members, queue, first.team.lineup.slots.length)
      const awayIds = topUp(
        second.members.filter((id) => !homeIds.includes(id)),
        queue.filter((id) => !homeIds.includes(id)),
        second.team.lineup.slots.length,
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
        false,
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
      true,
    )
  }

  function remix(): NextMatch | undefined {
    /* Nobody waited, everybody was in a squad: mix the benches in too. */
    if (waiting.length === 0) return balanced({ kind: 'remix' }, justPlayed)
    const queue = [...waiting, ...justPlayed]
    const keepers = queue.filter(isKeeper).slice(0, 2)
    const field = queue.filter((id) => !keepers.includes(id))
    return balanced({ kind: 'remix' }, [
      ...keepers,
      ...field.slice(0, playersPerTeam * 2 - keepers.length),
    ])
  }

  const rematch = proposal(
    { kind: 'rematch' },
    { ...lastHome, lineup: withoutPlayers(lastHome.lineup, gone) },
    { ...lastAway, lineup: withoutPlayers(lastAway.lineup, gone) },
    false,
  )
  const outcome = outcomeOf(scoreOf(last.match, last.events))
  /* With nobody resting, "winner stays" would only be a rematch. */
  const staying =
    waiting.length === 0 && rested.length === 0
      ? []
      : outcome === 'draw'
        ? [stays('home'), stays('away')]
        : [stays(outcome)]
  const ordered =
    staying.length === 0 ? [rematch, remix(), bothOut()] : [...staying, bothOut(), remix(), rematch]
  return ordered.filter((option) => option !== undefined)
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
