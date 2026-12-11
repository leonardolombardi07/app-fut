import { observe } from './observe'
import { discovery, jwks } from './signals'

/*
 * `/api/signals/*`: the API as the issuer of signal tokens (`signals.ts`).
 * The vendor fetches the discovery document, then the keys, to check a
 * page's token; nothing here is secret. Cached a while: a key is rotated by
 * publishing the next one beside the old (`SIGNALS_KEY_PREVIOUS`).
 */

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': status === 200 ? 'public, max-age=300' : 'no-store',
    },
  })
}

export async function handleSignals(request: Request): Promise<Response> {
  return await observe(request, async () => {
    const path = new URL(request.url).pathname
    if (path === '/api/signals/jwks') return json(200, await jwks())
    if (path === '/api/signals/.well-known/openid-configuration') {
      const document = discovery()
      return document === undefined ? json(404, { error: 'No issuer here' }) : json(200, document)
    }
    return json(404, { error: 'Not found' })
  })
}
