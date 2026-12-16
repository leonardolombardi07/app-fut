import { heldCalls } from './call-applications'
import {
  HistoryCursor,
  historyRowMatches,
  can,
  competitionPollAsRead,
  competitionVoices,
  countsInHistory,
  historyDayContent,
  historyOrder,
  historyPageLimit,
  idsNamedBy,
  isHistoryResource,
  ledgerAccess,
  ledgerRowsSeen,
  hiredDayReads,
  readsInvites,
  readsReview,
  receiptsNamedBy,
  receiptsSeen,
  groupAsRead,
  hiredDays,
  personAsRead,
  photoAsRead,
  placementOf,
  playerAsRead,
  pollAsRead,
  voicesAt,
  readerFrom,
  rowKey,
  sessionAsRead,
  sessionIsOpen,
  stableHash,
  subjectContent,
  subjectKey,
  subjectOf,
  type HistoryFilter,
  type HistoryResource,
  type Instant,
  type MemberFact,
  type MemberRole,
  type Reader,
  type ResourceName,
  type Row,
  type SubjectAnswer,
  type SubjectKey,
  type SubjectKind,
  type SubjectLookup,
  type SubjectsAnswer,
  type SubjectsRequest,
  type Wrote,
  GroupTimeZone,
  defaultTimeZone,
  foldPollRows,
  callOfApplicationKey,
  foldCallRows,
  keepsApplicationRows,
  keepsBallotRows,
  pollOfBallotKey,
  type Ballot,
  type CallApplication,
} from '@repo/domain'
import { type Db } from './db'
import { hiddenOf, isHidden, visibleRows, type Hidden } from './deletions'
import { visibleMembershipsOf } from './standing'

/*
 * Reading by subject (docs/design/data-loading.md sections 3, 4 and 14),
 * answered by the same code in the mock and the API: each hands
 * `answerSubjects` a `SubjectSource` (the mock its memory, the API one SQL
 * snapshot) and a `SubjectReader`, and gets the same answer for the same
 * rows. Who may open a subject and which fields travel are decided here,
 * by the four read rules (architecture.md section 10; person-player.md
 * section 8): a group's rows to its members, what is about you to you, what
 * is published to everyone, a Person's profile to group-mates only.
 */

/* --------------------------------- Reader ---------------------------------- */

/** Where the reader stands in a group: their role as a member, else a visitor or someone who left. */
export type GroupStanding = MemberRole | 'visitor' | 'left'

export type SubjectReader = {
  /** The signed-in person: their Person's id, or a player id of the shape before Person and Player. */
  person: string
  /** The person and every Player linked to them: a row about any of them is theirs. */
  selves: ReadonlySet<string>
  /** Their standing in each group where one of their Players is. */
  standing: ReadonlyMap<string, GroupStanding>
  /**
   * The same person under the four read rules (`@repo/domain` `read-rules.ts`):
   * a Player, a Person and a group travel as those rules give them, as every
   * list and query does.
   */
  rules: Reader
  /** The moment of the read: a contact channel or a photo is shown as of it. */
  at: Instant
}

/**
 * The reader from their Players (those linked to them, and one whose id is
 * theirs): each one's standing in its group. From P3b no membership row is
 * read (docs/design/person-player.md, section 6.3).
 */
export function subjectReader(
  person: string,
  players: readonly Row<'players'>[],
  /** For the read rules: the standing members of the reader's groups, and their Players' links to a Person. */
  groups: {
    members: readonly MemberFact[]
    links: readonly { id: string; personId?: string | undefined }[]
    /** The pelada days they were hired from outside to play (`hiredDays`). */
    days: Iterable<string>
  },
  at: Instant,
): SubjectReader {
  const selves = new Set<string>([person])
  const standing = new Map<string, GroupStanding>()
  for (const player of players) {
    selves.add(player.id)
    if (player.groupId === undefined || player.standing === undefined) continue
    standing.set(
      player.groupId,
      player.standing.kind === 'member' ? player.standing.role : player.standing.kind,
    )
  }
  const rules = readerFrom({
    actor: person,
    selves,
    members: groups.members,
    links: groups.links,
    days: groups.days,
  })
  return { person, selves, standing, rules, at }
}

function roleIn(reader: SubjectReader, group: string): MemberRole | undefined {
  const standing = reader.standing.get(group)
  return standing === 'visitor' || standing === 'left' || standing === undefined
    ? undefined
    : standing
}

/* --------------------------------- Access ---------------------------------- */

/** What a subject is about: decided by its own row, read once per answer. */
export type SubjectContext = {
  /** The group whose rows these are; absent for a championship of no group and a person. */
  group?: Row<'groups'>
  session?: Row<'sessions'>
  competition?: Row<'competitions'>
}

/**
 * How the reader opens a subject: whole (a member; their own `me`; anyone
 * signed in on a championship of no group, as its public page), as an
 * outsider playing that day (its overview, matches and plain team lists),
 * or not at all.
 */
type Opening = 'whole' | 'outsider'

function openingOf(
  reader: SubjectReader,
  kind: SubjectKind,
  id: string,
  context: SubjectContext,
): Opening | undefined {
  if (kind === 'me') return reader.person === id ? 'whole' : undefined
  if (kind === 'cup' && context.competition !== undefined && context.group === undefined) {
    return 'whole'
  }
  const group = context.group?.id
  if (group === undefined) return undefined
  if (roleIn(reader, group) !== undefined) return 'whole'
  /*
   * A day hired to play from outside (`hiredDays`), as the lists have it: a
   * keeper's only where the group opens the day to its hired keepers, so with
   * the switch off his job is all he reads (the owner, 2026-12-11).
   */
  if (kind === 'day' && reader.rules.days.has(id)) return 'outsider'
  return undefined
}

/** What an outsider playing a day reads of it: its polls too (the owner, 2026-12-11), no drafts, media or plans. */
const outsiderReads = hiredDayReads

/**
 * Bumped when what a role reads changes, so every device reads its subjects
 * whole again. 3: under the pot's spending, an expense between other players
 * is no longer sent (C27.4); a device that held one drops it on that read.
 * 4: a receipt goes only where what names it goes, and to its uploader (C27.5).
 * 5: a day's hired player is sent who plays next, as the list sends it (C27.8);
 * a "since" would not send a plan that did not move, so his device reads whole.
 * 6: a poll carries only the reader's own vote or ballot and the server's
 * count (C27.9); a device that held the others' votes reads whole and drops them.
 * 7: a ranked vote with a voice of fewer than two ballots is sent its order
 * alone (C27.21, decision 60); a device that held its scores and parts reads
 * whole, though no ballot moved.
 * 8: a waiting invitation names the Person it asks, as a card, to who reads it
 * (C27.16); a device holding an invitation from before reads whole to get it.
 * 9: a ranked vote is counted with one voice in a group of fewer than two
 * organizers, and with those its group had when it closed (C27.24, decision
 * 68); a device that held it counted otherwise reads whole, though no ballot
 * moved, and the group's log of organizers is never sent.
 */
const rulesVersion = 9

/**
 * A short digest of what this reader may see in a subject (section 4,
 * "access"): their standing, the permissions that cut rows, what the caixa
 * lets them see, the voices its open ranked votes count with (decision 68:
 * its group's organizers, on another row) and the rules' version. A change
 * to any of them is not a row change "since" would show, so a device holding
 * another digest gets the subject whole.
 */
function accessOf(reader: SubjectReader, opening: Opening, context: SubjectContext): string {
  const group = context.group
  const role = group === undefined ? undefined : roleIn(reader, group.id)
  const parts = [
    String(rulesVersion),
    opening,
    role ?? '-',
    ...(role === undefined
      ? []
      : [
          can(role, 'ties.view') ? 't' : '',
          can(role, 'roster.edit') ? 'r' : '',
          can(role, 'session.manage') ? 's' : '',
          can(role, 'board.operate') ? 'b' : '',
          can(role, 'competition.manage') ? 'c' : '',
          can(role, 'ledger.edit') ? 'l' : '',
          can(role, 'reviews.view') ? 'v' : '',
          can(role, 'policy.edit') ? 'p' : '',
        ]),
    group === undefined || role === undefined ? '-' : ledgerAccess(role, group.ledger).sees,
    group === undefined ? '-' : voicesAt(group.organizers, reader.at),
  ]
  return `a${stableHash(parts.join('|')).toString(36)}`
}

