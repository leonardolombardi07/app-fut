import {
  dayStats,
  goalsPerGame,
  rankDay,
  type DayPlayerRow,
  type DayStat,
  type MatchId,
  type SessionId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { dot, scoreText } from '@/lib/punctuation'
import { nameOf, type Squad } from '../../../-shared/use-squad'
import { PlayerLink } from '../../../-shared/player-peek'
import { type SessionPlay } from './use-session-play'

const shownRows = 5

const captionOf: Record<DayStat, MessageKey> = {
  goals: 'day.stat.goals',
  assists: 'day.stat.assists',
  wins: 'day.stat.wins',
  cards: 'day.stat.cards',
  minutes: 'day.stat.minutes',
  goalsPerGame: 'day.stat.goalsPerGame',
  games: 'day.stat.games',
  draws: 'day.stat.draws',
  yellow: 'day.stat.yellow',
  red: 'day.stat.red',
  penalties: 'day.stat.penalties',
  penaltiesMissed: 'day.stat.penaltiesMissed',
  ownGoals: 'day.stat.ownGoals',
  saves: 'day.stat.saves',
  woodwork: 'day.stat.woodwork',
}

const pressableClass =
  'cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

type Play = Pick<SessionPlay, 'day' | 'leaders' | 'numbers' | 'table' | 'matches'>

/** A number of the day, and what pressing it does: rank players by a stat, or open a match. */
type Item = {
  key: string
  label: MessageKey
  value: string
  hint?: string
  stat?: DayStat
  match?: { sessionId: SessionId; matchId: MatchId }
}

/**
 * The day in numbers, and how much of it was logged. Every number that can
 * rank players is also the switch to its ranking, and the biggest win opens
 * its match. Never a nag to log more: a number the data cannot back is simply
 * not offered.
 */
export function DaySummaryCard({
  play,
  squad,
  footer,
}: {
  play: Play
  squad: Squad
  /** Under the ranking, e.g. the way to the day's full statistics. */
  footer?: ReactNode
}) {
  const intl = useIntl()
  const { day, leaders } = play
  const stats = useMemo(() => dayStats(leaders, day.goals), [leaders, day.goals])
  const [chosen, setChosen] = useState<DayStat>('goals')
  const [expanded, setExpanded] = useState(false)
  /* A stat can vanish when a log is corrected: fall back instead of showing nothing. */
  const active = stats.includes(chosen) ? chosen : stats.at(0)
  const ranking = useMemo(
    () => (active === undefined ? [] : rankDay(leaders, active)),
    [leaders, active],
  )
  const switchable = stats.length > 1
  const listId = useId()
  const more = moreNumbers(play, intl)

  function choose(stat: DayStat) {
    setChosen(stat)
    setExpanded(false)
  }

  /** Whether pressing a number ranks by its stat. */
  function ranks(stat: DayStat | undefined): stat is DayStat {
    return switchable && stat !== undefined && stats.includes(stat)
  }

  function headline(stat: DayStat | undefined, value: number, label: MessageKey, testId?: string) {
    const content = (
      <>
        <span className="text-xs text-text-muted">
          <FormattedMessage id={label} />
        </span>
        <span className="font-display text-5xl leading-none" data-testid={testId}>
          {value}
        </span>
      </>
    )
    if (!ranks(stat)) {
      return <div className="flex flex-col-reverse gap-1 px-4 py-2">{content}</div>
    }
    const pressed = stat === active
    return (
      <button
        type="button"
        aria-pressed={pressed}
        aria-controls={listId}
        data-testid={`day-stat-${stat}`}
        onClick={() => {
          choose(stat)
        }}
        className={cn(
          pressableClass,
          'flex min-h-11 flex-col-reverse items-start gap-1 rounded-lg border px-4 py-2',
          pressed ? 'border-action bg-surface-muted' : 'border-transparent hover:bg-surface-muted',
        )}
      >
        {content}
      </button>
    )
  }

  function small(item: Item) {
    const content = (
      <>
        <dt className="text-xs text-text-muted">
          <FormattedMessage id={item.label} />
          {item.hint === undefined ? null : <span className="block truncate">{item.hint}</span>}
        </dt>
        <dd className="flex items-center justify-between gap-1 font-display text-2xl leading-none tabular-nums">
          {item.value}
          {item.match ? (
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          ) : null}
        </dd>
      </>
    )
    const tileClass =
      'flex min-h-16 min-w-0 flex-col-reverse justify-end gap-0.5 rounded-xl border px-3 py-2'
    if (item.match) {
      return (
        <Link
          key={item.key}
          to="/app/pelada/$sessionId/partidas/$matchId"
          params={item.match}
          data-testid={`day-number-${item.key}`}
          className={cn(
            pressableClass,
            tileClass,
            'border-transparent bg-surface-muted hover:border-border',
          )}
        >
          {content}
        </Link>
      )
    }
    const stat = item.stat
    if (!ranks(stat)) {
      return (
        <div
          key={item.key}
          className={cn(tileClass, 'border-transparent bg-surface-muted')}
          data-testid={`day-number-${item.key}`}
        >
          {content}
        </div>
      )
    }
    const pressed = stat === active
    return (
      <button
        key={item.key}
        type="button"
        aria-pressed={pressed}
        aria-controls={listId}
        data-testid={`day-number-${item.key}`}
        onClick={() => {
          choose(stat)
        }}
        className={cn(
          pressableClass,
          tileClass,
          pressed
            ? 'border-action bg-surface-muted'
            : 'border-transparent bg-surface-muted hover:border-border',
        )}
      >
        {content}
      </button>
    )
  }

  const shown = expanded ? ranking : ranking.slice(0, shownRows)
  const hidden = ranking.length - shownRows

  return (
    <Card className="@container flex flex-col gap-3" data-testid="day-summary">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="day.title" />
        </h2>
        <Badge>
          <FormattedMessage id={`day.detail.${day.detail}`} />
        </Badge>
      </div>
      <div
        className="flex flex-col gap-2"
        role={switchable ? 'group' : undefined}
        aria-labelledby={switchable ? `${listId}-label` : undefined}
      >
        {switchable ? (
          <span id={`${listId}-label`} className="sr-only">
            <FormattedMessage id="day.stat" />
          </span>
        ) : null}
        {/* Sized to their numbers: they share a line while they fit and wrap only when they do not. */}
        <div className="-mx-2 flex flex-wrap gap-1">
          {headline('goals', day.goals, 'day.goals', 'day-goals')}
          {day.matches === 0 ? null : headline('wins', day.matches, 'day.matches')}
          {leaders.assists === 0 ? null : headline('assists', leaders.assists, 'day.assists')}
          {leaders.cards === 0 ? null : headline('cards', leaders.cards, 'day.cards')}
        </div>
        {more.length === 0 ? null : (
          <dl
            className="grid grid-cols-2 gap-2 @xs:grid-cols-3 @lg:grid-cols-4"
            data-testid="day-more-numbers"
          >
            {more.map(small)}
          </dl>
        )}
      </div>
      {active === undefined || ranking.length === 0 ? null : (
        <div id={listId} className="flex flex-col gap-1" aria-live="polite">
          {switchable ? (
            <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id={captionOf[active]} />
            </h3>
          ) : null}
          <ol className="divide-y divide-border text-sm" data-testid="day-ranking">
            {shown.map((row) => (
              <li key={row.playerId} className="flex justify-between gap-3 py-1.5">
                <PlayerLink
                  playerId={row.playerId}
                  tab="estatisticas"
                  className="min-w-0 truncate font-semibold underline-offset-4 hover:underline"
                >
                  {nameOf(squad, row.playerId)}
                </PlayerLink>
                <span className="shrink-0 text-right tabular-nums">
                  <RowValue row={row} stat={active} />
                </span>
              </li>
            ))}
          </ol>
          {hidden > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="self-start px-0"
              aria-expanded={expanded}
              aria-controls={listId}
              data-testid="day-ranking-more"
              onClick={() => {
                setExpanded(!expanded)
              }}
            >
              {expanded ? (
                <FormattedMessage id="day.less" />
              ) : (
                <FormattedMessage id="day.more" values={{ count: hidden }} />
              )}
            </Button>
          ) : null}
        </div>
      )}
      {footer}
    </Card>
  )
}

