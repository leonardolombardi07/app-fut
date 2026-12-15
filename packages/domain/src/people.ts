import { z } from 'zod'
import { MemberRole, type Membership } from './group'
import { GroupId, GroupInvitationId, Instant, MembershipId, PersonId, PlayerId } from './ids'
import { isMinorOn } from './minor'
import { shownPhoto } from './photo'
import { PlayerCode, fullName, playerCodeAlphabet, playerCodeLength, type Player } from './player'
import { type Person } from './person'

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
  /** The Person's id, as an invitation keeps it (`GroupInvitation.playerId`) and `inviteToGroup` takes it. */
  playerId: PlayerId
  /** Who they are, the same in every group: what a waiting invitation is compared with. */
  personId: PersonId
  /** Always `adult`: what web builds before C24.2 expect; a minor (`isMinorOn`) is never on a card. */
  ageBand: 'adult'
  /** Whether there is someone to ask. */
  account: 'guest' | 'claimed'
  reach: Reach
  /** Groups the organizer and the person are both in. Empty when found by code. */
  groupsInCommon: GroupId[]
}

function personCardOf(
  person: Pick<
    Person,
    'id' | 'firstName' | 'lastName' | 'nickname' | 'photo' | 'ageBand' | 'adultFrom'
  >,
  reach: Reach,
  groupsInCommon: GroupId[],
  at: Instant,
): PersonCard {
  const photo = shownPhoto(person, at)
  return {
    playerId: PlayerId.parse(person.id),
    personId: person.id,
    firstName: person.firstName,
    ...(person.lastName === undefined ? {} : { lastName: person.lastName }),
    ...(person.nickname === undefined ? {} : { nickname: person.nickname }),
    ...(photo === undefined ? {} : { photo }),
    ageBand: 'adult',
    account: 'claimed',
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
 * Whether what was typed looks like a code typed wrong: as long as one,
 * letters and digits with a digit among them, yet not a code. The only way
 * that happens is a 0, O, 1 or I, which codes never carry so that nobody
 * reads one for the other. Said on the device, with no lookup spent.
 */
export function codeSlip(text: string): boolean {
  if (codeIn(text) !== undefined) return false
  const whole = text.replace(/[\s-]/g, '').toUpperCase()
  return whole.length === playerCodeLength && /^[A-Z0-9]+$/.test(whole) && /\d/.test(whole)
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

/**
 * The code a server mints from an id it minted for it (random bits from a
 * cryptographic source, C27.16): the same id gives the same code, so a
 * command run again, or replayed from the log, keeps the code it kept. The
 * id names no row and is never sent to anyone; the command log keeps it, as
 * it keeps every id a command took, for a replay. Two 32-bit FNV-1a hashes
 * give the eight characters' 40 bits.
 */
export function playerCodeOfId(id: string): PlayerCode {
  /* Eight characters of 32, at least one of them a digit: about 9.9 x 10^11 codes. */
  function fnv(seed: number): number {
    let hash = seed
    for (let index = 0; index < id.length; index++) {
      hash ^= id.charCodeAt(index)
      hash = Math.imul(hash, 0x01000193) >>> 0
    }
    return hash
  }
  const high = fnv(0x811c9dc5)
  const low = fnv(0x050c5d1f)
  const numbers: number[] = []
  for (let index = 0; index < 6; index++) numbers.push((high >>> (index * 5)) & 31)
  for (let index = 0; index < 2; index++) numbers.push((low >>> (index * 5)) & 31)
  /*
   * Never eight letters, which could be someone's name: a digit (the
   * alphabet's first eight) takes one place, both chosen from bits not used.
   */
  if (numbers.every((number) => number >= 8)) {
    numbers[(low >>> 10) & 7] = (low >>> 13) & 7
  }
  return playerCodeFrom(numbers)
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
 * account, not in that group, whom they may reach (`reachOf`), one card per
 * Person whatever Players they have, and none. By name, those who share another
 * group with the organizer through any Player; by code, the one Person who
 * holds it (`Person.code`). Sorted by name.
 *
 * `players` are as shown (`shownPlayer`): their names are their Person's.
 * The mock runs this over every row; the real API runs the same and returns
 * the cards alone (architecture.md, "What the mock fakes").
 */
export function findPeople(input: {
  query: string
  /** The organizer's Player in the group; every membership of theirs is given under it. */
  viewerId: PlayerId
  /** The group they would join. */
  groupId: GroupId
  players: Iterable<Player>
  people: Iterable<Person>
  memberships: readonly Pick<Membership, 'groupId' | 'playerId'>[]
  at: Instant
}): PersonCard[] {
  const text = folded(input.query)
  if (text.length < peopleQueryMin) return []
  const words = text.split(/\s+/)
  const code = codeIn(input.query)

  const groupsOfPlayer = new Map<PlayerId, Set<GroupId>>()
  for (const { playerId, groupId } of input.memberships) {
    const groups = groupsOfPlayer.get(playerId)
    if (groups) groups.add(groupId)
    else groupsOfPlayer.set(playerId, new Set([groupId]))
  }
  const none: ReadonlySet<GroupId> = new Set()
  const viewerGroups = groupsOfPlayer.get(input.viewerId) ?? none

  /* A Person's groups are those of every Player of theirs. A guest (no Person) is one group's record, never found. */
  let viewerPerson: PersonId | undefined
  const groupsOfPerson = new Map<PersonId, Set<GroupId>>()
  const named: Player[] = []
  for (const player of input.players) {
    if (player.id === input.viewerId) viewerPerson = player.personId
    if (player.personId === undefined) continue
    const groups = groupsOfPerson.get(player.personId) ?? new Set<GroupId>()
    for (const group of groupsOfPlayer.get(player.id) ?? none) groups.add(group)
    groupsOfPerson.set(player.personId, groups)
    named.push(player)
  }

  function cardOf(person: Parameters<typeof personCardOf>[0]): PersonCard | undefined {
    if (person.id === viewerPerson) return undefined
    const playerGroups = groupsOfPerson.get(person.id) ?? none
    if (playerGroups.has(input.groupId)) return undefined
    const reach = reachOf({ viewerGroups, playerGroups, player: person, code, at: input.at })
    if (reach === undefined) return undefined
    return personCardOf(
      person,
      reach,
      [...playerGroups].filter((group) => viewerGroups.has(group)),
      input.at,
    )
  }

  const cards = new Map<PersonId, PersonCard>()
  /*
   * A code is looked up on the Person, who may have no Player anywhere. Eight
   * letters can also be a name ("Fernanda"): the names are searched too.
   */
  if (code !== undefined) {
    for (const person of input.people) {
      if (person.code !== code) continue
      const card = cardOf(person)
      if (card !== undefined) cards.set(person.id, card)
    }
  }
  for (const player of named) {
    const personId = player.personId
    if (personId === undefined || cards.has(personId)) continue
    const names = folded(`${player.nickname ?? ''} ${fullName(player)}`)
    if (!words.every((word) => names.includes(word))) continue
    /* Their names are their Person's, the same on every Player: the card is the Person's. */
    const card = cardOf({ ...player, id: personId })
    if (card !== undefined) cards.set(personId, card)
  }
  return [...cards.values()]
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