/* ---------------------------------- Cuts ----------------------------------- */

export type RowsBy = Map<ResourceName, unknown[]>

function own(reader: SubjectReader, id: string | undefined): boolean {
  return id !== undefined && reader.selves.has(id)
}

/**
 * The rows of one resource this reader receives, cut by the field and row
 * rules (C20.7, architecture.md section 10). A row the rule refuses does not
 * travel; a field it refuses is taken off.
 */
function cut(
  reader: SubjectReader,
  opening: Opening,
  kind: SubjectKind,
  context: SubjectContext,
  resource: ResourceName,
  rows: readonly unknown[],
): unknown[] {
  /* A ballot or application row never travels: its parent does, folded and cut (`foldingRows`). */
  if (resource === 'ballots' || resource === 'callApplications') return []
  if (!readsAny(reader, opening, kind, context, resource)) return []
  const group = context.group
  const role = group === undefined ? undefined : roleIn(reader, group.id)
  function allowed(action: Parameters<typeof can>[1]): boolean {
    return role !== undefined && can(role, action)
  }
  /* Only these resources have row or field rules; every other row travels whole. */
  /* Who someone is, and a group's face, travel by the read rules: whole, as others see it, or a card. */
  if (resource === 'players') {
    return (rows as Row<'players'>[]).map((row) => playerAsRead(reader.rules, row, reader.at))
  }
  if (resource === 'people') {
    return (rows as Row<'people'>[]).map((row) => personAsRead(reader.rules, row, reader.at))
  }
  if (resource === 'groups') {
    return (rows as Row<'groups'>[]).map((row) => groupAsRead(reader.rules, row))
  }
  if (resource === 'photos') {
    return (rows as Row<'photos'>[]).map((row) => photoAsRead(reader.rules, row))
  }
  /* What the court cost is is the group's money: an outsider playing the day reads it as none. */
  if (resource === 'sessions') {
    return (rows as Row<'sessions'>[]).map((row) => sessionAsRead(reader.rules, row))
  }
  if (resource === 'groupInvitations') {
    return kind === 'me' || allowed('roster.edit')
      ? [...rows]
      : (rows as Row<'groupInvitations'>[]).filter((row) => own(reader, row.playerId))
  }
  if (resource === 'playerLinks') {
    return kind === 'me' || allowed('roster.edit')
      ? [...rows]
      : (rows as Row<'playerLinks'>[]).filter(
          (row) => row.personId !== undefined && own(reader, row.personId),
        )
  }
  /* A poll's votes are the voter's own; everyone else is sent what they add up to (C27.9). */
  /* A ranked vote counts with its group's organizers: now while open, at its close once closed (decision 68). */
  if (resource === 'polls') {
    const voices = voicesAt(context.group?.organizers, reader.at)
    return (rows as Row<'polls'>[]).map((row) => pollAsRead(reader.selves, row, voices))
  }
  if (resource === 'competitionPolls') {
    const voices =
      context.competition === undefined
        ? voicesAt(context.group?.organizers, reader.at)
        : competitionVoices(context.competition, context.group, reader.at)
    return (rows as Row<'competitionPolls'>[]).map((row) =>
      competitionPollAsRead(reader.selves, row, voices),
    )
  }
  if (resource === 'paymentClaims') {
    return allowed('ledger.edit')
      ? [...rows]
      : (rows as Row<'paymentClaims'>[]).filter((row) => own(reader, row.playerId))
  }
  if (resource === 'reviews') {
    return (rows as Row<'reviews'>[]).filter((row) => readsReview(role, reader.selves, row))
  }
  if (resource === 'ledger') return ledgerSeen(reader, context, role, rows as Row<'ledger'>[])
  /*
   * A receipt read alone goes to its uploader; the rest travel with the entry
   * or claim that names them (`withReceipts`, C27.5).
   */
  if (resource === 'attachments') {
    return receiptsSeen(reader.selves, new Set(), rows as Row<'attachments'>[])
  }
  return [...rows]
}

/**
 * Whether this reader may read any row of `resource` in the subject. Where
 * not, nothing of it travels: not its rows, and not the keys of rows gone.
 */
function readsAny(
  reader: SubjectReader,
  opening: Opening,
  kind: SubjectKind,
  context: SubjectContext,
  resource: ResourceName,
): boolean {
  if (opening === 'outsider' && !outsiderReads.has(resource)) return false
  const group = context.group
  const role = group === undefined ? undefined : roleIn(reader, group.id)
  function allowed(action: Parameters<typeof can>[1]): boolean {
    return role !== undefined && can(role, action)
  }
  /* Only these resources are closed to some members; the rest are every member's. */
  if (resource === 'ties') return allowed('ties.view')
  if (resource === 'invites') return readsInvites(role)
  if (resource === 'teamDrafts')
    return allowed(kind === 'cup' ? 'competition.manage' : 'board.operate')
  if (resource === 'overrides') return allowed('policy.edit')
  if (resource === 'ledger') {
    if (group === undefined || role === undefined) return false
    const access = ledgerAccess(role, group.ledger)
    return access.manage || access.sees !== 'none'
  }
  return true
}

/** The gone keys of the resources this reader may read: the rest say nothing. */
function goneFor(
  reader: SubjectReader,
  opening: Opening,
  kind: SubjectKind,
  context: SubjectContext,
  gone: Readonly<Record<string, readonly string[]>>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const resource of subjectContent[kind]) {
    if (resource === 'ballots' || resource === 'callApplications') continue
    const keys = gone[resource]
    if (
      keys !== undefined &&
      keys.length > 0 &&
      readsAny(reader, opening, kind, context, resource)
    ) {
      out[resource] = [...keys].sort()
    }
  }
  return out
}

/**
 * The caixa's visibility (`ledgerAccess`): everything, where the pot's money
 * went, or one's own. The domain's rule (`ledgerRowsSeen`), the one the
 * caixa's answer, the lists and the screens follow, so a subject never sends
 * what they hide.
 */
function ledgerSeen(
  reader: SubjectReader,
  context: SubjectContext,
  role: MemberRole | undefined,
  rows: readonly Row<'ledger'>[],
): Row<'ledger'>[] {
  if (context.group === undefined || role === undefined) return []
  return ledgerRowsSeen(reader.selves, ledgerAccess(role, context.group.ledger), rows)
}

/**
 * `cut` for rows that may not hold everything a rule looks at: a reversal
 * read without what it reverses (a "since", a command's rows, a page of
 * history) is decided by the entry it reverses, read for it beforehand
 * (`reversedFor`).
 */
function cutRows(
  reader: SubjectReader,
  opening: Opening,
  kind: SubjectKind,
  context: SubjectContext,
  resource: ResourceName,
  rows: readonly unknown[],
  reversed: ReadonlyMap<string, Row<'ledger'>>,
): unknown[] {
  if (resource !== 'ledger') return cut(reader, opening, kind, context, resource, rows)
  const entries = rows as Row<'ledger'>[]
  const have = new Set(entries.map((entry) => entry.id))
  const missing = new Set<string>()
  for (const entry of entries) {
    if (entry.kind === 'reversal' && !have.has(entry.reversesId)) missing.add(entry.reversesId)
  }
  const extra = [...missing].sort().flatMap((id) => {
    const found = reversed.get(id)
    return found === undefined ? [] : [found]
  })
  const kept = new Set(
    (cut(reader, opening, kind, context, resource, [...entries, ...extra]) as Row<'ledger'>[]).map(
      (entry) => entry.id,
    ),
  )
  return entries.filter((entry) => kept.has(entry.id))
}

/** What the reversals among these ledger rows reverse and the rows do not hold: one read for all. */
async function reversedFor(
  source: SubjectSource,
  lists: readonly (readonly unknown[] | undefined)[],
): Promise<Map<string, Row<'ledger'>>> {
  const missing = new Set<string>()
  for (const list of lists) {
    if (list === undefined) continue
    const entries = list as Row<'ledger'>[]
    const have = new Set(entries.map((entry) => entry.id))
    for (const entry of entries) {
      if (entry.kind === 'reversal' && !have.has(entry.reversesId)) missing.add(entry.reversesId)
    }
  }
  if (missing.size === 0) return new Map()
  const found = (await source.byKeys(new Map([['ledger', [...missing].sort()]]))).get('ledger')
  return new Map(((found ?? []) as Row<'ledger'>[]).map((entry) => [entry.id, entry]))
}

