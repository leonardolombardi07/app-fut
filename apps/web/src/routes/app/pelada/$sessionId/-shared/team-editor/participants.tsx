import { type SessionId } from '@repo/domain'
import { useOpenParticipants } from '../presence/participants-side'

/** The one way the Times board opens the list of who is going. */
export function useParticipants(sessionId: SessionId): { open: () => void } {
  const open = useOpenParticipants(sessionId)
  return {
    open() {
      open?.()
    },
  }
}
