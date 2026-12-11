import { squadOf, type BoardPick, type BoardTeam, type TeamId } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

/**
 * "Tambem em": the selected player also in another team, the pitch view's
 * counterpart of the board's card menu. A pelada's board only: a player may
 * play for two of its teams.
 */
export function ShareTo({
  pick,
  teams,
  onShare,
}: {
  pick: BoardPick
  teams: readonly BoardTeam[]
  onShare: (pick: BoardPick, teamId: TeamId) => void
}) {
  const teamName = useTeamName()
  if (pick.teamId === null) return null
  const open = teams.filter((team) => !squadOf(team.lineup).includes(pick.playerId))
  if (open.length === 0) return null
  return (
    <div className="flex flex-col gap-1.5" data-testid="board-selection-share">
      <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="board.shareTo" />
      </p>
      <div className="flex flex-wrap gap-1.5">
        {open.map((team) => (
          <Button
            key={team.id}
            variant="secondary"
            size="sm"
            className="max-md:min-h-11"
            data-testid={`share-${team.id}`}
            onClick={() => {
              onShare(pick, team.id)
            }}
          >
            <TeamMark team={team} name={teamName(team)} size="sm" zoomable={false} />
            {teamName(team)}
          </Button>
        ))}
      </div>
    </div>
  )
}
