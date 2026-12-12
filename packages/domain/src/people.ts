import { z } from 'zod'
import { MemberRole, type Membership } from './group'
import { GroupId, GroupInvitationId, Instant, MembershipId, PersonId, PlayerId } from './ids'
import { isMinorOn } from './minor'
import { shownPhoto } from './photo'
import { PlayerCode, fullName, playerCodeAlphabet, playerCodeLength, type Player } from './player'

/*
 * People belong to the app, not to a group: one `Player`, a `Membership` per
 * group. So an organizer can bring into their group someone who is already in
 * the app. This file is who they may find, what they are shown of them, and
 * how that person comes in (architecture.md section 6, "One person, many
 * groups").
 */

/**
 * How an organizer came to someone outside their group:
 * - `groups`: they already share a group, so the organizer sees them there anyway.
 * - `code`: the person handed over their code.
 */
export type Reach = 'groups' | 'code'

/**
 * Whether someone may find a person, and how: only through a shared group or
 * the person's code, so a name alone never reaches a stranger. A minor is never
 * found: an adult adds them by hand or their guardian brings them.
 */
export function reachOf(input: {
  /** Groups the one searching is in. */
  viewerGroups: ReadonlySet<GroupId>
  /** Groups the person is in. */
  playerGroups: ReadonlySet<GroupId>
  player: Pick<Player, 'ageBand' | 'adultFrom' | 'code'>
  /** The code typed, if one was. */
  code?: PlayerCode | undefined
  /** Now: whoever is a minor today is not found. */
  at: Instant
}): Reach | undefined {
  if (isMinorOn(input.player, input.at)) return undefined
  for (const group of input.playerGroups) if (input.viewerGroups.has(group)) return 'groups'
  if (input.code !== undefined && input.player.code === input.code) return 'code'
  return undefined
}

/**
 * How someone already in the app comes into a group. A profile nobody claimed
 * has nobody to ask, so it is added at once. Someone with an account is asked
 * (`GroupInvitation`): a membership opens their contact to the group and lets
 * its organizers rate them, so it is theirs to accept. Anything but a known
 * guest is asked, never added.
 */
export function joinWayOf(player: Pick<Player, 'personId'>): 'now' | 'invitation' {
  /* A Person stands behind anyone with an account (P3c); a Player with none is a guest. */
  return player.personId === undefined ? 'now' : 'invitation'
}

/**
 * What an organizer is shown of someone before that person is in their group:
 * enough to recognise the right one and nothing else. Never contact, birth
 * date, country, club, body measurements, position, ratings, playstyles,
 * numbers, or the groups the two do not share.
 */
export type PersonCard = Pick<Player, 'firstName' | 'lastName' | 'nickname' | 'photo'> & {
  playerId: PlayerId
  /** Always `adult`: what web builds before C24.2 expect; a minor (`isMinorOn`) is never on a card. */
  ageBand: 'adult'
  /** Whether there is someone to ask. */
  account: 'guest' | 'claimed'
  reach: Reach
  /** Groups the organizer and the person are both in. Empty when found by code. */
  groupsInCommon: GroupId[]
}

function personCardOf(
  player: Player,
  reach: Reach,
  groupsInCommon: GroupId[],
  at: Instant,
): PersonCard {
  const photo = shownPhoto(player, at)
  return {
    playerId: player.id,
    firstName: player.firstName,
    ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
    ...(player.nickname === undefined ? {} : { nickname: player.nickname }),
    ...(photo === undefined ? {} : { photo }),
    ageBand: 'adult',
    account: player.personId === undefined ? 'guest' : 'claimed',
    reach,
    groupsInCommon,
  }
}

/** Without case or accents: "Zóio" is found by "zoio". */
function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/**
 * The code in what was typed or pasted: the code itself, however it was
 * spaced or hyphenated, or the end of a link that carries it.
 */
