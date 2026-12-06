import { z } from 'zod'

/*
 * Apart from the screen, so the route's search schema stays small in the
 * first script.
 */

/** The two views of a pelada's Times: the board as it is now, and every match's two teams. */
export const TeamsView = z.enum(['agora', 'partidas'])
export type TeamsView = z.infer<typeof TeamsView>

/** Absent: the board while the day is ahead or being played, the matches once it is over. */
export const TeamsSearch = z.object({
  ver: TeamsView.optional().catch(undefined),
  /** The draft of the teams that is open in place of the board (design/day-teams.md section 7). */
  rascunho: z.string().min(1).optional().catch(undefined),
})
