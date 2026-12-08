import { Link, createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { isBracketStage } from '@repo/domain'
import { StageBracket } from '@/lib/competition/stage-bracket'
import { type Championship } from '@/lib/competition/use-championship'
import { Section } from '../../../-shared/screen'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { PhaseNav, shownPhase, usePhases } from '../-shared/phase-nav'
import { PhaseFlow } from '../-shared/phase-flow'
import { StageSearch } from '../-shared/stage-search'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/campeonatos/$competitionId/chave/')({
  head: () => pageHead({ title: 'meta.competition.bracket.title' }),
  validateSearch: StageSearch,
  component: BracketScreen,
})

function BracketScreen() {
  const { competitionId } = Route.useParams()
  const { fase } = Route.useSearch()
  return (
    <ChampionshipScreen competitionId={competitionId} area="bracket">
      {(championship) => <Brackets championship={championship} stageId={fase} />}
    </ChampionshipScreen>
  )
}

function Brackets({
  championship,
  stageId,
}: {
  championship: Championship
  stageId: string | undefined
}) {
  const intl = useIntl()
  const phases = usePhases(championship)
  const shown = shownPhase(phases, 'bracket', stageId)
  return (
    <div className="flex flex-col gap-6">
      <PhaseNav championship={championship} phases={phases} shown={shown} />
      {shown ? <PhaseFlow phase={shown} stages={championship.competition.stages} /> : null}
      {championship.view.stages.map((state) =>
        isBracketStage(state.stage) && state.stage.id === shown?.stage.id ? (
          <Section key={state.stage.id} title={state.stage.name}>
            {/* Before its teams are known, the places they will come from. */}
            {state.entrants === undefined ? (
              <p className="text-sm text-text-muted">
                {intl.formatMessage({ id: 'bracket.planned' })}
              </p>
            ) : null}
            <StageBracket
              state={state}
              competition={championship.competition}
              teams={championship.teams}
              events={championship.events}
              /* A game opens its page for everyone: scheduling and starting are there. */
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
          </Section>
        ) : null,
      )}
    </div>
  )
}
