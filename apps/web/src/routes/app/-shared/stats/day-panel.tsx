import {
  dayOf,
  occasionKey,
  statOutcomeOf,
  scoreOf,
  sideStart,
  type DayStats,
  type Match,
  type MatchId,
  type Occasion,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { CalendarDays, ChevronRight, Goal, MapPin, Trophy, Users } from 'lucide-react'
import { useMemo, type MouseEvent, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { buttonClass } from '@/components/ui/button'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import {
  groupEventsByMatch,
  teamPicture,
  useCompetition,
  useMatchEvents,
  useMatches,
  useVenue,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot, unknownValue } from '@/lib/punctuation'
import { useOpenSide } from '../player-peek'
import { SideView } from '../side-view'
import { type Back, type BackFrom } from './back-to-player'
import { occasionLink } from './occasion'
import { useTeamName } from '@/lib/team-label'

/*
 * A day of the statistics beside the screen: what it was, its numbers and its
 * matches, with the way to its own page. Records, the calendar and the bars
 * open it, so a number leads to the day behind it without leaving the stats.
 */

/** A click that asks for something else than following the link here: a new tab, a download. */
function isModified(event: MouseEvent): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
}

/** Opens a day beside the screen, optionally pointing at one of its matches. */
export type OpenDay = (occasion: Occasion, match?: Match) => (event: MouseEvent) => void

/**
 * A click handler for a link to a day that opens it beside the screen instead,
 * when it can and the click asks for nothing else. The link stays a real link
 * to the pelada, so it can be opened in a new tab or copied.
 */
export function useOpenDay(days: readonly DayStats[], backFrom?: BackFrom): OpenDay | undefined {
  const openSide = useOpenSide()
  return useMemo(() => {
    if (openSide === undefined) return undefined
    return function openDay(occasion: Occasion, match?: Match) {
      return function onClick(event: MouseEvent) {
        if (isModified(event)) return
        const day = dayOf(days, occasion)
        if (day === undefined) return
        event.preventDefault()
        const back = backFrom?.(event)
        openSide(`day-${occasionKey(occasion)}-${match?.id ?? ''}`, (close) => (
          <DayPanel
            day={day}
            {...(match === undefined ? {} : { match })}
            {...(back === undefined ? {} : { back })}
            onClose={close}
          />
        ))
      }
    }
  }, [openSide, days, backFrom])
}

/** The heading of a day: its name, else its date, in the pelada list's words. */
export function DayHeading({ day }: { day: DayStats }) {
  const intl = useIntl()
  const format = useFormat()
  if (day.session?.name !== undefined) return <>{day.session.name}</>
  if (day.startsAt === null) return <FormattedMessage id="stats.days.panel.undated" />
  return (
    <>
      {intl.formatMessage(
        { id: 'sessions.day' },
        {
          weekday: format.weekday(day.startsAt),
          date: format.date(day.startsAt),
        },
      )}
    </>
  )
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className="flex size-4 shrink-0 text-text-muted *:size-4">
        {icon}
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </li>
  )
}

/** Where a pelada was played; the hook is called only for a pelada. */
function VenueName({ venueId }: { venueId: NonNullable<DayStats['session']>['venueId'] }) {
  const venue = useVenue(venueId)
  return venue === undefined ? null : <Fact icon={<MapPin />}>{venue.name}</Fact>
}

function CompetitionName({
  competitionId,
}: {
  competitionId: Extract<Occasion, { kind: 'competition' }>['competitionId']
}) {
  const competition = useCompetition(competitionId)
  return competition === undefined ? null : <Fact icon={<Trophy />}>{competition.name}</Fact>
}

/**
 * The facts that tell days apart, as the cards on the Peladas page say them:
 * when, where, how many, how many goals. Unknown numbers are left out.
 */
