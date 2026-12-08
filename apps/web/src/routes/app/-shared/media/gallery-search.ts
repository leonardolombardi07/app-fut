import { PlayerId } from '@repo/domain'
import { z } from 'zod'

/**
 * The gallery's player filter in the address, so "her photos" can be shared
 * and survives opening the viewer. A stale or edited id is dropped.
 */
export const GallerySearch = z.object({
  pessoa: PlayerId.optional().catch(undefined),
})
export type GallerySearch = z.infer<typeof GallerySearch>
