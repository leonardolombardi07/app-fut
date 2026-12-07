import { MediaId } from '@repo/domain'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { z } from 'zod'

/*
 * Which media item is open, and where in it: in the address, so a photo or a
 * moment of a video can be shared, reloaded and closed with the back button.
 * Pages of a pelada and of a championship take these from their layout route.
 */

export const MediaSearch = z.object({
  /** The media item open in the viewer. */
  m: MediaId.optional().catch(undefined),
  /** Where in a video to start, in seconds. */
  t: z.number().min(0).max(600).optional().catch(undefined),
})
export type MediaSearch = z.infer<typeof MediaSearch>

/** Marks a history entry the viewer pushed, so closing it goes back instead of adding another. */
const openedHere = 'mediaViewer'

/** The open media item and the ways to open, step through and close the viewer. */
export function useMediaViewer() {
  const m = useSearch({ strict: false, select: (search) => search.m })
  const t = useSearch({ strict: false, select: (search) => search.t })
  const navigate = useNavigate()
  const router = useRouter()
  const parsed = MediaSearch.safeParse({ m, t })
  const { m: open, t: start } = parsed.success ? parsed.data : { m: undefined, t: undefined }

  return {
    open,
    /** Where to start a video, in seconds: from the address, once. */
    start,
    show(mediaId: MediaId, seconds?: number) {
      void navigate({
        to: '.',
        search: (previous) => ({ ...previous, m: mediaId, t: seconds }),
        state: (previous) => ({ ...previous, [openedHere]: true }),
      })
    },
    /** Another item while the viewer is open: the same history entry. */
    step(mediaId: MediaId) {
      void navigate({
        to: '.',
        search: (previous) => ({ ...previous, m: mediaId, t: undefined }),
        replace: true,
        state: (previous) => previous,
      })
    },
    close() {
      const state: unknown = router.state.location.state
      if (typeof state === 'object' && state !== null && openedHere in state) {
        router.history.back()
        return
      }
      void navigate({
        to: '.',
        search: (previous) => ({ ...previous, m: undefined, t: undefined }),
        replace: true,
      })
    },
  }
}

/** The search of a link that opens a media item over the page it is on. */
export function openSearch(mediaId: MediaId, seconds?: number) {
  return (previous: Record<string, unknown>) => ({ ...previous, m: mediaId, t: seconds })
}
