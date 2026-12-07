import { type Action } from '@repo/domain'
import { z } from 'zod'

export const GroupTab = z.enum(['geral', 'locais', 'ajustes'])
export type GroupTab = z.infer<typeof GroupTab>

export type Can = (action: Action) => boolean

/** Someone who may change none of it does not see the settings tab. */
const settingsActions: readonly Action[] = [
  'group.edit',
  'policy.edit',
  'session.manage',
  'ledger.edit',
]

export function seesSettings(can: Can): boolean {
  return settingsActions.some((action) => can(action))
}
