import {
  type CompetitionTeam,
  type Match,
  type MatchEvent,
  type MatchId,
  type StageState,
  type TeamId,
} from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { BracketView } from './bracket-view'

/**
 * A bracket stage as it stands: a knockout's rounds, or a double
 * elimination's upper bracket, lower bracket and grand final, each its own
 * scrolling region with a heading.
 */
export function StageBracket({
  state,
  teams,
  events,
  onOpenGame,
}: {
  state: StageState & { entrants: TeamId[] }
  teams: ReadonlyMap<TeamId, CompetitionTeam>
  events: ReadonlyMap<MatchId, readonly MatchEvent[]>
  onOpenGame?: (match: Match) => void
}) {
  const intl = useIntl()
  const { stage } = state
  const shared = {
    teams,
    events,
    entrants: state.entrants.length,
    ...(onOpenGame ? { onOpenGame } : {}),
  }
  switch (stage.kind) {
    case 'knockout':
      return <BracketView stage={stage} bracket={state.bracket} {...shared} />
    case 'doubleElimination': {
      const parts = [
        { part: 'upper', id: 'bracket.upper', rounds: state.bracket },
        { part: 'lower', id: 'bracket.lower', rounds: state.lower },
        { part: 'final', id: 'bracket.grandFinal', rounds: state.grandFinal.map((tie) => [tie]) },
      ] as const
      return (
        <div className="flex flex-col gap-6">
          {parts.map(({ part, id, rounds }) =>
            rounds.length === 0 ? null : (
              <div key={part} className="flex flex-col gap-2">
                <div className="flex items-center gap-1">
                  <h3 className="font-semibold">
                    <FormattedMessage id={id} />
                  </h3>
                  {/* Why a second final was played, behind the "?" beside it. */}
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
                  bracket={rounds}
                  {...shared}
                />
              </div>
            ),
          )}
        </div>
      )
    }
    case 'league':
    case 'groups':
    case 'swiss':
      return null
  }
}
