import { z } from 'zod'
import { GroupId, Instant, OpenCallId, PlayerId, PollId, SessionId } from './ids'
import { Centavos } from './money'
import { EntryRule } from './trust'

/** In-app polls after a session: best player, best goal. */
export const Poll = z.object({
  id: PollId,
  sessionId: SessionId,
  kind: z.enum(['bestPlayer', 'bestGoal']),
  status: z.enum(['open', 'closed']),
  votes: z.array(z.object({ voterId: PlayerId, choiceId: PlayerId })),
})
export type Poll = z.infer<typeof Poll>

export type PollTally = { choiceId: PlayerId; votes: number }

/** Votes per choice, most voted first. One vote per voter: the last one counts. */
export function tallyPoll(poll: Pick<Poll, 'votes'>): PollTally[] {
  const latest = new Map<PlayerId, PlayerId>()
  for (const vote of poll.votes) latest.set(vote.voterId, vote.choiceId)
  const counts = new Map<PlayerId, number>()
  for (const choiceId of latest.values()) counts.set(choiceId, (counts.get(choiceId) ?? 0) + 1)
  return [...counts]
    .map(([choiceId, votes]) => ({ choiceId, votes }))
    .sort((a, b) => b.votes - a.votes || a.choiceId.localeCompare(b.choiceId))
}

/**
 * A group asks the network to fill a gap in one session. Applicants are checked
 * against the call's own entry policy; outsiders see only this session.
 */
export const OpenCall = z.object({
  id: OpenCallId,
  groupId: GroupId,
  sessionId: SessionId,
  role: z.enum(['goalkeeper', 'outfield']),
  spots: z.number().int().positive(),
  /** What the group pays a hired goalkeeper, when it does. */
  pays: Centavos.optional(),
  policy: EntryRule,
  status: z.enum(['open', 'filled', 'closed']),
  applications: z.array(
    z.object({
      playerId: PlayerId,
      status: z.enum(['pending', 'accepted', 'declined']),
      at: Instant,
    }),
  ),
})
export type OpenCall = z.infer<typeof OpenCall>

export function spotsLeft(call: Pick<OpenCall, 'spots' | 'applications'>): number {
  const accepted = call.applications.filter((application) => application.status === 'accepted')
  return Math.max(0, call.spots - accepted.length)
}

/** One teammate's anonymous rating of another within a group, 1 to 5. */
export const PeerRating = z.object({
  groupId: GroupId,
  raterId: PlayerId,
  playerId: PlayerId,
  value: z.number().min(1).max(5).multipleOf(0.5),
})
export type PeerRating = z.infer<typeof PeerRating>
