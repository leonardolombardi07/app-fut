import { z } from 'zod'

/* In the address so the games list can be linked; apart from the view, for the route's schema. */
export const YouView = z.enum(['resumo', 'jogos'])
export type YouView = z.infer<typeof YouView>

export function youViewParam(view: YouView): YouView | undefined {
  return view === 'resumo' ? undefined : view
}
