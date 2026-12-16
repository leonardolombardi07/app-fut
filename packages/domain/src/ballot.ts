import { z } from 'zod'
import { RankedBallot } from './best-of'
import { PollVote, type Poll } from './community'
import { type CompetitionPoll } from './competition-awards'
import { type ResourceName } from './contract'
import { CompetitionId, PlayerId, PollId, SessionId } from './ids'

/*
 * A ballot as a row of its own (C30.11): a day's poll and a championship's
 * award vote keep their ballots apart from the poll, one row per voter. A
 * poll is in one of two modes, read from the poll alone: one that stores its
 * `ballots` (or `votes`) array keeps them there, as every poll did before
 * shape 16; one that stores none keeps them as rows. Readers fold the rows of
 * a row poll into its array (`withBallots`), so everything that counts a vote
 * reads the one shape it always read, and the wire still carries the array.
 * No read rule hands a ballot row to anyone: a reader learns of a ballot
 * through its poll.
 */

/**
 * Where a ballot was cast: a pelada day's poll or a championship's award
 * vote. Named `context` as a match's is, so its group, its scope and whatever
 * hides a deleted day or championship reach it the same way.
 */
export const BallotContext = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('session'), sessionId: SessionId }),
  z.object({ kind: z.literal('competition'), competitionId: CompetitionId }),
])
export type BallotContext = z.infer<typeof BallotContext>

/** A voter of a ballot row: never a `:`, so a ballot's key splits back into its poll and voter. */
const BallotVoter = PlayerId.refine((id) => !id.includes(':'), 'A voter id has no colon')

const ballotBase = { pollId: PollId, context: BallotContext }

export const Ballot = z.discriminatedUnion('kind', [
  /** A ranked ballot: a day's best player or a championship's award. */
  z.object({
    ...ballotBase,
    kind: z.literal('ranked'),
    ...RankedBallot.shape,
    voterId: BallotVoter,
  }),
  /** One choice: a day's best goal. */
  z.object({ ...ballotBase, kind: z.literal('choice'), ...PollVote.shape, voterId: BallotVoter }),
])
export type Ballot = z.infer<typeof Ballot>

/** A ballot row's key: one per voter and poll, so voting again replaces it. */
export function ballotKey(ballot: Pick<Ballot, 'pollId' | 'voterId'>): string {
  return `${ballot.pollId}:${ballot.voterId}`
}

/** The poll a ballot row's key names (a voter id has no colon). */
export function pollOfBallotKey(key: string): string {
  return key.slice(0, key.lastIndexOf(':'))
}

/** Ballots in a stable order: the order of a row poll's array as readers get it. */
function ordered<Row extends { voterId: string }>(rows: readonly Row[]): Row[] {
  return [...rows].sort((a, b) => (a.voterId < b.voterId ? -1 : a.voterId > b.voterId ? 1 : 0))
}

function rankedOf(pollId: string, ballots: readonly Ballot[]): RankedBallot[] {
  return ordered(
    ballots.flatMap((ballot) =>
      ballot.kind === 'ranked' && ballot.pollId === pollId
        ? [{ voterId: ballot.voterId, voice: ballot.voice, ranking: ballot.ranking, at: ballot.at }]
        : [],
    ),
  )
}

/** Whether a poll keeps its ballots as rows: it stores no array of them. */
export function keepsBallotRows(poll: Poll | CompetitionPoll): boolean {
  if ('award' in poll) return poll.ballots === undefined
  return poll.kind === 'bestPlayer' ? poll.ballots === undefined : poll.votes === undefined
}

/**
 * A day's poll with its ballots in its array, from its rows when it keeps
 * them as rows; a poll that stores its array is returned as it is (its rows,
 * if any were ever written, are not its ballots).
 */
export function withBallots(poll: Poll, ballots: readonly Ballot[]): Poll {
  if (!keepsBallotRows(poll)) return poll
  if (poll.kind === 'bestPlayer') return { ...poll, ballots: rankedOf(poll.id, ballots) }
  return {
    ...poll,
    votes: ordered(
      ballots.flatMap((ballot) =>
        ballot.kind === 'choice' && ballot.pollId === poll.id
          ? [{ voterId: ballot.voterId, choiceId: ballot.choiceId }]
          : [],
      ),
    ),
  }
}

/** `withBallots` for a championship's award vote. */
export function withAwardBallots(
  poll: CompetitionPoll,
  ballots: readonly Ballot[],
): CompetitionPoll {
  return keepsBallotRows(poll) ? { ...poll, ballots: rankedOf(poll.id, ballots) } : poll
}

/**
 * Rows of `resource` with ballots folded in, where they are polls that keep
 * them as rows: the one step every reader of whole rows takes, whatever else
 * it reads. Other resources come back as they are.
 */
export function foldPollRows(
  resource: string,
  rows: readonly unknown[],
  ballots: readonly Ballot[],
): unknown[] {
  if (resource === 'polls') return (rows as Poll[]).map((poll) => withBallots(poll, ballots))
  if (resource === 'competitionPolls') {
    return (rows as CompetitionPoll[]).map((poll) => withAwardBallots(poll, ballots))
  }
  return [...rows]
}

/**
 * The resources a change feed tells for a write (C30.11, C30.12): a ballot
 * row is told as the polls it belongs to, and an application row as the open
 * calls, never by its own name. A page of a build before shape 16 or 17
 * reads the feed's `changed` against its own resource names and would refuse
 * the whole answer for a name it does not know.
 */
export function toldResources(changed: readonly ResourceName[]): ResourceName[] {
  if (!changed.includes('ballots') && !changed.includes('callApplications')) return [...changed]
  const told = new Set<ResourceName>(
    changed.filter((name) => name !== 'ballots' && name !== 'callApplications'),
  )
  if (changed.includes('ballots')) {
    told.add('polls')
    told.add('competitionPolls')
  }
  if (changed.includes('callApplications')) told.add('openCalls')
  return [...told]
}
