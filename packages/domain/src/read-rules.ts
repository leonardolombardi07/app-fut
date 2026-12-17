import { bestOfBefore, bestShown, type RankedBallot, type Voices } from './best-of'
import { takesPrice, tallyVotes, type OpenCall, type Poll } from './community'
import { type CompetitionPoll } from './competition-awards'
import { contactAsSeen } from './contact'
import { type ResourceName } from './contract'
import { keeperViewOf, type Group } from './group'
import { type Instant } from './ids'
import {
  defaultLedgerSettings,
  ledgerAccess,
  type LedgerEntry,
  type LedgerSettings,
} from './ledger'
import { ledgerRowsSeen, receiptsNamedBy } from './ledger-view'
import { centavos } from './money'
import { can } from './permissions'
import { type Person } from './person'
import { type Photo, shownPhoto } from './photo'
import { type Player } from './player'
import { type Session } from './session'
import { type PaymentClaim } from './payment-claim'
import { type MemberRole } from './player-standing'

/*
 * Who reads what (architecture.md section 10, "Who reads what"): four rules,
 * and nothing is read that none of them allows.
 *
 * 1. A group's data is read only by its members.
 * 2. What is about you is yours.
 * 3. What an organizer published is read by everyone.
 * 4. A Person's minimal card is read by any signed-in person; the full profile
 *    only by members of a group in common.
 *
 * A group's assessments and records never leave the group, whatever else
 * applies. A day someone from outside was hired to play is theirs (rule 2),
 * its own rows alone, its polls included but never its media or money: a
 * player's always, a goalkeeper's when the group opens it to its hired
 * keepers (`KeeperView`, the owner, 2026-12-10); with the switch off, the
 * keeper reads his job alone on every path (the owner, 2026-12-11). Pure: the
 * API gathers the facts (`apps/api/src/scope.ts`) and asks here, on every
 * request; the named queries answer the same rules for what
 * they serve (`@repo/rules` `queries.ts`).
 */

/** The four rules, by number, for the decisions below and their tests. */
export type ReadRule = 'member' | 'own' | 'published' | 'card'

/** What a signed-in person may read, worked out once per request. */
export type Reader = {
  /** The signed-in person: their Person's id once they have one, else their player id. */
  actor: string
  /** The actor and each Player linked to them: a row about any of them is theirs (rule 2). */
  selves: ReadonlySet<string>
  /** The groups one of their Players is a member of, any role (rule 1). */
  groups: ReadonlySet<string>
  /** Their role in each of those groups: the strongest, should two of their Players be there. */
  roles: ReadonlyMap<string, MemberRole>
  /** Groups where they may see `ties`. */
  ties: ReadonlySet<string>
  /** Groups whose roster they manage: they see that group's invitations to others. */
  roster: ReadonlySet<string>
  /** They manage calls somewhere: they read the posts of people free to play. */
  calls: boolean
  /** Groups whose calls they manage: they read the network card of whoever answers one. */
  callGroups: ReadonlySet<string>
  /** Groups whose board they may operate: they read a day's team drafts there. */
  board: ReadonlySet<string>
  /** Groups whose championships they manage: they read a championship's team drafts there. */
  championships: ReadonlySet<string>
  /** Groups whose caixa they manage: they read everyone's payment claims there. */
  caixa: ReadonlySet<string>
  /** Groups whose entry policy they set: they read who was let past it there. */
  policy: ReadonlySet<string>
  /**
   * The pelada days they were hired to play from outside the group
   * (`hiredDays`): each day's own rows, nothing else of its group.
   */
  days: ReadonlySet<string>
  /**
   * Rule 4's group in common: every member Player of their groups, and the
   * Person each is linked to, themselves included. A visitor Player (a hired
   * keeper, a guest of one day) or one who left is not here, either way.
   */
  teammates: ReadonlySet<string>
}

/** A member Player in a group, as the reader's facts need it. */
export type MemberFact = { groupId: string; playerId: string; role: MemberRole }

/**
 * The reader's facts from the rows that decide them: `members` holds only
 * standing members of live groups (someone who left, or who only played a
 * day there, is not one), `links` every Player's link to its Person.
 */
