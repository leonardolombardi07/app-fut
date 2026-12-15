import { Buffer } from 'node:buffer'
import { createHash, createHmac } from 'node:crypto'

/*
 * The file store on AWS S3 (docs/backend.md, "Files"), signed with AWS
 * Signature Version 4 by hand rather than through the AWS SDK: the API needs
 * five requests (a presigned PUT and GET, HEAD, a ranged GET, a tag removal
 * and a server-side PUT), and the SDK's S3 client with its presigner is some
 * 600 KB of bundle and 70 to 120 ms of import on a cold start, measured; this
 * is a few KB and no import cost. The signing is checked against AWS's own
 * test suite and the SDK's presigner (docs/backend.md, "Files", "Proof").
 */

export type S3Credentials = {
  accessKeyId: string
  secretAccessKey: string
  /** Present for temporary credentials (a role's). */
  sessionToken?: string
}

export type S3Place = {
  bucket: string
  region: string
  /** `https://<bucket>.s3.<region>.amazonaws.com`, or a stand-in's origin (path-style). */
  origin: string
  pathStyle: boolean
  /** A seam: keys from the environment today, a role's temporary credentials later. */
  credentials: () => Promise<S3Credentials>
}

/**
 * The file store, when the environment names one: the bucket and a key that
 * may use it. Unset, files stay in Postgres as before (local, previews).
 * Read per request.
 */
export function s3Place(): S3Place | undefined {
  const bucket = process.env.FILES_S3_BUCKET ?? ''
  const accessKeyId = process.env.FILES_S3_ACCESS_KEY_ID ?? ''
  const secretAccessKey = process.env.FILES_S3_SECRET_ACCESS_KEY ?? ''
  if (bucket === '' || accessKeyId === '' || secretAccessKey === '') return undefined
  const region = process.env.FILES_S3_REGION ?? 'sa-east-1'
  const sessionToken = process.env.FILES_S3_SESSION_TOKEN ?? ''
  const credentials: S3Credentials = {
    accessKeyId,
    secretAccessKey,
    ...(sessionToken === '' ? {} : { sessionToken }),
  }
  /* A stand-in for a rehearsal or a proof; production always talks to AWS. */
  const endpoint =
    process.env.VERCEL_ENV === 'production' ? '' : (process.env.FILES_S3_ENDPOINT ?? '')
  return {
    bucket,
    region,
    origin:
      endpoint === ''
        ? `https://${bucket}.s3.${region}.amazonaws.com`
        : endpoint.replace(/\/+$/, ''),
    pathStyle: endpoint !== '',
    credentials: () => Promise.resolve(credentials),
  }
}

/* ------------------------------ Signature V4 ------------------------------ */

const algorithm = 'AWS4-HMAC-SHA256'
export const unsignedPayload = 'UNSIGNED-PAYLOAD'

export function sha256Hex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}

function hmac(key: Uint8Array | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest()
}

