import {
  GroupInvitationId,
  PersonId,
  playerCodeFrom,
  playerCodeLength,
  type PlayerCode,
  AttendanceId,
  AttributeBatchId,
  AttributeChangeId,
  AvailabilityId,
  TeamId,
  type CommandInput,
  GroupId,
  type Invite,
  type InviteId,
  inviteCodeBytes,
  inviteCodeFrom,
  inviteCodeSpares,
  LedgerEntryId,
  PaymentClaimId,
  MatchId,
  MembershipId,
  OpenCallId,
  PlayerId,
  PollId,
  PoolId,
  SessionId,
  sessionTimingOf,
  matchTimesOf,
  TallyId,
  VouchId,
  ReviewId,
  type AttachmentId,
  type Attributes,
  type Centavos,
  type ChargeReason,
  type ExpenseCategory,
  type LedgerSettings,
  type Markdown,
  type Party,
  type PhotoId,
  type PersonTrait,
  type PaymentMethod,
  type SplitInput,
  type Billing,
  type CountryCode,
  type EntryRule,
  type KeeperView,
  type Foot,
  type RotationRules,
  type GroupColour,
  type MediaFileId,
  type GroupIcon,
  type InviteRequirement,
  type MatchLength,
  type TeamSize,
  type SessionTiming,
  type MatchTimes,
  type MatchPlace,
  type MemberRole,
  type AnyPlaystyle,
  type Position,
  type Side,
  type TeamColours,
  type TeamSheet,
  type Tie,
  type UsualSlots,
  type WeakFoot,
  type VenueUse,
  MatchEventId,
  extraTimeOf,
  type DeciderBy,
  type KickOutcome,
  type Score,
  type ShootoutStyle,
  type Slug,
  membershipOfPlayer,
  type Player,
  type Attendance,
  type Standing,
  can,
  ruleForStanding,
  commands,
  nextGoalTarget,
  sessionMatchStarted,
  sessionMatchSize,
  dayVenueIds,
  type DayToStart,
  ApplicantId,
} from '@repo/domain'
import { newId, now } from './clock'
import { stamp } from './match-log'
import { copyPhoto, uploadPhoto } from './photos'
import { currentPlayerId, currentPlayerIdIn } from './persona'
import { sameValue } from './same-value'
import { reportStale, send } from './send'
import { puts, removes, sendWaiting } from './send-waiting'
import { daySubject, rowNow, rowsNow } from './subjects/rows'
import { stateOf } from './subjects/store'

/*
 * Write side. Every mutation in the app is one of these named commands (the
 * match log and the teams have files of their own), sent to the API through
 * the typed client. Components never touch a collection.
 *
 * Commands never throw into event handlers. They resolve to a value on success
 * and to `undefined` or `false` on failure, after reporting it to the shell.
 *
 * There is no undo history (architecture.md section 19): a change is put
 * right by making the change that corrects it.
 */

/* ---------------------------- Groups and members --------------------------- */

export async function createGroup(input: {
  name: string
  icon?: GroupIcon
  colour?: GroupColour
  dropInFee: number
  monthlyFee: number
  /** The usual days, the main one first. Their ids are the caller's (`newSlotId`). */
  slots: UsualSlots
}): Promise<GroupId | undefined> {
  const groupId = GroupId.parse(newId())
  const applied = await send('createGroup', {
    ...input,
    groupId,
    membershipId: newId(),
  })
  return applied ? groupId : undefined
}

/**
 * Add people to a group as guests without accounts; they claim their profile
 * later.
 */
export async function addPlayers(input: {
  groupId: string
  players: { firstName: string; lastName?: string; position?: Position }[]
}): Promise<PlayerId[] | undefined> {
  const players = input.players.map((person) => ({
    ...person,
    playerId: PlayerId.parse(newId()),
    membershipId: MembershipId.parse(newId()),
  }))
  if (!(await send('addPlayers', { groupId: input.groupId, players }))) return undefined
  return players.map((person) => person.playerId)
}

/** Someone to add, as far as they are known: everything but the ids, which are made here. */
export type NewPerson = Omit<
  CommandInput<'addPlayers'>['players'][number],
  'playerId' | 'membershipId' | 'photo'
>

/**
 * Add one person with what the organizer already knows of them: their names,
 * where they play, their details, their photo, how good they are and what
 * they are known for, in one write. Empty attributes and playstyles are not
 * sent: unknown is not rated. The photo is uploaded first, for the id the
 * person is about to get; if that fails nothing is added, so the organizer
 * can try again as it was.
 */
export async function addPlayer(input: {
  groupId: string
  person: NewPerson
  /** The cropped square from the photo editor. */
  photo?: Blob
  /** Or a copy of the picture of the Player started from (`person.from`), as a file of its own. */
  copyPhotoOf?: PlayerId
}): Promise<PlayerId | undefined> {
  const playerId = PlayerId.parse(newId())
  const membershipId = MembershipId.parse(newId())
  const { attributes, playstyles, ...person } = input.person
  const photo =
    input.photo !== undefined
      ? await uploadPhoto(playerId, input.photo)
      : input.copyPhotoOf === undefined
        ? undefined
        : await copyPhoto(playerId, input.copyPhotoOf)
  if ((input.photo !== undefined || input.copyPhotoOf !== undefined) && photo === undefined) {
    return undefined
  }
  const added = await send('addPlayers', {
    groupId: input.groupId,
    players: [
      {
        ...person,
        ...(attributes === undefined || Object.keys(attributes).length === 0 ? {} : { attributes }),
        ...(playstyles === undefined || playstyles.length === 0 ? {} : { playstyles }),
        ...(photo === undefined ? {} : { photo }),
        playerId,
        membershipId,
      },
    ],
  })
  if (!added) return undefined
  return playerId
}

export function updateMember(input: {
  membershipId: string
  role?: MemberRole
  billing?: Billing
  position?: Position
  nickname?: string | null
}): Promise<boolean> {
  const { membershipId, ...change } = input
  const playerId = memberPlayer(membershipId)
  if (playerId === undefined) return reportGone()
  return send('updatePlayer', { playerId, ...change })
}

/**
 * The Player a membership is read from (P3): the web app names Players, the
 * membership being a view of one.
 */
function memberPlayer(membershipId: string): PlayerId | undefined {
  return memberRow(membershipId)?.id
}

/** The member Player a membership is read from, among the held rows (waiting writes laid over). */
function memberRow(membershipId: string): Player | undefined {
  const id = MembershipId.parse(membershipId)
  return rowsNow('players').find((player) => membershipOfPlayer(player)?.id === id)
}

/** A member who is no longer there by the time the write is sent: said once, like a refusal. */
function reportGone(): Promise<boolean> {
  reportStale()
  return Promise.resolve(false)
}

/** Asked about on screen before it is sent. */
export function removeMember(input: { membershipId: string }): Promise<boolean> {
  /* The command names the member by their Player (C30.15). */
  const player = memberRow(input.membershipId)
  if (player === undefined) return reportGone()
  return send('removeMember', { playerId: player.id })
}

