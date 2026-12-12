import {
  ApiError,
  BatchOutcome,
  CommandPreview,
  SubjectsAnswer,
  UploadTicket,
  actorHeader,
  apiPaths,
  dryRunParam,
  queryOutput,
  fileNameHeader,
  photoPixels,
  requestIdHeader,
  resources,
  subjectKey,
  type ApiErrorCode,
  type HistoryFilter,
  type HistoryResource,
  type AttachmentId,
  type MediaFileId,
  type PhotoId,
  type PhotoWidth,
  type PlayerId,
  type CommandInput,
  type DirectUpload,
  type UploadDeclaration,
  type CommandName,
  type QueryResult,
  type QueryInput,
  type QueryName,
  type ResourceName,
  type Row,
  type CommandBatch,
  type SubjectsRequest,
} from '@repo/domain'
import { readsHeader, readsOf } from '@repo/domain/wire'
import { z } from 'zod'

/** A request the API refused, or a response that broke the contract. */
export class ApiRequestError extends Error {
  constructor(
    /** `network` when no valid response arrived; `contract` when the response had the wrong shape. */
    readonly code: ApiErrorCode | 'network' | 'contract',
    message: string,
    readonly status?: number,
    /** The request's id, when one is known: its first characters are what a failure notice shows. */
    readonly requestId?: string,
    /** For `limited`: the seconds the API asked to wait (`Retry-After`), when it said. */
    readonly retryAfter?: number,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

/** The id a `fetch` that threw had sent, if the client's `fetch` put one on its error. */
function requestIdOf(error: unknown): string | undefined {
  return error instanceof Error && 'requestId' in error && typeof error.requestId === 'string'
    ? error.requestId
    : undefined
}

export type ApiClientOptions = {
  /** Origin of the API, without a trailing slash. Empty for same-origin. */
  baseUrl?: string
  fetch?: typeof fetch
  /** The current actor, read at call time. Replaced by a session cookie with the real API. */
  actor: () => string | undefined
  /** A new unique id per command, so a retry can be recognised. */
  newCommandId: () => string
  /**
   * Sends a file's bytes straight to the file store, exactly as the API
   * signed it, and resolves to the store's status; rejects when no answer
   * came or `signal` aborted it. Never through `fetch` above: the store is
   * another origin and takes no header it did not sign. Unset, the global
   * `fetch` does it, with no progress.
   */
  sendDirect?: SendDirect
}

/** What sends a direct upload (`ApiClientOptions.sendDirect`). `progress` is from 0 to 1. */
export type SendDirect = (
  direct: DirectUpload,
  bytes: Blob | ArrayBuffer,
  progress?: (fraction: number) => void,
  signal?: AbortSignal,
) => Promise<number>

async function sendDirectByFetch(
  ...[direct, bytes, , signal]: Parameters<SendDirect>
): Promise<number> {
  const response = await fetch(direct.url, {
    method: direct.method,
    headers: direct.headers,
    body: bytes,
    ...(signal === undefined ? {} : { signal }),
  })
  return response.status
}

export type CommandOptions = {
  /** Act as this player, or as nobody with `null`, instead of the client's actor. */
  actor?: string | null
  /** Reuse an id to retry the same command safely. */
  commandId?: string
}

/** A page of a group's history: newest first, and where the next one starts (`null`: none). */
export type HistoryPage<Name extends HistoryResource> = { rows: Row<Name>[]; next: string | null }

const BatchAnswer = z.object({ outcomes: z.array(BatchOutcome) })

export type ApiClient = {
  list: <Name extends ResourceName>(resource: Name) => Promise<Row<Name>[]>
  /**
   * Subjects whole or "since" what the device holds, each at one version, in
   * one request (`POST /api/v1/subjects`, docs/design/data-loading.md section
   * 4). Rows come as the wire carries them: the device checks each against its
   * resource's schema, dropping one that fails rather than the subject.
   */
  subjects: (request: SubjectsRequest, signal?: AbortSignal) => Promise<SubjectsAnswer>
  /**
   * The waiting commands of a device in one request (`POST /api/v1/commands`),
   * in order, each applied or refused on its own and answered with what it
   * wrote (docs/design/data-loading.md section 6). Throws `ApiRequestError`
   * only when the batch as a whole got no answer or was refused.
   */
  commands: (batch: CommandBatch, signal?: AbortSignal) => Promise<BatchOutcome[]>
  /**
   * A page of a group's history (`GET /{resource}?subject=history:<group>`),
   * cut as the history subject is for the caller; `before` is the `next` of
   * the page before, absent for the first; `filter` narrows it to what one
   * player, day, championship, match or reviewer is in.
   */
  historyPage: <Name extends HistoryResource>(
    resource: Name,
    groupId: string,
    before?: string,
    filter?: HistoryFilter,
  ) => Promise<HistoryPage<Name>>
  command: <Name extends CommandName>(
    name: Name,
    input: CommandInput<Name>,
    options?: CommandOptions,
  ) => Promise<void>
  /*
   * An upload, step by step (docs/backend.md, "Files"), so the app can pace,
   * retry and cancel each step on its own. Every step is idempotent on the
   * declared id: a step tried again after an unknown outcome writes no
   * second row. Each makes one request and throws `ApiRequestError`.
   */
  /**
   * Step 1: where to send the bytes, or `null` to send them through the
   * API (`putUpload`), as an API with no file store, or one from before
   * direct uploads (404), says. Counted as an upload where it signs one.
   */
  uploadTicket: (declared: UploadDeclaration, signal?: AbortSignal) => Promise<DirectUpload | null>
  /**
   * Step 2 of a direct upload: the bytes to the file store. A 412 (the key
   * is taken, by an earlier try that got no answer) counts as sent: the
   * confirmation checks it is this file. Throws `network` with the store's
   * status when it refused or failed.
   */
  sendUpload: (
    direct: DirectUpload,
    bytes: Blob | ArrayBuffer,
    options?: { progress?: (fraction: number) => void; signal?: AbortSignal },
  ) => Promise<void>
  /** Step 3 of a direct upload: the row, once the API has looked at the stored bytes. Counted as a command. */
  confirmUpload: (declared: UploadDeclaration, signal?: AbortSignal) => Promise<void>
  /** The bytes through the API's `PUT`, where there is no direct upload: the row in one step. Counted as an upload. */
  putUpload: (
    declared: UploadDeclaration,
    bytes: Blob | ArrayBuffer,
    signal?: AbortSignal,
  ) => Promise<void>
  /**
   * A copy of the picture `from` shows, as a new photo `id` of the Player
   * `playerId` about to be added (then `addPlayers` with `photo: id`): new
   * bytes, sharing nothing with the original. Idempotent on `id`. Counted as
   * an upload.
   */
  copyPhoto: (input: { id: PhotoId; playerId: PlayerId; from: PlayerId }) => Promise<void>
  /** Where a file's bytes are read, for an `<img>` or a link. */
  fileUrl: (id: AttachmentId) => string
  /** Where a photo is read, for an `<img>`: whole, or as the smaller square `width` pixels a side. */
  photoUrl: (id: PhotoId, width?: PhotoWidth) => string
  /** Where a media file is read, for an `<img>` or a `<video>`. */
  mediaUrl: (id: MediaFileId) => string
}

/** `Retry-After` in seconds, when the answer has one a client can use. */
function retryAfterOf(response: Response): number | undefined {
  const header = response.headers.get('retry-after')
  const seconds = header === null ? Number.NaN : Number(header)
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined
}

async function failure(response: Response): Promise<ApiRequestError> {
  let body: unknown
  try {
    body = await response.json()
  } catch {
    body = undefined
  }
  const parsed = ApiError.safeParse(body)
  const requestId = response.headers.get(requestIdHeader) ?? undefined
  return parsed.success
    ? new ApiRequestError(
        parsed.data.error.code,
        parsed.data.error.message,
        response.status,
        requestId,
        response.status === 429 ? retryAfterOf(response) : undefined,
      )
    : new ApiRequestError(
        'contract',
        `Unexpected response (${response.status})`,
        response.status,
        requestId,
      )
}

function sender(options: ApiClientOptions): (path: string, init: RequestInit) => Promise<Response> {
  const baseUrl = options.baseUrl ?? ''
  return async function send(path, init) {
    const doFetch = options.fetch ?? fetch
    try {
      return await doFetch(baseUrl + path, init)
    } catch (error) {
      throw new ApiRequestError(
        'network',
        error instanceof Error ? error.message : 'Network error',
        undefined,
        requestIdOf(error),
      )
    }
  }
}

/** The typed client for the contract in @repo/domain. The only way the UI reaches the API. */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const baseUrl = options.baseUrl ?? ''
  const send = sender(options)
  const sendDirect = options.sendDirect ?? sendDirectByFetch

  function postJson(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
    const actor = options.actor()
    return send(path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(actor === undefined ? {} : { [actorHeader]: actor }),
      },
      body: JSON.stringify(body),
      ...(signal === undefined ? {} : { signal }),
    })
  }

  /** Where the old `PUT` sends a declared file, and what it says about it beside the bytes. */
  function putTarget(declared: UploadDeclaration): {
    path: string
    headers: Record<string, string>
  } {
    if (declared.kind === 'file') {
      const query = new URLSearchParams({ groupId: declared.groupId })
      return {
        path: `${apiPaths.file(declared.id)}?${query.toString()}`,
        headers: { [fileNameHeader]: encodeURIComponent(declared.name) },
      }
    }
    if (declared.kind === 'photo') {
      const query = new URLSearchParams({ playerId: declared.playerId })
      return { path: `${apiPaths.photo(declared.id)}?${query.toString()}`, headers: {} }
    }
    /* One of the two names whose file it is: a group's, or a venue's. */
    const { owner } = declared
    const query = new URLSearchParams(
      owner.kind === 'group' ? { groupId: owner.groupId } : { venueId: owner.venueId },
    )
    return { path: `${apiPaths.mediaFile(declared.id)}?${query.toString()}`, headers: {} }
  }

  return {
    async list(resource) {
      const response = await send(apiPaths.resource(resource), { method: 'GET' })
      if (!response.ok) throw await failure(response)
      const body = z.object({ rows: z.array(resources[resource]) }).safeParse(await response.json())
      if (!body.success) {
        throw new ApiRequestError('contract', `Rows of ${resource} do not match the contract`)
      }
      return body.data.rows
    },

    async subjects(request, signal) {
      const response = await postJson(apiPaths.subjects, request, signal)
      if (!response.ok) throw await failure(response)
      const body = SubjectsAnswer.safeParse(await response.json())
      if (!body.success) {
        throw new ApiRequestError('contract', 'The subjects answer does not match the contract')
      }
      return body.data
    },

    async commands(batch, signal) {
      const response = await postJson(apiPaths.commands, batch, signal)
      if (!response.ok) throw await failure(response)
      const body = BatchAnswer.safeParse(await response.json())
      if (!body.success) {
        throw new ApiRequestError('contract', 'The command batch answer does not match the contract')
      }
      return body.data.outcomes
    },

    async historyPage(resource, groupId, before, filter = {}) {
      const query = new URLSearchParams({ subject: subjectKey('history', groupId) })
      if (before !== undefined) query.set('before', before)
      for (const [key, value] of Object.entries(filter)) query.set(key, value)
      /* Read as the reader: the cut is theirs, and the prototype knows them only by this header. */
      const actor = options.actor()
      const response = await send(`${apiPaths.resource(resource)}?${query.toString()}`, {
        method: 'GET',
        ...(actor === undefined ? {} : { headers: { [actorHeader]: actor } }),
      })
      if (!response.ok) throw await failure(response)
      const body = z
        .object({ rows: z.array(resources[resource]), next: z.string().nullable() })
        .safeParse(await response.json())
      if (!body.success) {
        throw new ApiRequestError('contract', `A page of ${resource} does not match the contract`)
      }
      return body.data
    },

    async command(name, input, overrides) {
      const actor = overrides?.actor === undefined ? options.actor() : overrides.actor
      const response = await send(apiPaths.command(name), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(actor === undefined || actor === null ? {} : { [actorHeader]: actor }),
        },
        body: JSON.stringify({
          commandId: overrides?.commandId ?? options.newCommandId(),
          input,
        }),
      })
      if (!response.ok) throw await failure(response)
    },

    async uploadTicket(declared, signal) {
      const response = await postJson(apiPaths.uploads, declared, signal)
      if (response.status === 404) return null
      if (!response.ok) throw await failure(response)
      const ticket = UploadTicket.safeParse(await response.json())
      if (!ticket.success)
        throw new ApiRequestError('contract', 'The upload ticket does not match the contract')
      return ticket.data.direct
    },

    async sendUpload(direct, bytes, sending) {
      let status: number
      try {
        status = await sendDirect(direct, bytes, sending?.progress, sending?.signal)
      } catch (error) {
        throw new ApiRequestError(
          'network',
          error instanceof Error ? error.message : 'The file store did not answer',
        )
      }
      if ((status < 200 || status > 299) && status !== 412) {
        throw new ApiRequestError('network', `The file store answered ${String(status)}`, status)
      }
    },

    async confirmUpload(declared, signal) {
      const response = await postJson(apiPaths.uploadConfirm, declared, signal)
      if (!response.ok) throw await failure(response)
    },

    async putUpload(declared, bytes, signal) {
      const actor = options.actor()
      const target = putTarget(declared)
      const response = await send(target.path, {
        method: 'PUT',
        headers: {
          'content-type': declared.contentType,
          ...target.headers,
          ...(actor === undefined ? {} : { [actorHeader]: actor }),
        },
        body: bytes,
        ...(signal === undefined ? {} : { signal }),
      })
      if (!response.ok) throw await failure(response)
    },

    async copyPhoto({ id, playerId, from }) {
      const actor = options.actor()
      const query = new URLSearchParams({ playerId, from })
      const response = await send(`${apiPaths.photoCopy(id)}?${query.toString()}`, {
        method: 'POST',
        ...(actor === undefined ? {} : { headers: { [actorHeader]: actor } }),
      })
      if (!response.ok) throw await failure(response)
    },

    fileUrl: (id) => baseUrl + apiPaths.file(id),

    photoUrl: (id, width) =>
      baseUrl +
      apiPaths.photo(id) +
      (width === undefined || width === photoPixels ? '' : `?w=${String(width)}`),

    mediaUrl: (id) => baseUrl + apiPaths.mediaFile(id),
  }
}

