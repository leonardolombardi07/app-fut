import { displayName, teamRoster, type ScorerRow } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture, usePlayers } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { PlayerAvatar } from '../../../-shared/player-avatar'
import { PlayerLink } from '../../../-shared/player-peek'
import { useTeamName } from '@/lib/team-label'
import { TeamLink } from './team-link'

/**
 * The scorers in order, each with their face, their team's badge and a tap
 * to open them beside the screen: the whole row is the player's link, and the
 * team's name, raised above it, opens the team. Players tied on goals and
 * assists share a place.
 */
export function ScorerList({
  championship,
  rows,
  testId,
}: {
  championship: Championship
  rows: readonly ScorerRow[]
  testId: string
}) {
  const teamName = useTeamName()
  const players = usePlayers()
  const teamOf = new Map(
    championship.competition.teams.flatMap((team) =>
      teamRoster(team).map((playerId) => [playerId, team] as const),
    ),
  )
  return (
    <ol className="divide-y divide-border rounded-2xl border border-border" data-testid={testId}>
      {rows.map((row, index) => {
        const player = players.get(row.playerId)
        const previous = rows[index - 1]
        const shared = previous?.goals === row.goals && previous.assists === row.assists
        const place = shared ? undefined : index + 1
        const team = teamOf.get(row.playerId)
        return (
          <li
            key={row.playerId}
            className="relative flex min-h-12 items-center gap-3 px-3 py-1.5 hover:bg-surface-muted"
          >
            <span className="w-6 shrink-0 text-center font-display text-xl text-text-muted">
              {place}
            </span>
            {player ? <PlayerAvatar player={player} size="sm" zoomable={false} /> : null}
            <span className="flex min-w-0 flex-1 flex-col">
              {player ? (
                <PlayerLink
                  playerId={row.playerId}
                  testId={`scorer-${row.playerId}`}
                  className="truncate font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-action"
                >
                  {displayName(player)}
                </PlayerLink>
              ) : null}
              {team ? (
                <TeamLink
                  competition={championship.competition}
                  teamId={team.id}
                  className="relative -my-1 flex min-w-0 items-center gap-1 self-start py-1 text-xs text-text-muted"
                >
                  <TeamBadge
                    name={teamName(team)}
                    colours={team.colours}
                    picture={teamPicture(team)}
                    size="sm"
                  />
                  <span className="truncate">{teamName(team)}</span>
                </TeamLink>
              ) : null}
            </span>
            <span className="shrink-0 text-sm text-text-muted">
              <FormattedMessage id="scorers.assists" values={{ count: row.assists }} />
            </span>
            <span className="shrink-0 font-semibold">
              <FormattedMessage id="competition.scorers.goals" values={{ count: row.goals }} />
            </span>
          </li>
        )
      })}
    </ol>
  )
}