export function readerFrom(input: {
  actor: string
  selves: ReadonlySet<string>
  members: readonly MemberFact[]
  links: readonly { id: string; personId?: string | undefined }[]
  /** The days they were hired to play from outside (`hiredDays`). Absent: none. */
  days?: Iterable<string>
}): Reader {
  const { actor, selves } = input
  const groups = new Set<string>()
  const ties = new Set<string>()
  const roster = new Set<string>()
  const board = new Set<string>()
  const championships = new Set<string>()
  const caixa = new Set<string>()
  const policy = new Set<string>()
  const callGroups = new Set<string>()
  const roles = new Map<string, MemberRole>()
  for (const member of input.members) {
    if (!selves.has(member.playerId)) continue
    groups.add(member.groupId)
    const held = roles.get(member.groupId)
    if (held === undefined || roleRank[member.role] > roleRank[held]) {
      roles.set(member.groupId, member.role)
    }
    if (can(member.role, 'ties.view')) ties.add(member.groupId)
    if (can(member.role, 'roster.edit')) roster.add(member.groupId)
    if (can(member.role, 'board.operate')) board.add(member.groupId)
    if (can(member.role, 'competition.manage')) championships.add(member.groupId)
    if (can(member.role, 'ledger.edit')) caixa.add(member.groupId)
    if (can(member.role, 'policy.edit')) policy.add(member.groupId)
    if (can(member.role, 'call.manage')) callGroups.add(member.groupId)
  }
  const teammates = new Set<string>(selves)
  for (const member of input.members) {
    if (groups.has(member.groupId)) teammates.add(member.playerId)
  }
  for (const link of input.links) {
    if (link.personId !== undefined && teammates.has(link.id)) teammates.add(link.personId)
  }
  return {
    actor,
    selves,
    groups,
    roles,
    ties,
    roster,
    calls: callGroups.size > 0,
    callGroups,
    board,
    championships,
    caixa,
    policy,
    teammates,
    days: new Set(input.days ?? []),
  }
}

const roleRank: Record<MemberRole, number> = { guest: 0, member: 1, admin: 2 }

/** Whether a call for a pelada took one of `selves`: their answer was accepted. */
function hiredThrough(call: OpenCall, selves: ReadonlySet<string>): boolean {
  return call.applications.some(
    (application) => application.status === 'accepted' && selves.has(application.playerId),
  )
}

/**
 * The pelada days a reader was hired to play through a group's call (rule 2:
 * a day they take part in): a player's always; a goalkeeper's only where the
 * group opens the day to its hired keepers (`keeperViewOf` is `day`). A group
 * they are a member of is read by rule 1 already.
 */
export function hiredDays(input: {
  selves: ReadonlySet<string>
  calls: readonly OpenCall[]
  groups: readonly { id: string; keeperView?: Group['keeperView'] }[]
}): Set<string> {
  const opened = new Set<string>(
    input.groups.filter((group) => keeperViewOf(group) === 'day').map((group) => group.id),
  )
  const days = new Set<string>()
  for (const call of input.calls) {
    if (call.kind !== 'session' || !hiredThrough(call, input.selves)) continue
    if (!takesPrice(call) || opened.has(call.groupId)) days.add(call.sessionId)
  }
  return days
}

/**
 * Whether the reader reads an open call's own facts (when, where, how it is
 * played, how many places are left), asked by id from any group: its group's
 * members (rule 1), whoever it names, in any state of their answer (rule 2),
 * and whoever the network feed offers it to (rule 3, `offeredInFeed`, which
 * the caller works out, asked last). Anyone else is told nothing of it.
 */
export function readsCall(
  reader: Reader,
  call: { groupId: string; applications: readonly { playerId: string }[] },
  offered: () => boolean,
): boolean {
  if (reader.groups.has(call.groupId)) return true
  if (call.applications.some((row) => reader.selves.has(row.playerId))) return true
  return offered()
}

/** What decides who reads a player's network card, beyond the reader. */
export type CardFacts = {
  /** The groups whose calls the player answered or was asked to, in any state. */
  appliedTo: ReadonlySet<string>
  /** The player posted that they are free to play. */
  posted: boolean
}

