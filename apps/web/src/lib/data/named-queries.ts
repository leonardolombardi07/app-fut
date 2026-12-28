import {
  type Attachment,
  type AttachmentId,
  type GroupId,
  type HistoryFilter,
  type HistoryResource,
  type PlayerId,
  type QueryInput,
  type PageQueryName,
  type QueryResult,
  resourceNames,
  type ResourceName,
  type Row,
  type SeriesId,
  type Venue,
  type VenueId,
  type Wrote,
} from '@repo/domain'
import {
  QueryClient,
  infiniteQueryOptions,
  type InfiniteData,
  keepPreviousData,
  replaceEqualDeep,
  skipToken,
  useInfiniteQuery,
  useQueries,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQueries,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { use, useEffect, useMemo } from 'react'
import { onHeard, type Heard } from './live'
import { gameOn, inUse, onReturn, untilRestTurn, watchPlay } from './pace'
import { currentPlayerId } from './persona'
import { useViewer } from './viewer'
import { prototypeEnabled } from './prototype'
import { startRealtime } from './signals'
import { ApiRequestError, type AnswerReads, type HistoryPage } from '@repo/api-client'
import type * as NamedQueryClient from './named-query-client'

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
 * a resource it is answered from changed (`askAgain`: what this client's own
 * write wrote, and the resources the change feed names).
 *
 * An answer the API tags (docs/design/data-loading.md section 17) says what
 * it was read from: it is asked again when one of those subjects moves
 * (`onHeard`), not when a list changes, and with the `ETag` it holds, so an
 * answer still current comes back as `304` and the kept one stays, the same
 * object: nothing is parsed or drawn again.
 */
const namedQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: retryOnce,
      refetchOnWindowFocus: true,
      structuralSharing: shareKeepingTags,
    },
  },
})

/** The resources each named query the screens ask is answered from, on the server. */
const answeredFrom = {
  findPeopleOnPage: ['players', 'people'],
  networkCardsOnPage: ['players', 'attendances', 'sessions', 'vouches', 'people'],
  freePlayers: ['availabilities', 'players', 'people'],
  callSessionsOnPage: ['openCalls', 'sessions', 'attendances'],
  callCompetitionsOnPage: ['openCalls', 'competitions', 'matches'],
  /*
   * Not the games, tallies or presence, for the reason given at `groupForm`:
   * a day joins a career when it is finished, a change to `sessions`, and a
   * championship's games come with `competitions`; a group one is not in is
   * told to nobody here. A removal is told to the person removed
   * (`memberships`).
   */
  career: ['sessions', 'competitions', 'players', 'groups', 'people'],
  discoverFeed: [
    'openCalls',
    'sessions',
    'attendances',
    'competitions',
    'players',
    'groups',
    'venues',
    'people',
  ],
  invite: ['invites', 'groups', 'sessions', 'attendances', 'players', 'people'],
  keeperJob: ['openCalls', 'players', 'sessions', 'attendances', 'people'],
  myCalls: ['openCalls', 'players', 'sessions', 'attendances', 'groups', 'people'],
  /*
   * Not the games, tallies or presence: tonight's change on every tap of the
   * board, and the device counts the days the answer has not
   * (`useGroupForm`). A day joins the answer when it is finished, a change to
   * `sessions`; a correction to an old day arrives within the half minute.
   */
  groupForm: ['sessions', 'players', 'reviews', 'attributeChanges'],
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
  groupBonds: ['sessions', 'players', 'vouches'],
  /* Each group's face, the reader's role and open days, their balance there and the claims waiting on them. */
  myGroups: ['groups', 'players', 'sessions', 'ledger', 'paymentClaims'],
  /* Who is on which side, the schedule, and which groups the reader is in. */
  comingGamesOnPage: ['competitions', 'matches', 'players'],
  /* What moves money or decides who may see it: the caixa's settings live on the group. */
  groupMoneyOnPage: ['ledger', 'paymentClaims', 'pools', 'players', 'groups', 'people'],
  /*
   * A channel or its audience changed, a membership (a Player row), or a
   * booking that opens a contact while its pelada is scheduled or live.
   */
  contactsOnPage: ['players', 'people', 'attendances', 'sessions', 'openCalls', 'availabilities'],
  /* A venue renamed, moved or added shows at the next ask. */
  venueDirectoryOnPage: ['venues'],
  /* A venue's own page: its edits, club, photos and bookings, asked again after each of these. */
  /* A day put, moved, renamed or finished; who is a member, a Player row. */
  dayLabels: ['sessions', 'players'],
  /* A file uploaded or named, an entry or claim seen or not (the caixa's settings, a member's role). */
  receiptsOnPage: ['attachments', 'ledger', 'paymentClaims', 'groups', 'players'],
  venuePageOnPage: ['venues', 'venueChanges', 'clubs', 'venueMedia', 'bookings'],
  venueAgendaOnPage: [
    'sessions',
    'competitions',
    'matches',
    'groups',
    'bookings',
    'players',
    'clubs',
    'people',
  ],
  /*
   * Standing and age decide what the viewer reads (a minor's reviews are the
   * organizers'); a day moved names its reviews anew.
   */
  playerReviews: ['reviews', 'players', 'sessions'],
  /*
   * Not the games or presence, for the reason given at `groupForm`: a day is
   * offered once it is finished, a change to `sessions`, and a championship's
   * games come with `competitions`.
   */
  reviewOptions: ['sessions', 'competitions', 'players'],
  /* Tonight's games are counted on the device (`useTrustProfile`). */
  trustProfile: ['sessions', 'players', 'vouches', 'ledger'],
  /*
   * A day joins the answer when it is finished (`sessions`), its best player
   * when its poll closes (`polls`); a championship moves with its games'
   * start and end, schedule and rulings. Not the games' events: a goal of a
   * game being played is not on any card.
   */
  groupFacts: ['sessions', 'polls', 'competitions', 'matches', 'rulings', 'players'],
  /*
   * A season is settled by its games' ends and the rulings, and the next is
   * proposed once every division is; the league itself is `series`. Not the
   * games' events, as for `groupFacts`: no table here moves while a game is
   * played.
   */
  seriesCompetitions: ['series', 'competitions'],
  /* Where a pelada's address leads: its addresses, and who is in its group (the players). */
  sessionAt: ['sessions', 'groups', 'players'],
  /* Taken by another championship or pelada, now or before. */
  addressFree: ['competitions', 'sessions'],
  seriesTable: ['series', 'competitions', 'matches', 'rulings'],
  /* The offer itself, and what moves the offered Player's days and balance. */
  linkOfferOnPage: ['groupInvitations', 'players', 'groups', 'ledger', 'sessions', 'competitions'],
  /* A day both were there is a presence, a goal or a side; the balances are the caixa's. */
  joinPreviewOnPage: ['players', 'ledger', 'sessions', 'competitions', 'matches', 'attendances'],
  startFromCandidates: ['players', 'groups'],
  /*
   * A championship's public page, the same for every reader: tagged by its
   * content and asked again when its `public:` head moves (piece 8).
   */
  championshipPage: [
    'competitions',
    'series',
    'matches',
    'matchEvents',
    'rulings',
    'venues',
    'players',
  ],
} as const satisfies Partial<Record<PageQueryName, readonly ResourceName[]>>

