import { z } from 'zod'
import { GroupId, Instant, PersonId, PlayerId, PlayerLinkId } from './ids'
import { Centavos } from './money'
import { organizerUnlinkDays } from './person'

/*
 * A group's log of who its Players are (docs/design/person-player.md, section
 * 2.3; owner's decisions 7 and 8 of 2026-12-12): each time a person takes one
 * of its Players, stops being one, or two of its Players become one. Append
 * only, written by the command that made the change, never by hand. Read by
 * the group's organizers (`roster.edit`) and by the person a line names, who
 * learns from it that an organizer undid their link.
 */

const lineBase = {
  id: PlayerLinkId,
  groupId: GroupId,
  /** The Player of the group the line is about: the one kept, for a join. */
  playerId: PlayerId,
  at: Instant,
}

export const PlayerLink = z.discriminatedUnion('kind', [
  /** A person took the Player: by accepting an invitation that offered it, or by a claim link. */
  z.object({
    ...lineBase,
    kind: z.literal('linked'),
    personId: PersonId,
    via: z.enum(['invitation', 'claim']),
  }),
  /** The link ended. `by`: the organizer's Player who undid it; absent, the person did. */
  z.object({
    ...lineBase,
    kind: z.literal('unlinked'),
    personId: PersonId,
    by: PlayerId.optional(),
    /**
     * The person was erased (C27.14): the link ended with their account, for
     * good. Read as the person's own ending by a build that does not know it.
     */
    erased: z.literal(true).optional(),
  }),
  /**
   * Another Player of the group became this one (`mergePlayers`, or a link
   * that found the person already there). `merged` is gone, so the name the
   * group knew it by is kept with the line. `by`: the organizer's Player who
   * joined them; absent, the person did, by accepting (`personId`).
   */
  z.object({
    ...lineBase,
    kind: z.literal('joined'),
    merged: PlayerId,
    /** `displayName` of the Player that went: a nickname, else first and last name. */
    mergedName: z.string().trim().min(1).max(81),
    /** The N of a forgotten Player that went (`forgetPlayer`): its number is never given again. */
    mergedForgotten: z.number().int().positive().optional(),
    personId: PersonId.optional(),
    by: PlayerId.optional(),
  }),
])
export type PlayerLink = z.infer<typeof PlayerLink>
export type PlayerLinkKind = PlayerLink['kind']

/**
 * What a person reads of a Player a group offers them, before taking it
 * (owner's decision 4, 2026-12-12), and nothing more: its rows open to them
 * only once linked (read rule 2). Served by the API, by the invitation
 * (`linkOffer`) and by the claim link alike, so both doors say the same.
 */
export const LinkOfferSummary = z.object({
  groupId: GroupId,
  groupName: z.string(),
  /** The name the group knows the Player by (`displayName`). */
  name: z.string(),
  /** Days it played there, as the person's career will count them once linked. */
  days: z.number().int().nonnegative(),
  /** Its balance in the group's caixa: positive, it owes; negative, it is owed. */
  balance: Centavos,
})
export type LinkOfferSummary = z.infer<typeof LinkOfferSummary>

const dayMs = 24 * 60 * 60 * 1000

/**
 * Whole days an organizer may still undo a link made at `linkedAt`, counted
 * up: 30 on the day it was made, 0 once it is past (only the person may end
 * it then). `undefined` when no date was kept: an organizer may not undo it.
 */
export function unlinkDaysLeft(linkedAt: Instant | undefined, at: Instant): number | undefined {
  if (linkedAt === undefined) return undefined
  const left = Date.parse(linkedAt) + organizerUnlinkDays * dayMs - Date.parse(at)
  return left < 0 ? 0 : Math.ceil(left / dayMs)
}

/** Whether an organizer may still undo a link made at `linkedAt` (`unlinkPlayer`). */
export function organizerMayUnlink(linkedAt: Instant | undefined, at: Instant): boolean {
  if (linkedAt === undefined) return false
  return Date.parse(at) - Date.parse(linkedAt) <= organizerUnlinkDays * dayMs
}

/**
 * How long a person's Voce tells them an organizer undid their link: the
 * line stays theirs to read, the notice is only for the weeks after.
 */
export const unlinkNoticeDays = 30

/** The organizers' undoing of a person's links they should still be told of, newest first. */
export function unlinkNotices(
  lines: readonly PlayerLink[],
  personIds: ReadonlySet<string>,
  at: Instant,
): Extract<PlayerLink, { kind: 'unlinked' }>[] {
  const since = Date.parse(at) - unlinkNoticeDays * dayMs
  return lines
    .filter(
      (line): line is Extract<PlayerLink, { kind: 'unlinked' }> =>
        line.kind === 'unlinked' &&
        line.by !== undefined &&
        personIds.has(line.personId) &&
        Date.parse(line.at) >= since,
    )
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}
