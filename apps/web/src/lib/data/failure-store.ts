import { type ApiRequestError } from '@repo/api-client'
import { useSyncExternalStore } from 'react'

/*
 * The latest command failure, kept apart from what reports it: the root layout
 * shows it on every page, so this module imports nothing at run time. Reporting
 * (`errors.ts`) needs the API client, which only the signed-in area loads.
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

export function showFailure(code: CommandFailure['code']): void {
  sequence += 1
  current = { code, sequence }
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