type ScreenQuery = keyof typeof answeredFrom

/** A tagged answer's `ETag` and what it was read from. */
type Tag = { etag: string | undefined; reads: Exclude<AnswerReads, undefined> }

/*
 * Keyed by the answer itself, so a query's key keeps its shape and a `304`
 * can hand back the very object kept. A paged query's pages are tagged one
 * by one.
 */
const tags = new WeakMap<object, Tag>()

/**
 * Structural sharing, as the default does it, carrying each answer's tag onto
 * the object kept: a changed answer is kept as a new merged copy (or, equal,
 * as the old object), which is neither object the tag was set on.
 */
function shareKeepingTags(old: unknown, next: unknown): unknown {
  const kept = replaceEqualDeep(old, next)
  moveTag(next, kept)
  return kept
}

function moveTag(from: unknown, to: unknown): void {
  if (typeof from !== 'object' || from === null || typeof to !== 'object' || to === null) return
  const tag = tags.get(from)
  if (tag !== undefined) {
    tags.set(to, tag)
    return
  }
  /* A paged query keeps its pages in order: each carries its own. */
  if (!('pages' in from) || !Array.isArray(from.pages)) return
  if (!('pages' in to) || !Array.isArray(to.pages)) return
  const read: unknown[] = from.pages
  const kept: unknown[] = to.pages
  read.forEach((page, index) => {
    moveTag(page, kept[index])
  })
}

/** The tags of what a query holds: one answer, or each page read; none when any is untagged. */
function tagsOf(data: unknown): Tag[] {
  if (typeof data !== 'object' || data === null) return []
  const own = tags.get(data)
  if (own !== undefined) return [own]
  if (!('pages' in data) || !Array.isArray(data.pages) || data.pages.length === 0) return []
  const read: unknown[] = data.pages
  const pages: Tag[] = []
  for (const page of read) {
    const tag = typeof page === 'object' && page !== null ? tags.get(page) : undefined
    if (tag === undefined) return []
    pages.push(tag)
  }
  return pages
}

/**
 * Ask again the named queries answered from any of these resources, and the
 * history pages of each. `bySubject`: the subjects that moved are told too
 * (the change feed's `moved`, a write's `wrote`), so a tagged answer waits for
 * those (`onHeard`, `askAfterWrite`). Otherwise every one is asked, and a
 * tagged answer still current costs only a `304`.
 */
export function askAgain(told: readonly ResourceName[], bySubject = false): Promise<void> {
  const changed = withReceipts(told)
  const asked: Promise<void>[] = []
  for (const [name, from] of Object.entries(answeredFrom)) {
    if (from.some((resource) => changed.includes(resource))) {
      asked.push(
        namedQueryClient.invalidateQueries({
          queryKey: ['named', name],
          predicate: (query) => !bySubject || tagsOf(query.state.data).length === 0,
        }),
      )
    }
  }
  for (const resource of changed) {
    asked.push(namedQueryClient.invalidateQueries({ queryKey: ['history', resource] }))
  }
  /* Resolves once the lists on screen have their new answer: a failed one is reported where it is read. */
  return Promise.allSettled(asked).then(() => undefined)
}

/**
 * Ask again what this client's own write may have changed, from what the API
 * says it wrote: a tagged answer read from a subject it moved, and the
 * untagged answers and history pages of the resources it wrote. Its own
 * signals are not heard back (the vendor leaves out the sender), so this is
 * how they learn. No `wrote` to go by (sent as someone else, an answer that
 * came too late, a command id applied before, or a write outside every
 * subject, as a venue's is): everything is asked again.
 */
