import { type Action } from '@repo/domain'
import { z } from 'zod'

/** The group page's tabs, as the address names them. */
export const GroupTab = z.enum(['geral', 'locais', 'ajustes'])
export type GroupTab = z.infer<typeof GroupTab>

export type Can = (action: Action) => boolean

/** What the settings tab holds: someone who may change none of it does not see the tab. */
const settingsActions: readonly Action[] = [
  'group.edit',
  'policy.edit',
  'session.manage',
  'ledger.edit',
]

export function seesSettings(can: Can): boolean {
  return settingsActions.some((action) => can(action))
}
