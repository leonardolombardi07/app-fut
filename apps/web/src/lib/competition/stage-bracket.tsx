import {
  bracketPlanOf,
  entrySlotsOf,
  type BracketStage,
  type Stage,
  isBracketStage,
  stageDestinations,
  type Competition,
  type CompetitionTeam,
  type EntrySlot,
  type Match,
  type MatchEvent,
  type MatchId,
  type StageState,
  type TeamId,
} from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { useBracketFlow } from './bracket-flow'
import { BracketView } from './bracket-view'

/**
 * A stage's bracket, drawn from the format: once its teams are known with
 * them, before that with the places they will come from ("1º do Grupo A"),
 * when `competition` is given to name them.
 */
export function StageBracket({
  state,
  competition,
  teams,
  events,
  onOpenGame,
  gameLink,
}: {
  state: StageState
  /** The whole championship: where the places come from and where the winners go. */
  competition?: Competition | undefined
  teams: ReadonlyMap<TeamId, CompetitionTeam>
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
  onOpenGame?: (match: Match) => void
  gameLink?: ((match: Match, className: string, content: ReactNode) => ReactNode) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { stage } = state
  const slots = useMemo<EntrySlot[]>(
    () =>
      state.entrants !== undefined
        ? state.entrants.map((teamId) => ({ kind: 'registered', teamId }))
        : competition === undefined
          ? []
          : entrySlotsOf(competition, stage),
    [state.entrants, competition, stage],
  )
  const replay = state.grandFinal.length > 1
  const plan = useMemo(
    () => (isBracketStage(stage) ? bracketPlanOf(stage, slots, { replay }) : { parts: [] }),
    [stage, slots, replay],
  )
  const stages = competition?.stages ?? [stage]
  /* Without the championship, where the winner goes is not said. */
  const last = competition !== undefined && stages.at(-1)?.id === stage.id
  const destinations = stageDestinations(stages, stage.id)
  const onward = last
    ? intl.formatMessage({ id: 'bracket.next.champion' })
    : destinations.length > 0
      ? intl.formatMessage(
          { id: 'bracket.next.stage' },
          {
            stage: intl.formatList(
              destinations.map((row) => row.stage.name),
              { type: 'conjunction' },
            ),
          },
        )
      : undefined
  if (!isBracketStage(stage)) return null
  return (
    <Drawn
      stage={stage}
      state={state}
      plan={plan}
      slots={slots.length}
      stages={stages}
      onward={onward}
      teams={teams}
      events={events}
      teamName={(teamId) => teamNameById(teamName, teams, teamId)}
      {...(onOpenGame ? { onOpenGame } : {})}
      gameLink={gameLink}
    />
  )
}

function Drawn({
  stage,
  state,
  plan,
  slots,
  stages,
  onward,
  teams,
  events,
  teamName,
  onOpenGame,
  gameLink,
}: {
  stage: BracketStage
  state: StageState
  plan: ReturnType<typeof bracketPlanOf>
  slots: number
  stages: readonly Stage[]
  onward: string | undefined
  teams: ReadonlyMap<TeamId, CompetitionTeam>
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
  teamName: (teamId: TeamId) => string
  onOpenGame?: (match: Match) => void
  gameLink?: ((match: Match, className: string, content: ReactNode) => ReactNode) | undefined
}) {
  const intl = useIntl()
  const flow = useBracketFlow({ stage, plan, teams: slots, stages, teamName })
  const shared = {
    teams,
    events,
    flow,
    ...(onOpenGame ? { onOpenGame } : {}),
    gameLink,
  }
  if (stage.kind === 'knockout') {
    const rounds = plan.parts[0]?.rounds ?? []
    return (
      <BracketView
        stage={stage}
        rounds={rounds}
        bracket={state.bracket}
        onward={onward}
        {...shared}
      />
    )
  }
  const parts = [
    { part: 'upper', id: 'bracket.upper', bracket: state.bracket },
    { part: 'lower', id: 'bracket.lower', bracket: state.lower },
    { part: 'final', id: 'bracket.grandFinal', bracket: state.grandFinal.map((tie) => [tie]) },
  ] as const
  return (
    <div className="flex flex-col gap-6">
      {parts.map(({ part, id, bracket }) => {
        const rounds = plan.parts.find((row) => row.part === part)?.rounds ?? []
        return rounds.length === 0 ? null : (
          <div key={part} className="flex flex-col gap-2">
            <div className="flex items-center gap-1">
              <h3 className="font-semibold">
                <FormattedMessage id={id} />
              </h3>
              {part === 'final' && state.grandFinal.length > 1 ? (
                <FieldHelp
                  label={intl.formatMessage({ id })}
                  help={intl.formatMessage({ id: 'bracket.grandFinal.resetWhy' })}
                />
              ) : null}
            </div>
            <BracketView
              stage={stage}
              part={part}
              label={intl.formatMessage(
                { id: 'bracket.part' },
                { stage: stage.name, part: intl.formatMessage({ id }) },
              )}
              rounds={rounds}
              bracket={bracket}
              onward={part === 'final' ? onward : undefined}
              {...shared}
            />
          </div>
        )
      })}
    </div>
  )
}
