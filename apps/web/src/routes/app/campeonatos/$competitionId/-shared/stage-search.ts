import { z } from 'zod'

/** Kept apart from the screens: a route's search schema is in the first script. */
export const StageSearch = z.object({
  fase: z.string().min(1).max(80).optional().catch(undefined),
})
export type StageSearch = z.infer<typeof StageSearch>
