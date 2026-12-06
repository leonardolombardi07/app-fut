import {
  extraTimeOf,
  levelOptions,
  type DeciderRule,
  type LevelOption,
  type Match,
  type MatchEvent,
} from '@repo/domain'
import { useState } from 'react'
import { finishMatch } from '@/lib/data'

/**
 * What an end button calls instead of `finishMatch` (design/match-deciders.md
 * section 3.1): on a level score that the rule may settle it opens the
 * question at the whistle, which writes nothing by being opened; otherwise it
 * ends, through `onEnd` when the screen asks first.
 */
export function useMatchEnd({
  match,
  events,
  rule,
  level,
  onEnd,
}: {
  match: Pick<Match, 'id'>
  events: readonly MatchEvent[]
  rule: DeciderRule
  /** Whether what the game settles is level now: its score, or a tie's aggregate. */
  level: boolean
  onEnd?: (() => void) | undefined
}): {
  asking: boolean
  options: LevelOption[]
  end: () => void
  close: () => void
} {
  const [asking, setAsking] = useState(false)
  const options = level ? levelOptions(rule, extraTimeOf(events) !== undefined) : []
  return {
    /* A goal logged meanwhile may have broken the level: the question is gone with it. */
    asking: asking && options.length > 0,
    options,
    end() {
      if (options.length > 0) {
        setAsking(true)
        return
      }
      if (onEnd) onEnd()
      else void finishMatch({ matchId: match.id })
    },
    close() {
      setAsking(false)
    },
  }
}
