import { type Competition, type GroupId, type Standing, type TeamId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { createContext, use, type ReactNode } from 'react'
import { useStanding, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'

/** Underlined on hover, outlined on focus: a name that leads to its page. */
export const teamLinkClass =
  'rounded-md underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

/**
 * The viewer's standing in a championship's group, read once by the screen.
 * A table or list names many teams: without it every link mounted a live
 * query of the group's memberships of its own.
 */
const LinkStanding = createContext<{ groupId: GroupId; standing: Standing } | undefined>(undefined)

/** Reads the viewer's standing once for every team link inside. */
export function TeamLinksStanding({
  groupId,
  children,
}: {
  groupId: GroupId
  children: ReactNode
}) {
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  return <LinkStanding value={{ groupId, standing }}>{children}</LinkStanding>
}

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

function GroupTeamLink(props: Props & { groupId: GroupId }) {
  const known = use(LinkStanding)
  if (known?.groupId === props.groupId) return <LinkFor {...props} standing={known.standing} />
  return <StandingTeamLink {...props} />
}

/** Outside a championship screen: the link reads the standing itself. */
function StandingTeamLink(props: Props & { groupId: GroupId }) {
  const viewer = useViewer()
  const { standing } = useStanding(props.groupId, viewer.playerId)
  return <LinkFor {...props} standing={standing} />
}

function LinkFor({
  competition,
  teamId,
  className,
  children,
  testId,
  standing,
}: Props & { standing: Standing }) {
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
