import { z } from 'zod'

/* Apart from the screen, so the route's search schema stays small in the first script. */

export const TeamsView = z.enum(['agora', 'partidas'])
export type TeamsView = z.infer<typeof TeamsView>

/** Absent: the board, or the matches once the day is over. */
export const TeamsSearch = z.object({
  ver: TeamsView.optional().catch(undefined),
  /** The draft open in place of the board. */
  rascunho: z.string().min(1).optional().catch(undefined),
})
