import { peerRatingKey, type ResourceName } from '@repo/domain'
import { queryCollectionOptions } from '@tanstack/query-db-collection'
import { createCollection } from '@tanstack/react-db'
import { QueryClient } from '@tanstack/react-query'
import { api, ensureBackend } from './backend'

/*
 * One API-backed collection per resource. Each loads its rows through the typed
 * client and keeps them in memory; screens read them with live queries. Writes
 * go through the commands, which refresh the collections they touch.
 *
 * Browser only: created lazily on first use, by routes rendered with `ssr: false`.
 */

const queryClient = new QueryClient({
  defaultOptions: {
    /* Rows change only through our own commands, which refetch what they touch. */
    queries: { staleTime: Infinity, retry: 1, refetchOnWindowFocus: false },
  },
})

async function load<Name extends ResourceName>(resource: Name) {
  await ensureBackend()
  return api.list(resource)
}

/*
 * Written out one by one on purpose: a generic helper loses the row types that
 * the query builder infers for each collection.
 */
function createAll() {
  return {
    players: createCollection(
      queryCollectionOptions({
        id: 'players',
        queryKey: ['players'],
        queryFn: () => load('players'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    venues: createCollection(
      queryCollectionOptions({
        id: 'venues',
        queryKey: ['venues'],
        queryFn: () => load('venues'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    groups: createCollection(
      queryCollectionOptions({
        id: 'groups',
        queryKey: ['groups'],
        queryFn: () => load('groups'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    memberships: createCollection(
      queryCollectionOptions({
        id: 'memberships',
        queryKey: ['memberships'],
        queryFn: () => load('memberships'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    invites: createCollection(
      queryCollectionOptions({
        id: 'invites',
        queryKey: ['invites'],
        queryFn: () => load('invites'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    sessions: createCollection(
      queryCollectionOptions({
        id: 'sessions',
        queryKey: ['sessions'],
        queryFn: () => load('sessions'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    attendances: createCollection(
      queryCollectionOptions({
        id: 'attendances',
        queryKey: ['attendances'],
        queryFn: () => load('attendances'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    teams: createCollection(
      queryCollectionOptions({
        id: 'teams',
        queryKey: ['teams'],
        queryFn: () => load('teams'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    matches: createCollection(
      queryCollectionOptions({
        id: 'matches',
        queryKey: ['matches'],
        queryFn: () => load('matches'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    matchEvents: createCollection(
      queryCollectionOptions({
        id: 'matchEvents',
        queryKey: ['matchEvents'],
        queryFn: () => load('matchEvents'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    ledger: createCollection(
      queryCollectionOptions({
        id: 'ledger',
        queryKey: ['ledger'],
        queryFn: () => load('ledger'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    competitions: createCollection(
      queryCollectionOptions({
        id: 'competitions',
        queryKey: ['competitions'],
        queryFn: () => load('competitions'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    polls: createCollection(
      queryCollectionOptions({
        id: 'polls',
        queryKey: ['polls'],
        queryFn: () => load('polls'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    vouches: createCollection(
      queryCollectionOptions({
        id: 'vouches',
        queryKey: ['vouches'],
        queryFn: () => load('vouches'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    openCalls: createCollection(
      queryCollectionOptions({
        id: 'openCalls',
        queryKey: ['openCalls'],
        queryFn: () => load('openCalls'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
    peerRatings: createCollection(
      queryCollectionOptions({
        id: 'peerRatings',
        queryKey: ['peerRatings'],
        queryFn: () => load('peerRatings'),
        queryClient,
        getKey: (row) => peerRatingKey(row),
      }),
    ),
    overrides: createCollection(
      queryCollectionOptions({
        id: 'overrides',
        queryKey: ['overrides'],
        queryFn: () => load('overrides'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
  } satisfies Record<ResourceName, unknown>
}

export type Collections = ReturnType<typeof createAll>

/*
 * Vite hot reload re-evaluates this module. Keeping the instances across reloads
 * avoids two collections sharing one id while a screen is mounted.
 */
type HotData = { collections?: Collections }
const hotData = import.meta.hot?.data as HotData | undefined

let cached: Collections | undefined = hotData?.collections

/** The collections, created on first use. Browser only. */
export function collections(): Collections {
  if (cached) return cached
  if (typeof window === 'undefined') {
    throw new Error('Collections are browser-only: render this route with `ssr: false`.')
  }
  const all = createAll()
  cached = all
  if (hotData) hotData.collections = all
  return all
}

/** Reload the given resources from the API, e.g. after a command changed them. */
export async function refresh(names: readonly ResourceName[]): Promise<void> {
  const all = collections()
  await Promise.all(names.map((name) => all[name].utils.refetch()))
}

/** Resolves when every collection has its first rows. */
export async function preloadAll(): Promise<void> {
  await Promise.all(Object.values(collections()).map((collection) => collection.preload()))
}