/**
 * By the player or an organizer. `position` is the main one, the same value
 * `setMemberPosition` sets; taking one of the other positions as the main
 * one takes it off that list.
 */
export function updatePlayerDetails(input: {
  playerId: string
  position?: Position | null
  firstName?: string
  lastName?: string | null
  nickname?: string | null
  skillMoves?: number | null
  club?: string | null
  birthDate?: string | null
  country?: CountryCode | null
  foot?: Foot | null
  weakFoot?: WeakFoot | null
  heightCm?: number | null
  weightKg?: number | null
  otherPositions?: Position[] | null
  photo?: PhotoId | null
}): Promise<boolean> {
  const { playerId: id, ...change } = input
  const playerId = PlayerId.parse(id)
  const viewer = currentPlayerId()
  /* A Person's id is their first Player's (design section 2.5). */
  const own =
    playerId === viewer || rowNow('players', playerId)?.personId === PersonId.parse(viewer)
  /* Who someone is, edited by them, is their Person's; anyone else edits the group's Player. */
  if (own) return send('updatePerson', change)
  return send('updatePlayer', { playerId, ...change })
}

/**
 * Give a player a new photo, the cropped square from the photo editor: it is
 * uploaded, then set like any other detail.
 * Resolves to the new photo's id, or `undefined` after reporting why not.
 */
export async function setPlayerPhoto(input: {
  playerId: string
  photo: Blob
}): Promise<PhotoId | undefined> {
  const playerId = PlayerId.parse(input.playerId)
  const photo = await uploadPhoto(playerId, input.photo)
  if (photo === undefined) return undefined
  return (await updatePlayerDetails({ playerId, photo })) ? photo : undefined
}

export function setEntryPolicy(input: { groupId: string; policy: EntryRule }): Promise<boolean> {
  return send('setEntryPolicy', { groupId: GroupId.parse(input.groupId), policy: input.policy })
}

/** Confirmed first: it moves the days the caixa counts on. */
export function setGroupTimeZone(input: { groupId: string; timeZone: string }): Promise<boolean> {
  return send('setGroupTimeZone', {
    groupId: GroupId.parse(input.groupId),
    timeZone: input.timeZone,
  })
}

export function setKeeperView(input: {
  groupId: string
  keeperView: KeeperView
}): Promise<boolean> {
  return send('setKeeperView', {
    groupId: GroupId.parse(input.groupId),
    keeperView: input.keeperView,
  })
}

/**
 * Optimistic: the editor saves as it is used. Each write is one more line in
 * the attribute log, written here as the API writes it, so the overall's rise
 * or fall shows at once.
 */
export function setAttributes(input: {
  membershipId: string
  attributes: Attributes
}): Promise<boolean> {
  const membershipId = MembershipId.parse(input.membershipId)
  const { attributes } = input
  const player = memberRow(membershipId)
  const member = player && membershipOfPlayer(player)
  if (player === undefined || member === undefined) return Promise.resolve(reportStale())
  if (sameValue(member.attributes, attributes)) return Promise.resolve(true)
  const changeId = AttributeChangeId.parse(newId())
  return sendWaiting('setAttributes', { playerId: player.id, changeId, attributes }, [
    ...puts('attributeChanges', {
      id: changeId,
      groupId: member.groupId,
      membershipId,
      playerId: player.id,
      before: member.attributes,
      after: attributes,
      by: currentPlayerIdIn(member.groupId),
      at: now(),
    }),
    /* On the Player, where the group's view lives: the membership is read from it. */
    ...puts('players', { ...player, attributes }),
  ]).saved
}

/**
 * A table's save: everyone edited there, as one batch, so each gets one
 * snapshot dated alike. Confirmed, not optimistic: it is a deliberate save of
 * many people, not a live edit, and the table keeps its draft until it lands.
 * An entry may equal what is stored, which logs a snapshot with no change.
 */
export function saveAttributes(input: {
  groupId: string
  entries: readonly { membershipId: string; attributes: Attributes }[]
}): Promise<boolean> {
  const groupId = GroupId.parse(input.groupId)
  const next = input.entries.flatMap((entry) => {
    const player = memberRow(entry.membershipId)
    return player === undefined ? [] : [{ playerId: player.id, attributes: entry.attributes }]
  })
  /* Someone who left meanwhile: all or none, as the save itself. */
  if (next.length < input.entries.length) return reportGone()
  if (next.length === 0) return Promise.resolve(true)
  return send('saveAttributes', {
    groupId,
    batchId: AttributeBatchId.parse(newId()),
    entries: next.map((entry) => ({ ...entry, changeId: AttributeChangeId.parse(newId()) })),
  })
}

/** Optimistic like the attributes beside it: a tap on a playstyle shows at once. */
export function setPlaystyles(input: {
  membershipId: string
  playstyles: readonly AnyPlaystyle[]
}): Promise<boolean> {
  const next = [...input.playstyles]
  const player = memberRow(input.membershipId)
  if (player === undefined) return Promise.resolve(reportStale())
  if (sameValue(player.playstyles ?? [], next)) return Promise.resolve(true)
  return sendWaiting('setPlaystyles', { playerId: player.id, playstyles: next }, [
    ...puts('players', { ...player, playstyles: next }),
  ]).saved
}

/** Say two people should play together or apart, or forget it. */
export function setTie(input: {
  groupId: string
  a: string
  b: string
  kind: Tie['kind'] | 'none'
}): Promise<boolean> {
  return send('setTie', input)
}

/**
/** How a group shows itself. Only the fields given are sent. */
export function setGroupIdentity(input: {
  groupId: string
  name?: string
  shortName?: string | null
  icon?: GroupIcon | null
  colour?: GroupColour | null
  /** One of the group's files, from `uploadGroupPicture`; `null` takes it away. */
  avatar?: MediaFileId | null
}): Promise<boolean> {
  return send('setGroupIdentity', { ...input, groupId: GroupId.parse(input.groupId) })
}

/** How the group usually decides its next match: all five rules at once. */
export function setGroupRotation(input: {
  groupId: string
  rotation: RotationRules
}): Promise<boolean> {
  return send('setGroupRotation', { ...input, groupId: GroupId.parse(input.groupId) })
}

/**
 * The group's prices. A price is a setting and moves no money, unlike a
 * charge, which is corrected by a reversal. Confirmed, never optimistic.
 */
export function setGroupFees(input: {
  groupId: string
  monthlyFee?: Centavos
  dropInFee?: Centavos
}): Promise<boolean> {
  return send('setGroupFees', { ...input, groupId: GroupId.parse(input.groupId) })
}

