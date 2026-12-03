import {
  cardColours,
  type CardColour,
  type Group,
  type GroupId,
  type MatchTeam,
  type PlayResult,
  type PlayerHistoryDay,
  type PlayerMatch,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CardMark } from '@/components/ui/card-mark'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, scoreText, space, unknownValue } from '@/lib/punctuation'
import { GroupMark } from '../group-mark'
import { ResultDisc, ResultRecord } from '../result-disc'
import { occasionLink } from './occasion'

/*
 * One player's games, day by day: each day they played as a card that leads
 * to its pelada or championship, and under it their matches of that day with
 * how each went and what they did in it. The days and matches are the ones
 * the statistics above it counted (`playerHistory`), so the two agree.
 *
 * Every level of logging shows: a day known by presence or by its total has
 * no match to list and says so; a match that names them without a lineup
 * shows with no result.
 */

type Filter = 'all' | PlayResult | 'scored' | 'assisted'
/** Which of a player's matches to list, such as only those they won. */
export type MatchFilter = Filter
/** Which of a player's games a list starts on. */
export type HistoryFilter = Filter
const filters: readonly Filter[] = ['all', 'won', 'drawn', 'lost', 'scored', 'assisted']

const filterLabel: Record<Filter, MessageKey> = {
  all: 'matchHistory.filter.all',
  won: 'matchHistory.filter.won',
  drawn: 'matchHistory.filter.drawn',
  lost: 'matchHistory.filter.lost',
  scored: 'matchHistory.filter.scored',
  assisted: 'matchHistory.filter.assisted',
}

function passes(match: PlayerMatch, filter: Filter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'scored':
      return match.goals > 0
    case 'assisted':
      return match.assists > 0
    case 'won':
    case 'drawn':
    case 'lost':
      return match.result === filter
  }
}

/** A match shows once per side the player was on, so the side is part of its key. */
function lineKey(item: PlayerMatch): string {
  return `${item.match.id}:${item.side ?? ''}`
}

/** Days shown at first, and added by each "show more": a career is hundreds of them. */
const pageSize = 12

/** The group a day belongs to; a championship may have none. */
function groupIdOf(day: PlayerHistoryDay): GroupId | undefined {
  return day.session?.groupId ?? day.competition?.groupId
}

export function MatchHistory({
  days,
  groups,
  initialFilter = 'all',
}: {
  /** Oldest first, as `playerHistory` gives them. */
  days: readonly PlayerHistoryDay[]
  /** Names each day's group, on a list that crosses groups. */
  groups?: ReadonlyMap<GroupId, Group> | undefined
  /** The matches listed first, such as the wins from a count of wins. */
  initialFilter?: Filter
}) {
  const intl = useIntl()
  const [filter, setFilter] = useState<Filter>(initialFilter)
  const [shown, setShown] = useState(pageSize)

  const counts = useMemo(() => {
    const matches = days.flatMap((day) => day.matches)
    return new Map(
      filters.map((each) => [each, matches.filter((match) => passes(match, each)).length]),
    )
  }, [days])
  /* Newest first. A filter keeps only the days with a match that passes it. */
  const listed = useMemo(() => {
    const newest = [...days].reverse()
    if (filter === 'all') return newest.map((day) => ({ day, matches: day.matches }))
    return newest.flatMap((day) => {
      const matches = day.matches.filter((match) => passes(match, filter))
      return matches.length === 0 ? [] : [{ day, matches }]
    })
  }, [days, filter])
  const games = days.reduce((sum, day) => sum + day.totals.games, 0)

  if (days.length === 0) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: 'matchHistory.empty' })}
        description={intl.formatMessage({ id: 'matchHistory.empty.hint' })}
      />
    )
  }

  const left = listed.length - shown
  return (
    <div className="@container flex flex-col gap-4" data-testid="match-history">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-text-muted" data-testid="match-history-summary">
          <FormattedMessage id="matchHistory.summary" values={{ days: days.length, games }} />
        </p>
        {/* Days known by presence or a total alone have no match to filter. */}
        <div
          role="group"
          hidden={(counts.get('all') ?? 0) === 0}
          aria-label={intl.formatMessage({ id: 'matchHistory.filter' })}
          className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
        >
          {filters.map((each) => (
            <Chip
              key={each}
              active={filter === each}
              data-testid={`match-history-filter-${each}`}
              onClick={() => {
                setFilter(each)
                setShown(pageSize)
              }}
            >
              {intl.formatMessage({ id: filterLabel[each] })}
              <span className="tabular-nums">{intl.formatNumber(counts.get(each) ?? 0)}</span>
            </Chip>
          ))}
        </div>
      </div>

      {listed.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'matchHistory.filter.empty' })}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setFilter('all')
              }}
            >
              {intl.formatMessage({ id: 'matchHistory.filter.clear' })}
            </Button>
          }
        />
      ) : (
        /* Cards read across and then down, newest first, as many columns as fit a scoreline. */
        <ul className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-2 @7xl:grid-cols-3">
          {listed.slice(0, shown).map(({ day, matches }) => {
            const groupId = groupIdOf(day)
            return (
              <li key={day.key} className="min-w-0">
                <DayCard
                  day={day}
                  matches={matches}
                  group={groupId === undefined ? undefined : groups?.get(groupId)}
                />
              </li>
            )
          })}
        </ul>
      )}

      {left > 0 ? (
        <div className="flex flex-col items-center gap-1">
          <Button
            variant="secondary"
            data-testid="match-history-more"
            onClick={() => {
              setShown(shown + pageSize)
            }}
          >
            {intl.formatMessage({ id: 'matchHistory.more' })}
          </Button>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="matchHistory.more.left" values={{ count: left }} />
          </p>
        </div>
      ) : null}
    </div>
  )
}

