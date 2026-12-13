import {
  membershipOfPlayer,
  noticesSeenKey,
  tieKey,
  type Membership,
  type ResourceName,
} from '@repo/domain'
import { queryCollectionOptions } from '@tanstack/query-db-collection'
import { createCollection } from '@tanstack/react-db'
import { QueryClient } from '@tanstack/react-query'
import { api, ensureBackend } from './backend'
import { askAgain, retryOnce } from './named-queries'
import { readSettled } from './write-queue'

/* Browser only: created lazily on first use, by routes rendered with `ssr: false`. */

const queryClient = new QueryClient({
  defaultOptions: {
    /* Never read again by age or focus: only through `refresh` or a retry. */
    queries: { staleTime: Infinity, retry: retryOnce, refetchOnWindowFocus: false },
  },
})

/**
 * What the app reads: the API's resources, and the memberships, derived on
 * this side from the Players (Person and Player, P3), which the API no
 * longer has.
 */
export type CollectionName = ResourceName | 'memberships'

async function load<Name extends ResourceName>(resource: Name) {
  await ensureBackend()
  return readSettled(resource, () => api.list(resource))
}

/**
 * Rows arrive whole from the API. Merged into the old one, a field the server
 * removed (a postponed game's time) would stay on screen.
 */
function whole<Options extends { sync: object }>(options: Options): Options {
  return { ...options, sync: { ...options.sync, rowUpdateMode: 'full' as const } }
}

/**
 * Written out one by one on purpose: a generic helper loses the row types that
 * the query builder infers for each collection.
 */
function createPlayers() {
  return createCollection(
    whole(
      queryCollectionOptions({
        id: 'players',
        queryKey: ['players'],
        queryFn: () => load('players'),
        queryClient,
        getKey: (row) => row.id,
      }),
    ),
  )
}

/** The Players' memberships, once the Players have arrived: what they show now, optimistic writes included. */
async function membershipsFrom(players: ReturnType<typeof createPlayers>): Promise<Membership[]> {
  await players.preload()
  return players.toArray.flatMap((player) => membershipOfPlayer(player) ?? [])
}

