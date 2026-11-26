import {
  teamRoster,
  type CompetitionId,
  type Group,
  type GroupId,
  type PlayerId,
  type SessionId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Card } from '@/components/ui/card'
import {
  now,
  useAllSessions,
  useAttendancesOfSessions,
  useCompetitions,
  useGroups,
  useMatches,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { GroupMark } from '../-shared/group-mark'
import { Section } from '../-shared/screen'

/** How many coming dates the agenda shows: the next week or two of someone who plays a lot. */
const shown = 6

/** A little after kick-off it is still "now": someone checking on the way in still finds it. */
const grace = 3 * 60 * 60 * 1000

type Item =
  | {
      kind: 'session'
      key: string
      at: string
      group: Group | undefined
      sessionId: SessionId
      title: string | undefined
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

/**
 * What the person has coming, across all their groups: peladas they said
 * they are in, and their teams' championship games. Someone in three groups
 * sees their week in one list, each line wearing its group.
 */
export function Agenda({
  viewerId,
  currentGroupId,
}: {
  viewerId: PlayerId
  currentGroupId: GroupId
}) {
  const intl = useIntl()
  const format = useFormat()
  const groups = useGroups()
  const sessions = useAllSessions()
  const competitions = useCompetitions()
  const matches = useMatches()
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
    const mine = new Set(
      attendances
        .filter((row) => row.playerId === viewerId && row.answer === 'in')
        .map((row) => row.sessionId),
    )
    const list: Item[] = upcoming
      .filter((session) => mine.has(session.id))
      .map((session) => ({
        kind: 'session',
        key: session.id,
        at: session.startsAt,
        group: groupOf.get(session.groupId),
        sessionId: session.id,
        title: session.name,
      }))
    for (const competition of competitions) {
      if (competition.status !== 'running') continue
      const team = competition.teams.find((each) => teamRoster(each).includes(viewerId))
      if (!team) continue
      const names = new Map(competition.teams.map((each) => [each.id, each.name]))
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
  }, [groups, attendances, upcoming, competitions, matches, viewerId, from])

  /* Only worth a section when it says more than the next pelada above it does. */
  const others = items.filter(
    (item) => item.kind === 'game' || item.group?.id !== currentGroupId,
  ).length
  if (items.length <= 1 && others === 0) return null

  return (
    <Section title={intl.formatMessage({ id: 'home.agenda.title' })}>
      <Card className="p-0" data-testid="agenda">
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
                        id="home.agenda.game"
                        values={{ home: item.home, away: item.away }}
                      />
                    ) : (
                      (item.title ?? item.group?.name ?? '')
                    )}
                  </span>
                  <span className="truncate text-xs text-text-muted">
                    {item.kind === 'game' ? [item.competition, when].join(dot) : when}
                  </span>
                </span>
              </>
            )
            const className =
              'flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action'
            return (
              <li key={item.key}>
                {item.kind === 'game' ? (
                  <Link
                    to="/app/campeonatos/$competitionId/jogos"
                    params={{ competitionId: item.competitionId }}
                    className={className}
                  >
                    {body}
                  </Link>
                ) : (
                  <Link
                    to="/app/pelada/$sessionId"
                    params={{ sessionId: item.sessionId }}
                    className={className}
                  >
                    {body}
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      </Card>
    </Section>
  )
}