export async function createInvite(input: {
  groupId: string
  sessionId?: string
  requires: InviteRequirement
}): Promise<InviteId | undefined> {
  const inviteId = drawInviteCode()
  const spares = Array.from({ length: inviteCodeSpares }, drawInviteCode)
  const groupId = GroupId.parse(input.groupId)
  if (!(await send('createInvite', { ...input, groupId, inviteId, spares }))) return undefined
  /*
   * The API took the first of the codes that was free, and answers nothing:
   * ours is the one now in this group, the newest if an older one of the
   * group's had the same code.
   */
  /* A confirmed write returns once its rows are in the group's core (`send`). */
  let made: Invite | undefined
  for (const code of [inviteId, ...spares]) {
    const row = rowNow('invites', code)
    if (row?.groupId !== groupId) continue
    if (made === undefined || row.expiresAt > made.expiresAt) made = row
  }
  return made?.id
}

function drawInviteCode(): InviteId {
  return inviteCodeFrom([...crypto.getRandomValues(new Uint8Array(inviteCodeBytes))])
}

/**
 * What an invite link does on first use: create a guest Player with no account,
 * add them to the group, and record their answer. Sent with no actor at all.
 */
export async function joinByInvite(input: {
  inviteId: string
  firstName: string
  lastName?: string
  goalkeeper: boolean
  answer: 'in' | 'out'
  sessionId?: string
  phoneConfirmed: boolean
}): Promise<PlayerId | undefined> {
  const playerId = PlayerId.parse(newId())
  const applied = await send(
    'joinByInvite',
    { ...input, playerId, membershipId: newId(), attendanceId: newId() },
    { actor: null },
  )
  return applied ? playerId : undefined
}

/* --------------------------------- Sessions -------------------------------- */

export async function createSession(input: {
  groupId: string
  name?: string
  venueId: string
  courtId?: string
  /** More places than the default (architecture.md section 18, "Places"). */
  places?: VenueUse[]
  startsAt: string
  /** How long it lasts, in minutes. Absent: not said. */
  durationMinutes?: number
  playersPerTeam: number
  matchMinutes: MatchLength
  /** Absent: no limit on places. */
  capacity?: number
  courtCost: number
}): Promise<SessionId | undefined> {
  const sessionId = SessionId.parse(newId())
  const applied = await send('createSession', { ...input, sessionId })
  return applied ? sessionId : undefined
}

/** Name a day, or take its name away with `null`. */
export function renameSession(input: { sessionId: string; name: string | null }): Promise<boolean> {
  return send('renameSession', { sessionId: SessionId.parse(input.sessionId), name: input.name })
}

/**
 * Give the pelada its own address, `/p/{slug}`, or take it away with `null`.
 * Confirmed first: the address is checked against every other one.
 */
export function setSessionAddress(input: {
  sessionId: string
  slug: Slug | null
}): Promise<boolean> {
  return send('setSessionAddress', {
    sessionId: SessionId.parse(input.sessionId),
    slug: input.slug,
  })
}

/**
 * Write the day's description, or take it away with `null`.
 */
export function setSessionDescription(input: {
  sessionId: string
  description: Markdown | null
}): Promise<boolean> {
  return send('setSessionDescription', {
    sessionId: SessionId.parse(input.sessionId),
    description: input.description,
  })
}

/**
 * When the day is: its start and duration, both at once. Compare-and-set:
 * refused if someone changed them since they were read.
 */
