import { type Session } from '@repo/domain'
import { useState, type ReactNode } from 'react'
import { ParticipantsSheet } from '../presence/presence'
import { type SessionDay } from '../use-session-day'

/**
 * The one way the Times board opens the list of who is going, from the waiting
 * column and from the empty board alike. Today a sheet the board renders
 * (`host`); a side panel can take its place here without touching a caller:
 * `open` keeps its shape, and `host` may become nothing.
 */
export function useParticipants({
  session,
  roster,
  manages,
}: {
  session: Session
  roster: SessionDay['roster']
  /** Whether the viewer may confirm someone who has not answered. */
  manages: boolean
}): { open: () => void; host: ReactNode } {
  const [shown, setShown] = useState(false)
  return {
    open() {
      setShown(true)
    },
    host: (
      <ParticipantsSheet
        open={shown}
        onOpenChange={setShown}
        session={session}
        roster={roster}
        manages={manages}
      />
    ),
  }
}
