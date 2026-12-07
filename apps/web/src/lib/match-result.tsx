import {
  matchResultOf,
  type KnockoutTie,
  type Match,
  type MatchEvent,
  type MatchResult,
  type Side,
} from '@repo/domain'
import { useIntl, type IntlShape } from 'react-intl'
import { cn } from '@/lib/cn'
import { comma, parens, scoreText, space } from '@/lib/punctuation'

/*
 * How a result reads beyond its score (design/match-deciders.md section 3.5):
 * one helper says it, so no screen words "pror." or "4-3 pen." by itself. The
 * big score never changes; the shoot-out's numbers are never added to it.
 */

/** Whether `match` is the game that settles `tie`: its last leg. */
function settles(tie: KnockoutTie | undefined, match: Pick<Match, 'id'>): tie is KnockoutTie {
  return tie !== undefined && tie.legs.at(-1)?.id === match.id
}

/**
 * A game's result, its decider read against what it settles: a knockout
 * tie's last leg is level when the aggregate is, not when the game is.
 */
export function gameResultOf(
  match: Match,
  events: readonly MatchEvent[],
  tie?: KnockoutTie,
): MatchResult {
  if (settles(tie, match) && tie.rule.legs === 2 && tie.aggregate !== undefined) {
    return matchResultOf(match, events, { level: tie.aggregate.home === tie.aggregate.away })
  }
  return matchResultOf(match, events)
}

/**
 * The parts after the score, in order, as text. Empty when the score says it
 * all. Pass `tie` only for the game that is a knockout tie's last leg.
 */
export function useResultNote(): (
  result: MatchResult,
  names: Record<Side, string>,
  tie?: KnockoutTie,
) => string[] {
  const intl = useIntl()
  return function note(result, names, tie) {
    return resultNoteParts(intl, result, names, tie)
  }
}

/** A result as one line of text, for messages and share images: "2-2 (4-3 pen.)". */
export function resultText(
  intl: IntlShape,
  result: MatchResult,
  names: Record<Side, string>,
): string {
  const note = noteText(resultNoteParts(intl, result, names))
  return note === '' ? scoreText(result.score) : scoreText(result.score) + space + note
}

/** {@link useResultNote} outside a component. */
export function resultNoteParts(
  intl: IntlShape,
  result: MatchResult,
  names: Record<Side, string>,
  tie?: KnockoutTie,
): string[] {
  const parts: string[] = []
  if (tie?.rule.legs === 2 && tie.aggregate !== undefined && tie.winner !== undefined) {
    parts.push(
      intl.formatMessage({ id: 'result.note.aggregate' }, { score: scoreText(tie.aggregate) }),
    )
  }
  const level = result.score.home === result.score.away
  if (result.extraTime !== undefined) {
    if (!result.extraTime.goldenGoal) {
      parts.push(intl.formatMessage({ id: 'result.note.extraTime' }))
    } else if (!level) {
      parts.push(intl.formatMessage({ id: 'result.note.goldenGoal' }))
    }
  }
  const { decider } = result
  if (decider?.kind === 'shootout') {
    if (decider.score !== null) {
      parts.push(
        intl.formatMessage(
          { id: 'result.note.shootout' },
          { score: scoreText(decider.score), style: decider.style },
        ),
      )
    } else if (decider.state !== undefined) {
      parts.push(
        intl.formatMessage(
          { id: 'result.note.shootout.live' },
          { score: scoreText(decider.state.scored), style: decider.style },
        ),
      )
    }
  } else if (decider?.kind === 'call') {
    parts.push(
      intl.formatMessage(
        { id: 'result.note.call' },
        { team: names[decider.winner], by: decider.by },
      ),
    )
  } else if (tie?.decided?.by === 'betterPlaced') {
    parts.push(intl.formatMessage({ id: 'result.note.betterPlaced' }, { team: names.home }))
  }
  return parts
}

/** The parts as one piece of text to follow a score: "(pror., 4-3 pen.)", or empty. */
export function noteText(parts: readonly string[]): string {
  return parts.length === 0 ? '' : parens(parts.join(comma))
}

/** "(pror., 4-3 pen.)" under or beside a score, small and muted; nothing when there is none. */
export function ResultNote({
  result,
  names,
  tie,
  className,
}: {
  result: MatchResult
  names: Record<Side, string>
  tie?: KnockoutTie | undefined
  className?: string
}) {
  const note = useResultNote()
  const text = noteText(note(result, names, tie))
  if (text === '') return null
  return (
    <span className={cn('text-xs text-text-muted', className)} data-testid="result-note">
      {text}
    </span>
  )
}
