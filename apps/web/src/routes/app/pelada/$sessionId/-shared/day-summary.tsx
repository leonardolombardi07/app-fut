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
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { dot, scoreText, space } from '@/lib/punctuation'
import { PlayerAvatar } from '../../../-shared/player-avatar'
import { PlayerLink } from '../../../-shared/player-peek'
import { reveal } from '../../../-shared/reveal'
import { nameOf, type Squad } from '../../../-shared/use-squad'
import { type SessionPlay } from './use-session-play'
import { sideName } from '@/lib/team-label'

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
  kicksScored: 'day.stat.kicksScored',
  kicksMissed: 'day.stat.kicksMissed',
  kickSaves: 'day.stat.kickSaves',
}

/** Each number's label as it fits under it; the full one is still read out. */
const shortOf = {
  'day.goals': 'day.short.goals',
  'day.matches': 'day.short.matches',
  'day.assists': 'day.short.assists',
  'day.players': 'day.short.players',
  'day.scorers': 'day.short.scorers',
  'day.goalsPerMatch': 'day.short.goalsPerMatch',
  'day.biggestWin': 'day.short.biggestWin',
  'day.minutes': 'day.short.minutes',
  'day.draws': 'day.short.draws',
  'day.shootouts': 'day.short.shootouts',
  'day.cards': 'day.short.cards',
  'day.yellow': 'day.short.yellow',
  'day.red': 'day.short.red',
  'day.penalties': 'day.short.penalties',
  'day.ownGoals': 'day.short.ownGoals',
  'day.saves': 'day.short.saves',
  'day.woodwork': 'day.short.woodwork',
  'day.penaltiesMissed': 'day.short.penaltiesMissed',
} as const satisfies Partial<Record<MessageKey, MessageKey>>

type DayLabel = keyof typeof shortOf

const pressableClass =
  'cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

type Play = Pick<SessionPlay, 'day' | 'leaders' | 'numbers' | 'table' | 'matches'>

/** A number of the day, and what pressing it does: rank players by a stat, or open a match. */
type Item = {
  key: string
  label: DayLabel
  value: string
  hint?: string
  stat?: DayStat
  match?: { sessionId: SessionId; matchId: MatchId }
  testId?: string
}

