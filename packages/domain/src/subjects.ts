import { z } from 'zod'
import { CompetitionId, idMax, MatchId, PlayerId, PoolId, SessionId } from './ids'
import { type ResourceName, type Row } from './contract'
import { isPublished } from './public-view'
import { RefusalReason } from './refusal-reason'
import { calendarDay } from './schedule'
import { rowAsRead } from './community'

/*
 * Subjects (docs/design/data-loading.md sections 3, 4 and 14;
 * docs/design/person-player.md section 7): what a screen opens, and so what
 * travels together. A subject is a key beside a row's stored scope, never a
 * new scope: the scope still decides who may read, which lock a write takes
 * and who hears of it. Pure: the API and the mock both sort rows with these
 * functions, which is what makes them answer alike.
 */

export const subjectKinds = ['core', 'day', 'cup', 'history', 'me'] as const
export type SubjectKind = (typeof subjectKinds)[number]

/** `core:<group>`, `day:<session>`, `cup:<competition>`, `history:<group>`, `me:<person>`. */
export const SubjectKey = z
  .string()
  .max(200)
  .regex(/^(core|day|cup|history|me):[^\s]+$/, 'A subject is kind:id')
export type SubjectKey = z.infer<typeof SubjectKey>

export function subjectKey(kind: SubjectKind, id: string): SubjectKey {
  return `${kind}:${id}`
}

export function subjectOf(key: string): { kind: SubjectKind; id: string } | undefined {
  const at = key.indexOf(':')
  if (at <= 0) return undefined
  const kind = key.slice(0, at)
  const id = key.slice(at + 1)
  if (id === '' || !(subjectKinds as readonly string[]).includes(kind)) return undefined
  return { kind: kind as SubjectKind, id }
}

/**
 * Where a row stands towards the subjects:
 * - `in`: the subjects that hold it (a snapshot carries it, "since" tells of it);
 * - `named`: subjects whose rows may name it, so a change to it reaches their
 *   readers as a named row (a person, a photo, a Player who is not a member);
 * - `moves`: subjects whose version a write of it moves though they do not
 *   hold it (a history whose projections read memberships).
 */
export type SubjectPlacement = {
  in: SubjectKey[]
  named: SubjectKey[]
  moves: SubjectKey[]
}

/**
 * What placing a row may look up: a parent by key (an event's match, a
 * note's media item), and a person's Players (whose groups their face
 * appears in).
 */
export type SubjectLookup = {
  get: <Name extends ResourceName>(name: Name, key: string) => Row<Name> | undefined
  playersOfPerson: (personId: string) => readonly Row<'players'>[]
  /** The application rows of a call that keeps them as rows (C30.12): whom a change to the call is about. */
  applicationsOfCall: (callId: string) => readonly Row<'callApplications'>[]
}

/** The resources each kind of subject holds, read by the stored column named. */
export const subjectContent = {
  core: [
    'groups',
    'players',
    'invites',
    'groupInvitations',
    'ties',
    'pools',
    'series',
    'vouches',
    'bookings',
    'openCalls',
    'callApplications',
    'competitions',
    'sessions',
    'playerLinks',
  ],
  day: [
    'sessions',
    'attendances',
    'teams',
    'nextMatches',
    'teamDrafts',
    'matches',
    'matchEvents',
    'tallies',
    'polls',
    'ballots',
    'media',
    'mediaNotes',
  ],
  cup: [
    'competitions',
    'matches',
    'matchEvents',
    'rulings',
    'competitionLog',
    'noticesSeen',
    'competitionPolls',
    'ballots',
    'teamDrafts',
    'media',
    'mediaNotes',
  ],
  history: [
    'sessions',
    'ledger',
    'paymentClaims',
    'attachments',
    'attributeChanges',
    'reviews',
    'overrides',
    'media',
    'mediaNotes',
    'mediaFiles',
  ],
  me: ['people', 'players', 'groupInvitations', 'availabilities', 'photos', 'playerLinks'],
} as const satisfies Record<SubjectKind, readonly ResourceName[]>

