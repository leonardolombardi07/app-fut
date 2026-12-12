import { type GroupId, type Session } from '@repo/domain'
import { and, eq, inArray, useLiveQuery } from '@tanstack/react-db'
import { useMemo } from 'react'
import { collections } from './collections'
import { useGroupFactsKept } from './named-queries'
import { useReady } from './ready'

/**
 * A group's latest days, newest first: `waiting` until the served ones have
 * come or failed. After a failure the open days alone are given, so a form
 * still opens with what is known.
 */
export type GroupDays = { status: 'waiting' } | { status: 'ready'; sessions: Session[] }

const open: Session['status'][] = ['scheduled', 'live']

/**
 * For the forms that start from a group's latest days (the place picker,
 * scheduling a day): the days not finished yet, which the group's core holds,
 * and the latest finished ones served (`groupFacts`' first page, the question
 * the home already asks). Older days are not read: a default needs the last
 * few, not the whole history.
 */
export function useGroupDays(groupId: GroupId): GroupDays {
  useReady('sessions')
  const { data: openDays } = useLiveQuery((q) =>
    q
      .from({ row: collections().sessions })
      .where(({ row }) => and(eq(row.groupId, groupId), inArray(row.status, open))),
  )
  const facts = useGroupFactsKept(groupId)
  const finished = facts.status === 'ready' ? facts.days : undefined
  const waiting = facts.status === 'waiting'
  return useMemo((): GroupDays => {
    if (waiting) return { status: 'waiting' }
    const byId = new Map<Session['id'], Session>()
    for (const day of finished ?? []) byId.set(day.session.id, day.session)
    // The device's copy of a day is the newer one while it is open.
    for (const session of openDays) byId.set(session.id, session)
    const sessions = [...byId.values()].sort((a, b) => b.startsAt.localeCompare(a.startsAt))
    return { status: 'ready', sessions }
  }, [finished, openDays, waiting])
}
