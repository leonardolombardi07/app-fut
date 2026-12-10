#!/usr/bin/env node
/*
 * A stand-in for the S3 file store, for `pnpm local` and for proofs: the
 * requests the API and the browser make (docs/backend.md, "Files"), checked
 * as S3 checks them, with objects kept in memory. It never talks to AWS.
 *
 *   node scripts/s3-stand-in.mjs [--port 3399] [--bucket app-fut-files]
 *     [--origins http://localhost:3300,http://localhost:3000]
 *
 * The API is pointed at it with FILES_S3_ENDPOINT=http://localhost:3399 and
 * the same FILES_S3_BUCKET, FILES_S3_ACCESS_KEY_ID and
 * FILES_S3_SECRET_ACCESS_KEY (any made-up values: this file reads them from
 * the environment too). The signature check is written here from the
 * SigV4 specification on its own, apart from `src/s3.ts`, so the one checks
 * the other.
 *
 * What it enforces: a valid signature on every request (in the query or the
 * Authorization header), the credential's key and scope, the URL's expiry,
 * every signed header present with the signed value (content-length included,
 * so the size), the body's SHA-256 when one is signed, `If-None-Match: *`,
 * and CORS for the origins given. What it does not: IAM, bucket policies,
 * encryption, versioning; the lifecycle rule only when asked
 * (`POST /__lifecycle`, which removes every object tagged `pending=1`).
 * `GET /__objects` lists what it holds, unsigned, for a proof to read.
 */

import { Buffer } from 'node:buffer'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { URLSearchParams } from 'node:url'

const args = process.argv.slice(2)
function option(name, fallback) {
  const at = args.indexOf(`--${name}`)
  return at === -1 ? fallback : args[at + 1]
}
const port = Number(option('port', '3399'))
const bucket = option('bucket', process.env.FILES_S3_BUCKET ?? 'app-fut-files')
const region = process.env.FILES_S3_REGION ?? 'sa-east-1'
const keyId = process.env.FILES_S3_ACCESS_KEY_ID ?? ''
const secret = process.env.FILES_S3_SECRET_ACCESS_KEY ?? ''
const origins = new Set(
  option('origins', 'http://localhost:3300,http://localhost:3000').split(',').filter(Boolean),
)
if (keyId === '' || secret === '') {
  console.error('Set FILES_S3_ACCESS_KEY_ID and FILES_S3_SECRET_ACCESS_KEY (made-up values)')
  process.exit(1)
}

/** The headers a browser may send on a direct upload, as the bucket's CORS rule allows. */
const corsHeaders = new Set([
  'content-type',
  'if-none-match',
  'x-amz-meta-uploader',
  'x-amz-tagging',
  'range',
])

/** key -> { bytes, contentType, meta, tags } */
const objects = new Map()

function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}
function hmac(key, data) {
  return createHmac('sha256', key).update(data, 'utf8').digest()
}
function encode(text) {
  return encodeURIComponent(text).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  )
}
function parseCompact(text) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(text ?? '')
  return m
    ? Date.UTC(
        Number(m[1]),
        Number(m[2]) - 1,
        Number(m[3]),
        Number(m[4]),
        Number(m[5]),
        Number(m[6]),
      )
    : NaN
}

class Refused extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** The signature S3 would compute for this request, from what arrived. */
function expectedSignature({
  method,
  rawPath,
  query,
  headers,
  signedHeaders,
  payloadHash,
  date,
  scope,
}) {
  const canonicalQuery = query
    .map(([name, value]) => [encode(name), encode(value)])
    .sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0))
    .map(([name, value]) => `${name}=${value}`)
    .join('&')
  const names = signedHeaders.split(';')
  for (const name of names) {
    if (headers[name] === undefined)
      throw new Refused(403, 'AccessDenied', `Signed header ${name} was not sent`)
  }
  const canonicalHeaders = names
    .map((name) => `${name}:${String(headers[name]).trim().replace(/ +/g, ' ')}\n`)
    .join('')
  const canonical = [
    method,
    rawPath,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')
  const toSign = ['AWS4-HMAC-SHA256', date, scope, sha256(canonical)].join('\n')
  const [day, scopeRegion, service] = scope.split('/')
  const key = hmac(hmac(hmac(hmac(`AWS4${secret}`, day), scopeRegion), service), 'aws4_request')
  return createHmac('sha256', key).update(toSign, 'utf8').digest('hex')
}

