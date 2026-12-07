import { PlayerId } from '@repo/domain'
import { z } from 'zod'
import { YouView } from './you-view'

/*
 * What the Voce tab reads from the address, in every scope. Apart from the
 * view, so a route's search schema stays small in the first script.
 */
export const YouSearch = z.object({
  /** Voce's own view: its summary or, with `jogos`, the player's games one by one. */
  ver: YouView.optional().catch(undefined),
  /** Whose numbers it shows, when not the viewer's. */
  jogador: PlayerId.optional().catch(undefined),
})
