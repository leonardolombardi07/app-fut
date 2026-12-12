import { Buffer } from 'node:buffer'
import {
  UploadDeclaration,
  maxUploadBytes,
  type ApiErrorCode,
  type DirectUpload,
  type ResourceName,
} from '@repo/domain'
import { type ApiResponse, type PhotoCopy } from '@repo/mocks'
import { note } from './context'
import {
  FileStoreFailed,
  firstBytes,
  getObject,
  headObject,
  keepObject,
  pendingTag,
  presign,
  putObject,
  type S3Place,
} from './s3'
import { database, text, whole } from './sql'
import { read, readFile, upload } from './store'

/*
 * Files in the S3 file store (docs/backend.md, "Files"). With no bucket
 * configured none of this runs: files stay in Postgres (`store_files`) and
 * go through the function, as before.
 *
 * A direct upload: the client declares the file (`POST /uploads`), the API
 * runs the upload's checks and signs one `PUT` bound to the key, the type, the
 * exact size and the uploader, tagged `pending`; the browser sends the bytes
 * to S3; the client asks to confirm (`POST /uploads/confirm`), and the API
 * looks at the stored object (its size, type, uploader and first bytes),
 * drops its tag and only then writes the row. An upload never confirmed keeps
 * its tag and the bucket's lifecycle rule removes it a day later; a crash
 * between the tag and the row leaves an object kept with no row, never a row
 * whose object will expire.
 */

/** Every file under one prefix: ids never collide across attachments, photos and media. */
export function objectKey(id: string): string {
  return `objects/${id}`
}

/** How long a signed upload may start: a slow phone's long video included. */
const uploadSeconds = 15 * 60

/** The response header S3 is asked to give a file it serves: as today's, it never changes. */
const servedCacheControl = 'private, max-age=31536000, immutable'

/**
 * A signed read is made for a whole UTC day and lasts two, so every read of a
 * file that day gets the same URL and the browser's cache keeps hitting. The
 * redirect to it is kept until an hour before it ends.
 */
const readWindowMs = 24 * 60 * 60 * 1000
const readSeconds = 2 * 24 * 60 * 60

/** The rows that describe a file, by the path it is read under. */
const fileRows = {
  files: 'attachments',
  photos: 'photos',
  media: 'mediaFiles',
} as const satisfies Record<string, ResourceName>

export type FilePath = keyof typeof fileRows

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

function refused(status: 400 | 403 | 404, code: ApiErrorCode, message: string): Response {
  note({ outcome: code, refusal: message })
  return json(status, { error: { code, message } })
}

function answered(response: ApiResponse): Response {
  if (response.status === 204) {
    return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
  }
  if (response.status >= 400 && 'body' in response && 'error' in response.body) {
    note({ outcome: response.body.error.code, refusal: response.body.error.message })
  }
  return json(response.status, 'body' in response ? response.body : null)
}

/** A declaration from a body, or the refusal to answer. */
async function declarationOf(request: Request): Promise<UploadDeclaration | Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return refused(400, 'invalid', 'The body is not JSON')
  }
  const declared = UploadDeclaration.safeParse(body)
  if (!declared.success) return refused(400, 'invalid', 'Not a file we accept')
  if (declared.data.size > maxUploadBytes(declared.data)) {
    return refused(400, 'invalid', 'The file is too big')
  }
  note({ upload: declared.data.kind, size: declared.data.size })
  return declared.data
}

/** The upload's checks, writing nothing: undefined when it may go ahead. */
async function admitted(declared: UploadDeclaration, actor: string): Promise<Response | undefined> {
  const { result } = await read((backend) => backend.admitUpload(declared, actor))
  return result.status === 204 ? undefined : answered(result)
}

/** `POST /uploads`, counted already: where to send the bytes. */
export async function ticket(request: Request, place: S3Place, actor: string): Promise<Response> {
  const declared = await declarationOf(request)
  if (declared instanceof Response) return declared
  const refusal = await admitted(declared, actor)
  if (refusal) return refusal
  const headers = {
    'content-type': declared.contentType,
    /* Never over a stored file: a signed upload cannot replace one. */
    'if-none-match': '*',
    'x-amz-meta-uploader': actor,
    'x-amz-tagging': pendingTag,
  }
  const url = await presign(place, {
    method: 'PUT',
    key: objectKey(declared.id),
    at: new Date(),
    expiresSeconds: uploadSeconds,
    /* Signed but not handed out: the browser sends the body's length itself. */
    headers: { ...headers, 'content-length': String(declared.size) },
  })
  const direct: DirectUpload = { method: 'PUT', url, headers }
  return json(200, { direct })
}

