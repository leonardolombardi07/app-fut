import {
  placeOf,
  rosterOf,
  teamRoster,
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
  now,
  useAllSessions,
  useAttendancesOfSessions,
  useCompetitions,
  useGroupInsights,
  useGroups,
  useMatches,
  useMembershipsOf,
  useRoster,
  useVenues,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { GroupMark } from '../../-shared/group-mark'
import { grace } from '../../-shared/my-groups'
import { Section } from '../../-shared/screen'
import { AnswerPanel, SessionSummary } from '../../-shared/session-panel'
import { competitionTeamName } from '@/lib/team-label'

/** How many coming dates the week shows: the next week or two of someone who plays a lot. */
const shown = 8

type Item =
  | {
      kind: 'session'
      key: string
      at: string
      group: Group | undefined
      session: Session
      place: RosterPlace
    }
  | {
      kind: 'game'
      key: string
      at: string
      group: Group | undefined
      competitionId: CompetitionId
      competition: string
      home: string
      away: string
    }

const rowClass =
  'flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'

/**
 * What the person has coming, across all their groups: every pelada of a
 * group they are in (and any other they said yes to) with where they stand,
 * and their teams' championship games. A pelada not yet answered is answered
 * right here, so another group's list rarely needs opening that group.
 * Peladas they said no to are left out. Finding somewhere else to play,
 * Descobrir, sits with it: inline in its heading from tablets up, and as the
 * last row of the week on a phone, where the thumb is.
 */
export function Week({
  viewerId,
  quiet = false,
}: {
  viewerId: PlayerId
  /** Says nothing when there is nothing coming, for someone in no group. */
  quiet?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const groups = useGroups()
  const memberships = useMembershipsOf(viewerId)
  const sessions = useAllSessions()
  const competitions = useCompetitions()
  const matches = useMatches()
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
      const place = placeOf(rosterOf(session.capacity, answers), viewerId)
      if (place.status === 'out') continue
      /* Another group's pelada is mine only once I am on its list. */
      if (place.status === 'unanswered' && !mine.has(session.groupId)) continue
      list.push({
        kind: 'session',
        key: session.id,
        at: session.startsAt,
        group: groupOf.get(session.groupId),
        session,
        place,
      })
    }
    for (const competition of competitions) {
      if (competition.status !== 'running') continue
      const team = competition.teams.find((each) => teamRoster(each).includes(viewerId))
      if (!team) continue
      const names = new Map(
        competition.teams.map((each) => [each.id, competitionTeamName(intl, competition, each)]),
      )
      for (const match of matches) {
        if (match.context.kind !== 'competition') continue
        if (match.context.competitionId !== competition.id) continue
        if (match.status !== 'scheduled' || match.scheduledAt === undefined) continue
        if (match.scheduledAt < from) continue
        if (match.homeTeamId !== team.id && match.awayTeamId !== team.id) continue
        list.push({
          kind: 'game',
          key: match.id,
          at: match.scheduledAt,
          group: competition.groupId === undefined ? undefined : groupOf.get(competition.groupId),
          competitionId: competition.id,
          competition: competition.name,
          home: names.get(match.homeTeamId) ?? '',
          away: names.get(match.awayTeamId) ?? '',
        })
      }
    }
    return list.sort((a, b) => a.at.localeCompare(b.at)).slice(0, shown)
  }, [groups, memberships, attendances, upcoming, competitions, matches, viewerId, from])

  /*
   * Looked up among the coming peladas, not the rows: saying no takes the row
   * out of the week, and the sheet must stay for the person to see it, or undo it.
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
              const when = `${format.shortDay(item.at)}${dot}${format.time(item.at)}`
              const body = (
                <>
                  {item.group ? (
                    <GroupMark group={item.group} size="sm" />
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
                    <span className="truncate text-xs text-text-muted">
                      {item.kind === 'game' ? [item.competition, when].join(dot) : when}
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
        <AnswerSheet
          session={openSession}
          group={openGroup}
          viewerId={viewerId}
          onClose={() => {
            setAnswering(undefined)
          }}
        />
      ) : null}
    </Section>
  )
}

/**
 * The answer to one pelada, without leaving the week. It is the same panel as
 * on the group's home, with the same entry rules, so that group's insights are
 * computed here, once, and only while the sheet is open.
 */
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
  const insights = useGroupInsights(group.id)
  const roster = useRoster(session.id, session.capacity)
  const venues = useVenues()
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
        <AnswerPanel
          session={session}
          group={group}
          roster={roster}
          viewerId={viewerId}
          insights={insights}
        />
      </div>
    </Sheet>
  )
}
