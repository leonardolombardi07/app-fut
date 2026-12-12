import {
  type GroupId,
  type HistoryFilter,
  type HistoryResource,
  type PlayerId,
  type QueryInput,
  type QueryName,
  type QueryResult,
  type ResourceName,
  type Row,
} from '@repo/domain'
import {
  QueryClient,
  infiniteQueryOptions,
  keepPreviousData,
  skipToken,
  useInfiniteQuery,
  usePrefetchQuery,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQueries,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { use, useEffect, useMemo } from 'react'
import { useViewer } from './persona'
import { ApiRequestError, type HistoryPage } from '@repo/api-client'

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
  freePlayers: ['availabilities', 'memberships', 'players', 'people'],
  callSessions: ['openCalls', 'sessions', 'attendances'],
  callCompetitions: ['openCalls', 'competitions', 'matches'],
  /*
   * Not the games, tallies or presence, for the reason given at `groupForm`:
   * a day joins a career when it is finished, a change to `sessions`, and a
   * championship's games come with `competitions`; a group one is not in is
   * told to nobody here. A removal is told to the person removed
   * (`memberships`).
   */
  career: ['sessions', 'competitions', 'memberships', 'groups', 'players', 'people'],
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
  /*
   * Not the games, tallies or presence: tonight's change on every tap of the
   * board, and the device counts the days the answer has not
   * (`useGroupForm`). A day joins the answer when it is finished, a change to
   * `sessions`; a correction to an old day arrives within the half minute.
   */
  groupForm: ['sessions', 'memberships', 'players', 'reviews', 'attributeChanges'],
  /*
   * The same for the statistics: a pelada joins them when it is finished
   * (`sessions`). Not `matches`: on a pelada night they change with every
   * game, and the answer is the group's whole history. A championship game
   * that ends, or a correction to an old day, shows once the answer is half a
   * minute old and the screen is shown again or the window comes back.
   */
  groupStats: ['sessions', 'competitions'],
  /*
   * The same: tonight's games and presence are counted on the device
   * (`useGroupBonds`), and the ties an organizer sees are read live there.
   * Who brought whom, vouches, and a day joining the answer once finished.
   */
  groupBonds: ['sessions', 'memberships', 'vouches'],
  /* Each group's face, the reader's role and open days, their balance there and the claims waiting on them. */
  myGroups: ['groups', 'memberships', 'players', 'sessions', 'ledger', 'paymentClaims'],
  /* What moves money or decides who may see it: the caixa's settings live on the group. */
  groupMoney: ['ledger', 'paymentClaims', 'pools', 'memberships', 'groups', 'players', 'people'],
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
  /* Standing and age decide what the viewer reads (a minor's reviews are the organizers'). */
  playerReviews: ['reviews', 'memberships', 'players'],
  /*
   * Not the games or presence, for the reason given at `groupForm`: a day is
   * offered once it is finished, a change to `sessions`, and a championship's
   * games come with `competitions`.
   */
  reviewOptions: ['sessions', 'competitions', 'memberships', 'players'],
  /* Tonight's games are counted on the device (`useTrustProfile`). */
  trustProfile: ['sessions', 'memberships', 'players', 'vouches', 'ledger'],
  /*
   * A day joins the answer when it is finished (`sessions`), its best player
   * when its poll closes (`polls`); a championship moves with its games'
   * start and end, schedule and rulings. Not the games' events: a goal of a
   * game being played is not on any card.
   */
  groupFacts: ['sessions', 'polls', 'competitions', 'matches', 'rulings', 'memberships'],
  /*
   * A season is settled by its games' ends and the rulings, and the next is
   * proposed once every division is; the league itself is `series`. Not the
   * games' events, as for `groupFacts`: no table here moves while a game is
   * played.
   */
  seriesTable: ['series', 'competitions', 'matches', 'rulings'],
} as const satisfies Partial<Record<QueryName, readonly ResourceName[]>>

type ScreenQuery = keyof typeof answeredFrom

