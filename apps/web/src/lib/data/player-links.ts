import {
  erasedRecently,
  idErased,
  unlinkNotices,
  type GroupId,
  type GroupInvitationId,
  type PersonId,
  type PlayerId,
  type PlayerLink,
  type QueryResult,
} from '@repo/domain'
import { eq, useLiveQuery } from '@tanstack/react-db'
import { useNow } from './clock'
import { useNamedQueryUnwaited, useNamedQueryWhileTyping } from './named-queries'
import { useReady } from './subjects/ready'
import { coreSubject, useSubjectRows } from './subjects/rows'
import { useOwnSubjects } from './viewer'

/*
 * Who a Player is, as the group's log of links keeps it (owner's decisions 7
 * and 8, 2026-12-12): each link, undoing and join is a line. The organizers
 * read their group's lines; a person reads the lines that name them, in the
 * group or out of it.
 */

/** The lines about one Player of a group, the one it absorbed in a join included, newest first. */
export function usePlayerLinkLog(groupId: GroupId, playerId: PlayerId): PlayerLink[] {
  /* The group's core: every line to its organizers, a member's own to them (the read rules). */
  useReady(coreSubject(groupId))
  const rows = useSubjectRows('playerLinks')
  const lines = useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q
          .from({ row: rows })
          .where(({ row }) => eq(row.groupId, groupId))
          .orderBy(({ row }) => row.at, 'desc'),
  ).data
  return (lines ?? noLines).filter(
    (line) => line.playerId === playerId || (line.kind === 'joined' && line.merged === playerId),
  )
}

/**
 * An organizer's undoing of the person's own links, for the weeks after it
 * (`unlinkNoticeDays`): their Voce says which group and who, so it never
 * goes unnoticed.
 */
export function useUnlinkNotices(personId: PersonId): Extract<PlayerLink, { kind: 'unlinked' }>[] {
  /* The person's own subject carries every line that names them, from any group. */
  useReady(...useOwnSubjects())
  const at = useNow()
  const rows = useSubjectRows('playerLinks')
  const lines = useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q.from({ row: rows }).where(({ row }) => eq(row.personId, personId)),
  ).data
  return unlinkNotices(lines ?? noLines, new Set([personId]), at)
}

/**
 * Whether an account linked to one of the group's Players was erased in the
 * last weeks (`erasedRecently`): the roster tells its organizers, never who.
 */
export function useErasedRecently(groupId: GroupId): boolean {
  useReady(coreSubject(groupId))
  const at = useNow()
  const rows = useSubjectRows('playerLinks')
  const lines = useLiveQuery((q) =>
    rows === undefined
      ? undefined
      : q.from({ row: rows }).where(({ row }) => eq(row.groupId, groupId)),
  ).data
  return erasedRecently(lines ?? noLines, at)
}

/**
 * Whether this Player shares an erased person's id (`idErased`): a claim
 * link for it is refused, so its organizers are not offered one.
 */
export function useIdErased(groupId: GroupId, playerId: PlayerId): boolean {
  return idErased(usePlayerLinkLog(groupId, playerId), playerId)
}

const noLines: PlayerLink[] = []

/**
 * What the person reads of a Player offered them before taking it: the
 * group, the name, the days and the balance, served by the API and nothing
 * more. `undefined` while it comes.
 */
export function useLinkOffer(
  invitationId: GroupInvitationId,
  // While it is answered: an invitation no longer waiting has no summary.
  answering = false,
): QueryResult<'linkOfferOnPage'> | undefined {
  return useNamedQueryUnwaited('linkOfferOnPage', { invitationId }, answering)
}

/** Two Players of a group before an organizer joins them. `undefined` while it comes or with none chosen. */
export function useJoinPreview(
  input: { groupId: GroupId; keep: PlayerId; merge: PlayerId } | undefined,
  // While the join runs: the record it removes would answer "not found".
  joining = false,
): QueryResult<'joinPreviewOnPage'> | undefined {
  return useNamedQueryUnwaited('joinPreviewOnPage', input, joining)
}

/** Players of the organizer's other groups a new Player may start from, by a name of two letters or more. */
export function useStartFromCandidates(
  groupId: GroupId,
  text: string,
): QueryResult<'startFromCandidates'>['players'] | undefined {
  const asked = text.trim()
  return useNamedQueryWhileTyping(
    'startFromCandidates',
    asked.length >= 2 ? { groupId, text: asked } : undefined,
  )?.players
}