export function askAfterWrite(wrote: readonly Wrote[] | undefined): Promise<void> {
  if (wrote === undefined || wrote.length === 0) return askAgain(resourceNames)
  tellTagged({ kind: 'moved', moved: wrote.map(({ subject, version }) => ({ subject, version })) })
  return askAgain(writtenIn(wrote), true)
}

/** The resources a write put or removed rows of. */
function writtenIn(wrote: readonly Wrote[]): ResourceName[] {
  const written = new Set<string>()
  for (const entry of wrote) {
    for (const resource of Object.keys(entry.changed)) written.add(resource)
    for (const resource of Object.keys(entry.gone)) written.add(resource)
  }
  return resourceNames.filter((resource) => written.has(resource))
}

/**
 * A receipt is read where an entry or claim that names it is (C27.5): it was
 * written before them, and nobody but its uploader read it then. A new entry
 * or claim brings the receipts it names, so the receipts are asked again too.
 */
function withReceipts(names: readonly ResourceName[]): readonly ResourceName[] {
  const named = names.includes('ledger') || names.includes('paymentClaims')
  return named && !names.includes('attachments') ? [...names, 'attachments'] : names
}

/** Answers are kept per person: in the prototype the persona changes without a reload. */
function keyOf(name: ScreenQuery, viewer: PlayerId, input: unknown) {
  return ['named', name, viewer, input] as const
}

/** Whether a move told by `onHeard` touches what this tag was read from. */
function touches(tag: Tag, heard: Heard, moved: ReadonlySet<string>): boolean {
  if (heard.kind === 'everything' || tag.reads === 'everything') return true
  return tag.reads.some((subject) => moved.has(subject))
}

/** A move as heard, numbered, for an answer that was on its way when it came. */
type HeardMove = { at: number; heard: Heard; moved: ReadonlySet<string> }

/** Counts the moves heard; `recentMoves` keeps the last few. */
let movesHeard = 0
const recentMoves: HeardMove[] = []
/* Far more than can come while one answer travels; older ones are long settled. */
const recentMovesKept = 64

/* A tagged answer is asked again when a subject it was read from moves; untagged ones follow their resources. */
const stopHearing = onHeard(tellTagged)

/** Ask again the tagged answers read from what moved, noting the move for those on their way. */
function tellTagged(heard: Heard): void {
  const moved = new Set(heard.kind === 'moved' ? heard.moved.map((one) => one.subject) : [])
  movesHeard += 1
  recentMoves.push({ at: movesHeard, heard, moved })
  if (recentMoves.length > recentMovesKept) recentMoves.shift()
  void namedQueryClient.invalidateQueries({
    queryKey: ['named'],
    predicate: (query) => tagsOf(query.state.data).some((tag) => touches(tag, heard, moved)),
  })
}

/**
 * Whether a move heard after `since` touches this tag: the answer was on its
 * way then, holding no tag yet (or an old one), so that move asked nothing of
 * it, and it may have been read before the write.
 */
function movedSince(since: number, tag: Tag): boolean {
  /* More moves than are kept came meanwhile: some that touch it may be gone. */
  if (movesHeard - since > recentMoves.length) return true
  return recentMoves.some((one) => one.at > since && touches(tag, one.heard, one.moved))
}

/*
 * Without a provider nothing mounts the client, and an unmounted client never
 * hears the window come back or the network return: the refetches on focus
 * and on reconnect promised above would never run.
 */
if (typeof window !== 'undefined') namedQueryClient.mount()

/* A hot reload makes this module again: the old one must stop listening. */
import.meta.hot?.dispose(() => {
  stopHearing()
  namedQueryClient.unmount()
})

/*
 * The seam for a copy kept off the network (C22.7, the match day offline):
 * what answers here is told as it lands, and a kept copy is put back before
 * the first ask, as if it had just been answered. The copy's keeping, its
 * storage and its account are the keeper's; this module only hands answers
 * over and takes them back. A tag comes with each, so the first ask online
 * may come back `304`.
 */

/** What a named answer or a history page was read from, and its `ETag`. */
export type AnswerTag = Tag

/**
 * An answer as it landed: a named query's (`['named', name, viewer, input]`),
 * a history list's first page (`['history', ...]`), or a narrowed history read
 * whole (`useHistorySlice`, `['history', ..., { whole }]`: its rows, from
 * several pages, so with no one tag).
 */
export type Answered =
  | { kind: 'named'; queryKey: readonly unknown[]; data: unknown; tag: AnswerTag | undefined }
  | { kind: 'history'; queryKey: readonly unknown[]; page: unknown; tag: AnswerTag | undefined }
  | { kind: 'slice'; queryKey: readonly unknown[]; rows: readonly unknown[] }

/** Told each time an answer lands from the server; never for one put back by `seedNamedAnswer`. */
export function onNamedAnswer(listener: (answered: Answered) => void): () => void {
  return namedQueryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success' || event.action.manual === true)
      return
    /* The cache's events carry any query: its key and data are read as unknown. */
    const key: unknown = event.query.queryKey
    const data: unknown = event.query.state.data
    if (!Array.isArray(key)) return
    const queryKey: readonly unknown[] = key
    if (typeof data !== 'object' || data === null) return
    if (queryKey[0] === 'named') {
      listener({ kind: 'named', queryKey, data, tag: tags.get(data) })
      return
    }
    if (queryKey[0] !== 'history') return
    if (Array.isArray(data)) {
      const rows: unknown[] = data
      listener({ kind: 'slice', queryKey, rows })
      return
    }
    if (!('pages' in data) || !Array.isArray(data.pages)) return
    const pages: unknown[] = data.pages
    const [page] = pages
    if (typeof page !== 'object' || page === null) return
    listener({ kind: 'history', queryKey, page, tag: tags.get(page) })
  })
}

