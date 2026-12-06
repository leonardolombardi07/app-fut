import { PlayerId } from '@repo/domain'
import { z } from 'zod'
import { YouView } from './you-view'

/*
 * What the Você tab reads from the address, wherever it is (a group, a
 * pelada, a championship). Apart from the view, so a route's search schema
 * stays small in the first script (see `profile-tab.ts`).
 */
export const YouSearch = z.object({
  /** Você's own view: its summary or, with `jogos`, the player's games one by one. */
  ver: YouView.optional().catch(undefined),
  /** Whose numbers it shows, when not the viewer's. */
  jogador: PlayerId.optional().catch(undefined),
})
