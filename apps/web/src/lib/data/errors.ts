import { ApiRequestError } from '@repo/api-client'
import { useSyncExternalStore } from 'react'

/*
 * The one place a refused or failed command is reported. Commands never throw
 * into event handlers: they report here and resolve, and the shell shows it.
 */

export type CommandFailure = {
  /** Why it failed, in the contract's terms. */
  code: ApiRequestError['code'] | 'unknown'
  /** Increases with every failure, so repeating the same error is still noticed. */
  sequence: number
}

let current: CommandFailure | undefined
let sequence = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function reportFailure(error: unknown): void {
  sequence += 1
  current = { code: error instanceof ApiRequestError ? error.code : 'unknown', sequence }
  emit()
}

export function dismissFailure(): void {
  current = undefined
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return function unsubscribe() {
    listeners.delete(listener)
  }
}

/** The latest command failure, until dismissed. */
export function useCommandFailure(): CommandFailure | undefined {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  )
}