/**
 * Put a kept named answer back under its key, unless one is already here (an
 * answer from the server is never replaced by a copy). Marked stale, so a
 * screen shows it at once and asks again when it can.
 */
export function seedNamedAnswer(
  queryKey: readonly unknown[],
  data: object,
  tag: AnswerTag | undefined,
): void {
  if (queryKey[0] !== 'named' || namedQueryClient.getQueryData(queryKey) !== undefined) return
  if (tag !== undefined) tags.set(data, tag)
  namedQueryClient.setQueryData(queryKey, data, { updatedAt: 0 })
}

/** The same for a history list: its first page, from which more is read online. */
export function seedHistoryPage(
  queryKey: readonly unknown[],
  page: object,
  tag: AnswerTag | undefined,
): void {
  if (queryKey[0] !== 'history' || namedQueryClient.getQueryData(queryKey) !== undefined) return
  if (tag !== undefined) tags.set(page, tag)
  const data: InfiniteData<unknown, string | null> = { pages: [page], pageParams: [firstPage] }
  namedQueryClient.setQueryData(queryKey, data, { updatedAt: 0 })
}

/** The same for a narrowed history read whole: its rows, never over ones already here. */
export function seedHistorySlice(queryKey: readonly unknown[], rows: readonly unknown[]): void {
  if (queryKey[0] !== 'history' || namedQueryClient.getQueryData(queryKey) !== undefined) return
  namedQueryClient.setQueryData(queryKey, [...rows], { updatedAt: 0 })
}

/** Where an answer is kept: a query's one answer, or one page of a paged query, by its cursor. */
type KeptAt = { queryKey: readonly unknown[]; page?: string | null }

/** The answer kept there, if any: a page is found by the cursor it was asked with. */
function heldAt<Name extends ScreenQuery>(_name: Name, at: KeptAt): QueryResult<Name> | undefined {
  if (at.page === undefined) return namedQueryClient.getQueryData<QueryResult<Name>>(at.queryKey)
  const kept = namedQueryClient.getQueryData<InfiniteData<QueryResult<Name>, string | null>>(
    at.queryKey,
  )
  const index = kept?.pageParams.indexOf(at.page) ?? -1
  return index < 0 ? undefined : kept?.pages[index]
}

/**
 * The client with every query's schema loads on the first question, not with
 * the screen. `at`: where the answer is kept. What is held there is offered
 * by its `ETag` and handed back as it is while current; and a move heard
 * while the answer travels asks it again once it is kept.
 */
async function ask<Name extends ScreenQuery>(
  name: Name,
  input: QueryInput<Name>,
  at?: KeptAt,
): Promise<QueryResult<Name>> {
  /*
   * A tagged answer is asked again only when a move is heard (`onHeard`), so
   * something must be listening before the first answer: a page that reads
   * named answers alone (`/c`) holds no subject that would start it.
   */
  startRealtime()
  const since = movesHeard
  const held = at === undefined ? undefined : heldAt(name, at)
  /* Every query here answers an object, which a tag is kept by. */
  const heldTag = held === undefined ? undefined : tags.get(held)
  /*
   * Not in the prototype: another tab's mock writes without moving this
   * tab's versions, so a `304` there could keep an answer that is not current.
   */
  const holds = prototypeEnabled ? undefined : heldTag?.etag
  const { askNamed } = await import('./named-query-client')
  const answered = await askNamed(name, input, holds)
  if (answered.kind === 'held') {
    /* Only an answer held is ever offered, so one is here; a stray `304` asks again plainly. */
    if (held === undefined) return ask(name, input)
    if (answered.reads !== undefined) {
      const tag = { etag: answered.etag, reads: answered.reads }
      tags.set(held, tag)
      askAgainIfMoved(at, since, tag)
    }
    return held
  }
  const { result } = answered
  /* Moved onto what the cache keeps by `shareKeepingTags`; the held answer keeps its own until then. */
  if (answered.reads !== undefined) {
    const tag = { etag: answered.etag, reads: answered.reads }
    tags.set(result, tag)
    askAgainIfMoved(at, since, tag)
  }
  return result
}

/** A move came while this answer travelled: ask again once the cache keeps it (a `304` if it was current). */
function askAgainIfMoved(at: KeptAt | undefined, since: number, tag: Tag): void {
  if (at === undefined || !movedSince(since, tag)) return
  setTimeout(() => {
    void namedQueryClient.invalidateQueries({ queryKey: at.queryKey, exact: true })
  }, 0)
}

/**
 * Start asking now, without waiting: called before a read that suspends, so
 * the answers a screen needs travel together instead of one after another.
 * No input asks nothing: a reader who is not sent the answer is not made to
 * ask for it.
 */
export function useAskAhead<Name extends ScreenQuery>(
  name: Name,
  input: QueryInput<Name> | undefined,
): void {
  const viewer = useViewer().playerId
  /* What `usePrefetchQuery` does, which cannot be told to skip: in render, so it starts before the first read suspends. */
  if (input === undefined) return
  const queryKey = keyOf(name, viewer, input)
  if (namedQueryClient.getQueryState(queryKey) !== undefined) return
  /* A failure is the read's to report when it asks: here it is only let go. */
  namedQueryClient
    .query({ queryKey, queryFn: () => ask(name, input, { queryKey }) })
    .catch(() => undefined)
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
  return useNamedQueryWhileTypingState(name, input).data
}

