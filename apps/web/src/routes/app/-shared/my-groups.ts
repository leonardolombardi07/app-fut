import { type GroupId, type QueryResult } from '@repo/domain'
import { useMemo } from 'react'
import { useNamedQueryKept, useNow } from '@/lib/data'

type Answer = QueryResult<'myGroups'>['groups'][number]

/** A group as the shell shows it: its face and the reader's role, balance and open days. */
export type MyGroup = {
  group: Pick<Answer, 'name' | 'shortName' | 'icon' | 'avatar' | 'colour' | 'timeZone'> & {
    id: GroupId
  }
  role: Answer['role']
  /** Positive: what the reader owes there. */
  myBalance: Answer['myBalance']
  /** Payment claims waiting for the reader to decide: 0 for who does not decide them. */
  toConfirm: number
  open: Answer['open']
}

type OpenSession = Answer['open'][number]

/** A little after kick-off it is still "now": someone checking on the way in still finds it. */
export const grace = 3 * 60 * 60 * 1000

const none: MyGroup[] = []

/**
 * The reader's groups in the order they joined (`myGroups`). Never takes the
 * page down: until a first answer comes, or if it cannot, there are none,
 * and it is asked again.
 */
export function useMyGroups(): MyGroup[] {
  const answer = useNamedQueryKept('myGroups', {})
  return useMemo(
    () =>
      answer?.groups.map(({ groupId, role, myBalance, toConfirm, open, ...face }) => ({
        group: { ...face, id: groupId },
        role,
        myBalance,
        toConfirm: toConfirm ?? 0,
        open,
      })) ?? none,
    [answer],
  )
}

/** Each group's earliest day still to play or being played, by this device's clock. */
export function useNextSessions(): Map<GroupId, OpenSession> {
  const mine = useMyGroups()
  const now = useNow()
  return useMemo(() => {
    const from = new Date(Date.parse(now) - grace).toISOString()
    const next = new Map<GroupId, OpenSession>()
    for (const { group, open } of mine) {
      /* Earliest first, as the answer gives them. */
      const first = open.find((session) => session.startsAt >= from)
      if (first !== undefined) next.set(group.id, first)
    }
    return next
  }, [mine, now])
}
