import { z } from 'zod'
import { AttachmentType, maxAttachmentBytes } from './attachment'
import { AttachmentId, GroupId, MediaFileId, PhotoId, PlayerId } from './ids'
import { MediaFileOwner, MediaFileType, maxMediaBytes } from './media'
import { PhotoType, maxPhotoBytes } from './photo'

/*
 * A direct upload (docs/backend.md, "Files"): the client declares the file,
 * the API answers where to send its bytes, the bytes go straight to the file
 * store, and the client asks the API to confirm. The row is written only by
 * the confirmation, after the API has seen the stored object. Where the API
 * offers no direct upload, the bytes go through the `PUT` of `apiPaths.file`,
 * `photo` or `mediaFile`, as before.
 */

/** One file, as the client declares it before sending a byte: the same facts the `PUT` carries, and its size. */
export const UploadDeclaration = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('file'),
    id: AttachmentId,
    groupId: GroupId,
    name: z.string().trim().min(1).max(120),
    contentType: AttachmentType,
    size: z.number().int().positive().max(maxAttachmentBytes),
  }),
  z.object({
    kind: z.literal('photo'),
    id: PhotoId,
    /** May be a player about to be added, as with the `PUT`. */
    playerId: PlayerId,
    contentType: PhotoType,
    size: z.number().int().positive().max(maxPhotoBytes),
  }),
  z.object({
    kind: z.literal('media'),
    id: MediaFileId,
    owner: MediaFileOwner,
    contentType: MediaFileType,
    /** Checked against the type's own cap (`maxMediaBytes`) by the API. */
    size: z.number().int().positive(),
  }),
])
export type UploadDeclaration = z.infer<typeof UploadDeclaration>

/** The most bytes a declared file may have, by what it is. */
export function maxUploadBytes(declared: UploadDeclaration): number {
  if (declared.kind === 'file') return maxAttachmentBytes
  if (declared.kind === 'photo') return maxPhotoBytes
  return maxMediaBytes(declared.contentType)
}

/**
 * Where to send the bytes: one request, made exactly as given (every header,
 * no other), within a few minutes. The API may change how it signs without a
 * new client, so the client copies this and reads nothing into it.
 */
export const DirectUpload = z.object({
  method: z.literal('PUT'),
  url: z.url(),
  headers: z.record(z.string(), z.string()),
})
export type DirectUpload = z.infer<typeof DirectUpload>

/** The answer to a declaration: a direct upload, or `null` to send the bytes through the API's `PUT`. */
export const UploadTicket = z.object({ direct: DirectUpload.nullable() })
export type UploadTicket = z.infer<typeof UploadTicket>