/**
 * The same, and whether the API said this input is over a budget
 * (`limited`): a search says so in place of "nobody found", and when it
 * opens again (`openAt`, epoch ms) once the API named the wait (`Retry-After`).
 */
export function useNamedQueryWhileTypingState<Name extends ScreenQuery>(
  name: Name,
  input: QueryInput<Name> | undefined,
): { data: QueryResult<Name> | undefined; limited: boolean; openAt: number | undefined } {
  const viewer = useViewer().playerId
  const queryKey = keyOf(name, viewer, input ?? null)
  const { data, error, errorUpdatedAt, isPlaceholderData } = useQuery(
    {
      queryKey,
      queryFn: input === undefined ? skipToken : () => ask(name, input, { queryKey }),
      placeholderData: keepPreviousData,
    },
    namedQueryClient,
  )
  const limited = error instanceof Error && 'code' in error && error.code === 'limited'
  /* Counted from when the refusal came, so the time shown stays put while the screen stays open. */
  const openAt =
    limited && error instanceof ApiRequestError && error.retryAfter !== undefined
      ? errorUpdatedAt + error.retryAfter * 1000
      : undefined
  /* A refused input keeps no other input's answer on screen. */
  return { data: limited && isPlaceholderData ? undefined : data, limited, openAt }
}

/**
 * An answer that never suspends nor keeps another input's answer:
 * `undefined` until it comes, or while `input` is `undefined`. For a sheet or
 * a card that draws its own skeleton meanwhile.
 */
export function useNamedQueryUnwaited<Name extends ScreenQuery>(
  name: Name,
  input: QueryInput<Name> | undefined,
  // Kept as it is and not asked again, as while a write that ends what it reads is under way.
  paused = false,
): QueryResult<Name> | undefined {
  const viewer = useViewer().playerId
  const queryKey = keyOf(name, viewer, input ?? null)
  return useQuery(
    {
      queryKey,
      queryFn: input === undefined ? skipToken : () => ask(name, input, { queryKey }),
      enabled: !paused,
    },
    namedQueryClient,
  ).data
}

/**
 * The same query asked once per input, all at once, waiting for every answer
 * as a subject read waits for its rows (`useReady`): for an input that has to be
 * split to fit a query's limits. No inputs, no question.
 */
export function useNamedQueries<Name extends ScreenQuery>(
  name: Name,
  inputs: readonly QueryInput<Name>[],
  /** An answer the device can already give, so the read waits for nothing; asked again once stale. */
  known?: (input: QueryInput<Name>) => QueryResult<Name> | undefined,
): QueryResult<Name>[] {
  const viewer = useViewer().playerId
  return useSuspenseQueries(
    {
      queries: inputs.map((input) => {
        const queryKey = keyOf(name, viewer, input)
        return {
          queryKey,
          queryFn: () => ask(name, input, { queryKey }),
          ...(known === undefined
            ? {}
            : { initialData: () => known(input), initialDataUpdatedAt: 0 }),
        }
      }),
      /* Kept the same while the answers are: what is built from them is not built again. */
      combine: (results) => results.map((result) => result.data),
    },
    namedQueryClient,
  )
}

/**
 * The same query asked once per input without waiting: an answer is
 * `undefined` until it comes (or while it cannot), and what is drawn from it
 * fills in then. For what a list shows beside rows it already has.
 */
export function useNamedQueriesSoon<Name extends ScreenQuery>(
  name: Name,
  inputs: readonly QueryInput<Name>[],
  known?: (input: QueryInput<Name>) => QueryResult<Name> | undefined,
): (QueryResult<Name> | undefined)[] {
  const viewer = useViewer().playerId
  return useQueries(
    {
      queries: inputs.map((input) => {
        const queryKey = keyOf(name, viewer, input)
        return {
          queryKey,
          queryFn: () => ask(name, input, { queryKey }),
          ...(known === undefined
            ? {}
            : { initialData: () => known(input), initialDataUpdatedAt: 0 }),
        }
      }),
      combine: (results) => results.map((result) => result.data),
    },
    namedQueryClient,
  )
}

type DayLabelsAnswer = QueryResult<'dayLabels'>

/** Every day of a group the `dayLabels` answers this device keeps have named, by id. */
export function seenDayLabels(groupId: GroupId): Map<string, DayLabelsAnswer['days'][number]> {
  const seen = new Map<string, DayLabelsAnswer['days'][number]>()
  for (const [, data] of namedQueryClient.getQueriesData<DayLabelsAnswer>({
    queryKey: ['named', 'dayLabels'],
  })) {
    if (data?.groupId !== groupId) continue
    for (const day of data.days) seen.set(day.id, day)
  }
  return seen
}

/** Every receipt of a group the `receipts` answers this device keeps have brought, by id. */
export function seenReceipts(groupId: GroupId): Map<string, Attachment> {
  const seen = new Map<string, Attachment>()
  for (const [, data] of namedQueryClient.getQueriesData<QueryResult<'receiptsOnPage'>>({
    queryKey: ['named', 'receiptsOnPage'],
  })) {
    if (data?.groupId !== groupId) continue
    for (const file of data.receipts) seen.set(file.id, file)
  }
  return seen
}