/**
 * What of each finished day a group's history projections read (`groupForm`,
 * `groupStats`, `groupFacts`, `career`): its rows stay in the day, and a write
 * to them moves the history's version too (`ofDay`). A poll counts once it is
 * closed (its crown): votes are taps on an open one, which stays the day's.
 */
export const historyDayContent = [
  'attendances',
  'matches',
  'matchEvents',
  'tallies',
  'polls',
] as const satisfies readonly ResourceName[]

/** Whether a row of a finished day is one the history counts (`historyDayContent`). */
export function countsInHistory(resource: ResourceName, row: unknown): boolean {
  return resource !== 'polls' || (row as Pick<Row<'polls'>, 'status'>).status === 'closed'
}

/**
 * `cups:<group>`: a version, not a subject. It rises with every write to the
 * games of the championships a group hosts, so a query that counts them
 * (`groupStats`, `reviewOptions`) tags their state without a subject of its
 * own. Nobody opens it: `subjectOf` does not know it, so a subject read and
 * `wrote` pass it by. It is signalled on its group's channel
 * (`channelsOfSubject`), so an answer that counts it is asked again when it
 * moves. A query that reads it reads the group's `core` too, which decides
 * who may ask.
 */
export function cupsHead(groupId: string): SubjectKey {
  return `cups:${groupId}`
}

/** The group a `cups:` head counts, or undefined for any other key. */
export function groupOfCupsHead(key: string): string | undefined {
  return key.startsWith('cups:') && key.length > 'cups:'.length
    ? key.slice('cups:'.length)
    : undefined
}

/**
 * `public:<championship>`: a version, not a subject, like `cups:`. It rises
 * with every write that changes what the championship's public page shows
 * (E1): the championship's own row while it is published, its publishing
 * and unpublishing, and its games, their events and the rulings on its
 * tables. It is signalled on the championship's public channel alone
 * (`channelsOfSubject`), which anyone may hear, signed out included: so it
 * never moves for what the page hides, and once the championship is
 * unpublished nothing more is told. A row the page only names (a player's
 * name, a venue) is picked up at the page's next read, as a subject's named
 * rows are.
 */
export function publicHead(competitionId: string): SubjectKey {
  return `public:${competitionId}`
}

/** The championship a `public:` head stands for, or undefined for any other key. */
export function competitionOfPublicHead(key: string): string | undefined {
  return key.startsWith('public:') && key.length > 'public:'.length
    ? key.slice('public:'.length)
    : undefined
}

/**
 * `calls:<person>`: a version, not a subject, like `cups:`. It rises with
 * every write to an open call that names the person: they asked to join,
 * were invited, hired, declined or took it back (E1). It is told on their
 * own channel alone, so what is about them reaches them wherever the call's
 * group is, and nobody else hears it. An offer the network feed makes to
 * many is not about anyone: the Descobrir list refreshes on its own.
 */
export function callsHead(personId: string): SubjectKey {
  return `calls:${personId}`
}

/** The person a `calls:` head stands for, or undefined for any other key. */
export function personOfCallsHead(key: string): string | undefined {
  return key.startsWith('calls:') && key.length > 'calls:'.length
    ? key.slice('calls:'.length)
    : undefined
}

/** What a group's championships hold that the projections over `cups:<group>` read: games, their events and the rulings on tables. */
export const cupGameContent = [
  'competitions',
  'matches',
  'matchEvents',
  'rulings',
] as const satisfies readonly ResourceName[]

/** A session is the core's until it is over, then the history's. */
export function sessionIsOpen(row: Pick<Row<'sessions'>, 'status'>): boolean {
  return row.status === 'scheduled' || row.status === 'live'
}

function contextSubject(
  context: { kind: 'session'; sessionId: string } | { kind: 'competition'; competitionId: string },
): SubjectKey {
  return context.kind === 'session'
    ? subjectKey('day', context.sessionId)
    : subjectKey('cup', context.competitionId)
}

function none(): SubjectPlacement {
  return { in: [], named: [], moves: [] }
}

function only(...keys: SubjectKey[]): SubjectPlacement {
  return { in: keys, named: [], moves: [] }
}

/**
 * A row of a day that the history's projections count (`historyDayContent`):
 * in the day, and once the day is over its write moves the group's history
 * too (section 14, "a day corrected after finishing").
 */
