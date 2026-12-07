import { PlayerId } from '@repo/domain'
import { z } from 'zod'
import { YouView } from './you-view'

/* Apart from the view, so a route's search schema stays small in the first script. */
export const YouSearch = z.object({
  ver: YouView.optional().catch(undefined),
  /** Whose numbers it shows, when not the viewer's. */
  jogador: PlayerId.optional().catch(undefined),
})
