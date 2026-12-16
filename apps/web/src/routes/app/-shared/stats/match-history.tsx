import {
  cardColours,
  type CardColour,
  competitionTimeZone,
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
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, scoreText, space, unknownValue } from '@/lib/punctuation'
import { GroupMark, type GroupLook } from '../group-mark'
import { ResultDisc, ResultRecord } from '../result-disc'
import { occasionLink } from './occasion'
import { useVirtualList } from '../virtual-list'
import { sideName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'
import { DayClock } from './day-clocks'

/* One player's games, from `playerHistory`, so they agree with the statistics above. */

type Filter = 'all' | PlayResult | 'scored' | 'assisted'
export type MatchFilter = Filter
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

/** A day's card, in pixels, before it is measured. */
const dayHeight = 240

/** The group a day belongs to; a championship may have none. */
function groupIdOf(day: PlayerHistoryDay): GroupId | undefined {
  return day.session?.groupId ?? day.competition?.groupId
}

/** What a day's clock is: a pelada's group's, a championship game's own. */
function clockOf(day: PlayerHistoryDay): {
  groupId: GroupId | undefined
  timeZone: string | undefined
} {
  return day.session === undefined
    ? {
        groupId: undefined,
        timeZone: day.competition === undefined ? undefined : competitionTimeZone(day.competition),
      }
    : { groupId: day.session.groupId, timeZone: undefined }
}

/** Whether a day's pages are the viewer's to open: not those of a group they are not in. */
function opensDay(day: PlayerHistoryDay, closed: ReadonlySet<GroupId> | undefined): boolean {
  const groupId = groupIdOf(day)
  return groupId === undefined || closed?.has(groupId) !== true
}

export function MatchHistory({
  days,
  groups,
  closed,
  initialFilter = 'all',
}: {
  /** Oldest first, as `playerHistory` gives them. */
  days: readonly PlayerHistoryDay[]
  /** Names each day's group, on a list that crosses groups. */
  groups?: ReadonlyMap<GroupId, GroupLook> | undefined
  /** Groups the viewer is not in: their days show, and lead nowhere they could not open. */
  closed?: ReadonlySet<GroupId> | undefined
  initialFilter?: Filter
}) {
  const intl = useIntl()
  const [filter, setFilter] = useState<Filter>(initialFilter)

  const counts = useMemo(() => {
    const matches = days.flatMap((day) => day.matches)
    return new Map(
      filters.map((each) => [each, matches.filter((match) => passes(match, each)).length]),
    )
  }, [days])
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
        <Days listed={listed} groups={groups} closed={closed} />
      )}
    </div>
  )
}