/**
 * A game of a championship, or a ruling on one: in the cup, and a write to
 * it moves the hosting group's `cups:` head, and the championship's
 * `public:` head while its page is public.
 */
function ofCup(lookup: SubjectLookup, competitionId: string): SubjectPlacement {
  const placed = only(subjectKey('cup', competitionId))
  const competition = lookup.get('competitions', competitionId)
  if (competition?.groupId !== undefined) placed.moves.push(cupsHead(competition.groupId))
  if (competition !== undefined && isPublished(competition)) {
    placed.moves.push(publicHead(competitionId))
  }
  return placed
}

function ofDay(lookup: SubjectLookup, sessionId: string, keys: SubjectKey[]): SubjectPlacement {
  const session = lookup.get('sessions', sessionId)
  const placed = only(...keys)
  if (session !== undefined && !sessionIsOpen(session)) {
    placed.moves.push(subjectKey('history', session.groupId))
  }
  return placed
}

/** The groups a person's face is seen in: every group where they have a Player. */
function groupsOfPerson(lookup: SubjectLookup, personId: string): string[] {
  const groups = new Set<string>()
  for (const player of lookup.playersOfPerson(personId)) {
    if (player.groupId !== undefined) groups.add(player.groupId)
  }
  return [...groups].sort()
}

function playerPlacement(row: Row<'players'>): SubjectPlacement {
  const placed = none()
  if (row.groupId === undefined) {
    /* A person of the shape before Person and Player: their own subject. */
    placed.in.push(subjectKey('me', row.id))
    return placed
  }
  const core = subjectKey('core', row.groupId)
  if (row.standing?.kind === 'member') placed.in.push(core)
  else placed.named.push(core)
  if (row.personId !== undefined) placed.in.push(subjectKey('me', row.personId))
  /*
   * Held aside while an erasure waits, it is still the person's (C27.14): a
   * cancel or the erasure reaches every one through their own subject, so a
   * group left out of the list is found, never passed over. Read rules show
   * the hold to nobody else.
   */
  if (row.erasureHold !== undefined) placed.in.push(subjectKey('me', row.erasureHold))
  /* The history's projections read who is a member: a Player's write moves it. */
  placed.moves.push(subjectKey('history', row.groupId))
  return placed
}

/**
 * The subjects a row of `name` is in, is named by and moves (section 14's
 * tables, over Person and Player). Decided by the row's own fields, and its
 * parent's where the row cannot say (an event's match, a note's media item):
 * so one write moves a known, small set of versions.
 */
