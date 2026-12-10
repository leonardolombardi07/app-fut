import { awaiting, type CallRole, type OpenCall } from './community'
import { teamRoster, type Competition } from './competition'
import { type Instant, type PlayerId } from './ids'
import { isMinorOn } from './minor'
import { type Player } from './player'
import { can, type Standing } from './permissions'
import { type Session } from './session'

/*
 * Which open calls the network feed (Descobrir) offers someone: the one home
 * of the rule, asked by the `discoverFeed` query for a page and for one call.
 * It is the selection the screen made from whole lists before the feed was
 * paged. The Reforcos inbox (the calls a person answers for their group)
 * keeps its own.
 */

export type FeedCallFacts = {
  call: OpenCall
  asker: PlayerId
  /** The asker as a row: only someone who is an adult on `now` is offered anything here. */
  askerRow: Pick<Player, 'ageBand' | 'adultFrom'>
  /** The asker's standing in the call's group. */
  standing: Standing
  now: Instant
  /** The pelada behind a call for a pelada; `undefined` when it is gone. */
  session: Pick<Session, 'status' | 'startsAt'> | undefined
  /** The asker answered "in" for that pelada, in whatever group. */
  askerIn: boolean
  /** The championship behind a call for one; `undefined` when it is gone. */
  competition: Pick<Competition, 'status' | 'teams'> | undefined
}

/**
 * Whether the feed offers this call to the asker. Not a call of a group they
 * answer calls for; only while its pelada is ahead or its championship is not
 * over; only while open, unless they answered it; a pelada only to someone
 * outside its group who does not already play it; a championship only to
 * someone who does not play in it. A minor is offered nothing: the feed is
 * work from groups they are not in, which they may not take (`applyToCall`
 * refuses them too), so they do not see it.
 */
export function offeredInFeed(facts: FeedCallFacts): boolean {
  const { call, asker, standing } = facts
  if (isMinorOn(facts.askerRow, facts.now)) return false
  if (can(standing, 'call.manage')) return false
  const mine = call.applications.some((row) => row.playerId === asker)
  if (call.status !== 'open' && !mine) return false
  if (call.kind === 'session') {
    const session = facts.session
    if (session?.status !== 'scheduled' || session.startsAt <= facts.now) return false
    /* A member answers their own group's pelada there, not through the network. */
    return mine || (!facts.askerIn && standing === 'outsider')
  }
  const competition = facts.competition
  if (competition === undefined || competition.status === 'finished') return false
  if (
    call.kind === 'competitionTeam' &&
    !competition.teams.some((team) => team.id === call.teamId)
  ) {
    return false
  }
  return mine || !competition.teams.some((team) => teamRoster(team).includes(asker))
}

/** A call waiting on the asker: the group asked them first. The feed shows these apart, on top. */
export function invitesAsker(call: OpenCall, asker: PlayerId): boolean {
  return call.applications.some((row) => row.playerId === asker && awaiting(row) === 'player')
}

/** What the feed's chips narrow it to. */
export type FeedFilter = {
  kind?: 'session' | 'competition' | undefined
  role?: CallRole | undefined
}

export function passesFeedFilter(call: OpenCall, filter: FeedFilter): boolean {
  if (filter.kind === 'session' && call.kind !== 'session') return false
  if (filter.kind === 'competition' && call.kind === 'session') return false
  if (filter.role === undefined) return true
  if (call.kind === 'competitionEntry') return false
  return call.role === filter.role
}
