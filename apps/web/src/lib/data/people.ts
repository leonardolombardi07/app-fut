import {
  codeIn,
  invitationBlock,
  peopleQueryMin,
  type Group,
  type GroupId,
  type GroupInvitation,
  type PersonCard,
  type PlayerCode,
  type PlayerId,
} from '@repo/domain'
import { and, eq, useLiveQuery } from '@tanstack/react-db'
import { useEffect, useMemo, useState } from 'react'
import { now } from './clock'
import { useNamedQueryWhileTyping } from './named-queries'
import { useGroups } from './queries'
import { useSubjectsReady } from './subjects/ready'
import { coreSubject, useSubjectRows } from './subjects/rows'
import { useOwnSubjects } from './viewer'

const noInvitations: GroupInvitation[] = []

/** A group's invitations, as its core gives them to whoever manages its roster. */
function useInvitationsOf(groupId: GroupId, pending: boolean): GroupInvitation[] {
  useSubjectsReady(coreSubject(groupId))
  const rows = useSubjectRows('groupInvitations')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q
            .from({ row: rows })
            .where(({ row }) =>
              pending
                ? and(eq(row.groupId, groupId), eq(row.status, 'pending'))
                : eq(row.groupId, groupId),
            )
            .orderBy(({ row }) => row.invitedAt, 'asc'),
    ).data ?? noInvitations
  )
}

/*
 * Someone outside the group is found by the API (`findPeople`), which runs
 * the domain's rule over every row and sends the cards alone: a stranger's
 * row never reaches this client. The groups in common and a waiting
 * invitation are the organizer's own rows.
 */

export type FoundPerson = PersonCard & {
  groups: Group[]
  block: 'pending' | 'declined' | undefined
  /** The code they were found by, to send with the command. */
  code: PlayerCode | undefined
}

/** How long typing rests before the search is asked: each question counts against a minute's budget. */
const typingRest = 300

/** Empty until two letters. The last answer stays while the next is asked. */
export function usePeopleSearch(groupId: GroupId, query: string): FoundPerson[] {
  const groups = useGroups()
  const invitations = useInvitationsOf(groupId, false)
  const [asked, setAsked] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => {
      setAsked(query.trim())
    }, typingRest)
    return () => {
      clearTimeout(timer)
    }
  }, [query])
  const answer = useNamedQueryWhileTyping(
    'findPeople',
    asked.length >= peopleQueryMin ? { groupId, text: asked } : undefined,
  )
  return useMemo(() => {
    if (asked.length < peopleQueryMin || answer === undefined) return []
    const byId = new Map(groups.map((group) => [group.id, group]))
    const code = codeIn(asked)
    const at = now()
    return answer.people.map((card) => ({
      ...card,
      groups: card.groupsInCommon.flatMap((id) => {
        const group = byId.get(id)
        return group ? [group] : []
      }),
      block:
        card.account === 'claimed'
          ? invitationBlock(invitations, { groupId, playerId: card.playerId }, at)
          : undefined,
      code: card.reach === 'code' ? code : undefined,
    }))
  }, [asked, answer, groupId, groups, invitations])
}

/** A group's invitations still waiting for an answer, oldest first. */
export function useGroupInvitations(groupId: GroupId): GroupInvitation[] {
  return useInvitationsOf(groupId, true)
}

/** The invitations one person has not answered yet, newest first. */
export function useMyInvitations(playerId: PlayerId): GroupInvitation[] {
  useSubjectsReady(...useOwnSubjects())
  const rows = useSubjectRows('groupInvitations')
  return (
    useLiveQuery((q) =>
      rows === undefined
        ? undefined
        : q
            .from({ row: rows })
            .where(({ row }) => and(eq(row.playerId, playerId), eq(row.status, 'pending')))
            .orderBy(({ row }) => row.invitedAt, 'desc'),
    ).data ?? noInvitations
  )
}
