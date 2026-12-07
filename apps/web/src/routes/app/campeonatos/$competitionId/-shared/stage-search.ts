import { z } from 'zod'

/**
 * `?fase=`: the stage a table or a bracket view shows. Absent, unknown or of
 * the other shape, the view shows the one being played. Kept apart from the
 * screens: a route's search schema is in the first script.
 */
export const StageSearch = z.object({
  fase: z.string().min(1).max(80).optional().catch(undefined),
})
export type StageSearch = z.infer<typeof StageSearch>