/**
 * The day in numbers. Every number sits in one row that scrolls sideways,
 * the most telling first, so the ranking under it keeps its place. Every
 * number that can rank players is also the switch to its ranking, and the
 * biggest win opens its match. Never a nag to log more: a number the data
 * cannot back is simply not offered, and how much was logged is not shown.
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
  const rankingBox = useRef<HTMLDivElement>(null)
  const items = dayNumbers(play, intl)

  function choose(stat: DayStat) {
    setChosen(stat)
    setExpanded(false)
    /* On a phone the ranking can sit below the fold: show it changing. */
    reveal(rankingBox)
  }

  /** Whether pressing a number ranks by its stat. */
  function ranks(stat: DayStat | undefined): stat is DayStat {
    return switchable && stat !== undefined && stats.includes(stat)
  }

  function tile(item: Item) {
    const testId = item.testId ?? `day-number-${item.key}`
    const shortText = intl.formatMessage({ id: shortOf[item.label] })
    const fullText = intl.formatMessage({ id: item.label })
    /* A plain number over a short label: no card, so many more fit in view. */
    function content(pressed: boolean) {
      return (
        <>
          <span
            className={cn(
              'flex items-center gap-0.5 font-display text-2xl leading-none whitespace-nowrap tabular-nums',
              pressed && 'text-action',
            )}
          >
            {item.value}
            {item.match ? (
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
            ) : null}
          </span>
          <span className="text-xs leading-tight text-text-muted">
            {/* Read out as shown, then in full where the short one cuts it. */}
            <span className="whitespace-nowrap">{shortText}</span>
            {fullText === shortText ? null : (
              <span className="sr-only">
                {space}
                {fullText}
              </span>
            )}
            {item.hint === undefined ? null : (
              <span className="block max-w-24 truncate">{item.hint}</span>
            )}
          </span>
        </>
      )
    }
    /* Still a 44px target; the pressed one is marked by its colour and a line under it. */
    const numberClass =
      'flex h-full min-h-14 min-w-12 flex-col justify-start gap-1 rounded-md border-b-2 px-1.5 py-1.5'
    if (item.match) {
      return (
        <Link
          to="/app/pelada/$sessionId/partidas/$matchId"
          params={item.match}
          data-testid={testId}
          className={cn(pressableClass, numberClass, 'border-transparent hover:bg-surface-muted')}
        >
          {content(false)}
        </Link>
      )
    }
    const stat = item.stat
    if (!ranks(stat)) {
      return (
        <div className={cn(numberClass, 'border-transparent')} data-testid={testId}>
          {content(false)}
        </div>
      )
    }
    const pressed = stat === active
    return (
      <button
        type="button"
        aria-pressed={pressed}
        aria-controls={listId}
        data-testid={testId}
        onClick={() => {
          choose(stat)
        }}
        className={cn(
          pressableClass,
          numberClass,
          pressed ? 'border-action' : 'border-transparent hover:bg-surface-muted',
        )}
      >
        {content(pressed)}
      </button>
    )
  }

  const shown = expanded ? ranking : ranking.slice(0, shownRows)
  const hidden = ranking.length - shownRows

  return (
    <Card className="@container flex flex-col gap-3" data-testid="day-summary">
      <div
        role={switchable ? 'group' : undefined}
        aria-labelledby={switchable ? `${listId}-label` : undefined}
      >
        {switchable ? (
          <span id={`${listId}-label`} className="sr-only">
            <FormattedMessage id="day.stat" />
          </span>
        ) : null}
        <NumbersRail
          label={intl.formatMessage({ id: 'day.title' })}
          heading={
            <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id="day.title" />
            </h2>
          }
        >
          {items.map((item) => (
            /* As wide as its number: dense, so most days fit without scrolling. */
            <li key={item.key} className="shrink-0 snap-start">
              {tile(item)}
            </li>
          ))}
        </NumbersRail>
      </div>
      {active === undefined || ranking.length === 0 ? null : (
        <div
          ref={rankingBox}
          id={listId}
          className="flex scroll-mt-4 flex-col gap-1"
          aria-live="polite"
        >
          {switchable ? (
            <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id={captionOf[active]} />
            </h3>
          ) : null}
          <ol className="divide-y divide-border text-sm" data-testid="day-ranking">
            {shown.map((row) => {
              const person = squad.byId.get(row.playerId)
              return (
                <li key={row.playerId} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="flex min-w-0 items-center gap-2">
                    {person === undefined ? null : (
                      <PlayerLink
                        playerId={row.playerId}
                        tab="estatisticas"
                        redundant
                        className="shrink-0 rounded-full"
                      >
                        <PlayerAvatar player={person.player} size="sm" zoomable={false} />
                      </PlayerLink>
                    )}
                    <PlayerLink
                      playerId={row.playerId}
                      tab="estatisticas"
                      className="min-w-0 truncate font-semibold underline-offset-4 hover:underline"
                    >
                      {nameOf(squad, row.playerId)}
                    </PlayerLink>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <RowValue row={row} stat={active} />
                  </span>
                </li>
              )
            })}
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

/**
 * A row of numbers that scrolls sideways: a finger swipes it, a mouse uses
 * the arrows at its ends, which show only while there is more that way.
 */
function NumbersRail({
  label,
  heading,
  children,
}: {
  label: string
  /** The card's title: the arrows sit at its right, never over a number. */
  heading: ReactNode
  children: ReactNode
}) {
  const intl = useIntl()
  const list = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })

  useEffect(() => {
    const element = list.current
    if (!element) return
    function measure() {
      if (!element) return
      const { scrollLeft, scrollWidth, clientWidth } = element
      setEnds({ start: scrollLeft <= 4, end: scrollLeft + clientWidth >= scrollWidth - 4 })
    }
    measure()
    element.addEventListener('scroll', measure, { passive: true })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      element.removeEventListener('scroll', measure)
      observer.disconnect()
    }
  }, [])

  function page(direction: 1 | -1) {
    const element = list.current
    if (!element) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollBy({
      left: direction * element.clientWidth * 0.8,
      behavior: reduce ? 'auto' : 'smooth',
    })
  }

  const fits = ends.start && ends.end
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        {heading}
        {/* From tablet width up: a phone swipes, a keyboard tabs through the numbers. */}
        {fits ? null : (
          <div className="hidden gap-1 md:flex">
            <IconButton
              label={intl.formatMessage({ id: 'day.numbers.previous' })}
              tabIndex={-1}
              disabled={ends.start}
              onClick={() => {
                page(-1)
              }}
              className="border border-border"
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
            <IconButton
              label={intl.formatMessage({ id: 'day.numbers.next' })}
              tabIndex={-1}
              disabled={ends.end}
              onClick={() => {
                page(1)
              }}
              className="border border-border"
            >
              <ChevronRight aria-hidden="true" />
            </IconButton>
          </div>
        )}
      </div>
      {/* Relative, so the numbers' hidden labels scroll inside it instead of widening the page. */}
      <ul
        ref={list}
        aria-label={label}
        className="scroll-strip relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-1 overflow-x-auto px-4 pb-1 @lg:gap-3"
        data-testid="day-numbers"
      >
        {children}
      </ul>
    </div>
  )
}