function createAll() {
  const players = createPlayers()
  return {
    players,
    /* Persons (docs/design/person-player.md): no screen reads them before P3. */
    people: createCollection(
      whole(
        queryCollectionOptions({
          id: 'people',
          queryKey: ['people'],
          queryFn: () => load('people'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    venues: createCollection(
      whole(
        queryCollectionOptions({
          id: 'venues',
          queryKey: ['venues'],
          queryFn: () => load('venues'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    venueChanges: createCollection(
      whole(
        queryCollectionOptions({
          id: 'venueChanges',
          queryKey: ['venueChanges'],
          queryFn: () => load('venueChanges'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    clubs: createCollection(
      whole(
        queryCollectionOptions({
          id: 'clubs',
          queryKey: ['clubs'],
          queryFn: () => load('clubs'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    bookings: createCollection(
      whole(
        queryCollectionOptions({
          id: 'bookings',
          queryKey: ['bookings'],
          queryFn: () => load('bookings'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    venueMedia: createCollection(
      whole(
        queryCollectionOptions({
          id: 'venueMedia',
          queryKey: ['venueMedia'],
          queryFn: () => load('venueMedia'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    groups: createCollection(
      whole(
        queryCollectionOptions({
          id: 'groups',
          queryKey: ['groups'],
          queryFn: () => load('groups'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    /*
     * Derived, never loaded (Person and Player, P3): a member Player is where a
     * membership lives, so these are the loaded Players seen as memberships
     * (`membershipOfPlayer`), read again whenever the Players change
     * (`createAll`). The API's `memberships` list is no longer asked for.
     */
    memberships: createCollection(
      whole(
        queryCollectionOptions({
          id: 'memberships',
          queryKey: ['memberships'],
          queryFn: () => membershipsFrom(players),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    attributeChanges: createCollection(
      whole(
        queryCollectionOptions({
          id: 'attributeChanges',
          queryKey: ['attributeChanges'],
          queryFn: () => load('attributeChanges'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    invites: createCollection(
      whole(
        queryCollectionOptions({
          id: 'invites',
          queryKey: ['invites'],
          queryFn: () => load('invites'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    sessions: createCollection(
      whole(
        queryCollectionOptions({
          id: 'sessions',
          queryKey: ['sessions'],
          queryFn: () => load('sessions'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    attendances: createCollection(
      whole(
        queryCollectionOptions({
          id: 'attendances',
          queryKey: ['attendances'],
          queryFn: () => load('attendances'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    teams: createCollection(
      whole(
        queryCollectionOptions({
          id: 'teams',
          queryKey: ['teams'],
          queryFn: () => load('teams'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    nextMatches: createCollection(
      whole(
        queryCollectionOptions({
          id: 'nextMatches',
          queryKey: ['nextMatches'],
          queryFn: () => load('nextMatches'),
          queryClient,
          /* At most one per session. */
          getKey: (row) => row.sessionId,
        }),
      ),
    ),
    teamDrafts: createCollection(
      whole(
        queryCollectionOptions({
          id: 'teamDrafts',
          queryKey: ['teamDrafts'],
          queryFn: () => load('teamDrafts'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    tallies: createCollection(
      whole(
        queryCollectionOptions({
          id: 'tallies',
          queryKey: ['tallies'],
          queryFn: () => load('tallies'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    ties: createCollection(
      whole(
        queryCollectionOptions({
          id: 'ties',
          queryKey: ['ties'],
          queryFn: () => load('ties'),
          queryClient,
          getKey: (row) => tieKey(row),
        }),
      ),
    ),
    matches: createCollection(
      whole(
        queryCollectionOptions({
          id: 'matches',
          queryKey: ['matches'],
          queryFn: () => load('matches'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    matchEvents: createCollection(
      whole(
        queryCollectionOptions({
          id: 'matchEvents',
          queryKey: ['matchEvents'],
          queryFn: () => load('matchEvents'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    ledger: createCollection(
      whole(
        queryCollectionOptions({
          id: 'ledger',
          queryKey: ['ledger'],
          queryFn: () => load('ledger'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    paymentClaims: createCollection(
      whole(
        queryCollectionOptions({
          id: 'paymentClaims',
          queryKey: ['paymentClaims'],
          queryFn: () => load('paymentClaims'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    pools: createCollection(
      whole(
        queryCollectionOptions({
          id: 'pools',
          queryKey: ['pools'],
          queryFn: () => load('pools'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    attachments: createCollection(
      whole(
        queryCollectionOptions({
          id: 'attachments',
          queryKey: ['attachments'],
          queryFn: () => load('attachments'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    photos: createCollection(
      whole(
        queryCollectionOptions({
          id: 'photos',
          queryKey: ['photos'],
          queryFn: () => load('photos'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    mediaFiles: createCollection(
      whole(
        queryCollectionOptions({
          id: 'mediaFiles',
          queryKey: ['mediaFiles'],
          queryFn: () => load('mediaFiles'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    media: createCollection(
      whole(
        queryCollectionOptions({
          id: 'media',
          queryKey: ['media'],
          queryFn: () => load('media'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    mediaNotes: createCollection(
      whole(
        queryCollectionOptions({
          id: 'mediaNotes',
          queryKey: ['mediaNotes'],
          queryFn: () => load('mediaNotes'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    competitions: createCollection(
      whole(
        queryCollectionOptions({
          id: 'competitions',
          queryKey: ['competitions'],
          queryFn: () => load('competitions'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    rulings: createCollection(
      whole(
        queryCollectionOptions({
          id: 'rulings',
          queryKey: ['rulings'],
          queryFn: () => load('rulings'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    polls: createCollection(
      whole(
        queryCollectionOptions({
          id: 'polls',
          queryKey: ['polls'],
          queryFn: () => load('polls'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    competitionPolls: createCollection(
      whole(
        queryCollectionOptions({
          id: 'competitionPolls',
          queryKey: ['competitionPolls'],
          queryFn: () => load('competitionPolls'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    vouches: createCollection(
      whole(
        queryCollectionOptions({
          id: 'vouches',
          queryKey: ['vouches'],
          queryFn: () => load('vouches'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    openCalls: createCollection(
      whole(
        queryCollectionOptions({
          id: 'openCalls',
          queryKey: ['openCalls'],
          queryFn: () => load('openCalls'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    availabilities: createCollection(
      whole(
        queryCollectionOptions({
          id: 'availabilities',
          queryKey: ['availabilities'],
          queryFn: () => load('availabilities'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    groupInvitations: createCollection(
      whole(
        queryCollectionOptions({
          id: 'groupInvitations',
          queryKey: ['groupInvitations'],
          queryFn: () => load('groupInvitations'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    playerLinks: createCollection(
      whole(
        queryCollectionOptions({
          id: 'playerLinks',
          queryKey: ['playerLinks'],
          queryFn: () => load('playerLinks'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    reviews: createCollection(
      whole(
        queryCollectionOptions({
          id: 'reviews',
          queryKey: ['reviews'],
          queryFn: () => load('reviews'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    competitionLog: createCollection(
      whole(
        queryCollectionOptions({
          id: 'competitionLog',
          queryKey: ['competitionLog'],
          queryFn: () => load('competitionLog'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    noticesSeen: createCollection(
      whole(
        queryCollectionOptions({
          id: 'noticesSeen',
          queryKey: ['noticesSeen'],
          queryFn: () => load('noticesSeen'),
          queryClient,
          getKey: (row) => noticesSeenKey(row.competitionId, row.playerId),
        }),
      ),
    ),
    series: createCollection(
      whole(
        queryCollectionOptions({
          id: 'series',
          queryKey: ['series'],
          queryFn: () => load('series'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
    overrides: createCollection(
      whole(
        queryCollectionOptions({
          id: 'overrides',
          queryKey: ['overrides'],
          queryFn: () => load('overrides'),
          queryClient,
          getKey: (row) => row.id,
        }),
      ),
    ),
  } satisfies Record<CollectionName, unknown>
}

export type Collections = ReturnType<typeof createAll>

/*
 * Vite hot reload re-evaluates this module. Keeping the instances across reloads
 * avoids two collections sharing one id while a screen is mounted.
 */
type HotData = { collections?: Collections }
const hotData = import.meta.hot?.data as HotData | undefined

let cached: Collections | undefined = hotData?.collections

export function collections(): Collections {
  if (cached) return cached
  if (typeof window === 'undefined') {
    throw new Error('Collections are browser-only: render this route with `ssr: false`.')
  }
  const all = createAll()
  /* The derived memberships follow every change to the Players. */
  all.players.subscribeChanges(() => {
    void all.memberships.utils.refetch()
  })
  cached = all
  if (hotData) hotData.collections = all
  return all
}

/**
 * Read these lists again. `bySubject`: they were told by the change feed,
 * which tells the subjects too (`askAgain`).
 */
export async function refresh(names: readonly ResourceName[], bySubject = false): Promise<void> {
  const all = collections()
  const read = withReceipts(names)
  /* The derived memberships follow the Players by themselves (`collections`). */
  await Promise.all(read.map((name) => all[name].utils.refetch()))
  /* What a named query answered from these lists is asked again too. */
  void askAgain(read, bySubject)
}

/**
 * A receipt is read where an entry or claim that names it is (C27.5): it was
 * written before them, and nobody but its uploader read it then. A new entry
 * or claim brings the receipts it names, so the receipts are read again too.
 */
function withReceipts(names: readonly ResourceName[]): readonly ResourceName[] {
  const named = names.includes('ledger') || names.includes('paymentClaims')
  return named && !names.includes('attachments') ? [...names, 'attachments'] : names
}

export async function preloadAll(): Promise<void> {
  await Promise.all(Object.values(collections()).map((collection) => collection.preload()))
}
