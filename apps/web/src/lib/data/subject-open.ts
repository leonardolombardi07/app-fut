import { type SubjectKey } from '@repo/domain'
import { useSyncExternalStore } from 'react'
import { onStore, stateOf } from './subjects/store'

function never(): boolean {
  return false
}

/**
 * Whether a subject is on the device as this reader's to open: not while it
 * is on its way, and not when the server answered that it is not there or not
 * theirs. A row of it may still be here, sent beside another answer (a day
 * named by the reader's own career), so having the row is not having the
 * subject. Never suspends: for what acts beside a screen, not for the screen.
 */
export function useSubjectOpen(key: SubjectKey): boolean {
  return useSyncExternalStore(onStore, () => stateOf(key).kind === 'ready', never)
}