export function DayFacts({ day }: { day: DayStats }) {
  const intl = useIntl()
  const format = useFormat()
  const goals = [
    day.goals === null
      ? undefined
      : intl.formatMessage({ id: 'common.goals' }, { count: day.goals }),
    day.matches === null || day.matches === 0
      ? undefined
      : intl.formatMessage({ id: 'sessions.matches' }, { count: day.matches }),
  ].filter((part) => part !== undefined)
  return (
    <ul className="flex min-w-0 flex-col gap-1 text-sm">
      {day.startsAt === null ? null : (
        <Fact icon={<CalendarDays />}>
          {day.session?.name === undefined ? null : (
            <>
              <span className="first-letter:uppercase">{format.shortDay(day.startsAt)}</span>
              {dot}
            </>
          )}
          {format.time(day.startsAt)}
        </Fact>
      )}
      {day.session === undefined ? null : <VenueName venueId={day.session.venueId} />}
      {day.occasion.kind === 'competition' ? (
        <CompetitionName competitionId={day.occasion.competitionId} />
      ) : null}
      {day.players === null ? null : (
        <Fact icon={<Users />}>
          <FormattedMessage id="sessions.players" values={{ count: day.players }} />
        </Fact>
      )}
      {goals.length === 0 ? null : <Fact icon={<Goal />}>{goals.join(dot)}</Fact>}
    </ul>
  )
}

/** The icon a day leads with: a ball for a pelada, a cup for a championship's games. */
export function DayIcon({ day, className }: { day: DayStats; className?: string }) {
  return day.occasion.kind === 'session' ? (
    <SoccerBall aria-hidden="true" className={className} />
  ) : (
    <Trophy aria-hidden="true" className={className} />
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse gap-1 rounded-xl bg-surface-muted px-3 py-2">
      <dt className="truncate text-xs text-text-muted">{label}</dt>
      <dd className="font-display text-3xl leading-none tabular-nums">{value}</dd>
    </div>
  )
}

/** One match as a line: both sides with their scores, the winner in bold. */
function MatchLine({
  match,
  number,
  events,
  marked,
}: {
  match: Match
  number: number | undefined
  events: Parameters<typeof scoreOf>[1]
  marked: boolean
}) {
  const teamName = useTeamName()
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  if (!home || !away) return null
  const score = scoreOf(match, events)
  /* Statistics count a game won in a shoot-out as a draw (design decision 1). */
  const outcome = statOutcomeOf(match, events)
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {[home, away].map((side, index) => {
          const goals = index === 0 ? score.home : score.away
          const won = outcome === (index === 0 ? 'home' : 'away')
          return (
            <span key={side.id} className="flex items-center gap-2">
              <TeamBadge
                colours={side.colours}
                picture={teamPicture(side)}
                name={teamName(side)}
                size="sm"
              />
              <span className={cn('min-w-0 flex-1 truncate', won && 'font-semibold')}>
                {teamName(side)}
              </span>
              <span className={cn('font-display text-xl tabular-nums', won && 'text-text')}>
                {goals}
              </span>
            </span>
          )
        })}
      </span>
      {number === undefined ? null : (
        <span className="w-16 shrink-0 border-l border-border pl-3 text-center text-xs text-text-muted">
          <FormattedMessage id="match.title" values={{ number }} />
        </span>
      )}
    </>
  )
  const className = cn(
    'flex min-h-16 items-center gap-3 rounded-xl border px-3 py-2',
    marked ? 'border-action bg-surface-muted' : 'border-border',
  )
  if (match.context.kind !== 'session') {
    /* A championship game has no page yet. */
    return (
      <div className={className} data-testid="day-panel-match">
        {body}
      </div>
    )
  }
  return (
    <Link
      to="/app/pelada/$sessionId/partidas/$matchId"
      params={{ sessionId: match.context.sessionId, matchId: match.id }}
      data-testid="day-panel-match"
      aria-current={marked ? 'true' : undefined}
      className={cn(
        className,
        'hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action',
      )}
    >
      {body}
    </Link>
  )
}

/** A pelada's matches, oldest first; the one a record points at is marked. */
function playedAt(match: Match): string {
  return match.startedAt ?? match.endedAt ?? ''
}

/**
 * When it was played, oldest first. At module scope because React Compiler
 * cannot yet lower `??` inside `||` in a component.
 */
function byPlayed(a: Match, b: Match): number {
  return playedAt(a).localeCompare(playedAt(b)) || a.id.localeCompare(b.id)
}

