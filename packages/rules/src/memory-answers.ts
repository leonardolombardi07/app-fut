import { resourceNames, rowKey, type ResourceName, type Row } from '@repo/domain'
import { placeOfRow } from './scope-guard'
import { type Db, type Deletion } from './db'
import { memoryFacts } from './memory-facts'
import { memoryProbes } from './memory-probes'
import {
  deletionKinds,
  type Answer,
  type FactAnswer,
  type FactAsk,
  type Found,
  type ProbeAnswer,
  type ProbeAsk,
  type Question,
} from './scoped-run'

/*
 * The scoped runner's questions answered from a whole store in memory: what
 * the money and trust suite drives the scoped runner with, so every command
 * it sends runs through both runners (C22.8 part 2, step 5). The API answers
 * the same questions in SQL. The probes and facts here are `memoryProbes`
 * and `memoryFacts` over the WHOLE store, where they are right; the runner
 * never computes them over its copy.
 *
 * An extent is answered by where each row sits (the guard's `placeOfRow`),
 * which matches the API's stored scopes or holds more: a copy that holds
 * more is cut by the guard, one that holds less would be wrong.
 */

function found(resource: ResourceName, row: Row<ResourceName>): Found {
  return { resource, row }
}

/** Every row of every resource whose key `keep` keeps. */
function every(db: Db, keep: (resource: ResourceName, key: string) => boolean): Found[] {
  const rows: Found[] = []
  for (const resource of resourceNames) {
    const all: readonly Row<ResourceName>[] = db.rows(resource)
    for (const row of all) {
      if (keep(resource, rowKey(resource, row))) rows.push(found(resource, row))
    }
  }
  return rows
}

/** The resource each kind of tombstone marks. */
const deletedResource = {
  session: 'sessions',
  competition: 'competitions',
  group: 'groups',
  venue: 'venues',
  teamDraft: 'teamDrafts',
} as const

/** Rows read whole with the tombstones on them, as a load of their scope returns them. */
function withTombstones(db: Db, rows: Found[]): Answer {
  const deletions: Deletion[] = []
  for (const kind of deletionKinds) {
    for (const one of rows) {
      if (one.resource !== deletedResource[kind]) continue
      const id: unknown = 'id' in one.row ? one.row.id : undefined
      if (typeof id !== 'string') continue
      const deletion = db.deletion(kind, id)
      if (deletion !== undefined) deletions.push(deletion)
    }
  }
  return { kind: 'rows', rows, deletions }
}

function placed(db: Db, resource: ResourceName, key: string) {
  return placeOfRow(db, resource, key)
}

function extent(db: Db, scope: string): Found[] {
  const kind = scope.slice(0, 2)
  const id = scope.slice(2)
  switch (kind) {
    case 'g:':
      return every(
        db,
        (resource, key) =>
          (resource === 'groups' && key === id) || placed(db, resource, key).group === id,
      )
    case 'k:':
      return every(db, (resource, key) => {
        const place = placed(db, resource, key)
        return place.competition === id && place.group === undefined
      })
    case 'v:':
      return every(db, (resource, key) => {
        if (resource === 'venues') return key === id
        return placed(db, resource, key).venue === id
      })
    case 'c:':
      return every(db, (resource, key) => {
        if (resource === 'clubs') return key === id
        if (resource === 'venues') {
          const claim = db.get('venues', key)?.claim
          return claim?.kind === 'claimed' && claim.clubId === id
        }
        return placed(db, resource, key).club === id
      })
    default:
      throw new Error(`Not a scope the scoped runner loads: ${scope}`)
  }
}

function person(db: Db, id: string): Found[] {
  const players = db.rows('players').filter((player) => player.id === id || player.personId === id)
  const selves = new Set<string>([id, ...players.map((player) => player.id)])
  /* Held aside while their erasure waits: still read with them, never acting as them (C27.14). */
  const held = new Set<string>(
    db
      .rows('players')
      .filter((player) => player.erasureHold === id)
      .map((player) => player.id),
  )
  return every(db, (resource, key) => {
    if (resource === 'players') return selves.has(key) || held.has(key)
    if (resource === 'people') return selves.has(key)
    if (resource === 'groupInvitations') {
      const invited = db.get('groupInvitations', key)?.playerId
      return invited !== undefined && selves.has(invited)
    }
    const place = placed(db, resource, key)
    return place.group === undefined && place.person !== undefined && selves.has(place.person)
  })
}

function keys(db: Db, asked: readonly string[]): Answer {
  const rows: Found[] = []
  const deletions: Deletion[] = []
  for (const key of asked) {
    for (const resource of resourceNames) {
      const row: Row<ResourceName> | undefined = db.get(resource, key)
      if (row !== undefined) rows.push(found(resource, row))
    }
    for (const kind of deletionKinds) {
      const deletion = db.deletion(kind, key)
      if (deletion !== undefined) deletions.push(deletion)
    }
  }
  return { kind: 'rows', rows, deletions }
}

function probe(db: Db, ask: ProbeAsk): ProbeAnswer {
  const probes = memoryProbes(db)
  switch (ask.name) {
    case 'addressUsers':
      return { name: ask.name, value: probes.addressUsers(ask.address) }
    case 'codeHolders':
      return { name: ask.name, value: probes.codeHolders(ask.code) }
    case 'venueInUse':
      return { name: ask.name, value: probes.venueInUse(ask.venueId) }
    case 'courtInUse':
      return { name: ask.name, value: probes.courtInUse(ask.courtId) }
    case 'bookingsFor':
      return { name: ask.name, value: probes.bookingsFor(ask.target) }
    case 'seriesCups':
      return { name: ask.name, value: probes.seriesCups(ask.seriesId) }
    case 'venueReach':
      return { name: ask.name, value: probes.venueReach(ask.actor) }
  }
}

function fact(db: Db, ask: FactAsk): FactAnswer {
  const facts = memoryFacts(db)
  switch (ask.name) {
    case 'trustProfile':
      return { name: ask.name, value: facts.trustProfile(ask.groupId, ask.player) }
    case 'attendees':
      return { name: ask.name, value: [...facts.attendees(ask.groupId)] }
    case 'networkCard':
      return { name: ask.name, value: facts.networkCard(ask.id, ask.at) }
  }
}

/** Answers to the scoped runner's questions, from the whole store `db`. */
export function memoryAnswers(db: Db): (questions: readonly Question[]) => Answer[] {
  return (questions) =>
    questions.map((question): Answer => {
      switch (question.kind) {
        case 'keys':
          return keys(db, question.keys)
        case 'processed':
          return { kind: 'processed', done: db.wasProcessed(question.commandId) }
        case 'person':
          return withTombstones(db, person(db, question.id))
        case 'memberships': {
          const ids = new Set(question.ids)
          const rows = db
            .rows('players')
            .filter((player) => player.membershipId !== undefined && ids.has(player.membershipId))
            .map((player) => found('players', player))
          return { kind: 'rows', rows, deletions: [] }
        }
        case 'extent':
          return withTombstones(db, extent(db, question.scope))
        case 'probe':
          return { kind: 'probe', answer: probe(db, question.ask) }
        case 'fact':
          return { kind: 'fact', answer: fact(db, question.ask) }
      }
    })
}