/** RFC 3986 encoding as SigV4 asks: every byte but `A-Z a-z 0-9 - _ . ~` (and `/` in a path). */
export function uriEncode(text: string, keepSlash = false): string {
  let encoded = ''
  for (const byte of Buffer.from(text, 'utf8')) {
    const char = String.fromCharCode(byte)
    if (/[A-Za-z0-9\-_.~]/.test(char) || (keepSlash && char === '/')) encoded += char
    else encoded += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`
  }
  return encoded
}

/** `20130524T000000Z`. */
export function amzDate(at: Date): string {
  return at
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
}

export type Signable = {
  method: string
  /** The canonical URI, already encoded. */
  path: string
  /** Decoded names and values; encoded and sorted here. */
  query: readonly (readonly [string, string])[]
  /** Lowercase names; every one is signed. */
  headers: Readonly<Record<string, string>>
  payloadHash: string
  at: Date
  region: string
  service: string
  secretAccessKey: string
}

export function canonicalRequest(
  request: Omit<Signable, 'at' | 'region' | 'service' | 'secretAccessKey'>,
): {
  text: string
  signedHeaders: string
} {
  const query = request.query
    .map(([name, value]) => [uriEncode(name), uriEncode(value)] as const)
    .sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0))
    .map(([name, value]) => `${name}=${value}`)
    .join('&')
  const names = Object.keys(request.headers).sort()
  const headers = names
    .map((name) => `${name}:${(request.headers[name] ?? '').trim().replace(/ +/g, ' ')}\n`)
    .join('')
  const signedHeaders = names.join(';')
  return {
    text: [request.method, request.path, query, headers, signedHeaders, request.payloadHash].join(
      '\n',
    ),
    signedHeaders,
  }
}

/** The signature of a request, and what goes beside it. */
export function signV4(request: Signable): {
  signature: string
  signedHeaders: string
  scope: string
  stringToSign: string
  canonical: string
} {
  const day = amzDate(request.at).slice(0, 8)
  const scope = `${day}/${request.region}/${request.service}/aws4_request`
  const { text, signedHeaders } = canonicalRequest(request)
  const stringToSign = [algorithm, amzDate(request.at), scope, sha256Hex(text)].join('\n')
  const key = hmac(
    hmac(hmac(hmac(`AWS4${request.secretAccessKey}`, day), request.region), request.service),
    'aws4_request',
  )
  return {
    signature: createHmac('sha256', key).update(stringToSign, 'utf8').digest('hex'),
    signedHeaders,
    scope,
    stringToSign,
    canonical: text,
  }
}

/* --------------------------------- S3 ------------------------------------- */

/** Where an object is, as a path and a host. */
function addressOf(place: S3Place, key: string): { url: URL; path: string } {
  const path = place.pathStyle
    ? `/${uriEncode(place.bucket)}/${uriEncode(key, true)}`
    : `/${uriEncode(key, true)}`
  return { url: new URL(place.origin + path), path }
}

/**
 * A URL that lets its holder make one kind of request until it expires,
 * exactly as signed: every header in `headers` must be sent with the value
 * given (the browser adds `host` and `content-length` itself).
 */
export async function presign(
  place: S3Place,
  request: {
    method: 'GET' | 'PUT'
    key: string
    at: Date
    expiresSeconds: number
    headers?: Readonly<Record<string, string>>
    query?: Readonly<Record<string, string>>
  },
): Promise<string> {
  const credentials = await place.credentials()
  const { url, path } = addressOf(place, request.key)
  const headers = { host: url.host, ...request.headers }
  const day = amzDate(request.at).slice(0, 8)
  const query: [string, string][] = [
    ['X-Amz-Algorithm', algorithm],
    /* As the SDK's presigner sends it: S3 takes the body unhashed. */
    ['X-Amz-Content-Sha256', unsignedPayload],
    ['X-Amz-Credential', `${credentials.accessKeyId}/${day}/${place.region}/s3/aws4_request`],
    ['X-Amz-Date', amzDate(request.at)],
    ['X-Amz-Expires', String(request.expiresSeconds)],
    ['X-Amz-SignedHeaders', Object.keys(headers).sort().join(';')],
    ...(credentials.sessionToken === undefined
      ? []
      : [['X-Amz-Security-Token', credentials.sessionToken] as [string, string]]),
    ...Object.entries(request.query ?? {}),
  ]
  const { signature } = signV4({
    method: request.method,
    path,
    query,
    headers,
    payloadHash: unsignedPayload,
    at: request.at,
    region: place.region,
    service: 's3',
    secretAccessKey: credentials.secretAccessKey,
  })
  const search = [...query, ['X-Amz-Signature', signature] as const]
    .map(([name, value]) => `${uriEncode(name)}=${uriEncode(value)}`)
    .join('&')
  return `${url.origin}${path}?${search}`
}

/** A request the API makes itself, signed in its `Authorization` header. */
export async function s3Fetch(
  place: S3Place,
  request: {
    method: 'GET' | 'HEAD' | 'PUT' | 'DELETE'
    key: string
    query?: Readonly<Record<string, string>>
    headers?: Readonly<Record<string, string>>
    body?: Uint8Array
  },
): Promise<Response> {
  const credentials = await place.credentials()
  const { url, path } = addressOf(place, request.key)
  const at = new Date()
  const payloadHash = sha256Hex(request.body ?? '')
  const headers: Record<string, string> = {
    host: url.host,
    'x-amz-date': amzDate(at),
    'x-amz-content-sha256': payloadHash,
    ...(credentials.sessionToken === undefined
      ? {}
      : { 'x-amz-security-token': credentials.sessionToken }),
    ...request.headers,
  }
  const query = Object.entries(request.query ?? {})
  const { signature, signedHeaders, scope } = signV4({
    method: request.method,
    path,
    query,
    headers,
    payloadHash,
    at,
    region: place.region,
    service: 's3',
    secretAccessKey: credentials.secretAccessKey,
  })
  // fetch sets the host itself and refuses one given.
  const sent = Object.fromEntries(Object.entries(headers).filter(([name]) => name !== 'host'))
  const search = query.map(([name, value]) => `${uriEncode(name)}=${uriEncode(value)}`).join('&')
  try {
    return await fetch(`${url.origin}${path}${search === '' ? '' : `?${search}`}`, {
      method: request.method,
      headers: {
        ...sent,
        authorization: `${algorithm} Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
      ...(request.body === undefined ? {} : { body: request.body }),
      redirect: 'manual',
      signal: AbortSignal.timeout(request.method === 'PUT' ? 60_000 : 10_000),
    })
  } catch (error) {
    throw new FileStoreFailed(
      `${request.method} did not answer: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

/** Raised when the file store could not be reached or answered an error: the request answers 503. */
export class FileStoreFailed extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FileStoreFailed'
  }
}

/** What the store holds under a key, as far as its headers say; `undefined` when nothing is there. */
export async function headObject(
  place: S3Place,
  key: string,
): Promise<{ size: number; contentType: string; uploader: string | null } | undefined> {
  const response = await s3Fetch(place, { method: 'HEAD', key })
  /* A missing key answers 404 only to whoever may list the bucket (the policy grants it on `objects/`); 403 is a fault. */
  if (response.status === 404) return undefined
  if (!response.ok) throw new FileStoreFailed(`HEAD answered ${String(response.status)}`)
  return {
    size: Number(response.headers.get('content-length') ?? '-1'),
    contentType: response.headers.get('content-type') ?? '',
    uploader: response.headers.get('x-amz-meta-uploader'),
  }
}

/** The first bytes of an object, to see what it really is. */
export async function firstBytes(place: S3Place, key: string, count: number): Promise<Uint8Array> {
  const response = await s3Fetch(place, {
    method: 'GET',
    key,
    headers: { range: `bytes=0-${String(count - 1)}` },
  })
  if (response.status !== 206 && response.status !== 200) {
    throw new FileStoreFailed(`GET answered ${String(response.status)}`)
  }
  return new Uint8Array(await response.arrayBuffer()).slice(0, count)
}

/** An object's bytes, whole; `undefined` when nothing is there. */
export async function getObject(place: S3Place, key: string): Promise<Uint8Array | undefined> {
  const response = await s3Fetch(place, { method: 'GET', key })
  if (response.status === 404) return undefined
  if (!response.ok) throw new FileStoreFailed(`GET answered ${String(response.status)}`)
  return new Uint8Array(await response.arrayBuffer())
}

/** Drops every tag, `pending` among them: the lifecycle rule no longer expires the object. */
export async function keepObject(place: S3Place, key: string): Promise<void> {
  const response = await s3Fetch(place, { method: 'DELETE', key, query: { tagging: '' } })
  if (response.status !== 204 && response.status !== 200) {
    throw new FileStoreFailed(`DELETE ?tagging answered ${String(response.status)}`)
  }
}

/** The tag the owner's second lifecycle rule expires by: the photo of a person erased (C27.14). */
export const erasedTag = { key: 'erased', value: '1' } as const

/**
 * Tags an object as an erased person's: the bucket's lifecycle rule on that
 * tag removes it and its old versions within days (docs/owner-setup.md). The
 * API itself never deletes bytes from S3. `false`: there was no such object,
 * already gone; it is safe to ask again.
 */
export async function markObjectErased(place: S3Place, key: string): Promise<boolean> {
  const body = new TextEncoder().encode(
    `<Tagging><TagSet><Tag><Key>${erasedTag.key}</Key><Value>${erasedTag.value}</Value></Tag></TagSet></Tagging>`,
  )
  const response = await s3Fetch(place, {
    method: 'PUT',
    key,
    query: { tagging: '' },
    headers: {
      'content-type': 'application/xml',
      'content-md5': createHash('md5').update(body).digest('base64'),
    },
    body,
  })
  if (response.status === 404) return false
  if (response.status !== 200 && response.status !== 204) {
    throw new FileStoreFailed(`PUT ?tagging answered ${String(response.status)}`)
  }
  return true
}

/**
 * Stores bytes the API holds (a `PUT` through the function, or a file moved
 * out of Postgres). Never over an object already there. Answers whether it
 * stored them: `false` when the key was taken.
 */
export async function putObject(
  place: S3Place,
  request: {
    key: string
    bytes: Uint8Array
    contentType: string
    uploader: string
    pending: boolean
  },
): Promise<boolean> {
  const response = await s3Fetch(place, {
    method: 'PUT',
    key: request.key,
    headers: {
      'content-type': request.contentType,
      'content-length': String(request.bytes.byteLength),
      'if-none-match': '*',
      'x-amz-meta-uploader': request.uploader,
      ...(request.pending ? { 'x-amz-tagging': pendingTag } : {}),
    },
    body: request.bytes,
  })
  if (response.status === 412 || response.status === 409) return false
  if (!response.ok) throw new FileStoreFailed(`PUT answered ${String(response.status)}`)
  return true
}

/** The tag the lifecycle rule expires by: an upload not confirmed within a day is removed. */
export const pendingTag = 'pending=1'
