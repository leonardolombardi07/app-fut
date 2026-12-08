import { z } from 'zod'
import { PeriodParam } from '../../../../../-shared/stats/period'

/* Apart from the screen, so the route's schema stays small in the first script. */

/** On a phone, which side shows; a wide screen shows both side by side. */
export const MovesSide = z.enum(['subiram', 'cairam'])
export type MovesSide = z.infer<typeof MovesSide>

export const MovesSearch = z.object({
  /** Without it, this year (as the statistics). */
  periodo: PeriodParam.optional().catch(undefined),
  /** An attribute key (`overall`, a group, a detail); read against the known keys. Without it, the overall. */
  atributo: z.string().max(40).optional().catch(undefined),
  lado: MovesSide.optional().catch(undefined),
})
export type MovesSearch = z.infer<typeof MovesSearch>