export function setSessionTiming(input: {
  sessionId: string
  timing: SessionTiming
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const session = rowNow('sessions', sessionId)
  if (!session) return Promise.resolve(reportStale())
  return send('setSessionTiming', {
    sessionId,
    before: sessionTimingOf(session),
    after: input.timing,
  })
}

/**
 * How many play on each side. Compare-and-set, as each setting below: refused
 * if someone changed it since it was read.
 */
export function setSessionTeamSize(input: {
  sessionId: string
  playersPerTeam: TeamSize
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const session = rowNow('sessions', sessionId)
  if (!session) return Promise.resolve(reportStale())
  return send('setSessionTeamSize', {
    sessionId,
    before: session.playersPerTeam,
    after: input.playersPerTeam,
  })
}

/** How long a match lasts. */
export function setSessionMatchLength(input: {
  sessionId: string
  matchMinutes: MatchLength
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const session = rowNow('sessions', sessionId)
  if (!session) return Promise.resolve(reportStale())
  return send('setSessionMatchLength', {
    sessionId,
    before: session.matchMinutes,
    after: input.matchMinutes,
  })
}

/** How many places the day has: `null` lifts the limit. */
export function setSessionCapacity(input: {
  sessionId: string
  capacity: number | null
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const session = rowNow('sessions', sessionId)
  if (!session) return Promise.resolve(reportStale())
  return send('setSessionCapacity', {
    sessionId,
    before: session.capacity ?? null,
    after: input.capacity,
  })
}

/** The day's own rules for its next match; `null` returns it to the group's. */
export function setSessionRotation(input: {
  sessionId: string
  rotation: RotationRules | null
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const session = rowNow('sessions', sessionId)
  if (!session) return Promise.resolve(reportStale())
  return send('setSessionRotation', {
    sessionId,
    before: session.rotation ?? null,
    after: input.rotation,
  })
}

type TallyValue = { totalGoals: number; scorers: { playerId: string; goals: number }[] }

/** The day's goals without matches. Each save appends: the latest stands. */
export function saveTally(input: { sessionId: string } & TallyValue): Promise<boolean> {
  const id = SessionId.parse(input.sessionId)
  /* The next position counts the day's tallies: never guessed for a day this tab does not hold. */
  if (rowNow('sessions', id) === undefined) return Promise.resolve(reportStale())
  function rows() {
    return rowsNow('tallies').filter((tally) => tally.sessionId === id)
  }
  return send('saveTally', {
    totalGoals: input.totalGoals,
    scorers: input.scorers,
    sessionId: id,
    tallyId: TallyId.parse(newId()),
    at: now(),
    seq: rows().reduce((max, tally) => Math.max(max, tally.seq + 1), 0),
  })
}

/** Everyone who confirmed is told, so it asks first. */
export function cancelSession(input: { sessionId: string }): Promise<boolean> {
  return send('cancelSession', input)
}

/** Back on the schedule, with the answers it had. Confirmed: the whole group sees it come back. */
export function reinstateSession(input: { sessionId: string }): Promise<boolean> {
  return send('reinstateSession', input)
}

/**
 * Record a player's answer. Changing an answer re-stamps the time, so someone
 * who drops out and comes back goes to the end of the line.
 *
 * Optimistic (architecture.md 9) where nothing but the list can come of it:
 * an organizer putting the list right, or a player's own answer that no part
 * of the entry policy weighs ("out", or "in" where their standing answers to
 * no rule). The row shows at the tap and waits on the device like a goal;
 * its time is this device's until the API's comes back with the answer, and
 * an organizer's override of the policy is the API's to write. Confirmed
 * first, as trust is: a player's own "in" under a rule, a guest by link (no
 * account to wait for), and giving up a place booked through a call.
 * Resolves once the answer shows, or to whether the API took it.
 */
export function answerSession(
  input: { sessionId: string; playerId: string; answer: 'in' | 'out' },
  /** A link-in guest has no account: the request goes out with no actor. */
  options: { asLinkGuest?: boolean } = {},
): Promise<boolean> {
  const command = {
    sessionId: SessionId.parse(input.sessionId),
    playerId: PlayerId.parse(input.playerId),
    answer: input.answer,
    attendanceId: AttendanceId.parse(newId()),
  }
  if (options.asLinkGuest === true) return send('answerSession', command, { actor: null })
  const row = answerShown(command)
  if (row === undefined) return send('answerSession', command)
  /* The same answer again changes nothing, here as in the API. */
  if (row === 'same') return Promise.resolve(true)
  return sendWaiting('answerSession', command, puts('attendances', row)).shown.then(() => true)
}

/**
 * The row an answer stores, when this device can tell it exactly and no rule
 * of trust or money weighs it; `undefined` sends it confirmed first.
 */
function answerShown(input: {
  sessionId: SessionId
  playerId: PlayerId
  answer: 'in' | 'out'
  attendanceId: AttendanceId
}): Attendance | 'same' | undefined {
  const session = rowNow('sessions', input.sessionId)
  if (session === undefined || session.status === 'cancelled') return undefined
  /* The day's own list, not only its row in the group's core: else a first answer is guessed. */
  if (stateOf(daySubject(session.id)).kind !== 'ready') return undefined
  const group = rowNow('groups', session.groupId)
  if (group === undefined) return undefined
  const standing = standingNow(input.playerId)
  if (standing === 'outsider') return undefined
  const manages = can(standingNow(currentPlayerIdIn(session.groupId)), 'session.manage')
  const own = isOwnPlayer(input.playerId)
  if (!manages) {
    /* A player answers for themself, before the day only. */
    if (!own || session.status !== 'scheduled') return undefined
    /* The entry policy is a trust check: an "in" it weighs waits for the API. */
    if (input.answer === 'in' && ruleForStanding(group.entryPolicy, standing).kind !== 'open') {
      return undefined
    }
  }
  const existing = rowsNow('attendances').find(
    (row) => row.sessionId === session.id && row.playerId === input.playerId,
  )
  if (existing?.answer === input.answer) return 'same'
  /* Giving up a place booked through a call reopens the call: the API's to write. */
  if (existing?.booked !== undefined) return undefined
  return {
    id: existing?.id ?? input.attendanceId,
    sessionId: session.id,
    playerId: input.playerId,
    answer: input.answer,
    answeredAt: now(),
    present: existing?.present ?? null,
  }
}

/** How a player stands in their group, from the rows held. */
function standingNow(playerId: PlayerId): Standing {
  const player = rowNow('players', playerId)
  return (player === undefined ? undefined : membershipOfPlayer(player)?.role) ?? 'outsider'
}

/** Whether a player is the account acting: its own id, or a Player linked to it. */
function isOwnPlayer(playerId: PlayerId): boolean {
  const account = currentPlayerId()
  return playerId === account || rowNow('players', playerId)?.personId === PersonId.parse(account)
}

/** Optimistic: on court, the tap has to answer at once. */
export function markPresence(input: { attendanceId: string; present: boolean }): void {
  const attendanceId = AttendanceId.parse(input.attendanceId)
  const { present } = input
  const row = rowNow('attendances', attendanceId)
  /* Not in a held day: nothing on screen to mark, so nothing is sent. */
  if (row === undefined) {
    reportStale()
    return
  }
  void sendWaiting(
    'markPresence',
    { attendanceId, present },
    puts('attendances', { ...row, present }),
  )
}

export function startSession(input: { sessionId: string }): Promise<boolean> {
  return send('startSession', input)
}

/**
 * Close the session and open the best-player poll for everyone who was there;
 * the server also records the court price among those present. Confirmed, as
 * money is: the poll and the recap reach the whole group.
 */
export function finishSession(input: { sessionId: string }): Promise<boolean> {
  return send('finishSession', {
    sessionId: input.sessionId,
    pollId: PollId.parse(newId()),
    courtEntryId: LedgerEntryId.parse(newId()),
  })
}

/**
 * Play a finished session again, to add a match or put one right. Confirmed, as finishing is;
 * finishing again records no second court expense and opens no second poll.
 */
export function reopenSession(input: { sessionId: string }): Promise<boolean> {
  return send('reopenSession', input)
}

/* --------------------------------- Matches --------------------------------- */

type MatchUp = {
  sessionId: string
  home: TeamSheet
  away: TeamSheet
  /** The teams themselves changed, as in a mix. */
  keepAsTeams: boolean
  /** Where it is played. Absent: the session's default. */
  place?: MatchPlace
}

/**
 * A match that starts now, optimistic (architecture.md 9): it is on the board
 * at the tap and waits on the device without a connection, ahead of whatever
 * is logged in it. The rows laid over are those the API writes
 * (`sessionMatchStarted`), and the number it is played to is sent as shown,
 * so the stored game is the one played. The API also clears the plan for the
 * next match, which this one was. Resolves once it shows; `undefined` when
 * the day is not on this device.
 */
export async function startSessionMatch(
  input: MatchUp & {
    /** The number of goals this match is played to (`null`: none). Absent: the day's rules. */
    goalLimit?: number | null
  },
): Promise<MatchId | undefined> {
  const session = rowNow('sessions', input.sessionId)
  if (session === undefined) {
    reportStale()
    return undefined
  }
  const day: DayToStart = {
    session,
    group: rowNow('groups', session.groupId),
    teams: rowsNow('teams').filter((team) => team.sessionId === session.id),
    matches: rowsNow('matches').filter(
      (match) => match.context.kind === 'session' && match.context.sessionId === session.id,
    ),
    venues: dayVenueIds(session).flatMap((id) => rowNow('venues', id) ?? []),
  }
  const matchId = MatchId.parse(newId())
  const command = commands.startSessionMatch.input.parse({
    ...input,
    matchId,
    at: now(),
    goalLimit: input.goalLimit === undefined ? (nextGoalTarget(day) ?? null) : input.goalLimit,
    /* The size shown is the size sent: the API refuses rather than store another. */
    playersPerTeam: sessionMatchSize(input, day),
  })
  const written = sessionMatchStarted(command, day)
  const rows = [
    ...puts('matches', written.match),
    ...(written.session === undefined ? [] : puts('sessions', written.session)),
    ...puts('teams', ...written.teams),
    ...(rowNow('nextMatches', session.id) === undefined ? [] : removes('nextMatches', session.id)),
  ]
  await sendWaiting('startSessionMatch', command, rows).shown
  return matchId
}

/**
 * A goal of a match entered afterwards, as the log has it (`RecordedGoal`): an
 * own goal's `teamId` is the team of whoever put it in. Its id is made here.
 */
export type GoalToRecord = WithoutIds<
  Extract<CommandInput<'recordMatch'>['goals'][number], { type: string }>,
  'eventId'
>

/**
 * A match entered after it happened. Confirmed first: there is no rush. Extra
 * time, a shoot-out or who won a level game go in the same write.
 */
export async function recordMatch(
  input: MatchUp &
    DeciderInput & {
      /** `minute` only when someone said it: never read from when the goal was typed in. */
      goals: GoalToRecord[]
    },
): Promise<MatchId | undefined> {
  const matchId = MatchId.parse(newId())
  const { period, shootout, decider, ...rest } = input
  const goals = rest.goals.map((goal) => ({ ...goal, eventId: newId() }))
  const session = rowNow('sessions', input.sessionId)
  /* As a start: the size it is entered with is the one this device would show. */
  const size =
    session === undefined
      ? undefined
      : sessionMatchSize(input, {
          session,
          venues: dayVenueIds(session).flatMap((id) => rowNow('venues', id) ?? []),
        })
  const recorded = await send('recordMatch', {
    ...rest,
    ...(size === undefined ? {} : { playersPerTeam: size }),
    goals,
    matchId,
    at: now(),
    ...(period === undefined ? {} : { period: { ...period, eventId: newId() } }),
    ...(shootout === undefined
      ? {}
      : { shootout: { ...shootoutCommand(shootout), eventId: newId() } }),
    ...(decider === undefined ? {} : { decider: { ...decider, eventId: newId() } }),
  })
  return recorded ? matchId : undefined
}

/**
 * A pelada's match is asked about before it is discarded; a championship's
 * game comes back with `restoreGame`, offered where it was discarded.
 */
export function discardMatch(input: { matchId: string }): Promise<boolean> {
  return send('discardMatch', input)
}

/**
 * When a match was meant to be and when it really was, all four at once, as
 * a session's times. Compare-and-set: refused if someone changed them since
 * they were read. Correcting a live match's start moves its clock, as it
 * should: the clock is read from it.
 */
export function setMatchTimes(input: { matchId: string; times: MatchTimes }): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  const match = rowNow('matches', matchId)
  if (!match) return Promise.resolve(reportStale())
  return send('setMatchTimes', { matchId, before: matchTimesOf(match), after: input.times })
}

/**
 * Home becomes away in a session match. Confirmed first, and refused if
 * someone swapped them since: swapping again is the way back.
 */
export function swapMatchSides(input: { matchId: string }): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  const match = rowNow('matches', matchId)
  if (!match) return Promise.resolve(false)
  return send('swapMatchSides', { matchId, homeTeamId: match.homeTeamId })
}

/**
 * The number of goals one session match is played to (`null`: none), for this
 * match alone. Confirmed first: everyone watching the match must agree on it.
 */
export function setMatchGoalLimit(input: {
  matchId: string
  goalLimit: number | null
}): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  const match = rowNow('matches', matchId)
  if (match?.context.kind !== 'session') return Promise.resolve(false)
  return send('setMatchGoalLimit', {
    matchId,
    before: match.context.goalLimit ?? null,
    after: input.goalLimit,
  })
}

/**
 * The colours one side wore in this match, over its team's. Confirmed first.
 */
export function setMatchColours(input: {
  matchId: string
  side: Side
  colours: TeamColours | null
}): Promise<boolean> {
  return send('setMatchColours', input)
}

export function startMatch(input: { matchId: string }): Promise<boolean> {
  return send('startMatch', { matchId: input.matchId, at: now() })
}

/**
 * Ends a match. No toast says so: the screen shows the result. A pelada's
 * match ended by a slip is put back in play with `reopenMatch`. A pelada's
 * is optimistic (architecture.md 9): it waits on the device without a
 * connection, after what was logged in the game, and resolves once it
 * shows. A championship's stays confirmed: its end writes the championship's
 * history and may draw the next round.
 */
export function finishMatch(input: { matchId: string }): Promise<boolean> {
  const match = rowNow('matches', input.matchId)
  if (match?.context.kind !== 'session') {
    return send('finishMatch', { matchId: input.matchId, at: now() })
  }
  if (match.status === 'finished') return Promise.resolve(true)
  const at = now()
  const ended = sendWaiting(
    'finishMatch',
    { matchId: match.id, at },
    puts('matches', { ...match, status: 'finished', endedAt: at }),
  )
  return ended.shown.then(() => true)
}

/**
 * A pelada's match that was ended goes on: "Encerrar jogo" is one big button
 * with no question, so the board offers this beside the result until the next
 * match starts. The API refuses it for a championship's game, whose result
 * the format has already moved on from. Optimistic like the end it takes
 * back (architecture.md 9): it waits on the device without a connection,
 * after that end, and resolves once it shows.
 */
export function reopenMatch(input: { matchId: string }): Promise<boolean> {
  const match = rowNow('matches', input.matchId)
  if (match?.context.kind !== 'session') return send('reopenMatch', { matchId: input.matchId })
  if (match.status === 'live') return Promise.resolve(true)
  const { sessionId } = match.context
  const another = rowsNow('matches').some(
    (other) =>
      other.id !== match.id &&
      other.status === 'live' &&
      other.context.kind === 'session' &&
      other.context.sessionId === sessionId,
  )
  /* What the API would refuse is said here, without laying a game on the board that is not one. */
  if (
    match.status !== 'finished' ||
    match.startedAt === undefined ||
    rowNow('sessions', sessionId)?.status !== 'live' ||
    another
  ) {
    return Promise.resolve(reportStale())
  }
  const open = { ...match, status: 'live' as const }
  delete open.endedAt
  return sendWaiting('reopenMatch', { matchId: match.id }, puts('matches', open)).shown.then(
    () => true,
  )
}

/**
 * Say who won a level game when no shoot-out score is known, by penalties
 * (the default) or by lots. Any match. The score does not change.
 */
export function recordDecider(input: {
  matchId: string
  teamId: string
  by?: DeciderBy
}): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
  if (base === undefined) return Promise.resolve(false)
  return send('recordDecider', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    teamId: input.teamId,
    ...(input.by === undefined ? {} : { by: input.by }),
  })
}

