import { isPlayed, isReplayed } from './championship'
import { standingRulings, type Competition, type Ruling } from './competition'
import { type MatchId, type PlayerId, type TeamId } from './ids'
import { startersOf } from './lineup'
import { effectiveEvents, sideStart, type Match, type MatchEvent } from './match'

/*
 * Who sits out, derived from the cards of a competition's games and its
 * rulings: nothing about a suspension is stored. A suspension is served by
 * the team's next games that have a result, in the order they were played,
 * so it works when nobody logged a lineup and a postponed round changes
 * nothing. A suspended player who appears in a logged lineup is a warning,
 * never a refusal.
 */

export type SuspensionReason = 'yellows' | 'red' | 'ruling'

export type Suspension = {
  playerId: PlayerId
  teamId: TeamId
  reason: SuspensionReason
  /** The game the card was shown in. Absent for a suspension a ruling gave. */
  matchId: MatchId | undefined
  /** Games to sit out, after rulings that take some off. */
  games: number
  /** The games that served it so far, in order. */
  served: MatchId[]
  remaining: number
}

type Events = ReadonlyMap<MatchId, readonly MatchEvent[]>
const none: readonly MatchEvent[] = []

function whenOf(match: Match): string {
  return match.startedAt ?? match.scheduledAt ?? ''
}

function roundOf(match: Match): number {
  return match.context.kind === 'competition' ? match.context.round : 0
}

/** A competition's games in the order they were played or are planned. */
function inOrder(matches: readonly Match[]): Match[] {
  return [...matches].sort(
    (a, b) =>
      whenOf(a).localeCompare(whenOf(b)) || roundOf(a) - roundOf(b) || a.id.localeCompare(b.id),
  )
}

function ownGames(competition: Competition, matches: readonly Match[]): Match[] {
  return matches.filter(
    (match) =>
      match.status !== 'discarded' &&
      match.context.kind === 'competition' &&
      match.context.competitionId === competition.id,
  )
}

/** A game that serves a suspension: it happened and was not set to be replayed. */
function serves(match: Match, events: Events): boolean {
  const log = events.get(match.id) ?? none
  return isPlayed(match, log) && !isReplayed(log) && match.status !== 'live'
}

export function suspensionsOf(
  competition: Competition,
  matches: readonly Match[],
  events: Events,
  rulings: readonly Ruling[],
): Suspension[] {
  const { discipline } = competition
  const games = inOrder(ownGames(competition, matches))
  const playedOrder = games.filter((match) => serves(match, events))
  const suspensions: Omit<Suspension, 'served' | 'remaining'>[] = []
  /** Where each suspension starts: the index in `playedOrder` after which it is served. */
  const starts: number[] = []
  const yellows = new Map<PlayerId, number>()

  playedOrder.forEach((match, index) => {
    /* Cards stand even in a game that is replayed: they are conduct. */
    const cards = effectiveEvents(events.get(match.id) ?? none).flatMap((event) =>
      event.type === 'card' ? [event] : [],
    )
    const reds = cards.filter((card) => card.card === 'red')
    const sentOff = new Set<string>()
    for (const card of reds) {
      const key = `${card.teamId}/${card.playerId}`
      if (sentOff.has(key)) continue
      sentOff.add(key)
      suspensions.push({
        playerId: card.playerId,
        teamId: card.teamId,
        reason: 'red',
        matchId: match.id,
        games: discipline.redGames,
      })
      starts.push(index)
    }
    if (discipline.yellows === 0) return
    for (const card of cards) {
      /* Yellows in a game where the player saw red are part of that red. */
      if (card.card !== 'yellow' || sentOff.has(`${card.teamId}/${card.playerId}`)) continue
      const count = (yellows.get(card.playerId) ?? 0) + 1
      yellows.set(card.playerId, count)
      if (count % discipline.yellows !== 0) continue
      suspensions.push({
        playerId: card.playerId,
        teamId: card.teamId,
        reason: 'yellows',
        matchId: match.id,
        games: discipline.yellowGames,
      })
      starts.push(index)
    }
  })

  for (const ruling of standingRulings(rulings)) {
    if (ruling.competitionId !== competition.id || ruling.body.kind !== 'suspension') continue
    const { playerId, teamId, games: change } = ruling.body
    if (change > 0) {
      const before = playedOrder.filter((match) => whenOf(match) <= ruling.at).length
      suspensions.push({ playerId, teamId, reason: 'ruling', matchId: undefined, games: change })
      starts.push(before - 1)
      continue
    }
    /* Taken off the latest suspensions first. */
    let left = -change
    for (let index = suspensions.length - 1; index >= 0 && left > 0; index--) {
      const row = suspensions[index]
      if (row?.playerId !== playerId) continue
      const off = Math.min(row.games, left)
      suspensions[index] = { ...row, games: row.games - off }
      left -= off
    }
  }

  return suspensions.map((row, index) => {
    const from = starts[index] ?? -1
    const served = playedOrder
      .slice(from + 1)
      .filter((match) => match.homeTeamId === row.teamId || match.awayTeamId === row.teamId)
      .slice(0, row.games)
      .map((match) => match.id)
    return { ...row, served, remaining: row.games - served.length }
  })
}

/**
 * Players who sit out an unplayed game: a suspension with games left covers
 * the team's next unplayed games, in the order they are planned.
 */
export function suspendedIn(
  suspensions: readonly Suspension[],
  matches: readonly Match[],
  events: Events,
  match: Match,
): { teamId: TeamId; playerId: PlayerId }[] {
  return suspensions.flatMap((row) => {
    if (row.remaining <= 0) return []
    if (match.homeTeamId !== row.teamId && match.awayTeamId !== row.teamId) return []
    const ahead = inOrder(
      matches.filter(
        (other) =>
          other.status !== 'discarded' &&
          other.context.kind === 'competition' &&
          match.context.kind === 'competition' &&
          other.context.competitionId === match.context.competitionId &&
          (other.homeTeamId === row.teamId || other.awayTeamId === row.teamId) &&
          !serves(other, events),
      ),
    )
    const place = ahead.findIndex((other) => other.id === match.id)
    return place >= 0 && place < row.remaining
      ? [{ teamId: row.teamId, playerId: row.playerId }]
      : []
  })
}

/** Games where a suspended player appears in a logged lineup: a warning for the organizer. */
export function playedWhileSuspended(
  suspensions: readonly Suspension[],
  matches: readonly Match[],
  events: Events,
): { matchId: MatchId; playerId: PlayerId }[] {
  const byId = new Map(matches.map((match) => [match.id, match]))
  return suspensions.flatMap((row) =>
    row.served.flatMap((matchId) => {
      const match = byId.get(matchId)
      if (!match) return []
      const log = events.get(matchId) ?? none
      const side = match.homeTeamId === row.teamId ? 'home' : 'away'
      const start = sideStart(match, log, side)
      if (!start) return []
      const cameOn = effectiveEvents(log).some(
        (event) =>
          event.type === 'substitution' &&
          event.teamId === row.teamId &&
          (event.change.kind === 'swap' || event.change.kind === 'in') &&
          event.change.inId === row.playerId,
      )
      return startersOf(start.lineup).includes(row.playerId) || cameOn
        ? [{ matchId, playerId: row.playerId }]
        : []
    }),
  )
}