/** What travels with the rows an answer holds: what a reversal reverses, the receipts an entry names. */
type Travelling = {
  reversed: ReadonlyMap<string, Row<'ledger'>>
  receipts: ReadonlyMap<string, Row<'attachments'>>
}

/** `reversedFor` and `receiptsFor`, for the rows of every answer at once. */
async function travellingFor(source: SubjectSource, rows: readonly RowsBy[]): Promise<Travelling> {
  const [reversed, receipts] = await Promise.all([
    reversedFor(
      source,
      rows.map((each) => each.get('ledger')),
    ),
    receiptsFor(source, rows),
  ])
  return { reversed, receipts }
}

/**
 * The receipts the entries and claims among these rows name that the rows do
 * not hold: a receipt is written once, before what names it, so a "since",
 * a command's rows or a page holding the entry may not hold its receipt.
 */
async function receiptsFor(
  source: SubjectSource,
  rows: readonly RowsBy[],
): Promise<Map<string, Row<'attachments'>>> {
  const missing = new Set<string>()
  for (const each of rows) {
    const held = new Set<string>(
      ((each.get('attachments') ?? []) as Row<'attachments'>[]).map((file) => file.id),
    )
    const named = receiptsNamedBy([
      ...((each.get('ledger') ?? []) as Row<'ledger'>[]),
      ...((each.get('paymentClaims') ?? []) as Row<'paymentClaims'>[]),
    ])
    for (const id of named) if (!held.has(id)) missing.add(id)
  }
  if (missing.size === 0) return new Map()
  const found = (await source.byKeys(new Map([['attachments', [...missing].sort()]]))).get(
    'attachments',
  )
  return new Map(((found ?? []) as Row<'attachments'>[]).map((file) => [file.id, file]))
}

/**
 * The receipts an answer sends (C27.5): those of its rows the reader
 * uploaded, and every receipt the entries and claims it sends name, read for
 * it when its rows do not hold them. The domain's rule (`receiptsSeen`), the
 * one the lists and a file's download follow.
 */
function withReceipts(
  reader: SubjectReader,
  sent: Readonly<Record<string, unknown[]>>,
  held: readonly unknown[],
  receipts: ReadonlyMap<string, Row<'attachments'>>,
): Row<'attachments'>[] {
  const named = receiptsNamedBy([
    ...((sent.ledger ?? []) as Row<'ledger'>[]),
    ...((sent.paymentClaims ?? []) as Row<'paymentClaims'>[]),
  ])
  const files = new Map<string, Row<'attachments'>>(
    (held as Row<'attachments'>[]).map((file) => [file.id, file]),
  )
  for (const id of named) {
    const file = receipts.get(id)
    if (file !== undefined && !files.has(id)) files.set(id, file)
  }
  return receiptsSeen(reader.selves, named, [...files.values()])
}

/** Every resource's rows cut, rows in key order, so every source answers alike. */
function cutAll(
  reader: SubjectReader,
  opening: Opening,
  kind: SubjectKind,
  context: SubjectContext,
  rows: RowsBy,
  travelling: Travelling,
): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {}
  for (const resource of subjectContent[kind]) {
    const list = rows.get(resource)
    if (list === undefined) continue
    const kept = cutRows(reader, opening, kind, context, resource, list, travelling.reversed)
    if (kept.length > 0) out[resource] = sortedByKey(resource, kept)
  }
  const carries = subjectContent[kind].some((resource) => resource === 'attachments')
  if (carries && readsAny(reader, opening, kind, context, 'attachments')) {
    const files = withReceipts(reader, out, rows.get('attachments') ?? [], travelling.receipts)
    if (files.length > 0) out.attachments = sortedByKey('attachments', files)
    else delete out.attachments
  }
  return out
}

