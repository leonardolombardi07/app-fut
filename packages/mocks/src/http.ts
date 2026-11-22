import { actorHeader } from '@repo/domain'
import { HttpResponse, http, type HttpHandler } from 'msw'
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
export function createHttpHandlers(backend: MockBackend): HttpHandler[] {
  return [
    http.post('*/api/v1/commands/:name', async ({ params, request }) => {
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
    http.get('*/api/v1/:resource', ({ params }) => {
      return toResponse(backend.list(String(params.resource)))
    }),
  ]
}