function SessionMatches({ day, marked }: { day: DayStats; marked: MatchId | undefined }) {
  const all = useMatches()
  const sessionId = day.occasion.kind === 'session' ? day.occasion.sessionId : undefined
  const matches = useMemo(
    () =>
      all
        .filter(
          (match) =>
            match.context.kind === 'session' &&
            match.context.sessionId === sessionId &&
            match.status === 'finished',
        )
        .sort(byPlayed),
    [all, sessionId],
  )
  const ids = useMemo(() => matches.map((match) => match.id), [matches])
  const events = useMatchEvents(ids)
  const byMatch = useMemo(() => groupEventsByMatch(events), [events])
  if (matches.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        <FormattedMessage id="stats.dayPanel.noMatches" />
      </p>
    )
  }
  return (
    <ol className="flex flex-col gap-2">
      {matches.map((match, index) => (
        <li key={match.id}>
          <MatchLine
            match={match}
            number={index + 1}
            events={byMatch.get(match.id) ?? []}
            marked={match.id === marked}
          />
        </li>
      ))}
    </ol>
  )
}

/** The one championship game a record points at: the day's other games are on its page. */
function OneMatch({ match }: { match: Match }) {
  const ids = useMemo(() => [match.id], [match.id])
  const events = useMatchEvents(ids)
  return <MatchLine match={match} number={undefined} events={events} marked />
}

/** The way to a day's own page: the pelada, or the championship's games. */
export function DayFooter({ day }: { day: DayStats }) {
  return (
    <Link
      {...occasionLink(day.occasion)}
      data-testid="stats-day-panel-open"
      className={buttonClass({ variant: 'secondary', fullWidth: true })}
    >
      <FormattedMessage
        id={
          day.occasion.kind === 'session'
            ? 'stats.dayPanel.openSession'
            : 'stats.dayPanel.openCompetition'
        }
      />
      <ChevronRight aria-hidden="true" className="size-4" />
    </Link>
  )
}

/** What a day was: its heading and facts, its numbers and its matches. */
export function DayBody({ day, match }: { day: DayStats; match?: Match | undefined }) {
  const intl = useIntl()
  const format = useFormat()
  const numbers: { key: string; label: string; value: string }[] = [
    {
      key: 'players',
      label: intl.formatMessage({ id: 'stats.tile.players' }),
      value: day.players === null ? unknownValue : intl.formatNumber(day.players),
    },
    {
      key: 'matches',
      label: intl.formatMessage({ id: 'stats.tile.matches' }),
      value: day.matches === null ? unknownValue : intl.formatNumber(day.matches),
    },
    {
      key: 'goals',
      label: intl.formatMessage({ id: 'stats.tile.goals' }),
      value: day.goals === null ? unknownValue : intl.formatNumber(day.goals),
    },
    ...(day.assists === null || day.assists === 0
      ? []
      : [
          {
            key: 'assists',
            label: intl.formatMessage({ id: 'stats.tile.assists' }),
            value: intl.formatNumber(day.assists),
          },
        ]),
    ...(day.timedMatches === 0
      ? []
      : [
          {
            key: 'minutes',
            label: intl.formatMessage({ id: 'stats.tile.minutes' }),
            value: format.duration(day.minutes),
          },
        ]),
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <DayIcon day={day} className="mt-0.5 size-5 shrink-0 text-text-muted" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h3 className="text-lg leading-tight font-semibold first-letter:uppercase">
            <DayHeading day={day} />
          </h3>
          <DayFacts day={day} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 @xs:grid-cols-3">
        {numbers.map((number) => (
          <Figure key={number.key} label={number.label} value={number.value} />
        ))}
      </dl>
      <section className="flex flex-col gap-2">
        <h4 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="stats.dayPanel.matches" />
        </h4>
        {day.occasion.kind === 'session' ? (
          <SessionMatches day={day} marked={match?.id} />
        ) : match === undefined ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="stats.dayPanel.competitionMatches" />
          </p>
        ) : (
          <OneMatch match={match} />
        )}
      </section>
    </div>
  )
}

/** One day beside the screen; with `match` a record pointed at that match. */
export function DayPanel({
  day,
  match,
  back,
  onClose,
}: {
  day: DayStats
  match?: Match
  /** Opened from a player's panel: the way back to them. */
  back?: Back
  onClose: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <SideView
      title={intl.formatMessage({ id: 'stats.dayPanel.title' })}
      {...(day.startsAt === null ? {} : { kicker: format.shortDay(day.startsAt) })}
      onClose={onClose}
      testId="stats-day-panel"
      {...(back === undefined ? {} : { back })}
      footer={<DayFooter day={day} />}
    >
      <DayBody day={day} match={match} />
    </SideView>
  )
}
