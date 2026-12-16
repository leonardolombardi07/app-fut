import {
  historyDayContent,
  idsNamedBy,
  placementOf,
  rowKey,
  sessionIsOpen,
  subjectContent,
  subjectKey,
  type HistoryPart,
  type ResourceName,
  type Row,
  type ScopeAsk,
  type ScopeFact,
  type ScopeRef,
  type SubjectKey,
  type SubjectLookup,
  type SubjectPlacement,
} from '@repo/domain'

/*
 * The scope guard (C22.8 part 2, docs/design/notes/w25-handlers-move.md,
 * "Reaching outside fails loudly"). A command's handler runs over a store
 * that answers only what the command declared it reads (`commandScopes` in
 * `@repo/domain`); a read or a write outside it is a bug in the declaration
 * or the handler, never a refusal.
 *
 * Two modes:
 * - `observe`: every read is answered as today and also checked; what falls
 *   outside is told to `outside` and the command goes on. The API runs this
 *   until the observing and shadow periods are over (the owner's decision
 *   14, 2026-12-12). Its checks are by key for `get` and by resource for
 *   `rows`, so a scan costs nothing per row.
 * - `strict`: a read outside throws `OutsideScope`, and `rows` answers only
 *   the rows inside the declared parts, as the scoped loader will: so a
 *   declaration too narrow for a scan shows as a different answer.
 *
 * What is inside, from the subjects' placement (`placementOf`):
 * - who acts: the actor's own subjects (`me:`), always;
 * - any row whose key the input names, or a named row (a Player, person,
 *   photo or venue) that a row already read names: fetched by key;
 * - a declared group's `core:`, a declared day's `day:` or championship's
 *   `cup:`, the declared parts of a group's history, a declared venue's rows,
 *   a declared person's own rows.
 */

/*
 * The rows a command may read by a key a row it read names: the scoped
 * loader fetches these by key. Its own list, not `namedResources`: a subject
 * also carries a group's face beside it, which no command reads that way.
 */
const fetchedByName = new Set<ResourceName>(['players', 'people', 'photos', 'venues'])

/** The seam the guard wraps: the part of the handlers' store it watches. Every other member passes through. */
export type GuardedStore = {
  rows: <Name extends ResourceName>(name: Name) => Row<Name>[]
  get: <Name extends ResourceName>(name: Name, key: string) => Row<Name> | undefined
  put: <Name extends ResourceName>(name: Name, row: Row<Name>) => void
  remove: (name: ResourceName, key: string) => void
  deletions: () => readonly unknown[]
}

/** How a read or write fell outside the declaration. */
export type OutsideKind =
  /** `get` of a row in no declared part, by a key nobody looked for. */
  | 'get'
  /** `get` missed on a key nobody looked for: the loader could not say it is absent. */
  | 'miss'
  /** `rows` of a resource no declared part holds. */
  | 'rows'
  /** A write to a scope the command does not hold. */
  | 'write'
  /** Every tombstone of the store. */
  | 'deletions'
  /** A fact the command did not declare (`resource` names it). */
  | 'fact'

export type OutsideRead = {
  command: string
  kind: OutsideKind
  resource: ResourceName | 'tombstones' | ScopeFact
  key?: string
}

export class OutsideScope extends Error {
  constructor(readonly read: OutsideRead) {
    super(
      `${read.command} read outside its declared scope: ${read.kind} ${read.resource}${read.key === undefined ? '' : ` ${read.key}`} (commandScopes in @repo/domain)`,
    )
    this.name = 'OutsideScope'
  }
}

export type GuardMode = 'observe' | 'strict'

export type ScopeGuardOptions = {
  mode: GuardMode
  /** Told once per kind, resource and key of each command, in both modes (before the throw in `strict`). */
  outside?: (read: OutsideRead) => void
}

const historyPartContent: Record<HistoryPart, readonly ResourceName[]> = {
  money: ['ledger', 'paymentClaims', 'attachments'],
  media: ['media', 'mediaNotes', 'mediaFiles'],
  record: ['sessions', 'attributeChanges', 'reviews', 'overrides', ...historyDayContent],
}

const venueContent: readonly ResourceName[] = [
  'venues',
  'venueChanges',
  'venueMedia',
  'clubs',
  'bookings',
]

