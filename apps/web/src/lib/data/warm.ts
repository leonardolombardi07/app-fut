import { subjectKey } from '@repo/domain'
import { currentPlayerId } from './persona'
import { startRealtime } from './signals'
import { prefetch } from './subjects/store'

/**
 * The signed-in area's loader calls it, so the first read travels while the
 * screen's code is still arriving: the account's own subject (`me`), which
 * the shell waits for before anything else. The screens read their subjects
 * themselves and report a failure, so nothing is waited for or reported here.
 */
export function warm(): void {
  /* Before the first read, as in `DataBoundary`. */
  startRealtime()
  prefetch(subjectKey('me', currentPlayerId()))
}
