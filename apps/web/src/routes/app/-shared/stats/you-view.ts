import { z } from 'zod'

/*
 * What the Você tab shows: the summary, or the games one by one. In the
 * address (`?ver=jogos`) so the list can be linked; the summary is left out.
 * Apart from the view: the route reads it for its address (see `profile-tab.ts`).
 */
export const YouView = z.enum(['resumo', 'jogos'])
export type YouView = z.infer<typeof YouView>

export function youViewParam(view: YouView): YouView | undefined {
  return view === 'resumo' ? undefined : view
}