/**
 * Asks for these receipts and keeps the answer (`seenReceipts`): a file just
 * uploaded is then known where it is picked, so the files picked before it
 * show on, with no wait. Never throws: the read that shows it asks again.
 */
export async function learnReceipts(groupId: GroupId, ids: readonly AttachmentId[]): Promise<void> {
  const input = { groupId, ids: [...ids] }
  const queryKey = keyOf('receiptsOnPage', currentPlayerId(), input)
  try {
    await namedQueryClient.query({
      queryKey,
      queryFn: () => ask('receiptsOnPage', input, { queryKey }),
    })
  } catch {
    /* The read that shows it asks again and reports. */
  }
}

type DirectoryAnswer = QueryResult<'venueDirectoryOnPage'>

/**
 * Every venue the answers this device keeps have brought (the directory's
 * pages, venues' own pages): a venue just seen in a list is known at once
 * wherever it is looked up by id. Whoever asked: the directory is everyone's.
 */
export function seenVenues(): Map<string, Venue> {
  const seen = new Map<string, Venue>()
  for (const [, data] of namedQueryClient.getQueriesData<
    DirectoryAnswer | InfiniteData<DirectoryAnswer, string | null>
  >({ queryKey: ['named', 'venueDirectoryOnPage'] })) {
    const pages = data === undefined ? [] : 'pages' in data ? data.pages : [data]
    for (const page of pages) for (const venue of page.venues) seen.set(venue.id, venue)
  }
  for (const [, data] of namedQueryClient.getQueriesData<QueryResult<'venuePageOnPage'>>({
    queryKey: ['named', 'venuePageOnPage'],
  })) {
    if (data?.venue) seen.set(data.venue.id, data.venue)
  }
  return seen
}

/**
 * Asks the directory for these venues and keeps the answer (`seenVenues`): a
 * venue just put in is then known wherever it is looked up by id, with no
 * wait. Never throws: on a failure the read that needs it asks again.
 */
export async function learnVenues(venueIds: readonly VenueId[]): Promise<void> {
  const input = { ids: [...venueIds], limit: venueIds.length }
  const queryKey = keyOf('venueDirectoryOnPage', currentPlayerId(), input)
  try {
    await namedQueryClient.query({
      queryKey,
      queryFn: () => ask('venueDirectoryOnPage', input, { queryKey }),
    })
  } catch {
    /* The read that looks it up asks again and reports. */
  }
}

/** The first answer of each key, settled either way: what a read that must not throw waits for. */
const firstAnswers = new Map<string, Promise<void>>()

/** How often a screen with nothing to show asks again: seldom while nobody is there (`pace.ts`). */
function againEvery(): number {
  return inUse() ? 30_000 : untilRestTurn(Date.now())
}

