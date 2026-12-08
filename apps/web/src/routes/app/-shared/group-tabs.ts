import { type Action } from '@repo/domain'
import { z } from 'zod'

/*
 * The tabs of the group's Sobre, in their order: the `aba` of its address.
 * Only the schema, so the route's first script carries no icons or labels;
 * the list with them is `about-tabs.ts`.
 */
export const GroupTab = z.enum([
  'geral',
  'dias',
  'rodizio',
  'organizadores',
  'valores',
  'visual',
  'autorizacoes',
  'caixa',
])
export type GroupTab = z.infer<typeof GroupTab>

export type Can = (action: Action) => boolean
