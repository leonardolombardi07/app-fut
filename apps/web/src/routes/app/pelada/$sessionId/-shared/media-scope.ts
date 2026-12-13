import {
  displayName,
  mayBeTagged,
  participantsOf,
  scoreOf,
  sideStart,
  type PlayerId,
  type Session,
} from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import {
  coreSubject,
  daySubject,
  useAttendances,
  useMemberships,
  usePlayers,
  useStanding,
  useToday,
  useViewer,
} from '@/lib/data'
import { lineChoices, type MatchChoice, type MediaScope } from '../../../-shared/media/scope'
import { type SessionPlay } from './use-session-play'
import { sideName } from '@/lib/team-label'

/** Read from what the day already loaded. */
export function useSessionMediaScope(session: Session, play: SessionPlay): MediaScope {
  const intl = useIntl()
  const viewer = useViewer()
  const { standing } = useStanding(session.groupId, viewer.playerId)
  const players = usePlayers([daySubject(session.id), coreSubject(session.groupId)])
  const memberships = useMemberships(session.groupId)
  const attendances = useAttendances(session.id)
  const today = useToday()

  return useMemo(() => {
    function nameOf(id: PlayerId): string {
      const player = players.get(id)
      return player === undefined ? '' : displayName(player)
    }
    const matches = play.matches.flatMap((match, index): MatchChoice[] => {
      const events = play.eventsByMatch.get(match.id) ?? []
      const home = sideStart(match, events, 'home')
      const away = sideStart(match, events, 'away')
      if (!home || !away) return []
      const score = scoreOf(match, events)
      const sides = participantsOf(match, events)
      return [
        {
          id: match.id,
          name: intl.formatMessage({ id: 'match.title' }, { number: index + 1 }),
          summary:
            match.status === 'scheduled'
              ? intl.formatMessage(
                  { id: 'media.match.versus' },
                  { home: sideName(intl, home), away: sideName(intl, away) },
                )
              : intl.formatMessage(
                  { id: 'media.match.summary' },
                  {
                    home: sideName(intl, home),
                    away: sideName(intl, away),
                    homeGoals: score.home,
                    awayGoals: score.away,
                  },
                ),
          lines: lineChoices(intl, nameOf, events),
          players: [...sides.home, ...sides.away],
          link: {
            to: '/app/pelada/$sessionId/partidas/$matchId',
            params: { sessionId: session.id, matchId: match.id },
          },
        },
      ]
    })
    /*
     * Whoever came and whoever played, adults only: nobody else is named in a
     * picture. A day logged without either falls back to the group.
     */
    const came = new Set<PlayerId>([
      ...attendances.filter((row) => row.answer === 'in').map((row) => row.playerId),
      ...matches.flatMap((match) => match.players),
    ])
    const ids = came.size > 0 ? came : new Set(memberships.map((row) => row.playerId))
    const people = [...ids].filter((id) => {
      const player = players.get(id)
      return player !== undefined && mayBeTagged(player, today)
    })
    return {
      groupId: session.groupId,
      context: { kind: 'session', sessionId: session.id },
      matches,
      people,
      nameOf,
      viewerId: viewer.playerId,
      standing,
    }
  }, [intl, players, memberships, attendances, play, session, viewer.playerId, standing, today])
}
