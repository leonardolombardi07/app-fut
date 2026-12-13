import { subjectKey, type CompetitionId, type SessionId } from '@repo/domain'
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

/*
 * A day's or a championship's route loader calls these beside `warm`. The
 * store sends what is asked before the device's file is open in one request,
 * so on a deep link the day travels with the account's own subject, and the
 * day's group core, which only the day names, is the one request after it.
 */

export function warmDay(sessionId: SessionId): void {
  prefetch(subjectKey('day', sessionId))
}

export function warmChampionship(competitionId: CompetitionId): void {
  prefetch(subjectKey('cup', competitionId))
}