/** Only the rows near the screen are drawn. Each card keeps its own height inside its row's cell. */
function Days({
  listed,
  groups,
  closed,
}: {
  listed: readonly { day: PlayerHistoryDay; matches: readonly PlayerMatch[] }[]
  groups: ReadonlyMap<GroupId, GroupLook> | undefined
  closed: ReadonlySet<GroupId> | undefined
}) {
  const { ref, start, end } = useVirtualList({ count: listed.length, estimate: dayHeight })
  const cards = useMemo(
    () =>
      listed.slice(start, end).map(({ day, matches }) => {
        const groupId = groupIdOf(day)
        return (
          <li key={day.key} className="min-w-0">
            <DayClock {...clockOf(day)}>
              <DayCard
                day={day}
                matches={matches}
                group={groupId === undefined ? undefined : groups?.get(groupId)}
                opens={opensDay(day, closed)}
              />
            </DayClock>
          </li>
        )
      }),
    [listed, start, end, groups, closed],
  )
  return (
    <ul ref={ref} className="grid grid-cols-1 gap-4 @4xl:grid-cols-2 @7xl:grid-cols-3">
      {cards}
    </ul>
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
  opens,
}: {
  day: PlayerHistoryDay
  matches: readonly PlayerMatch[]
  group: GroupLook | undefined
  /** Whether the day's own page is one the viewer may open. */
  opens: boolean
}) {
  const intl = useIntl()
  const dayLabel = useDayLabel()
  const { totals } = day
  const title =
    day.occasion.kind === 'session'
      ? (day.session?.name ?? intl.formatMessage({ id: 'matchHistory.day.session' }))
      : (day.competition?.name ?? '')
  /* Matches, not games: someone on both sides of a match has two games in it, so "3 de 2" never shows. */
  const played = new Set(
    day.matches.flatMap((item) => (item.result === null ? [] : [item.match.id])),
  ).size
  const facts = [
    ...(totals.games === 0
      ? []
      : [
          intl.formatMessage(
            { id: 'matchHistory.day.games' },
            { kind: day.occasion.kind, count: played, total: day.dayMatches },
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
  const note: MessageKey | undefined =
    day.matches.length > 0
      ? undefined
      : totals.goals > 0
        ? 'matchHistory.day.totalOnly'
        : 'matchHistory.day.noMatches'
  const heading = (
    <>
      {group === undefined ? null : <GroupMark group={group} size="sm" zoomable={false} />}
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
    </>
  )
  const headClass = 'flex min-h-16 items-center gap-3 rounded-t-2xl px-4 py-3'
  return (
    <Card className="flex flex-col gap-1 p-0" data-testid="history-day">
      {opens ? (
        <Link
          {...occasionLink(day.occasion)}
          className={cn(
            headClass,
            'hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action',
          )}
        >
          {heading}
          <span className="sr-only">
            <FormattedMessage id={`matchHistory.day.open.${day.occasion.kind}`} />
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
        </Link>
      ) : (
        <div className={headClass}>{heading}</div>
      )}
      {note === undefined ? null : (
        <p className="border-t border-border px-4 py-3 text-sm text-text-muted">
          <FormattedMessage id={note} />
        </p>
      )}
      {matches.length === 0 ? null : (
        <ul className="divide-y divide-border border-t border-border">
          {matches.map((item) => (
            <li key={lineKey(item)}>
              <MatchLine item={item} opens={opens} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function ResultMark({
  result,
  kind,
}: {
  result: PlayResult | null
  /** A pelada's match is a partida, a championship's a jogo. */
  kind: PlayerMatch['match']['context']['kind']
}) {
  if (result !== null) return <ResultDisc result={result} size="md" />
  return (
    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-border text-sm font-bold text-text-muted">
      <span aria-hidden="true">{unknownValue}</span>
      <span className="sr-only">
        <FormattedMessage id="matchHistory.match.noLineup" values={{ kind }} />
      </span>
    </span>
  )
}

function TeamName({
  team,
  mine,
  end = false,
  zoomable,
}: {
  team: MatchTeam | undefined
  mine: boolean
  /** The home side reads towards the score. */
  end?: boolean
  /** Off inside the row's link. */
  zoomable: boolean
}) {
  const intl = useIntl()
  if (!team) return <span className="min-w-0 flex-1" />
  return (
    <span
      className={cn(
        'flex min-w-0 flex-1 items-center gap-2',
        end && 'flex-row-reverse text-right',
        mine ? 'font-semibold text-text' : 'text-text-muted',
      )}
    >
      <TeamMark team={team} name={sideName(intl, team)} size="sm" zoomable={zoomable} />
      <span className="min-w-0 truncate">{sideName(intl, team)}</span>
    </span>
  )
}

/** A championship game is not linked here: its day's card is the way in. */
function MatchLine({
  item,
  kicker,
  opens = true,
}: {
  item: PlayerMatch
  /** A line above the teams, such as the date on a list that mixes days. */
  kicker?: string | undefined
  /** Whether the match's own page is one the viewer may open. */
  opens?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const { match, teams, score, side, result } = item
  const linked = opens && match.context.kind === 'session'
  /** The mark beside it is decorative. */
  function cardWords(colour: CardColour, count: number): string {
    const named = intl.formatMessage({ id: 'event.card.named' }, { card: colour })
    return count > 1 ? `${intl.formatNumber(count)}${space}${named}` : named
  }
  const did: ReactNode[] = [
    ...(result === null
      ? [
          <FormattedMessage
            key="lineup"
            id="matchHistory.match.noLineup"
            values={{ kind: match.context.kind }}
          />,
        ]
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
      <ResultMark result={result} kind={match.context.kind} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        {kicker === undefined ? null : (
          <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
            {kicker}
          </span>
        )}
        <span className="flex min-w-0 items-center gap-2">
          <TeamName team={teams.home} mine={side === 'home'} end zoomable={!linked} />
          <span className="shrink-0 font-bold tabular-nums">{scoreText(score)}</span>
          <TeamName team={teams.away} mine={side === 'away'} zoomable={!linked} />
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
  if (!linked || match.context.kind !== 'session') {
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
      {/* On a phone the arrow's room goes to the team names. */}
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
 * With `fill`, where its summary (a `@container/summary`) sets it beside the
 * numbers, it takes the height of its row and lists as many as fit whole;
 * stacked, it lists `count`.
 */
/** Its day named on its own group's clock (`DayClock`). */
function RecentLine({
  day,
  item,
  opens,
}: {
  day: PlayerHistoryDay
  item: PlayerMatch
  opens: boolean
}) {
  const dayLabel = useDayLabel()
  return <MatchLine item={item} kicker={dayLabel(day)} opens={opens} />
}

export function RecentMatches({
  days,
  closed,
  onSeeAll,
  count = 5,
  fill = false,
}: {
  days: readonly PlayerHistoryDay[]
  /** Groups the viewer is not in: their matches lead nowhere. */
  closed?: ReadonlySet<GroupId> | undefined
  onSeeAll: () => void
  count?: number
  fill?: boolean
}) {
  const intl = useIntl()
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
          <DayClock {...clockOf(day)}>
            <RecentLine day={day} item={item} opens={opensDay(day, closed)} />
          </DayClock>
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