/** Say that a score-only goal was yours. It counts once a teammate or the organizer confirms. */
export function claimGoal(input: { matchId: string; goalId: string }): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
  if (base === undefined) return Promise.resolve(false)
  return send('claimGoal', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    targetId: input.goalId,
  })
}

/**
 * Confirm or reject someone's claim. Confirmed first: stats change only when
 * the API agrees. Trust, so it is settled once.
 */
export function settleClaim(input: {
  matchId: string
  claimId: string
  decision: 'confirm' | 'reject'
}): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
  if (base === undefined) return Promise.resolve(false)
  return send(input.decision === 'confirm' ? 'confirmClaim' : 'rejectClaim', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    targetId: input.claimId,
  })
}

/* ---------------------------------- Ledger --------------------------------- */
/*
 * Money is never optimistic: a wrong entry is
 * corrected by a reversal, or an expense by a newer version of it, both in the log.
 */

type EntryExtras = { note?: string; attachments?: readonly AttachmentId[] }

function extras(input: EntryExtras): { note?: string; attachments?: AttachmentId[] } {
  const note = input.note?.trim()
  return {
    ...(note ? { note } : {}),
    ...(input.attachments && input.attachments.length > 0
      ? { attachments: [...input.attachments] }
      : {}),
  }
}

/**
 * Money handed from one party to another: a player paying the pot, the pot
 * paying someone back. With `replacesId` it is an edit: the new version takes
 * the place of the old, which stays in the log. Money: confirmed first.
 */
