import { SessionId, isEmptyNextPlan, sameNextPlan, type NextMatchPlan } from '@repo/domain'
import { collections } from './collections'
import { rememberUntilRefused } from './history'
import { reportStale, sendOptimistic } from './send'

/*
 * What was said about a session's next match (architecture.md section 18,
 * "The next match is a plan"). Team management, so it is live: each change is
 * on screen at once, then sent, compare-and-set, and never refetched on
 * success (several are in flight while someone taps through the panel).
 */

/** The session's plan as stored now. `null`: nothing was said, the next match is the proposal. */
export function currentNextPlan(sessionId: SessionId): NextMatchPlan | null {
  return collections().nextMatches.get(sessionId) ?? null
}

/** Write the plan, on screen first. Resolves to whether the API took it. */
export function applyNextPlan(
  sessionId: SessionId,
  before: NextMatchPlan | null,
  after: NextMatchPlan | null,
): Promise<boolean> {
  return sendOptimistic('planNextMatch', { sessionId, before, after }, () => {
    const { nextMatches } = collections()
    const exists = nextMatches.has(sessionId)
    if (after === null) {
      if (exists) void nextMatches.utils.writeDelete(sessionId)
    } else if (exists) {
      /* Upserted whole: a field taken back, such as a pick, must go. */
      void nextMatches.utils.writeUpsert(after)
    } else {
      void nextMatches.utils.writeInsert(after)
    }
  }).saved
}

/**
 * Say something about the next match: the whole plan as it should stand, or
 * `null` to go back to the proposal. Optimistic, and undoable one step per
 * change: the undo is the same command backwards, refused (never merged) if
 * someone changed the plan since.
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
  const saved = applyNextPlan(sessionId, before, after)
  rememberUntilRefused(
    {
      label: { id: 'change.nextMatch' },
      undo: () =>
        sameNextPlan(currentNextPlan(sessionId), after)
          ? applyNextPlan(sessionId, after, before)
          : Promise.resolve(reportStale()),
      redo: () =>
        sameNextPlan(currentNextPlan(sessionId), before)
          ? applyNextPlan(sessionId, before, after)
          : Promise.resolve(reportStale()),
    },
    saved,
  )
  return saved
}
