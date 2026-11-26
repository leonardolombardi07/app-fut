import { actorHeader, fileNameHeader } from '@repo/domain'
import { HttpResponse, delay, http, type HttpHandler } from 'msw'
import { type ApiResponse, type MockBackend } from './backend'

function toResponse(response: ApiResponse): Response {
  if (response.status === 204) return new HttpResponse(null, { status: 204 })
  return HttpResponse.json(response.body, { status: response.status })
}

/**
 * Mock Service Worker handlers that expose the mock backend at the contract's
 * paths. The same handlers run in the browser (service worker) and under Node
 * (contract tests, server rendering).
 */
export function createHttpHandlers(
  backend: MockBackend,
  options: { /** Artificial delay per command, in milliseconds. */ latency?: () => number } = {},
): HttpHandler[] {
  return [
    http.post('*/api/v1/commands/:name', async ({ params, request }) => {
      const wait = options.latency?.() ?? 0
      if (wait > 0) await delay(wait)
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
    http.get('*/api/v1/:resource', ({ params }) => {
      return toResponse(backend.list(String(params.resource)))
    }),
  ]
}
