import { Link, createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { isBracketStage } from '@repo/domain'
import { StageBracket } from '@/lib/competition/stage-bracket'
import { type Championship } from '@/lib/competition/use-championship'
import { Section } from '../../../-shared/screen'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/campeonatos/$competitionId/chave/')({
  head: () => pageHead({ title: 'meta.competition.bracket.title' }),
  component: BracketScreen,
})

function BracketScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="bracket">
      {(championship) => <Brackets championship={championship} />}
    </ChampionshipScreen>
  )
}

function Brackets({ championship }: { championship: Championship }) {
  const intl = useIntl()
  return (
    <div className="flex flex-col gap-8">
      {championship.view.stages.map((state) =>
        isBracketStage(state.stage) ? (
          <Section key={state.stage.id} title={state.stage.name}>
            {state.entrants === undefined ? (
              <EmptyState
                title={intl.formatMessage({ id: 'stage.pending' })}
                description={intl.formatMessage({ id: 'stage.pending.why' })}
              />
            ) : (
              <StageBracket
                state={{ ...state, entrants: state.entrants }}
                teams={championship.teams}
                events={championship.events}
                /* A game opens its page for everyone: scheduling and starting are there (C14.14). */
                gameLink={(match, className, content) => (
                  <Link
                    to="/app/campeonatos/$competitionId/jogos/$matchId"
                    params={{
                      competitionId: championship.competition.id,
                      matchId: match.id,
                    }}
                    data-testid={`tie-game-${match.id}`}
                    className={className}
                  >
                    {content}
                  </Link>
                )}
              />
            )}
          </Section>
        ) : null,
      )}
    </div>
  )
}
