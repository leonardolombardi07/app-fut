import { type Session, type SessionId, type TeamId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { useSessionTeams } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useSessionAccess } from './use-session-access'

/** Whether a team has a page this person may open. */
export type TeamPages = (teamId: TeamId) => boolean

/**
 * Which teams lead to their page: the session's teams as they are now, and
 * only for the group, whose page it is. A side whose team was mixed away
 * since has no page left, so it stays plain text.
 */
export function useTeamPages(session: Session): TeamPages {
  const teams = useSessionTeams(session.id)
  const member = useSessionAccess(session) === 'member'
  const ids = useMemo(() => new Set<TeamId>(teams.map((team) => team.id)), [teams])
  return function hasPage(teamId) {
    return member && ids.has(teamId)
  }
}

/**
 * A team's badge and name leading to its page in the pelada, or the same
 * content as plain text where there is no page to go to.
 */
export function TeamLink({
  sessionId,
  teamId,
  pages,
  className,
  children,
}: {
  sessionId: SessionId
  teamId: TeamId
  pages: TeamPages | undefined
  className?: string
  children: ReactNode
}) {
  if (!pages?.(teamId)) return <span className={className}>{children}</span>
  return (
    <Link
      to="/app/pelada/$sessionId/times/$teamId"
      params={{ sessionId, teamId }}
      data-testid={`team-link-${teamId}`}
      className={cn(
        'rounded-lg underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text',
        className,
      )}
    >
      {children}
    </Link>
  )
}
