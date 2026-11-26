import { takesPrice, type OpenCall, type SessionId } from '@repo/domain'
import { useMemo } from 'react'
import { useOpenCalls } from '@/lib/data'

export type KeeperCall = Extract<OpenCall, { kind: 'session' }>

/** The session's calls for a hired goalkeeper, newest first; closed ones last. */
export function useKeeperCalls(sessionId: SessionId): KeeperCall[] {
  const calls = useOpenCalls()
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
