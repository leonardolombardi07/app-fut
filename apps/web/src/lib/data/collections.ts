import {
  Attendance,
  Competition,
  Group,
  Invite,
  LedgerEntry,
  Match,
  MatchEvent,
  Membership,
  OpenCall,
  PeerRating,
  Player,
  Poll,
  Session,
  SessionTeam,
  Venue,
  Vouch,
} from '@repo/domain'
import { createSeed } from '@repo/mocks'
import { createCollection, localStorageCollectionOptions } from '@tanstack/react-db'

/*
 * Skeleton-phase storage: one browser-storage collection per entity, seeded from
 * @repo/mocks. In the depth phase these become API-backed collections with the
 * same names and row types, so readers and commands do not change.
 *
 * Collections touch `localStorage`, so they are created lazily, in the browser
 * only. Routes that use them are client-rendered (`ssr: false`).
 */

/** Bump when a schema changes shape, so stale browser data is dropped, not parsed. */
const storageVersion = 'v2'
const storagePrefix = `mock:${storageVersion}:`
const seededKey = `${storagePrefix}seeded`

/*
 * Written out one by one on purpose: a generic helper loses the row types that
 * the query builder infers from each schema.
 */
function createAll() {
  return {
    players: createCollection(
      localStorageCollectionOptions({
        id: 'players',
        storageKey: `${storagePrefix}players`,
        schema: Player,
        getKey: (row) => row.id,
      }),
    ),
    venues: createCollection(
      localStorageCollectionOptions({
        id: 'venues',
        storageKey: `${storagePrefix}venues`,
        schema: Venue,
        getKey: (row) => row.id,
      }),
    ),
    groups: createCollection(
      localStorageCollectionOptions({
        id: 'groups',
        storageKey: `${storagePrefix}groups`,
        schema: Group,
        getKey: (row) => row.id,
      }),
    ),
    memberships: createCollection(
      localStorageCollectionOptions({
        id: 'memberships',
        storageKey: `${storagePrefix}memberships`,
        schema: Membership,
        getKey: (row) => row.id,
      }),
    ),
    invites: createCollection(
      localStorageCollectionOptions({
        id: 'invites',
        storageKey: `${storagePrefix}invites`,
        schema: Invite,
        getKey: (row) => row.id,
      }),
    ),
    sessions: createCollection(
      localStorageCollectionOptions({
        id: 'sessions',
        storageKey: `${storagePrefix}sessions`,
        schema: Session,
        getKey: (row) => row.id,
      }),
    ),
    attendances: createCollection(
      localStorageCollectionOptions({
        id: 'attendances',
        storageKey: `${storagePrefix}attendances`,
        schema: Attendance,
        getKey: (row) => row.id,
      }),
    ),
    teams: createCollection(
      localStorageCollectionOptions({
        id: 'teams',
        storageKey: `${storagePrefix}teams`,
        schema: SessionTeam,
        getKey: (row) => row.id,
      }),
    ),
    matches: createCollection(
      localStorageCollectionOptions({
        id: 'matches',
        storageKey: `${storagePrefix}matches`,
        schema: Match,
        getKey: (row) => row.id,
      }),
    ),
    matchEvents: createCollection(
      localStorageCollectionOptions({
        id: 'matchEvents',
        storageKey: `${storagePrefix}matchEvents`,
        schema: MatchEvent,
        getKey: (row) => row.id,
      }),
    ),
    ledger: createCollection(
      localStorageCollectionOptions({
        id: 'ledger',
        storageKey: `${storagePrefix}ledger`,
        schema: LedgerEntry,
        getKey: (row) => row.id,
      }),
    ),
    competitions: createCollection(
      localStorageCollectionOptions({
        id: 'competitions',
        storageKey: `${storagePrefix}competitions`,
        schema: Competition,
        getKey: (row) => row.id,
      }),
    ),
    polls: createCollection(
      localStorageCollectionOptions({
        id: 'polls',
        storageKey: `${storagePrefix}polls`,
        schema: Poll,
        getKey: (row) => row.id,
      }),
    ),
    vouches: createCollection(
      localStorageCollectionOptions({
        id: 'vouches',
        storageKey: `${storagePrefix}vouches`,
        schema: Vouch,
        getKey: (row) => row.id,
      }),
    ),
    openCalls: createCollection(
      localStorageCollectionOptions({
        id: 'openCalls',
        storageKey: `${storagePrefix}openCalls`,
        schema: OpenCall,
        getKey: (row) => row.id,
      }),
    ),
    peerRatings: createCollection(
      localStorageCollectionOptions({
        id: 'peerRatings',
        storageKey: `${storagePrefix}peerRatings`,
        schema: PeerRating,
        getKey: (row) => `${row.groupId}:${row.raterId}:${row.playerId}`,
      }),
    ),
  }
}

export type Collections = ReturnType<typeof createAll>

/*
 * Vite hot reload re-evaluates this module. Keeping the instances across reloads
 * avoids two collections sharing one id while a screen is mounted.
 */
type HotData = { collections?: Collections }
const hotData = import.meta.hot?.data as HotData | undefined

let cached: Collections | undefined = hotData?.collections

/** The collections, created and seeded on first use. Browser only. */
export function collections(): Collections {
  if (cached) return cached
  if (typeof window === 'undefined') {
    throw new Error('Collections are browser-only: render this route with `ssr: false`.')
  }
  const all = createAll()
  if (window.localStorage.getItem(seededKey) === null) {
    const seed = createSeed(new Date())
    all.players.insert(seed.players)
    all.venues.insert(seed.venues)
    all.groups.insert(seed.groups)
    all.memberships.insert(seed.memberships)
    all.invites.insert(seed.invites)
    all.sessions.insert(seed.sessions)
    all.attendances.insert(seed.attendances)
    all.teams.insert(seed.teams)
    all.matches.insert(seed.matches)
    all.matchEvents.insert(seed.matchEvents)
    all.ledger.insert(seed.ledger)
    all.competitions.insert(seed.competitions)
    all.polls.insert(seed.polls)
    all.vouches.insert(seed.vouches)
    all.openCalls.insert(seed.openCalls)
    all.peerRatings.insert(seed.peerRatings)
    window.localStorage.setItem(seededKey, new Date().toISOString())
  }
  cached = all
  if (hotData) hotData.collections = all
  return all
}

/** Drop all mock data; the next load reseeds. Used by the dev screen. */
export function resetMockData(): void {
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith('mock:')) window.localStorage.removeItem(key)
  }
  window.location.reload()
}
