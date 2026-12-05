import { useNextMatch } from '@/lib/data'
import { type SessionDay } from '../use-session-day'
import { useMatchUp } from './use-match-up'

/**
 * The next match of a day being played, shared: it reads the session's stored
 * plan and every change to it is `planNextMatch`, so Times, Dia do jogo and
 * every organizer's phone show and change the same next match. The forms that
 * write a match down afterwards use `useMatchUp` alone and never read the plan.
 */
export function useLiveMatchUp(day: Pick<SessionDay, 'session' | 'play' | 'squad' | 'bonds'>) {
  const { session, play, squad, bonds } = day
  const plan = useNextMatch(session.id)
  return useMatchUp({ session, play, squad, bonds, mode: 'live', shared: { plan } })
}