/** Where a row sits: its group, day, championship, venue or person, as far as its fields and parents say. */
type Place = {
  group?: string | undefined
  session?: string | undefined
  competition?: string | undefined
  venue?: string | undefined
  club?: string | undefined
  person?: string | undefined
}

type Raw = Pick<GuardedStore, 'get' | 'rows'>

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function field(row: object, name: string): string | undefined {
  return name in row ? text((row as Record<string, unknown>)[name]) : undefined
}

/** A day or championship context (`{ kind, sessionId | competitionId }`). */
function contextPlace(raw: Raw, context: unknown): Place {
  if (typeof context !== 'object' || context === null) return {}
  const sessionId = field(context, 'sessionId')
  if (sessionId !== undefined) return placeOfRow(raw, 'sessions', sessionId)
  const competitionId = field(context, 'competitionId')
  if (competitionId !== undefined) return placeOfRow(raw, 'competitions', competitionId)
  return {}
}

/**
 * A membership by its id or its Player's: the Player that holds it, in the
 * group or gone from it (`membershipOf`, `departureOf`). The loader reads the
 * same by key and by `players.membership_id`.
 */
function membershipPlace(raw: Raw, key: string): Place {
  const player =
    raw.get('players', key) ?? raw.rows('players').find((one) => one.membershipId === key)
  return player?.groupId === undefined ? {} : { group: player.groupId, person: player.id }
}

/** The place of a row by its resource and key, through its parents; a row not there yet is placed by what its kind says alone. */
export function placeOfRow(raw: Raw, resource: ResourceName, key: string): Place {
  const row: object | undefined = raw.get(resource, key)
  if (resource === 'groups') return { group: key }
  if (resource === 'sessions' || resource === 'competitions') {
    const group = row === undefined ? undefined : field(row, 'groupId')
    return resource === 'sessions' ? { session: key, group } : { competition: key, group }
  }
  if (resource === 'venues') return { venue: key }
  if (resource === 'clubs') return { club: key }
  if (resource === 'people') return { person: key }
  if (row === undefined) return {}
  return placeOf(raw, resource, row)
}

/** The place of a row in hand. */
function placeOf(raw: Raw, resource: ResourceName, row: object): Place {
  if (resource === 'sessions') {
    return { session: field(row, 'id'), group: field(row, 'groupId') }
  }
  if (resource === 'competitions') {
    return { competition: field(row, 'id'), group: field(row, 'groupId') }
  }
  if (resource === 'players') {
    const groupId = field(row, 'groupId')
    return groupId === undefined
      ? { person: field(row, 'id') }
      : { group: groupId, person: field(row, 'personId') }
  }
  if (resource === 'matches' || resource === 'teamDrafts' || resource === 'ballots') {
    return 'context' in row ? contextPlace(raw, row.context) : {}
  }
  if (resource === 'media') {
    const place = 'context' in row ? contextPlace(raw, row.context) : {}
    return { ...place, group: field(row, 'groupId') ?? place.group }
  }
  if (resource === 'mediaNotes') {
    const mediaId = field(row, 'mediaId')
    return mediaId === undefined ? {} : placeOfRow(raw, 'media', mediaId)
  }
  if (resource === 'matchEvents') {
    const matchId = field(row, 'matchId')
    return matchId === undefined ? {} : placeOfRow(raw, 'matches', matchId)
  }
  if (resource === 'mediaFiles') {
    return 'owner' in row && typeof row.owner === 'object' && row.owner !== null
      ? { group: field(row.owner, 'groupId'), venue: field(row.owner, 'venueId') }
      : {}
  }
  /* An application row stands where its call does (C30.12). */
  if (resource === 'callApplications') {
    const callId = field(row, 'callId')
    return callId === undefined ? {} : placeOfRow(raw, 'openCalls', callId)
  }
  if (resource === 'openCalls') {
    const sessionId = field(row, 'sessionId')
    const competitionId = field(row, 'competitionId')
    const inner =
      sessionId !== undefined
        ? placeOfRow(raw, 'sessions', sessionId)
        : competitionId !== undefined
          ? placeOfRow(raw, 'competitions', competitionId)
          : {}
    return { ...inner, group: field(row, 'groupId') ?? inner.group }
  }
  if (resource === 'availabilities') {
    /* Named `personId` from shape 18, `playerId` before (C30.15). */
    return { person: field(row, 'personId') ?? field(row, 'playerId') }
  }
  if (resource === 'photos') {
    return { person: field(row, 'personId') ?? field(row, 'playerId') }
  }
  const sessionId = field(row, 'sessionId')
  if (sessionId !== undefined) {
    const inner = placeOfRow(raw, 'sessions', sessionId)
    return { ...inner, group: field(row, 'groupId') ?? inner.group }
  }
  const competitionId = field(row, 'competitionId')
  if (competitionId !== undefined) {
    const inner = placeOfRow(raw, 'competitions', competitionId)
    return { ...inner, group: field(row, 'groupId') ?? inner.group }
  }
  return {
    group: field(row, 'groupId'),
    venue: field(row, 'venueId'),
  }
}