/**
 * Whether the reader reads a player's network card (position, foot, what is
 * verified, days played, reliability): themself (rule 2), a member of a group
 * in common (rule 4's full profile), whoever runs the calls of a group the
 * player answered (they gave it to that group), and whoever runs calls
 * anywhere when the player posted that they are free (they gave it to the
 * network). Everyone else gets the minimal card of the lists, never this.
 */
export function readsNetworkCard(
  reader: Reader,
  player: { id: string; personId?: string | undefined },
  facts: CardFacts,
): boolean {
  if (reader.selves.has(player.id) || reader.teammates.has(player.id)) return true
  if (player.personId !== undefined && reader.teammates.has(player.personId)) return true
  if (facts.posted && reader.calls) return true
  return [...facts.appliedTo].some((group) => reader.callGroups.has(group))
}

/** What a rule needs to know of a row beyond its own fields. */
export type RowFacts = {
  /** The row's stored scope (`g:`, `k:`, `s:`, `p:`, `v:`, `c:`), or null when its parent is gone. */
  scope: string | null
  /**
   * The pelada day a day's own row belongs to: the session itself, its
   * matches and their events, its teams, answers, next match, tally and
   * polls. Absent for any other row.
   */
  session?: string | undefined
  /** The ids the rows the reader sees elsewhere name: who gets a card (rule 4). Asked at most once a request. */
  named: () => ReadonlySet<string>
  /** A player's shown photo, for a photo row: a card shows that one alone. */
  shownPhotoOf: (playerId: string) => string | undefined
  /** A group's picture, for a media file: a group's face shows that one alone. */
  avatarOf: (groupId: string) => string | undefined
  /**
   * Whether this Person waits to be erased (C27.14): to everyone but
   * themself they are already gone (their invitations are withdrawn).
   */
  erasing: (personId: string) => boolean
  /** What of the caixa the reader is sent (`caixaSeen`). Asked at most once a request. */
  caixa: () => CaixaSeen
}

/** The caixa's entries and receipts a reader is sent, by id. */
export type CaixaSeen = { entries: ReadonlySet<string>; receipts: ReadonlySet<string> }

/**
 * What of the caixa a reader is sent in their groups, as a subject sends it
 * (`@repo/rules` `subjects.ts` asks the same rules): the entries their
 * visibility lets them see (`ledgerRowsSeen`, C27.4), and the receipts those
 * entries and the payment claims they read name (C27.5). `ledger` and
 * `claims` are the stored rows, any group's.
 */
export function caixaSeen(
  reader: Reader,
  settingsOf: (groupId: string) => LedgerSettings | undefined,
  ledger: readonly LedgerEntry[],
  claims: readonly PaymentClaim[],
): CaixaSeen {
  const byGroup = new Map<string, LedgerEntry[]>()
  for (const entry of ledger) {
    if (!reader.groups.has(entry.groupId)) continue
    const list = byGroup.get(entry.groupId) ?? []
    list.push(entry)
    byGroup.set(entry.groupId, list)
  }
  const entries: LedgerEntry[] = []
  for (const [groupId, rows] of byGroup) {
    const role = reader.roles.get(groupId)
    if (role === undefined) continue
    const access = ledgerAccess(role, settingsOf(groupId) ?? defaultLedgerSettings)
    entries.push(...ledgerRowsSeen(reader.selves, access, rows))
  }
  const read = claims.filter((claim) => seesClaim(reader, claim))
  return {
    entries: new Set(entries.map((entry) => entry.id)),
    receipts: receiptsNamedBy([...entries, ...read]),
  }
}

/**
 * Who reads a review's row (architecture.md section 26): its author, and in
 * its group whoever may see who reviewed whom (`reviews.view`). Everyone else
 * in the group reads only the projections (`reviewSummary`, `reviewTrend`),
 * by named query. The list and the subjects ask this (C27.6).
 */
export function readsReview(
  role: MemberRole | undefined,
  selves: ReadonlySet<string>,
  review: { reviewerId: string },
): boolean {
  return (role !== undefined && can(role, 'reviews.view')) || selves.has(review.reviewerId)
}

