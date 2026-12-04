import { TeamId } from '@repo/domain'
import { z } from 'zod'

/* What the team is made of, one view at a time. In the address, so a view can be shared. */
export const TeamTab = z.enum(['atributos', 'entrosamento', 'partidas', 'lado-a-lado', 'jogadores'])
export type TeamTab = z.infer<typeof TeamTab>

/**
 * A team page's address, a pelada day's or a championship's. A stale link to
 * a team that is gone still opens the page, without the comparison.
 */
export const TeamSearch = z.object({
  /** Another team, shown beside this one. */
  com: TeamId.optional().catch(undefined),
  aba: TeamTab.optional().catch(undefined),
})