/** What a declaration resolves to on this store. */
type Reach = {
  /** `core:` and every subject key of what is read. */
  subjects: Set<SubjectKey>
  /** Groups by the history parts read; `whole` reads them all. */
  history: Map<string, Set<HistoryPart>>
  whole: Set<string>
  /** Groups the command may write in (every group it reads a part of). */
  groups: Set<string>
  /** Championships read whole (their own scope when no group hosts them). */
  competitions: Set<string>
  venues: Set<string>
  clubs: Set<string>
  /** The actor and the people declared: their own rows. */
  persons: Set<string>
  /** Resources some declared part holds. */
  resources: Set<ResourceName>
}

function emptyReach(): Reach {
  return {
    subjects: new Set(),
    history: new Map(),
    whole: new Set(),
    groups: new Set(),
    competitions: new Set(),
    venues: new Set(),
    clubs: new Set(),
    persons: new Set(),
    resources: new Set(),
  }
}

function addAll(into: Set<ResourceName>, names: readonly ResourceName[]): void {
  for (const name of names) into.add(name)
}

function refPlace(raw: Raw, ref: ScopeRef): Place {
  if ('group' in ref) return { group: ref.group }
  if ('membership' in ref) return membershipPlace(raw, ref.membership)
  return placeOfRow(raw, ref.row, ref.id)
}

/** Resolve a declaration on this store (the scoped loader does the same in SQL). */
export function reachOf(raw: Raw, ask: ScopeAsk, selves: ReadonlySet<string>): Reach {
  const reach = emptyReach()
  for (const self of selves) reach.persons.add(self)
  for (const named of ask.people ?? []) {
    const person = typeof named === 'string' ? named : refPlace(raw, named).person
    if (person === undefined) continue
    reach.persons.add(person)
    const player = raw.get('players', person)
    if (player?.personId !== undefined) reach.persons.add(player.personId)
  }
  addAll(reach.resources, subjectContent.me)
  function addGroup(group: string | undefined): void {
    if (group === undefined) return
    reach.groups.add(group)
    reach.subjects.add(subjectKey('core', group))
  }
  if ((ask.core ?? []).length > 0) addAll(reach.resources, subjectContent.core)
  for (const ref of ask.core ?? []) addGroup(refPlace(raw, ref).group)
  if ((ask.game ?? []).length > 0) {
    addAll(reach.resources, subjectContent.day)
    addAll(reach.resources, subjectContent.cup)
  }
  for (const ref of ask.game ?? []) {
    const place = refPlace(raw, ref)
    if (place.session !== undefined) reach.subjects.add(subjectKey('day', place.session))
    if (place.competition !== undefined) {
      reach.subjects.add(subjectKey('cup', place.competition))
      reach.competitions.add(place.competition)
    }
    if (place.group !== undefined) reach.groups.add(place.group)
  }
  for (const { of, parts } of ask.history ?? []) {
    const group = refPlace(raw, of).group
    if (group === undefined) continue
    reach.groups.add(group)
    const held = reach.history.get(group) ?? new Set<HistoryPart>()
    for (const part of parts) {
      held.add(part)
      addAll(reach.resources, historyPartContent[part])
    }
    reach.history.set(group, held)
  }
  for (const ref of ask.whole ?? []) {
    const group = refPlace(raw, ref).group
    if (group === undefined) continue
    addGroup(group)
    reach.whole.add(group)
    addAll(reach.resources, subjectContent.core)
    addAll(reach.resources, subjectContent.day)
    addAll(reach.resources, subjectContent.cup)
    addAll(reach.resources, subjectContent.history)
  }
  if ((ask.venues ?? []).length > 0) addAll(reach.resources, venueContent)
  for (const ref of ask.venues ?? []) {
    const place = refPlace(raw, ref)
    if (place.venue !== undefined) reach.venues.add(place.venue)
    if (place.club !== undefined) reach.clubs.add(place.club)
  }
  /* A venue claimed by a club reaches the club; a club reaches the venues it runs. */
  for (const venue of reach.venues) {
    const claim = raw.get('venues', venue)?.claim
    if (claim?.kind === 'claimed') reach.clubs.add(claim.clubId)
  }
  if (reach.clubs.size > 0) {
    for (const venue of raw.rows('venues')) {
      if (venue.claim.kind === 'claimed' && reach.clubs.has(venue.claim.clubId)) {
        reach.venues.add(venue.id)
      }
    }
  }
  return reach
}