/**
 * Who reads a group's invite links: who makes and revokes them
 * (`session.manage`). An invite's id is its link's code, so whoever reads the
 * row could hand the link out. The list and the subjects ask this (C27.7).
 */
export function readsInvites(role: MemberRole | undefined): boolean {
  return role !== undefined && can(role, 'session.manage')
}

/** Rule 2, and rule 1 for who manages the caixa. */
function seesClaim(reader: Reader, claim: { playerId: string; groupId: string }): boolean {
  return reader.selves.has(claim.playerId) || reader.caixa.has(claim.groupId)
}

type Decide = (reader: Reader, row: unknown, facts: RowFacts) => boolean

function fieldOf(row: unknown, name: string): string | undefined {
  const value: unknown =
    typeof row === 'object' && row !== null ? Reflect.get(row, name) : undefined
  return typeof value === 'string' ? value : undefined
}

function groupOf(scope: string | null): string | undefined {
  return scope?.startsWith('g:') === true ? scope.slice(2) : undefined
}

/** An open championship or league belongs to no group: it is published (rule 3). */
function published(scope: string | null): boolean {
  return scope !== null && (scope.startsWith('k:') || scope.startsWith('s:'))
}

/** Rule 1, and rule 3 for an open championship's rows. */
function groupData(reader: Reader, _row: unknown, { scope }: RowFacts): boolean {
  if (published(scope)) return true
  const group = groupOf(scope)
  return group !== undefined && reader.groups.has(group)
}

/**
 * A day's own rows, the ones whoever was hired from outside to play it reads
 * (`Reader.days`): the list opens these by `dayData`, and the subjects open
 * these alone to such a reader (`@repo/rules` `subjects.ts`, C27.8).
 */
export const hiredDayReads: ReadonlySet<ResourceName> = new Set<ResourceName>([
  'sessions',
  'attendances',
  'teams',
  'nextMatches',
  'tallies',
  'matches',
  'matchEvents',
  'polls',
])

/** Rule 1, and a day's own rows to whoever was hired from outside to play it (`Reader.days`). */
function dayData(reader: Reader, row: unknown, facts: RowFacts): boolean {
  if (groupData(reader, row, facts)) return true
  return facts.session !== undefined && reader.days.has(facts.session)
}

/** Rule 1 behind a permission the reader holds in that group. */
function groupDataWith(gate: (reader: Reader) => ReadonlySet<string>): Decide {
  return (reader, _row, { scope }) => {
    const group = groupOf(scope)
    return group !== undefined && gate(reader).has(group)
  }
}

/** Rule 3: the venue directory and its agenda are every signed-in person's. */
function directory(): boolean {
  return true
}

/** Rule 2. */
function own(reader: Reader, row: unknown, field: string): boolean {
  const id = fieldOf(row, field)
  return id !== undefined && reader.selves.has(id)
}

/**
 * Whether a Player or Person row is read at all: in full (`fullView`) or as
 * a card, when a row the reader sees names them (rule 4: a card to anyone
 * signed in, but a list holds only those it has a reason to).
 */
function personRow(reader: Reader, row: unknown, facts: RowFacts): boolean {
  const id = fieldOf(row, 'id')
  if (id === undefined) return false
  return fullView(reader, row) || facts.named().has(id)
}

/** A Person waiting to be erased reads to themself alone: no card of them anywhere (C27.14). */
function personOnly(reader: Reader, row: unknown, facts: RowFacts): boolean {
  const id = fieldOf(row, 'id')
  if (id !== undefined && !reader.selves.has(id) && facts.erasing(id)) return false
  return personRow(reader, row, facts)
}

/**
 * Who reads each resource. A resource with no entry here does not compile;
 * a name that is not a resource reads nothing (`seesRow`).
 */
