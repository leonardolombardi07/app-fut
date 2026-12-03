import { ApiRequestError } from '@repo/api-client'
import { showFailure } from './failure-store'

/*
 * The one place a refused or failed command is reported. Commands never throw
 * into event handlers: they report here and resolve, and the shell shows it.
 */

export { dismissFailure, useCommandFailure, type CommandFailure } from './failure-store'

export function reportFailure(error: unknown): void {
  showFailure(error instanceof ApiRequestError ? error.code : 'unknown')
}
