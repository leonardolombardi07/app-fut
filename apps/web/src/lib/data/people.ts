import {
  PersonId,
  PlayerId,
  codeIn,
  codeSlip,
  invitationBlock,
  peopleQueryMin,
  type Group,
  type GroupId,
  type GroupInvitation,
  type Person,
  type PersonCard,
  type PlayerCode,
} from '@repo/domain'
import { and, eq, inArray, useLiveQuery } from '@tanstack/react-db'
import { useEffect, useMemo, useState } from 'react'
import { now } from './clock'
import { useNamedQueryWhileTypingState } from './named-queries'
import { useGroups } from './queries'
import { useReady } from './subjects/ready'
import { coreSubject, useSubjectRows } from './subjects/rows'
import { useOwnSubjects } from './viewer'

const noInvitations: GroupInvitation[] = []

/** A group's invitations, as its core gives them to whoever manages its roster. */
function useInvitationsOf(groupId: GroupId, pending: boolean): GroupInvitation[] {
  useReady(coreSubject(groupId))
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

/**
 * What a search for people answers: who it found, and how to read an empty
 * answer. A code finds the one person who holds it or nobody; a text that
 * looks like a code typed wrong is never asked (`codeSlip`); a lookup over
 * the hour's budget for codes says so rather than "nobody".
 */
export type PeopleSearch = {
  people: FoundPerson[]
  /** What was asked is surely a code (it has a digit): an empty answer means nobody holds it now. */
  byCode: boolean
  slip: boolean
  limited: boolean
  /** When the hour's budget for codes opens again (epoch ms), if the API said; unknown in the prototype. */
  openAt: number | undefined
}

/** How long typing rests before the search is asked: each question counts against a budget. */
const typingRest = 300

/** Empty until two letters. The last answer stays while the next is asked. */
export function usePeopleSearch(groupId: GroupId, query: string): PeopleSearch {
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
  const slip = codeSlip(asked)
  const {
    data: answer,
    limited,
    openAt,
  } = useNamedQueryWhileTypingState(
    'findPeopleOnPage',
    asked.length >= peopleQueryMin && !slip ? { groupId, text: asked } : undefined,
  )
  const code = codeIn(asked)
  const people = useMemo(() => {
    if (asked.length < peopleQueryMin || slip || answer === undefined) return noFound
    const byId = new Map(groups.map((group) => [group.id, group]))
    const at = now()
    return answer.people.map((card) => {
      /* An API before C27.16 sent no `personId`; the card's id was the Person's for a code hit. */
      const personId = card.personId ?? PersonId.parse(card.playerId)
      return {
        ...card,
        personId,
        groups: card.groupsInCommon.flatMap((id) => {
          const group = byId.get(id)
          return group ? [group] : []
        }),
        /* An invitation is kept under the Person, whichever Player found them. */
        block:
          card.account === 'claimed'
            ? invitationBlock(invitations, { groupId, playerId: PlayerId.parse(personId) }, at)
            : undefined,
        code: card.reach === 'code' ? code : undefined,
      }
    })
  }, [asked, slip, code, answer, groupId, groups, invitations])
  return useMemo(
    /* Eight letters may be a name: only a code with a digit (every code minted since C27.16) is surely one. */
    () => ({
      people,
      byCode: code !== undefined && /\d/.test(asked),
      slip,
      limited: limited && !slip,
      openAt: limited && !slip ? openAt : undefined,
    }),
    [people, code, slip, limited, openAt],
  )
}

const noFound: FoundPerson[] = []

const noPeople: Person[] = []

/**
 * The People a group's waiting invitations ask, as its core names them to
 * whoever reads those invitations: a card (names and face) of someone who
 * may have no Player in any group yet (C27.16).
 */
export function useInvitees(groupId: GroupId): ReadonlyMap<string, Person> {
  useReady(coreSubject(groupId))
  const invitations = useInvitationsOf(groupId, true)
  const rows = useSubjectRows('people')
  const ids = useMemo(
    () => invitations.map((invitation) => invitation.personId ?? invitation.playerId),
    [invitations],
  )
  const found = useLiveQuery((q) =>
    rows === undefined || ids.length === 0
      ? undefined
      : q.from({ row: rows }).where(({ row }) => inArray(row.id, ids)),
  ).data
  return useMemo(() => new Map((found ?? noPeople).map((person) => [person.id, person])), [found])
}

/** A group's invitations still waiting for an answer, oldest first. */
export function useGroupInvitations(groupId: GroupId): GroupInvitation[] {
  return useInvitationsOf(groupId, true)
}

/** The invitations one person has not answered yet, newest first. */
export function useMyInvitations(playerId: PlayerId): GroupInvitation[] {
  useReady(...useOwnSubjects())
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
