import { StageId, presetFor, presetsInOrder, type KnockoutStage, type Stage } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { changeStages } from '@/lib/data'
import { useStageNames } from '@/lib/competition/stage-names'
import { type Championship } from '@/lib/competition/use-championship'
import { NotFound } from '../../../-shared/not-found'
import { Section } from '../../../-shared/screen'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { FormatCard } from '../../-shared/format-card'
import { FormatCheck, StageBuilder, useFormatCheck } from '../../-shared/stage-builder'
import { impactOf } from './-index/impact'
import { Rulings } from './-index/rulings'
import { pageHead } from '@/lib/head'
import { teamNameById, useTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/campeonatos/$competitionId/formato/')({
  head: () => pageHead({ title: 'meta.competition.format.title' }),
  component: FormatScreen,
})

function FormatScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="format">
      {(championship, manages) => (manages ? <Format championship={championship} /> : <NotFound />)}
    </ChampionshipScreen>
  )
}

/** Changes people ask for most, offered where they apply. */
function quickChanges(
  stages: readonly Stage[],
  teams: number,
  names: ReturnType<typeof useStageNames>,
) {
  const changes: { id: 'shorten' | 'playoff' | 'thirdPlace' | 'singleLegs'; stages: Stage[] }[] = []
  const league = stages.find((stage) => stage.kind === 'league' && stage.legs === 2)
  if (league) {
    changes.push({
      id: 'shorten',
      stages: stages.map((stage) => (stage === league ? { ...stage, legs: 1 as const } : stage)),
    })
  }
  const last = stages.at(-1)
  if (
    last &&
    (last.kind === 'league' || last.kind === 'groups') &&
    teams >= 4 &&
    stages.length < 6
  ) {
    const playoff: KnockoutStage = {
      id: StageId.parse('mata-mata-final'),
      name: names.knockout,
      kind: 'knockout',
      entries:
        last.kind === 'league'
          ? [{ kind: 'table', stageId: last.id, from: 1, to: 4 }]
          : [{ kind: 'groupPlaces', stageId: last.id, places: [1] }],
      seeding: { kind: 'order' },
      walkover: last.walkover,
      tie: { legs: 1, level: 'betterPlaced' },
      final: { legs: 1, level: 'penalties' },
      thirdPlace: false,
    }
    changes.push({ id: 'playoff', stages: [...stages, playoff] })
  }
  const knockout = stages.find(
    (stage): stage is KnockoutStage => stage.kind === 'knockout' && stage.rounds === undefined,
  )
  if (knockout) {
    changes.push({
      id: 'thirdPlace',
      stages: stages.map((stage) =>
        stage === knockout ? { ...knockout, thirdPlace: !knockout.thirdPlace } : stage,
      ),
    })
    if (knockout.tie.legs === 2) {
      changes.push({
        id: 'singleLegs',
        stages: stages.map((stage) =>
          stage === knockout ? { ...knockout, tie: { ...knockout.tie, legs: 1 as const } } : stage,
        ),
      })
    }
  }
  return changes
}

function Format({ championship }: { championship: Championship }) {
  const teamName = useTeamName()
  const intl = useIntl()
  const names = useStageNames()
  const { competition } = championship
  const teams = competition.teams.length
  const [draft, setDraft] = useState<Stage[]>()
  const [saving, setSaving] = useState(false)
  const shown = draft ?? competition.stages
  const impact = draft ? impactOf(championship, draft) : undefined
  const check = useFormatCheck(shown, teams)

  return (
    <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-8 xl:col-span-2">
        <Section
          title={intl.formatMessage({ id: draft ? 'format.draft' : 'format.current' })}
          help={intl.formatMessage({ id: 'builder.hint' })}
        >
          <StageBuilder stages={shown} teams={teams} names={names} onChange={setDraft} />
        </Section>

        <Section title={intl.formatMessage({ id: 'format.quick' })}>
          <div className="flex flex-wrap gap-2">
            {quickChanges(shown, teams, names).map((change) => (
              <Button
                key={change.id}
                variant="secondary"
                size="sm"
                data-testid={`format-quick-${change.id}`}
                onClick={() => {
                  setDraft(change.stages)
                }}
              >
                <Sparkles aria-hidden="true" className="size-4" />
                <FormattedMessage id={`format.quick.${change.id}`} />
              </Button>
            ))}
          </div>
        </Section>

        <Section title={intl.formatMessage({ id: 'format.other' })}>
          <div
            role="radiogroup"
            aria-label={intl.formatMessage({ id: 'format.other' })}
            className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3"
          >
            {presetsInOrder.map((id) => {
              const fit = presetFor(id, teams, names)
              return (
                <FormatCard
                  key={id}
                  preset={id}
                  fit={fit}
                  teams={teams}
                  selected={false}
                  onSelect={() => {
                    if (fit.fits) setDraft(fit.stages)
                  }}
                />
              )
            })}
          </div>
        </Section>

        <Section title={intl.formatMessage({ id: 'ruling.title' })}>
          <Rulings championship={championship} />
        </Section>
      </div>

      <aside
        aria-live="polite"
        className="flex flex-col gap-3 rounded-2xl border border-border p-4 xl:sticky xl:top-24"
        data-testid="format-impact"
      >
        <h2 className="font-semibold">
          <FormattedMessage id="format.impact" />
        </h2>
        {impact ? (
          <>
            <ul className="flex flex-col gap-1 text-sm">
              <li>
                <FormattedMessage
                  id="format.impact.created"
                  values={{ count: impact.created + impact.restored }}
                />
              </li>
              <li>
                <FormattedMessage id="format.impact.shelved" values={{ count: impact.shelved }} />
              </li>
              <li>
                <FormattedMessage id="format.impact.kept" />
              </li>
              {impact.moves.map((move) => (
                <li key={move.teamId}>
                  <FormattedMessage
                    id="ruling.preview.move"
                    values={{
                      team: teamNameById(teamName, championship.teams, move.teamId),
                      from: move.before,
                      to: move.after,
                    }}
                  />
                </li>
              ))}
            </ul>
            {impact.blocked > 0 ? (
              <p role="alert" className="text-sm font-semibold text-danger">
                <FormattedMessage id="format.impact.blocked" values={{ count: impact.blocked }} />
              </p>
            ) : null}
            <FormatCheck check={check} teams={teams} />
            <p className="text-xs text-text-muted">
              <FormattedMessage id="format.impact.confirmed" />
            </p>
            <Button
              pending={saving}
              disabled={impact.blocked > 0 || !check.ok}
              data-testid="format-apply"
              onClick={() => {
                setSaving(true)
                void changeStages({
                  competitionId: competition.id,
                  before: competition.stages,
                  after: shown,
                }).then((ok) => {
                  setSaving(false)
                  if (ok) setDraft(undefined)
                })
              }}
            >
              <FormattedMessage id="format.apply" />
            </Button>
            <Button
              variant="ghost"
              data-testid="format-discard"
              onClick={() => {
                setDraft(undefined)
              }}
            >
              <FormattedMessage id="format.discardDraft" />
            </Button>
          </>
        ) : (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="format.impact.none" />
          </p>
        )}
      </aside>
    </div>
  )
}