export function placementOf<Name extends ResourceName>(
  name: Name,
  row: Row<Name>,
  lookup: SubjectLookup,
): SubjectPlacement {
  /* One switch, exhaustive: a new resource does not compile until it is placed. */
  const resource: ResourceName = name
  switch (resource) {
    case 'groups': {
      const group = row as Row<'groups'>
      return only(subjectKey('core', group.id))
    }
    case 'players':
      return playerPlacement(row as Row<'players'>)
    case 'people': {
      const person = row as Row<'people'>
      return {
        in: [subjectKey('me', person.id)],
        named: groupsOfPerson(lookup, person.id).map((group) => subjectKey('core', group)),
        moves: [],
      }
    }
    case 'photos': {
      const photo = row as Row<'photos'>
      const placed = none()
      const person = photo.personId ?? lookup.get('people', photo.playerId)?.id
      if (person !== undefined) {
        placed.in.push(subjectKey('me', person))
        for (const group of groupsOfPerson(lookup, person))
          placed.named.push(subjectKey('core', group))
      }
      const player = lookup.get('players', photo.playerId)
      if (player?.groupId !== undefined) placed.named.push(subjectKey('core', player.groupId))
      else if (player !== undefined && person === undefined) {
        placed.in.push(subjectKey('me', player.id))
      }
      placed.named = [...new Set(placed.named)].sort()
      return placed
    }
    case 'groupInvitations': {
      const invitation = row as Row<'groupInvitations'>
      return only(subjectKey('core', invitation.groupId), subjectKey('me', invitation.playerId))
    }
    /* The group's organizers read it in the core; the person a line names, in their own. */
    case 'playerLinks': {
      const line = row as Row<'playerLinks'>
      const keys = [subjectKey('core', line.groupId)]
      if (line.personId !== undefined) keys.push(subjectKey('me', line.personId))
      return only(...keys)
    }
    case 'availabilities': {
      /* A post stored before shape 18 names its owner `playerId` and may come here unparsed (C30.15). */
      const availability = rowAsRead('availabilities', row) as Row<'availabilities'>
      return only(subjectKey('me', availability.personId))
    }
    case 'invites':
    case 'ties':
    case 'pools':
    case 'series':
    case 'vouches': {
      const owned = row as { groupId: string }
      return only(subjectKey('core', owned.groupId))
    }
    /* Each person the call names hears of it on their own channel, through their `calls:` head. */
    case 'openCalls': {
      const call = row as Row<'openCalls'>
      const placed = only(subjectKey('core', call.groupId))
      const people = new Set<string>()
      const named =
        call.applications?.map((application) => application.playerId) ??
        lookup.applicationsOfCall(call.id).map((application) => application.applicantId)
      for (const id of named) people.add(lookup.get('players', id)?.personId ?? id)
      placed.moves.push(...[...people].sort().map(callsHead))
      return placed
    }
    /* An application row moves what a change to its call about that person moves (C30.12). */
    case 'callApplications': {
      const application = row as Row<'callApplications'>
      const placed = only(subjectKey('core', application.groupId))
      const person =
        lookup.get('players', application.applicantId)?.personId ?? application.applicantId
      placed.moves.push(callsHead(person))
      return placed
    }
    case 'bookings': {
      const booking = row as Row<'bookings'>
      return booking.groupId === undefined ? none() : only(subjectKey('core', booking.groupId))
    }
    case 'competitions': {
      const competition = row as Row<'competitions'>
      /* Published before or after the write: its page changed, or appeared, or went. */
      const shown = isPublished(competition) ? [publicHead(competition.id)] : []
      const keys = [subjectKey('cup', competition.id)]
      if (competition.groupId === undefined) return { in: keys, named: [], moves: shown }
      const placed = only(...keys, subjectKey('core', competition.groupId))
      placed.moves.push(cupsHead(competition.groupId), ...shown)
      return placed
    }
    case 'sessions': {
      const session = row as Row<'sessions'>
      return only(
        subjectKey('day', session.id),
        subjectKey(sessionIsOpen(session) ? 'core' : 'history', session.groupId),
      )
    }
    case 'attendances':
    case 'tallies': {
      const daily = row as { sessionId: string }
      return ofDay(lookup, daily.sessionId, [subjectKey('day', daily.sessionId)])
    }
    /* A vote after the game is a burst of taps, the day's alone; a closed poll's crown is the history's. */
    case 'polls': {
      const poll = row as Row<'polls'>
      const day = [subjectKey('day', poll.sessionId)]
      return countsInHistory('polls', poll) ? ofDay(lookup, poll.sessionId, day) : only(...day)
    }
    /*
     * A ballot row moves what its poll moves (C30.11): the day, and the
     * history once the poll counts there; a championship's award vote, the
     * championship. It never travels itself: the answer sends its poll.
     */
    case 'ballots': {
      const ballot = row as Row<'ballots'>
      if (ballot.context.kind === 'competition') {
        return only(subjectKey('cup', ballot.context.competitionId))
      }
      const { sessionId } = ballot.context
      const day = [subjectKey('day', sessionId)]
      const poll = lookup.get('polls', ballot.pollId)
      return poll !== undefined && countsInHistory('polls', poll)
        ? ofDay(lookup, sessionId, day)
        : only(...day)
    }
    case 'teams':
    case 'nextMatches': {
      const daily = row as { sessionId: string }
      return only(subjectKey('day', daily.sessionId))
    }
    case 'teamDrafts': {
      const placed = row as Row<'teamDrafts'>
      return only(contextSubject(placed.context))
    }
    case 'matches': {
      const placed = row as Row<'matches'>
      return placed.context.kind === 'session'
        ? ofDay(lookup, placed.context.sessionId, [contextSubject(placed.context)])
        : ofCup(lookup, placed.context.competitionId)
    }
    case 'matchEvents': {
      const event = row as Row<'matchEvents'>
      const match = lookup.get('matches', event.matchId)
      if (match === undefined) return none()
      return match.context.kind === 'session'
        ? ofDay(lookup, match.context.sessionId, [contextSubject(match.context)])
        : ofCup(lookup, match.context.competitionId)
    }
    /* A ruling changes a table: it counts as a game does. */
    case 'rulings': {
      const owned = row as Row<'rulings'>
      return ofCup(lookup, owned.competitionId)
    }
    case 'competitionLog':
    case 'noticesSeen':
    case 'competitionPolls': {
      const owned = row as { competitionId: string }
      return only(subjectKey('cup', owned.competitionId))
    }
    case 'ledger':
    case 'paymentClaims':
    case 'attachments':
    case 'attributeChanges':
    case 'reviews':
    case 'overrides': {
      const owned = row as { groupId: string }
      return only(subjectKey('history', owned.groupId))
    }
    case 'media': {
      const item = row as Row<'media'>
      return only(subjectKey('history', item.groupId), contextSubject(item.context))
    }
    case 'mediaNotes': {
      const note = row as Row<'mediaNotes'>
      const item = lookup.get('media', note.mediaId)
      return item === undefined
        ? none()
        : only(subjectKey('history', item.groupId), contextSubject(item.context))
    }
    case 'mediaFiles': {
      const file = row as Row<'mediaFiles'>
      return 'groupId' in file.owner ? only(subjectKey('history', file.owner.groupId)) : none()
    }
    /* The directory: no subject. A venue beside a subject is picked up at that subject's next read. */
    case 'venues':
    case 'venueChanges':
    case 'clubs':
    case 'venueMedia':
      return none()
  }
}

