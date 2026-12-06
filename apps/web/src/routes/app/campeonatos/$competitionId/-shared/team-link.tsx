import { type Competition, type GroupId, type TeamId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { useStanding, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'

/** Underlined on hover, outlined on focus: a name that leads to its page. */
export const teamLinkClass =
  'rounded-md underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

type Props = {
  competition: Competition
  teamId: TeamId
  /** Laid out the same whether it links or not. */
  className?: string
  children: ReactNode
  testId?: string
}

/**
 * A championship team's badge and name, leading to the team's page in the
 * championship: its people, its games and its numbers. A real link, so it
 * opens in a new tab or is shared as one. The page is the group's only, and
 * only for a team still in the championship, as on the game page: anyone
 * else reads the same content as plain text.
 */
export function TeamLink(props: Props) {
  const { competition, teamId, className, children } = props
  if (competition.groupId === undefined || !competition.teams.some((team) => team.id === teamId)) {
    return <span className={className}>{children}</span>
  }
  return <GroupTeamLink {...props} groupId={competition.groupId} />
}

function GroupTeamLink({
  competition,
  groupId,
  teamId,
  className,
  children,
  testId,
}: Props & { groupId: GroupId }) {
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  if (standing === 'outsider') return <span className={className}>{children}</span>
  return (
    <Link
      to="/app/campeonatos/$competitionId/times/$teamId"
      params={{ competitionId: competition.id, teamId }}
      data-testid={testId ?? `team-link-${teamId}`}
      className={cn(teamLinkClass, className)}
    >
      {children}
    </Link>
  )
}
