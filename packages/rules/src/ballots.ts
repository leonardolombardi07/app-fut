import {
  ballotKey,
  keepsBallotRows,
  withAwardBallots,
  withBallots,
  type Ballot,
  type BallotContext,
  type CompetitionPoll,
  type PlayerId,
  type Poll,
  type PollId,
  type PollVote,
  type RankedBallot,
} from '@repo/domain'
import { type Db } from './db'

/*
 * A poll's ballots, however the poll keeps them (C30.11, `ballot.ts` in
 * @repo/domain): what the vote commands and the whole-store answers read and
 * write. A poll that stores its array keeps it; one that keeps its ballots as
 * rows has one row per voter, written and removed alone, its poll row left
 * as it is. Which mode a poll is in is the poll's own: a build that reads
 * both writes each poll the way it is, so a poll is never split between an
 * array and rows.
 */

/** The ballot rows of one poll. */
function rowsOf(db: Db, pollId: string): Ballot[] {
  return db.rows('ballots').filter((ballot) => ballot.pollId === pollId)
}

/** A day's poll with its ballots in its array. */
export function pollWithBallots(db: Db, poll: Poll): Poll {
  return keepsBallotRows(poll) ? withBallots(poll, rowsOf(db, poll.id)) : poll
}

/** A championship's award vote with its ballots in its array. */
export function awardPollWithBallots(db: Db, poll: CompetitionPoll): CompetitionPoll {
  return keepsBallotRows(poll) ? withAwardBallots(poll, rowsOf(db, poll.id)) : poll
}

/**
 * Whether the stored poll keeps its ballots as rows. The poll a handler holds
 * may be the one a read handed it, its rows folded into an array: only the
 * row as stored says which mode it is in.
 */
function storedKeepsRows(db: Db, resource: 'polls' | 'competitionPolls', id: string): boolean {
  const stored = db.get(resource, id)
  return stored !== undefined && keepsBallotRows(stored)
}

/** Put or take away one voter's row: `undefined` withdraws their vote. */
function putRow(db: Db, pollId: PollId, voterId: PlayerId, row: Ballot | undefined): void {
  if (row !== undefined) {
    db.put('ballots', row)
    return
  }
  const key = ballotKey({ pollId, voterId })
  if (db.get('ballots', key) !== undefined) db.remove('ballots', key)
}

/**
 * A day's best-player vote: `ballot` replaces the voter's, `undefined`
 * withdraws it. `poll` is the poll as read, its ballots folded in.
 */
export function castDayBallot(
  db: Db,
  poll: Extract<Poll, { kind: 'bestPlayer' }>,
  voterId: PlayerId,
  ballot: RankedBallot | undefined,
): void {
  if (storedKeepsRows(db, 'polls', poll.id)) {
    const context: BallotContext = { kind: 'session', sessionId: poll.sessionId }
    putRow(
      db,
      poll.id,
      voterId,
      ballot === undefined ? undefined : { kind: 'ranked', pollId: poll.id, context, ...ballot },
    )
    return
  }
  const others = (poll.ballots ?? []).filter((held) => held.voterId !== voterId)
  db.put('polls', { ...poll, ballots: ballot === undefined ? others : [...others, ballot] })
}

/** A day's best-goal vote: `vote` replaces the voter's, `undefined` withdraws it. */
export function castDayVote(
  db: Db,
  poll: Extract<Poll, { kind: 'bestGoal' }>,
  voterId: PlayerId,
  vote: PollVote | undefined,
): void {
  if (storedKeepsRows(db, 'polls', poll.id)) {
    const context: BallotContext = { kind: 'session', sessionId: poll.sessionId }
    putRow(
      db,
      poll.id,
      voterId,
      vote === undefined ? undefined : { kind: 'choice', pollId: poll.id, context, ...vote },
    )
    return
  }
  const others = (poll.votes ?? []).filter((held) => held.voterId !== voterId)
  db.put('polls', { ...poll, votes: vote === undefined ? others : [...others, vote] })
}

/** A championship's award ballot: as `castDayBallot`. */
export function castAwardBallot(
  db: Db,
  poll: CompetitionPoll,
  voterId: PlayerId,
  ballot: RankedBallot | undefined,
): void {
  if (storedKeepsRows(db, 'competitionPolls', poll.id)) {
    const context: BallotContext = { kind: 'competition', competitionId: poll.competitionId }
    putRow(
      db,
      poll.id,
      voterId,
      ballot === undefined ? undefined : { kind: 'ranked', pollId: poll.id, context, ...ballot },
    )
    return
  }
  const others = (poll.ballots ?? []).filter((held) => held.voterId !== voterId)
  db.put('competitionPolls', {
    ...poll,
    ballots: ballot === undefined ? others : [...others, ballot],
  })
}

/**
 * The row upgrade of the release that raises `rowShape.writes` to 16
 * (C30.11): every poll that stores its ballots in its array moves them to
 * rows and stores no array, so it keeps them as rows from then on. Written
 * with the learn release and run by none (`upgrades.ts` in apps/api says
 * why): this release only reads rows. Run twice, the second finds no array.
 * Returns the resources it touched, as an upgrade does.
 */
export function ballotsToRows(db: Db): ('polls' | 'competitionPolls' | 'ballots')[] {
  /*
   * A ballot row's key ends with its voter (`ballotKey`), so a voter id with a
   * colon cannot be one. Found before anything is written, the upgrade stops
   * and, being one transaction, leaves the store as it was.
   */
  const colons = [
    ...db.rows('polls').flatMap((poll) =>
      (poll.kind === 'bestPlayer' ? (poll.ballots ?? []) : (poll.votes ?? [])).map((held) => ({
        poll: poll.id,
        voter: held.voterId,
      })),
    ),
    ...db
      .rows('competitionPolls')
      .flatMap((poll) =>
        (poll.ballots ?? []).map((held) => ({ poll: poll.id, voter: held.voterId })),
      ),
  ].filter((held) => held.voter.includes(':'))
  if (colons.length > 0) {
    throw new Error(
      `Ballots to rows: voter ids with a colon cannot key a ballot row, writing nothing: ${colons.map((held) => `${held.poll} ${held.voter}`).join('; ')}`,
    )
  }
  const touched = new Set<'polls' | 'competitionPolls' | 'ballots'>()
  for (const poll of db.rows('polls')) {
    const context: BallotContext = { kind: 'session', sessionId: poll.sessionId }
    if (poll.kind === 'bestPlayer') {
      if (poll.ballots === undefined) continue
      for (const ballot of poll.ballots) {
        db.put('ballots', { kind: 'ranked', pollId: poll.id, context, ...ballot })
      }
      const next = { ...poll }
      delete next.ballots
      db.put('polls', next)
    } else {
      if (poll.votes === undefined) continue
      for (const vote of poll.votes) {
        db.put('ballots', { kind: 'choice', pollId: poll.id, context, ...vote })
      }
      const next = { ...poll }
      delete next.votes
      db.put('polls', next)
    }
    touched.add('polls')
    touched.add('ballots')
  }
  for (const poll of db.rows('competitionPolls')) {
    if (poll.ballots === undefined) continue
    const context: BallotContext = { kind: 'competition', competitionId: poll.competitionId }
    for (const ballot of poll.ballots) {
      db.put('ballots', { kind: 'ranked', pollId: poll.id, context, ...ballot })
    }
    const next = { ...poll }
    delete next.ballots
    db.put('competitionPolls', next)
    touched.add('competitionPolls')
    touched.add('ballots')
  }
  return [...touched]
}