/**
 * Named queries and dry runs: what an agent or another program reads and
 * checks with. Apart from `createApiClient` so the app, which reads through
 * its live collections, does not load every query's schema.
 */
export type QueryClient = {
  /** Run a command under the same rules and store nothing: whether it would be accepted, and what it would change. */
  preview: <Name extends CommandName>(
    name: Name,
    input: CommandInput<Name>,
    options?: CommandOptions,
  ) => Promise<CommandPreview>
  /** A named query, answered as the actor may see it. */
  query: <Name extends QueryName>(name: Name, input: QueryInput<Name>) => Promise<QueryResult<Name>>
  /**
   * The same, for a device that keeps answers: it sends the `ETag` it holds
   * and is told `held` when that answer is still current, and each answer
   * says what it was read from (`readsHeader`), so the device knows when to
   * ask again (docs/design/data-loading.md section 17).
   */
  queryTagged: <Name extends QueryName>(
    name: Name,
    input: QueryInput<Name>,
    holds?: string,
  ) => Promise<TaggedAnswer<QueryResult<Name>>>
}

/** What a tagged answer was read from: its subjects, anything (`*`), or unknown (untagged). */
export type AnswerReads = readonly string[] | 'everything' | undefined

/** A named answer and its tag, or "the answer you hold is current". */
export type TaggedAnswer<Result> =
  | { kind: 'answer'; result: Result; etag: string | undefined; reads: AnswerReads }
  | { kind: 'held'; etag: string; reads: AnswerReads }