/** Resources that are the directory: their changes are told to every "since" read. */
export const directoryResources = ['venues', 'venueChanges', 'clubs', 'venueMedia'] as const

/**
 * The resources a subject's answer may carry beside it, as rows its rows
 * name (section 3, "rows a subject only names").
 */
export const namedResources = ['players', 'people', 'photos', 'venues', 'groups', 'series'] as const
export type NamedResource = (typeof namedResources)[number]

/** Every string a row holds, at any depth: the ids it may name. */
export function idsNamedBy(value: unknown, into: Set<string>): void {
  if (typeof value === 'string') into.add(value)
  else if (Array.isArray(value)) for (const inner of value) idsNamedBy(inner, into)
  else if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) idsNamedBy(inner, into)
  }
}

/* ------------------------------- The wire ---------------------------------- */

/** What a device holds of a subject: the version, and the `access` it was read under. */
export const SubjectAsked = z.object({
  key: SubjectKey,
  since: z.number().int().nonnegative().optional(),
  access: z.string().max(64).optional(),
})
export type SubjectAsked = z.infer<typeof SubjectAsked>

/** `POST /api/v1/subjects`. */
export const SubjectsRequest = z.object({
  /** The store's timeline the device holds; another one gets whole snapshots. */
  epoch: z.string().max(64).optional(),
  subjects: z.array(SubjectAsked).min(1).max(20),
})
export type SubjectsRequest = z.infer<typeof SubjectsRequest>

const Rows = z.record(z.string(), z.array(z.unknown()))
const Keys = z.record(z.string(), z.array(z.string()))

export const SubjectAnswer = z.discriminatedUnion('kind', [
  /** Every row the reader may see: replaces what the device held. */
  z.object({
    kind: z.literal('whole'),
    key: SubjectKey,
    version: z.number().int().nonnegative(),
    access: z.string(),
    rows: Rows,
  }),
  /** What changed after `since`: rows to put, keys to drop. */
  z.object({
    kind: z.literal('since'),
    key: SubjectKey,
    version: z.number().int().nonnegative(),
    access: z.string(),
    changed: Rows,
    gone: Keys,
  }),
  /** Not there, or not this reader's: the device drops it. Never told apart. */
  z.object({ kind: z.literal('missing'), key: SubjectKey }),
])
export type SubjectAnswer = z.infer<typeof SubjectAnswer>

