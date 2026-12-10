import { z } from 'zod'

/*
 * Apart from the screen, so the route's search schema stays small in the
 * first script.
 */

export const TeamsSearch = z.object({
  /** The draft of the teams that is open in place of the board (architecture.md section 18, "Team drafts"). */
  rascunho: z.string().min(1).optional().catch(undefined),
})
