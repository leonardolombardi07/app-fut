import {
  creditedGoals,
  isAboutTheGame,
  timelineOf,
  type Match,
  type MatchEvent,
  type MatchMinute,
  type PlayerId,
  type Side,
} from '@repo/domain'
import { lookOf, type Look } from './event-look'

/** One thing a player did, for the match's summary. */
export type Mark = { key: string; look: Look; minute: MatchMinute | undefined }

export type PlayerMarks = { playerId: PlayerId; marks: Mark[] }

/**
 * What each player did, by side, in the order it happened: goals, own goals,
 * cards, who came on and off, and the moments they lead. An own goal is listed
 * under the side it counted for, as scoreboards do. Lines with nobody named
 * stay in the timeline only.
 */
export function marksBySide(
  match: Pick<Match, 'homeTeamId' | 'awayTeamId'>,
  events: readonly MatchEvent[],
): Record<Side, PlayerMarks[]> {
  const credited = new Map(creditedGoals(events).map((goal) => [goal.id, goal]))
  const bySide: Record<Side, Map<PlayerId, Mark[]>> = { home: new Map(), away: new Map() }
  function sideOf(teamId: string): Side | undefined {
    if (teamId === match.homeTeamId) return 'home'
    if (teamId === match.awayTeamId) return 'away'
    return undefined
  }
  function add(side: Side | undefined, playerId: PlayerId | undefined, mark: Mark): void {
    if (side === undefined || playerId === undefined) return
    const marks = bySide[side].get(playerId)
    if (marks) marks.push(mark)
    else bySide[side].set(playerId, [mark])
  }
  for (const event of timelineOf(events)) {
    const mark = { key: event.id, look: lookOf(event), minute: event.minute }
    switch (event.type) {
      case 'goal':
        add(sideOf(event.teamId), credited.get(event.id)?.scorerId ?? event.scorerId, mark)
        break
      case 'ownGoal': {
        const own = sideOf(event.teamId)
        add(own === undefined ? undefined : own === 'home' ? 'away' : 'home', event.playerId, mark)
        break
      }
      case 'card':
        add(sideOf(event.teamId), event.playerId, mark)
        break
      case 'substitution': {
        const side = sideOf(event.teamId)
        const { change } = event
        if (change.kind === 'swap' || change.kind === 'in') {
          add(side, change.inId, {
            ...mark,
            key: `${event.id}-in`,
            look: { type: 'substitution', way: 'in' },
          })
        }
        if (change.kind === 'swap' || change.kind === 'out') {
          add(side, change.outId, {
            ...mark,
            key: `${event.id}-out`,
            look: { type: 'substitution', way: 'out' },
          })
        }
        break
      }
      case 'moment':
        if (event.teamId !== undefined && !isAboutTheGame(event.kind)) {
          add(sideOf(event.teamId), event.players[0], mark)
        }
        break
    }
  }
  return {
    home: [...bySide.home].map(([playerId, marks]) => ({ playerId, marks })),
    away: [...bySide.away].map(([playerId, marks]) => ({ playerId, marks })),
  }
}
