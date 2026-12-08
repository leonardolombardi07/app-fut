import {
  deciderOf,
  extraTimeOf,
  goalLimitOf,
  goalLimitReached,
  maxGoalLimit,
  minGoalLimit,
  type Match,
  type MatchEvent,
  type Side,
} from '@repo/domain'
import { ChevronDown, Goal } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { setMatchGoalLimit } from '@/lib/data'
import { cn } from '@/lib/cn'
import { buzz } from './buzz'
import { soundHorn } from './match-clock'

/* The numbers a match is usually played to; the one it has is added when it is not among them. */
const usual = [1, 2, 3, 4, 5, 6]

/**
 * The number of goals a session match is played to and the side that reached
 * it. Reaching it sounds the horn once, as time running out does, and not on
 * a reload after it; an undone goal takes it back. Never in extra time or a
 * shoot-out. `silent`: a second screen
 * of the same match, whose pitch's own sounds it.
 */
export function useGoalLimit(
  /** Absent: no match on screen. */
  match: Pick<Match, 'context' | 'homeTeamId' | 'awayTeamId'> | undefined,
  events: readonly MatchEvent[],
  { silent = false }: { silent?: boolean } = {},
): { target: number | undefined; reached: Side | undefined } {
  const target = match === undefined ? undefined : goalLimitOf(match)
  /* Extra time and a shoot-out are past the clock and the goals alike. */
  const past =
    match === undefined ||
    extraTimeOf(events) !== undefined ||
    deciderOf(match, events)?.kind === 'shootout'
  const reached = past ? undefined : goalLimitReached(match, events)
  const wasReached = useRef(reached !== undefined)
  useEffect(() => {
    /* The horn vibrates too. */
    if (reached !== undefined && !wasReached.current && !silent) soundHorn()
    wasReached.current = reached !== undefined
  }, [reached, silent])
  return { target, reached }
}

const chip =
  'inline-flex min-h-12 items-center gap-1.5 rounded-full border-2 px-4 font-teletext text-lg tracking-widest uppercase'

/**
 * The match's number of goals on the scoreboard. `editable`: a tap changes it
 * for this match alone (`setMatchGoalLimit`), the day's rules stay.
 */
export function GoalLimitChip({
  match,
  target,
  reached,
  editable,
}: {
  match: Pick<Match, 'id'>
  target: number | undefined
  reached: boolean
  editable: boolean
}) {
  const intl = useIntl()
  const look = cn(
    chip,
    reached ? 'border-volt bg-volt text-on-volt' : 'border-on-stage-muted text-on-stage',
  )
  const label =
    target === undefined ? (
      <FormattedMessage id="play.goalLimit.none" />
    ) : (
      <FormattedMessage id="play.goalLimit" values={{ goals: target }} />
    )
  if (!editable) {
    return (
      <span className={look} data-testid="goal-limit">
        <Goal aria-hidden="true" className="size-5" />
        {label}
      </span>
    )
  }
  const options = [...new Set([...usual, ...(target === undefined ? [] : [target])])]
    .filter((goals) => goals >= minGoalLimit && goals <= maxGoalLimit)
    .sort((a, b) => a - b)
  return (
    <Menu
      align="center"
      trigger={
        <button type="button" className={look} data-testid="goal-limit">
          <Goal aria-hidden="true" className="size-5" />
          {label}
          <ChevronDown aria-hidden="true" className="size-4" />
          <span className="sr-only">
            <FormattedMessage id="play.goalLimit.menu" />
          </span>
        </button>
      }
    >
      <MenuRadioGroup
        heading={intl.formatMessage({ id: 'play.goalLimit.menu.hint' })}
        value={target === undefined ? 'none' : String(target)}
        onValueChange={(value) => {
          buzz()
          void setMatchGoalLimit({
            matchId: match.id,
            goalLimit: value === 'none' ? null : Number(value),
          })
        }}
      >
        {options.map((goals) => (
          <MenuRadioItem key={goals} value={String(goals)} testId={`goal-limit-${goals}`}>
            <FormattedMessage id="play.goalLimit" values={{ goals }} />
          </MenuRadioItem>
        ))}
        <MenuRadioItem value="none" testId="goal-limit-none">
          <FormattedMessage id="play.goalLimit.none" />
        </MenuRadioItem>
      </MenuRadioGroup>
    </Menu>
  )
}
