import { type Session } from '@repo/domain'
import {
  useAskGroupFormAndBonds,
  useGroupBonds,
  useGroupForm,
  useRoster,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useSessionPlay } from './use-session-play'
import { useSquad } from '../../../-shared/use-squad'

/**
 * A screen calls it once and passes the result down. The served form and
 * bonds of the group's finished days, with tonight's games counted on the
 * device as they end (`useGroupForm`, `useGroupBonds`).
 */
export function useSessionDay(session: Session) {
  /* Form and bonds travel together, not one after the other. */
  useAskGroupFormAndBonds(session.groupId)
  const viewer = useViewer()
  const { standing, can } = useStanding(session.groupId, viewer.playerId)
  const form = useGroupForm(session.groupId)
  const roster = useRoster(session.id, session.capacity)
  const squad = useSquad(session, roster, form)
  const bonds = useGroupBonds(session.groupId, can('ties.view'))
  const play = useSessionPlay(session.id)
  return { session, viewer, standing, can, form, roster, squad, bonds, play }
}

export type SessionDay = ReturnType<typeof useSessionDay>

/** For a screen that needs nothing else of the day: the group's form, for the ratings. */
export function useSessionSquad(session: Session) {
  const form = useGroupForm(session.groupId)
  const roster = useRoster(session.id, session.capacity)
  return useSquad(session, roster, form)
}
