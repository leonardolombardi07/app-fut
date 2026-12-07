import {
  ApiError,
  CommandPreview,
  actorHeader,
  apiPaths,
  dryRunParam,
  queryOutput,
  fileNameHeader,
  photoPixels,
  requestIdHeader,
  resources,
  type ApiErrorCode,
  type AttachmentId,
  type AttachmentType,
  type GroupId,
  type MediaFileId,
  type MediaFileOwner,
  type MediaFileType,
  type PhotoId,
  type PhotoType,
  type PhotoWidth,
  type PlayerId,
  type CommandInput,
  type CommandName,
  type QueryResult,
  type QueryInput,
  type QueryName,
  type ResourceName,
  type Row,
} from '@repo/domain'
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
}

export type CommandOptions = {
  /** Act as this player, or as nobody with `null`, instead of the client's actor. */
  actor?: string | null
  /** Reuse an id to retry the same command safely. */
  commandId?: string
}

export type ApiClient = {
  list: <Name extends ResourceName>(resource: Name) => Promise<Row<Name>[]>
  command: <Name extends CommandName>(
    name: Name,
    input: CommandInput<Name>,
    options?: CommandOptions,
  ) => Promise<void>
  /** Send a file's bytes; the `attachments` row appears under `id`, ready to attach to a command. */
  upload: (input: {
    id: AttachmentId
    groupId: GroupId
    name: string
    contentType: AttachmentType
    bytes: Blob | ArrayBuffer
  }) => Promise<void>
  /** Where a file's bytes are read, for an `<img>` or a link. */
  fileUrl: (id: AttachmentId) => string
  /** Send a player's photo; the `photos` row appears under `id`, ready for a command to set. */
  uploadPhoto: (input: {
    id: PhotoId
    playerId: PlayerId
    contentType: PhotoType
    bytes: Blob | ArrayBuffer
  }) => Promise<void>
  /** Where a photo is read, for an `<img>`: whole, or as the smaller square `width` pixels a side. */
  photoUrl: (id: PhotoId, width?: PhotoWidth) => string
  /** Send a group's or a venue's photo, video or poster; its `mediaFiles` row appears under `id`. */
  uploadMedia: (input: {
    id: MediaFileId
    owner: MediaFileOwner
    contentType: MediaFileType
    bytes: Blob | ArrayBuffer
  }) => Promise<void>
  /** Where a media file is read, for an `<img>` or a `<video>`. */
  mediaUrl: (id: MediaFileId) => string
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

    async upload(input) {
      const actor = options.actor()
      const query = new URLSearchParams({ groupId: input.groupId })
      const response = await send(`${apiPaths.file(input.id)}?${query.toString()}`, {
        method: 'PUT',
        headers: {
          'content-type': input.contentType,
          [fileNameHeader]: encodeURIComponent(input.name),
          ...(actor === undefined ? {} : { [actorHeader]: actor }),
        },
        body: input.bytes,
      })
      if (!response.ok) throw await failure(response)
    },

    fileUrl: (id) => baseUrl + apiPaths.file(id),

    async uploadPhoto(input) {
      const actor = options.actor()
      const query = new URLSearchParams({ playerId: input.playerId })
      const response = await send(`${apiPaths.photo(input.id)}?${query.toString()}`, {
        method: 'PUT',
        headers: {
          'content-type': input.contentType,
          ...(actor === undefined ? {} : { [actorHeader]: actor }),
        },
        body: input.bytes,
      })
      if (!response.ok) throw await failure(response)
    },

    photoUrl: (id, width) =>
      baseUrl +
      apiPaths.photo(id) +
      (width === undefined || width === photoPixels ? '' : `?w=${String(width)}`),

    async uploadMedia(input) {
      const actor = options.actor()
      const { owner } = input
      /* One of the two names whose file it is: a group's, or a venue's. */
      const query = new URLSearchParams(
        owner.kind === 'group' ? { groupId: owner.groupId } : { venueId: owner.venueId },
      )
      const response = await send(`${apiPaths.mediaFile(input.id)}?${query.toString()}`, {
        method: 'PUT',
        headers: {
          'content-type': input.contentType,
          ...(actor === undefined ? {} : { [actorHeader]: actor }),
        },
        body: input.bytes,
      })
      if (!response.ok) throw await failure(response)
    },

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
}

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
      const actor = options.actor()
      const response = await send(apiPaths.query(name), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(actor === undefined ? {} : { [actorHeader]: actor }),
        },
        body: JSON.stringify({ input }),
      })
      if (!response.ok) throw await failure(response)
      const body = z.object({ result: queryOutput(name) }).safeParse(await response.json())
      if (!body.success) {
        throw new ApiRequestError('contract', `The answer to ${name} does not match the contract`)
      }
      return body.data.result
    },
  }
}
