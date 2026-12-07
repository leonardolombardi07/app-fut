import { useNextMatch, useRotationRules } from '@/lib/data'
import { type SessionDay } from '../use-session-day'
import { useMatchUp } from './use-match-up'

/**
 * The next match of a day being played, shared through the session's stored
 * plan. The day's rules (its own, else its group's) are read here, so the
 * forms that write a match down afterwards (`useMatchUp` alone) read neither.
 */
export function useLiveMatchUp(day: Pick<SessionDay, 'session' | 'play' | 'squad' | 'bonds'>) {
  const { session, play, squad, bonds } = day
  const plan = useNextMatch(session.id)
  const rules = useRotationRules(session)
  return useMatchUp({ session, play, squad, bonds, mode: 'live', shared: { plan }, rules })
}
