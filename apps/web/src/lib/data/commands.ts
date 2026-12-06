import {
  AttendanceId,
  AttributeBatchId,
  AttributeChangeId,
  AvailabilityId,
  TeamId,
  type CommandInput,
  GroupId,
  InviteId,
  LedgerEntryId,
  MatchId,
  MembershipId,
  OpenCallId,
  PlayerId,
  PollId,
  PoolId,
  SessionId,
  sessionTimesOf,
  matchTimesOf,
  TallyId,
  VouchId,
  currentTallies,
  ReviewId,
  reverseChanges,
  sameNextPlan,
  teamChanges,
  tieKey,
  type AttachmentId,
  type Attributes,
  type Centavos,
  type ChargeReason,
  type ExpenseCategory,
  type LedgerSettings,
  type Markdown,
  type Party,
  type PhotoId,
  type PaymentMethod,
  type SplitInput,
  type Billing,
  type CountryCode,
  type EntryRule,
  type Foot,
  type GameFormat,
  type GroupColour,
  type MediaFileId,
  type GroupIcon,
  type InviteRequirement,
  type MatchLength,
  type SessionTimes,
  type MatchTimes,
  type MatchPlace,
  type MemberRole,
  type AnyPlaystyle,
  type Position,
  type Side,
  type TeamColours,
  type TeamSheet,
  type Tie,
  type WeakFoot,
  type VenueUse,
} from '@repo/domain'
import { newId, now } from './clock'
import { collections } from './collections'
import { remember, rememberUntilRefused, sameValue } from './history'
import { stamp } from './match-log'
import { uploadPhoto } from './photos'
import { currentPlayerId } from './persona'
import { reportStale, reversible, send, sendOptimistic } from './send'
import { applyNextPlan, currentNextPlan } from './next-match-commands'
import { applyTeamChanges, currentTeams, teamsStandAt } from './team-commands'

/*
 * Write side. Every mutation in the app is one of these named commands (the
 * match log and the teams have files of their own), sent to the API through
 * the typed client. Components never touch a collection.
 *
 * Commands never throw into event handlers. They resolve to a value on success
 * and to `undefined` or `false` on failure, after reporting it to the shell.
 *
 * What can be undone is remembered here, next to the command, as the command
 * that reverses it. What cannot be says why.
 */

/* ---------------------------- Groups and members --------------------------- */

/** Not undoable: deleting it (`deleteGroup`) is the explicit, confirmed way back. */
export async function createGroup(input: {
  name: string
  icon?: GroupIcon
  colour?: GroupColour
  format: GameFormat
  playersPerTeam: number
  dropInFee: number
  monthlyFee: number
  /** The first usual day; more are added on the group's page. */
  slot: { weekday: number; startTime: string; venueId: string }
}): Promise<GroupId | undefined> {
  const groupId = GroupId.parse(newId())
  const { slot, ...group } = input
  const applied = await send('createGroup', {
    ...group,
    groupId,
    membershipId: newId(),
    slots: [{ ...slot, id: newId() }],
  })
  return applied ? groupId : undefined
}

async function removeMembers(membershipIds: readonly MembershipId[]): Promise<boolean> {
  for (const membershipId of membershipIds) {
    if (!(await send('removeMember', { membershipId }))) return false
  }
  return true
}

async function restoreMembers(membershipIds: readonly MembershipId[]): Promise<boolean> {
  for (const membershipId of membershipIds) {
    if (!(await send('restoreMember', { membershipId }))) return false
  }
  return true
}

/**
 * Add people to a group as guests without accounts; they claim their profile
 * later. Not undoable when it is the first half of adding a guest to a session:
 * their answer stays, so taking out the member alone would leave half of it.
 */
