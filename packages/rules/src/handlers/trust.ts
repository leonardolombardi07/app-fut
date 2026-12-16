import { heldCalls } from '../call-applications'
/* The handlers of this area and what only they use (C22.8 step 8), moved from `backend.ts` as they were. */
import {
  aboutFacts,
  type AboutFacts,
  type GroupId,
  hiredDays,
  idErased,
  isMinorOn,
  type MatchEvent,
  type MatchId,
  noticesSeenKey,
  type PlayerId,
  pollTakesVotes,
  type ReviewAbout,
  reviewRefusal,
  type ReviewRefusal,
  type Session,
  type SessionId,
} from '@repo/domain'
import { castDayBallot, castDayVote } from '../ballots'
import { isHidden, keyedHidden } from '../deletions'
import { voicesNow } from '../organizers'
import {
  identityTraits,
  personFrom,
  personOf,
  playingTraits,
  recordOfLinked,
  without,
} from '../person-player'
import { isActor, playersOf } from '../standing'
import {
  actingIn,
  actingInCompetition,
  allow,
  type Context,
  found,
  type Handlers,
  logLink,
  playedIn,
  refuse,
  refuseTakenId,
  signedIn,
  standingOf,
} from './shared'

/** Who was at a session: present, or on the pitch in one of its finished matches. */
/**
 * Whether the signed-in actor may vote in a day's polls: a member of its
 * group, or someone whose day it is from outside (`hiredDays`: hired to play
 * it, a keeper only where the group opens the day), as who may read them
 * (the owner, 2026-12-11).
 */
function votesOnDay(ctx: Context, session: Session): boolean {
  const actor = signedIn(ctx)
  if (standingOf(ctx, session.groupId, actor) !== 'outsider') return true
  /*
   * `readerOf(db, actor).days.has(session.id)`, asked of this day alone ([k]):
   * only a call for this day can hire for it, and it sits in the day's group.
   */
  const hidden = keyedHidden(ctx.db)
  const calls = heldCalls(
    ctx.db,
    ctx.db
      .rows('openCalls')
      .filter(
        (call) =>
          call.kind === 'session' &&
          call.sessionId === session.id &&
          !isHidden('openCalls', call, hidden),
      ),
  )
  const groups = [...new Set(calls.map((call) => call.groupId))].flatMap((id) => {
    const group = ctx.db.get('groups', id)
    return group === undefined || isHidden('groups', group, hidden) ? [] : [group]
  })
  const selves = new Set<string>(playersOf(ctx.db, actor))
  selves.add(actor)
  return hiredDays({ selves, calls, groups }).has(session.id)
}

function whoWasThere(ctx: Context, sessionId: SessionId): Set<PlayerId> {
  const there = new Set<PlayerId>(
    ctx.db
      .rows('attendances')
      .filter((row) => row.sessionId === sessionId && row.answer === 'in' && row.present !== false)
      .map((row) => row.playerId),
  )
  for (const match of ctx.db.rows('matches')) {
    if (match.context.kind !== 'session' || match.context.sessionId !== sessionId) continue
    if (match.status !== 'finished') continue
    const { played } = playedIn(ctx, match)
    for (const playerId of [...played.home, ...played.away]) there.add(playerId)
  }
  return there
}

/** How many finished sessions of a group two people were both at. */
function sharedSessions(ctx: Context, groupId: GroupId, a: PlayerId, b: PlayerId): number {
  let count = 0
  for (const session of ctx.db.rows('sessions')) {
    if (session.groupId !== groupId || session.status !== 'finished') continue
    const there = whoWasThere(ctx, session.id)
    if (there.has(a) && there.has(b)) count++
  }
  return count
}

/** What a review's link says, read from the group's rows the way the screens read them. */
function reviewAboutFacts(ctx: Context, groupId: GroupId, about: ReviewAbout): AboutFacts | null {
  const sessions = ctx.db.rows('sessions').filter((row) => row.groupId === groupId)
  const present = new Map<SessionId, Set<PlayerId>>()
  if (about.kind === 'session') present.set(about.sessionId, whoWasThere(ctx, about.sessionId))
  const matches = ctx.db.rows('matches')
  const named =
    about.kind === 'match'
      ? matches.filter((match) => match.id === about.matchId)
      : about.kind === 'session'
        ? []
        : matches.filter(
            (match) =>
              match.context.kind === 'competition' &&
              match.context.competitionId === about.competitionId,
          )
  const ids = new Set(named.map((match) => match.id))
  const eventsByMatch = new Map<MatchId, MatchEvent[]>()
  for (const event of ctx.db.rows('matchEvents')) {
    if (!ids.has(event.matchId)) continue
    const list = eventsByMatch.get(event.matchId) ?? []
    list.push(event)
    eventsByMatch.set(event.matchId, list)
  }
  return aboutFacts(about, groupId, {
    present,
    sessions,
    matches: named,
    eventsByMatch,
    competitions: ctx.db.rows('competitions'),
  })
}

