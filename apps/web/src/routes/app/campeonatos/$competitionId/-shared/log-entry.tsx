import {
  type CompetitionId,
  displayName,
  type LogEntry,
  type MatchId,
  type PlayerId,
  type StageId,
  type TeamId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { coreSubject, cupSubject, usePlayers } from '@/lib/data'
import { useDescribeRuling } from '@/lib/competition/describe-ruling'
import { type Championship } from '@/lib/competition/use-championship'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { PlayerLink } from '../../../-shared/player-peek'
import { teamLinkClass } from './team-link'

/** Words for each kind of entry, read from its data: the screen, not the server, writes them. */
export function useDescribeEntry(championship: Championship) {
  const teamName = useTeamName()
  const intl = useIntl()
  const describeRuling = useDescribeRuling(championship.competition)
  const players = usePlayers([
    cupSubject(championship.competition.id),
    ...(championship.competition.groupId === undefined
      ? []
      : [coreSubject(championship.competition.groupId)]),
  ])
  const { matches, teams, competition } = championship
  function game(matchId: MatchId): string {
    const match = matches.find((row) => row.id === matchId)
    if (!match) return intl.formatMessage({ id: 'log.unknownGame' })
    return `${teamNameById(teamName, teams, match.homeTeamId)} ${versus} ${teamNameById(teamName, teams, match.awayTeamId)}`
  }
  function teamList(ids: readonly TeamId[]): string {
    return intl.formatList(ids.map((id) => teamNameById(teamName, teams, id)))
  }
  function playerList(ids: readonly PlayerId[]): string {
    return intl.formatList(
      ids.map((id) => {
        const player = players.get(id)
        return player ? displayName(player) : intl.formatMessage({ id: 'log.unknownPlayer' })
      }),
    )
  }
  function stageList(ids: readonly StageId[]): string {
    return intl.formatList(
      ids.map(
        (id) =>
          competition.stages.find((stage) => stage.id === id)?.name ??
          intl.formatMessage({ id: 'log.unknownStage' }),
      ),
    )
  }
  function words(entry: LogEntry): { title: string; details: string[] } {
    const { body } = entry
    switch (body.kind) {
      case 'created':
        return { title: intl.formatMessage({ id: 'log.created' }), details: [] }
      case 'teams':
        return {
          title: intl.formatMessage({ id: 'log.teams' }),
          details: [
            ...(body.added.length > 0
              ? [intl.formatMessage({ id: 'log.teams.added' }, { teams: teamList(body.added) })]
              : []),
            ...(body.removed.length > 0
              ? [intl.formatMessage({ id: 'log.teams.removed' }, { teams: teamList(body.removed) })]
              : []),
            ...(body.edited.length > 0
              ? [intl.formatMessage({ id: 'log.teams.edited' }, { teams: teamList(body.edited) })]
              : []),
          ],
        }
      case 'players':
        return {
          title: intl.formatMessage({ id: 'log.players' }),
          details: [
            ...(body.added.length > 0
              ? [
                  intl.formatMessage(
                    { id: 'log.players.added' },
                    { players: playerList(body.added) },
                  ),
                ]
              : []),
            ...(body.removed.length > 0
              ? [
                  intl.formatMessage(
                    { id: 'log.players.removed' },
                    { players: playerList(body.removed) },
                  ),
                ]
              : []),
          ],
        }
      case 'planned':
        return {
          title: intl.formatMessage({ id: 'log.planned' }, { count: body.changes.length }),
          details: body.changes.map((change) =>
            intl.formatMessage(
              { id: 'log.planned.row' },
              {
                game: game(change.matchId),
                parts: intl.formatList(
                  change.parts.map((part) => intl.formatMessage({ id: `log.part.${part}` })),
                ),
              },
            ),
          ),
        }
      case 'gameAdded':
        return {
          title: intl.formatMessage({ id: 'log.gameAdded' }, { game: game(body.matchId) }),
          details: [],
        }
      case 'result':
        return {
          title: intl.formatMessage({ id: 'log.result' }, { game: game(body.matchId) }),
          details: [],
        }
      case 'walkover':
        return {
          title: intl.formatMessage(
            { id: 'log.walkover' },
            { game: game(body.matchId), absent: body.absent },
          ),
          details: [],
        }
      case 'abandoned':
        return {
          title: intl.formatMessage(
            { id: 'log.abandoned' },
            { game: game(body.matchId), decision: body.decision },
          ),
          details: [],
        }
      case 'voided':
        return {
          title: intl.formatMessage({ id: 'log.voided' }, { game: game(body.matchId) }),
          details: [],
        }
      case 'discarded':
        return {
          title: intl.formatMessage({ id: 'log.discarded' }, { game: game(body.matchId) }),
          details: [],
        }
      case 'restored':
        return {
          title: intl.formatMessage({ id: 'log.restored' }, { game: game(body.matchId) }),
          details: [],
        }
      case 'ruling':
        return {
          title: intl.formatMessage({ id: 'log.ruling' }, { ruling: describeRuling(body.body) }),
          details: [],
        }
      case 'stages':
        return {
          title: intl.formatMessage({ id: 'log.stages' }),
          details: [
            ...(body.added.length > 0
              ? [intl.formatMessage({ id: 'log.stages.added' }, { stages: stageList(body.added) })]
              : []),
            ...(body.removed.length > 0
              ? [
                  intl.formatMessage(
                    { id: 'log.stages.removed' },
                    { stages: stageList(body.removed) },
                  ),
                ]
              : []),
            ...(body.edited.length > 0
              ? [
                  intl.formatMessage(
                    { id: 'log.stages.edited' },
                    { stages: stageList(body.edited) },
                  ),
                ]
              : []),
          ],
        }
      case 'settings':
        return {
          title: intl.formatMessage(
            { id: 'log.settings' },
            {
              parts: intl.formatList(
                body.parts.map((part) => intl.formatMessage({ id: 'change.settings' }, { part })),
              ),
            },
          ),
          details: [],
        }
      case 'season':
        return {
          title: intl.formatMessage({ id: 'log.season' }, { season: body.season }),
          details: [],
        }
    }
  }
  /* The author is looked up here so a line needs no players query of its own. */
  return function describe(entry: LogEntry) {
    return { ...words(entry), author: players.get(entry.by) }
  }
}

export function LogLine({
  entry,
  describe,
  competitionId,
}: {
  entry: LogEntry
  describe: ReturnType<typeof useDescribeEntry>
  competitionId: CompetitionId
}) {
  const format = useFormat()
  const intl = useIntl()
  const { title, details, author } = describe(entry)
  const matchId = 'matchId' in entry.body ? entry.body.matchId : undefined
  return (
    <li
      className={cn(
        'relative flex flex-col gap-0.5 px-3 py-3',
        matchId !== undefined && 'hover:bg-surface-muted',
      )}
      data-testid={`log-${entry.body.kind}`}
    >
      {matchId === undefined ? (
        <span className="font-semibold">{title}</span>
      ) : (
        <Link
          to="/app/campeonatos/$competitionId/jogos/$matchId"
          params={{ competitionId, matchId }}
          className="font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-action"
        >
          {title}
        </Link>
      )}
      {details.map((line) => (
        <span key={line} className="text-sm">
          {line}
        </span>
      ))}
      <span className="text-xs text-text-muted">
        <FormattedMessage
          id="history.by"
          values={{
            who: author ? (
              <PlayerLink playerId={author.id} className={cn('relative', teamLinkClass)}>
                {displayName(author)}
              </PlayerLink>
            ) : (
              ''
            ),
            when: `${format.shortDay(entry.at)}${space}${intl.formatTime(entry.at)}`,
          }}
        />
      </span>
    </li>
  )
}
