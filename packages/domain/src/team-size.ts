import { z } from 'zod'

/** Players on the pitch per team, goalkeeper included. */
export const TeamSize = z.number().int().min(2).max(11)
export type TeamSize = z.infer<typeof TeamSize>