/** Everything else the log backs, each with what it ranks. Unrecorded numbers are left out, never 0. */
function moreNumbers(play: Play, intl: IntlShape): Item[] {
  const { numbers, day } = play
  const items: Item[] = []
  function count(key: string, label: MessageKey, value: number, stat: DayStat) {
    if (value > 0) items.push({ key, label, value: intl.formatNumber(value), stat })
  }
  if (numbers.minutes) {
    items.push({
      key: 'minutes',
      label: 'day.minutes',
      value: intl.formatMessage({ id: 'day.minutes.value' }, { minutes: numbers.minutes.total }),
      stat: 'minutes',
      ...(numbers.minutes.matches < day.matches
        ? {
            hint: intl.formatMessage(
              { id: 'day.minutes.partial' },
              { count: numbers.minutes.matches },
            ),
          }
        : {}),
    })
  }
  /* With one match its average is its score and its biggest win is the match: both say nothing new. */
  const several = day.matches > 1
  if (several && numbers.goalsPerMatch !== undefined && day.goalsInMatches > 0) {
    items.push({
      key: 'goalsPerMatch',
      label: 'day.goalsPerMatch',
      value: intl.formatNumber(numbers.goalsPerMatch, { maximumFractionDigits: 1 }),
      stat: 'goalsPerGame',
    })
  }
  if (numbers.players !== undefined) count('players', 'day.players', numbers.players, 'games')
  count('scorers', 'day.scorers', numbers.scorers, 'goals')
  if (several && numbers.biggestWin) {
    const win = numbers.biggestWin
    const winner = play.table.teams.get(win.winner)?.name
    const match = play.matches.find((row) => row.id === win.matchId)
    items.push({
      key: 'biggestWin',
      label: 'day.biggestWin',
      value: scoreText({ home: win.goalsFor, away: win.goalsAgainst }),
      ...(winner === undefined ? {} : { hint: winner }),
      ...(match?.context.kind === 'session'
        ? { match: { sessionId: match.context.sessionId, matchId: match.id } }
        : {}),
    })
  }
  count('draws', 'day.draws', numbers.draws, 'draws')
  count('yellow', 'day.yellow', numbers.yellow, 'yellow')
  count('red', 'day.red', numbers.red, 'red')
  count('penalties', 'day.penalties', numbers.penalties, 'penalties')
  count('penaltiesMissed', 'day.penaltiesMissed', numbers.penaltiesMissed, 'penaltiesMissed')
  count('ownGoals', 'day.ownGoals', numbers.ownGoals, 'ownGoals')
  count('saves', 'day.saves', numbers.saves, 'saves')
  count('woodwork', 'day.woodwork', numbers.woodwork, 'woodwork')
  return items
}

