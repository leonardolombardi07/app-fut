import {
  competitionTimeZone,
  groupTimeZone,
  placeOf,
  rosterOf,
  type CompetitionId,
  type Group,
  type PlayerId,
  type RosterPlace,
  type Session,
  type SessionId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Compass, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Sheet } from '@/components/ui/sheet'
import {
  useOwnSubjects,
  now,
  useAttendancesOfSessions,
  useCallSessions,
  useComingGames,
  useCompetitionsOfGroups,
  useGroups,
  useMembershipsOf,
  useMyCalls,
  useOpenSessionsOf,
  useRoster,
  useNamedVenues,
  coreSubject,
  daySubject,
  intentProps,
  useViewer,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { ClockProvider } from '@/lib/intl'
import { dot } from '@/lib/punctuation'
import { GroupMark } from '../../-shared/group-mark'
import { ItemClock } from '../../-shared/item-clock'
import { grace } from '../../-shared/my-groups'
import { Section } from '../../-shared/screen'
import { AnswerPanel, SessionSummary } from '../../-shared/session-panel'
import { competitionTeamName } from '@/lib/team-label'

/** The next week or two of someone who plays a lot. */
const shown = 8

type Item =
  | {
      kind: 'session'
      key: string
      at: string
      /** Its group's clock; absent while nothing says which. */
      timeZone: string | undefined
      group: Group | undefined
      session: Session
      place: RosterPlace
    }
  | {
      kind: 'game'
      key: string
      at: string
      /** Its championship's own clock. */
      timeZone: string
      group: Group | undefined
      competitionId: CompetitionId
      competition: string
      home: string
      away: string
    }

const rowClass =
  'flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/** Peladas they said no to are left out. On a phone Descobrir is its last row, by the thumb. */
export function Week({
  viewerId,
  quiet = false,
}: {
  viewerId: PlayerId
  /** For someone in no group. */
  quiet?: boolean
}) {
  const intl = useIntl()
  /* A person is someone else in each group (P2): each pelada asks for their Player there. */
  const { playerInGroup } = useViewer()
  const groups = useGroups()
  const memberships = useMembershipsOf(viewerId, useOwnSubjects())
  /* Served: the games of their teams alone, never every game on the device. */
  const games = useComingGames()
  const gameGroups = useMemo(() => [...new Set((games ?? []).map((game) => game.groupId))], [games])
  const competitions = useCompetitionsOfGroups(gameGroups)
  /* A pelada of a group they are hired into: its group is not on the device, its call says its clock. */
  const { calls } = useMyCalls()
  const called = useCallSessions(calls)
  const groupIds = useMemo(() => memberships.map((membership) => membership.groupId), [memberships])
  /* The days they were hired to play: the call's day, once their answer was taken. */
  const hired = useMemo(
    () =>
      calls.flatMap((call) =>
        call.kind === 'session' &&
        call.applications.some((application) => application.status === 'accepted')
          ? [call.sessionId]
          : [],
      ),
    [calls],
  )
  const sessions = useOpenSessionsOf(groupIds, hired)
  const [answering, setAnswering] = useState<SessionId>()
  const from = useMemo(() => new Date(Date.parse(now()) - grace).toISOString(), [])
  const upcoming = useMemo(
    () =>
      sessions.filter(
        (session) =>
          (session.status === 'scheduled' || session.status === 'live') && session.startsAt >= from,
      ),
    [sessions, from],
  )
  const upcomingIds = useMemo(() => upcoming.map((session) => session.id), [upcoming])
  const attendances = useAttendancesOfSessions(upcomingIds)

  const items = useMemo(() => {
    const groupOf = new Map(groups.map((group) => [group.id, group]))
    const mine = new Set(memberships.map((membership) => membership.groupId))
    const list: Item[] = []
    for (const session of upcoming) {
      const answers = attendances.filter((row) => row.sessionId === session.id)
      const place = placeOf(rosterOf(session.capacity, answers), playerInGroup(session.groupId))
      if (place.status === 'out') continue
      /* Another group's pelada is mine only once I am on its list. */
      if (place.status === 'unanswered' && !mine.has(session.groupId)) continue
      const group = groupOf.get(session.groupId)
      list.push({
        kind: 'session',
        key: session.id,
        at: session.startsAt,
        timeZone: group ? groupTimeZone(group) : called.get(session.id)?.timeZone,
        group,
        session,
        place,
      })
    }
    const competitionOf = new Map(competitions.map((competition) => [competition.id, competition]))
    for (const game of games ?? []) {
      if (game.scheduledAt < from) continue
      const competition = competitionOf.get(game.competitionId)
      if (competition === undefined) continue
      const group = groupOf.get(game.groupId)
      const named = new Map(
        competition.teams.map((team) => [team.id, competitionTeamName(intl, competition, team)]),
      )
      list.push({
        kind: 'game',
        key: game.matchId,
        at: game.scheduledAt,
        timeZone: competitionTimeZone(competition),
        group,
        competitionId: competition.id,
        competition: competition.name,
        home: named.get(game.homeTeamId) ?? '',
        away: named.get(game.awayTeamId) ?? '',
      })
    }
    return list.sort((a, b) => a.at.localeCompare(b.at)).slice(0, shown)
  }, [
    groups,
    memberships,
    attendances,
    upcoming,
    competitions,
    games,
    called,
    playerInGroup,
    from,
    intl,
  ])

  /*
   * Looked up among the coming peladas, not the rows: saying no takes the row
   * out of the week, and the sheet must stay.
   */
  const openSession = upcoming.find((session) => session.id === answering)
  const openGroup = groups.find((group) => group.id === openSession?.groupId)

  if (quiet && items.length === 0) return null
  const discover = (
    <Link
      to="/app/descobrir"
      data-testid="you-discover-phone"
      className={cn(rowClass, 'md:hidden')}
    >
      <Compass aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">
          <FormattedMessage id="you.discover" />
        </span>
        <span className="truncate text-xs text-text-muted">
          <FormattedMessage id="you.discover.hint" />
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </Link>
  )
  return (
    <Section
      title={intl.formatMessage({ id: 'you.week.title' })}
      action={
        <Link
          to="/app/descobrir"
          data-testid="you-discover"
          className={cn(buttonClass({ variant: 'ghost', size: 'sm' }), 'max-md:hidden')}
        >
          <Compass aria-hidden="true" className="size-4" />
          <FormattedMessage id="you.discover" />
        </Link>
      }
    >
      {items.length === 0 ? (
        <Card className="p-0" data-testid="week-empty">
          <p className="px-4 py-4 text-sm text-text-muted">
            <FormattedMessage id="you.week.empty" />
          </p>
          <div className="border-t border-border md:hidden">{discover}</div>
        </Card>
      ) : (
        <Card className="p-0" data-testid="week">
          <ul className="divide-y divide-border">
            {items.map((item) => {
              /* On its own group's clock, named when the reader could take it for their own. */
              const when = (
                <ItemClock timeZone={item.timeZone}>
                  {({ format, note }) =>
                    [format.shortDay(item.at), format.time(item.at), note(item.at)]
                      .filter((part) => part !== undefined)
                      .join(dot)
                  }
                </ItemClock>
              )
              const body = (
                <>
                  {item.group ? (
                    <GroupMark group={item.group} size="sm" zoomable={false} />
                  ) : item.kind === 'game' ? (
                    <Trophy aria-hidden="true" className="size-5 text-text-muted" />
                  ) : (
                    <SoccerBall aria-hidden="true" className="size-5 text-text-muted" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">
                      {item.kind === 'game' ? (
                        <FormattedMessage
                          id="you.week.game"
                          values={{ home: item.home, away: item.away }}
                        />
                      ) : (
                        (item.session.name ?? item.group?.name ?? '')
                      )}
                    </span>
                    {/* Two lines at most: a phone keeps the clock's name in sight. */}
                    <span className="line-clamp-2 text-xs text-text-muted">
                      {item.kind === 'game' ? (
                        <>
                          {item.competition}
                          {dot}
                          {when}
                        </>
                      ) : (
                        when
                      )}
                    </span>
                  </span>
                </>
              )
              if (item.kind === 'game') {
                return (
                  <li key={item.key} className="flex">
                    <Link
                      to="/app/campeonatos/$competitionId/jogos"
                      params={{ competitionId: item.competitionId }}
                      className={rowClass}
                    >
                      {body}
                    </Link>
                  </li>
                )
              }
              const { session, place } = item
              return (
                <li key={item.key} className="flex items-center">
                  <Link
                    to="/app/pelada/$sessionId"
                    params={{ sessionId: session.id }}
                    {...intentProps(daySubject(session.id))}
                    data-testid={`week-${session.id}`}
                    className={rowClass}
                  >
                    {body}
                  </Link>
                  {/* Beside the link, not inside it: the answer is its own target. */}
                  <span className="shrink-0 pr-3">
                    {session.status === 'live' ? (
                      <Badge tone="positive">
                        <FormattedMessage id="session.status.live" />
                      </Badge>
                    ) : place.status === 'confirmed' ? (
                      <Badge tone="positive">
                        <FormattedMessage id="you.week.confirmed" />
                      </Badge>
                    ) : place.status === 'waitlisted' ? (
                      <Badge tone="warning">
                        <FormattedMessage id="you.week.waitlisted" />
                      </Badge>
                    ) : item.group ? (
                      <Button
                        size="sm"
                        data-testid={`week-answer-${session.id}`}
                        onClick={() => {
                          setAnswering(session.id)
                        }}
                      >
                        <FormattedMessage id="you.week.answer" />
                      </Button>
                    ) : null}
                  </span>
                </li>
              )
            })}
            <li className="flex md:hidden">{discover}</li>
          </ul>
        </Card>
      )}
      {openSession && openGroup ? (
        /* The sheet is the pelada's own: its times on its group's clock, as on its page. */
        <ClockProvider timeZone={groupTimeZone(openGroup)}>
          <AnswerSheet
            session={openSession}
            group={openGroup}
            viewerId={playerInGroup(openGroup.id)}
            onClose={() => {
              setAnswering(undefined)
            }}
          />
        </ClockProvider>
      ) : null}
    </Section>
  )
}

/** The same panel as on the group's home, with the same entry rules. */
function AnswerSheet({
  session,
  group,
  viewerId,
  onClose,
}: {
  session: Session
  group: Group
  viewerId: PlayerId
  onClose: () => void
}) {
  const roster = useRoster(session.id, session.capacity)
  /* Only a pelada of one of their own groups opens here: its day and its group's core name its court. */
  const venues = useNamedVenues([daySubject(session.id), coreSubject(session.groupId)])
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={session.name ?? group.name}
      footer={
        <Link
          to="/app/pelada/$sessionId"
          params={{ sessionId: session.id }}
          data-testid="week-open-session"
          className={buttonClass({ variant: 'ghost', size: 'sm' })}
        >
          <FormattedMessage id="you.week.open" />
        </Link>
      }
    >
      <div className="flex flex-col gap-4">
        <SessionSummary
          session={session}
          roster={roster}
          venue={venues.find((venue) => venue.id === session.venueId)}
        />
        <AnswerPanel session={session} group={group} roster={roster} viewerId={viewerId} />
      </div>
    </Sheet>
  )
}