export function registerPayment(
  input: {
    groupId: string
    from: Party
    to: Party
    amount: number
    method?: PaymentMethod
    poolId?: string
    sessionId?: string
    competitionId?: string
    replacesId?: string
  } & EntryExtras,
): Promise<boolean> {
  return send('registerPayment', {
    groupId: input.groupId,
    from: input.from,
    to: input.to,
    amount: input.amount,
    ...(input.method === undefined ? {} : { method: input.method }),
    ...(input.poolId === undefined ? {} : { poolId: input.poolId }),
    ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
    ...(input.competitionId === undefined ? {} : { competitionId: input.competitionId }),
    ...(input.replacesId === undefined ? {} : { replacesId: input.replacesId }),
    ...extras(input),
    entryId: LedgerEntryId.parse(newId()),
  })
}

/**
 * The viewer says they paid the pot: a claim for an organizer to confirm, not
 * money. Nothing in the caixa moves until then. Confirmed first.
 */
export function claimPayment(
  input: {
    groupId: string
    amount: number
    method?: PaymentMethod
    settles?: string
    poolId?: string
    sessionId?: string
    competitionId?: string
  } & EntryExtras,
): Promise<boolean> {
  return send('claimPayment', {
    groupId: input.groupId,
    amount: input.amount,
    ...(input.method === undefined ? {} : { method: input.method }),
    ...(input.settles === undefined ? {} : { settles: input.settles }),
    ...(input.poolId === undefined ? {} : { poolId: input.poolId }),
    ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
    ...(input.competitionId === undefined ? {} : { competitionId: input.competitionId }),
    ...extras(input),
    claimId: PaymentClaimId.parse(newId()),
  })
}

/** The money arrived: the claim becomes its payment in the caixa. */
export function confirmPaymentClaim(input: { claimId: string }): Promise<boolean> {
  return send('confirmPaymentClaim', {
    claimId: input.claimId,
    entryId: LedgerEntryId.parse(newId()),
  })
}

/** The money did not arrive: the payer sees why, and nothing reaches the caixa. */
export function refusePaymentClaim(input: { claimId: string; reason?: string }): Promise<boolean> {
  const reason = input.reason?.trim()
  return send('refusePaymentClaim', { claimId: input.claimId, ...(reason ? { reason } : {}) })
}

/** The payer takes back what they said, before anyone decided. */
export function withdrawPaymentClaim(input: { claimId: string }): Promise<boolean> {
  return send('withdrawPaymentClaim', { claimId: input.claimId })
}

export function addCharge(
  input: {
    groupId: string
    playerId: string
    amount: number
    reason: ChargeReason
    sessionId?: string
  } & EntryExtras,
): Promise<boolean> {
  return send('addCharge', {
    groupId: input.groupId,
    playerId: input.playerId,
    amount: input.amount,
    reason: input.reason,
    ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
    ...extras(input),
    entryId: LedgerEntryId.parse(newId()),
  })
}

/**
 * Record what was spent and how it is divided. With `replacesId` it is an edit:
 * the new version takes the place of the old, which stays in the log. The
 * server resolves the split to centavos, as `resolveSplit` previews it.
 */
export function recordExpense(
  input: {
    groupId: string
    title?: string
    category: ExpenseCategory
    amount: number
    paidBy: Party
    /** Who outside the group got it: blank is nobody named. */
    payee?: string
    date: string
    split: SplitInput
    sessionId?: string
    competitionId?: string
    poolId?: string
    period?: string
    replacesId?: string
  } & EntryExtras,
): Promise<boolean> {
  const title = input.title?.trim()
  const payee = input.payee?.trim()
  return send('recordExpense', {
    groupId: input.groupId,
    ...(title ? { title } : {}),
    category: input.category,
    amount: input.amount,
    paidBy: input.paidBy,
    ...(payee ? { payee } : {}),
    date: input.date,
    split: input.split,
    ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
    ...(input.competitionId === undefined ? {} : { competitionId: input.competitionId }),
    ...(input.poolId === undefined ? {} : { poolId: input.poolId }),
    ...(input.period === undefined ? {} : { period: input.period }),
    ...(input.replacesId === undefined ? {} : { replacesId: input.replacesId }),
    ...extras(input),
    entryId: LedgerEntryId.parse(newId()),
  })
}

/**
 * What the pot held when the caixa began here. With `replacesId` it corrects
 * the standing one, which stays in the log.
 */
export function recordOpening(
  input: { groupId: string; amount: number; date: string; replacesId?: string } & EntryExtras,
): Promise<boolean> {
  return send('recordOpening', {
    groupId: input.groupId,
    amount: input.amount,
    date: input.date,
    ...(input.replacesId === undefined ? {} : { replacesId: input.replacesId }),
    ...extras(input),
    entryId: LedgerEntryId.parse(newId()),
  })
}

/** A rateio: a name and the people who share its expenses. */
export async function createPool(input: {
  groupId: string
  name: string
  members: readonly PlayerId[]
}): Promise<PoolId | undefined> {
  const poolId = PoolId.parse(newId())
  const applied = await send('createPool', {
    poolId,
    groupId: input.groupId,
    name: input.name.trim(),
    members: [...input.members],
  })
  return applied ? poolId : undefined
}

/** Rename a rateio or change who is in it. What anyone already spent there stays. */
export function editPool(input: {
  poolId: string
  name: string
  members: readonly PlayerId[]
}): Promise<boolean> {
  return send('editPool', {
    poolId: input.poolId,
    name: input.name.trim(),
    members: [...input.members],
  })
}

/** Mark a fee as paid: a payment from its player to the pot, for its amount, that names it. */
export function markPaid(input: {
  groupId: string
  chargeId: string
  playerId: PlayerId
  amount: number
}): Promise<boolean> {
  return send('registerPayment', {
    groupId: input.groupId,
    from: input.playerId,
    to: 'pot',
    amount: input.amount,
    settles: input.chargeId,
    entryId: LedgerEntryId.parse(newId()),
  })
}

/** Correct a wrong entry by appending its reversal. The original stays in the log. */
export function reverseEntry(input: { targetId: string }): Promise<boolean> {
  return send('reverseEntry', { targetId: input.targetId, entryId: LedgerEntryId.parse(newId()) })
}

/** Charge the drop-in fee to every drop-in player present, once per session. */
export function chargeDropIns(input: { sessionId: string }): Promise<boolean> {
  return send('chargeDropIns', input)
}

/** Charge this month's fee to every monthly member who has not been charged for it yet. */
export function chargeMonthly(input: { groupId: string; period: string }): Promise<boolean> {
  return send('chargeMonthly', input)
}