export const SubjectsAnswer = z.object({
  epoch: z.string(),
  subjects: z.array(SubjectAnswer),
  /** The people, Players, photos and venues the answer's rows name, once per answer. */
  named: Rows,
})
export type SubjectsAnswer = z.infer<typeof SubjectsAnswer>

/**
 * What one write did to one subject (section 6), cut for the person who sent
 * it: the device that holds it at `from` and under the same `access` applies
 * `changed` and `gone` and is at `version`; any other asks "since" (another
 * `access`: the subject whole, as a read would answer it).
 */
export const Wrote = z.object({
  subject: SubjectKey,
  from: z.number().int().nonnegative(),
  version: z.number().int().nonnegative(),
  access: z.string(),
  changed: Rows,
  gone: Keys,
  /**
   * Rows `changed` names that a read would send beside it (`SubjectsAnswer`'s
   * `named`), when the write brought someone new into view: the Person a new
   * invitation asks (C27.16). Absent: nothing new to name. Added in C27.16;
   * a device before it ignores it and reads the card at its next whole read.
   */
  named: Rows.optional(),
})
export type Wrote = z.infer<typeof Wrote>

/** `POST /api/v1/commands`: the waiting commands, in the order they were made. */
export const CommandBatch = z.object({
  commands: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        commandId: z.string().min(1).max(100),
        input: z.unknown(),
      }),
    )
    .min(1)
    .max(100),
})
export type CommandBatch = z.infer<typeof CommandBatch>

/**
 * One command's outcome in a batch: applied with what it wrote (empty when
 * the id was applied before: ask "since"), or refused as a single command is.
 */
export const BatchOutcome = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('applied'), commandId: z.string(), wrote: z.array(Wrote) }),
  z.object({
    outcome: z.literal('refused'),
    commandId: z.string(),
    status: z.number().int(),
    error: z.object({
      code: z.string(),
      message: z.string(),
      /* C30.8, added: as on a single refusal (`ApiError`). */
      reason: RefusalReason.optional().catch(undefined),
    }),
  }),
])
export type BatchOutcome = z.infer<typeof BatchOutcome>

/* ------------------------------ History pages ------------------------------ */

/**
 * The raw history a screen lists, newest first, paged on the row's own date
 * with its key as tie-break (section 4, "A page of history"). Never the id
 * alone: ids are not all time-ordered.
 */
export const historyOrder = {
  sessions: 'startsAt',
  ledger: 'at',
  paymentClaims: 'at',
  attachments: 'at',
  attributeChanges: 'at',
  reviews: 'at',
  overrides: 'at',
  media: 'addedAt',
} as const satisfies Partial<Record<(typeof subjectContent.history)[number], string>>
export type HistoryResource = keyof typeof historyOrder

/** The resources a group's history is paged in. */
export const historyResources = Object.keys(historyOrder) as HistoryResource[]

export function isHistoryResource(name: string): name is HistoryResource {
  return Object.hasOwn(historyOrder, name)
}

/** Where the next page starts: the last row's date and key. */
export const HistoryCursor = z.object({ at: z.string().min(1).max(40), key: z.string().min(1) })
export type HistoryCursor = z.infer<typeof HistoryCursor>

export const historyPageLimit = 50

/** What a page of history may be narrowed to, as query parameters of the same names. */
export const historyFilterKeys = [
  'player',
  'session',
  'competition',
  'match',
  'reviewer',
  'pool',
  'category',
] as const
export type HistoryFilterKey = (typeof historyFilterKeys)[number]

/**
 * A day range, on the ledger only: `from` and `to` are calendar days
 * ("YYYY-MM-DD", inclusive), and `zone` the time zone a recorded instant is
 * read in (the asker's, else the group's own: `answerHistoryPage` fills it;
 * `historyDayZone` only where no group is known). An entry counts on an
 * expense's own date, else on the day it was recorded.
 */
export const historyRangeKeys = ['from', 'to', 'zone'] as const
export type HistoryRangeKey = (typeof historyRangeKeys)[number]
export const historyDayZone = 'America/Sao_Paulo'

const rangeKeySet: ReadonlySet<string> = new Set(historyRangeKeys)

function isRangeKey(key: HistoryFilterKey | HistoryRangeKey): key is HistoryRangeKey {
  return rangeKeySet.has(key)
}