function sortedByKey(resource: ResourceName, rows: readonly unknown[]): unknown[] {
  return rows
    .map((row) => ({ row, key: rowKey(resource, row as never) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((entry) => entry.row)
}

/* ------------------------------- The source -------------------------------- */

/** One entry of a subject's change log: the latest write of a row after `since`. */
export type SubjectChange = { resource: ResourceName; key: string; gone: boolean }

/** A subject by kind and id, as `subjectOf` parses its key. */
export type SubjectRef = { kind: SubjectKind; id: string }

/**
 * Where the answer reads from, all of it at one moment: the mock's memory,
 * or one read-only snapshot of Postgres. Every method answers many subjects
 * or rows at once, so a request costs a few statements whatever it asks
 * (each one is a round trip to the database).
 */
export type SubjectSource = {
  epoch: string
  /** Each subject's version: the sequence number of the last write that moved it, 0 if none. */
  heads: (keys: readonly SubjectKey[]) => Promise<Map<SubjectKey, number>>
  /** What each subject is about, in order, or undefined when it is not there (deleted included). */
  contexts: (refs: readonly SubjectRef[]) => Promise<(SubjectContext | undefined)[]>
  /** Every row each subject holds now, in order, deleted ones left out. */
  rows: (refs: readonly SubjectRef[]) => Promise<RowsBy[]>
  /**
   * For each, the latest change of each row after `since`, in order, or
   * undefined when the log no longer reaches it.
   */
  changes: (
    asks: readonly { key: SubjectKey; since: number }[],
  ) => Promise<(SubjectChange[] | undefined)[]>
  /** The rows with these keys, by resource, as they are now, deleted ones left out. */
  byKeys: (wanted: ReadonlyMap<ResourceName, readonly string[]>) => Promise<RowsBy>
  /** The ballot rows of these polls (C30.11), deleted ones left out: folded into them, never sent. */
  ballotsOf: (pollIds: readonly string[]) => Promise<Row<'ballots'>[]>
  /** The application rows of these calls (C30.12), deleted ones left out: folded into them, never sent. */
  applicationsOf: (callIds: readonly string[]) => Promise<Row<'callApplications'>[]>
  /** The Players these People are, in every group. */
  playersOf: (persons: readonly string[]) => Promise<Row<'players'>[]>
  /** The directory's rows changed after `since` (venues, clubs, their media). */
  directorySince: (since: number) => Promise<SubjectChange[]>
  /**
   * The rows of every finished day of a group that its history's projections
   * read (`historyDayContent`), deleted and hidden ones left out.
   */
  historyDays: (group: string) => Promise<RowsBy>
  /**
   * The games of the championships a group hosts (`cupGameContent`): the
   * championships, their matches, those matches' events and their rulings, deleted and
   * hidden ones left out. What a query reading `cups:<group>` counts.
   */
  cupGames: (group: string) => Promise<RowsBy>
  /**
   * Up to `limit` rows of a group's history, newest first on `historyOrder`
   * then key (both compared as plain code points, a missing date as empty),
   * only those before `before` and those `filter` asks for
   * (`historyRowMatches`); deleted and hidden rows left out.
   */
  history: (
    resource: HistoryResource,
    group: string,
    before: HistoryCursor | undefined,
    limit: number,
    filter: HistoryFilter,
  ) => Promise<unknown[]>
}

/** A subject the reader may open, with what decides how it travels. */
export type Opened = {
  key: SubjectKey
  kind: SubjectKind
  context: SubjectContext
  opening: Opening
  access: string
}

/**
 * Each subject resolved for this reader, in order: undefined where it is
 * not there or they may not open it. Two reads for all of them.
 */
export async function openAll(
  source: SubjectSource,
  reader: SubjectReader,
  keys: readonly string[],
): Promise<(Opened | undefined)[]> {
  const parsed = keys.map((key) => ({ key, ref: subjectOf(key) }))
  const refs = parsed.flatMap((entry) => (entry.ref === undefined ? [] : [entry.ref]))
  const contexts = refs.length === 0 ? [] : await source.contexts(refs)
  let at = 0
  return parsed.map((entry) => {
    if (entry.ref === undefined) return undefined
    const context = contexts[at]
    at += 1
    if (context === undefined) return undefined
    const { kind, id } = entry.ref
    const opening = openingOf(reader, kind, id, context)
    if (opening === undefined) return undefined
    return { key: entry.key, kind, context, opening, access: accessOf(reader, opening, context) }
  })
}

/**
 * The rows the answer names, cut (section 3, "rows a subject only names"):
 * the Players its rows name, the Person behind a named member Player for a
 * reader who is a member there (read rule 4: the full profile to group-mates
 * only; anyone else sees the Player's own recorded name), their photos, the
 * venues named, and the groups named as the reader reads them (a person's own
 * groups beside their `me`, a group that invites them before they are in it),
 * the leagues their championships play in, and the Person a waiting
 * invitation asks, as rule 4 shows them (C27.16: someone invited by their
 * code may have no Player anywhere, and the organizers who read the
 * invitation see who it waits on).
 */
async function namedOf(
  source: SubjectSource,
  reader: SubjectReader,
  ids: ReadonlySet<string>,
  extra: readonly SubjectChange[],
  held: ReadonlySet<string>,
  invitees: ReadonlySet<string> = new Set(),
): Promise<Record<string, unknown[]>> {
  function wanted(resource: ResourceName): string[] {
    return [
      ...new Set([
        ...ids,
        ...extra.filter((change) => change.resource === resource).map((change) => change.key),
      ]),
    ]
  }
  const first = await source.byKeys(
    new Map([
      ['players', wanted('players')],
      ['venues', wanted('venues')],
      ['groups', wanted('groups')],
      ['series', wanted('series')],
    ]),
  )
  const players = (first.get('players') ?? []) as Row<'players'>[]
  const venues = first.get('venues') ?? []
  const groups = first.get('groups') ?? []
  /* A league is named by its championships; one of no group lives in no core, so it travels only here. */
  const series = first.get('series') ?? []
  const persons = new Set<string>(invitees)
  for (const player of players) {
    const group = player.groupId
    if (player.personId === undefined || group === undefined) continue
    if (player.standing?.kind === 'member' && roleIn(reader, group) !== undefined) {
      persons.add(player.personId)
    }
  }
  /* A Person changed since: named only to whom rule 4 shows them, as above. */
  const changedPeople = [
    ...new Set(extra.filter((change) => change.resource === 'people').map((change) => change.key)),
  ].sort()
  if (changedPeople.length > 0) {
    for (const player of await source.playersOf(changedPeople)) {
      const group = player.groupId
      if (player.personId === undefined || group === undefined) continue
      if (player.standing?.kind === 'member' && roleIn(reader, group) !== undefined) {
        persons.add(player.personId)
      }
    }
  }
  const people = (
    ((await source.byKeys(new Map([['people', [...persons].sort()]]))).get('people') ??
      []) as Row<'people'>[]
  ).filter(
    /* Someone on their way out is no one's card (C27.14), whatever names them. */
    (person) =>
      persons.has(person.id) && (person.erasure === undefined || reader.selves.has(person.id)),
  )
  const faces = new Set<string>()
  for (const row of [...players, ...people]) if (row.photo !== undefined) faces.add(row.photo)
  const photos =
    faces.size === 0
      ? []
      : ((await source.byKeys(new Map([['photos', [...faces].sort()]]))).get('photos') ?? [])
  const out: Record<string, unknown[]> = {}
  const opening: Opening = 'whole'
  const context: SubjectContext = {}
  for (const [resource, list] of [
    ['players', players],
    ['people', people],
    ['photos', photos],
    ['venues', venues],
    ['groups', groups],
    ['series', series],
  ] as const) {
    /* A row a subject of the answer already carries travels once, there. */
    const fresh = list.filter((row) => !held.has(`${resource}:${rowKey(resource, row as never)}`))
    const kept = cut(reader, opening, 'core', context, resource, fresh)
    if (kept.length === 0) continue
    /* A Player of another group comes as a card (`playerAsRead`): its view stays with that group. */
    out[resource] = sortedByKey(resource, kept)
  }
  return out
}

/** Each row an answer's subjects carry, as `resource:key`. */
function heldBy(answers: readonly SubjectAnswer[]): Set<string> {
  const held = new Set<string>()
  for (const answer of answers) {
    const rows =
      answer.kind === 'whole' ? answer.rows : answer.kind === 'since' ? answer.changed : {}
    for (const [resource, list] of Object.entries(rows)) {
      for (const row of list)
        held.add(`${resource}:${rowKey(resource as ResourceName, row as never)}`)
    }
  }
  return held
}

function idsOf(rows: Record<string, unknown[]>, into: Set<string>): void {
  for (const list of Object.values(rows)) idsNamedBy(list, into)
}

/** The Persons the waiting invitations among these rows ask: rows the reader was sent, so read already. */
function inviteesOf(rows: Record<string, unknown[]>, into: Set<string>): void {
  for (const row of (rows.groupInvitations ?? []) as Row<'groupInvitations'>[]) {
    if (row.status === 'pending') into.add(row.personId ?? row.playerId)
  }
}

/**
 * `POST /api/v1/subjects` (section 4): each subject whole, or what changed
 * since the version the device holds, read at one moment; a subject the
 * reader may not open answers `missing`, as one that is not there.
 */
export async function answerSubjects(
  source: SubjectSource,
  reader: SubjectReader,
  request: SubjectsRequest,
): Promise<SubjectsAnswer> {
  const sameEpoch = request.epoch === source.epoch
  const keys = [...new Set(request.subjects.map((asked) => asked.key))]
  const heads = await source.heads(keys)
  const opened = await openAll(
    source,
    reader,
    request.subjects.map((asked) => asked.key),
  )
  /* "Since" where the device holds this epoch and this access; the log says whether it reaches. */
  const sinceAt: number[] = []
  for (const [index, asked] of request.subjects.entries()) {
    const open = opened[index]
    if (open === undefined || !sameEpoch || asked.since === undefined) continue
    if (asked.access === open.access) sinceAt.push(index)
  }
  const changeLists =
    sinceAt.length === 0
      ? []
      : await source.changes(
          sinceAt.map((index) => ({
            key: request.subjects[index]?.key ?? '',
            since: request.subjects[index]?.since ?? 0,
          })),
        )
  const changesOf = new Map<number, SubjectChange[]>()
  for (const [at, index] of sinceAt.entries()) {
    const list = changeLists[at]
    if (list !== undefined) changesOf.set(index, list)
  }
  /* Whole: every other subject opened. One read for all of them. */
  const wholeAt = opened.flatMap((open, index) =>
    open !== undefined && !changesOf.has(index) ? [index] : [],
  )
  const wholeRows = new Map<number, RowsBy>()
  if (wholeAt.length > 0) {
    const read = await source.rows(
      wholeAt.flatMap((index) => {
        const ref = subjectOf(opened[index]?.key ?? '')
        return ref === undefined ? [] : [ref]
      }),
    )
    for (const [at, index] of wholeAt.entries())
      wholeRows.set(index, read[at] ?? new Map<ResourceName, unknown[]>())
  }
  /* Since: the rows each log names, as they are now, in one read for all. */
  const namedChanges: SubjectChange[] = []
  const puts = new Map<number, Map<ResourceName, string[]>>()
  const goneOf = new Map<number, Record<string, string[]>>()
  const wanted = new Map<ResourceName, Set<string>>()
  for (const [index, changes] of changesOf) {
    const open = opened[index]
    if (open === undefined) continue
    const held = new Set<ResourceName>(subjectContent[open.kind])
    const put = new Map<ResourceName, string[]>()
    const gone: Record<string, string[]> = {}
    for (const change of changes) {
      if (!held.has(change.resource)) {
        namedChanges.push(change)
        continue
      }
      if (change.gone) (gone[change.resource] ??= []).push(change.key)
      else {
        put.set(change.resource, [...(put.get(change.resource) ?? []), change.key])
        const keysOf = wanted.get(change.resource) ?? new Set<string>()
        keysOf.add(change.key)
        wanted.set(change.resource, keysOf)
      }
    }
    puts.set(index, put)
    goneOf.set(index, gone)
  }
  const fetchedAll =
    wanted.size === 0
      ? new Map<ResourceName, unknown[]>()
      : await source.byKeys(
          new Map([...wanted].map(([resource, set]) => [resource, [...set].sort()] as const)),
        )
  const sinceRows = new Map<number, RowsBy>()
  for (const [index, put] of puts) {
    const fetched: RowsBy = new Map()
    const gone = goneOf.get(index) ?? {}
    for (const [resource, list] of put) {
      const asked = new Set(list)
      const rows = (fetchedAll.get(resource) ?? []).filter((row) =>
        asked.has(rowKey(resource, row as never)),
      )
      fetched.set(resource, rows)
      /* Written and then deleted, or hidden by a deletion: gone for the device. */
      const found = new Set(rows.map((row) => rowKey(resource, row as never)))
      for (const key of list) if (!found.has(key)) (gone[resource] ??= []).push(key)
    }
    sinceRows.set(index, fetched)
  }
  const travelling = await travellingFor(source, [...wholeRows.values(), ...sinceRows.values()])
  const answers: SubjectAnswer[] = []
  const named = new Set<string>()
  const invitees = new Set<string>()
  let oldestSince: number | undefined
  for (const [index, asked] of request.subjects.entries()) {
    const open = opened[index]
    if (open === undefined) {
      answers.push({ kind: 'missing', key: asked.key })
      continue
    }
    const version = heads.get(asked.key) ?? 0
    const whole = wholeRows.get(index)
    if (whole !== undefined) {
      const rows = cutAll(reader, open.opening, open.kind, open.context, whole, travelling)
      idsOf(rows, named)
      inviteesOf(rows, invitees)
      answers.push({ kind: 'whole', key: asked.key, version, access: open.access, rows })
      continue
    }
    oldestSince = Math.min(oldestSince ?? asked.since ?? 0, asked.since ?? 0)
    const changed = cutAll(
      reader,
      open.opening,
      open.kind,
      open.context,
      sinceRows.get(index) ?? new Map<ResourceName, unknown[]>(),
      travelling,
    )
    idsOf(changed, named)
    inviteesOf(changed, invitees)
    answers.push({
      kind: 'since',
      key: asked.key,
      version,
      access: open.access,
      changed,
      gone: goneFor(reader, open.opening, open.kind, open.context, goneOf.get(index) ?? {}),
    })
  }
  if (oldestSince !== undefined) namedChanges.push(...(await source.directorySince(oldestSince)))
  for (const answer of answers) named.delete(answer.key)
  return {
    epoch: source.epoch,
    subjects: answers,
    named: await namedOf(source, reader, named, namedChanges, heldBy(answers), invitees),
  }
}

/**
 * A command's `wrote`, cut for the person who sent it by the rules a read of
 * the same subjects follows: a subject they may not open is left out, and so
 * are the rows and fields they may not read. `access` is theirs after the
 * write, so a device holding another reads the subject again.
 */
export async function wroteFor(
  source: SubjectSource,
  reader: SubjectReader,
  written: readonly WroteUncut[],
): Promise<Wrote[]> {
  const [out] = await wroteForEach(source, reader, [written])
  return out ?? []
}

/** `wroteFor` for each command of a batch, with one set of reads for all of them. */
export async function wroteForEach(
  source: SubjectSource,
  reader: SubjectReader,
  written: readonly (readonly WroteUncut[])[],
): Promise<Wrote[][]> {
  /* Ballots told through their polls first: what follows reads only what a reader may get. */
  const batch = await Promise.all(
    written.map((entries) => Promise.all(entries.map((entry) => foldWrote(source, entry)))),
  )
  const flat = batch.flat()
  if (flat.length === 0) return batch.map(() => [])
  const opened = await openAll(
    source,
    reader,
    flat.map((entry) => entry.subject),
  )
  const travelling = await travellingFor(
    source,
    flat.map(
      (entry) =>
        new Map(
          (['ledger', 'paymentClaims', 'attachments'] as const).flatMap((resource) => {
            const list = entry.changed[resource]
            return list === undefined ? [] : [[resource, list] as const]
          }),
        ),
    ),
  )
  let at = 0
  const cut = batch.map((entries) =>
    entries.flatMap((entry): Wrote[] => {
      const open = opened[at]
      at += 1
      if (open === undefined) return []
      const rows: RowsBy = new Map()
      for (const resource of subjectContent[open.kind]) {
        const list = entry.changed[resource]
        if (list !== undefined) rows.set(resource, list)
      }
      return [
        {
          ...entry,
          access: open.access,
          changed: cutAll(reader, open.opening, open.kind, open.context, rows, travelling),
          gone: goneFor(reader, open.opening, open.kind, open.context, entry.gone),
        },
      ]
    }),
  )
  /*
   * A new invitation asks someone who may have no Player the device holds:
   * their card comes with the write, as a read would name it (C27.16).
   */
  for (const wrote of cut) {
    for (const [index, entry] of wrote.entries()) {
      const invitees = new Set<string>()
      inviteesOf(entry.changed, invitees)
      if (invitees.size === 0) continue
      const named = await namedOf(source, reader, new Set(), [], new Set(), invitees)
      if (Object.keys(named).length > 0) wrote[index] = { ...entry, named }
    }
  }
  return cut
}

/* ------------------------------- History pages ------------------------------ */

/** How many rows a page reads at a time while cuts leave it short. */
const historyScan = 200

export type HistoryPageAnswer =
  { status: 200; body: { rows: unknown[]; next: string | null } } | { status: 400 | 404 }

/** The date a history row is paged on, as the source compares it. */
export function historyAt(resource: HistoryResource, row: unknown): string {
  const value: unknown =
    typeof row === 'object' && row !== null ? Reflect.get(row, historyOrder[resource]) : undefined
  return typeof value === 'string' ? value : ''
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

/**
 * `GET /api/v1/{resource}?subject=history:<group>&before=<cursor>&limit=<n>`
 * (section 4, "A page of history"): newest first, cut as the history
 * subject is. A cut that leaves a read short reads on, so a page is full
 * unless the history ends, and the cursor is always a row the reader got.
 * `filter` narrows it (`player=`, `session=` and the rest, `historyFilterOf`):
 * a filter the resource does not take is refused as invalid by the caller,
 * so it arrives here already checked.
 */
export async function answerHistoryPage(
  source: SubjectSource,
  reader: SubjectReader,
  resource: string,
  subject: string,
  before: string | null,
  limit: number,
  filter: HistoryFilter = {},
): Promise<HistoryPageAnswer> {
  const asked = subjectOf(subject)
  if (!isHistoryResource(resource) || asked?.kind !== 'history') return { status: 400 }
  let cursor: HistoryCursor | undefined
  if (before !== null) {
    const parsed = HistoryCursor.safeParse(safeJson(before))
    if (!parsed.success) return { status: 400 }
    cursor = parsed.data
  }
  const size = Math.min(Math.max(1, limit), historyPageLimit)
  const [open] = await openAll(source, reader, [subject])
  if (open === undefined) return { status: 404 }
  const { context, opening } = open
  const zoned = await inGroupZone(source, asked.id, filter)
  const rows: unknown[] = []
  let from = cursor
  /*
   * A page of receipts holds none of what names them: the entries and claims
   * the reader is sent are read for it, once (C27.5). Only a device scrolling
   * receipts back asks; a page of entries sends no receipts.
   */
  const named =
    resource === 'attachments' ? await receiptsNamedIn(source, reader, open, asked.id) : undefined
  for (;;) {
    const read = await source.history(resource, asked.id, from, historyScan, zoned)
    const reversed = await reversedFor(source, resource === 'ledger' ? [read] : [])
    rows.push(
      ...(named === undefined
        ? cutRows(reader, opening, 'history', context, resource, read, reversed)
        : receiptsSeen(reader.selves, named, read as Row<'attachments'>[])),
    )
    const last = read.at(-1)
    if (rows.length > size || read.length < historyScan || last === undefined) break
    from = { at: historyAt(resource, last), key: rowKey(resource, last as never) }
  }
  const page = rows.slice(0, size)
  const last = page.at(-1)
  const next =
    rows.length > size && last !== undefined
      ? JSON.stringify({ at: historyAt(resource, last), key: rowKey(resource, last as never) })
      : null
  return { status: 200, body: { rows: page, next } }
}

/** The receipts named by the entries and claims of a history the reader is sent. */
async function receiptsNamedIn(
  source: SubjectSource,
  reader: SubjectReader,
  open: Opened,
  group: string,
): Promise<Set<string>> {
  const [rows] = await source.rows([{ kind: 'history', id: group }])
  if (rows === undefined) return new Set()
  const cut = cutAll(reader, open.opening, 'history', open.context, rows, {
    reversed: new Map(),
    receipts: new Map(),
  })
  return receiptsNamedBy([
    ...((cut.ledger ?? []) as Row<'ledger'>[]),
    ...((cut.paymentClaims ?? []) as Row<'paymentClaims'>[]),
  ])
}

/** A day range with no zone is read on the group's clock (C25.14; absent, `defaultTimeZone`), as `groupMoney` is. */
async function inGroupZone(
  source: SubjectSource,
  groupId: string,
  filter: HistoryFilter,
): Promise<HistoryFilter> {
  if (filter.zone !== undefined || (filter.from === undefined && filter.to === undefined)) {
    return filter
  }
  const [row] = (await source.byKeys(new Map([['groups', [groupId]]]))).get('groups') ?? []
  const kept =
    typeof row === 'object' && row !== null && 'timeZone' in row
      ? GroupTimeZone.safeParse(row.timeZone)
      : undefined
  return { ...filter, zone: kept?.success === true ? kept.data : defaultTimeZone }
}

/* ---------------------------- The mock's change log ------------------------- */

type LogEntry = {
  seq: number
  subject: SubjectKey
  resource: ResourceName
  key: string
  gone: boolean
}

/**
 * The mock's subjects and versions: a sequence per commit, each subject's
 * head, and the change log `since` reads, kept in this tab's memory. The
 * prototype stores its rows in one blob that tabs share; this log is not in
 * it, so a reload starts a new epoch and devices read their subjects whole
 * (the right answer to a store whose history it cannot tell).
 */
export type SubjectLog = {
  epoch: string
  seq: () => number
  head: (subject: SubjectKey) => number
  /** Every subject and head whose version moved after `since`, up to `head`, at its version now: the poll's `moved` before the reader's cut. */
  movedBetween: (since: number, head: number) => { subject: string; version: number }[]
  /** Record one commit's rows, before and after; answers what each subject's version moved by. */
  record: (written: readonly WrittenRow[], lookup: SubjectLookup) => WroteUncut[]
  changes: (subject: SubjectKey, since: number) => SubjectChange[]
  directorySince: (since: number) => SubjectChange[]
}

/** A row a commit wrote: what it was and what it is (undefined: not there). */
export type WrittenRow = {
  resource: ResourceName
  key: string
  before: unknown
  after: unknown
}

const directory: ReadonlySet<ResourceName> = new Set([
  'venues',
  'venueChanges',
  'clubs',
  'venueMedia',
])

/**
 * Which subjects one write moves, and what each holds of it (section 14,
 * "what each kind of write moves"): a row is changed in every subject it is
 * in now, gone from those it was in before and is no longer, named in those
 * whose rows may name it; `moves` raise the version alone. Shared by the
 * mock's log and the API's write path.
 */
export function subjectWrites(
  written: readonly WrittenRow[],
  lookup: SubjectLookup,
): { entries: Omit<LogEntry, 'seq'>[]; moved: SubjectKey[]; directory: SubjectChange[] } {
  const entries = new Map<string, Omit<LogEntry, 'seq'>>()
  const moved = new Set<SubjectKey>()
  const dir: SubjectChange[] = []
  function add(subject: SubjectKey, resource: ResourceName, key: string, gone: boolean): void {
    moved.add(subject)
    const tag = `${subject}\u0000${resource}\u0000${key}`
    const was = entries.get(tag)
    /* In now wins over gone: a row that left one subject's slot and is in it again is changed. */
    if (was !== undefined && !was.gone) return
    entries.set(tag, { subject, resource, key, gone })
  }
  for (const row of written) {
    if (directory.has(row.resource)) {
      dir.push({ resource: row.resource, key: row.key, gone: row.after === undefined })
      continue
    }
    const before =
      row.before === undefined ? undefined : placementOf(row.resource, row.before as never, lookup)
    const after =
      row.after === undefined ? undefined : placementOf(row.resource, row.after as never, lookup)
    const now = new Set(after?.in ?? [])
    for (const subject of now) add(subject, row.resource, row.key, false)
    for (const subject of before?.in ?? []) {
      if (!now.has(subject)) add(subject, row.resource, row.key, true)
    }
    for (const subject of new Set([...(before?.named ?? []), ...(after?.named ?? [])])) {
      if (!now.has(subject)) add(subject, row.resource, row.key, row.after === undefined)
    }
    for (const subject of new Set([...(before?.moves ?? []), ...(after?.moves ?? [])])) {
      moved.add(subject)
    }
  }
  return { entries: [...entries.values()], moved: [...moved].sort(), directory: dir }
}

/**
 * What a commit wrote into each subject, as the store saw it: every row,
 * before `wroteFor` cuts it for the person who sent the command.
 */
export type WroteUncut = Omit<Wrote, 'access'>

/** What a commit wrote into each subject, uncut. */
export function wroteOf(
  entries: readonly Omit<LogEntry, 'seq'>[],
  moved: readonly SubjectKey[],
  from: ReadonlyMap<SubjectKey, number>,
  version: number,
  rowOf: (resource: ResourceName, key: string) => unknown,
): WroteUncut[] {
  const bySubject = new Map<SubjectKey, WroteUncut>()
  for (const subject of moved) {
    bySubject.set(subject, {
      subject,
      from: from.get(subject) ?? 0,
      version,
      changed: {},
      gone: {},
    })
  }
  for (const entry of entries) {
    const wrote = bySubject.get(entry.subject)
    if (wrote === undefined) continue
    if (entry.gone) (wrote.gone[entry.resource] ??= []).push(entry.key)
    else {
      const row = rowOf(entry.resource, entry.key)
      if (row === undefined) (wrote.gone[entry.resource] ??= []).push(entry.key)
      else (wrote.changed[entry.resource] ??= []).push(row)
    }
  }
  return [...bySubject.values()]
}

export function createSubjectLog(epoch: string): SubjectLog {
  let seq = 0
  const heads = new Map<SubjectKey, number>()
  const log: LogEntry[] = []
  const dir: (SubjectChange & { seq: number })[] = []
  function latest(
    entries: readonly (SubjectChange & { seq: number })[],
    since: number,
  ): SubjectChange[] {
    const last = new Map<string, SubjectChange>()
    for (const entry of entries) {
      if (entry.seq <= since) continue
      last.set(`${entry.resource}\u0000${entry.key}`, {
        resource: entry.resource,
        key: entry.key,
        gone: entry.gone,
      })
    }
    return [...last.values()]
  }
  return {
    epoch,
    seq: () => seq,
    head: (subject) => heads.get(subject) ?? 0,
    movedBetween: (since, head) =>
      [...heads]
        .filter(([, version]) => version > since && version <= head)
        .map(([subject, version]) => ({ subject, version }))
        .sort((a, b) => a.version - b.version || a.subject.localeCompare(b.subject)),
    record(written, lookup) {
      const { entries, moved, directory: changedDirectory } = subjectWrites(written, lookup)
      if (entries.length === 0 && moved.length === 0 && changedDirectory.length === 0) return []
      seq += 1
      const from = new Map(moved.map((subject) => [subject, heads.get(subject) ?? 0]))
      for (const subject of moved) heads.set(subject, seq)
      for (const entry of entries) log.push({ ...entry, seq })
      for (const entry of changedDirectory) dir.push({ ...entry, seq })
      const after = new Map(written.map((row) => [`${row.resource}\u0000${row.key}`, row.after]))
      return wroteOf(entries, moved, from, seq, (resource, key) =>
        after.get(`${resource}\u0000${key}`),
      )
    },
    changes: (subject, since) =>
      latest(
        log.filter((entry) => entry.subject === subject),
        since,
      ),
    directorySince: (since) => latest(dir, since),
  }
}

/* ------------------------------- The mock's source ------------------------- */

export function lookupIn(db: Db): SubjectLookup {
  return {
    get: (name, key) => db.get(name, key),
    playersOfPerson: (personId) => db.rows('players').filter((row) => row.personId === personId),
    applicationsOfCall: (callId) =>
      db.rows('callApplications').filter((row) => row.callId === callId),
  }
}

/** The rows a subject holds in the mock: every visible row whose placement says so. */
function mockRows(
  db: Db,
  hidden: Hidden,
  subject: SubjectKey,
  kind: SubjectKind,
  only?: ResourceName,
): RowsBy {
  const lookup = lookupIn(db)
  const rows: RowsBy = new Map()
  for (const resource of subjectContent[kind]) {
    if (only !== undefined && resource !== only) continue
    const list = db
      .rows(resource)
      .filter(
        (row) =>
          !isHidden(resource, row as never, hidden) &&
          placementOf(resource, row as never, lookup).in.includes(subject),
      )
    if (list.length > 0) rows.set(resource, list)
  }
  return rows
}

/** The mock as a `SubjectSource`: its memory, at the moment of the request. */
export function mockSubjectSource(db: Db, log: SubjectLog): SubjectSource {
  const hidden = hiddenOf(db)
  function visible<Name extends ResourceName>(name: Name, key: string): Row<Name> | undefined {
    const row = db.get(name, key)
    return row === undefined || isHidden(name, row, hidden) ? undefined : row
  }
  function contextOf(kind: SubjectKind, id: string): SubjectContext | undefined {
    if (kind === 'me') return {}
    if (kind === 'core' || kind === 'history') {
      const group = visible('groups', id)
      return group === undefined ? undefined : { group }
    }
    if (kind === 'day') {
      const session = visible('sessions', id)
      const group = session === undefined ? undefined : visible('groups', session.groupId)
      return session === undefined || group === undefined ? undefined : { group, session }
    }
    const competition = visible('competitions', id)
    if (competition === undefined) return undefined
    if (competition.groupId === undefined) return { competition }
    const group = visible('groups', competition.groupId)
    return group === undefined ? undefined : { group, competition }
  }
  return foldingRows({
    epoch: log.epoch,
    heads: (keys) => Promise.resolve(new Map(keys.map((key) => [key, log.head(key)]))),
    contexts: (refs) => Promise.resolve(refs.map((ref) => contextOf(ref.kind, ref.id))),
    rows: (refs) =>
      Promise.resolve(
        refs.map((ref) => mockRows(db, hidden, subjectKey(ref.kind, ref.id), ref.kind)),
      ),
    changes: (asks) =>
      Promise.resolve(
        asks.map((ask) => (ask.since > log.seq() ? undefined : log.changes(ask.key, ask.since))),
      ),
    byKeys(wanted) {
      const out: RowsBy = new Map()
      for (const [resource, keys] of wanted) {
        out.set(
          resource,
          keys.map((key) => visible(resource, key)).filter((row) => row !== undefined),
        )
      }
      return Promise.resolve(out)
    },
    playersOf(persons) {
      const wanted = new Set(persons)
      return Promise.resolve(
        db.rows('players').filter((row) => row.personId !== undefined && wanted.has(row.personId)),
      )
    },
    directorySince: (since) => Promise.resolve(log.directorySince(since)),
    historyDays(group) {
      const lookup = lookupIn(db)
      const days = new Set(
        db
          .rows('sessions')
          .filter(
            (row) =>
              row.groupId === group && !sessionIsOpen(row) && !isHidden('sessions', row, hidden),
          )
          .map((row) => subjectKey('day', row.id)),
      )
      const rows: RowsBy = new Map()
      for (const resource of historyDayContent) {
        const list = db
          .rows(resource)
          .filter(
            (row) =>
              !isHidden(resource, row as never, hidden) &&
              countsInHistory(resource, row) &&
              placementOf(resource, row as never, lookup).in.some((key) => days.has(key)),
          )
        if (list.length > 0) rows.set(resource, list)
      }
      return Promise.resolve(rows)
    },
    cupGames(group) {
      const cups = new Set(
        db
          .rows('competitions')
          .filter((row) => row.groupId === group && !isHidden('competitions', row, hidden))
          .map((row) => row.id),
      )
      const matches = db
        .rows('matches')
        .filter(
          (row) =>
            row.context.kind === 'competition' &&
            cups.has(row.context.competitionId) &&
            !isHidden('matches', row, hidden),
        )
      const ids = new Set(matches.map((row) => row.id))
      const rows: RowsBy = new Map()
      const competitions = db.rows('competitions').filter((row) => cups.has(row.id))
      const events = db
        .rows('matchEvents')
        .filter((row) => ids.has(row.matchId) && !isHidden('matchEvents', row, hidden))
      if (competitions.length > 0) rows.set('competitions', competitions)
      if (matches.length > 0) rows.set('matches', matches)
      if (events.length > 0) rows.set('matchEvents', events)
      const rulings = db
        .rows('rulings')
        .filter((row) => cups.has(row.competitionId) && !isHidden('rulings', row, hidden))
      if (rulings.length > 0) rows.set('rulings', rulings)
      return Promise.resolve(rows)
    },
    history(resource, group, before, limit, filter) {
      const all =
        mockRows(db, hidden, subjectKey('history', group), 'history', resource).get(resource) ?? []
      const byKey = new Map(all.map((row) => [rowKey(resource, row as never), row]))
      const replaced = new Set(
        all.flatMap((row) => {
          const id =
            typeof row === 'object' && row !== null && 'replacesId' in row
              ? row.replacesId
              : undefined
          return typeof id === 'string' ? [id] : []
        }),
      )
      const keyed = all
        .filter((row) =>
          historyRowMatches(
            resource,
            row,
            filter,
            (id) => byKey.get(id),
            (id) => replaced.has(id),
          ),
        )
        .map((row) => ({ row, at: historyAt(resource, row), key: rowKey(resource, row as never) }))
        .filter(
          (entry) =>
            before === undefined ||
            entry.at < before.at ||
            (entry.at === before.at && entry.key < before.key),
        )
        .sort((a, b) =>
          a.at !== b.at ? (a.at < b.at ? 1 : -1) : a.key < b.key ? 1 : a.key > b.key ? -1 : 0,
        )
      return Promise.resolve(keyed.slice(0, limit).map((entry) => entry.row))
    },
    ballotsOf(pollIds) {
      const wanted = new Set(pollIds)
      return Promise.resolve(
        db
          .rows('ballots')
          .filter((row) => wanted.has(row.pollId) && !isHidden('ballots', row, hidden)),
      )
    },
    applicationsOf(callIds) {
      const wanted = new Set(callIds)
      return Promise.resolve(
        db
          .rows('callApplications')
          .filter((row) => wanted.has(row.callId) && !isHidden('callApplications', row, hidden)),
      )
    },
  })
}

/*
 * Ballot rows (C30.11) and application rows (C30.12) never travel: every
 * answer built from a source sends a poll with its ballots in its array, as
 * before shape 16, and a call with its applications in its array, as before
 * shape 17; the reader's cut (`pollAsRead`, the queries' own) keeps what they
 * may see. `foldingRows` is the one place that does it, for the mock's source
 * and the API's alike: rows read whole fold the subject's own child rows in;
 * rows read by key, a history's days and a command's `wrote` ask the source
 * for them; and a child row written or removed since a device's version is
 * told as a change of its parent.
 */

/** A kind of row kept apart from its parent and folded back into it for every reader. */
type ChildKind = {
  child: 'ballots' | 'callApplications'
  parents: readonly ResourceName[]
  /** The parent a child row's key names. */
  parentOfKey: (key: string) => string
  parentOfRow: (row: unknown) => string
  /** Whether a stored parent keeps its children as rows. */
  keepsRows: (parent: unknown) => boolean
  fold: (resource: string, rows: readonly unknown[], children: readonly unknown[]) => unknown[]
  /** The child rows of these parents, deleted ones left out. */
  of: (source: SubjectSource, parents: readonly string[]) => Promise<unknown[]>
}

const childKinds: readonly ChildKind[] = [
  {
    child: 'ballots',
    parents: ['polls', 'competitionPolls'],
    parentOfKey: pollOfBallotKey,
    parentOfRow: (row) => (row as Ballot).pollId,
    keepsRows: (poll) => keepsBallotRows(poll as Row<'polls'> | Row<'competitionPolls'>),
    fold: (resource, rows, children) => foldPollRows(resource, rows, children as Ballot[]),
    of: (source, ids) => source.ballotsOf(ids),
  },
  {
    child: 'callApplications',
    parents: ['openCalls'],
    parentOfKey: callOfApplicationKey,
    parentOfRow: (row) => (row as CallApplication).callId,
    keepsRows: (call) => keepsApplicationRows(call as Row<'openCalls'>),
    fold: (resource, rows, children) => foldCallRows(resource, rows, children as CallApplication[]),
    of: (source, ids) => source.applicationsOf(ids),
  },
]

/** The ids of the parents in `rows` that keep their children of `kind` as rows. */
function rowParentIds(kind: ChildKind, rows: RowsBy): string[] {
  const ids: string[] = []
  for (const resource of kind.parents) {
    for (const parent of (rows.get(resource) ?? []) as { id: string }[]) {
      if (kind.keepsRows(parent)) ids.push(parent.id)
    }
  }
  return ids.sort()
}

/**
 * `rows` with each parent's child rows folded in and no child row left: the
 * ones read with them where the subject holds them, else asked for.
 */
async function foldRows(source: SubjectSource, rows: RowsBy): Promise<RowsBy> {
  const out: RowsBy = new Map(rows)
  for (const kind of childKinds) {
    const held = out.get(kind.child)
    out.delete(kind.child)
    const ids = rowParentIds(kind, out)
    if (ids.length === 0) continue
    const children = held ?? (await kind.of(source, ids))
    for (const resource of kind.parents) {
      const list = out.get(resource)
      if (list !== undefined) out.set(resource, kind.fold(resource, list, children))
    }
  }
  return out
}

/** A list of changes with each child row's change told as its parent's, and no child change left. */
async function parentChanges(
  source: SubjectSource,
  lists: readonly (SubjectChange[] | undefined)[],
): Promise<(SubjectChange[] | undefined)[]> {
  const asked = new Map<ResourceName, string[]>()
  for (const kind of childKinds) {
    const parents = new Set<string>()
    for (const list of lists) {
      for (const change of list ?? []) {
        if (change.resource === kind.child) parents.add(kind.parentOfKey(change.key))
      }
    }
    if (parents.size === 0) continue
    for (const resource of kind.parents) asked.set(resource, [...parents].sort())
  }
  if (asked.size === 0) return [...lists]
  const found = await source.byKeys(asked)
  /* By child kind and parent key: the resource the parent is, where it is still there. */
  const resourceOf = new Map<string, ResourceName>()
  for (const [resource, list] of found) {
    for (const row of list)
      resourceOf.set(`${resource}\u0000${rowKey(resource, row as never)}`, resource)
  }
  return lists.map((list) => {
    if (list === undefined) return undefined
    const out: SubjectChange[] = []
    const seen = new Set<string>()
    function add(change: SubjectChange): void {
      const at = `${change.resource}\u0000${change.key}`
      if (seen.has(at)) return
      seen.add(at)
      out.push(change)
    }
    for (const change of list) {
      const kind = childKinds.find((each) => each.child === change.resource)
      if (kind === undefined) {
        add(change)
        continue
      }
      const parent = kind.parentOfKey(change.key)
      /* A parent gone with its day, championship or group is told by that deletion. */
      for (const resource of kind.parents) {
        if (resourceOf.has(`${resource}\u0000${parent}`))
          add({ resource, key: parent, gone: false })
      }
    }
    return out
  })
}

/** A command's `wrote` with child rows told through their parents, folded as a read would send them. */
export async function foldWrote(source: SubjectSource, entry: WroteUncut): Promise<WroteUncut> {
  const children = new Set<string>(childKinds.map((kind) => kind.child))
  const changed: Record<string, unknown[]> = Object.fromEntries(
    Object.entries(entry.changed).filter(([resource]) => !children.has(resource)),
  )
  const gone: Record<string, string[]> = Object.fromEntries(
    Object.entries(entry.gone).filter(([resource]) => !children.has(resource)),
  )
  const asRows: RowsBy = new Map()
  for (const kind of childKinds) {
    const touched = new Set<string>([
      ...(entry.changed[kind.child] ?? []).map(kind.parentOfRow),
      ...(entry.gone[kind.child] ?? []).map(kind.parentOfKey),
    ])
    for (const resource of kind.parents) {
      for (const row of (changed[resource] ?? []) as { id: string }[]) touched.delete(row.id)
    }
    if (touched.size > 0) {
      const ids = [...touched].sort()
      const found = await source.byKeys(new Map(kind.parents.map((resource) => [resource, ids])))
      for (const resource of kind.parents) {
        const list = found.get(resource) ?? []
        if (list.length > 0) changed[resource] = [...(changed[resource] ?? []), ...list]
      }
    }
    for (const resource of kind.parents) {
      const list = changed[resource]
      if (list !== undefined) asRows.set(resource, list)
    }
  }
  const folded = await foldRows(source, asRows)
  for (const [resource, list] of folded) changed[resource] = list
  return { ...entry, changed, gone }
}

/** `source` with child rows folded into their parents wherever it hands rows out. */
export function foldingRows(source: SubjectSource): SubjectSource {
  const folding: SubjectSource = {
    ...source,
    async rows(refs) {
      const read = await source.rows(refs)
      return Promise.all(read.map((rows) => foldRows(folding, rows)))
    },
    async changes(asks) {
      return parentChanges(folding, await source.changes(asks))
    },
    async byKeys(wanted) {
      const asked = new Map(wanted)
      for (const kind of childKinds) asked.delete(kind.child)
      return foldRows(folding, await source.byKeys(asked))
    },
    async historyDays(group) {
      return foldRows(folding, await source.historyDays(group))
    },
  }
  return folding
}

/** The mock's reader: the actor's Players. */
export function mockSubjectReader(db: Db, person: string, at: Instant): SubjectReader {
  const players = db.rows('players').filter((row) => row.id === person || row.personId === person)
  const selves = new Set<string>([person, ...players.map((row) => row.id)])
  return subjectReader(
    person,
    players,
    {
      members: visibleMembershipsOf(db),
      links: db.rows('players'),
      days: hiredDays({
        selves,
        calls: heldCalls(db, visibleRows(db, 'openCalls')),
        groups: visibleRows(db, 'groups'),
      }),
    },
    at,
  )
}

const ownDeletion: Partial<Record<ResourceName, Parameters<Db['deletion']>[0]>> = {
  sessions: 'session',
  competitions: 'competition',
  groups: 'group',
  venues: 'venue',
  teamDrafts: 'teamDraft',
}

const deletedResource: Record<Parameters<Db['deletion']>[0], ResourceName> = {
  session: 'sessions',
  competition: 'competitions',
  group: 'groups',
  venue: 'venues',
  teamDraft: 'teamDrafts',
}

/**
 * The mock's `Db` that tells its log what each commit wrote: every row put,
 * removed or deleted since the last commit, as it was and as it is (a row
 * under its own tombstone counts as not there). `wrote` takes the last
 * commit's answer: empty when nothing was committed since (a repeated
 * command id).
 */
export function recordingDb(db: Db, log: SubjectLog): { db: Db; wrote: () => WroteUncut[] } {
  const touched = new Map<string, { resource: ResourceName; key: string; before: unknown }>()
  let last: WroteUncut[] = []
  function now(resource: ResourceName, key: string): unknown {
    const kind = ownDeletion[resource]
    if (kind !== undefined && db.deletion(kind, key) !== undefined) return undefined
    return db.get(resource, key)
  }
  function touch(resource: ResourceName, key: string): void {
    const tag = `${resource}\u0000${key}`
    if (!touched.has(tag)) touched.set(tag, { resource, key, before: now(resource, key) })
  }
  return {
    wrote() {
      const taken = last
      last = []
      return taken
    },
    db: {
      ...db,
      put(name, row) {
        touch(name, rowKey(name, row))
        db.put(name, row)
      },
      remove(name, key) {
        touch(name, key)
        db.remove(name, key)
      },
      markDeleted(deletion) {
        touch(deletedResource[deletion.kind], deletion.id)
        db.markDeleted(deletion)
      },
      unmarkDeleted(kind, id) {
        touch(deletedResource[kind], id)
        db.unmarkDeleted(kind, id)
      },
      commit() {
        db.commit()
        const written: WrittenRow[] = []
        for (const { resource, key, before } of touched.values()) {
          const after = now(resource, key)
          if (JSON.stringify(before) !== JSON.stringify(after)) {
            written.push({ resource, key, before, after })
          }
        }
        touched.clear()
        last = log.record(written, lookupIn(db))
      },
    },
  }
}
