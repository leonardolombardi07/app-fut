import {
  displayName,
  type Competition,
  type PlayerId,
  type RulingBody,
  type TeamId,
} from '@repo/domain'
import { useCallback } from 'react'
import { useIntl } from 'react-intl'
import { coreSubject, cupSubject, usePlayers } from '@/lib/data'
import { competitionTeamNameById } from '@/lib/team-label'

/** A ruling in words, the same in the rulings list and in the history. */
export function useDescribeRuling(competition: Competition): (body: RulingBody) => string {
  const intl = useIntl()
  const players = usePlayers([
    cupSubject(competition.id),
    ...(competition.groupId === undefined ? [] : [coreSubject(competition.groupId)]),
  ])
  return useCallback(
    (body: RulingBody) => {
      function team(id: TeamId): string {
        return competitionTeamNameById(intl, competition, id)
      }
      function player(id: PlayerId): string {
        const row = players.get(id)
        return row ? displayName(row) : ''
      }
      switch (body.kind) {
        case 'withdrawal':
          return intl.formatMessage(
            { id: 'ruling.withdrawal' },
            { team: team(body.teamId), rule: body.rule },
          )
        case 'points':
          return intl.formatMessage(
            { id: 'ruling.points' },
            { team: team(body.teamId), points: body.points },
          )
        case 'lots':
          return intl.formatMessage(
            { id: 'ruling.lots' },
            { teams: intl.formatList(body.order.map(team)) },
          )
        case 'suspension':
          return intl.formatMessage(
            { id: 'ruling.suspension' },
            { player: player(body.playerId), team: team(body.teamId), games: body.games },
          )
        case 'lateEntry':
          return intl.formatMessage(
            { id: 'ruling.lateEntry' },
            { player: player(body.playerId), team: team(body.teamId) },
          )
        case 'void':
          return intl.formatMessage({ id: 'ruling.void' })
      }
    },
    [competition, intl, players],
  )
}
