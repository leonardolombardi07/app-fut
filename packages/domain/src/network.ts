import { visibleContact, type ContactLink } from './contact'
import { type GroupId, type Instant, type PlayerId, type SessionId } from './ids'
import { isMinorOn } from './minor'
import { type AccountFacts } from './person'
import { otherPositionsOf, type Foot, type Player, type Position } from './player'
import { type Attendance, type Session } from './session'
import { reliabilityOf, type TrustProfile, type Vouch } from './trust'

/*
 * What someone outside a player's groups may learn about them: the facts an
 * entry policy asks about, and how they play. Never a group's attributes,
 * ratings, ties or money, and nothing at all about a minor.
 */

export type NetworkCard = {
  playerId: PlayerId
  /** Absent: they never said. */
  position: Position | undefined
  otherPositions: readonly Position[]
  foot: Foot | undefined
  phone: boolean
  identity: boolean
  /** Groups whose members answer for them. */
  vouches: number
  /** Days played at finished sessions, in any group. */
  days: number
  /** How many groups they have played with. */
  groups: number
  /** Show-up rate in percent across every group; `null` with no history. */
  reliability: number | null
  /** Days played in a place booked through a call: how often groups hired them. */
  booked: number
  /** What they share with the whole network. Never "who plays with me" channels. */
  contact: ContactLink[]
}

/**
 * The card as the API gives it to whoever asks by id (`networkCards`): all
 * but what the person shares with the network.
 */
export type NetworkFacts = Omit<NetworkCard, 'contact'>

type NetworkData = {
  attendances: readonly Attendance[]
  sessions: readonly Pick<Session, 'id' | 'groupId' | 'status'>[]
  vouches: readonly Pick<Vouch, 'playerId' | 'groupId'>[]
}

/**
 * The card, or `undefined` for someone who is a minor on the day of `at`, who
 * is never shown to the network.
 */
export function networkCardOf(
  player: Player,
  /** Their Person's (`accountFactsOf`), never the Player's own `account`. */
  account: AccountFacts,
  data: NetworkData,
  at: Instant,
  /** Whose rows are theirs: a Person's every linked Player (`networkSubjectOf`). Default: the one id. */
  ids: ReadonlySet<string> = new Set([player.id]),
): NetworkCard | undefined {
  if (isMinorOn(player, at)) return undefined
  const finished = new Map<SessionId, GroupId>()
  for (const session of data.sessions) {
    if (session.status === 'finished') finished.set(session.id, session.groupId)
  }
  const said = data.attendances.filter(
    (row) => ids.has(row.playerId) && row.answer === 'in' && finished.has(row.sessionId),
  )
  const played = said.filter((row) => row.present !== false)
  const groups = new Set(played.flatMap((row) => finished.get(row.sessionId) ?? []))
  const vouchers = new Set(
    data.vouches.filter((vouch) => ids.has(vouch.playerId)).map((vouch) => vouch.groupId),
  )
  return {
    playerId: player.id,
    position: player.position,
    otherPositions: otherPositionsOf(player),
    foot: player.foot,
    phone: account.claimed,
    identity: account.claimed && account.identityVerified,
    vouches: vouchers.size,
    days: played.length,
    groups: groups.size,
    reliability: reliabilityOf(said.map((row) => ({ showedUp: row.present !== false }))),
    booked: played.filter((row) => row.booked !== undefined).length,
    contact: visibleContact(player, 'network', at),
  }
}

/**
 * The facts a call's policy reads about an outsider. Games are days played:
 * a day may hold several games, so this never overstates experience.
 */
export function outsiderProfile(
  card: NetworkFacts,
  here: { vouched: boolean; hasDebt: boolean },
): TrustProfile {
  return {
    phone: card.phone,
    identity: card.identity,
    vouched: here.vouched,
    games: card.days,
    reliability: card.reliability,
    hasDebt: here.hasDebt,
  }
}
