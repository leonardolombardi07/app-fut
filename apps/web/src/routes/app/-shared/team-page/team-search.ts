import { TeamId } from '@repo/domain'
import { z } from 'zod'

/**
 * The team page's tabs. In the address, so a view can be shared. The
 * lineup comes first and is the default (no `aba`); a value a page does not
 * offer (the settings for who may only look, the matches where there are
 * none) falls back to it.
 */
export const TeamTab = z.enum([
  'escalacao',
  'atributos',
  'entrosamento',
  'partidas',
  'lado-a-lado',
  'jogadores',
  'ajustes',
])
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