function same(a, b) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

function checkScope(credential) {
  const [givenKey, day, scopeRegion, service, terminal] = credential.split('/')
  if (givenKey !== keyId) throw new Refused(403, 'InvalidAccessKeyId', 'Unknown access key')
  if (scopeRegion !== region || service !== 's3' || terminal !== 'aws4_request') {
    throw new Refused(400, 'AuthorizationHeaderMalformed', 'Wrong scope')
  }
  return `${day}/${scopeRegion}/${service}/${terminal}`
}

/** Throws unless the request carries a valid signature; answers the payload hash it signed. */
function authenticate(request, rawPath, pairs, body) {
  const headers = request.headers
  const now = Date.now()
  const params = new Map(pairs)
  if (params.has('X-Amz-Signature')) {
    if (params.get('X-Amz-Algorithm') !== 'AWS4-HMAC-SHA256')
      throw new Refused(400, 'AuthorizationQueryParametersError', 'Algorithm')
    const date = params.get('X-Amz-Date')
    const issued = parseCompact(date)
    const expires = Number(params.get('X-Amz-Expires'))
    if (!Number.isFinite(issued) || !Number.isInteger(expires) || expires < 1 || expires > 604800) {
      throw new Refused(400, 'AuthorizationQueryParametersError', 'Date or expiry')
    }
    if (now < issued - 15 * 60 * 1000)
      throw new Refused(403, 'AccessDenied', 'Request is not valid yet')
    if (now > issued + expires * 1000) throw new Refused(403, 'AccessDenied', 'Request has expired')
    const scope = checkScope(params.get('X-Amz-Credential') ?? '')
    const payloadHash = params.get('X-Amz-Content-Sha256') ?? 'UNSIGNED-PAYLOAD'
    const expected = expectedSignature({
      method: request.method,
      rawPath,
      query: pairs.filter(([name]) => name !== 'X-Amz-Signature'),
      headers,
      signedHeaders: params.get('X-Amz-SignedHeaders') ?? '',
      payloadHash,
      date,
      scope,
    })
    if (!same(expected, params.get('X-Amz-Signature') ?? '')) {
      throw new Refused(
        403,
        'SignatureDoesNotMatch',
        'The request signature we calculated does not match the signature you provided',
      )
    }
    return payloadHash
  }
  const authorization = headers.authorization ?? ''
  const m =
    /^AWS4-HMAC-SHA256 Credential=([^,]+), SignedHeaders=([^,]+), Signature=([0-9a-f]+)$/.exec(
      authorization,
    )
  if (!m) throw new Refused(403, 'AccessDenied', 'Anonymous requests are refused')
  const date = headers['x-amz-date']
  const issued = parseCompact(date)
  if (!Number.isFinite(issued) || Math.abs(now - issued) > 15 * 60 * 1000) {
    throw new Refused(
      403,
      'RequestTimeTooSkewed',
      'The difference between the request time and the current time is too large',
    )
  }
  const scope = checkScope(m[1])
  const payloadHash = headers['x-amz-content-sha256'] ?? ''
  if (payloadHash === '') throw new Refused(400, 'InvalidRequest', 'Missing x-amz-content-sha256')
  if (payloadHash !== 'UNSIGNED-PAYLOAD' && payloadHash !== sha256(body)) {
    throw new Refused(
      400,
      'XAmzContentSHA256Mismatch',
      'The provided x-amz-content-sha256 header does not match what was computed',
    )
  }
  const expected = expectedSignature({
    method: request.method,
    rawPath,
    query: pairs,
    headers,
    signedHeaders: m[2],
    payloadHash,
    date,
    scope,
  })
  if (!same(expected, m[3])) {
    throw new Refused(
      403,
      'SignatureDoesNotMatch',
      'The request signature we calculated does not match the signature you provided',
    )
  }
  return payloadHash
}

