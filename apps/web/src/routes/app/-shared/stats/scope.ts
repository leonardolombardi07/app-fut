import { type StatsScope } from '@repo/domain'
import { z } from 'zod'

/*
 * What the statistics count, in the address beside the period: `peladas`,
 * `campeonatos`, or nothing for both. Orthogonal to the tabs, so every tab
 * reads the same scope and a shared link shows the same numbers.
 */

export const ScopeParam = z.enum(['peladas', 'campeonatos'])
export type ScopeParam = z.infer<typeof ScopeParam>

export function scopeOf(param: ScopeParam | undefined): StatsScope {
  switch (param) {
    case 'peladas':
      return 'sessions'
    case 'campeonatos':
      return 'competitions'
    case undefined:
      return 'all'
  }
}

/** The address form; both, the default, is left out. */
export function scopeParamOf(scope: StatsScope): ScopeParam | undefined {
  switch (scope) {
    case 'sessions':
      return 'peladas'
    case 'competitions':
      return 'campeonatos'
    case 'all':
      return undefined
  }
}
