import { board } from './board'
import { change } from './change'
import { championship } from './championship'
import { common } from './common'
import { group } from './group'
import { league } from './league'
import { network } from './network'
import { pelada } from './pelada'
import { session } from './session'
import { squad } from './squad'
import { stats } from './stats'
import { teams } from './teams'

/* ICU messages. Keys are stable identifiers; never hard-code user-facing text in components. */
export const ptBR = {
  ...change,
  ...championship,
  ...common,
  ...session,
  ...group,
  ...league,
  ...board,
  ...network,
  ...pelada,
  ...squad,
  ...stats,
  ...teams,
} as const