const exposed = 'ETag, Content-Range, Accept-Ranges, Content-Length'

/*
 * Two rules, as the bucket's: writes from the app's origins only; reads from
 * any origin, since a read is a signed URL anyway and a CORS request that
 * followed the API's redirect arrives with `Origin: null`.
 */
function corsFor(request) {
  const origin = request.headers.origin
  if (origin === undefined) return {}
  if (request.method === 'GET' || request.method === 'HEAD') {
    return { 'access-control-allow-origin': '*', 'access-control-expose-headers': exposed }
  }
  return origins.has(origin)
    ? {
        'access-control-allow-origin': origin,
        vary: 'Origin',
        'access-control-expose-headers': exposed,
      }
    : {}
}

function errorXml(code, message) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Error><Code>${code}</Code><Message>${message}</Message></Error>`
}

function tagsOf(text) {
  return Object.fromEntries(new URLSearchParams(text ?? '').entries())
}

async function readBody(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  return Buffer.concat(chunks)
}

const server = createServer(async (request, response) => {
  const cors = corsFor(request)
  function send(status, headers = {}, body) {
    response.writeHead(status, { ...cors, ...headers })
    response.end(body)
  }
  try {
    const [rawPath, rawQuery = ''] = (request.url ?? '/').split('?')
    const pairs =
      rawQuery === ''
        ? []
        : rawQuery.split('&').map((pair) => {
            const at = pair.indexOf('=')
            const name = at === -1 ? pair : pair.slice(0, at)
            const value = at === -1 ? '' : pair.slice(at + 1)
            return [decodeURIComponent(name), decodeURIComponent(value.replace(/\+/g, '%20'))]
          })

    if (rawPath === '/__objects' && request.method === 'GET') {
      const list = [...objects].map(([key, object]) => ({
        key,
        size: object.bytes.length,
        contentType: object.contentType,
        meta: object.meta,
        tags: object.tags,
        sha256: sha256(object.bytes),
      }))
      return send(200, { 'content-type': 'application/json' }, JSON.stringify(list, null, 2))
    }
    if (rawPath === '/__lifecycle' && request.method === 'POST') {
      const removed = []
      for (const [key, object] of objects) {
        if (object.tags.pending === '1') {
          objects.delete(key)
          removed.push(key)
        }
      }
      return send(200, { 'content-type': 'application/json' }, JSON.stringify({ removed }))
    }

    if (request.method === 'OPTIONS') {
      const origin = request.headers.origin
      const method = request.headers['access-control-request-method']
      const asked = (request.headers['access-control-request-headers'] ?? '')
        .split(',')
        .map((name) => name.trim().toLowerCase())
        .filter(Boolean)
      const reading = method === 'GET' || method === 'HEAD'
      if (
        !origin ||
        (!reading && !origins.has(origin)) ||
        !['GET', 'PUT', 'HEAD'].includes(method) ||
        !asked.every((name) => corsHeaders.has(name))
      ) {
        console.log(`preflight refused: ${String(origin)} ${String(method)} [${asked.join(', ')}]`)
        return send(
          403,
          { 'content-type': 'application/xml' },
          errorXml('AccessForbidden', 'CORSResponse: This CORS request is not allowed.'),
        )
      }
      return send(200, {
        'access-control-allow-origin': reading ? '*' : origin,
        'access-control-allow-methods': reading ? 'GET, HEAD' : 'PUT',
        'access-control-allow-headers': asked.join(', '),
        'access-control-max-age': '3000',
        vary: 'Origin',
      })
    }

    const prefix = `/${bucket}/`
    if (!rawPath.startsWith(prefix))
      throw new Refused(404, 'NoSuchBucket', 'The specified bucket does not exist')
    const key = decodeURIComponent(rawPath.slice(prefix.length))
    const body = request.method === 'PUT' ? await readBody(request) : Buffer.alloc(0)
    if (
      request.headers['content-length'] !== undefined &&
      Number(request.headers['content-length']) !== body.length &&
      request.method === 'PUT'
    ) {
      throw new Refused(400, 'IncompleteBody', 'The body is not the length its header says')
    }
    authenticate(request, rawPath, pairs, body)
    const params = new Map(pairs)
    const object = objects.get(key)

    if (request.method === 'DELETE' && params.has('tagging')) {
      if (!object) throw new Refused(404, 'NoSuchKey', 'The specified key does not exist.')
      object.tags = {}
      return send(204)
    }
    if (request.method === 'PUT') {
      if (request.headers['if-none-match'] === '*' && object) {
        throw new Refused(
          412,
          'PreconditionFailed',
          'At least one of the pre-conditions you specified did not hold',
        )
      }
      const meta = {}
      for (const [name, value] of Object.entries(request.headers)) {
        if (name.startsWith('x-amz-meta-')) meta[name.slice('x-amz-meta-'.length)] = value
      }
      objects.set(key, {
        bytes: body,
        contentType: request.headers['content-type'] ?? 'binary/octet-stream',
        meta,
        tags: tagsOf(request.headers['x-amz-tagging']),
      })
      console.log(
        `stored ${key}: ${String(body.length)} bytes, ${String(request.headers['content-type'])}, tags ${String(request.headers['x-amz-tagging'] ?? '-')}`,
      )
      return send(200, { etag: `"${sha256(body).slice(0, 32)}"` })
    }
    if (request.method === 'HEAD' || request.method === 'GET') {
      if (!object) throw new Refused(404, 'NoSuchKey', 'The specified key does not exist.')
      const headers = {
        'content-type': params.get('response-content-type') ?? object.contentType,
        'accept-ranges': 'bytes',
        etag: `"${sha256(object.bytes).slice(0, 32)}"`,
        ...(params.has('response-cache-control')
          ? { 'cache-control': params.get('response-cache-control') }
          : {}),
        ...Object.fromEntries(
          Object.entries(object.meta).map(([name, value]) => [`x-amz-meta-${name}`, value]),
        ),
      }
      const total = object.bytes.length
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '')
      if (range && request.method === 'GET') {
        const start = range[1] === '' ? Math.max(0, total - Number(range[2])) : Number(range[1])
        const end =
          range[1] !== '' && range[2] !== '' ? Math.min(total - 1, Number(range[2])) : total - 1
        if (start >= total || start > end)
          throw new Refused(416, 'InvalidRange', 'The requested range is not satisfiable')
        return send(
          206,
          {
            ...headers,
            'content-range': `bytes ${String(start)}-${String(end)}/${String(total)}`,
            'content-length': String(end - start + 1),
          },
          object.bytes.subarray(start, end + 1),
        )
      }
      return send(
        200,
        { ...headers, 'content-length': String(total) },
        request.method === 'HEAD' ? undefined : object.bytes,
      )
    }
    throw new Refused(
      405,
      'MethodNotAllowed',
      'The specified method is not allowed against this resource.',
    )
  } catch (error) {
    if (error instanceof Refused) {
      console.log(
        `refused ${request.method} ${request.url?.split('?')[0]}: ${error.status} ${error.code} (${error.message})`,
      )
      if (request.method === 'HEAD') return send(error.status)
      return send(
        error.status,
        { 'content-type': 'application/xml' },
        errorXml(error.code, error.message),
      )
    }
    console.error(error)
    return send(
      500,
      { 'content-type': 'application/xml' },
      errorXml('InternalError', 'We encountered an internal error.'),
    )
  }
})

server.listen(port, () => {
  console.log(
    `S3 stand-in on http://localhost:${String(port)}, bucket ${bucket}, region ${region}; CORS for ${[...origins].join(', ')}`,
  )
})