/**
 * What each filter's value is: the id it names, as long as an id can be
 * (`idMax`), never a round number below it: a championship game's id runs
 * past 100 characters with UUIDs (C27.20). A category is a word of the
 * ledger's; a day and a zone are checked on their own below.
 */
const boundedId = z.string().min(1).max(idMax)
const historyFilterValues: Readonly<Record<HistoryFilterKey, z.ZodType<string>>> = {
  player: boundedId.pipe(PlayerId),
  session: boundedId.pipe(SessionId),
  competition: boundedId.pipe(CompetitionId),
  match: boundedId.pipe(MatchId),
  reviewer: boundedId.pipe(PlayerId),
  pool: boundedId.pipe(PoolId),
  category: boundedId,
}
/** A day ("YYYY-MM-DD") or a zone name: never near an id's length. */
const historyRangeValueMax = 64

/** Every key given must match (and); a key with several fields matches on any of them (or). */
export type HistoryFilter = Partial<Record<HistoryFilterKey | HistoryRangeKey, string>>

/**
 * Where each filter looks in a row: a field path, or a list's items (`each`)
 * and a field of each. Only the pairs listed here are accepted; any other
 * is refused, so a screen never gets a silently unfiltered page. A ledger
 * reversal names only the entry it takes back: it matches when that entry
 * does; a payment that settles a fee counts in the pelada or championship
 * of the fee (`historyRowMatches`), as the caixa counts it.
 */
type FilterPath = { path: readonly string[] } | { each: string; field: string }

export const historyFilterPaths: Readonly<
  Partial<Record<HistoryResource, Partial<Record<HistoryFilterKey, readonly FilterPath[]>>>>
> = {
  ledger: {
    player: [
      { path: ['playerId'] },
      { path: ['from'] },
      { path: ['to'] },
      { path: ['paidBy'] },
      { each: 'shares', field: 'party' },
    ],
    session: [{ path: ['sessionId'] }],
    competition: [{ path: ['competitionId'] }],
    pool: [{ path: ['poolId'] }],
    category: [{ path: ['category'] }],
  },
  paymentClaims: {
    player: [{ path: ['playerId'] }],
    session: [{ path: ['sessionId'] }],
    competition: [{ path: ['competitionId'] }],
    pool: [{ path: ['poolId'] }],
  },
  attributeChanges: { player: [{ path: ['playerId'] }] },
  reviews: {
    player: [{ path: ['playerId'] }],
    reviewer: [{ path: ['reviewerId'] }],
    session: [{ path: ['about', 'sessionId'] }],
    match: [{ path: ['about', 'matchId'] }],
    competition: [{ path: ['about', 'competitionId'] }],
  },
  overrides: { player: [{ path: ['playerId'] }], session: [{ path: ['sessionId'] }] },
  media: {
    session: [{ path: ['context', 'sessionId'] }],
    competition: [{ path: ['context', 'competitionId'] }],
    match: [{ path: ['match', 'matchId'] }],
  },
}

/** The resources a day range applies to. */
export const historyRanged: ReadonlySet<HistoryResource> = new Set(['ledger'])

/** On a ledger payment that settles a fee, these keys are read on the fee. */
export const historySettledKeys: ReadonlySet<HistoryFilterKey> = new Set(['session', 'competition'])

const calendarDate = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

/*
 * An IANA name ("America/Sao_Paulo") or UTC, never an offset or an
 * abbreviation: Intl and Postgres read "+03:00" with opposite signs.
 */
const zoneName = /^(UTC|[A-Z][A-Za-z_]+(\/[A-Za-z0-9_+-]+)+)$/