/**
 * Every number the log backs, from the most telling to the least, each with
 * what it ranks. Unrecorded numbers are left out, never 0.
 */
function dayNumbers(play: Play, intl: IntlShape): Item[] {
  const { numbers, day, leaders } = play
  const items: Item[] = []
  function count(key: string, label: DayLabel, value: number, stat: DayStat) {
    if (value > 0) items.push({ key, label, value: intl.formatNumber(value), stat })
  }
  items.push({
    key: 'goals',
    label: 'day.goals',
    value: intl.formatNumber(day.goals),
    stat: 'goals',
    testId: 'day-goals',
  })
  if (day.matches > 0) {
    items.push({
      key: 'matches',
      label: 'day.matches',
      value: intl.formatNumber(day.matches),
      stat: 'wins',
    })
  }
  count('assists', 'day.assists', leaders.assists, 'assists')
  if (numbers.players !== undefined) count('players', 'day.players', numbers.players, 'games')
  count('scorers', 'day.scorers', numbers.scorers, 'goals')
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
  if (several && numbers.biggestWin) {
    const win = numbers.biggestWin
    const winner = sideName(intl, play.table.teams.get(win.winner))
    const match = play.matches.find((row) => row.id === win.matchId)
    items.push({
      key: 'biggestWin',
      label: 'day.biggestWin',
      value: scoreText({ home: win.goalsFor, away: win.goalsAgainst }),
      ...(winner === '' ? {} : { hint: winner }),
      ...(match?.context.kind === 'session'
        ? { match: { sessionId: match.context.sessionId, matchId: match.id } }
        : {}),
    })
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
  count('draws', 'day.draws', numbers.draws, 'draws')
  if (numbers.shootouts > 0) {
    items.push({
      key: 'shootouts',
      label: 'day.shootouts',
      value: intl.formatNumber(numbers.shootouts),
    })
  }
  count('cards', 'day.cards', leaders.cards, 'cards')
  /* Only one colour shown: the cards already say it. */
  if (numbers.yellow > 0 && numbers.red > 0) {
    count('yellow', 'day.yellow', numbers.yellow, 'yellow')
    count('red', 'day.red', numbers.red, 'red')
  }
  count('penalties', 'day.penalties', numbers.penalties, 'penalties')
  count('ownGoals', 'day.ownGoals', numbers.ownGoals, 'ownGoals')
  count('saves', 'day.saves', numbers.saves, 'saves')
  count('woodwork', 'day.woodwork', numbers.woodwork, 'woodwork')
  count('penaltiesMissed', 'day.penaltiesMissed', numbers.penaltiesMissed, 'penaltiesMissed')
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
    case 'kicksScored':
      return <FormattedMessage id="day.row.kicksScored" values={{ count: row.kicksScored }} />
    case 'kicksMissed':
      return <FormattedMessage id="day.row.kicksMissed" values={{ count: row.kicksMissed }} />
    case 'kickSaves':
      return <FormattedMessage id="day.row.kickSaves" values={{ count: row.kickSaves }} />
  }
}
