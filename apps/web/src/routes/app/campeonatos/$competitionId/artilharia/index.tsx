import { displayName, type TeamId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { usePlayers } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { Section } from '../../../-shared/screen'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { pageHead } from '@/lib/head'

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

/** Goals and assists, and the cards each team took: the fair-play table. */
function Scorers({ championship }: { championship: Championship }) {
  const intl = useIntl()
  const players = usePlayers()
  const cards = new Map<TeamId, { yellows: number; reds: number }>()
  for (const [, log] of championship.events) {
    for (const event of log) {
      if (event.type !== 'card' || event.status !== 'official') continue
      const row = cards.get(event.teamId) ?? { yellows: 0, reds: 0 }
      if (event.card === 'red') row.reds += 1
      else row.yellows += 1
      cards.set(event.teamId, row)
    }
  }
  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
      <Section title={intl.formatMessage({ id: 'competition.tab.scorers' })}>
        {championship.scorers.length === 0 ? (
          <EmptyState title={intl.formatMessage({ id: 'competition.scorers.empty' })} />
        ) : (
          <ol
            className="divide-y divide-border rounded-2xl border border-border"
            data-testid="scorers"
          >
            {championship.scorers.slice(0, 30).map((row, index) => (
              <li key={row.playerId} className="flex min-h-12 items-center gap-3 px-3 py-2">
                <span className="w-6 text-center font-display text-xl text-text-muted">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {(() => {
                    const player = players.get(row.playerId)
                    return player ? displayName(player) : null
                  })()}
                </span>
                <span className="text-sm text-text-muted">
                  <FormattedMessage id="scorers.assists" values={{ count: row.assists }} />
                </span>
                <span className="font-semibold">
                  <FormattedMessage id="competition.scorers.goals" values={{ count: row.goals }} />
                </span>
              </li>
            ))}
          </ol>
        )}
      </Section>
      <Section title={intl.formatMessage({ id: 'scorers.fairPlay' })}>
        {cards.size === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="scorers.fairPlay.none" />
          </p>
        ) : (
          <ol
            className="divide-y divide-border rounded-2xl border border-border"
            data-testid="fair-play"
          >
            {[...cards]
              .sort(([, a], [, b]) => a.reds * 3 + a.yellows - (b.reds * 3 + b.yellows))
              .map(([teamId, row]) => (
                <li key={teamId} className="flex min-h-12 items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {championship.teams.get(teamId)?.name}
                  </span>
                  <FormattedMessage
                    id="scorers.cards"
                    values={{ yellows: row.yellows, reds: row.reds }}
                  />
                </li>
              ))}
          </ol>
        )}
      </Section>
    </div>
  )
}
