import {
  PhotoId,
  PhotoType,
  maxPhotoBytes,
  photoWidths,
  type PhotoWidth,
  type PlayerId,
} from '@repo/domain'
import { api, ensureBackend } from './backend'
import { newId } from './clock'
import { refresh } from './collections'
import { reportFailure } from './errors'
import { inOrder } from './write-queue'

/*
 * Players' photos. The picture is cropped and encoded on the device into the
 * one standard square (`photoPixels`), uploaded for a player, and then set on
 * them by a command, so a command never carries bytes.
 */

/**
 * Upload a cropped photo for a player, who may be one about to be added.
 * Resolves to its id, or `undefined` after reporting why not.
 */
export async function uploadPhoto(playerId: PlayerId, bytes: Blob): Promise<PhotoId | undefined> {
  const type = PhotoType.safeParse(bytes.type)
  if (!type.success || bytes.size === 0 || bytes.size > maxPhotoBytes) {
    reportFailure(new Error('Not a photo the editor made'))
    return undefined
  }
  const id = PhotoId.parse(newId())
  try {
    await inOrder(async () => {
      await ensureBackend()
      await api.uploadPhoto({ id, playerId, contentType: type.data, bytes })
    })
    await refresh(['photos'])
    return id
  } catch (error) {
    reportFailure(error)
    return undefined
  }
}

/**
 * Where a photo is read from, for an `<img>`: whole, or as the smaller square
 * `width` pixels a side. Immutable: a new picture is a new id.
 */
export function photoUrl(id: PhotoId, width?: PhotoWidth): string {
  return api.photoUrl(id, width)
}

/** Every size of a photo as an `<img>` `srcset`, for the browser to fetch only what it shows. */
export function photoSrcSet(id: PhotoId): string {
  return photoWidths.map((width) => `${api.photoUrl(id, width)} ${String(width)}w`).join(', ')
}
