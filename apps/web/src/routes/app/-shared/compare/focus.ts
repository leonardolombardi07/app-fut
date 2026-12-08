import { z } from 'zod'

/** Its values are the address's words. */
export const CompareFocus = z.enum(['ambos', 'atributos', 'estatisticas'])
export type CompareFocus = z.infer<typeof CompareFocus>

export const defaultFocus: CompareFocus = 'ambos'

/** For a search param: the default is left out. */
export function focusParam(focus: CompareFocus): CompareFocus | undefined {
  return focus === defaultFocus ? undefined : focus
}