/** Ask again the named queries answered from any of these lists, and the history pages of each. */
export function askAgain(changed: readonly ResourceName[]): void {
  for (const [name, from] of Object.entries(answeredFrom)) {
    if (from.some((resource) => changed.includes(resource))) {
      void namedQueryClient.invalidateQueries({ queryKey: ['named', name] })
    }
  }
  for (const resource of changed) {
    void namedQueryClient.invalidateQueries({ queryKey: ['history', resource] })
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
 * Start asking now, without waiting: called before a read that suspends, so
 * the answers a screen needs travel together instead of one after another.
 */
export function useAskAhead<Name extends ScreenQuery>(name: Name, input: QueryInput<Name>): void {
  const viewer = useViewer().playerId
  usePrefetchQuery(
    { queryKey: keyOf(name, viewer, input), queryFn: () => ask(name, input) },
    namedQueryClient,
  )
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

/** The first answer of each key, settled either way: what a read that must not throw waits for. */
const firstAnswers = new Map<string, Promise<void>>()

/** A kept answer, whether a newer question (another view) is still on its way, and a way to ask again. */
export type Kept<Value> = { data: Value | undefined; updating: boolean; retry: () => void }

/*
 * Waits for the first answer of a key as a list read waits for its rows, never
 * throwing, then keeps the last answer while the next is asked: a change of
 * view shows the old numbers, marked as updating, rather than a blank screen.
 * `keeps` says which earlier input's answer may stand in: never another
 * group's money on this group's screen.
 */
function useKept<Name extends ScreenQuery>(
  name: Name,
  input: QueryInput<Name>,
  keeps: (earlier: unknown) => boolean,
): Kept<QueryResult<Name>> {
  const viewer = useViewer().playerId
  const queryKey = keyOf(name, viewer, input)
  const query = useQuery(
    {
      queryKey,
      queryFn: () => ask(name, input),
      placeholderData: (previous, previousQuery) => {
        return previous !== undefined && keeps(previousQuery?.queryKey[3]) ? previous : undefined
      },
      /* With nothing to show, ask again now and then rather than only on focus. */
      refetchInterval: (state) => (state.state.data === undefined ? 30_000 : false),
    },
    namedQueryClient,
  )
  const id = JSON.stringify(queryKey)
  let first = firstAnswers.get(id)
  if (first === undefined && query.data === undefined && query.isPending) {
    first = namedQueryClient.query({ queryKey, queryFn: () => ask(name, input) }).then(
      () => undefined,
      () => undefined,
    )
    firstAnswers.set(id, first)
  }
  /* Once a key has waited, every render of it reads the same promise: React wants the render that
     suspended on it to call `use` again when it resumes, and a settled promise no longer suspends. */
  if (first !== undefined) use(first)
  return {
    data: query.data,
    updating: query.isPlaceholderData,
    retry: () => {
      void query.refetch()
    },
  }
}

/**
 * An answer the shell stands on, which must never take the page down. When
 * there is none (the first ask failed), it is `undefined`, and the caller
 * draws what it can without it while the question is asked again.
 */
export function useNamedQueryKept<Name extends ScreenQuery>(
  name: Name,
  input: QueryInput<Name>,
): QueryResult<Name> | undefined {
  return useKept(name, input, () => true).data
}

/**
 * A group's money in one view (`groupMoney`). Another view of the same group
 * stands in while the new one is asked; another group's never does.
 */
export function useGroupMoney(input: QueryInput<'groupMoney'>): Kept<QueryResult<'groupMoney'>> {
  return useKept(
    'groupMoney',
    input,
    (earlier) =>
      typeof earlier === 'object' &&
      earlier !== null &&
      'groupId' in earlier &&
      earlier.groupId === input.groupId,
  )
}

/**
 * The same answer for a screen that must not wait for it (the group home's
 * to-dos): never suspends, `undefined` until it comes, when it cannot, or
 * while `input` is `undefined` (nothing is asked). Shares its key with
 * `useGroupMoney`, so the caixa opened next starts with it; another group's
 * answer never stands in.
 */
export function useGroupMoneyUnwaited(
  input: QueryInput<'groupMoney'> | undefined,
): QueryResult<'groupMoney'> | undefined {
  const viewer = useViewer().playerId
  return useQuery(
    {
      queryKey: keyOf('groupMoney', viewer, input ?? null),
      queryFn: input === undefined ? skipToken : () => ask('groupMoney', input),
      placeholderData: (previous, previousQuery) => {
        const earlier = previousQuery?.queryKey[3]
        return previous !== undefined &&
          input !== undefined &&
          typeof earlier === 'object' &&
          earlier !== null &&
          'groupId' in earlier &&
          earlier.groupId === input.groupId
          ? previous
          : undefined
      },
    },
    namedQueryClient,
  ).data
}

/** A query answered page by page: it takes a `cursor` and answers the next one. */
type PagedQuery = 'discoverFeed' | 'freePlayers'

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
  name: 'discoverFeed',
  input: Omit<QueryInput<'discoverFeed'>, 'cursor'>,
) {
  return usePages(name, input, (cursor) =>
    ask(name, cursor === null ? input : { ...input, cursor }),
  )
}

/** `useNamedQueryPages` for who is free to play (`freePlayers`). */
export function useFreePlayerPages(input: Omit<QueryInput<'freePlayers'>, 'cursor'>) {
  return usePages('freePlayers', input, (cursor) =>
    ask('freePlayers', cursor === null ? input : { ...input, cursor }),
  )
}

/** One paged query's pages: `request` asks the page after `cursor`, the first for `null`. */
function usePages<Result extends { nextCursor: string | null }>(
  name: PagedQuery,
  input: object,
  request: (cursor: string | null) => Promise<Result>,
) {
  const viewer = useViewer().playerId
  const queryKey = keyOf(name, viewer, input)
  const query = useSuspenseInfiniteQuery(
    {
      queryKey,
      queryFn: ({ pageParam }) => request(pageParam),
      initialPageParam: firstPage,
      /* A refused cursor stays refused: start again (below) rather than ask twice. */
      retry: (count, error) => retryOnce(count, error) && !refusedAsInvalid(error),
      getNextPageParam: (last: Result) => last.nextCursor,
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

/** The days one page of a group's facts holds: the home's few, and the lists' first screenful. */
export const factsPageSize = 20

/**
 * A group's facts (`groupFacts`) a page of days at a time, newest first,
 * with every championship from the first page: one question for the home
 * and both lists, so moving between them asks nothing new. Waits for the
 * first page; `more` asks for older days. Paged and refused as a history
 * page is: a page that fails leaves the rest on screen (`failed`), a refused
 * cursor starts again from the top.
 */
function factsPages(viewer: PlayerId, groupId: GroupId) {
  const input = { groupId, limit: factsPageSize }
  return infiniteQueryOptions({
    queryKey: [...keyOf('groupFacts', viewer, input), 'pages'],
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      ask('groupFacts', pageParam === null ? input : { ...input, before: pageParam }),
    initialPageParam: firstPage,
    retry: (count, error) => retryOnce(count, error) && !refusedAsInvalid(error),
    getNextPageParam: (last: QueryResult<'groupFacts'>) => last.next,
  })
}

export function useGroupFactsPages(groupId: GroupId) {
  const viewer = useViewer().playerId
  const options = factsPages(viewer, groupId)
  const { queryKey } = options
  const query = useSuspenseInfiniteQuery(options, namedQueryClient)
  const stale = query.isFetchNextPageError && refusedAsInvalid(query.error)
  useEffect(() => {
    if (stale) void namedQueryClient.resetQueries({ queryKey, exact: true })
  }, [stale, queryKey])
  const { pages } = query.data
  const days = useMemo(() => pages.flatMap((page) => page.days), [pages])
  return {
    days,
    championships: pages[0]?.championships ?? [],
    hasMore: query.hasNextPage,
    loading: query.isFetchingNextPage,
    failed: query.isFetchNextPageError && !stale,
    more: () => {
      if (!stale) void query.fetchNextPage()
    },
  }
}

export type GroupFactsPages = ReturnType<typeof useGroupFactsPages>

/** The pages read so far, for a read that must not take its page down. */
export type GroupFactsKept =
  | { status: 'waiting' }
  /** The first page failed: draw what is known without it while it is asked again. */
  | { status: 'failed' }
  | {
      status: 'ready'
      days: GroupFactsPages['days']
      championships: GroupFactsPages['championships']
      hasMore: boolean
    }

/**
 * The same pages as `useGroupFactsPages`, from the same question, for the
 * shell and the home's order: it never suspends or throws. It waits
 * (`waiting`) for the first page, keeps what it read, and after a failure
 * asks again now and then.
 */
export function useGroupFactsKept(groupId: GroupId): GroupFactsKept {
  const viewer = useViewer().playerId
  const query = useInfiniteQuery(
    {
      ...factsPages(viewer, groupId),
      refetchInterval: (state) => (state.state.data === undefined ? 30_000 : false),
    },
    namedQueryClient,
  )
  const pages = query.data?.pages
  const days = useMemo(() => pages?.flatMap((page) => page.days) ?? [], [pages])
  if (pages === undefined) return query.isError ? { status: 'failed' } : { status: 'waiting' }
  return {
    status: 'ready',
    days,
    championships: pages[0]?.championships ?? [],
    hasMore: query.hasNextPage,
  }
}

/** A group's history read page after page: `before` is the `next` of the page before. */
async function historyPage<Name extends HistoryResource>(
  resource: Name,
  groupId: GroupId,
  before: string | null,
  filter: HistoryFilter,
) {
  const { api, ensureBackend } = await import('./backend')
  await ensureBackend()
  return api.historyPage(resource, groupId, before ?? undefined, filter)
}

/**
 * A group's history of one kind, served a page at a time, newest first, cut
 * for the reader as the history subject is (docs/design/data-loading.md,
 * sections 3 and 11): what a screen that lists the history reads, never the
 * whole list. Waits for the first page; `more` asks for the next. It is
 * asked again, every page read, when its list is told changed (`askAgain`:
 * this client's own writes, and the signals it hears). A page that fails
 * leaves the ones already read on screen and says so (`failed`); a refused
 * cursor starts again from the top.
 */
export function useHistoryPages<Name extends HistoryResource>(
  resource: Name,
  groupId: GroupId,
  /** Only what one player, day, championship, match or reviewer is in (`historyFilterPaths`). */
  filter: HistoryFilter = {},
) {
  const viewer = useViewer().playerId
  const queryKey = ['history', resource, viewer, groupId, filter] as const
  const query = useSuspenseInfiniteQuery(
    {
      queryKey,
      queryFn: ({ pageParam }) => historyPage(resource, groupId, pageParam, filter),
      initialPageParam: firstPage,
      retry: (count, error) => retryOnce(count, error) && !refusedAsInvalid(error),
      getNextPageParam: (last: HistoryPage<Name>) => last.next,
    },
    namedQueryClient,
  )
  const stale = query.isFetchNextPageError && refusedAsInvalid(query.error)
  useEffect(() => {
    if (stale) void namedQueryClient.resetQueries({ queryKey, exact: true })
  }, [stale, queryKey])
  /* One list for the screen, kept the same while the pages are. */
  const rows: Row<Name>[] = useMemo(
    () => query.data.pages.flatMap((page) => page.rows),
    [query.data.pages],
  )
  return {
    rows,
    hasMore: query.hasNextPage,
    loading: query.isFetchingNextPage,
    failed: query.isFetchNextPageError && !stale,
    more: () => {
      if (!stale) void query.fetchNextPage()
    },
  }
}

/**
 * Every page of a narrowed history, read one after another until the last:
 * for a screen that counts or filters what it lists (a day's gallery), over
 * a history a filter keeps small. `complete` is false while pages come.
 */
export function useWholeHistory<Name extends HistoryResource>(
  resource: Name,
  groupId: GroupId,
  filter: HistoryFilter,
) {
  const pages = useHistoryPages(resource, groupId, filter)
  const { hasMore, loading, failed, more } = pages
  useEffect(() => {
    if (hasMore && !loading && !failed) more()
  }, [hasMore, loading, failed, more])
  return { rows: pages.rows, complete: !hasMore, failed, more }
}

/** A narrowed history read whole: one question for the slice, its pages one after another. */
function historySlice<Name extends HistoryResource>(
  resource: Name,
  viewer: PlayerId,
  groupId: GroupId,
  filter: HistoryFilter,
  asked: boolean,
) {
  return {
    queryKey: ['history', resource, viewer, groupId, filter, { whole: asked }] as const,
    queryFn: async (): Promise<Row<Name>[]> => {
      if (!asked) return []
      const rows: Row<Name>[] = []
      let before: string | null = firstPage
      try {
        do {
          const page: HistoryPage<Name> = await historyPage(resource, groupId, before, filter)
          rows.push(...page.rows)
          before = page.next
        } while (before !== null)
      } catch (error) {
        /* A history that refuses the reader (they left the group meanwhile) holds nothing for them. */
        if (error instanceof ApiRequestError && error.status === 404) return []
        throw error
      }
      return rows
    },
  }
}

/**
 * Every row of a narrowed history at once, waiting for the last page as a
 * list read waits for its rows: for a check that must see the whole of a
 * small slice before it decides (is a day's court in the caixa, are its
 * goalkeepers paid). Asked again with its history (`askAgain`), keeping the
 * rows it holds meanwhile. `asked` false asks nothing and holds no rows: a
 * reader the history refuses (someone from outside the group).
 */
export function useHistorySlice<Name extends HistoryResource>(
  resource: Name,
  groupId: GroupId,
  filter: HistoryFilter,
  asked: boolean,
): readonly Row<Name>[] {
  const viewer = useViewer().playerId
  return useSuspenseQuery(historySlice(resource, viewer, groupId, filter, asked), namedQueryClient)
    .data
}

/**
 * Starts the same question before the screen that reads it suspends on
 * something else, so the two travel side by side rather than one after the
 * other. Called from an effect: it never suspends and never throws.
 */
export function askHistorySliceAhead(
  resource: HistoryResource,
  viewer: PlayerId,
  groupId: GroupId,
  filter: HistoryFilter,
  asked: boolean,
): void {
  /* A failure here is the reader's to report when it asks: nothing to say twice. */
  namedQueryClient
    .query(historySlice(resource, viewer, groupId, filter, asked))
    .catch(() => undefined)
}
