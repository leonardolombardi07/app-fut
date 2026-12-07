import { z } from 'zod'

/*
 * What the Voce tab shows: the summary, or the games one by one (`?ver=jogos`,
 * so the list can be linked). Apart from the view, for the route's schema.
 */
export const YouView = z.enum(['resumo', 'jogos'])
export type YouView = z.infer<typeof YouView>

export function youViewParam(view: YouView): YouView | undefined {
  return view === 'resumo' ? undefined : view
}