const access: Record<ResourceName, Decide> = {
  /* Rule 4 (rule 1 for a Player of their group, rule 2 for their own). */
  players: personRow,
  people: personOnly,
  /* A group's row is its members'; a group named where they look shows its face (`groupAsRead`). */
  groups: (reader, row, facts) => {
    const id = fieldOf(row, 'id')
    return id !== undefined && (reader.groups.has(id) || facts.named().has(id))
  },
  /* A face's picture comes with it: whoever reads a card reads its shown photo. */
  photos: (reader, row, facts) => {
    const playerId = fieldOf(row, 'playerId')
    if (playerId === undefined) return false
    if (reader.teammates.has(playerId) || reader.selves.has(playerId)) return true
    return facts.named().has(playerId) && facts.shownPhotoOf(playerId) === fieldOf(row, 'id')
  },
  /*
   * Rule 2, and a post to the organizers who hire (rule 3, to `call.manage`
   * somewhere). Its Person is `personId` from shape 18, `playerId` before.
   */
  availabilities: (reader, row) =>
    reader.calls || own(reader, row, 'personId') || own(reader, row, 'playerId'),
  /* Rule 2, and rule 1 for who manages the roster. */
  groupInvitations: (reader, row) =>
    own(reader, row, 'playerId') || reader.roster.has(fieldOf(row, 'groupId') ?? ''),
  /* Rule 2 (the person a line names), and rule 1 for who manages the roster. */
  playerLinks: (reader, row) =>
    own(reader, row, 'personId') || reader.roster.has(fieldOf(row, 'groupId') ?? ''),
  /* Rule 2, and rule 1 for who manages the caixa. */
  paymentClaims: (reader, row) =>
    seesClaim(reader, {
      playerId: fieldOf(row, 'playerId') ?? '',
      groupId: fieldOf(row, 'groupId') ?? '',
    }),
  /* A venue's pictures are the directory's (rule 3); a group's file is its members' (rule 1). */
  mediaFiles: (reader, row, facts) => {
    const owner: unknown =
      typeof row === 'object' && row !== null ? Reflect.get(row, 'owner') : undefined
    const group = fieldOf(owner, 'groupId')
    if (group === undefined) return true
    if (groupData(reader, row, facts)) return true
    return facts.named().has(group) && facts.avatarOf(group) === fieldOf(row, 'id')
  },
  venues: directory,
  venueChanges: directory,
  clubs: directory,
  venueMedia: directory,
  /* The agenda shows who holds a court (rule 3); a booking's price and note are left to C20.7's field rules. */
  bookings: directory,
  ties: groupDataWith((reader) => reader.ties),
  /* A draft is read only by who may make it: a day's by the board's operators, a championship's by its managers. */
  teamDrafts: (reader, row, facts) => {
    const context: unknown =
      typeof row === 'object' && row !== null ? Reflect.get(row, 'context') : undefined
    const gate = fieldOf(context, 'kind') === 'competition' ? reader.championships : reader.board
    return groupDataWith(() => gate)(reader, row, facts)
  },
  /*
   * A call is its group's: every applicant's id is on it. Whoever answers one
   * from outside reads it by query, with their own answer alone (rule 2).
   */
  openCalls: groupData,
  /* Nobody: an application row reaches a reader only folded into its call (C30.12). */
  callApplications: () => false,
  attributeChanges: groupData,
  /* Rule 1 for who hands the links out (C27.7). */
  invites: (reader, row, facts) =>
    groupData(reader, row, facts) && readsInvites(reader.roles.get(groupOf(facts.scope) ?? '')),
  /* A day's own rows, its polls included (the owner, 2026-12-11); its media and money stay the group's. */
  sessions: dayData,
  attendances: dayData,
  teams: dayData,
  nextMatches: dayData,
  tallies: dayData,
  matches: dayData,
  matchEvents: dayData,
  /* Rule 1, cut by the caixa's visibility (C27.4). */
  ledger: (reader, row, facts) =>
    groupData(reader, row, facts) && facts.caixa().entries.has(fieldOf(row, 'id') ?? ''),
  /* A receipt goes where what it is attached to goes, and to whoever uploaded it (C27.5). */
  attachments: (reader, row, facts) =>
    groupData(reader, row, facts) &&
    (own(reader, row, 'uploadedBy') || facts.caixa().receipts.has(fieldOf(row, 'id') ?? '')),
  media: groupData,
  mediaNotes: groupData,
  pools: groupData,
  competitions: groupData,
  rulings: groupData,
  competitionLog: groupData,
  noticesSeen: groupData,
  series: groupData,
  polls: dayData,
  competitionPolls: groupData,
  /* Nobody: a ballot row reaches a reader only folded into its poll, cut by `pollAsRead`. */
  ballots: () => false,
  vouches: groupData,
  /* Rule 1 for the reviews' readers, rule 2 for their author (C27.6). */
  reviews: (reader, row, facts) =>
    groupData(reader, row, facts) &&
    readsReview(reader.roles.get(groupOf(facts.scope) ?? ''), reader.selves, {
      reviewerId: fieldOf(row, 'reviewerId') ?? '',
    }),
  /* Who was let past the entry policy is the organizers' to know, as the subjects cut it (C26.2). */
  overrides: groupDataWith((reader) => reader.policy),
}

