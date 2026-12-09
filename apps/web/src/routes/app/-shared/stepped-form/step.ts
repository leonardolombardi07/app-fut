import { type LucideIcon } from 'lucide-react'
import { type ReactNode } from 'react'

/**
 * Where a step stands, as its list shows it. `ready` and `required` are for a
 * step the final action needs (filled, or not yet); `set` and `default` for
 * one that may be left as it comes (changed, or not).
 */
export type StepState = 'ready' | 'required' | 'set' | 'default'

export type Step<Id extends string> = {
  id: Id
  /** Already in words: the form names its own steps. */
  label: string
  icon: LucideIcon
  state: StepState
  /**
   * What the list says of the step, when the usual word for its state
   * ("Padrao" for one left as it comes) would mislead in this form.
   */
  stateText?: string
  /**
   * What the forward button says from this step, when not the usual
   * "Continuar" (the step is filled or changed) or "Pular" (left as it comes).
   */
  forward?: string
  /** Kept mounted while another step shows, so what was typed in it stays. */
  content: ReactNode
}