/** Someone is back: what is on screen and failed is asked at once, not when a slow turn comes. */
onReturn(() => {
  void namedQueryClient.refetchQueries({
    type: 'active',
    predicate: (query) => query.state.status === 'error' && query.state.data === undefined,
  })
})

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
      queryFn: () => ask(name, input, { queryKey }),
      placeholderData: (previous, previousQuery) => {
        return previous !== undefined && keeps(previousQuery?.queryKey[3]) ? previous : undefined
      },
      /* With nothing to show, ask again now and then rather than only on focus. */
      refetchInterval: (state) => (state.state.data === undefined ? againEvery() : false),
    },
    namedQueryClient,
  )
  const id = JSON.stringify(queryKey)
  let first = firstAnswers.get(id)
  if (first === undefined && query.data === undefined && query.isPending) {
    first = namedQueryClient
      .query({ queryKey, queryFn: () => ask(name, input, { queryKey }) })
      .then(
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
 * A league's page (`seriesCompetitions`): the league and its championships.
 * Waits for it; a refusal (no such league this reader may see) throws to the
 * page's boundary.
 */
export function useLeague(seriesId: SeriesId): QueryResult<'seriesCompetitions'> {
  const inputs = useMemo(() => [{ seriesId }], [seriesId])
  const [league] = useNamedQueries('seriesCompetitions', inputs)
  if (league === undefined) throw new Error('seriesCompetitions: no answer')
  return league
}

/**
 * A championship's public page (`championshipPage`), the same answer for
 * everyone. Waits for it; a refusal (no such championship a visitor may see)
 * throws to the page's boundary, as any failure does.
 */
export function useChampionshipPage(address: string): QueryResult<'championshipPage'> {
  const inputs = useMemo(() => [{ address }], [address])
  const [page] = useNamedQueries('championshipPage', inputs)
  if (page === undefined) throw new Error('championshipPage: no answer')
  return page
}

/* A public page holds no subject: its own answer says whether its championship is being played. */
watchPlay(() => {
  const now = Date.now()
  return namedQueryClient
    .getQueriesData<QueryResult<'championshipPage'>>({
      queryKey: ['named', 'championshipPage'],
      type: 'active',
    })
    .some(([, page]) => page?.rows.matches.some((game) => gameOn(game, now)))
})

/** Where a pelada's address leads this reader (`sessionAt`). Waits for its answer. */
export function useSessionLanding(address: string): QueryResult<'sessionAt'> | undefined {
  const inputs = useMemo(() => [{ address }], [address])
  const [landing] = useNamedQueries('sessionAt', inputs)
  return landing
}

/**
 * Whether an address being typed may be the owner's (`addressFree`): never
 * suspends, `undefined` while nothing is asked (`input` undefined) or before
 * the first answer; the last answer stands while the next is asked.
 */
export function useAddressFree(input: QueryInput<'addressFree'> | undefined): {
  answer: QueryResult<'addressFree'> | undefined
  current: boolean
  failed: boolean
} {
  const viewer = useViewer().playerId
  const queryKey = keyOf('addressFree', viewer, input ?? null)
  const query = useQuery(
    {
      queryKey,
      queryFn: input === undefined ? skipToken : () => ask('addressFree', input, { queryKey }),
      placeholderData: keepPreviousData,
      /* Taken a moment ago is no promise: asked again whenever it is shown anew. */
      staleTime: 0,
    },
    namedQueryClient,
  )
  /* `current`: the answer is this input's, not the one standing in for it. */
  return {
    answer: input === undefined ? undefined : query.data,
    current: query.data !== undefined && !query.isPlaceholderData,
    /* This input could not be asked: saving still checks it. */
    failed: input !== undefined && query.isError,
  }
}

/**
 * A group's money in one view (`groupMoney`). Another view of the same group
 * stands in while the new one is asked; another group's never does.
 */
export function useGroupMoney(
  input: QueryInput<'groupMoneyOnPage'>,
): Kept<QueryResult<'groupMoneyOnPage'>> {
  return useKept(
    'groupMoneyOnPage',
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
  input: QueryInput<'groupMoneyOnPage'> | undefined,
): QueryResult<'groupMoneyOnPage'> | undefined {
  const viewer = useViewer().playerId
  const queryKey = keyOf('groupMoneyOnPage', viewer, input ?? null)
  return useQuery(
    {
      queryKey,
      queryFn: input === undefined ? skipToken : () => ask('groupMoneyOnPage', input, { queryKey }),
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
type PagedQuery = 'discoverFeed' | 'freePlayers' | 'venueDirectoryOnPage'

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
  return usePages(name, input, (cursor, at) =>
    ask(name, cursor === null ? input : { ...input, cursor }, at),
  )
}

/**
 * `useNamedQueryPages` for the venue directory (`venueDirectory`): a place to
 * choose, by its words or nearest first; the venues a group already uses
 * come with its subjects instead.
 */
export function useVenueDirectoryPages(input: Omit<QueryInput<'venueDirectoryOnPage'>, 'cursor'>) {
  return usePages('venueDirectoryOnPage', input, (cursor, at) =>
    ask('venueDirectoryOnPage', cursor === null ? input : { ...input, cursor }, at),
  )
}

/** `useNamedQueryPages` for who is free to play (`freePlayers`). */
export function useFreePlayerPages(input: Omit<QueryInput<'freePlayers'>, 'cursor'>) {
  return usePages('freePlayers', input, (cursor, at) =>
    ask('freePlayers', cursor === null ? input : { ...input, cursor }, at),
  )
}

/**
 * One paged query's pages: `request` asks the page after `cursor`, the first
 * for `null`, from where the cache keeps it (`at`), so a held page offers its tag.
 */
function usePages<Result extends { nextCursor: string | null }>(
  name: PagedQuery,
  input: object,
  request: (cursor: string | null, at: KeptAt) => Promise<Result>,
) {
  const viewer = useViewer().playerId
  const queryKey = keyOf(name, viewer, input)
  const query = useSuspenseInfiniteQuery(
    {
      queryKey,
      queryFn: ({ pageParam }) => request(pageParam, { queryKey, page: pageParam }),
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
  const queryKey = [...keyOf('groupFacts', viewer, input), 'pages'] as const
  return infiniteQueryOptions({
    queryKey,
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      ask('groupFacts', pageParam === null ? input : { ...input, before: pageParam }, {
        queryKey,
        page: pageParam,
      }),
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
  const venues = useMemo(() => venuesOfPages(pages), [pages])
  return {
    days,
    venues,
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

/** Each venue the pages name, once. */
function venuesOfPages(pages: readonly QueryResult<'groupFacts'>[]): Venue[] {
  const byId = new Map<Venue['id'], Venue>()
  for (const page of pages) for (const venue of page.venues) byId.set(venue.id, venue)
  return [...byId.values()]
}

/** The pages read so far, for a read that must not take its page down. */
export type GroupFactsKept =
  | { status: 'waiting' }
  /** The first page failed: draw what is known without it while it is asked again. */
  | { status: 'failed' }
  | {
      status: 'ready'
      days: GroupFactsPages['days']
      venues: GroupFactsPages['venues']
      championships: GroupFactsPages['championships']
      hasMore: boolean
    }

/**
 * Start asking for a group's facts (the first page `useGroupFactsKept` and
 * `useGroupFactsPages` read), without waiting: for a screen whose reads
 * suspend before the one that needs them mounts.
 */
export function useAskFactsAhead(groupId: GroupId): void {
  const viewer = useViewer().playerId
  const options = factsPages(viewer, groupId)
  if (namedQueryClient.getQueryState(options.queryKey) !== undefined) return
  /* A failure is the read's to report when it asks: here it is only let go. */
  namedQueryClient.infiniteQuery(options).catch(() => undefined)
}

/**
 * The same pages as `useGroupFactsPages`, from the same question, for the
 * shell and the home's order: it never suspends or throws. It waits
 * (`waiting`) for the first page, keeps what it read, and after a failure
 * asks again now and then.
 */
export function useGroupFactsKept(groupId: GroupId, asked = true): GroupFactsKept {
  const viewer = useViewer().playerId
  const query = useInfiniteQuery(
    {
      ...factsPages(viewer, groupId),
      /* Not asked: it stays `waiting`, and the caller draws what it holds. */
      enabled: asked,
      refetchInterval: (state) => (state.state.data === undefined ? againEvery() : false),
    },
    namedQueryClient,
  )
  const pages = query.data?.pages
  const days = useMemo(() => pages?.flatMap((page) => page.days) ?? [], [pages])
  const venues = useMemo(() => venuesOfPages(pages ?? []), [pages])
  if (pages === undefined) return query.isError ? { status: 'failed' } : { status: 'waiting' }
  return {
    status: 'ready',
    days,
    venues,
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

/* ------------------------- Confirming a kept answer ------------------------ */

/** What asking a kept answer again found (`confirmKept`). */
export type KeptConfirmed = 'answered' | 'refused' | 'unreachable'

/**
 * Ask the server again for the answer kept under this key (a named answer,
 * a history list's first page, or a narrowed history read whole), offering
 * the `ETag` of a tagged copy held: for what keeps answers on the device
 * (C22.7), so one a reader may no longer have leaves it. `answered`: a 200 or
 * a 304, landed as any answer does (`onNamedAnswer`). `refused`: the server
 * says this reader may not have it (not found, forbidden); the copy leaves
 * the cache, so no screen shows it. `unreachable`: anything else (offline,
 * a server failure, a key that is not one of these); nothing changes. A
 * paged answer is confirmed by its first page and kept as it is when
 * answered. Never throws, shows nothing and reports nothing: the caller
 * decides.
 */
export async function confirmKept(queryKey: readonly unknown[]): Promise<KeptConfirmed> {
  try {
    const client = await import('./named-query-client')
    const asked = askedFor(queryKey, client)
    if (asked === undefined) return 'unreachable'
    await asked()
    return 'answered'
  } catch (error) {
    if (!refusedToReader(error)) return 'unreachable'
    namedQueryClient.removeQueries({ queryKey, exact: true })
    return 'refused'
  }
}

/** Not this reader's: a validation or a server failure is not a refusal. */
function refusedToReader(error: unknown): boolean {
  return (
    error instanceof ApiRequestError && (error.code === 'notFound' || error.code === 'forbidden')
  )
}

type QueryClientModule = typeof NamedQueryClient

function isScreenQuery(name: string): name is ScreenQuery {
  return Object.hasOwn(answeredFrom, name)
}

/** The question a kept key stands for, asked once with no retry; nothing for a key of no known shape. */
function askedFor(
  queryKey: readonly unknown[],
  client: QueryClientModule,
): (() => Promise<unknown>) | undefined {
  const [kind, name] = queryKey
  if (kind === 'named') {
    const pagedKey = queryKey.length === 5 && queryKey[4] === 'pages'
    if (queryKey.length !== 4 && !pagedKey) return undefined
    if (typeof name !== 'string' || !isScreenQuery(name)) return undefined
    return askNamedAgain(name, queryKey[3], queryKey, client)
  }
  if (kind !== 'history') return undefined
  const history = client.historyKeyOf(queryKey)
  if (history === undefined) return undefined
  const { resource, groupId, filter, whole } = history
  /* A slice not asked holds nothing for anyone: there is nothing to confirm. */
  if (whole === false) return () => Promise.resolve()
  if (whole === true) {
    return () =>
      namedQueryClient.query({
        queryKey,
        queryFn: () => everyPage(resource, groupId, filter),
        staleTime: 0,
        retry: false,
      })
  }
  return () =>
    namedQueryClient.infiniteQuery({
      queryKey,
      queryFn: ({ pageParam }: { pageParam: string | null }) =>
        historyPage(resource, groupId, pageParam, filter),
      initialPageParam: firstPage,
      getNextPageParam: (last: HistoryPage<HistoryResource>) => last.next,
      staleTime: 0,
      retry: false,
    })
}

function askNamedAgain(
  name: ScreenQuery,
  input: unknown,
  queryKey: readonly unknown[],
  client: QueryClientModule,
): (() => Promise<unknown>) | undefined {
  if (!client.inputFits(name, input)) return undefined
  /*
   * A paged answer (its pages kept under one key) is confirmed by its first
   * page, asked beside the cache: a single answer must not replace its pages.
   * An answer leaves the copy as it is (a screen asks the rest when shown),
   * so it does not land through `onNamedAnswer`.
   */
  if (pagedAt(queryKey)) return () => ask(name, input)
  return () =>
    namedQueryClient.query({
      queryKey,
      queryFn: () => ask(name, input, { queryKey }),
      staleTime: 0,
      retry: false,
    })
}

/** Whether a named key holds pages: `groupFacts`' (`'pages'` after its input) or `usePages`' lists. */
function pagedAt(queryKey: readonly unknown[]): boolean {
  if (queryKey.length === 5) return true
  const held: unknown = namedQueryClient.getQueryData(queryKey)
  return typeof held === 'object' && held !== null && 'pages' in held
}

/** Every page of a narrowed history; unlike `historySlice`, a refusal is told, not read as nothing. */
async function everyPage(
  resource: HistoryResource,
  groupId: GroupId,
  filter: HistoryFilter,
): Promise<unknown[]> {
  const rows: unknown[] = []
  let before: string | null = firstPage
  do {
    const page: HistoryPage<HistoryResource> = await historyPage(resource, groupId, before, filter)
    rows.push(...page.rows)
    before = page.next
  } while (before !== null)
  return rows
}