function isResourceName(name: string): name is ResourceName {
  return Object.hasOwn(access, name)
}

/** Whether the reader sees a row of `resource`. Anything no rule allows is denied. */
export function seesRow(reader: Reader, resource: string, row: unknown, facts: RowFacts): boolean {
  if (!isResourceName(resource)) return false
  return access[resource](reader, row, facts)
}

/**
 * Whether one photo file, fetched by its id, is a card's face: the photo the
 * Player it belongs to shows (`shownPhotoOf`, the linked Person's for a linked
 * one). Rule 4 lets anyone signed in read a card, and a named query hands out
 * cards whose faces no list of theirs names (the invite's who is going). The
 * photo list stays bounded by what the reader sees (`photos` above); this
 * answers a single file only.
 */
export function readsCardPhoto(
  row: unknown,
  shownPhotoOf: (playerId: string) => string | undefined,
): boolean {
  const id = fieldOf(row, 'id')
  const playerId = fieldOf(row, 'playerId')
  return id !== undefined && playerId !== undefined && shownPhotoOf(playerId) === id
}

/**
 * Whether the reader reads a Player or Person whole: it is them (rule 2), a
 * member of a group they are in (rule 4), or a Player of their group that no
 * Person stands behind (the group's own record, rule 1). A Player of another
 * group is that group's record, read whole only there, even by someone who
 * shares another group with its person; a linked Player who only played a
 * day in their group, or left it, opens no profile (`groupView`).
 */
function fullView(reader: Reader, row: unknown): boolean {
  const id = fieldOf(row, 'id')
  if (id === undefined) return false
  const person = fieldOf(row, 'personId')
  if (reader.selves.has(id) || (person !== undefined && reader.selves.has(person))) return true
  const group = fieldOf(row, 'groupId')
  if (group === undefined) return reader.teammates.has(id)
  return reader.groups.has(group) && (person === undefined || reader.teammates.has(id))
}

/**
 * A linked Player of the reader's group who is not a member there (a hired
 * keeper, someone who left): the group still reads its own view of them,
 * never the person's profile.
 */
function groupView(reader: Reader, row: Player): boolean {
  return row.groupId !== undefined && reader.groups.has(row.groupId)
}

/**
 * Whether the reader edits this Player's birth date: an unlinked Player's own
 * record, by who manages its group's roster. A linked Player's is its person's
 * alone to change.
 */
function editsBirth(reader: Reader, row: Player): boolean {
  return row.personId === undefined && row.groupId !== undefined && reader.roster.has(row.groupId)
}

/** Whether the row is the reader's own. */
function isSelf(reader: Reader, row: { id: string; personId?: string | undefined }): boolean {
  return (
    reader.selves.has(row.id) || (row.personId !== undefined && reader.selves.has(row.personId))
  )
}

/**
 * What a full profile shows to someone else (rule 4): every field but what is
 * the person's alone, `adultFrom` (a birthday) and their code, each contact
 * channel only to its audience (they share a group: `groups`), and of the
 * birth date only its year and month, enough for an age (`shownAge`, never
 * more than the real one, short by one at most inside the birthday's month)
 * without the day. `exactBirth`: the reader edits it.
 */
