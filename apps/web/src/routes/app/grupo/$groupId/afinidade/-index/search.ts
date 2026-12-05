import { z } from 'zod'

/* Apart from the screen, so the route's search schema stays small in the first script. */

/**
 * Which ties are shown: the declared ones of a level, or the people nothing
 * has been said about yet. Left out, every declared tie.
 */
export const Level = z.enum(['juntos', 'separados', 'sem'])
export type Level = z.infer<typeof Level>

/** List or matrix. Left out, the matrix where it fits and the list elsewhere. */
export const View = z.enum(['lista', 'matriz'])
export type View = z.infer<typeof View>

export const AffinitySearch = z.object({
  nivel: Level.optional().catch(undefined),
  ver: View.optional().catch(undefined),
})
export type AffinitySearch = z.infer<typeof AffinitySearch>