/** The court cost, paid from the pot and split evenly among everyone present, once per session. */
export function splitCourt(input: { sessionId: string }): Promise<boolean> {
  return send('splitCourt', { ...input, entryId: LedgerEntryId.parse(newId()) })
}

/**
 * What members may do and see in the caixa. A setting: it changes no money.
 */
export function setLedgerSettings(input: {
  groupId: string
  settings: LedgerSettings
}): Promise<boolean> {
  return send('setLedgerSettings', {
    groupId: GroupId.parse(input.groupId),
    settings: input.settings,
  })
}

/* ---------------------------------- Polls ---------------------------------- */

export function castVote(input: { pollId: string; choiceId: string }): Promise<boolean> {
  return send('castVote', { pollId: PollId.parse(input.pollId), choiceId: input.choiceId })
}

/**
 * The viewer's ranking of the best of a session, sent whole: it is built as a
 * draft and submitted, so dragging never waits on the API. An empty ranking
 * takes it back.
 */
export function submitBallot(input: {
  sessionId: string
  ranking: readonly string[]
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  /* The session's poll, or the id of the one the first ballot creates. */
  /* A day this tab does not hold would start a second poll beside the one it has. */
  if (rowNow('sessions', sessionId) === undefined) return Promise.resolve(reportStale())
  const poll = rowsNow('polls').find(
    (row) => row.sessionId === sessionId && row.kind === 'bestPlayer',
  )
  return send('submitBallot', {
    sessionId,
    pollId: poll?.id ?? PollId.parse(newId()),
    ranking: input.ranking.map((id) => PlayerId.parse(id)),
  })
}

/**
 * Close a day's poll before its deadline (48 hours after the day ends): its
 * votes count from then on. Organizers; confirmed first, and nothing reopens it.
 */
export function closePoll(input: { pollId: string }): Promise<boolean> {
  return send('closePoll', { pollId: PollId.parse(input.pollId) })
}

/* ---------------------------------- Trust ---------------------------------- */
/* Trust is a statement others act on: confirmed first, and never quietly taken back. */

export function vouchFor(input: { groupId: string; playerId: string }): Promise<boolean> {
  return send('vouchFor', { ...input, vouchId: VouchId.parse(newId()) })
}

/*
 * Reviews are trust too (architecture.md section 26): confirmed first. Others
 * read them and the rating moves with them; the
 * way back is taking a review back, in sight, from the player's reviews.
 */

/** Review a player: the main score and whatever attributes were also rated. */
export function reviewPlayer(
  input: Omit<CommandInput<'reviewPlayer'>, 'reviewId'>,
): Promise<boolean> {
  return send('reviewPlayer', { ...input, reviewId: ReviewId.parse(newId()) })
}

/** Take back one of the viewer's own reviews. */
export function withdrawReview(input: { reviewId: string }): Promise<boolean> {
  return send('withdrawReview', input)
}

/** Mock of phone confirmation: turns a guest into a claimed profile. */
export function claimProfile(
  input: { playerId: string },
  options: { asLinkGuest?: boolean } = {},
): Promise<boolean> {
  return send('claimProfile', input, options.asLinkGuest === true ? { actor: null } : undefined)
}

/** Mock of the identity check: we would store only the result, never the document. */
export function verifyIdentity(input: { playerId: string }): Promise<boolean> {
  return send('verifyIdentity', input)
}

/* -------------------------------- Discovery -------------------------------- */
/* Applicants and other groups act on these: confirmed first. */

/** A command's input without its caller-made ids, one kind at a time. */
type WithoutIds<Input, Ids extends PropertyKey> = Input extends unknown ? Omit<Input, Ids> : never

/** Ask the network to fill a gap. The kind says what for: a session, a team, or teams. */
export function openCall(input: WithoutIds<CommandInput<'openCall'>, 'callId'>): Promise<boolean> {
  return send('openCall', { ...input, callId: OpenCallId.parse(newId()) })
}

export function closeCall(input: { callId: string }): Promise<boolean> {
  return send('closeCall', input)
}

/**
 * A call for teams takes the team's name; a call for players nothing more,
 * but a session's goalkeeper may name their own price (`asks`).
 */
export function applyToCall(input: {
  callId: string
  teamName?: string
  asks?: Centavos
}): Promise<boolean> {
  return send('applyToCall', input)
}

/** Accepting brings them in (session, team bench or a new team) and closes a full call. */
export function decideApplication(input: {
  callId: string
  playerId: string
  decision: 'accepted' | 'declined'
  /** For a call that pays: the price on screen, refused by the server if it changed. */
  price?: Centavos
}): Promise<boolean> {
  const { playerId, ...rest } = input
  return send('decideApplication', {
    ...rest,
    applicantId: ApplicantId.parse(playerId),
    attendanceId: AttendanceId.parse(newId()),
    membershipId: MembershipId.parse(newId()),
    teamId: TeamId.parse(newId()),
  })
}

/** Only someone who posted that they are free can be invited. */
export function inviteToCall(input: { callId: string; playerId: string }): Promise<boolean> {
  /* Who posted that they are free: a Person (an availability's `playerId`). */
  return send('inviteToCall', {
    callId: OpenCallId.parse(input.callId),
    personId: PersonId.parse(input.playerId),
  })
}

/** Yes at another price (`asks`) books nothing: the group answers the counter-offer. */
export function answerInvitation(input: {
  callId: string
  accept: boolean
  asks?: Centavos
}): Promise<boolean> {
  return send('answerInvitation', {
    ...input,
    attendanceId: AttendanceId.parse(newId()),
    membershipId: MembershipId.parse(newId()),
  })
}

/** Replaces the viewer's earlier post, if any. */
export function postAvailability(
  input: WithoutIds<CommandInput<'postAvailability'>, 'availabilityId'>,
): Promise<boolean> {
  return send('postAvailability', { ...input, availabilityId: AvailabilityId.parse(newId()) })
}

export function withdrawAvailability(input: { availabilityId: string }): Promise<boolean> {
  return send('withdrawAvailability', input)
}

/* ------------------------------- Competitions ------------------------------ */

/* ------------------------------ Player position ----------------------------- */

/**
 * A member's main position, or none (`null`): a player may have no position
 * (C12.8). A plain write with no undo: undo is being removed from the app.
 */
export function setMemberPosition(input: {
  membershipId: string
  position: Position | null
}): Promise<boolean> {
  const playerId = memberPlayer(input.membershipId)
  if (playerId === undefined) return reportGone()
  return send('updatePlayer', { playerId, position: input.position })
}

/* ------------------------------ Court cost (C12.34) ------------------------- */

/**
 * What the day's court costs, shared by those present. Money: confirmed first,
 * never optimistic. Refused once the court expense stands in the caixa.
 */
export function setSessionCourtCost(input: {
  sessionId: string
  courtCost: Centavos
}): Promise<boolean> {
  return send('setSessionCourtCost', {
    sessionId: SessionId.parse(input.sessionId),
    courtCost: input.courtCost,
  })
}

/* ------------------------- People already in the app ------------------------ */

/**
 * Ask someone already in the app to join a group (C12.42): they join when they
 * accept. Only people with an account are found (a guest is one group's record
 * and is never shared, design decision 6). `code` is the code they were found
 * by, when that is how. Confirmed by the API first, like every roster write.
 */
export async function addExistingPerson(input: {
  groupId: string
  playerId: string
  role: MemberRole
  code?: PlayerCode | undefined
}): Promise<'invited' | undefined> {
  const invited = await send('inviteToGroup', {
    groupId: GroupId.parse(input.groupId),
    personId: PersonId.parse(input.playerId),
    membershipId: MembershipId.parse(newId()),
    role: input.role,
    ...(input.code === undefined ? {} : { code: input.code }),
    invitationId: GroupInvitationId.parse(newId()),
  })
  return invited ? 'invited' : undefined
}

/**
 * By an organizer: offer someone in the app an unlinked Player of the group,
 * to take as theirs (owner's decision 5, 2026-12-12). Nothing changes until
 * they accept; they read only the group, the name, the days and the balance
 * first (`linkOffer`). `personId` is their own profile's id, `code` the code
 * they were found by, when that is how.
 */
export async function offerPlayer(input: {
  groupId: string
  personId: string
  linkPlayerId: string
  /** The offered record's role, which accepting keeps. */
  role: MemberRole
  code?: PlayerCode | undefined
}): Promise<boolean> {
  return send('inviteToGroup', {
    invitationId: GroupInvitationId.parse(newId()),
    groupId: GroupId.parse(input.groupId),
    personId: PersonId.parse(input.personId),
    membershipId: MembershipId.parse(newId()),
    linkPlayerId: PlayerId.parse(input.linkPlayerId),
    role: input.role,
    ...(input.code === undefined ? {} : { code: input.code }),
  })
}

/**
 * By the person invited: accepting puts them in the group, or makes the
 * Player offered theirs. `take`: the details of that Player their own profile
 * takes, by name only (they lack them).
 */
export function answerGroupInvitation(input: {
  invitationId: string
  accept: boolean
  take?: readonly PersonTrait[]
}): Promise<boolean> {
  return send('answerGroupInvitation', {
    invitationId: GroupInvitationId.parse(input.invitationId),
    accept: input.accept,
    ...(input.take === undefined || input.take.length === 0 ? {} : { take: [...input.take] }),
  })
}

/** By an organizer, while the person has not answered. */
export function withdrawGroupInvitation(input: { invitationId: string }): Promise<boolean> {
  return send('withdrawGroupInvitation', {
    invitationId: GroupInvitationId.parse(input.invitationId),
  })
}

/*
 * Who a Player is (docs/design/person-player.md). None is optimistic: a link
 * opens a Player's balance to a person, and a join re-points money rows
 * (architecture.md section 9).
 */

/** By the person, taking a Player a group offered them: they become it there. */
export function linkPlayer(input: { playerId: string }): Promise<boolean> {
  return send('linkPlayer', { playerId: PlayerId.parse(input.playerId) })
}

/**
 * Ends a Player's link to its Person: by the person at any time, by an
 * organizer within `unlinkNoticeDays` of the link (`organizerMayUnlink`).
 */
export function unlinkPlayer(input: { playerId: string }): Promise<boolean> {
  return send('unlinkPlayer', { playerId: PlayerId.parse(input.playerId) })
}

/**
 * By an organizer, for a guest's family: the Player no person holds becomes
 * "Jogador N", and nothing of who they were stays. Games, money and the
 * group's opinions stay. It cannot be undone.
 */
export function forgetPlayer(input: { groupId: GroupId; playerId: string }): Promise<boolean> {
  return send('forgetPlayer', { groupId: input.groupId, playerId: PlayerId.parse(input.playerId) })
}

/**
 * By an organizer: two unlinked Players of the group are one person. Every
 * row naming `merge`, money included, names `keep`, and `merge` goes. It
 * cannot be undone.
 */
export function mergePlayers(input: {
  groupId: string
  keep: string
  merge: string
}): Promise<boolean> {
  return send('mergePlayers', {
    groupId: GroupId.parse(input.groupId),
    keep: PlayerId.parse(input.keep),
    merge: PlayerId.parse(input.merge),
  })
}

/**
 * A new code for the viewer to hand out, which ends the one before; or none
 * at all. The mock takes the code from here; the real API mints it.
 */
export function setPlayerCode(input: { code: 'new' | null }): Promise<boolean> {
  const code =
    input.code === null
      ? null
      : playerCodeFrom([...crypto.getRandomValues(new Uint8Array(playerCodeLength))])
  return send('setPersonCode', { code })
}

/* ------------------------- Beyond normal time (C12.47) ----------------------- */

/**
 * What settles a game, as the commands take it (architecture.md section 11, "A level game: extra time, shoot-outs, golden goal"). At most one of `shootout` and `decider`. A screen's draft maps
 * to this; the data layer never knows the draft.
 */
export type DeciderInput = {
  period?: { goldenGoal?: true; untracked?: true }
  shootout?: {
    style?: ShootoutStyle
    bestOf: number
    first?: TeamId
    score?: Score
    kicks?: { teamId: TeamId; outcome: KickOutcome; takerId?: PlayerId; keeperId?: PlayerId }[]
  }
  decider?: { teamId: TeamId; by?: DeciderBy }
}

/** A shoot-out as its command takes it, each kick with an id of its own. */
function shootoutCommand(shootout: NonNullable<DeciderInput['shootout']>) {
  const { kicks, ...rest } = shootout
  return {
    ...rest,
    ...(kicks === undefined
      ? {}
      : { kicks: kicks.map((kick) => ({ ...kick, eventId: MatchEventId.parse(newId()) })) }),
  }
}

/**
 * What settled a game that is already written down: extra time (unless one
 * stands), then the shoot-out or who won. Confirmed first, one after the
 * other, stopping at the first refusal. A new shoot-out replaces the earlier one.
 */
export async function saveDecider(input: { matchId: string } & DeciderInput): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  const base = stamp(matchId)
  if (base === undefined) return false
  const { at } = base
  /* One stamp for all: each line comes one `seq` after the last, read back yet or not. */
  let seq = base.seq
  function next() {
    const line = { eventId: MatchEventId.parse(newId()), matchId, at, seq }
    seq += 1
    return line
  }
  const log = rowsNow('matchEvents').filter((event) => event.matchId === matchId)
  if (input.period !== undefined && extraTimeOf(log) === undefined) {
    if (!(await send('recordPeriod', { ...next(), ...input.period }))) return false
  }
  if (input.shootout !== undefined) {
    return send('recordShootout', { ...next(), ...shootoutCommand(input.shootout) })
  }
  if (input.decider !== undefined) {
    return send('recordDecider', { ...next(), ...input.decider })
  }
  return true
}