export async function addPlayers(
  input: {
    groupId: string
    players: { firstName: string; lastName?: string; position?: Position }[]
  },
  options: { undoable?: boolean } = {},
): Promise<PlayerId[] | undefined> {
  const players = input.players.map((person) => ({
    ...person,
    playerId: PlayerId.parse(newId()),
    membershipId: MembershipId.parse(newId()),
  }))
  if (!(await send('addPlayers', { groupId: input.groupId, players }))) return undefined
  if (options.undoable !== false) {
    const membershipIds = players.map((person) => person.membershipId)
    remember({
      label: { id: 'change.playersAdded', values: { count: players.length } },
      undo: () => removeMembers(membershipIds),
      redo: () => restoreMembers(membershipIds),
    })
  }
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
 * they are known for, in one write and one step of undo. Empty attributes and
 * playstyles are not sent: unknown is not rated. The photo is uploaded first, for the id the person is about to get;
 * if that fails nothing is added, so the organizer can try again as it was.
 * `undoable: false` where a step follows that is not undone with it (an
 * answer, a sign-up), as `addPlayers`.
 */
export async function addPlayer(
  input: {
    groupId: string
    person: NewPerson
    /** The cropped square from the photo editor. */
    photo?: Blob
  },
  options: { undoable?: boolean } = {},
): Promise<PlayerId | undefined> {
  const playerId = PlayerId.parse(newId())
  const membershipId = MembershipId.parse(newId())
  const { attributes, playstyles, ...person } = input.person
  const photo = input.photo === undefined ? undefined : await uploadPhoto(playerId, input.photo)
  if (input.photo !== undefined && photo === undefined) return undefined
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
  if (options.undoable !== false) {
    remember({
      label: { id: 'change.playersAdded', values: { count: 1 } },
      undo: () => removeMembers([membershipId]),
      redo: () => restoreMembers([membershipId]),
    })
  }
  return playerId
}

export function updateMember(input: {
  membershipId: string
  role?: MemberRole
  billing?: Billing
  position?: Position
  nickname?: string | null
}): Promise<boolean> {
  const id = MembershipId.parse(input.membershipId)
  function read() {
    const membership = collections().memberships.get(id)
    const player = membership && collections().players.get(membership.playerId)
    if (!membership || !player) return undefined
    /* Only the fields this change is about. */
    return {
      ...(input.role === undefined ? {} : { role: membership.role }),
      ...(input.billing === undefined ? {} : { billing: membership.billing }),
      ...(input.position === undefined ? {} : { position: player.position }),
      ...(input.nickname === undefined ? {} : { nickname: player.nickname ?? null }),
    }
  }
  const { membershipId, ...next } = input
  return reversible({
    label: { id: 'change.member' },
    read,
    write: (value) => send('updateMember', { membershipId, ...value }),
    next,
  })
}

export async function removeMember(input: { membershipId: string }): Promise<boolean> {
  const ids = [MembershipId.parse(input.membershipId)]
  if (!(await removeMembers(ids))) return false
  remember({
    label: { id: 'change.memberRemoved' },
    announce: true,
    undo: () => restoreMembers(ids),
    redo: () => removeMembers(ids),
  })
  return true
}

export function updatePlayerDetails(input: {
  playerId: string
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
  const { playerId, ...next } = input
  const id = PlayerId.parse(playerId)
  return reversible({
    label: { id: 'change.details' },
    /* The undo puts back only what this edit changed, so a later edit of another field stands. */
    read() {
      const player = collections().players.get(id)
      if (!player) return undefined
      return {
        ...(input.firstName === undefined ? {} : { firstName: player.firstName }),
        ...(input.lastName === undefined ? {} : { lastName: player.lastName ?? null }),
        ...(input.nickname === undefined ? {} : { nickname: player.nickname ?? null }),
        ...(input.skillMoves === undefined ? {} : { skillMoves: player.skillMoves ?? null }),
        ...(input.club === undefined ? {} : { club: player.club ?? null }),
        ...(input.birthDate === undefined ? {} : { birthDate: player.birthDate ?? null }),
        ...(input.country === undefined ? {} : { country: player.country ?? null }),
        ...(input.foot === undefined ? {} : { foot: player.foot ?? null }),
        ...(input.weakFoot === undefined ? {} : { weakFoot: player.weakFoot ?? null }),
        ...(input.heightCm === undefined ? {} : { heightCm: player.heightCm ?? null }),
        ...(input.weightKg === undefined ? {} : { weightKg: player.weightKg ?? null }),
        ...(input.otherPositions === undefined
          ? {}
          : { otherPositions: player.otherPositions ?? null }),
        ...(input.photo === undefined ? {} : { photo: player.photo ?? null }),
      }
    },
    write: (value) => send('updatePlayerDetails', { playerId, ...value }),
    next,
  })
}

/**
 * Give a player a new photo, the cropped square from the photo editor: it is
 * uploaded, then set like any other detail, so undo puts back the photo they
 * had (photos are never deleted, so the old one is still there to go back to).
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

/** A policy change is a command like any other, so its undo is logged the same way. */
export function setEntryPolicy(input: { groupId: string; policy: EntryRule }): Promise<boolean> {
  const id = GroupId.parse(input.groupId)
  return reversible({
    label: { id: 'change.policy' },
    read: () => collections().groups.get(id)?.entryPolicy,
    write: (policy) => send('setEntryPolicy', { groupId: id, policy }),
    next: input.policy,
  })
}

/**
 * Optimistic: the editor saves as it is used. Each write, undo and redo
 * included, is one more line in the attribute log, written here as the API
 * writes it, so the overall's rise or fall shows at once.
 */
export function setAttributes(input: {
  membershipId: string
  attributes: Attributes
}): Promise<boolean> {
  const membershipId = MembershipId.parse(input.membershipId)
  function read(): Attributes | undefined {
    return collections().memberships.get(membershipId)?.attributes
  }
  function write(attributes: Attributes): Promise<boolean> {
    const changeId = AttributeChangeId.parse(newId())
    return sendOptimistic('setAttributes', { membershipId, changeId, attributes }, () => {
      const row = collections().memberships.get(membershipId)
      if (!row) return undefined
      const logged = collections().attributeChanges.utils.writeInsert({
        id: changeId,
        groupId: row.groupId,
        membershipId,
        playerId: row.playerId,
        before: row.attributes,
        after: attributes,
        by: currentPlayerId(),
        at: now(),
      })
      return Promise.all([
        logged,
        collections().memberships.utils.writeUpsert({ ...row, attributes }),
      ])
    }).saved
  }
  const before = read()
  if (before === undefined || sameValue(before, input.attributes)) return Promise.resolve(true)
  const saved = write(input.attributes)
  rememberUntilRefused(
    {
      label: { id: 'change.attributes' },
      undo: () =>
        sameValue(read(), input.attributes) ? write(before) : Promise.resolve(reportStale()),
      redo: () =>
        sameValue(read(), before) ? write(input.attributes) : Promise.resolve(reportStale()),
    },
    saved,
  )
  return saved
}

/**
 * A table's save: everyone edited there, as one batch, so each gets one
 * snapshot dated alike. Confirmed, not optimistic: it is a deliberate save of
 * many people, not a live edit, and the table keeps its draft until it lands.
 * An entry may equal what is stored, which logs a snapshot with no change.
 *
 * Undo is one step for the whole save: a new batch putting everyone back,
 * itself a snapshot (the log is append-only). It is refused if anyone's
 * attributes moved since, so it never overwrites someone else's edit.
 */
export function saveAttributes(input: {
  groupId: string
  entries: readonly { membershipId: string; attributes: Attributes }[]
}): Promise<boolean> {
  const groupId = GroupId.parse(input.groupId)
  const next = input.entries.map((entry) => ({
    membershipId: MembershipId.parse(entry.membershipId),
    attributes: entry.attributes,
  }))
  if (next.length === 0) return Promise.resolve(true)
  function read(membershipId: MembershipId): Attributes | undefined {
    return collections().memberships.get(membershipId)?.attributes
  }
  function write(
    entries: readonly { membershipId: MembershipId; attributes: Attributes }[],
  ): Promise<boolean> {
    return send('saveAttributes', {
      groupId,
      batchId: AttributeBatchId.parse(newId()),
      entries: entries.map((entry) => ({
        ...entry,
        changeId: AttributeChangeId.parse(newId()),
      })),
    })
  }
  function stands(entries: readonly { membershipId: MembershipId; attributes: Attributes }[]) {
    return entries.every((entry) => sameValue(read(entry.membershipId), entry.attributes))
  }
  const before = next.flatMap((entry) => {
    const attributes = read(entry.membershipId)
    return attributes === undefined ? [] : [{ membershipId: entry.membershipId, attributes }]
  })
  const saved = write(next)
  if (before.length === next.length) {
    rememberUntilRefused(
      {
        label: { id: 'change.attributesSaved', values: { count: next.length } },
        undo: () => (stands(next) ? write(before) : Promise.resolve(reportStale())),
        redo: () => (stands(before) ? write(next) : Promise.resolve(reportStale())),
      },
      saved,
    )
  }
  return saved
}

/** Optimistic like the attributes beside it: a tap on a playstyle shows at once. */
export function setPlaystyles(input: {
  membershipId: string
  playstyles: readonly AnyPlaystyle[]
}): Promise<boolean> {
  const membershipId = MembershipId.parse(input.membershipId)
  const next = [...input.playstyles]
  function read(): AnyPlaystyle[] | undefined {
    const row = collections().memberships.get(membershipId)
    return row && (row.playstyles ?? [])
  }
  function write(playstyles: AnyPlaystyle[]): Promise<boolean> {
    return sendOptimistic('setPlaystyles', { membershipId, playstyles }, () => {
      const row = collections().memberships.get(membershipId)
      return row && collections().memberships.utils.writeUpsert({ ...row, playstyles })
    }).saved
  }
  const before = read()
  if (before === undefined || sameValue(before, next)) return Promise.resolve(true)
  const saved = write(next)
  rememberUntilRefused(
    {
      label: { id: 'change.playstyles' },
      undo: () => (sameValue(read(), next) ? write(before) : Promise.resolve(reportStale())),
      redo: () => (sameValue(read(), before) ? write(next) : Promise.resolve(reportStale())),
    },
    saved,
  )
  return saved
}

/** Say two people should play together or apart, or forget it. */
export function setTie(input: {
  groupId: string
  a: string
  b: string
  kind: Tie['kind'] | 'none'
}): Promise<boolean> {
  const key = tieKey({
    groupId: GroupId.parse(input.groupId),
    a: PlayerId.parse(input.a),
    b: PlayerId.parse(input.b),
  })
  return reversible<Tie['kind'] | 'none'>({
    label: { id: 'change.tie' },
    read: () => collections().ties.get(key)?.kind ?? 'none',
    write: (kind) => send('setTie', { ...input, kind }),
    next: input.kind,
  })
}

/**
 * How a group shows itself. Only the fields given are sent and remembered, so
 * an undo puts back that field alone and never someone else's later change.
 */
export function setGroupIdentity(input: {
  groupId: string
  name?: string
  shortName?: string | null
  icon?: GroupIcon | null
  colour?: GroupColour | null
  /** One of the group's files, from `uploadGroupPicture`; `null` takes it away. */
  avatar?: MediaFileId | null
}): Promise<boolean> {
  const { groupId, ...next } = input
  const id = GroupId.parse(groupId)
  return reversible<typeof next>({
    label: { id: 'change.groupIdentity' },
    read() {
      const group = collections().groups.get(id)
      if (!group) return undefined
      return {
        ...(input.name === undefined ? {} : { name: group.name }),
        ...(input.shortName === undefined ? {} : { shortName: group.shortName ?? null }),
        ...(input.icon === undefined ? {} : { icon: group.icon ?? null }),
        ...(input.colour === undefined ? {} : { colour: group.colour ?? null }),
        ...(input.avatar === undefined ? {} : { avatar: group.avatar ?? null }),
      }
    },
    write: (value) => send('setGroupIdentity', { groupId: id, ...value }),
    next,
  })
}

/** How the group plays by default. Only the fields given are sent and remembered. */
export function setGroupDefaults(input: {
  groupId: string
  format?: GameFormat
  playersPerTeam?: number
}): Promise<boolean> {
  const { groupId, ...next } = input
  const id = GroupId.parse(groupId)
  return reversible<typeof next>({
    label: { id: 'change.defaults' },
    read() {
      const group = collections().groups.get(id)
      if (!group) return undefined
      return {
        ...(input.format === undefined ? {} : { format: group.format }),
        ...(input.playersPerTeam === undefined ? {} : { playersPerTeam: group.playersPerTeam }),
      }
    },
    write: (value) => send('setGroupDefaults', { groupId: id, ...value }),
    next,
  })
}

/**
 * The group's prices. Undoable like the caixa rules: a price is a setting and
 * moves no money, unlike a charge, which is corrected by a reversal. Confirmed,
 * never optimistic.
 */
export function setGroupFees(input: {
  groupId: string
  monthlyFee?: Centavos
  dropInFee?: Centavos
}): Promise<boolean> {
  const { groupId, ...next } = input
  const id = GroupId.parse(groupId)
  return reversible<typeof next>({
    label: { id: 'change.fees' },
    read() {
      const group = collections().groups.get(id)
      if (!group) return undefined
      return {
        ...(input.monthlyFee === undefined ? {} : { monthlyFee: group.monthlyFee }),
        ...(input.dropInFee === undefined ? {} : { dropInFee: group.dropInFee }),
      }
    },
    write: (value) => send('setGroupFees', { groupId: id, ...value }),
    next,
  })
}

/** Not undoable: the link may already be in someone's hands. */
export async function createInvite(input: {
  groupId: string
  sessionId?: string
  requires: InviteRequirement
}): Promise<InviteId | undefined> {
  const inviteId = InviteId.parse(newId().slice(0, 8))
  const applied = await send('createInvite', { ...input, inviteId })
  return applied ? inviteId : undefined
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

/** Not undoable: calling it off, or deleting it, is the explicit, confirmed way back. */
export async function createSession(input: {
  groupId: string
  name?: string
  venueId: string
  courtId?: string
  /** More places than the default (architecture.md section 18, "Places"). */
  places?: VenueUse[]
  startsAt: string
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

export function updateSession(input: {
  sessionId: string
  startsAt?: string
  /** `null` lifts the limit on places. */
  capacity?: number | null
  place?: { venueId: string; courtId?: string }
}): Promise<boolean> {
  const { sessionId, ...next } = input
  const id = SessionId.parse(sessionId)
  return reversible<typeof next>({
    label: { id: 'change.session' },
    read() {
      const session = collections().sessions.get(id)
      if (!session) return undefined
      const { venueId, courtId } = session
      return {
        ...(input.startsAt === undefined ? {} : { startsAt: session.startsAt }),
        ...(input.capacity === undefined ? {} : { capacity: session.capacity ?? null }),
        ...(input.place === undefined
          ? {}
          : { place: { venueId, ...(courtId === undefined ? {} : { courtId }) } }),
      }
    },
    write: (value) => send('updateSession', { sessionId, ...value }),
    next,
  })
}

/** Name a day, or take its name away with `null`. */
export function renameSession(input: { sessionId: string; name: string | null }): Promise<boolean> {
  const id = SessionId.parse(input.sessionId)
  return reversible<string | null>({
    label: { id: 'change.sessionName' },
    read() {
      const session = collections().sessions.get(id)
      return session ? (session.name ?? null) : undefined
    },
    write: (name) => send('renameSession', { sessionId: id, name }),
    next: input.name,
  })
}

/**
 * Write the day's description, or take it away with `null`. Undoable, like
 * its name: it is a setting of the pelada.
 */
export function setSessionDescription(input: {
  sessionId: string
  description: Markdown | null
}): Promise<boolean> {
  const id = SessionId.parse(input.sessionId)
  return reversible<Markdown | null>({
    label: { id: 'change.sessionDescription' },
    read() {
      const session = collections().sessions.get(id)
      return session ? (session.description ?? null) : undefined
    },
    write: (description) => send('setSessionDescription', { sessionId: id, description }),
    next: input.description,
  })
}

/**
 * When the day is meant to be and when it really was, all four at once.
 * Compare-and-set and undoable, like its other settings: the undo is the same
 * command back, and only while nobody changed the times since.
 */
export function setSessionTimes(input: {
  sessionId: string
  times: SessionTimes
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  function read(): SessionTimes | undefined {
    const session = collections().sessions.get(sessionId)
    return session ? sessionTimesOf(session) : undefined
  }
  return reversible<SessionTimes>({
    label: { id: 'change.sessionTimes' },
    read,
    write(after) {
      const before = read()
      return before === undefined
        ? Promise.resolve(reportStale())
        : send('setSessionTimes', { sessionId, before, after })
    },
    next: input.times,
  })
}

export function setSessionRules(input: {
  sessionId: string
  playersPerTeam?: number
  matchMinutes?: MatchLength
  /** `null` lifts the limit on places. */
  capacity?: number | null
}): Promise<boolean> {
  const { sessionId, ...next } = input
  const id = SessionId.parse(sessionId)
  return reversible<typeof next>({
    label: { id: 'change.rules' },
    read() {
      const session = collections().sessions.get(id)
      if (!session) return undefined
      return {
        ...(input.playersPerTeam === undefined ? {} : { playersPerTeam: session.playersPerTeam }),
        ...(input.matchMinutes === undefined ? {} : { matchMinutes: session.matchMinutes }),
        ...(input.capacity === undefined ? {} : { capacity: session.capacity ?? null }),
      }
    },
    write: (value) => send('setSessionRules', { sessionId, ...value }),
    next,
  })
}

type TallyValue = { totalGoals: number; scorers: { playerId: string; goals: number }[] }

/** The day's goals without matches. Each save appends: the latest stands. */
export function saveTally(input: { sessionId: string } & TallyValue): Promise<boolean> {
  const id = SessionId.parse(input.sessionId)
  function rows() {
    return collections().tallies.toArray.filter((tally) => tally.sessionId === id)
  }
  return reversible<TallyValue | 'none'>({
    label: { id: 'change.tally' },
    read() {
      const tally = currentTallies(rows()).get(id)
      return tally ? { totalGoals: tally.totalGoals, scorers: tally.scorers } : 'none'
    },
    write: (value) =>
      send('saveTally', {
        ...(value === 'none' ? { totalGoals: 0, scorers: [], retracted: true as const } : value),
        sessionId: id,
        tallyId: TallyId.parse(newId()),
        at: now(),
        seq: rows().reduce((max, tally) => Math.max(max, tally.seq + 1), 0),
      }),
    next: { totalGoals: input.totalGoals, scorers: input.scorers },
  })
}

/** Not undoable: everyone who confirmed is told, so it asks first. */
export function cancelSession(input: { sessionId: string }): Promise<boolean> {
  return send('cancelSession', input)
}

/**
 * Record a player's answer. Changing an answer re-stamps the time, so someone
 * who drops out and comes back goes to the end of the line. That is also why
 * it is not in the undo history: undo would be a way around the line.
 */
export function answerSession(
  input: { sessionId: string; playerId: string; answer: 'in' | 'out' },
  /** A link-in guest has no account: the request goes out with no actor. */
  options: { asLinkGuest?: boolean } = {},
): Promise<boolean> {
  return send(
    'answerSession',
    { ...input, attendanceId: newId() },
    options.asLinkGuest === true ? { actor: null } : undefined,
  )
}

/** Optimistic: on court, the tap has to answer at once. */
export function markPresence(input: { attendanceId: string; present: boolean }): void {
  const attendanceId = AttendanceId.parse(input.attendanceId)
  function write(present: boolean | null): Promise<boolean> {
    return sendOptimistic('markPresence', { attendanceId, present }, () => {
      const row = collections().attendances.get(attendanceId)
      return row && collections().attendances.utils.writeUpsert({ ...row, present })
    }).saved
  }
  function read(): boolean | null {
    return collections().attendances.get(attendanceId)?.present ?? null
  }
  const before = read()
  rememberUntilRefused(
    {
      label: { id: 'change.presence' },
      undo: () => (read() === input.present ? write(before) : Promise.resolve(reportStale())),
      redo: () => (read() === before ? write(input.present) : Promise.resolve(reportStale())),
    },
    write(input.present),
  )
}

export function startSession(input: { sessionId: string }): Promise<boolean> {
  return send('startSession', input)
}

/**
 * Close the session and open the best-player poll for everyone who was there;
 * the server also records the court price among those present. Confirmed, as
 * money is, and not undoable: the poll and the recap reach the whole group.
 */
export function finishSession(input: { sessionId: string }): Promise<boolean> {
  return send('finishSession', {
    sessionId: input.sessionId,
    pollId: PollId.parse(newId()),
    courtEntryId: LedgerEntryId.parse(newId()),
  })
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

/** Undoing a match also takes back what its mix did to the teams. */
async function matchMade(
  matchUp: MatchUp,
  command: 'change.matchStarted' | 'change.matchRecorded',
  make: (matchId: MatchId) => Promise<boolean>,
  /** What else the match's making changed, taken back and redone after it. */
  also?: { undone: () => Promise<boolean>; redone: () => Promise<boolean> },
): Promise<MatchId | undefined> {
  const matchId = MatchId.parse(newId())
  const sessionId = SessionId.parse(matchUp.sessionId)
  const before = currentTeams(sessionId)
  if (!(await make(matchId))) return undefined
  const moved = matchUp.keepAsTeams ? teamChanges(before, currentTeams(sessionId)) : []
  remember({
    label: { id: command },
    async undo() {
      /* Checked first, so a refusal does not leave the match gone and its mix standing. */
      if (!teamsStandAt(sessionId, moved, 'after')) return reportStale()
      if (!(await send('discardMatch', { matchId }))) return false
      if (!(await applyTeamChanges(sessionId, reverseChanges(moved)))) return false
      return also ? also.undone() : true
    },
    async redo() {
      if (!teamsStandAt(sessionId, moved, 'before')) return reportStale()
      if (!(await send('restoreMatch', { matchId }))) return false
      if (!(await applyTeamChanges(sessionId, moved))) return false
      return also ? also.redone() : true
    },
  })
  return matchId
}

/**
 * Starting a match is one step of undo: the match is discarded, the teams go
 * back, and the plan for the next match, which the start deleted, is put back
 * if none stands. Redo restores the match and clears the plan again.
 */
export function startSessionMatch(input: MatchUp): Promise<MatchId | undefined> {
  const sessionId = SessionId.parse(input.sessionId)
  const plan = currentNextPlan(sessionId)
  return matchMade(
    input,
    'change.matchStarted',
    (matchId) => send('startSessionMatch', { ...input, matchId, at: now() }),
    plan === null
      ? undefined
      : {
          /* Someone may have said something new meanwhile: theirs stands. */
          undone: () =>
            currentNextPlan(sessionId) === null
              ? applyNextPlan(sessionId, null, plan)
              : Promise.resolve(true),
          redone: () =>
            sameNextPlan(currentNextPlan(sessionId), plan)
              ? applyNextPlan(sessionId, plan, null)
              : Promise.resolve(true),
        },
  )
}

/** A match entered after it happened. Confirmed first: there is no rush. */
export function recordMatch(
  input: MatchUp & {
    /** `minute` only when someone said it: never read from when the goal was typed in. */
    goals: { teamId: string; scorerId?: string; ownGoal?: true; minute?: number }[]
  },
): Promise<MatchId | undefined> {
  const goals = input.goals.map((goal) => ({ ...goal, eventId: newId() }))
  return matchMade(input, 'change.matchRecorded', (matchId) =>
    send('recordMatch', { ...input, goals, matchId, at: now() }),
  )
}

export async function discardMatch(input: { matchId: string }): Promise<boolean> {
  if (!(await send('discardMatch', input))) return false
  remember({
    label: { id: 'change.matchDiscarded' },
    announce: true,
    undo: () => send('restoreMatch', input),
    redo: () => send('discardMatch', input),
  })
  return true
}

/**
 * When a match was meant to be and when it really was, all four at once, as
 * a session's times. Compare-and-set and undoable: the undo is the same
 * command back, only while nobody changed them since. Correcting a live
 * match's start moves its clock, as it should: the clock is read from it.
 */
export function setMatchTimes(input: { matchId: string; times: MatchTimes }): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  function read(): MatchTimes | undefined {
    const match = collections().matches.get(matchId)
    return match ? matchTimesOf(match) : undefined
  }
  return reversible<MatchTimes>({
    label: { id: 'change.match.times' },
    read,
    write(after) {
      const before = read()
      return before === undefined
        ? Promise.resolve(reportStale())
        : send('setMatchTimes', { matchId, before, after })
    },
    next: input.times,
  })
}

/**
 * Home becomes away in a session match. Confirmed first; undone by swapping
 * back, only while nobody swapped them since.
 */
export async function swapMatchSides(input: { matchId: string }): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  const match = collections().matches.get(matchId)
  if (!match) return false
  const { homeTeamId, awayTeamId } = match
  function swap(home: typeof homeTeamId): Promise<boolean> {
    return collections().matches.get(matchId)?.homeTeamId === home
      ? send('swapMatchSides', { matchId, homeTeamId: home })
      : Promise.resolve(reportStale())
  }
  if (!(await send('swapMatchSides', { matchId, homeTeamId }))) return false
  remember({
    label: { id: 'change.match.sides' },
    undo: () => swap(awayTeamId),
    redo: () => swap(homeTeamId),
  })
  return true
}

/**
 * The colours one side wore in this match, over its team's. Confirmed first,
 * and undoable while the side still wears what this change put on it.
 */
export function setMatchColours(input: {
  matchId: string
  side: Side
  colours: TeamColours | null
}): Promise<boolean> {
  const matchId = MatchId.parse(input.matchId)
  function read(): TeamColours | null | undefined {
    const side = collections().matches.get(matchId)?.context.sides?.[input.side]
    return side === undefined ? undefined : (side.colours ?? null)
  }
  return reversible({
    label: { id: 'change.match.colours' },
    read,
    write: (colours) => send('setMatchColours', { matchId, side: input.side, colours }),
    next: input.colours,
  })
}

export function startMatch(input: { matchId: string }): Promise<boolean> {
  return send('startMatch', { matchId: input.matchId, at: now() })
}

/** Undoable for a session match; a championship's result moves the bracket on. */
export async function finishMatch(input: { matchId: string }): Promise<boolean> {
  const match = collections().matches.get(MatchId.parse(input.matchId))
  const at = now()
  if (!(await send('finishMatch', { matchId: input.matchId, at }))) return false
  if (match?.context.kind === 'session' && match.startedAt !== undefined) {
    remember({
      label: { id: 'change.matchEnded' },
      announce: true,
      undo: () => send('reopenMatch', { matchId: input.matchId }),
      redo: () => send('finishMatch', { matchId: input.matchId, at }),
    })
  }
  return true
}

/** Knockout only: say who goes through after a draw. The score does not change. */
export function recordDecider(input: { matchId: string; teamId: string }): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
  return send('recordDecider', {
    eventId: base.id,
    matchId: base.matchId,
    at: base.at,
    seq: base.seq,
    teamId: input.teamId,
  })
}

/** Say that a score-only goal was yours. It counts once a teammate or the organizer confirms. */
export function claimGoal(input: { matchId: string; goalId: string }): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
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
 * the API agrees. Trust, so it is settled once and not undone.
 */
export function settleClaim(input: {
  matchId: string
  claimId: string
  decision: 'confirm' | 'reject'
}): Promise<boolean> {
  const base = stamp(MatchId.parse(input.matchId))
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
 * Money is never optimistic and never in the undo history: a wrong entry is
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
 * the place of the old, which stays in the log. Money: confirmed first and
 * never in the undo history.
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
  return send('recordExpense', {
    groupId: input.groupId,
    ...(title ? { title } : {}),
    category: input.category,
    amount: input.amount,
    paidBy: input.paidBy,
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
 * A rateio: a name and the people who share its expenses. Not in the undo
 * history: it lives on the caixa, where undo is hidden next to money.
 */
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
 * What members may do and see in the caixa. Undoable like the group's other
 * settings: it changes no money.
 */
export function setLedgerSettings(input: {
  groupId: string
  settings: LedgerSettings
}): Promise<boolean> {
  const id = GroupId.parse(input.groupId)
  return reversible({
    label: { id: 'change.ledgerSettings' },
    read: () => collections().groups.get(id)?.ledger,
    write: (settings) => send('setLedgerSettings', { groupId: id, settings }),
    next: input.settings,
  })
}

/* ---------------------------------- Polls ---------------------------------- */

export function castVote(input: { pollId: string; choiceId: string }): Promise<boolean> {
  const id = PollId.parse(input.pollId)
  const voter = currentPlayerId()
  return reversible<string | null>({
    label: { id: 'change.vote' },
    read() {
      const poll = collections().polls.get(id)
      if (poll?.kind !== 'bestGoal') return undefined
      return poll.votes.find((vote) => vote.voterId === voter)?.choiceId ?? null
    },
    write: (choiceId) => send('castVote', { pollId: id, choiceId }),
    next: input.choiceId,
  })
}

/**
 * The viewer's ranking of the best of a session, sent whole: it is built as a
 * draft and submitted, so dragging never waits on the API. An empty ranking
 * takes it back. Undoable like a vote, and only while the ballot is still
 * what this change made it.
 */
export function submitBallot(input: {
  sessionId: string
  ranking: readonly string[]
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const voter = currentPlayerId()
  /* The session's poll, or the id of the one the first ballot creates. */
  const fresh = PollId.parse(newId())
  function poll() {
    return [...collections().polls.values()].find(
      (row) => row.sessionId === sessionId && row.kind === 'bestPlayer',
    )
  }
  return reversible<PlayerId[]>({
    label: { id: 'change.ballot' },
    read() {
      const current = poll()
      if (current === undefined) return collections().sessions.has(sessionId) ? [] : undefined
      if (current.kind !== 'bestPlayer') return undefined
      return [...(current.ballots.find((ballot) => ballot.voterId === voter)?.ranking ?? [])]
    },
    write: (ranking) => send('submitBallot', { sessionId, pollId: poll()?.id ?? fresh, ranking }),
    next: input.ranking.map((id) => PlayerId.parse(id)),
  })
}

/* ---------------------------------- Trust ---------------------------------- */
/* Trust is never in the undo history: a vouch or a verification is a statement others act on. */

export function vouchFor(input: { groupId: string; playerId: string }): Promise<boolean> {
  return send('vouchFor', { ...input, vouchId: VouchId.parse(newId()) })
}

/*
 * Reviews are trust too (architecture.md section 26): confirmed first, and not
 * in the undo history. Others read them and the rating moves with them; the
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
/* Not undoable: applicants and other groups act on these. */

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
  return send('decideApplication', {
    ...input,
    attendanceId: AttendanceId.parse(newId()),
    membershipId: MembershipId.parse(newId()),
    teamId: TeamId.parse(newId()),
  })
}

/** Only someone who posted that they are free can be invited. */
export function inviteToCall(input: { callId: string; playerId: string }): Promise<boolean> {
  return send('inviteToCall', input)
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
  return send('updateMember', {
    membershipId: MembershipId.parse(input.membershipId),
    position: input.position,
  })
}
