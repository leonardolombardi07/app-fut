import {
  PhotoId,
  PhotoType,
  maxPhotoBytes,
  photoWidths,
  type PhotoWidth,
  type PlayerId,
} from '@repo/domain'
import { api } from './backend'
import { newId } from './clock'
import { askAgain } from './named-queries'
import { reportFailure } from './errors'
import { uploadNow } from './upload-queue'
import { inOrder } from './write-queue'

/*
 * The picture is cropped and encoded on the device into the one standard
 * square (`photoPixels`), uploaded for a player, and then set on them by a
 * command, so a command never carries bytes.
 */

/**
 * The player may be one about to be added. Resolves to its id, or `undefined`
 * after reporting why not.
 */
export async function uploadPhoto(playerId: PlayerId, bytes: Blob): Promise<PhotoId | undefined> {
  const type = PhotoType.safeParse(bytes.type)
  if (!type.success || bytes.size === 0 || bytes.size > maxPhotoBytes) {
    reportFailure(new Error('Not a photo the editor made'))
    return undefined
  }
  const id = PhotoId.parse(newId())
  /*
   * After the commands made before it (the player may be one just added),
   * but outside the write queue: waiting out the upload limit there would
   * hold up every edit.
   */
  await inOrder(() => Promise.resolve())
  const stored = await uploadNow({
    declared: { kind: 'photo', id, playerId, contentType: type.data, size: bytes.size },
    bytes,
  })
  if (!stored) return undefined
  await askAgain(['photos']).catch(() => undefined)
  return id
}

/**
 * A copy of the picture another group shows for `from`, as a new photo of the
 * Player `playerId` about to be started from it (owner's decision 6,
 * 2026-12-12): new bytes, so removing either picture leaves the other. The
 * server checks the actor runs `from`'s group and that it is no minor's
 * face. Resolves to the new id, or `undefined` after reporting why not.
 */
export async function copyPhoto(playerId: PlayerId, from: PlayerId): Promise<PhotoId | undefined> {
  const id = PhotoId.parse(newId())
  await inOrder(() => Promise.resolve())
  try {
    await api.copyPhoto({ id, playerId, from })
  } catch (error) {
    reportFailure(error)
    return undefined
  }
  await askAgain(['photos']).catch(() => undefined)
  return id
}

/** Whole, or the square `width` pixels a side. Immutable: a new picture is a new id. */
export function photoUrl(id: PhotoId, width?: PhotoWidth): string {
  return api.photoUrl(id, width)
}

export function photoSrcSet(id: PhotoId): string {
  return photoWidths.map((width) => `${api.photoUrl(id, width)} ${String(width)}w`).join(', ')
}
