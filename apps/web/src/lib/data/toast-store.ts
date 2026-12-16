import { type ApiRequestError } from '@repo/api-client'
import { type Reason } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useSyncExternalStore } from 'react'

/*
 * The one toast shown at a time (architecture.md 19 "Toasts"). The root layout
 * draws it on every page, so this module imports nothing at run time;
 * reporting a failure (`errors.ts`) needs the API client, which only the
 * signed-in area loads.
 */

export type RemovedLabel = {
  id: Extract<MessageKey, `removed.${string}`>
  values?: Record<string, string | number>
}

export type Toast =
  | {
      kind: 'failure'
      code: ApiRequestError['code'] | 'unknown'
      /** The start of the failed request's id, for a person to read out; none in the prototype. */
      reference: string | undefined
      /** For `limited`: when to try again (epoch ms), if the API named the wait (`Retry-After`). */
      openAt: number | undefined
      /** For a conflict: why, when the API said and this build knows the reason (C30.8). */
      reason: Reason | undefined
      /** Increases with every toast, so the same words twice are two toasts. */
      sequence: number
    }
  | {
      /** Waiting commands the API refused on replay, each undone (data-loading.md section 6). */
      kind: 'notSaved'
      count: number
      /** Of them, those kept on the device to be read: a game started offline that was refused, and what hung on it. */
      listed: number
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

export function showFailure(
  code: (Toast & { kind: 'failure' })['code'],
  reference?: string,
  openAt?: number,
  reason?: Reason,
): void {
  sequence += 1
  current = { kind: 'failure', code, reference, openAt, reason, sequence }
  emit()
}

export function showNotSaved(count: number, listed = 0): void {
  sequence += 1
  current = { kind: 'notSaved', count, listed, sequence }
  emit()
}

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

export function useToast(): Toast | undefined {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  )
}
