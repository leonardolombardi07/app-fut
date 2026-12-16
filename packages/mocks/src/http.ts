import {
  PhotoWidth,
  actorHeader,
  dryRunParam,
  fileNameHeader,
  photoPixels,
  type SignalsConnection,
} from '@repo/domain'
import { publicChannelParam, readsHeader, readsValue } from '@repo/domain/wire'
import { HttpResponse, delay, http, type HttpHandler } from 'msw'
import {
  type ApiResponse,
  type BodyResponse,
  type MockBackend,
  type StoredFile,
} from '@repo/rules/backend'

function toResponse(response: ApiResponse): Response {
  if (response.status === 204) return new HttpResponse(null, { status: 204 })
  return HttpResponse.json(response.body, { status: response.status })
}

/** A subject read's answer: its body as JSON, whatever its shape. */
function answerOf(response: BodyResponse<unknown>): Response {
  return new HttpResponse(JSON.stringify(response.body), {
    status: response.status,
    headers: { 'content-type': 'application/json' },
  })
}

async function bodyOf(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

/**
 * Mock Service Worker handlers that expose the mock backend at the contract's
 * paths. The same handlers run in the browser (service worker) and under Node
 * (contract tests, server rendering).
 */
export function createHttpHandlers(
  backend: MockBackend,
  options: {
    /** Artificial delay per command, in milliseconds. */
    latency?: () => number
    /**
     * Makes the smaller square of a photo asked for with `w`. Absent (under
     * Node), the photo itself is sent: right, only larger.
     */
    resizePhoto?: (photo: StoredFile, width: PhotoWidth) => Promise<StoredFile>
  } = {},
): HttpHandler[] {
  /* A derived square never changes either: made once per photo and width. */
  const derived = new Map<string, Promise<StoredFile>>()
  return [
    /*
     * Before any answer, as the API does: the polls past their deadline close
     * (`closeDuePolls`), so a read counts them closed. Answering nothing, it
     * passes the request on to the handler of its path.
     */
    http.all('*/api/v1/*', ({ request }) => {
      backend.closeDuePolls(request.headers.get(actorHeader))
    }),
    http.post('*/api/v1/subjects', async ({ request }) =>
      answerOf(await backend.subjects(await bodyOf(request), request.headers.get(actorHeader))),
    ),
    /*
     * No vendor in the prototype: its tabs hear each other through a
     * `BroadcastChannel` (the web app's `signals.ts`), so it answers as the
     * API does where none is configured.
     */
    http.get('*/api/v1/signals', ({ request }) => {
      const onPublicPage = new URL(request.url).searchParams.has(publicChannelParam)
      if (request.headers.get(actorHeader) === null && !onPublicPage) {
        return HttpResponse.json(
          { error: { code: 'unauthenticated', message: 'This needs a signed-in player' } },
          { status: 401 },
        )
      }
      return HttpResponse.json({ vendor: 'none' } satisfies SignalsConnection)
    }),
    http.post('*/api/v1/commands', async ({ request }) => {
      const wait = options.latency?.() ?? 0
      if (wait > 0) await delay(wait)
      return answerOf(
        await backend.executeBatch(await bodyOf(request), request.headers.get(actorHeader)),
      )
    }),
    http.post('*/api/v1/commands/:name', async ({ params, request }) => {
      const wait = options.latency?.() ?? 0
      if (wait > 0) await delay(wait)
      /* Never applied by mistake: the prototype has no dry run, only the real store does. */
      if (new URL(request.url).searchParams.get(dryRunParam) === '1') {
        return HttpResponse.json(
          { error: { code: 'notFound', message: 'The prototype answers no dry run' } },
          { status: 404 },
        )
      }
      let body: unknown
      try {
        body = await request.json()
      } catch {
        body = undefined
      }
      return toResponse(
        backend.execute(String(params.name), body, request.headers.get(actorHeader)),
      )
    }),
    http.post('*/api/v1/queries/:name', async ({ params, request }) => {
      let body: unknown
      try {
        body = await request.json()
      } catch {
        body = undefined
      }
      const input =
        typeof body === 'object' && body !== null && 'input' in body ? body.input : undefined
      const answered = await backend.taggedQuery(
        String(params.name),
        input,
        request.headers.get(actorHeader),
        request.headers.get('if-none-match'),
      )
      const headers: Record<string, string> =
        answered.etag === undefined
          ? {}
          : {
              etag: answered.etag,
              ...(answered.reads === undefined
                ? {}
                : { [readsHeader]: readsValue(answered.reads) }),
            }
      if (answered.status === 304) return new HttpResponse(null, { status: 304, headers })
      return HttpResponse.json(answered.body, { status: answered.status, headers })
    }),
    http.put('*/api/v1/files/:id', async ({ params, request }) => {
      const name = request.headers.get(fileNameHeader)
      return toResponse(
        await backend.upload(
          {
            id: String(params.id),
            groupId: new URL(request.url).searchParams.get('groupId'),
            name: name === null ? null : decodeURIComponent(name),
            contentType: request.headers.get('content-type'),
            bytes: await request.arrayBuffer(),
          },
          request.headers.get(actorHeader),
        ),
      )
    }),
    http.get('*/api/v1/files/:id', async ({ params }) => {
      const file = await backend.download(String(params.id))
      if (!file)
        return toResponse({
          status: 404,
          body: { error: { code: 'notFound', message: 'File not found' } },
        })
      /* A file never changes under its id. */
      return new HttpResponse(file.bytes, {
        headers: {
          'content-type': file.contentType,
          'cache-control': 'private, max-age=31536000, immutable',
        },
      })
    }),
    http.put('*/api/v1/photos/:id', async ({ params, request }) => {
      return toResponse(
        await backend.uploadPhoto(
          {
            id: String(params.id),
            playerId: new URL(request.url).searchParams.get('playerId'),
            contentType: request.headers.get('content-type'),
            bytes: await request.arrayBuffer(),
          },
          request.headers.get(actorHeader),
        ),
      )
    }),
    http.post('*/api/v1/photos/:id/copy', async ({ params, request }) => {
      const query = new URL(request.url).searchParams
      return toResponse(
        await backend.copyPhoto(
          { id: String(params.id), playerId: query.get('playerId'), from: query.get('from') },
          request.headers.get(actorHeader),
        ),
      )
    }),
    http.get('*/api/v1/photos/:id', async ({ params, request }) => {
      const id = String(params.id)
      const whole = await backend.downloadPhoto(id)
      if (!whole)
        return toResponse({
          status: 404,
          body: { error: { code: 'notFound', message: 'Photo not found' } },
        })
      const asked = new URL(request.url).searchParams.get('w')
      const width = PhotoWidth.safeParse(Number(asked))
      if (asked !== null && !width.success)
        return toResponse({
          status: 400,
          body: { error: { code: 'invalid', message: 'w is not one of the photo widths' } },
        })
      const resize = options.resizePhoto
      let photo = whole
      if (width.success && width.data !== photoPixels && resize !== undefined) {
        const key = `${id}:${String(width.data)}`
        const made = derived.get(key) ?? resize(whole, width.data)
        derived.set(key, made)
        photo = await made
      }
      /* A photo never changes under its id: a new picture is a new photo. */
      return new HttpResponse(photo.bytes, {
        headers: {
          'content-type': photo.contentType,
          'cache-control': 'private, max-age=31536000, immutable',
        },
      })
    }),
    http.put('*/api/v1/media/:id', async ({ params, request }) => {
      return toResponse(
        await backend.uploadMedia(
          {
            id: String(params.id),
            groupId: new URL(request.url).searchParams.get('groupId'),
            venueId: new URL(request.url).searchParams.get('venueId'),
            contentType: request.headers.get('content-type'),
            bytes: await request.arrayBuffer(),
          },
          request.headers.get(actorHeader),
        ),
      )
    }),
    http.get('*/api/v1/media/:id', async ({ params, request }) => {
      const file = await backend.downloadMedia(String(params.id))
      if (!file)
        return toResponse({
          status: 404,
          body: { error: { code: 'notFound', message: 'Media not found' } },
        })
      const headers = {
        'content-type': file.contentType,
        'accept-ranges': 'bytes',
        /* A file never changes under its id. */
        'cache-control': 'private, max-age=31536000, immutable',
      }
      /* A video element asks for parts, and cannot seek without them. */
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
      const total = file.bytes.byteLength
      if (!range) {
        return new HttpResponse(file.bytes, {
          headers: { ...headers, 'content-length': String(total) },
        })
      }
      const [, first = '', last = ''] = range
      const start = first === '' ? Math.max(0, total - Number(last)) : Number(first)
      const end = first !== '' && last !== '' ? Math.min(total - 1, Number(last)) : total - 1
      if (start >= total || start > end) {
        return new HttpResponse(null, {
          status: 416,
          headers: { 'content-range': `bytes */${String(total)}` },
        })
      }
      return new HttpResponse(file.bytes.slice(start, end + 1), {
        status: 206,
        headers: {
          ...headers,
          'content-range': `bytes ${String(start)}-${String(end)}/${String(total)}`,
          'content-length': String(end - start + 1),
        },
      })
    }),
    /* The prototype keeps bytes in the browser: it offers no direct upload, so the `PUT`s above are used. */
    http.post('*/api/v1/uploads', () => HttpResponse.json({ direct: null })),
    http.post('*/api/v1/uploads/confirm', () =>
      toResponse({
        status: 404,
        body: { error: { code: 'notFound', message: 'The prototype takes no direct uploads' } },
      }),
    ),
    http.get('*/api/v1/:resource', async ({ params, request }) => {
      const query = new URL(request.url).searchParams
      const subject = query.get('subject')
      /* Whole lists are not answered any more (docs/operations.md, "The old lists"). */
      if (subject === null) {
        return toResponse({
          status: 404,
          body: { error: { code: 'notFound', message: 'No such path' } },
        })
      }
      return answerOf(
        await backend.historyPage(
          String(params.resource),
          {
            subject,
            before: query.get('before'),
            limit: Number(query.get('limit') ?? '50'),
            params: query,
          },
          request.headers.get(actorHeader),
        ),
      )
    }),
  ]
}
