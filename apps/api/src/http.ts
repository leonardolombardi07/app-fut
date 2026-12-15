import {
  ApiError,
  type ChangeFeed,
  CommandBatch,
  Instant,
  Moved,
  SubjectsRequest,
  confirmationHeader,
  dryRunParam,
  fileNameHeader,
  historyFilterOf,
  isHistoryResource,
  heardBy,
  isPublicResource,
  knownToFeed,
  publicChannelAt,
  publicRows,
  readerChannels,
  type ApiErrorCode,
  type BatchOutcome,
  type ResourceName,
  type Row,
  type SignalChannel,
} from '@repo/domain'
import {
  contentTagged,
  isTaggedQuery,
  lookupIn,
  type ApiResponse,
  type QueryResponse,
  type StoredFile,
  type WroteUncut,
} from '@repo/mocks'
import { z } from 'zod'
import {
  changeSeqHeader,
  clientHeader,
  feedVersionParam,
  publicChannelParam,
  publicCompetitionHeader,
  readsHeader,
  readsValue,
} from '@repo/domain/wire'
import { note } from './context'
import { Behind, ensureNotBehind } from './migrations'
import {
  knownOver,
  limitedAnswer,
  limitedResponse,
  overLimit,
  retryAfterIn,
  type LimitKind,
} from './limit'
import { observe } from './observe'
import { callerOf, feedCallerOf } from './channel'
import { FileStoreFailed, s3Place } from './s3'
import { NotConfigured, database } from './sql'
import {
  Importing,
  Outdated,
  StoreUnavailable,
  changesAndMoved,
  changesSince,
  isResource,
  read,
  readFile,
  upload,
} from './store'
import { countServed, countUsage } from './usage'

/*
 * The contract's HTTP paths over the real store: the mapping of `@repo/mocks`
 * `http.ts`, except that the actor comes from the session cookie only, a
 * visitor without a session reads one public championship, and nobody writes
 * without a session.
 */

const noStore = { 'cache-control': 'no-store' }

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...noStore, ...headers },
  })
}

function refusal(status: number, code: ApiErrorCode, message: string): Response {
  note({ outcome: code, refusal: message })
  return json(status, { error: { code, message } })
}

function toResponse(
  response: ApiResponse | QueryResponse,
  headers: Record<string, string> = {},
): Response {
  if (response.status === 204) return new Response(null, { status: 204, headers: noStore })
  if (response.status >= 400) {
    const refused = ApiError.safeParse(response.body)
    if (refused.success) {
      note({ outcome: refused.data.error.code, refusal: refused.data.error.message })
      /* A budget kept past the request's own (`codes-limit.ts`) says when to ask again too. */
      const seconds =
        refused.data.error.code === 'limited' ? retryAfterIn(refused.data.error.message) : undefined
      if (seconds !== undefined) {
        /* Never kept in `store_events`, as `limitedResponse` says: a flood would write a row per request. */
        note({ durable: false })
        return json(response.status, response.body, { ...headers, 'retry-after': String(seconds) })
      }
    }
  }
  return json(response.status, response.body, headers)
}

function signedOut(): Response {
  return refusal(401, 'unauthenticated', 'This needs a signed-in player')
}