/** `POST /uploads/confirm`, counted already: the row of a file sent directly. */
export async function confirm(
  request: Request,
  place: S3Place,
  actor: string,
  origin: string | null,
): Promise<Response> {
  const declared = await declarationOf(request)
  if (declared instanceof Response) return declared
  return await keep(place, declared, actor, origin)
}

/** Whether the first bytes are what the type says (a file's magic number). */
export function looksLike(contentType: string, bytes: Uint8Array): boolean {
  function at(offset: number, expected: string | readonly number[]): boolean {
    const wanted =
      typeof expected === 'string'
        ? Array.from({ length: expected.length }, (_, index) => expected.charCodeAt(index))
        : expected
    return wanted.every((byte, index) => bytes[offset + index] === byte)
  }
  switch (contentType) {
    case 'image/jpeg':
      return at(0, [0xff, 0xd8, 0xff])
    case 'image/png':
      return at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    case 'image/webp':
      return at(0, 'RIFF') && at(8, 'WEBP')
    case 'application/pdf':
      return at(0, '%PDF-')
    case 'video/webm':
      return at(0, [0x1a, 0x45, 0xdf, 0xa3])
    case 'video/mp4':
      return at(4, 'ftyp')
    case 'video/quicktime':
      /* Older QuickTime files start with another atom than `ftyp`. */
      return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].some((atom) => at(4, atom))
    default:
      return false
  }
}

/**
 * The stored object is the one declared, the tag that would expire it goes,
 * and then the row is written (the same checks as the upload's, run again).
 */
async function keep(
  place: S3Place,
  declared: UploadDeclaration,
  actor: string,
  origin: string | null,
): Promise<Response> {
  /* Refused now (a member removed since it was signed): nothing is kept, the object expires. */
  const refusal = await admitted(declared, actor)
  if (refusal) return refusal
  const key = objectKey(declared.id)
  const stored = await headObject(place, key)
  if (!stored) return refused(404, 'notFound', 'The file did not arrive')
  if (stored.uploader !== actor) return refused(403, 'forbidden', 'Not your upload')
  if (stored.size !== declared.size) {
    return refused(400, 'invalid', 'The file is not the size declared')
  }
  if (stored.contentType !== declared.contentType) {
    return refused(400, 'invalid', 'The file is not the type declared')
  }
  if (!looksLike(declared.contentType, await firstBytes(place, key, 16))) {
    return refused(400, 'invalid', 'The file is not what its type says')
  }
  await keepObject(place, key)
  note({ durable: true })
  return answered(
    await upload(origin, (backend) => Promise.resolve(backend.recordUpload(declared, actor))),
  )
}

/**
 * `PUT /files|photos|media/{id}` with the file store on: the previous web
 * release, and any client that sends bytes through the API, still works, and
 * its file goes to S3 too. Undefined when the request does not parse as a
 * declaration: the handler's own path answers it, with its own refusal.
 */
export async function putThrough(
  place: S3Place,
  path: FilePath,
  fields: {
    id: string
    groupId: string | null
    venueId: string | null
    playerId: string | null
    name: string | null
    contentType: string | null
  },
  bytes: ArrayBuffer,
  actor: string,
  origin: string | null,
): Promise<Response | undefined> {
  const { id, groupId, venueId, playerId, name, contentType } = fields
  const size = bytes.byteLength
  const declared = UploadDeclaration.safeParse(
    path === 'files'
      ? { kind: 'file', id, groupId, name, contentType, size }
      : path === 'photos'
        ? { kind: 'photo', id, playerId, contentType, size }
        : {
            kind: 'media',
            id,
            owner:
              groupId !== null && venueId === null
                ? { kind: 'group', groupId }
                : venueId !== null && groupId === null
                  ? { kind: 'venue', venueId }
                  : undefined,
            contentType,
            size,
          },
  )
  if (!declared.success || size > maxUploadBytes(declared.data)) return undefined
  const refusal = await admitted(declared.data, actor)
  if (refusal) return refusal
  /* `false` when the key holds a file already (a repeat): `keep` checks it is this one. */
  await putObject(place, {
    key: objectKey(declared.data.id),
    bytes: new Uint8Array(bytes),
    contentType: declared.data.contentType,
    uploader: actor,
    pending: true,
  })
  return await keep(place, declared.data, actor, origin)
}

/**
 * A file that is not in Postgres but whose row exists: a redirect to it in the
 * file store. The caller's right to read it was checked before, as for bytes.
 */
