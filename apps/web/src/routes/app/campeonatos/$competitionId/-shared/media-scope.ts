import {
  GroupId,
  displayName,
  mayBeTagged,
  participantsOf,
  scoreOf,
  teamRoster,
  type PlayerId,
} from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import {
  coreSubject,
  cupSubject,
  useMemberships,
  usePlayers,
  useStanding,
  useToday,
  useViewer,
} from '@/lib/data'
import { gameRoundText } from '@/lib/competition/round-name'
import { type Championship } from '@/lib/competition/use-championship'
import { dot } from '@/lib/punctuation'
import { lineChoices, type MatchChoice, type MediaScope } from '../../../-shared/media/scope'
import { competitionTeamName } from '@/lib/team-label'

/** `undefined` for a championship with no group, which has nowhere to keep files. */
export function useChampionshipMediaScope(championship: Championship): MediaScope | undefined {
  const intl = useIntl()
  const viewer = useViewer()
  const { competition } = championship
  const groupId = competition.groupId ?? GroupId.parse('none')
  const { standing } = useStanding(groupId, viewer.playerId)
  const players = usePlayers([
    cupSubject(competition.id),
    ...(competition.groupId === undefined ? [] : [coreSubject(competition.groupId)]),
  ])
  const memberships = useMemberships(groupId)
  const today = useToday()

  return useMemo(() => {
    if (competition.groupId === undefined) return undefined
    /* A championship's media is its group's history, which the server opens to the group's people alone. */
    if (standing === 'outsider') return undefined
    function nameOf(id: PlayerId): string {
      const player = players.get(id)
      return player === undefined ? '' : displayName(player)
    }
    const stageName = new Map(competition.stages.map((stage) => [stage.id, stage.name]))
    const matches = championship.matches.flatMap((match): MatchChoice[] => {
      if (match.status === 'discarded' || match.context.kind !== 'competition') return []
      const events = championship.events.get(match.id) ?? []
      const home = championship.teams.get(match.homeTeamId)
      const away = championship.teams.get(match.awayTeamId)
      if (!home || !away) return []
      const played = championship.played(match)
      const score = scoreOf(match, events)
      const sides = participantsOf(
        match,
        events,
        new Map([
          [home.id, teamRoster(home)],
          [away.id, teamRoster(away)],
        ]),
      )
      return [
        {
          id: match.id,
          /* A knockout game by its name ("Final"), as every list of games says it. */
          name: `${stageName.get(match.context.stageId) ?? ''}${dot}${
            gameRoundText(intl, championship.view, match) ??
            intl.formatMessage({ id: 'bracket.round.number' }, { round: match.context.round })
          }`,
          summary: played
            ? intl.formatMessage(
                { id: 'media.match.summary' },
                {
                  home: competitionTeamName(intl, competition, home),
                  away: competitionTeamName(intl, competition, away),
                  homeGoals: score.home,
                  awayGoals: score.away,
                },
              )
            : intl.formatMessage(
                { id: 'media.match.versus' },
                {
                  home: competitionTeamName(intl, competition, home),
                  away: competitionTeamName(intl, competition, away),
                },
              ),
          lines: lineChoices(intl, nameOf, events),
          players: [...sides.home, ...sides.away],
          link: {
            to: '/app/campeonatos/$competitionId/jogos/$matchId',
            params: { competitionId: competition.id, matchId: match.id },
          },
        },
      ]
    })
    /* The teams' players and whoever played; with no rosters yet, the group. */
    const inIt = new Set<PlayerId>([
      ...competition.teams.flatMap(teamRoster),
      ...matches.flatMap((match) => match.players),
    ])
    const ids = inIt.size > 0 ? inIt : new Set(memberships.map((row) => row.playerId))
    const people = [...ids].filter((id) => {
      const player = players.get(id)
      return player !== undefined && mayBeTagged(player, today)
    })
    return {
      groupId: competition.groupId,
      context: { kind: 'competition', competitionId: competition.id },
      matches,
      people,
      nameOf,
      viewerId: viewer.playerId,
      standing,
    }
  }, [intl, championship, competition, players, memberships, viewer.playerId, standing, today])
}
