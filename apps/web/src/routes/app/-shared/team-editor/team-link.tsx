import { type BoardTeam } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { TeamPageLink, type BoardPlace } from '../team-board/board-place'
import { useTeamName } from '@/lib/team-label'

/**
 * A team's name over its pitch, opening the team's page. Only the name links:
 * the badge, formation and menu beside it keep their own actions.
 */
export function TeamLink({ team, place }: { team: BoardTeam; place: BoardPlace }) {
  const intl = useIntl()
  const teamName = useTeamName()
  return (
    <Tooltip label={intl.formatMessage({ id: 'board.team.open' }, { team: teamName(team) })}>
      <TeamPageLink
        place={place}
        teamId={team.id}
        data-no-drag
        data-testid={`team-name-${team.id}`}
        className="-mx-1 inline-flex min-h-11 max-w-full items-center rounded-md px-1 underline-offset-4 hover:underline focus-visible:underline"
      >
        <span className="truncate">{teamName(team)}</span>
      </TeamPageLink>
    </Tooltip>
  )
}
