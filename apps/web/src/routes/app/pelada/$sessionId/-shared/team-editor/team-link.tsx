import { type BoardTeam, type SessionId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'

/**
 * A team's name over its pitch, opening the team's page. Only the name links:
 * the badge, formation and menu beside it keep their own actions.
 */
export function TeamLink({ team, sessionId }: { team: BoardTeam; sessionId: SessionId }) {
  const intl = useIntl()
  return (
    <Tooltip label={intl.formatMessage({ id: 'board.team.open' }, { team: team.name })}>
      <Link
        to="/app/pelada/$sessionId/times/$teamId"
        params={{ sessionId, teamId: team.id }}
        data-no-drag
        data-testid={`team-name-${team.id}`}
        className="-mx-1 inline-flex min-h-11 max-w-full items-center rounded-md px-1 underline-offset-4 hover:underline focus-visible:underline"
      >
        <span className="truncate">{team.name}</span>
      </Link>
    </Tooltip>
  )
}
