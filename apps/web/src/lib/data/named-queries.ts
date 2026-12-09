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
  useSuspenseQueries,
} from '@tanstack/react-query'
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
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
  },
})

/** The lists each named query the screens ask is answered from, on the server. */
const answeredFrom = {
  findPeople: ['players', 'memberships'],
  networkCards: ['players', 'attendances', 'sessions', 'vouches'],
  callSessions: ['openCalls', 'sessions', 'attendances'],
  callCompetitions: ['openCalls', 'competitions', 'matches'],
  invite: ['invites', 'groups', 'sessions', 'attendances', 'players'],
  keeperJob: ['openCalls', 'memberships', 'players', 'sessions', 'attendances'],
  venueAgenda: [
    'sessions',
    'competitions',
    'matches',
    'groups',
    'bookings',
    'memberships',
    'clubs',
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
