import {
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
import { collections } from './collections'
import { useNamedQueryUnwaited, useNamedQueryWhileTyping } from './named-queries'
import { useReady } from './ready'

/*
 * Who a Player is, as the group's log of links keeps it (owner's decisions 7
 * and 8, 2026-12-12): each link, undoing and join is a line. The organizers
 * read their group's lines; a person reads the lines that name them, in the
 * group or out of it.
 */

/** The lines about one Player of a group, the one it absorbed in a join included, newest first. */
export function usePlayerLinkLog(groupId: GroupId, playerId: PlayerId): PlayerLink[] {
  useReady('playerLinks')
  const lines = useLiveQuery((q) =>
    q
      .from({ row: collections().playerLinks })
      .where(({ row }) => eq(row.groupId, groupId))
      .orderBy(({ row }) => row.at, 'desc'),
  ).data
  return lines.filter(
    (line) => line.playerId === playerId || (line.kind === 'joined' && line.merged === playerId),
  )
}

/**
 * An organizer's undoing of the person's own links, for the weeks after it
 * (`unlinkNoticeDays`): their Voce says which group and who, so it never
 * goes unnoticed.
 */
export function useUnlinkNotices(personId: PersonId): Extract<PlayerLink, { kind: 'unlinked' }>[] {
  useReady('playerLinks')
  const at = useNow()
  const lines = useLiveQuery((q) =>
    q.from({ row: collections().playerLinks }).where(({ row }) => eq(row.personId, personId)),
  ).data
  return unlinkNotices(lines, new Set([personId]), at)
}

/**
 * What the person reads of a Player offered them before taking it: the
 * group, the name, the days and the balance, served by the API and nothing
 * more. `undefined` while it comes.
 */
export function useLinkOffer(
  invitationId: GroupInvitationId,
  // While it is answered: an invitation no longer waiting has no summary.
  answering = false,
): QueryResult<'linkOffer'> | undefined {
  return useNamedQueryUnwaited('linkOffer', { invitationId }, answering)
}

/** Two Players of a group before an organizer joins them. `undefined` while it comes or with none chosen. */
export function useJoinPreview(
  input: { groupId: GroupId; keep: PlayerId; merge: PlayerId } | undefined,
  // While the join runs: the record it removes would answer "not found".
  joining = false,
): QueryResult<'joinPreview'> | undefined {
  return useNamedQueryUnwaited('joinPreview', input, joining)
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
