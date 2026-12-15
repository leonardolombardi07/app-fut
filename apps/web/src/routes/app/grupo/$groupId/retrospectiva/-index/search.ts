import { PlayerId } from '@repo/domain'
import { z } from 'zod'

/* Apart from the screen, so the route's schema stays small in the first script. */

export const RetrospectiveSearch = z.object({
  /** Whose year; without it, the viewer's. */
  jogador: PlayerId.optional().catch(undefined),
  /** Without it, the newest one they are in; a year the group has nothing in is its newest. */
  ano: z.number().int().min(1900).max(2999).optional().catch(undefined),
})
export type RetrospectiveSearch = z.infer<typeof RetrospectiveSearch>
