import { TeamId } from '@repo/domain'
import { z } from 'zod'

/**
 * The lineup is the default (no `aba`); a value a page does not offer (the
 * settings for who may only look, the matches where there are none) falls
 * back to it.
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

/** A stale link to a team that is gone still opens the page, without the comparison. */
export const TeamSearch = z.object({
  com: TeamId.optional().catch(undefined),
  aba: TeamTab.optional().catch(undefined),
})