export function createQueryClient(options: ApiClientOptions): QueryClient {
  const send = sender(options)
  return {
    async preview(name, input, overrides) {
      const actor = overrides?.actor === undefined ? options.actor() : overrides.actor
      const response = await send(`${apiPaths.command(name)}?${dryRunParam}=1`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(actor === undefined || actor === null ? {} : { [actorHeader]: actor }),
        },
        body: JSON.stringify({
          commandId: overrides?.commandId ?? options.newCommandId(),
          input,
        }),
      })
      if (!response.ok) throw await failure(response)
      const body = CommandPreview.safeParse(await response.json())
      if (!body.success) {
        throw new ApiRequestError('contract', `The dry run of ${name} does not match the contract`)
      }
      return body.data
    },

    async query(name, input) {
      const answered = await queryTagged(name, input)
      /* Nothing was held, so nothing can be told current. */
      if (answered.kind === 'held') {
        throw new ApiRequestError('contract', `The answer to ${name} came without a body`)
      }
      return answered.result
    },

    queryTagged,
  }

  async function queryTagged<Name extends QueryName>(
    name: Name,
    input: QueryInput<Name>,
    holds?: string,
  ): Promise<TaggedAnswer<QueryResult<Name>>> {
    const actor = options.actor()
    const response = await send(apiPaths.query(name), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(actor === undefined ? {} : { [actorHeader]: actor }),
        ...(holds === undefined ? {} : { 'if-none-match': holds }),
      },
      body: JSON.stringify({ input }),
    })
    const etag = response.headers.get('etag') ?? undefined
    const reads = readsOf(response.headers.get(readsHeader))
    if (response.status === 304 && holds !== undefined) {
      return { kind: 'held', etag: etag ?? holds, reads }
    }
    if (!response.ok) throw await failure(response)
    const body = z.object({ result: queryOutput(name) }).safeParse(await response.json())
    if (!body.success) {
      throw new ApiRequestError('contract', `The answer to ${name} does not match the contract`)
    }
    return { kind: 'answer', result: body.data.result, etag, reads }
  }
}
