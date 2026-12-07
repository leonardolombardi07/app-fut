import { type SessionId } from '@repo/domain'
import { type ReactNode } from 'react'
import { useSessionTeams } from '@/lib/data'
import { TeamNamesProvider } from '../../../-shared/team-names'

/**
 * Every session screen wraps its body in it, the hub's and the full-screen
 * ones (campo, placar, a match) alike.
 */
export function SessionTeamNames({
  sessionId,
  children,
}: {
  sessionId: SessionId
  children: ReactNode
}) {
  const teams = useSessionTeams(sessionId)
  return <TeamNamesProvider place={{ kind: 'session', teams }}>{children}</TeamNamesProvider>
}
