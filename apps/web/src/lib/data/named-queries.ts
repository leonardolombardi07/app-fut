import {
  type PlayerId,
  type QueryInput,
  type QueryName,
  type QueryResult,
  type ResourceName,
} from '@repo/domain'
import {
  QueryClient,
  keepPreviousData,
  skipToken,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQueries,
} from '@tanstack/react-query'
import { useEffect } from 'react'
import { useViewer } from './persona'

/*
 * Named queries asked by the screens, for what lies outside the reader's
 * groups (someone found by their code, other people's cards): the API answers
 * them with a whitelist of fields, where a list would give whole rows
 * (docs/backend.md, "Reading"). In the prototype the mock answers them with
 * the same code.
 *
 * When an answer is asked again: such rows are in groups no change signal
 * names to this reader, so an answer is asked again once it is half a minute
 * old and a screen shows it again or the window comes back, and at once when
 * a list it is answered from is refreshed (`refresh`: this client's own
 * writes, and the signals it does hear).
 */
const namedQueryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: retryOnce, refetchOnWindowFocus: true },
  },
})

/** The lists each named query the screens ask is answered from, on the server. */
const answeredFrom = {
  findPeople: ['players', 'memberships', 'people'],
  networkCards: ['players', 'attendances', 'sessions', 'vouches', 'people'],
  callSessions: ['openCalls', 'sessions', 'attendances'],
  callCompetitions: ['openCalls', 'competitions', 'matches'],
  /*
   * Not the days' own lists: a group one is not in is told to nobody here,
   * and a goal logged anywhere would ask it again. A removal is told to the
   * person removed (`memberships`).
   */
  careerOutside: ['memberships', 'groups', 'players', 'people'],
  discoverFeed: [
    'openCalls',
    'sessions',
    'attendances',
    'competitions',
    'memberships',
    'groups',
    'venues',
    'players',
    'people',
  ],
  invite: ['invites', 'groups', 'sessions', 'attendances', 'players', 'people'],
  keeperJob: ['openCalls', 'memberships', 'players', 'sessions', 'attendances', 'people'],
  myCalls: ['openCalls', 'memberships', 'players', 'sessions', 'attendances', 'groups', 'people'],
  venueAgenda: [
    'sessions',
    'competitions',
    'matches',
    'groups',
    'bookings',
    'memberships',
    'clubs',
    'players',
    'people',
  ],
} as const satisfies Partial<Record<QueryName, readonly ResourceName[]>>

type ScreenQuery = keyof typeof answeredFrom

/** Ask again the named queries answered from any of these lists. */
export function askAgain(changed: readonly ResourceName[]): void {
  for (const [name, from] of Object.entries(answeredFrom)) {
    if (from.some((resource) => changed.includes(resource))) {
      void namedQueryClient.invalidateQueries({ queryKey: ['named', name] })
    }
  }
}

/** Answers are kept per person: in the prototype the persona changes without a reload. */
function keyOf(name: ScreenQuery, viewer: PlayerId, input: unknown) {
  return ['named', name, viewer, input] as const
}

/** The client with every query's schema loads on the first question, not with the screen. */
async function ask<Name extends ScreenQuery>(
  name: Name,
  input: QueryInput<Name>,
): Promise<QueryResult<Name>> {
  const { askNamed } = await import('./named-query-client')
  return askNamed(name, input)
}

/**
 * An answer that follows what is typed: never suspends, keeps the last answer
 * on screen while the next one comes, and is `undefined` before the first or
 * while `input` is `undefined`.
 */
export function useNamedQueryWhileTyping<Name extends ScreenQuery>(
  name: Name,
  input: QueryInput<Name> | undefined,
): QueryResult<Name> | undefined {
  const viewer = useViewer().playerId
  return useQuery(
    {
      queryKey: keyOf(name, viewer, input ?? null),
      queryFn: input === undefined ? skipToken : () => ask(name, input),
      placeholderData: keepPreviousData,
    },
    namedQueryClient,
  ).data
}

/**
 * The same query asked once per input, all at once, waiting for every answer
 * as a list read waits for its rows (`useReady`): for an input that has to be
 * split to fit a query's limits. No inputs, no question.
 */
export function useNamedQueries<Name extends ScreenQuery>(
  name: Name,
  inputs: readonly QueryInput<Name>[],
): QueryResult<Name>[] {
  const viewer = useViewer().playerId
  return useSuspenseQueries(
    {
      queries: inputs.map((input) => ({
        queryKey: keyOf(name, viewer, input),
        queryFn: () => ask(name, input),
      })),
      /* Kept the same while the answers are: what is built from them is not built again. */
      combine: (results) => results.map((result) => result.data),
    },
    namedQueryClient,
  )
}

/** A query answered page by page: it takes a `cursor` and answers the next one. */
type PagedQuery = 'discoverFeed'

/** The first page is asked for without a cursor. */
const firstPage: string | null = null

/** The API's `invalid` refusal, told by its code without loading the client here. */
function refusedAsInvalid(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'invalid'
}

/**
 * A read failed: try once more, unless the API said this caller is over its
 * budget (`limited`), when asking again at once only spends more of it.
 */
export function retryOnce(count: number, error: unknown): boolean {
  return count < 1 && !(error instanceof Error && 'code' in error && error.code === 'limited')
}

/**
 * A paged query read one page after another, in order. Waits for the first
 * page as a list read waits for its rows; `more` asks for the next. A page
 * that fails leaves the ones already read on screen and says so (`failed`),
 * except a refused cursor, which starts the list again from the top.
 * When a list it is answered from changes, every page read is asked again.
 */
export function useNamedQueryPages(
  name: PagedQuery,
  input: Omit<QueryInput<PagedQuery>, 'cursor'>,
) {
  const viewer = useViewer().playerId
  const queryKey = keyOf(name, viewer, input)
  const query = useSuspenseInfiniteQuery(
    {
      queryKey,
      queryFn: ({ pageParam }) =>
        ask(name, pageParam === null ? input : { ...input, cursor: pageParam }),
      initialPageParam: firstPage,
      /* A refused cursor stays refused: start again (below) rather than ask twice. */
      retry: (count, error) => retryOnce(count, error) && !refusedAsInvalid(error),
      getNextPageParam: (last: QueryResult<PagedQuery>) => last.nextCursor,
    },
    namedQueryClient,
  )
  /*
   * A cursor is refused once its call left what the reader may see (a group
   * or a pelada deleted between two pages): the list starts again from the
   * top rather than showing a page that can never load.
   */
  const stale = query.isFetchNextPageError && refusedAsInvalid(query.error)
  useEffect(() => {
    if (stale) void namedQueryClient.resetQueries({ queryKey, exact: true })
  }, [stale, queryKey])
  return {
    pages: query.data.pages,
    hasMore: query.hasNextPage,
    loading: query.isFetchingNextPage,
    failed: query.isFetchNextPageError && !stale,
    more: () => {
      if (!stale) void query.fetchNextPage()
    },
  }
}
