import { takesPrice, type OpenCall, type Session } from '@repo/domain'
import { useMemo } from 'react'
import { useGroupOpenCalls } from '@/lib/data'

export type KeeperCall = Extract<OpenCall, { kind: 'session' }>

/**
 * The session's calls for a hired goalkeeper, newest first; closed ones last.
 * From the group's core, which its members read: a keeper from outside
 * reads theirs by query (`OutsideKeeper`).
 */
export function useKeeperCalls(session: Pick<Session, 'id' | 'groupId'>): KeeperCall[] {
  const calls = useGroupOpenCalls(session.groupId)
  const sessionId = session.id
  return useMemo(
    () =>
      calls
        .flatMap((call) =>
          call.kind === 'session' && call.sessionId === sessionId && takesPrice(call) ? [call] : [],
        )
        .sort(
          (a, b) =>
            Number(a.status === 'closed') - Number(b.status === 'closed') ||
            b.openedAt.localeCompare(a.openedAt),
        ),
    [calls, sessionId],
  )
}
