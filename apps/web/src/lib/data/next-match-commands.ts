import { SessionId, isEmptyNextPlan, sameNextPlan, type NextMatchPlan } from '@repo/domain'
import { puts, removes, sendWaiting } from './send-waiting'
import { rowNow } from './subjects/rows'

/*
 * What was said about a session's next match (architecture.md 18 "The next
 * match is a plan"). Team management, so optimistic and compare-and-set.
 */

/** `null`: nothing was said, the next match is the proposal. */
export function currentNextPlan(sessionId: SessionId): NextMatchPlan | null {
  return rowNow('nextMatches', sessionId) ?? null
}

export function applyNextPlan(
  sessionId: SessionId,
  before: NextMatchPlan | null,
  after: NextMatchPlan | null,
): Promise<boolean> {
  /* Put whole: a field taken back, such as a pick, must go. */
  const rows =
    after === null
      ? before === null
        ? []
        : removes('nextMatches', sessionId)
      : puts('nextMatches', after)
  return sendWaiting('planNextMatch', { sessionId, before, after }, rows).saved
}

/**
 * The whole plan as it should stand, or `null` to go back to the proposal.
 * Refused (never merged) if someone changed the plan since.
 */
export function planNextMatch(input: {
  sessionId: string
  plan: Omit<NextMatchPlan, 'sessionId'> | null
}): Promise<boolean> {
  const sessionId = SessionId.parse(input.sessionId)
  const before = currentNextPlan(sessionId)
  const asked = input.plan === null ? null : { ...input.plan, sessionId }
  const after = asked === null || isEmptyNextPlan(asked) ? null : asked
  if (sameNextPlan(before, after)) return Promise.resolve(true)
  return applyNextPlan(sessionId, before, after)
}
