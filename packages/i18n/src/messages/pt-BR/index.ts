import { board } from './board'
import { common } from './common'
import { group } from './group'
import { network } from './network'
import { session } from './session'

/* ICU messages. Keys are stable identifiers; never hard-code user-facing text in components. */
export const ptBR = {
  ...common,
  ...session,
  ...group,
  ...board,
  ...network,
} as const