export async function redirectToStored(
  place: S3Place,
  path: FilePath,
  id: string,
): Promise<Response | undefined> {
  const { result: known } = await read((_backend, db) => db.get(fileRows[path], id) !== undefined)
  if (!known) return undefined
  const now = Date.now()
  const from = now - (now % readWindowMs)
  const url = await presign(place, {
    method: 'GET',
    key: objectKey(id),
    at: new Date(from),
    expiresSeconds: readSeconds,
    query: { 'response-cache-control': servedCacheControl },
  })
  const left = Math.floor((from + readSeconds * 1000 - now) / 1000)
  note({ file: 'redirect' })
  return new Response(null, {
    status: 302,
    headers: { location: url, 'cache-control': `private, max-age=${String(left - 3600)}` },
  })
}

/**
 * `POST /photos/{id}/copy` with the file store on (owner's decision 6,
 * 2026-12-12): the source's bytes are in Postgres (moved there before the
 * file store) or in the store. From Postgres the handler copies them in the
 * same write as the row; from the store they are copied to the new key,
 * pending, kept, and only then is the row written, as a direct upload is.
 */
export async function copyThrough(
  place: S3Place,
  copy: PhotoCopy,
  actor: string,
  origin: string | null,
): Promise<Response> {
  const { result: admitted } = await read((backend) => backend.admitPhotoCopy(copy, actor))
  if ('refused' in admitted) return answered(admitted.refused)
  if ('repeated' in admitted) return answered({ status: 204 })
  if ((await readFile(admitted.source)) !== undefined) {
    return answered(await upload(origin, (backend) => backend.copyPhoto(copy, actor)))
  }
  const bytes = await getObject(place, objectKey(admitted.source))
  if (bytes === undefined) return refused(404, 'notFound', 'No photo to copy')
  const key = objectKey(copy.id)
  /* `false` when the key holds a file already: a repeat whose row was not written yet. */
  await putObject(place, {
    key,
    bytes,
    contentType: admitted.contentType,
    uploader: actor,
    pending: true,
  })
  await keepObject(place, key)
  note({ durable: true })
  return answered(
    await upload(origin, (backend) => Promise.resolve(backend.recordPhotoCopy(copy, actor))),
  )
}

/*
 * Moving the files that are in Postgres to the file store (`backend.mjs
 * files`), a page at a time, and only saying what it would do unless asked to
 * apply. Copying never deletes; pruning deletes a file's bytes from Postgres
 * only once the store holds an object of the same size under its key. Reads
 * try Postgres first and then the store, so every step can stop anywhere.
 */

const movePage = 20

export type MoveStep = {
  next: string | null
  files: { id: string; size: number; outcome: string }[]
}

export async function moveFiles(
  place: S3Place,
  options: { after: string; apply: boolean; prune: boolean },
): Promise<MoveStep> {
  const db = database()
  const records = await db.query(
    `SELECT id, content_type, octet_length(bytes) AS size FROM store_files
     WHERE id > $1 ORDER BY id LIMIT $2::integer`,
    [options.after, movePage],
  )
  const files: MoveStep['files'] = []
  for (const record of records) {
    const id = text(record, 'id')
    const size = whole(record, 'size')
    const contentType = text(record, 'content_type')
    const key = objectKey(id)
    const there = await headObject(place, key)
    if (options.prune) {
      if (there?.size !== size) {
        files.push({ id, size, outcome: there ? 'differs: kept' : 'not in the store: kept' })
        continue
      }
      if (options.apply) await db.query('DELETE FROM store_files WHERE id = $1', [id])
      files.push({ id, size, outcome: options.apply ? 'pruned' : 'would prune' })
      continue
    }
    if (there) {
      files.push({ id, size, outcome: there.size === size ? 'already there' : 'differs: left' })
      continue
    }
    if (!options.apply) {
      files.push({ id, size, outcome: 'would copy' })
      continue
    }
    const [bytes] = await db.query(
      `SELECT encode(bytes, 'base64') AS bytes FROM store_files WHERE id = $1`,
      [id],
    )
    if (!bytes) {
      files.push({ id, size, outcome: 'gone meanwhile' })
      continue
    }
    await putObject(place, {
      key,
      bytes: new Uint8Array(Buffer.from(text(bytes, 'bytes'), 'base64')),
      contentType,
      uploader: 'moved',
      pending: false,
    })
    const copied = await headObject(place, key)
    files.push({ id, size, outcome: copied?.size === size ? 'copied' : 'copy differs' })
  }
  const last = records.at(-1)
  return { next: records.length < movePage || !last ? null : text(last, 'id'), files }
}

export { FileStoreFailed }