function othersView<Row extends Player | Person>(row: Row, at: Instant, exactBirth = false): Row {
  const rest = { ...row }
  delete rest.adultFrom
  delete rest.code
  if (rest.birthDate !== undefined && !exactBirth) rest.birthDate = rest.birthDate.slice(0, 7)
  const contact = contactAsSeen(row, 'groups', at)
  if (contact === undefined) delete rest.contact
  else rest.contact = contact
  return rest
}

/**
 * A Player as the reader gets it: their own whole; one they read whole
 * (`fullView`) as others see it; anyone else as a minimal card: names and the
 * shown photo, the account and age withheld, and to the Player's own group
 * its view of them besides.
 */
export function playerAsRead(reader: Reader, stored: Player, at: Instant): Player {
  const row = withoutHold(stored)
  if (isSelf(reader, row)) return row
  if (fullView(reader, row)) return othersView(row, at, editsBirth(reader, row))
  const photo = shownPhoto(row, at)
  const card: Player = {
    id: row.id,
    firstName: row.firstName,
    ...(row.lastName === undefined ? {} : { lastName: row.lastName }),
    ...(row.nickname === undefined ? {} : { nickname: row.nickname }),
    ...(photo === undefined ? {} : { photo }),
    ...(row.groupId === undefined ? {} : { groupId: row.groupId }),
    ageBand: 'withheld',
  }
  if (!groupView(reader, row)) return card
  return {
    ...card,
    ...(row.standing === undefined ? {} : { standing: row.standing }),
    ...(row.membershipId === undefined ? {} : { membershipId: row.membershipId }),
    ...(row.attributes === undefined ? {} : { attributes: row.attributes }),
    ...(row.playstyles === undefined ? {} : { playstyles: row.playstyles }),
  }
}

/** A group without its log of how many organizers it had: the server's alone. */
function withoutOrganizers(row: Group): Group {
  if (row.organizers === undefined) return row
  const rest = { ...row }
  delete rest.organizers
  return rest
}

/**
 * A Player without the Person it holds aside while an erasure waits
 * (`erasureHold`): that is the server's, so the Player reads as unlinked to
 * everyone, its person included.
 */
function withoutHold(row: Player): Player {
  if (row.erasureHold === undefined) return row
  const rest = { ...row }
  delete rest.erasureHold
  /* When it was linked tells that it was: it waits with the link. */
  delete rest.linkedAt
  return rest
}

/**
 * A photo as the reader gets it. Who uploaded it is the uploader's to read
 * (their Person, C30.17); anyone else reads it as uploaded by whose picture
 * it is, an id the row already names, so the row still parses for a build
 * that requires the field. The server keeps the real one (a repeated upload,
 * erasure, the person's own data).
 */
export function photoAsRead(reader: Pick<Reader, 'selves'>, row: Photo): Photo {
  if (reader.selves.has(row.uploadedBy) || row.uploadedBy === row.playerId) return row
  return { ...row, uploadedBy: row.playerId }
}

/** A Person without their waiting request to be erased: theirs alone to read. */
function withoutRequest(row: Person): Person {
  if (row.erasure === undefined) return row
  const rest = { ...row }
  delete rest.erasure
  return rest
}

/** A Person as the reader gets it, by the same rules. A card tells nothing of a verification. */
export function personAsRead(reader: Reader, row: Person, at: Instant): Person {
  if (reader.selves.has(row.id)) return row
  if (reader.teammates.has(row.id)) return othersView(withoutRequest(row), at)
  const photo = shownPhoto(row, at)
  return {
    id: row.id,
    firstName: row.firstName,
    ...(row.lastName === undefined ? {} : { lastName: row.lastName }),
    ...(row.nickname === undefined ? {} : { nickname: row.nickname }),
    ...(photo === undefined ? {} : { photo }),
    ageBand: 'withheld',
    identityVerified: false,
  }
}

/**
 * A pelada day as the reader gets it: whole to its group's members; to a
 * goalkeeper hired from outside, without the court's cost, which is the
 * group's money.
 */
export function sessionAsRead(reader: Reader, row: Session): Session {
  if (reader.groups.has(row.groupId)) return row
  return { ...row, courtCost: centavos(0) }
}

