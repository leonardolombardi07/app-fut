import { type OutsideRead, type ScopeGuardOptions } from '@repo/rules'
import { currentRequest, writeLine } from './context'

/**
 * How the API watches each command's reads against its entry in
 * `commandScopes` (C22.8 part 2): observing. A read outside is one log line,
 * `scope.outside`, and the command goes on exactly as before. The guard
 * enforces (a `500`, nothing stored, an alert) only after the observing and
 * shadow periods, every money and trust command seen clean (the owner's
 * decision 14, 2026-12-12; docs/design/notes/w25-handlers-move.md, step 7).
 */
export const scopeWatch: ScopeGuardOptions = {
  mode: 'observe',
  outside(read: OutsideRead) {
    writeLine({
      level: 'warn',
      event: 'scope.outside',
      requestId: currentRequest()?.requestId,
      command: read.command,
      kind: read.kind,
      resource: read.resource,
      key: read.key,
    })
  },
}