/** A date with its year: a history runs across years. */
function useDayLabel(): (day: PlayerHistoryDay) => string {
  const intl = useIntl()
  return (day) =>
    day.startsAt === null
      ? intl.formatMessage({ id: 'matchHistory.day.undated' })
      : intl.formatDate(day.startsAt, {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
}

function DayCard({
  day,
  matches,
  group,
}: {
  day: PlayerHistoryDay
  /** The day's matches the filter kept. */
  matches: readonly PlayerMatch[]
  group: Group | undefined
}) {
  const intl = useIntl()
  const dayLabel = useDayLabel()
  const { totals } = day
  const title =
    day.occasion.kind === 'session'
      ? (day.session?.name ?? intl.formatMessage({ id: 'matchHistory.day.session' }))
      : (day.competition?.name ?? '')
  /*
   * Matches, not games: someone on both sides of a match has two games in it
   * (and two results), which the day says apart so "3 de 2" never shows.
   */
  const played = new Set(
    day.matches.flatMap((item) => (item.result === null ? [] : [item.match.id])),
  ).size
  const facts = [
    ...(totals.games === 0
      ? []
      : [
          intl.formatMessage(
            { id: 'matchHistory.day.games' },
            { count: played, total: day.dayMatches },
          ),
          ...(totals.games > played
            ? [
                intl.formatMessage(
                  { id: 'matchHistory.day.bothSides' },
                  { count: totals.games - played },
                ),
              ]
            : []),
        ]),
    ...(totals.goals === 0
      ? []
      : [intl.formatMessage({ id: 'matchHistory.day.goals' }, { count: totals.goals })]),
    ...(totals.assists === 0
      ? []
      : [intl.formatMessage({ id: 'matchHistory.day.assists' }, { count: totals.assists })]),
  ]
  /* On a list that crosses groups the group leads: the same weekday repeats in each. */
  const when = group === undefined ? dayLabel(day) : `${group.name}${dot}${dayLabel(day)}`
  /* What a day says when it has no match of theirs to list. */
  const note: MessageKey | undefined =
    day.matches.length > 0
      ? undefined
      : totals.goals > 0
        ? 'matchHistory.day.totalOnly'
        : 'matchHistory.day.noMatches'
  return (
    <Card className="flex flex-col gap-1 p-0" data-testid="history-day">
      <Link
        {...occasionLink(day.occasion)}
        className="flex min-h-16 items-center gap-3 rounded-t-2xl px-4 py-3 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
      >
        {group === undefined ? null : <GroupMark group={group} size="sm" />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
            {when}
          </span>
          <span className="truncate font-semibold">{title}</span>
          {facts.length === 0 && totals.games === 0 ? null : (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-muted">
              {facts.length === 0 ? null : <span>{facts.join(dot)}</span>}
              {totals.games === 0 ? null : <ResultRecord record={totals} />}
            </span>
          )}
        </span>
        <span className="sr-only">
          <FormattedMessage id={`matchHistory.day.open.${day.occasion.kind}`} />
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      </Link>
      {note === undefined ? null : (
        <p className="border-t border-border px-4 py-3 text-sm text-text-muted">
          <FormattedMessage id={note} />
        </p>
      )}
      {matches.length === 0 ? null : (
        <ul className="divide-y divide-border border-t border-border">
          {matches.map((item) => (
            <li key={lineKey(item)}>
              <MatchLine item={item} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** The result as a disc, or a dashed one when the lineup is unknown. */
function ResultMark({ result }: { result: PlayResult | null }) {
  if (result !== null) return <ResultDisc result={result} size="md" />
  return (
    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-border text-sm font-bold text-text-muted">
      <span aria-hidden="true">{unknownValue}</span>
      <span className="sr-only">
        <FormattedMessage id="matchHistory.match.noLineup" />
      </span>
    </span>
  )
}

function TeamName({
  team,
  mine,
  end = false,
}: {
  team: MatchTeam | undefined
  /** The side the player was on, told apart by weight. */
  mine: boolean
  /** The home side reads towards the score. */
  end?: boolean
}) {
  if (!team) return <span className="min-w-0 flex-1" />
  return (
    <span
      className={cn(
        'flex min-w-0 flex-1 items-center gap-2',
        end && 'flex-row-reverse text-right',
        mine ? 'font-semibold text-text' : 'text-text-muted',
      )}
    >
      <TeamBadge colours={team.colours} picture={teamPicture(team)} name={team.name} size="sm" />
      <span className="min-w-0 truncate">{team.name}</span>
    </span>
  )
}

/**
 * One match from the player's side: the result, both teams with theirs in
 * bold, the score, and under it what they did. A pelada's match leads to its
 * page; a championship game has none, so its day's card is the way in.
 */
function MatchLine({
  item,
  kicker,
}: {
  item: PlayerMatch
  /** A line above the teams, such as the date on a list that mixes days. */
  kicker?: string | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const { match, teams, score, side, result } = item
  /** A card in words, with how many when more than one: the mark beside it is decorative. */
  function cardWords(colour: CardColour, count: number): string {
    const named = intl.formatMessage({ id: 'event.card.named' }, { card: colour })
    return count > 1 ? `${intl.formatNumber(count)}${space}${named}` : named
  }
  const did: ReactNode[] = [
    ...(result === null
      ? [<FormattedMessage key="lineup" id="matchHistory.match.noLineup" />]
      : []),
    ...(item.goals === 0
      ? []
      : [
          <span key="goals" className="font-semibold text-text">
            <FormattedMessage id="matchHistory.match.goals" values={{ count: item.goals }} />
          </span>,
        ]),
    ...(item.assists === 0
      ? []
      : [
          <FormattedMessage
            key="assists"
            id="matchHistory.match.assists"
            values={{ count: item.assists }}
          />,
        ]),
    ...(item.ownGoals === 0
      ? []
      : [
          <FormattedMessage
            key="ownGoals"
            id="matchHistory.match.ownGoals"
            values={{ count: item.ownGoals }}
          />,
        ]),
    ...cardColours.flatMap((colour) =>
      item.cards[colour] === 0
        ? []
        : [
            <span key={colour} className="inline-flex items-center gap-1">
              <CardMark colour={colour} size="sm" />
              {item.cards[colour] > 1 ? (
                <span aria-hidden="true" className="tabular-nums">
                  {intl.formatNumber(item.cards[colour])}
                </span>
              ) : null}
              <span className="sr-only">{cardWords(colour, item.cards[colour])}</span>
            </span>,
          ],
    ),
    ...(item.keeper ? [<FormattedMessage key="keeper" id="matchHistory.match.keeper" />] : []),
    ...(item.minutes === undefined ? [] : [format.duration(item.minutes)]),
  ]
  const body = (
    <>
      <ResultMark result={result} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {kicker === undefined ? null : (
          <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
            {kicker}
          </span>
        )}
        <span className="flex min-w-0 items-center gap-2">
          <TeamName team={teams.home} mine={side === 'home'} end />
          <span className="shrink-0 font-bold tabular-nums">{scoreText(score)}</span>
          <TeamName team={teams.away} mine={side === 'away'} />
        </span>
        {did.length === 0 ? null : (
          /* Inline, not a flex row: the dot's own spaces must survive between the pieces. */
          <span className="text-center text-sm text-text-muted">
            {did.map((piece, index) => (
              <Fragment key={index}>
                {index === 0 ? null : <span aria-hidden="true">{dot}</span>}
                {piece}
              </Fragment>
            ))}
          </span>
        )}
      </span>
    </>
  )
  const rowClass = 'flex min-h-14 items-center gap-3 px-4 py-2'
  if (match.context.kind !== 'session') {
    return (
      <span className={rowClass} data-testid="history-match">
        {body}
      </span>
    )
  }
  return (
    <Link
      to="/app/pelada/$sessionId/partidas/$matchId"
      params={{ sessionId: match.context.sessionId, matchId: match.id }}
      data-testid="history-match"
      className={cn(
        rowClass,
        'hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action',
      )}
    >
      {body}
      {/* The whole line is the link; on a phone the arrow's room goes to the team names. */}
      <ChevronRight
        aria-hidden="true"
        className="hidden size-4 shrink-0 text-text-muted @sm:block"
      />
    </Link>
  )
}

/** The most a summary's column lists, however tall it is. */
const mostRecent = 12

/** The fewest a column that fills its row lists: below that it grows instead. */
const fewestRecent = 3

/**
 * The last few matches, newest first, for a summary: each with its date, and
 * a way to the whole history. With `fill`, where its summary (a
 * `@container/summary`) is wide enough to set it beside the numbers, it takes
 * the height of its row and lists as many as fit whole, so the column is never
 * half empty; stacked, it lists `count`.
 */
export function RecentMatches({
  days,
  onSeeAll,
  count = 5,
  fill = false,
}: {
  days: readonly PlayerHistoryDay[]
  onSeeAll: () => void
  count?: number
  fill?: boolean
}) {
  const intl = useIntl()
  const dayLabel = useDayLabel()
  const most = fill ? mostRecent : count
  const recent = useMemo(
    () =>
      [...days]
        .reverse()
        .flatMap((day) => [...day.matches].reverse().map((item) => ({ day, item })))
        .slice(0, most),
    [days, most],
  )
  const region = useRef<HTMLDivElement>(null)
  const [fits, setFits] = useState(count)
  useEffect(() => {
    const element = region.current
    if (!fill || !element) return
    function measure() {
      if (!element) return
      const list = element.querySelector('ul')
      const first = element.querySelector('li')
      const line = first?.getBoundingClientRect().height ?? 0
      if (list === null || line === 0) return
      /* Stacked, the list is in the flow and sets its own height. */
      if (getComputedStyle(list).position !== 'absolute') {
        setFits(count)
        return
      }
      setFits(Math.max(fewestRecent, Math.floor(element.clientHeight / line)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [fill, count, recent.length])
  const shown = fill ? recent.slice(0, fits) : recent
  const list = (
    <ul
      className={cn(
        'divide-y divide-border',
        fill && '@4xl/summary:absolute @4xl/summary:inset-x-0 @4xl/summary:top-0',
      )}
    >
      {shown.map(({ day, item }) => (
        <li key={lineKey(item)}>
          <MatchLine item={item} kicker={dayLabel(day)} />
        </li>
      ))}
    </ul>
  )
  return (
    <Card
      className={cn('@container flex flex-col p-0', fill && '@4xl/summary:h-full')}
      data-testid="recent-matches"
    >
      <div className="flex items-center justify-between gap-4 px-4 pt-4 pb-2">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id="matchHistory.recent.title" />
        </h3>
        <Button variant="ghost" size="sm" data-testid="recent-matches-all" onClick={onSeeAll}>
          {intl.formatMessage({ id: 'matchHistory.recent.all' })}
        </Button>
      </div>
      {recent.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-text-muted">
          <FormattedMessage id="matchHistory.recent.none" />
        </p>
      ) : fill ? (
        /* Out of the flow: the row's height comes from the card beside it, not from the list. */
        <div
          ref={region}
          className="@4xl/summary:relative @4xl/summary:min-h-60 @4xl/summary:flex-1 @4xl/summary:overflow-hidden"
        >
          {list}
        </div>
      ) : (
        list
      )}
    </Card>
  )
}