/**
 * A poll as the reader gets it (C27.9, the owner's decision): their own vote
 * or ballot and what all of them add up to, computed here from every one
 * (the tally, or the ranking), never who voted for whom. The same for
 * everyone who may read the poll, its organizers included, open or closed.
 * The result is computed on every read and never stored. A ranking is
 * counted with `voices` while it is open (its group's organizers now) and
 * with those fixed at its close once closed (decision 68); it shows only its
 * order below its threshold (decision 60, `bestShown`), so no part, and no
 * score, is one person's ballot.
 */
export function pollAsRead(selves: ReadonlySet<string>, row: Poll, voices: Voices): Poll {
  /* Always the array, however the poll keeps its ballots: a build before shape 16 requires it. */
  if (row.kind === 'bestPlayer') {
    const ballots = row.ballots ?? []
    return {
      ...row,
      ballots: ballots.filter((ballot) => selves.has(ballot.voterId)),
      result: rankedAsRead(ballots, row.status === 'closed' ? (row.voices ?? 'two') : voices),
    }
  }
  const votes = row.votes ?? []
  return {
    ...row,
    votes: votes.filter((vote) => selves.has(vote.voterId)),
    result: { tally: tallyVotes(votes) },
  }
}

/**
 * A championship's award vote as the reader gets it, by `pollAsRead`'s rule,
 * counted with `voices`: its group's organizers when it closed, or now while
 * it is open; one voice for a championship of no group (`competitionVoices`).
 */
export function competitionPollAsRead(
  selves: ReadonlySet<string>,
  row: CompetitionPoll,
  voices: Voices,
): CompetitionPoll {
  const ballots = row.ballots ?? []
  return {
    ...row,
    ballots: ballots.filter((ballot) => selves.has(ballot.voterId)),
    result: rankedAsRead(ballots, voices),
  }
}

/** A ranked vote's result as every reader gets it: what of it shows (decisions 60 and 68), and that for an older tab. */
function rankedAsRead(ballots: readonly RankedBallot[], voices: Voices) {
  const shown = bestShown(ballots, voices)
  return { shown, best: bestOfBefore(shown) }
}

/**
 * A group as the reader gets it: whole to its members; to anyone else its
 * face (name, short name, icon, picture, colour, usual days, time zone), what an
 * invitation or a championship shows of it. Fees, the entry policy and the
 * caixa's settings are the group's (rule 1) and read as empty.
 */
export function groupAsRead(reader: Reader, row: Group): Group {
  /* How many organizers it had is the server's, to count its votes with (decision 68). */
  if (reader.groups.has(row.id)) return withoutOrganizers(row)
  return {
    id: row.id,
    name: row.name,
    ...(row.shortName === undefined ? {} : { shortName: row.shortName }),
    ...(row.icon === undefined ? {} : { icon: row.icon }),
    ...(row.avatar === undefined ? {} : { avatar: row.avatar }),
    ...(row.colour === undefined ? {} : { colour: row.colour }),
    /* Usual days are the group's (rule 1; the owner, 2026-12-11): a face goes without. */
    /* The clock its times are shown on, to whoever reads one of them (an invitation, a call). */
    ...(row.timeZone === undefined ? {} : { timeZone: row.timeZone }),
    monthlyFee: centavos(0),
    dropInFee: centavos(0),
    entryPolicy: { kind: 'open' },
    ledger: defaultLedgerSettings,
    createdAt: row.createdAt,
  }
}

/**
 * Who owes whom in the caixa, as the reader gets it: every line to who sees
 * everyone's money (`sees: everything`), and to anyone else only the lines
 * they are in. Someone else's debt to a third player is not theirs to read
 * (rule 1 gives the group, not each other's accounts); the device works the
 * simplified plan out only from a whole list.
 */
export function debtsAsRead<Debt extends { from: string; to: string }>(
  viewer: string,
  seesEverything: boolean,
  debts: readonly Debt[],
): Debt[] {
  return seesEverything
    ? [...debts]
    : debts.filter((debt) => debt.from === viewer || debt.to === viewer)
}