/** A file never changes under its id. */
function fileResponse(file: StoredFile, request: Request, ranged: boolean): Response {
  const headers = {
    'content-type': file.contentType,
    'cache-control': 'private, max-age=31536000, immutable',
    /* Drawn as the type it was accepted as, never sniffed into another. */
    'x-content-type-options': 'nosniff',
  }
  const total = file.bytes.byteLength
  const range = ranged ? /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '') : null
  if (!range) {
    return new Response(file.bytes, {
      headers: {
        ...headers,
        'content-length': String(total),
        ...(ranged ? { 'accept-ranges': 'bytes' } : {}),
      },
    })
  }
  /* A video element asks for parts, and cannot seek without them. */
  const [, first = '', last = ''] = range
  const start = first === '' ? Math.max(0, total - Number(last)) : Number(first)
  const end = first !== '' && last !== '' ? Math.min(total - 1, Number(last)) : total - 1
  if (start >= total || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${String(total)}` },
    })
  }
  return new Response(file.bytes.slice(start, end + 1), {
    status: 206,
    headers: {
      ...headers,
      'accept-ranges': 'bytes',
      'content-range': `bytes ${String(start)}-${String(end)}/${String(total)}`,
      'content-length': String(end - start + 1),
    },
  })
}

/** Over the caller's minute for `kind` (`limit.ts`): a 429 to answer, else undefined. */
async function limited(
  request: Request,
  actor: string | null,
  kind: LimitKind,
  weight = 1,
): Promise<Response | undefined> {
  const seconds = await overLimit(request, actor, kind, weight)
  return seconds === null ? undefined : await limitedAnswer(request, seconds)
}

/**
 * A read counted while it runs, so the count adds no wait: over the budget,
 * the read's answer is dropped and the 429 sent instead. The count never
 * throws (`overLimit`); a read that throws is answered as it would be.
 */
async function countedRead(
  request: Request,
  actor: string | null,
  kind: LimitKind,
  work: () => Promise<Response>,
): Promise<Response> {
  /* Refused here a moment ago: neither counted again nor read. */
  const known = knownOver(request, actor, kind)
  if (known !== null) return limitedResponse(known)
  const counting = limited(request, actor, kind)
  const response = await work()
  return (await counting) ?? response
}

const Envelope = z.object({ commandId: z.string() })

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const [first = '', second] = url.pathname
    .replace(/^\/api\/v1\//, '')
    .split('/')
    .map(decodeURIComponent)
  /* The poll asks every second and a half: its session lookup is remembered a while. */
  const polling = first === 'changes' && second === undefined && request.method === 'GET'
  const { actor, channel } = polling ? await feedCallerOf(request) : await callerOf(request)
  const origin = request.headers.get(clientHeader)
  /* Only someone without a session is a visitor: a signed-in player reads as themself. */
  const visiting = actor === null ? request.headers.get(publicCompetitionHeader) : null
  const { method } = request
  note({
    actor,
    caller: actor !== null ? 'member' : visiting !== null ? 'visitor' : 'anonymous',
    channel: channel.kind,
    ...(channel.kind === 'agent' ? { client: channel.client } : {}),
  })
  /* Beside the count of old lists below: this build was serving today (`usage.ts`). */
  await countServed()
  /* Before any read or write of the store: the polls past their deadline close (`polls.ts`). */
  if (first !== 'telemetry') {
    const { closeDuePollsSoon } = await import('./polls')
    await closeDuePollsSoon(actor)
  }

  if (first === 'telemetry' && second === undefined && method === 'POST') {
    /* Open to visitors: a public page's errors matter as much. */
    const { receiveReports } = await import('./telemetry')
    return await receiveReports(request, actor)
  }

  if (first === 'changes' && second === undefined && method === 'GET') {
    if (actor === null && visiting === null) return signedOut()
    return await countedRead(request, actor, 'feed', () =>
      feed(url, actor, visiting, origin, 'sql'),
    )
  }

  if (first === 'subjects' && second === undefined && method === 'POST') {
    if (actor === null) return signedOut()
    return await countedRead(request, actor, 'subjects', () => subjects(request, actor))
  }

  if (first === 'signals' && second === undefined && method === 'GET') {
    /* A visitor listens only on a public page: its channel is anyone's. */
    const shown = url.searchParams.get(publicChannelParam)
    if (actor === null && shown === null) return signedOut()
    return await countedRead(request, actor, 'queries', () => signals(actor, shown, 'sql'))
  }

  if (first === 'commands' && second === undefined && method === 'POST') {
    note({ command: 'batch', durable: true })
    if (actor === null) return signedOut()
    return await batch(request, actor, origin, channel)
  }

  if (first === 'commands' && second !== undefined && method === 'POST') {
    /* No session, no write: invites and guests wait for real sign-in. */
    if (actor === null) {
      note({ command: second, durable: true })
      return signedOut()
    }
    const dry = url.searchParams.get(dryRunParam) === '1'
    note({ command: second, ...(dry ? { dryRun: true } : { durable: true }) })
    /* Before the body is read: a refused request costs no parsing. A dry run is a read. */
    const wait = await limited(request, actor, dry ? 'queries' : 'commands')
    if (wait !== undefined) return wait
    return await command(request, second, actor, origin, channel, dry)
  }
  if (
    second === undefined &&
    method === 'GET' &&
    isResource(first) &&
    !url.searchParams.has('subject')
  ) {
    /*
     * A whole list: only a web build from before the reads by subject asks
     * for one. Counted before anything is refused, by who asks and for what,
     * never by whom (docs/operations.md, "Before the old lists go"). Only a
     * resource's name: a path nobody serves is a scanner, not an old build.
     */
    const caller = actor !== null ? 'member' : visiting !== null ? 'visitor' : 'anonymous'
    await countUsage(`lists:${caller}:${channel.kind}:${first}`)
  }
  return await rest(request, url, first, second, actor, visiting, origin)
}

/** Which keys the asking client's feed parses: 1, the first build's, when it does not say. */
function feedVersionOf(url: URL): number {
  const asked = Number(url.searchParams.get(feedVersionParam) ?? '1')
  return Number.isSafeInteger(asked) && asked > 0 ? asked : 1
}

/**
 * Where the poll and `/signals` learn who listens: the whole-store cache, or
 * SQL alone (`listenerOf` in `subjects.ts`, step 9a of
 * w25-handlers-move.md), so a cold instance answers without loading the
 * store. The routes read SQL (switched on 2026-12-13, owner decision 3);
 * the cache stays callable for the equivalence proofs, and the rows engine
 * always reads it.
 */
export type ListenFrom = 'cache' | 'sql'

/** What `work` answers in SQL, or undefined on the rows engine: then the cache answers. */
async function typedOnly<Result>(work: () => Promise<Result>): Promise<Result | undefined> {
  const { NotTyped } = await import('./subjects')
  try {
    return await work()
  } catch (error) {
    if (error instanceof NotTyped) return undefined
    throw error
  }
}

/** The public channel of the championship an address names, while it is published. */
async function publicChannelOf(
  address: string,
  from: ListenFrom,
): Promise<SignalChannel | undefined> {
  const { rowsDb, visibleRows } = await import('@repo/mocks')
  const candidates =
    from === 'sql'
      ? await typedOnly(async () => (await import('./subjects')).competitionsAt(address))
      : undefined
  if (candidates !== undefined) {
    /* The same pick as over every visible row: the candidates are every row it could pick. */
    const db = rowsDb(
      candidates.map((row) => ({ resource: 'competitions', row })),
      [],
    )
    function picked<Name extends ResourceName>(name: Name): Row<Name>[] {
      return visibleRows(db, name)
    }
    return publicChannelAt(picked, address)
  }
  return (
    await read((_backend, db) => {
      function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
        return visibleRows(db, name)
      }
      return publicChannelAt(visible, address)
    })
  ).result
}

/** Who listens, as the poll cuts by them: their feed scopes and their channels. */
async function listenerOf(
  actor: string,
  from: ListenFrom,
): Promise<{ scopes: string[]; channels: SignalChannel[] }> {
  const { feedScopes, readerOf } = await import('@repo/mocks')
  const reader =
    from === 'sql'
      ? await typedOnly(async () => (await import('./subjects')).listenerOf(actor))
      : undefined
  if (reader !== undefined) return { scopes: feedScopes(reader), channels: readerChannels(reader) }
  return (
    await read((_backend, db) => {
      const found = readerOf(db, actor)
      return { scopes: feedScopes(found), channels: readerChannels(found) }
    })
  ).result
}

/** `GET /changes`: what changed after `since` (`signals.ts` in the web app polls it). */
export async function feed(
  url: URL,
  actor: string | null,
  visiting: string | null,
  origin: string | null,
  from: ListenFrom = 'cache',
): Promise<Response> {
  const asked = url.searchParams.get('since')
  const since = asked === null ? undefined : Number(asked)
  if (since !== undefined && !Number.isSafeInteger(since)) {
    return refusal(400, 'invalid', 'since is not a number')
  }
  /* A member hears of writes to their groups, to themself and to shared rows; a visitor, of every one, filtered by name below. */
  let groups: string[] | null = null
  let channels: SignalChannel[] = []
  if (actor !== null) {
    const found = await listenerOf(actor, from)
    groups = found.scopes
    channels = found.channels
  }
  /* The page's championship: its public head is told to whoever is on its page. */
  const address = url.searchParams.get(publicChannelParam)
  if (address !== null) {
    const shown = await publicChannelOf(address, from)
    if (shown !== undefined) channels = [...channels, shown]
  }
  /* From SQL, what changed and what moved come in one statement (step 9b). */
  const { movedLimit } = await import('./subjects')
  const changes =
    from === 'sql'
      ? await changesAndMoved(
          since,
          origin,
          groups,
          since !== undefined && channels.length > 0 ? movedLimit : null,
        )
      : { ...(await changesSince(since, origin, groups)), moved: null }
  const feed: ChangeFeed = {
    seq: changes.seq,
    epoch: changes.epoch,
    changed: visiting === null ? changes.changed : changes.changed.filter(isPublicResource),
    ...(await movedFor(since, changes.seq, channels, feedVersionOf(url), from, changes.moved)),
  }
  return json(200, feed)
}

/**
 * The subjects that moved after `since`, up to the head the answer names,
 * that this reader hears (section 7): what signals on their channels would
 * have carried. None on a first ask (it only places the cursor) or to one
 * with no channel (a visitor who did not name a public page). `everything`
 * when the store was replaced or too much moved: the device asks "since"
 * for all it holds.
 */
async function movedFor(
  since: number | undefined,
  head: number,
  channels: readonly SignalChannel[],
  feed: number,
  from: ListenFrom,
  /** What moved, already read with the changes; null: read it here. */
  preread: { subject: string; version: number }[] | undefined | null,
): Promise<Pick<ChangeFeed, 'moved' | 'everything'>> {
  if (since === undefined || channels.length === 0) return { moved: [] }
  if (since > head) return { everything: true }
  const { movedBetween } = await import('./subjects')
  const moved = preread === null ? await movedBetween(since, head) : preread
  if (moved === undefined) return { everything: true }
  const parsed = moved.flatMap((one) => {
    const valid = Moved.safeParse(one)
    return valid.success && knownToFeed(valid.data.subject, feed) ? [valid.data] : []
  })
  if (parsed.length === 0) return { moved: [] }
  if (from === 'sql') {
    const { movedLookup } = await import('./subjects')
    return { moved: heardBy(parsed, channels, await movedLookup(parsed)) }
  }
  const heard = (await read((_backend, db) => heardBy(parsed, channels, lookupIn(db)))).result
  return { moved: heard }
}

async function bodyOf(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

function issues(error: z.ZodError): string {
  return error.issues.map((issue) => issue.message).join('; ')
}

/**
 * `GET /signals` (docs/design/data-loading.md section 7): how this page
 * listens, under a token for the channels of the groups the reader is in,
 * their own and the days they were hired for. Never cached: a token is the
 * reader's, and a membership change must reach the next one.
 */
export async function signals(
  actor: string | null,
  address: string | null,
  from: ListenFrom = 'cache',
): Promise<Response> {
  const { adapter, connectionFor } = await import('./signals')
  /* No vendor: the answer is `none` whoever asks, so nothing is read for it. */
  if (adapter() === undefined) return json(200, { vendor: 'none' })
  const reader = actor === null ? null : await readerFor(actor, from)
  const shown = address === null ? undefined : await publicChannelOf(address, from)
  return json(200, await connectionFor(reader, shown, new Date()))
}

/** The reader a token names: their groups, their own channel and their hired days. */
async function readerFor(
  actor: string,
  from: ListenFrom,
): Promise<{ actor: string; groups: Iterable<string>; days: Iterable<string> }> {
  const reader =
    from === 'sql'
      ? await typedOnly(async () => (await import('./subjects')).listenerOf(actor))
      : undefined
  if (reader !== undefined) return reader
  const { readerOf } = await import('@repo/mocks')
  return (await read((_backend, db) => readerOf(db, actor))).result
}

/** `POST /subjects` (docs/design/data-loading.md section 4): whole, or since a version. */
async function subjects(request: Request, actor: string): Promise<Response> {
  const asked = SubjectsRequest.safeParse(await bodyOf(request))
  if (!asked.success) return refusal(400, 'invalid', issues(asked.error))
  const { readSubjects } = await import('./subjects')
  const { answer, seq } = await readSubjects(asked.data, actor)
  return json(200, answer, { [changeSeqHeader]: String(seq) })
}

/**
 * `POST /commands`: the waiting commands of a device, in order, each applied
 * or refused on its own as `POST /commands/{name}` would (section 6), each
 * answered with what it wrote, cut for the sender. A failure of the store
 * stops the batch: the device sends it again and the commands already
 * applied answer as repeats, with an empty `wrote` ("ask since").
 */
async function batch(
  request: Request,
  actor: string,
  origin: string | null,
  channel: Awaited<ReturnType<typeof callerOf>>['channel'],
): Promise<Response> {
  /* One counted before the body is read, so a flood is refused unparsed; the rest once its size is known. */
  const wait = await limited(request, actor, 'commands')
  if (wait !== undefined) return wait
  const sent = CommandBatch.safeParse(await bodyOf(request))
  if (!sent.success) return refusal(400, 'invalid', issues(sent.error))
  const { commands } = sent.data
  if (commands.length > 1) {
    const rest = await limited(request, actor, 'commands', commands.length - 1)
    if (rest !== undefined) return rest
  }
  const { applyCommand } = await import('./agent')
  const outcomes: BatchOutcome[] = []
  const written: WroteUncut[][] = []
  for (const command of commands) {
    let wrote: WroteUncut[] = []
    const answered = await applyCommand(
      command.name,
      { commandId: command.commandId, input: command.input },
      actor,
      origin,
      channel,
      undefined,
      (entries) => {
        wrote = entries
      },
    )
    if (answered.status === 200 || answered.status === 204) {
      outcomes.push({ outcome: 'applied', commandId: command.commandId, wrote: [] })
      written.push(wrote)
    } else {
      outcomes.push({
        outcome: 'refused',
        commandId: command.commandId,
        status: answered.status,
        error: answered.body.error,
      })
      written.push([])
    }
  }
  const { wroteForActor } = await import('./subjects')
  const cut = await wroteForActor(written, actor)
  for (const [index, outcome] of outcomes.entries()) {
    if (outcome.outcome === 'applied') outcome.wrote = cut[index] ?? []
  }
  note({ command: `batch:${String(commands.length)}` })
  return json(200, { outcomes })
}

/** `GET /{resource}?subject=history:<group>`: a page of a group's history (section 4). */
async function historyPage(url: URL, resource: string, actor: string): Promise<Response> {
  const subject = url.searchParams.get('subject') ?? ''
  const limit = Number(url.searchParams.get('limit') ?? '50')
  if (!Number.isSafeInteger(limit)) return refusal(400, 'invalid', 'limit is not a number')
  /* A filter this history does not take is refused: never a page that only looks filtered. */
  const filter = isHistoryResource(resource) ? historyFilterOf(resource, url.searchParams) : {}
  if (filter === undefined) return refusal(400, 'invalid', 'Not a filter this history takes')
  const { readHistoryPage } = await import('./subjects')
  const page = await readHistoryPage(
    resource,
    subject,
    url.searchParams.get('before'),
    limit,
    actor,
    filter,
  )
  if (page.status !== 200) {
    return page.status === 400
      ? refusal(400, 'invalid', 'Not a page of a history subject')
      : refusal(404, 'notFound', 'No such subject')
  }
  return json(200, page.body)
}

/** `POST /commands/{name}`, counted already: applied, or only tried (`dry`). */
async function command(
  request: Request,
  second: string,
  actor: string,
  origin: string | null,
  channel: Awaited<ReturnType<typeof callerOf>>['channel'],
  dry: boolean,
): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    body = undefined
  }
  const envelope = Envelope.safeParse(body)
  const { applyCommand, dryRun } = await import('./agent')
  /* Stores nothing, so not durable. */
  if (dry) return json(200, await dryRun(second, body, actor))
  if (envelope.success) note({ commandId: envelope.data.commandId.slice(0, 100) })
  const confirmation = request.headers.get(confirmationHeader) ?? undefined
  return toResponse(await applyCommand(second, body, actor, origin, channel, confirmation))
}

/** Named queries, files and lists. */
async function rest(
  request: Request,
  url: URL,
  first: string,
  second: string | undefined,
  actor: string | null,
  visiting: string | null,
  origin: string | null,
): Promise<Response> {
  const { method } = request
  if (first === 'queries' && second !== undefined && (method === 'GET' || method === 'POST')) {
    note({ query: second })
    const wait = await limited(request, actor, 'queries')
    if (wait !== undefined) return wait
    let input: unknown
    try {
      if (method === 'GET') {
        const given = url.searchParams.get('input')
        input = given === null ? undefined : JSON.parse(given)
      } else {
        const body: unknown = await request.json()
        input =
          typeof body === 'object' && body !== null && 'input' in body ? body.input : undefined
      }
    } catch {
      return refusal(400, 'invalid', 'The input is not JSON')
    }
    if (actor !== null && isTaggedQuery(second, input)) {
      const { NotTyped, readQuery } = await import('./subjects')
      try {
        const answered = await readQuery(second, input, actor, request.headers.get('if-none-match'))
        note({ queryRead: answered.status === 304 ? 'notModified' : 'answered' })
        const tagged = {
          /* How far the store had got: a page that reads only queries still gets a change cursor. */
          [changeSeqHeader]: String(answered.seq),
          ...(answered.etag === undefined
            ? {}
            : {
                etag: answered.etag,
                ...(answered.reads === undefined
                  ? {}
                  : { [readsHeader]: readsValue(answered.reads) }),
              }),
        }
        if (answered.status === 304) {
          return new Response(null, { status: 304, headers: { ...noStore, ...tagged } })
        }
        return toResponse(answered, tagged)
      } catch (error) {
        /* The rows engine keeps no versions: answered from the loaded store, untagged, as before. */
        if (!(error instanceof NotTyped)) throw error
      }
    }
    const { runQueryAt } = await import('./agent')
    const ran = await runQueryAt(second, input, actor)
    /* A public page's answer, the same for every reader: tagged by its content (`follows`). */
    const answered = await contentTagged(second, ran.result, request.headers.get('if-none-match'))
    const tagged = {
      [changeSeqHeader]: String(ran.seq),
      ...(answered.etag === undefined
        ? {}
        : {
            etag: answered.etag,
            ...(answered.reads === undefined ? {} : { [readsHeader]: readsValue(answered.reads) }),
          }),
    }
    if (answered.status === 304) {
      return new Response(null, { status: 304, headers: { ...noStore, ...tagged } })
    }
    return toResponse(answered, tagged)
  }

  /* A copy of another group's picture, for a Player about to be started from it (`files.ts`). */
  const third = url.pathname.replace(/^\/api\/v1\//, '').split('/')[2]
  if (first === 'photos' && second !== undefined && third === 'copy' && method === 'POST') {
    if (actor === null) return signedOut()
    note({ durable: true })
    const wait = await limited(request, actor, 'uploads')
    if (wait !== undefined) return wait
    const copy = {
      id: second,
      playerId: url.searchParams.get('playerId'),
      from: url.searchParams.get('from'),
    }
    const place = s3Place()
    if (place) {
      const { copyThrough } = await import('./files')
      return await copyThrough(place, copy, actor, origin)
    }
    return toResponse(await upload(origin, (backend) => backend.copyPhoto(copy, actor)))
  }

  if ((first === 'files' || first === 'photos' || first === 'media') && second !== undefined) {
    if (actor === null) return signedOut()
    const id = second
    if (method === 'GET') {
      const { mayReadFile, readerOf } = await import('@repo/mocks')
      const at = Instant.parse(new Date().toISOString())
      const allowed = (
        await read((_backend, db) => mayReadFile(readerOf(db, actor), db, first, id, at))
      ).result
      /* Not told apart from a missing file: whether it exists is not a stranger's to learn. */
      if (!allowed) return refusal(404, 'notFound', 'File not found')
      const file = await readFile(id)
      if (file) return fileResponse(file, request, first === 'media')
      /* Not in Postgres: in the file store, once one is configured (`files.ts`). */
      const place = s3Place()
      if (place) {
        const { redirectToStored } = await import('./files')
        const redirect = await redirectToStored(place, first, id)
        if (redirect) return redirect
      }
      return refusal(404, 'notFound', 'File not found')
    }
    if (method === 'PUT') {
      /* An upload is a write: a refused one is kept, as a refused command is. */
      note({ durable: true })
      /* Before the bytes are read. */
      const wait = await limited(request, actor, 'uploads')
      if (wait !== undefined) return wait
      const contentType = request.headers.get('content-type')
      const bytes = await request.arrayBuffer()
      const query = url.searchParams
      const place = s3Place()
      if (place) {
        const { putThrough } = await import('./files')
        const name = request.headers.get(fileNameHeader)
        const stored = await putThrough(
          place,
          first,
          {
            id,
            groupId: query.get('groupId'),
            venueId: query.get('venueId'),
            playerId: query.get('playerId'),
            name: name === null ? null : decodeURIComponent(name),
            contentType,
          },
          bytes,
          actor,
          origin,
        )
        if (stored) return stored
      }
      if (first === 'files') {
        const name = request.headers.get(fileNameHeader)
        return toResponse(
          await upload(origin, (backend) =>
            backend.upload(
              {
                id,
                groupId: query.get('groupId'),
                name: name === null ? null : decodeURIComponent(name),
                contentType,
                bytes,
              },
              actor,
            ),
          ),
        )
      }
      if (first === 'photos') {
        return toResponse(
          await upload(origin, (backend) =>
            backend.uploadPhoto({ id, playerId: query.get('playerId'), contentType, bytes }, actor),
          ),
        )
      }
      return toResponse(
        await upload(origin, (backend) =>
          backend.uploadMedia(
            {
              id,
              groupId: query.get('groupId'),
              venueId: query.get('venueId'),
              contentType,
              bytes,
            },
            actor,
          ),
        ),
      )
    }
  }

  if (first === 'uploads' && method === 'POST' && (second === undefined || second === 'confirm')) {
    if (actor === null) return signedOut()
    const place = s3Place()
    if (second === undefined) {
      /* No file store: the client sends the bytes through the `PUT`, which is what counts. */
      if (!place) return json(200, { direct: null })
      const wait = await limited(request, actor, 'uploads')
      if (wait !== undefined) return wait
      const { ticket } = await import('./files')
      return await ticket(request, place, actor)
    }
    note({ durable: true })
    if (!place) return refusal(404, 'notFound', 'This API takes no direct uploads')
    /* A write like a command; the upload was counted when it was signed. */
    const wait = await limited(request, actor, 'commands')
    if (wait !== undefined) return wait
    const { confirm } = await import('./files')
    return await confirm(request, place, actor, origin)
  }

  if (second === undefined && method === 'GET' && url.searchParams.has('subject')) {
    if (actor === null) return signedOut()
    return await countedRead(request, actor, 'subjects', () => historyPage(url, first, actor))
  }

  if (second === undefined && method === 'GET') {
    if (actor === null && visiting === null) return signedOut()
    return await countedRead(request, actor, 'lists', () => list(request, first, actor, visiting))
  }

  return refusal(404, 'notFound', 'No such path')
}

/** `GET /{resource}`: the rows the caller may read. */
async function list(
  request: Request,
  first: string,
  actor: string | null,
  visiting: string | null,
): Promise<Response> {
  const { visibleRows } = await import('@repo/mocks')
  if (actor !== null) {
    const { listAsRead, readerOf } = await import('@repo/mocks')
    const at = Instant.parse(new Date().toISOString())
    const { result, seq } = await read((backend, db): ApiResponse => {
      const listed = backend.list(first)
      if (listed.status !== 200 || !isResource(first)) return listed
      const reader = readerOf(db, actor)
      note({ reader: `member:${String(reader.groups.size)}` })
      const own = listAsRead(reader, db, first, at)
      /*
       * Who is a visitor: on a public championship's page (`/c/$address`),
       * someone signed in also reads what a signed-out visitor reads there,
       * on top of their own rows, never instead of them (their own groups
       * stay whole when they go on into the app). Their own copy of a row
       * wins: the visitor's is stripped. That page is published (rule 3).
       */
      const address = request.headers.get(publicCompetitionHeader)
      if (address === null || !isPublicResource(first)) {
        return { status: 200, body: { rows: own } }
      }
      function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
        return visibleRows(db, name)
      }
      const held = new Set<string>(own.map(idOf))
      const added = publicRows(visible, address, first).filter((row) => !held.has(idOf(row)))
      note({ reader: `member:${String(reader.groups.size)}+visitor` })
      return { status: 200, body: { rows: [...own, ...added] } }
    })
    return toResponse(result, { [changeSeqHeader]: String(seq) })
  }
  if (visiting === null) return signedOut()
  note({ reader: 'visitor' })
  const { result, seq } = await read((backend, db): ApiResponse => {
    /* An unknown resource is refused as for anyone else. */
    const listed = backend.list(first)
    if (listed.status !== 200 || !isPublicResource(first)) {
      return listed.status === 200 ? { status: 200, body: { rows: [] } } : listed
    }
    function visible<Name extends ResourceName>(name: Name): Row<Name>[] {
      return visibleRows(db, name)
    }
    return { status: 200, body: { rows: publicRows(visible, visiting, first) } }
  })
  return toResponse(result, { [changeSeqHeader]: String(seq) })
}

/** A row's id; every row the visitor path gives has one. */
function idOf(row: unknown): string {
  return typeof row === 'object' && row !== null && 'id' in row && typeof row.id === 'string'
    ? row.id
    : ''
}

async function answerSafely(request: Request): Promise<Response> {
  try {
    /* Before anything else: without a store nothing here can be answered, not even a refusal. */
    database()
    /* Nor on tables that are not there: one query for an instance's first request, none after. */
    await ensureNotBehind()
    return await answer(request)
  } catch (error) {
    if (error instanceof Behind) {
      note({ outcome: 'behind' })
      return json(503, { error: { code: 'behind', message: error.message } })
    }
    if (error instanceof Importing) {
      note({ outcome: 'unavailable', error })
      return json(503, { error: { code: 'importing', message: error.message } })
    }
    if (error instanceof StoreUnavailable) {
      /* The cache stuck, or the typed tables failing to catch up: health says which. */
      note({ outcome: 'unavailable', error })
      return json(503, { error: { code: 'unavailable', message: error.message } })
    }
    if (error instanceof FileStoreFailed) {
      /* S3 could not be reached or refused the API's own request: nothing was written. */
      note({ outcome: 'unavailable', error })
      return json(503, { error: { code: 'unavailable', message: 'The file store did not answer' } })
    }
    if (error instanceof Outdated) {
      /* Loud instead of lossy: this build would strip fields a newer one wrote. */
      note({ outcome: 'outdated', error })
      return json(503, { error: { code: 'outdated', message: error.message } })
    }
    if (error instanceof NotConfigured) {
      const response = refusal(
        503,
        'notFound',
        'The API has no store: this build runs on the prototype',
      )
      note({ outcome: 'unavailable' })
      return response
    }
    note({ error })
    /* Not one of the contract's refusals: the client treats it as a lost answer and may retry. */
    return json(500, { failed: true })
  }
}

/** Never throws: what goes wrong is answered as a failure. */
export function handleApi(request: Request): Promise<Response> {
  return observe(request, () => answerSafely(request))
}