function isTimeZone(zone: string): boolean {
  if (!zoneName.test(zone)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

/**
 * The filter a page's query asks for, or `undefined` when it names a key
 * this resource is not filtered by (or one twice, or empty, or a day or a
 * zone that is not one): refused as invalid, never answered unfiltered.
 */
export function historyFilterOf(
  resource: HistoryResource,
  query: { getAll: (name: string) => string[] },
): HistoryFilter | undefined {
  const allowed = historyFilterPaths[resource] ?? {}
  const filter: HistoryFilter = {}
  for (const key of [...historyFilterKeys, ...historyRangeKeys]) {
    const values = query.getAll(key)
    if (values.length === 0) continue
    const [value] = values
    if (values.length > 1 || value === undefined || value === '') return undefined
    if (
      isRangeKey(key)
        ? value.length > historyRangeValueMax
        : !historyFilterValues[key].safeParse(value).success
    )
      return undefined
    filter[key] = value
  }
  for (const key of historyFilterKeys) {
    if (filter[key] !== undefined && allowed[key] === undefined) return undefined
  }
  const { from, to, zone } = filter
  if (from === undefined && to === undefined && zone === undefined) return filter
  if (!historyRanged.has(resource) || (from === undefined && to === undefined)) return undefined
  if (from !== undefined && !calendarDate.test(from)) return undefined
  if (to !== undefined && !calendarDate.test(to)) return undefined
  if (zone !== undefined && !isTimeZone(zone)) return undefined
  return filter
}

function fieldAt(row: unknown, path: readonly string[]): unknown {
  let value = row
  for (const step of path) {
    if (typeof value !== 'object' || value === null) return undefined
    value = Reflect.get(value, step)
  }
  return value
}

function pathMatches(row: unknown, at: FilterPath, wanted: string): boolean {
  if ('path' in at) return fieldAt(row, at.path) === wanted
  const list = fieldAt(row, [at.each])
  return Array.isArray(list) && list.some((item: unknown) => fieldAt(item, [at.field]) === wanted)
}

/** The day a ledger entry counts on: an expense's or the opening's own date, else the day it was recorded. */
export function ledgerDayOf(row: unknown, zone: string): string {
  const date = fieldAt(row, ['date'])
  const kind = fieldAt(row, ['kind'])
  if ((kind === 'expense' || kind === 'opening') && typeof date === 'string') return date
  const at = fieldAt(row, ['at'])
  return typeof at === 'string' ? calendarDay(Date.parse(at), zone) : ''
}

/**
 * Whether a row of a group's history is in a filtered page. `entryOf`
 * finds another entry of the same history by id: the one a ledger reversal
 * takes back, which the reversal stands or falls with, and the fee a
 * payment settles. `replaced` says whether a newer version of a ledger
 * entry replaced it: a filtered page leaves the old version out and judges
 * the new one on its own, because an edit may move an entry to another day,
 * rateio or category, and a page that kept the old one would show it where
 * it no longer is.
 */
export function historyRowMatches(
  resource: HistoryResource,
  row: unknown,
  filter: HistoryFilter,
  entryOf: (id: string) => unknown,
  replaced: (id: string) => boolean,
): boolean {
  const paths = historyFilterPaths[resource] ?? {}
  if (resource === 'ledger' && isFiltered(filter)) {
    const id = fieldAt(row, ['id'])
    if (typeof id === 'string' && replaced(id)) return false
  }
  if (resource === 'ledger' && fieldAt(row, ['kind']) === 'reversal') {
    const target = fieldAt(row, ['reversesId'])
    const entry = typeof target === 'string' ? entryOf(target) : undefined
    return entry !== undefined && historyRowMatches(resource, entry, filter, entryOf, replaced)
  }
  const settles = fieldAt(row, ['settles'])
  const fee =
    resource === 'ledger' && fieldAt(row, ['kind']) === 'payment' && typeof settles === 'string'
      ? entryOf(settles)
      : undefined
  for (const key of historyFilterKeys) {
    const wanted = filter[key]
    if (wanted === undefined) continue
    const on = fee !== undefined && historySettledKeys.has(key) ? fee : row
    if (!(paths[key] ?? []).some((at) => pathMatches(on, at, wanted))) return false
  }
  if (historyRanged.has(resource) && (filter.from !== undefined || filter.to !== undefined)) {
    const day = ledgerDayOf(row, filter.zone ?? historyDayZone)
    if (filter.from !== undefined && day < filter.from) return false
    if (filter.to !== undefined && day > filter.to) return false
  }
  return true
}

/** Whether a filter asks for anything. */
export function isFiltered(filter: HistoryFilter): boolean {
  return [...historyFilterKeys, 'from' as const, 'to' as const].some(
    (key) => filter[key] !== undefined,
  )
}
