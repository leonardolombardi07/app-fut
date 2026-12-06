import {
  creditedGoals,
  scoringEvents,
  sideStart,
  squadOf,
  timedMinutes,
  type Match,
  type MatchEvent,
} from '@repo/domain'
import { ClipboardList, Clock, Plus, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { type AttachMedia } from '../../../../../-shared/media/line-media'
import { startOf, type MatchLength } from '../../../../../-shared/match/event-sheet'
import { LogEvent, type LogDraft } from '../../../../../-shared/match/log-event'
import { type Squad } from '../../../../../-shared/use-squad'

/**
 * What a game played or entered as a bare score still lacks, each one tap
 * from being filled: the goals with no scorer and no minute open the first
 * of them in the line's form (the next one comes up once it is saved), a side
 * with nobody opens the lineup editor, as does a game nobody ran the clock on
 * whose sides are still the whole rosters (who played is a guess there), and
 * any other line is one "+" away.
 * Every level of logging is valid, so nothing here is a fault: it is the
 * nudge to log what is known (C12.43).
 */
export function StillMissing({
  match,
  events,
  squad,
  length,
  onLineups,
  onAttach,
}: {
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  length: MatchLength
  /** Opens the lineup editor, wherever the page keeps it. */
  onLineups: () => void
  onAttach?: AttachMedia | undefined
}) {
  const intl = useIntl()
  const [draft, setDraft] = useState<LogDraft>()
  const unnamed = creditedGoals(events).filter((goal) => goal.scorerId === undefined)
  const untimed = scoringEvents(events).filter((line) => line.minute === undefined)
  const unlined = (['home', 'away'] as const).filter((which) => {
    const side = sideStart(match, events, which)
    return side !== undefined && squadOf(side.lineup).length === 0
  }).length
  /*
   * A bare score: no clock ran and nobody said who played, so each side is
   * its whole roster, credited as having played. Once a lineup is fixed or a
   * substitution logged, who played was said.
   */
  const guessed =
    unlined === 0 &&
    timedMinutes(match) === undefined &&
    !events.some(
      (event) =>
        event.status === 'official' && (event.type === 'lineup' || event.type === 'substitution'),
    )
  if (unnamed.length + untimed.length + unlined === 0 && !guessed) return null
  const title = intl.formatMessage({ id: 'game.page.missing.title' })

  return (
    <Card className="flex flex-col gap-2" data-testid="game-missing">
      <div className="flex items-center gap-1">
        <h2 className="font-semibold">{title}</h2>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'game.page.missing.help' })} />
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {unnamed[0] === undefined ? null : (
          <Row
            icon={<UserRound aria-hidden="true" className="size-5" />}
            text={intl.formatMessage(
              { id: 'game.page.missing.scorers' },
              { count: unnamed.length },
            )}
            action={intl.formatMessage({ id: 'game.page.missing.scorers.action' })}
            testId="missing-scorers"
            onAct={() => {
              const [first] = unnamed
              if (first)
                setDraft({ step: 'form', draft: { start: startOf(first), editing: first } })
            }}
          />
        )}
        {untimed[0] === undefined ? null : (
          <Row
            icon={<Clock aria-hidden="true" className="size-5" />}
            text={intl.formatMessage(
              { id: 'game.page.missing.minutes' },
              { count: untimed.length },
            )}
            action={intl.formatMessage({ id: 'game.page.missing.minutes.action' })}
            testId="missing-minutes"
            onAct={() => {
              const [first] = untimed
              if (first)
                setDraft({ step: 'form', draft: { start: startOf(first), editing: first } })
            }}
          />
        )}
        {unlined === 0 ? null : (
          <Row
            icon={<ClipboardList aria-hidden="true" className="size-5" />}
            text={intl.formatMessage({ id: 'game.page.missing.lineups' }, { count: unlined })}
            action={intl.formatMessage({ id: 'game.page.missing.lineups.action' })}
            testId="missing-lineups"
            onAct={onLineups}
          />
        )}
        {guessed ? (
          <Row
            icon={<ClipboardList aria-hidden="true" className="size-5" />}
            text={intl.formatMessage({ id: 'game.page.missing.whoPlayed' })}
            action={intl.formatMessage({ id: 'game.page.missing.whoPlayed.action' })}
            testId="missing-who-played"
            onAct={onLineups}
          />
        ) : null}
        <Row
          icon={<Plus aria-hidden="true" className="size-5" />}
          text={intl.formatMessage({ id: 'game.page.missing.more' })}
          action={intl.formatMessage({ id: 'game.page.missing.more.action' })}
          testId="missing-more"
          onAct={() => {
            setDraft({ step: 'pick' })
          }}
        />
      </ul>
      <LogEvent
        draft={draft}
        onDraftChange={setDraft}
        match={match}
        events={events}
        squad={squad}
        session={length}
        onAttach={onAttach}
      />
    </Card>
  )
}

/** One thing to add: what is missing, and the one tap that adds it. */
function Row({
  icon,
  text,
  action,
  testId,
  onAct,
}: {
  icon: ReactNode
  text: string
  action: string
  testId: string
  onAct: () => void
}) {
  return (
    <li>
      {/* The whole row is the target: a thumb need not find the small button. */}
      <button
        type="button"
        data-testid={testId}
        onClick={onAct}
        className="flex min-h-14 w-full items-center gap-3 rounded-xl py-2 text-left hover:bg-surface-muted"
      >
        <span className="text-text-muted">{icon}</span>
        <span className="min-w-0 flex-1 font-semibold">{text}</span>
        <span className={buttonClass({ variant: 'secondary', size: 'sm' })}>{action}</span>
      </button>
    </li>
  )
}