function lookupOn(raw: Raw): SubjectLookup {
  let byPerson: Map<string, Row<'players'>[]> | undefined
  return {
    get: raw.get,
    playersOfPerson(personId) {
      if (byPerson === undefined) {
        byPerson = new Map()
        for (const player of raw.rows('players')) {
          if (player.personId === undefined) continue
          const list = byPerson.get(player.personId) ?? []
          list.push(player)
          byPerson.set(player.personId, list)
        }
      }
      return byPerson.get(personId) ?? []
    },
    applicationsOfCall: (callId) =>
      raw.rows('callApplications').filter((row) => row.callId === callId),
  }
}

/** Whether a row sits in the declared reach. */
function isInside(
  raw: Raw,
  lookup: SubjectLookup,
  reach: Reach,
  resource: ResourceName,
  row: Row<ResourceName>,
): boolean {
  const placement: SubjectPlacement = placementOf(resource, row as never, lookup)
  for (const key of [...placement.in, ...placement.named]) {
    if (reach.subjects.has(key)) return true
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
    if (kind === 'me' && reach.persons.has(id)) return true
    if (kind === 'history' && (reach.whole.has(id) || historyHolds(reach, id, resource))) {
      return true
    }
  }
  if (reach.whole.size > 0 || reach.history.size > 0) {
    const place = placeOf(raw, resource, row)
    if (place.group !== undefined && reach.whole.has(place.group)) return true
    /* A finished day's rows are the record's. */
    if (
      place.session !== undefined &&
      place.group !== undefined &&
      historyHolds(reach, place.group, resource) &&
      (historyDayContent as readonly ResourceName[]).includes(resource)
    ) {
      const session = raw.get('sessions', place.session)
      if (session !== undefined && !sessionIsOpen(session)) return true
    }
  }
  if (venueContent.includes(resource)) {
    const place = placeOf(raw, resource, row)
    if (resource === 'venues' && reach.venues.has(field(row, 'id') ?? '')) return true
    if (resource === 'clubs' && reach.clubs.has(field(row, 'id') ?? '')) return true
    if (place.venue !== undefined && reach.venues.has(place.venue)) return true
  }
  return false
}

function historyHolds(reach: Reach, group: string, resource: ResourceName): boolean {
  const parts = reach.history.get(group)
  if (parts === undefined) return false
  for (const part of parts) if (historyPartContent[part].includes(resource)) return true
  return false
}

/** Whether a command may write this row: its group, championship, venue or person is one it holds. */
function mayWrite(raw: Raw, reach: Reach, resource: ResourceName, row: object): boolean {
  const place = placeOf(raw, resource, row)
  const key = rowKey(resource, row as Row<ResourceName>)
  if (resource === 'groups') return reach.groups.has(key)
  if (resource === 'venues') return reach.venues.has(key)
  if (resource === 'clubs') return reach.clubs.has(key)
  if (resource === 'people') return reach.persons.has(key)
  if (place.group !== undefined) return reach.groups.has(place.group)
  if (place.competition !== undefined) return reach.competitions.has(place.competition)
  if (place.venue !== undefined) return reach.venues.has(place.venue)
  if (place.person !== undefined) return reach.persons.has(place.person)
  return false
}

/**
 * A watched store, and how a probe's answer is let in as read by key: only
 * read, unless the probe hands back rows the command changes (`write`), or
 * championships the command reads whole and never writes (`whole`: a
 * series' last season, whose final tables start the next one).
 */
