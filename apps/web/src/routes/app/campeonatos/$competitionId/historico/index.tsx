import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { useCompetitionLog } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { Section } from '../../../-shared/screen'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { LogLine, useDescribeEntry } from '../-shared/log-entry'
import { pageHead } from '@/lib/head'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '../-shared/team-mark'

export const Route = createFileRoute('/app/campeonatos/$competitionId/historico/')({
  head: () => pageHead({ title: 'meta.competition.history.title' }),
  component: HistoryScreen,
})

function HistoryScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="history">
      {(championship) => <History championship={championship} />}
    </ChampionshipScreen>
  )
}

type Filter = 'all' | 'team' | 'decisions'

/**
 * Everything organizers did, newest first, worded from data. Teams read it
 * too; the public page does not.
 */
function History({ championship }: { championship: Championship }) {
  const teamName = useTeamName()
  const intl = useIntl()
  const log = useCompetitionLog(championship.competition.id)
  const describe = useDescribeEntry(championship)
  const [filter, setFilter] = useState<Filter>('all')
  const [teamId, setTeamId] = useState(championship.competition.teams[0]?.id)
  const shown = [...log].reverse().filter((entry) => {
    switch (filter) {
      case 'all':
        return true
      case 'team':
        return teamId !== undefined && (entry.teams.length === 0 || entry.teams.includes(teamId))
      case 'decisions':
        return (
          entry.body.kind === 'ruling' ||
          entry.body.kind === 'abandoned' ||
          entry.body.kind === 'stages'
        )
    }
  })
  return (
    <Section
      title={intl.formatMessage({ id: 'history.title' })}
      help={intl.formatMessage({ id: 'history.visible' })}
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-64">
          <Segmented
            label={intl.formatMessage({ id: 'history.filter' })}
            value={filter}
            options={[
              { value: 'all', label: intl.formatMessage({ id: 'history.filter.all' }) },
              { value: 'team', label: intl.formatMessage({ id: 'history.filter.team' }) },
              { value: 'decisions', label: intl.formatMessage({ id: 'history.filter.decisions' }) },
            ]}
            onValueChange={setFilter}
          />
        </div>
        {filter === 'team' ? (
          <Combobox
            label={intl.formatMessage({ id: 'rules.team' })}
            value={teamId}
            options={championship.competition.teams.map((team) => ({
              value: team.id,
              label: teamName(team),
              media: <TeamMark team={team} />,
            }))}
            onValueChange={setTeamId}
          />
        ) : null}
      </div>
      {shown.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'history.none' })} />
      ) : (
        <ol
          className="divide-y divide-border rounded-2xl border border-border"
          data-testid="history"
        >
          {shown.map((entry) => (
            <LogLine
              key={entry.id}
              entry={entry}
              describe={describe}
              competitionId={championship.competition.id}
            />
          ))}
        </ol>
      )}
    </Section>
  )
}
