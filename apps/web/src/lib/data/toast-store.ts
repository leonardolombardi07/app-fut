import { type ApiRequestError } from '@repo/api-client'
import { type MessageKey } from '@repo/i18n'
import { useSyncExternalStore } from 'react'

/*
 * The one toast the app shows at a time, kept apart from what shows it: the
 * root layout draws it on every page, so this module imports nothing at run
 * time. Reporting a failure (`errors.ts`) needs the API client, which only the
 * signed-in area loads.
 *
 * There are two kinds and no third: a command that failed, and something
 * taken away on one tap with no question asked, which offers "Desfazer" for a
 * few seconds (architecture.md section 19). Nothing is a toast only to
 * confirm what the screen already shows.
 */

/** What was taken away, in words: one of the `removed.*` messages. */
export type RemovedLabel = {
  id: Extract<MessageKey, `removed.${string}`>
  values?: Record<string, string | number>
}

export type Toast =
  | {
      kind: 'failure'
      /** Why it failed, in the contract's terms. */
      code: ApiRequestError['code'] | 'unknown'
      /** The start of the failed request's id, for a person to read out; none in the prototype. */
      reference: string | undefined
      /** Increases with every toast, so the same words twice are two toasts. */
      sequence: number
    }
  | {
      kind: 'removed'
      label: RemovedLabel
      /** Puts it back: an ordinary command, which reports its own failure. */
      undo: () => unknown
      sequence: number
    }

let current: Toast | undefined
let sequence = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function showFailure(code: (Toast & { kind: 'failure' })['code'], reference?: string): void {
  sequence += 1
  current = { kind: 'failure', code, reference, sequence }
  emit()
}

/** Say that something was taken away, and offer to put it back while the toast is up. */
export function showRemoved(label: RemovedLabel, undo: () => unknown): void {
  sequence += 1
  current = { kind: 'removed', label, undo, sequence }
  emit()
}

export function dismissToast(): void {
  if (current === undefined) return
  current = undefined
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return function unsubscribe() {
    listeners.delete(listener)
  }
}

/** The toast to show, until it is dismissed, times out or another takes its place. */
export function useToast(): Toast | undefined {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  )
}
