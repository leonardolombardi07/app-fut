import { type MatchId, type TeamId } from './ids'
import { outcomeOf, scoreOf, type Match, type MatchEvent } from './match'

/*
 * Single-elimination knockout. The bracket is never stored: it is derived from
 * the seeding and the finished matches, so a corrected result corrects every
 * later round by itself. Only the matches are rows.
 */

/** Who goes through. A draw needs a decider (penalties): the latest `decider` event wins. */
export function winnerOf(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId' | 'status'>,
  events: readonly MatchEvent[],
): TeamId | undefined {
  if (match.status !== 'finished') return undefined
  return decidedWinner(match, events)
}

/** The winner on the current score and decider, whether or not the match has ended. */
export function decidedWinner(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId'>,
  events: readonly MatchEvent[],
): TeamId | undefined {
  const outcome = outcomeOf(scoreOf(match, events))
  if (outcome === 'home') return match.homeTeamId
  if (outcome === 'away') return match.awayTeamId
  const deciders = events
    .filter((event) => event.type === 'decider' && event.status === 'official')
    .sort((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq || a.id.localeCompare(b.id))
  const last = deciders.at(-1)
  return last?.type === 'decider' ? last.teamId : undefined
}

/**
 * Seed positions for a bracket of `size` (a power of two), arranged so that the
 * best seeds can only meet in the last rounds: [0, 3, 1, 2] for four teams.
 */
function seedOrder(size: number): number[] {
  let order = [0]
  while (order.length < size) {
    const doubled = order.length * 2
    order = order.flatMap((seed) => [seed, doubled - 1 - seed])
  }
  return order
}

export type BracketSlot = {
  /** 1-based round; the last round is the final. */
  round: number
  /** 0-based position within the round. */
  slot: number
  home: TeamId | undefined
  away: TeamId | undefined
  /** The team has no opponent in the first round and goes straight through. */
  bye: boolean
  match: Match | undefined
  winner: TeamId | undefined
}

/**
 * The whole bracket, round by round, from the seeding (teams in seed order,
 * best first) and whatever matches exist so far. With a team count that is not
 * a power of two, the best seeds get byes in the first round.
 */
export function deriveBracket(
  teamIds: readonly TeamId[],
  matches: readonly Match[],
  eventsByMatch: ReadonlyMap<MatchId, readonly MatchEvent[]>,
): BracketSlot[][] {
  if (teamIds.length < 2) return []
  let size = 2
  while (size < teamIds.length) size *= 2

  const bySlot = new Map<string, Match>()
  for (const match of matches) {
    if (match.context.kind !== 'competition' || match.context.slot === undefined) continue
    bySlot.set(`${match.context.round}:${match.context.slot}`, match)
  }

  const order = seedOrder(size)
  const rounds: BracketSlot[][] = []
  let previous: BracketSlot[] = []
  for (let round = 1, slots = size / 2; slots >= 1; round++, slots /= 2) {
    const current: BracketSlot[] = []
    for (let slot = 0; slot < slots; slot++) {
      const home = round === 1 ? teamIds[order[slot * 2] ?? -1] : previous[slot * 2]?.winner
      const away = round === 1 ? teamIds[order[slot * 2 + 1] ?? -1] : previous[slot * 2 + 1]?.winner
      const bye = round === 1 && (home === undefined) !== (away === undefined)
      const match = bySlot.get(`${round}:${slot}`)
      /* A stored match only counts while it is still between the teams the bracket says. */
      const current_ =
        match && match.homeTeamId === home && match.awayTeamId === away ? match : undefined
      current.push({
        round,
        slot,
        home,
        away,
        bye,
        match: current_,
        winner: bye
          ? (home ?? away)
          : current_
            ? winnerOf(current_, eventsByMatch.get(current_.id) ?? [])
            : undefined,
      })
    }
    rounds.push(current)
    previous = current
  }
  return rounds
}

export type BracketPairing = { round: number; slot: number; home: TeamId; away: TeamId }

/** Pairings whose two teams are known but which have no match yet: what to schedule next. */
export function pendingPairings(bracket: readonly BracketSlot[][]): BracketPairing[] {
  return bracket
    .flat()
    .flatMap((slot) =>
      slot.home !== undefined && slot.away !== undefined && slot.match === undefined
        ? [{ round: slot.round, slot: slot.slot, home: slot.home, away: slot.away }]
        : [],
    )
}

/** The winner of the final, once it is decided. */
export function championOf(bracket: readonly BracketSlot[][]): TeamId | undefined {
  return bracket.at(-1)?.[0]?.winner
}

/** How many rounds remain after this one: 0 is the final, 1 the semi-finals, and so on. */
export function roundsFromFinal(bracket: readonly BracketSlot[][], round: number): number {
  return bracket.length - round
}