export type Guarded<Store> = {
  store: Store
  admit: (
    resource: ResourceName,
    rows: readonly { id: string }[],
    use: 'read' | 'write' | 'whole',
  ) => void
  /** Tells the guard a fact was asked: one the declaration does not name is outside. */
  asked: (fact: ScopeFact) => void
}

/**
 * The store a command's handler runs on: `store` itself, watched. `input`
 * is the parsed input (every string in it is a key the loader looks up),
 * `selves` the actor's Person and Players.
 */
export function guardStore<Store extends GuardedStore>(
  store: Store,
  command: string,
  ask: ScopeAsk,
  input: unknown,
  selves: ReadonlySet<string>,
  options: ScopeGuardOptions,
): Guarded<Store> {
  const raw: Raw = {
    get: (name, key) => store.get(name, key),
    rows: (name) => store.rows(name),
  }
  const reach = reachOf(raw, ask, selves)
  const lookup = lookupOn(raw)
  const looked = new Set<string>()
  idsNamedBy(input, looked)
  /* Named rows travel with the rows that name them (`idsNamedBy`), for the named resources only. */
  const named = new Set<string>()
  /* Rows a probe answered with: read by key, and the command may write them (`releaseCourts`). */
  const admitted = new Set<string>()
  const writable = new Set<string>()
  const told = new Set<string>()

  function outside(read: OutsideRead): void {
    const said = `${read.kind}\u0000${read.resource}\u0000${read.key ?? ''}`
    if (!told.has(said)) {
      told.add(said)
      options.outside?.(read)
    }
    if (options.mode === 'strict') throw new OutsideScope(read)
  }

  /* The input's keys, the actor's and declared people's own keys, and named rows that a row read names. */
  function byKey(name: ResourceName, key: string): boolean {
    return (
      looked.has(key) ||
      admitted.has(`${name}\u0000${key}`) ||
      reach.persons.has(key) ||
      (fetchedByName.has(name) && named.has(key))
    )
  }

  function saw(row: unknown): void {
    idsNamedBy(row, named)
  }

  const watched: GuardedStore = {
    get(name, key) {
      const row = store.get(name, key)
      if (!byKey(name, key)) {
        if (row === undefined) outside({ command, kind: 'miss', resource: name, key })
        /*
         * A row outside, found by a key a scan gave: told in `strict` only,
         * whose scans answer only what is inside. Observing answers scans
         * whole and checks them by resource, so it cannot tell such a key
         * from one the handler should not have had.
         */
        else if (options.mode === 'strict' && !isInside(raw, lookup, reach, name, row)) {
          outside({ command, kind: 'get', resource: name, key })
        }
      }
      if (row !== undefined) saw(row)
      return row
    },
    rows(name) {
      const all = store.rows(name)
      if (!reach.resources.has(name)) {
        outside({ command, kind: 'rows', resource: name })
        return all
      }
      if (options.mode === 'observe') return all
      const inside = all.filter((row) => isInside(raw, lookup, reach, name, row))
      for (const row of inside) saw(row)
      return inside
    },
    put(name, row) {
      if (!writable.has(`${name}\u0000${rowKey(name, row)}`) && !mayWrite(raw, reach, name, row)) {
        outside({ command, kind: 'write', resource: name, key: rowKey(name, row) })
      }
      store.put(name, row)
    },
    remove(name, key) {
      const row = store.get(name, key)
      if (row !== undefined && !mayWrite(raw, reach, name, row)) {
        outside({ command, kind: 'write', resource: name, key })
      }
      store.remove(name, key)
    },
    deletions() {
      outside({ command, kind: 'deletions', resource: 'tombstones' })
      return store.deletions()
    },
  }
  const watchedStore = new Proxy(store, {
    get(target, property, receiver) {
      if (typeof property === 'string' && property in watched) {
        return watched[property as keyof GuardedStore]
      }
      return Reflect.get(target, property, receiver) as unknown
    },
  })
  return {
    store: watchedStore,
    admit(resource, rows, use) {
      for (const row of rows) {
        admitted.add(`${resource}\u0000${row.id}`)
        if (use === 'write') writable.add(`${resource}\u0000${row.id}`)
        if (use === 'whole' && resource === 'competitions') {
          reach.subjects.add(subjectKey('cup', row.id))
        }
        saw(row)
      }
    },
    asked(fact) {
      if (!(ask.facts ?? []).includes(fact)) outside({ command, kind: 'fact', resource: fact })
    },
  }
}