function refuseReview(refusal: ReviewRefusal): never {
  switch (refusal) {
    case 'self':
      return refuse('forbidden', 'You cannot review yourself')
    case 'outsider':
      return refuse('forbidden', 'Only people in the group review its players')
    case 'notInGroup':
      return refuse('notFound', 'Player is not in this group')
    case 'minor':
      return refuse('forbidden', 'Only organizers review a minor')
    case 'neverPlayedTogether':
      return refuse('forbidden', 'Review only someone you have played with')
    case 'notThere':
      return refuse('forbidden', 'Both must have taken part in what the review is about')
    case 'notFinished':
      return refuse('conflict', 'What the review is about has not finished', { id: 'notYet' })
    case 'otherGroup':
      return refuse('invalid', 'What the review is about is not of this group')
  }
}

/** The handlers of this area, spread into `handlers` in `backend.ts`. */
export const trustHandlers = {
  castVote(ctx, input) {
    const poll = found(ctx.db.get('polls', input.pollId), 'Poll')
    if (poll.kind !== 'bestGoal') refuse('invalid', 'This poll takes a ranking')
    const session = found(ctx.db.get('sessions', poll.sessionId), 'Session')
    if (!pollTakesVotes(poll, session, ctx.now))
      refuse('conflict', 'This poll is closed', { id: 'closed', subject: 'poll' })
    /* Who may vote before who they are there: someone of another group has no Player in it. */
    if (!votesOnDay(ctx, session))
      refuse('forbidden', 'Only the group and who was hired for the day vote')
    const voter = actingIn(ctx, session.groupId)
    castDayVote(
      ctx.db,
      poll,
      voter,
      input.choiceId === null ? undefined : { voterId: voter, choiceId: input.choiceId },
    )
  },
  submitBallot(ctx, input) {
    const session = found(ctx.db.get('sessions', input.sessionId), 'Session')
    /* Who may vote before who they are there: someone of another group has no Player in it. */
    if (!votesOnDay(ctx, session))
      refuse('forbidden', 'Only the group and who was hired for the day vote')
    const voter = actingIn(ctx, session.groupId)
    if (session.status !== 'finished')
      refuse('conflict', 'The session has not finished', { id: 'notYet', subject: 'session' })
    const existing = ctx.db
      .rows('polls')
      .find((poll) => poll.sessionId === session.id && poll.kind === 'bestPlayer')
    if (existing !== undefined && existing.id !== input.pollId) {
      refuse('conflict', 'The session already has a poll', { id: 'already', subject: 'poll' })
    }
    if (existing === undefined) refuseTakenId(ctx, 'polls', input.pollId)
    const poll =
      existing?.kind === 'bestPlayer'
        ? existing
        : {
            id: input.pollId,
            sessionId: session.id,
            kind: 'bestPlayer' as const,
            status: 'open' as const,
          }
    /* Past its deadline it is closed, whether or not the close is written yet. */
    if (!pollTakesVotes(poll, session, ctx.now))
      refuse('conflict', 'This poll is closed', { id: 'closed', subject: 'poll' })

    const there = whoWasThere(ctx, session.id)

    /* Organizers rank whether or not they played; players only a day they were at. */
    const voice =
      standingOf(ctx, session.groupId, signedIn(ctx)) === 'admin' ? 'organizer' : 'player'
    if (voice === 'player' && !there.has(voter)) {
      refuse('forbidden', 'Only who was at the session ranks it')
    }
    if (input.ranking.includes(voter)) refuse('invalid', 'You cannot rank yourself')
    if (input.ranking.some((playerId) => !there.has(playerId))) {
      refuse('invalid', 'Rank only who was at the session')
    }

    /* A poll opened by its first ballot stores no array: its ballots are rows (row shape 16, C30.11). */
    if (existing === undefined) ctx.db.put('polls', poll)
    castDayBallot(
      ctx.db,
      poll,
      voter,
      input.ranking.length === 0
        ? undefined
        : { voterId: voter, voice, ranking: input.ranking, at: ctx.now },
    )
  },
  closePoll(ctx, input) {
    const poll = found(ctx.db.get('polls', input.pollId), 'Poll')
    const session = found(ctx.db.get('sessions', poll.sessionId), 'Session')
    allow(ctx, session.groupId, 'session.manage')
    if (session.status !== 'finished')
      refuse('conflict', 'The session has not finished', { id: 'notYet', subject: 'session' })
    if (poll.status === 'closed') return
    /* Counted from now on with the organizers the group has now (decision 68). */
    const voices =
      poll.kind === 'bestPlayer' && ctx.open.voiceCount
        ? voicesNow(ctx.db, session.groupId)
        : undefined
    ctx.db.put('polls', { ...poll, status: 'closed', ...(voices === undefined ? {} : { voices }) })
  },
  reviewPlayer(ctx, input) {
    const reviewer = actingIn(ctx, input.groupId)
    if (ctx.db.get('reviews', input.reviewId))
      refuse('conflict', 'This review already exists', { id: 'alreadySaved' })
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    const standing = standingOf(ctx, input.groupId, signedIn(ctx))
    const about =
      input.about === undefined ? undefined : reviewAboutFacts(ctx, input.groupId, input.about)
    const refusal = reviewRefusal({
      reviewer: { id: reviewer, standing },
      player: {
        id: player.id,
        standing: standingOf(ctx, input.groupId, player.id),
        minor: isMinorOn(player, ctx.now),
      },
      /*
       * Only a player reviewer of an overall impression needs it, and it reads
       * every finished day: counted only then. A link checks both took part.
       */
      sharedSessions:
        standing === 'admin' || about !== undefined
          ? 0
          : sharedSessions(ctx, input.groupId, reviewer, player.id),
      ...(about === undefined ? {} : { about }),
    })
    if (refusal !== null) refuseReview(refusal)
    ctx.db.put('reviews', {
      id: input.reviewId,
      groupId: input.groupId,
      playerId: player.id,
      reviewerId: reviewer,
      at: ctx.now,
      ...(input.about === undefined ? {} : { about: input.about }),
      voice: standing === 'admin' ? 'organizer' : 'player',
      overall: input.overall,
      /* A review's overall is its own field: one sent inside its attributes is not kept. */
      attributes: without(input.attributes, ['overall']),
    })
  },
  withdrawReview(ctx, input) {
    const review = found(ctx.db.get('reviews', input.reviewId), 'Review')
    if (!isActor(ctx.db, signedIn(ctx), review.reviewerId)) {
      refuse('forbidden', 'Only its author takes a review back')
    }
    if (review.withdrawnAt !== undefined) return
    ctx.db.put('reviews', { ...review, withdrawnAt: ctx.now })
  },
  vouchFor(ctx, input) {
    /* Who may vouch first: an outsider has no Player there to act as, and is told why. */
    const standing = standingOf(ctx, input.groupId, signedIn(ctx))
    /* A guest cannot vouch: someone has to answer for them first. */
    if (standing !== 'admin' && standing !== 'member') refuse('forbidden', 'Only members vouch')
    const voucher = actingIn(ctx, input.groupId)
    if (voucher === input.playerId) refuse('forbidden', 'You cannot vouch for yourself')
    const already = ctx.db
      .rows('vouches')
      .some((vouch) => vouch.groupId === input.groupId && vouch.playerId === input.playerId)
    if (already) return
    refuseTakenId(ctx, 'vouches', input.vouchId)
    ctx.db.put('vouches', {
      id: input.vouchId,
      groupId: input.groupId,
      voucherId: voucher,
      playerId: input.playerId,
      at: ctx.now,
    })
  },
  claimProfile(ctx, input) {
    const player = found(ctx.db.get('players', input.playerId), 'Player')
    if (ctx.actor !== undefined && !isActor(ctx.db, ctx.actor, player.id)) {
      refuse('forbidden', 'Not your profile')
    }
    /* A Person's Player is theirs by its link (P2): its account is the Person's (P3c). */
    if (player.personId !== undefined) return
    if (player.erasureHold !== undefined)
      refuse('conflict', 'Someone is linked to this player', { id: 'linked', subject: 'player' })
    if (ctx.db.get('people', player.id) !== undefined)
      refuse('conflict', 'This id is taken', { id: 'linked', subject: 'player' })
    /*
     * A profile from before Person and Player shares its id with the person
     * who had it. Once they are erased, starting a Person here would bring
     * that id back for someone else: the group offers the Player instead.
     */
    if (idErased(ctx.db.rows('playerLinks'), player.id))
      refuse('conflict', 'This id is taken', { id: 'notNow' })
    const person = personFrom(player)
    ctx.db.put('people', person)
    if (player.groupId === undefined) {
      /* A profile made for someone (by an operator) and in no group: it becomes the Person. */
      ctx.db.remove('players', player.id)
      return
    }
    /*
     * A Player of a group's (P2): claiming it starts the Person, with its id,
     * who it says they are and how they play, and links it (the account is
     * bound to that id by the API). The group keeps its names.
     */
    ctx.db.put('players', {
      ...without(player, [...identityTraits, ...playingTraits, 'code']),
      ...recordOfLinked(player),
      personId: person.id,
      linkedAt: ctx.now,
    })
    logLink(ctx, {
      kind: 'linked',
      groupId: player.groupId,
      playerId: player.id,
      personId: person.id,
      via: 'claim',
    })
  },
  verifyIdentity(ctx, input) {
    const actor = signedIn(ctx)
    if (!isActor(ctx.db, actor, input.playerId)) refuse('forbidden', 'Not your profile')
    /* It verifies nothing: no provider is connected, so only the prototype pretends. */
    if (!ctx.simulatedChecks) refuse('simulated', 'Identity verification is not available yet')
    /* We store the result of the check, never the document: on the Person, once there is one. */
    /* Only ever the Person's (P3c): every actor has one since P3b. */
    const person = found(personOf(ctx.db, actor), 'Person')
    ctx.db.put('people', { ...person, identityVerified: true })
  },
  markNoticesSeen(ctx, input) {
    const actor = actingInCompetition(ctx, input.competitionId)
    ctx.db.put('noticesSeen', {
      id: noticesSeenKey(input.competitionId, actor),
      competitionId: input.competitionId,
      playerId: actor,
      seenAt: ctx.now,
    })
  },
} satisfies Handlers
