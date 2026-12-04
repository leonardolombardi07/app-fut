import { z } from 'zod'

/**
 * What the mano a mano holds up: the attributes as they stand today, the
 * numbers of the period, or both. Its values are the address's words.
 */
export const CompareFocus = z.enum(['ambos', 'atributos', 'estatisticas'])
export type CompareFocus = z.infer<typeof CompareFocus>

/** Both, so the address stays clean when nothing was chosen. */
export const defaultFocus: CompareFocus = 'ambos'

/** For a search param: the default is left out. */
export function focusParam(focus: CompareFocus): CompareFocus | undefined {
  return focus === defaultFocus ? undefined : focus
}
