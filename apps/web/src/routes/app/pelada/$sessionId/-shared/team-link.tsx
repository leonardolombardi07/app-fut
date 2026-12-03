import { type Session, type SessionId, type TeamId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { useSessionTeams } from '@/lib/data'
import { cn } from '@/lib/cn'
import { besideOnClick } from '../../../-shared/player-peek'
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
  onOpen,
  children,
}: {
  sessionId: SessionId
  teamId: TeamId
  pages: TeamPages | undefined
  className?: string
  /** Shows the team beside the screen instead of going to its page, for a plain click. */
  onOpen?: (() => void) | undefined
  children: ReactNode
}) {
  const linkClass =
    'rounded-lg underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text'
  if (!pages?.(teamId)) {
    /* No page to go to, but how the team played that day can still be shown beside. */
    if (onOpen === undefined) return <span className={className}>{children}</span>
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        data-testid={`team-open-${teamId}`}
        onClick={onOpen}
        className={cn(linkClass, 'text-left', className)}
      >
        {children}
      </button>
    )
  }
  return (
    <Link
      to="/app/pelada/$sessionId/times/$teamId"
      params={{ sessionId, teamId }}
      data-testid={`team-link-${teamId}`}
      onClick={besideOnClick(onOpen)}
      className={cn(linkClass, className)}
    >
      {children}
    </Link>
  )
}
