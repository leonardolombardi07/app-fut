import { z } from 'zod'
import { Instant, PersonId, PhotoId, PlayerId } from './ids'
import { isMinorOn } from './minor'
import { type Player } from './player'

/*
 * A player's picture. Every photo is the same thing whatever it was made from
 * (a phone's camera, a webcam, a file): a square of `photoPixels` a side,
 * cropped and encoded by the client, so lists, cards and the court board never
 * crop; the API serves smaller copies of it (`photoWidths`). It belongs to the
 * player, not to a group: their avatar is the same in every group they play in.
 * Bytes go through the file store; the player row refers to the photo by id.
 */

/** The side of every photo, in pixels: sharp on the largest avatar at 3x density. */
export const photoPixels = 512

/**
 * The smaller squares the API derives from a photo, in pixels a side, so an
 * avatar downloads what it shows: a 32px face on a 2x screen needs 64, not
 * 512. The client asks for one with `w`; the photo itself is the largest.
 */
export const photoWidths = [64, 128, 256, photoPixels] as const
export const PhotoWidth = z.literal(photoWidths)
export type PhotoWidth = (typeof photoWidths)[number]

/** WebP where the browser can encode it, JPEG where it cannot (older Safari). */
export const PhotoType = z.enum(['image/webp', 'image/jpeg'])
export type PhotoType = z.infer<typeof PhotoType>

/** A 512px square is some 30 to 80 KB; anything near this is not one of ours. */
export const maxPhotoBytes = 512 * 1024

export const Photo = z.object({
  id: PhotoId,
  /**
   * Whose picture it is. A photo is uploaded for a player and only ever shown
   * as theirs. From P2 a Person's face also names the Person (`personId`,
   * whose id fills `playerId` too, so the release before still reads it;
   * docs/design/person-player.md, section 5).
   */
  playerId: PlayerId,
  personId: PersonId.optional(),
  contentType: PhotoType,
  /** In bytes. */
  size: z.number().int().positive().max(maxPhotoBytes),
  uploadedBy: PlayerId,
  at: Instant,
})
export type Photo = z.infer<typeof Photo>

/** The facts the client declares when it uploads; the server adds the size, who and when. */
export const PhotoUpload = Photo.pick({ playerId: true, contentType: true })
export type PhotoUpload = z.infer<typeof PhotoUpload>

/**
 * Whether a player may have a photo at all. Minors may not: the spec allows no
 * photos of them, so they keep a generated avatar, whoever looks.
 */
export function mayHavePhoto(player: Pick<Player, 'ageBand' | 'adultFrom'>, at: Instant): boolean {
  return !isMinorOn(player, at)
}

/** The photo to show for a player, if any. A minor's is never shown, whatever is stored. */
export function shownPhoto(
  player: Pick<Player, 'ageBand' | 'adultFrom' | 'photo'>,
  at: Instant,
): PhotoId | undefined {
  return mayHavePhoto(player, at) ? player.photo : undefined
}
