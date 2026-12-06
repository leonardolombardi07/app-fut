import { championshipNumbers, type TeamNumbers } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { Section } from '../../../-shared/screen'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { ScorerList } from '../-shared/scorer-list'
import { TeamLink } from '../-shared/team-link'
import { pageHead } from '@/lib/head'
import { useTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/campeonatos/$competitionId/artilharia/')({
  head: () => pageHead({ title: 'meta.competition.scorers.title' }),
  component: ScorersScreen,
})

function ScorersScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="scorers">
      {(championship) => <Scorers championship={championship} />}
    </ChampionshipScreen>
  )
}

/** Best attack first; then the fewest conceded. */
function byAttack(a: TeamNumbers, b: TeamNumbers): number {
  return b.goalsFor - a.goalsFor || a.goalsAgainst - b.goalsAgainst
}

const cellClass = 'px-2 py-2 text-right tabular-nums'

/**
 * Goals and assists, with each scorer's face and team, beside each team's
 * numbers: attack, defence, clean sheets and the cards it took (the fair-play
 * count). Only games with a score of their own count for goals.
 */
function Scorers({ championship }: { championship: Championship }) {
  const teamName = useTeamName()
  const intl = useIntl()
  const { competition, matches, events, view, teams } = championship
  const numbers = useMemo(
    () =>
      championshipNumbers({
        teamIds: competition.teams.map((team) => team.id),
        matches,
        events,
        outcomes: view.outcomes,
      }),
    [competition.teams, matches, events, view.outcomes],
  )
  const rows = [...numbers.teams].sort(byAttack)
  const caption = intl.formatMessage({ id: 'championship.teamNumbers.title' })
  return (
    <div className="grid grid-cols-1 items-start gap-8 @5xl/hub:grid-cols-2">
      <Section title={intl.formatMessage({ id: 'competition.tab.scorers' })}>
        {championship.scorers.length === 0 ? (
          <EmptyState title={intl.formatMessage({ id: 'competition.scorers.empty' })} />
        ) : (
          <ScorerList
            championship={championship}
            rows={championship.scorers.slice(0, 30)}
            testId="scorers"
          />
        )}
      </Section>
      <Section title={caption}>
        {numbers.games === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="championship.teamNumbers.none" />
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full text-sm" data-testid="team-numbers">
              <caption className="sr-only">{caption}</caption>
              <thead className="text-xs text-text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="px-3 py-2 text-left font-semibold">
                    <FormattedMessage id="championship.teamNumbers.team" />
                  </th>
                  {(
                    [
                      [
                        'played',
                        'championship.teamNumbers.played',
                        'championship.teamNumbers.played.full',
                      ],
                      ['for', 'championship.teamNumbers.for', 'championship.teamNumbers.for.full'],
                      [
                        'against',
                        'championship.teamNumbers.against',
                        'championship.teamNumbers.against.full',
                      ],
                      [
                        'clean',
                        'championship.teamNumbers.clean',
                        'championship.teamNumbers.clean.full',
                      ],
                      [
                        'blanks',
                        'championship.teamNumbers.blanks',
                        'championship.teamNumbers.blanks.full',
                      ],
                      [
                        'yellows',
                        'championship.teamNumbers.yellows',
                        'championship.teamNumbers.yellows.full',
                      ],
                      [
                        'reds',
                        'championship.teamNumbers.reds',
                        'championship.teamNumbers.reds.full',
                      ],
                    ] as const
                  ).map(([key, id, full]) => (
                    <th key={key} scope="col" className={`${cellClass} font-semibold`}>
                      {/* Short in the column, said in full to whoever hovers or listens. */}
                      <abbr title={intl.formatMessage({ id: full })} className="no-underline">
                        <FormattedMessage id={id} />
                      </abbr>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => {
                  const team = teams.get(row.teamId)
                  return (
                    <tr key={row.teamId}>
                      <th scope="row" className="px-3 py-0.5 text-left font-semibold">
                        <TeamLink
                          competition={competition}
                          teamId={row.teamId}
                          className="flex min-h-11 min-w-0 items-center gap-2"
                        >
                          {team ? (
                            <TeamBadge
                              name={teamName(team)}
                              colours={team.colours}
                              picture={teamPicture(team)}
                              size="sm"
                            />
                          ) : null}
                          <span className="truncate">{teamName(team)}</span>
                        </TeamLink>
                      </th>
                      <td className={cellClass}>{row.played}</td>
                      <td className={cellClass}>{row.goalsFor}</td>
                      <td className={cellClass}>{row.goalsAgainst}</td>
                      <td className={cellClass}>{row.cleanSheets}</td>
                      <td className={cellClass}>{row.blanks}</td>
                      <td className={cellClass}>{row.yellows}</td>
                      <td className={cellClass}>{row.reds}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  )
}
