import { type SessionId } from '@repo/domain'
import { useOpenParticipants } from '../presence/participants-side'

/**
 * The one way the Times board opens the list of who is going, from Quadro's
 * waiting column, Campo's people waiting and the empty board alike: the
 * participants panel beside the screen (to the whole screen where the board
 * owns the window).
 */
export function useParticipants(sessionId: SessionId): { open: () => void } {
  const open = useOpenParticipants(sessionId)
  return {
    open() {
      open?.()
    },
  }
}