function RowValue({ row, stat }: { row: DayPlayerRow; stat: DayStat }): ReactNode {
  const intl = useIntl()
  switch (stat) {
    case 'goals':
      return <FormattedMessage id="common.goals" values={{ count: row.goals }} />
    case 'assists':
      return <FormattedMessage id="day.row.assists" values={{ count: row.assists }} />
    case 'wins':
      return <FormattedMessage id="day.row.wins" values={{ won: row.won, games: row.games }} />
    case 'cards':
      return (
        <>
          {row.yellow > 0 ? (
            <FormattedMessage id="day.row.yellow" values={{ count: row.yellow }} />
          ) : null}
          {row.yellow > 0 && row.red > 0 ? dot : null}
          {row.red > 0 ? <FormattedMessage id="day.row.red" values={{ count: row.red }} /> : null}
        </>
      )
    case 'minutes':
      return (
        <FormattedMessage
          id="day.row.minutes"
          values={{ minutes: row.minutes, games: row.games }}
        />
      )
    case 'goalsPerGame':
      return (
        <FormattedMessage
          id="day.row.goalsPerGame"
          values={{
            rate: intl.formatNumber(goalsPerGame(row), { maximumFractionDigits: 2 }),
            goals: row.goals,
            games: row.games,
          }}
        />
      )
    case 'games':
      return <FormattedMessage id="day.row.games" values={{ count: row.games }} />
    case 'draws':
      return <FormattedMessage id="day.row.draws" values={{ count: row.drawn }} />
    case 'yellow':
      return <FormattedMessage id="day.row.yellow" values={{ count: row.yellow }} />
    case 'red':
      return <FormattedMessage id="day.row.red" values={{ count: row.red }} />
    case 'penalties':
      return <FormattedMessage id="day.row.penalties" values={{ count: row.penalties }} />
    case 'penaltiesMissed':
      return (
        <FormattedMessage id="day.row.penaltiesMissed" values={{ count: row.penaltiesMissed }} />
      )
    case 'ownGoals':
      return <FormattedMessage id="day.row.ownGoals" values={{ count: row.ownGoals }} />
    case 'saves':
      return <FormattedMessage id="day.row.saves" values={{ count: row.saves }} />
    case 'woodwork':
      return <FormattedMessage id="day.row.woodwork" values={{ count: row.woodwork }} />
  }
}