export function codeIn(text: string): PlayerCode | undefined {
  const whole = PlayerCode.safeParse(text.replace(/[\s-]/g, '').toUpperCase())
  if (whole.success) return whole.data
  const tail =
    text
      .trim()
      .split(/[/=#?&\s]+/)
      .at(-1) ?? ''
  const parsed = PlayerCode.safeParse(tail.replace(/-/g, '').toUpperCase())
  return parsed.success ? parsed.data : undefined
}

/**
 * A code from random numbers, one per character. The domain has no
 * randomness: the caller brings it. The real API mints codes itself.
 */
export function playerCodeFrom(numbers: readonly number[]): PlayerCode {
  let code = ''
  for (let index = 0; index < playerCodeLength; index++) {
    const number = Math.abs(Math.trunc(numbers[index] ?? 0))
    code += playerCodeAlphabet.charAt(number % playerCodeAlphabet.length)
  }
  return PlayerCode.parse(code)
}

/** "ABCD-2345": easier to read out and to type. */
export function formatPlayerCode(code: PlayerCode): string {
  const half = playerCodeLength / 2
  return `${code.slice(0, half)}-${code.slice(half)}`
}

/** A name shorter than this finds nobody: one letter would list a whole group. */
export const peopleQueryMin = 2

/** How many people a search lists; typing more narrows it. */
export const peopleSearchLimit = 20

/**
 * Who an organizer finds for a group by typing a name or a code: people with an
 * account, not in that group, whom they may reach (`reachOf`). By name, only those they share
 * another group with; by code, the one person it belongs to. Sorted by name.
 *
 * The mock runs this over every row on the client; the real API runs it and
 * returns the cards alone (architecture.md, "What the mock fakes").
 */
export function findPeople(input: {
  query: string
  viewerId: PlayerId
  /** The group they would join. */
  groupId: GroupId
  players: Iterable<Player>
  memberships: readonly Pick<Membership, 'groupId' | 'playerId'>[]
  at: Instant
}): PersonCard[] {
  const text = folded(input.query)
  if (text.length < peopleQueryMin) return []
  const words = text.split(/\s+/)
  const code = codeIn(input.query)

  const groupsOf = new Map<PlayerId, Set<GroupId>>()
  for (const { playerId, groupId } of input.memberships) {
    const groups = groupsOf.get(playerId)
    if (groups) groups.add(groupId)
    else groupsOf.set(playerId, new Set([groupId]))
  }
  const none: ReadonlySet<GroupId> = new Set()
  const viewerGroups = groupsOf.get(input.viewerId) ?? none

  const cards: PersonCard[] = []
  for (const player of input.players) {
    if (player.id === input.viewerId) continue
    /* A guest is one group's record, never shared (Person and Player, decision 6): only people with an account are found. */
    if (player.personId === undefined) continue
    const playerGroups = groupsOf.get(player.id) ?? none
    if (playerGroups.has(input.groupId)) continue
    const reach = reachOf({ viewerGroups, playerGroups, player, code, at: input.at })
    if (reach === undefined) continue
    const byCode = code !== undefined && player.code === code
    if (!byCode) {
      const names = folded(`${player.nickname ?? ''} ${fullName(player)}`)
      if (!words.every((word) => names.includes(word))) continue
    }
    cards.push(
      personCardOf(
        player,
        reach,
        [...playerGroups].filter((group) => viewerGroups.has(group)),
        input.at,
      ),
    )
  }
  return cards
    .sort((a, b) => fullName(a).localeCompare(fullName(b), 'pt-BR'))
    .slice(0, peopleSearchLimit)
}

/** A Player an organizer may start one of another group's from: who, and where. */
export type StartFromCandidate = Pick<Player, 'firstName' | 'lastName' | 'nickname' | 'photo'> & {
  playerId: PlayerId
  groupId: GroupId
}

/**
 * Who an organizer may start a Player of `groupId` from (Person and Player,
 * decision 6): the Players of every other group where they hold `roster.edit`,
 * found by name. The same Players `addPlayers` `from` accepts, so a pick is
 * never refused. Each is named and shown as that group knows them; the photo
 * as any screen shows it (`shownPhoto`). Sorted by name.
 */
export function startFromCandidates(input: {
  query: string
  /** The group the new Player joins: its own Players are not offered. */
  groupId: GroupId
  /** The groups where the one asking holds `roster.edit`. */
  organizes: ReadonlySet<GroupId>
  players: Iterable<Player>
  /** The group of a Player before P2, which names none itself. */
  groupOf: ReadonlyMap<PlayerId, GroupId>
  at: Instant
}): StartFromCandidate[] {
  const text = folded(input.query)
  if (text.length < peopleQueryMin) return []
  const words = text.split(/\s+/)
  const found: StartFromCandidate[] = []
  for (const player of input.players) {
    const groupId = player.groupId ?? input.groupOf.get(player.id)
    if (groupId === undefined || groupId === input.groupId || !input.organizes.has(groupId)) {
      continue
    }
    const names = folded(`${player.nickname ?? ''} ${fullName(player)}`)
    if (!words.every((word) => names.includes(word))) continue
    const photo = shownPhoto(player, input.at)
    found.push({
      playerId: player.id,
      groupId,
      firstName: player.firstName,
      ...(player.lastName === undefined ? {} : { lastName: player.lastName }),
      ...(player.nickname === undefined ? {} : { nickname: player.nickname }),
      ...(photo === undefined ? {} : { photo }),
    })
  }
  return found
    .sort(
      (a, b) =>
        fullName(a).localeCompare(fullName(b), 'pt-BR') || a.playerId.localeCompare(b.playerId),
    )
    .slice(0, peopleSearchLimit)
}

/**
 * A group asking someone who has an account to join it. It is not a
 * membership: until it is accepted the group sees and may do nothing more
 * with the person than before, and no roster, list or balance knows of it.
 * Rows are kept once answered, so a refusal is remembered.
 */
export const GroupInvitation = z.object({
  id: GroupInvitationId,
  groupId: GroupId,
  /**
   * Who is asked: a player. From P2 it may also name a Person (`personId`,
   * whose id fills `playerId` too, so the release before still reads it),
   * maybe offered an unlinked Player of the group to take (`linkPlayerId`;
   * docs/design/person-player.md, section 4). Read who is asked through
   * `@repo/mocks` `standing.ts`.
   */
  playerId: PlayerId,
  personId: PersonId.optional(),
  linkPlayerId: PlayerId.optional(),
  /** The membership it becomes when accepted: made by the caller, like every id. */
  membershipId: MembershipId,
  /** The role offered. The person sees it before answering. */
  role: MemberRole,
  invitedBy: PlayerId,
  invitedAt: Instant,
  status: z.enum(['pending', 'accepted', 'declined', 'withdrawn']),
  /** When it was answered or withdrawn. Absent while pending. */
  closedAt: Instant.optional(),
})
export type GroupInvitation = z.infer<typeof GroupInvitation>

/** After a refusal, how long a group waits before it may ask the same person again. */
export const reinviteAfterDays = 30

const dayMs = 24 * 60 * 60 * 1000

/**
 * Why a group may not invite someone now: it already asked and waits, or they
 * said no less than `reinviteAfterDays` ago. `undefined`: it may ask.
 */
export function invitationBlock(
  invitations: readonly Pick<GroupInvitation, 'groupId' | 'playerId' | 'status' | 'closedAt'>[],
  pair: { groupId: GroupId; playerId: PlayerId },
  now: Instant,
): 'pending' | 'declined' | undefined {
  const theirs = invitations.filter(
    (row) => row.groupId === pair.groupId && row.playerId === pair.playerId,
  )
  if (theirs.some((row) => row.status === 'pending')) return 'pending'
  const since = Date.parse(now) - reinviteAfterDays * dayMs
  const refused = theirs.some(
    (row) =>
      row.status === 'declined' && row.closedAt !== undefined && Date.parse(row.closedAt) > since,
  )
  return refused ? 'declined' : undefined
}
