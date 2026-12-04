import { type Session } from '@repo/domain'
import {
  useBonds,
  useGroupInsights,
  useRoster,
  useStanding,
  useViewer,
  type GroupInsights,
} from '@/lib/data'
import { useSessionPlay } from './use-session-play'
import { useSquad } from '../../../-shared/use-squad'

/**
 * What a screen of one session needs. A screen calls it once and passes the
 * result down, so the group's insights are computed once.
 */
export function useSessionDay(session: Session) {
  const viewer = useViewer()
  const { standing, can } = useStanding(session.groupId, viewer.playerId)
  const insights: GroupInsights = useGroupInsights(session.groupId)
  const roster = useRoster(session.id, session.capacity)
  const squad = useSquad(session, roster, insights)
  const bonds = useBonds(session.groupId, insights, can('ties.view'))
  const play = useSessionPlay(session.id)
  return { session, viewer, standing, can, insights, roster, squad, bonds, play }
}

export type SessionDay = ReturnType<typeof useSessionDay>

/**
 * The day's squad alone, for a screen that needs nothing else of the day but
 * shows the header's average level. Its one read of the group's insights.
 */
export function useSessionSquad(session: Session) {
  const insights = useGroupInsights(session.groupId)
  const roster = useRoster(session.id, session.capacity)
  return useSquad(session, roster, insights)
}
