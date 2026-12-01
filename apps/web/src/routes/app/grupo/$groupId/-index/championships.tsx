import { teamRoster, type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { useGroupCompetitions, useMatches } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Section } from '../../../-shared/screen'

/** A home lists a few; the rest are one tap away on Campeonatos. */
const shown = 3

/**
 * The group's championships still being played: how far along each is and
 * what comes next, from the person's own team when they have one.
 */
export function Championships({ groupId, viewerId }: { groupId: GroupId; viewerId: PlayerId }) {
  const intl = useIntl()
  const format = useFormat()
  const competitions = useGroupCompetitions(groupId)
  const matches = useMatches()

  const rows = useMemo(
    () =>
      competitions
        .filter((competition) => competition.status === 'running')
        .slice(0, shown)
        .map((competition) => {
          const games = matches.filter(
            (match) =>
              match.context.kind === 'competition' &&
              match.context.competitionId === competition.id &&
              match.status !== 'discarded' &&
              match.context.shelved !== true,
          )
          const played = games.filter((match) => match.status === 'finished').length
          const team = competition.teams.find((each) => teamRoster(each).includes(viewerId))
          const next = games
            .filter(
              (match) =>
                match.status === 'scheduled' &&
                match.scheduledAt !== undefined &&
                (team === undefined ||
                  match.homeTeamId === team.id ||
                  match.awayTeamId === team.id),
            )
            .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))[0]
          const names = new Map(competition.teams.map((each) => [each.id, each.name]))
          return { competition, played, total: games.length, team, next, names }
        }),
    [competitions, matches, viewerId],
  )

  if (rows.length === 0) return null
  return (
    <Section
      title={intl.formatMessage({ id: 'home.champs.title' })}
      action={
        <Link
          to="/app/grupo/$groupId/campeonatos"
          params={{ groupId }}
          className="text-sm font-semibold underline underline-offset-4"
        >
          <FormattedMessage id="common.seeAll" />
        </Link>
      }
    >
      <ul className="flex flex-col gap-2" data-testid="home-championships">
        {rows.map(({ competition, played, total, team, next, names }) => (
          <li key={competition.id}>
            <Link
              to="/app/campeonatos/$competitionId"
              params={{ competitionId: competition.id }}
              className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-action"
            >
              <Card className="flex items-start gap-3 hover:bg-surface-muted">
                <Trophy aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-action" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-semibold">{competition.name}</span>
                  {team ? (
                    <span className="truncate text-sm">
                      <FormattedMessage id="home.champs.yourTeam" values={{ team: team.name }} />
                    </span>
                  ) : null}
                  <span className="truncate text-sm text-text-muted">
                    {next?.scheduledAt === undefined ? (
                      <FormattedMessage id="home.champs.noNext" />
                    ) : (
                      <FormattedMessage
                        id="home.champs.next"
                        values={{
                          home: names.get(next.homeTeamId) ?? '',
                          away: names.get(next.awayTeamId) ?? '',
                          when: format.shortDay(next.scheduledAt),
                        }}
                      />
                    )}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-text-muted tabular-nums">
                  <FormattedMessage id="home.champs.played" values={{ played, total }} />
                </span>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}
