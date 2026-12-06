import { squadOf, type MatchResult, type Side, type TeamSheet } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { StageCard } from '@/components/ui/card'
import { scoreText } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { type Squad } from '../../use-squad'
import { ShootoutBoard } from './shootout-board'
import { type ShootoutModel } from './use-shootout'

function noWrite(): never {
  throw new Error('A read-only board writes nothing')
}

/**
 * Under a finished game's score: the regular-time score when extra time was
 * played and its goals are known, and the shoot-out, its kicks in two read-only
 * columns with who kicked, or one line with its score when only that is known.
 */
export function ShootoutSummary({
  result,
  teams,
  squad,
}: {
  result: MatchResult
  teams: Record<Side, TeamSheet>
  squad: Squad
}) {
  const teamName = useTeamName()
  const { decider, regular, extraTime } = result
  const regularLine =
    extraTime !== undefined && regular !== null ? (
      <p className="text-center text-sm text-text-muted" data-testid="result-regular">
        <FormattedMessage id="result.regular" values={{ score: scoreText(regular) }} />
      </p>
    ) : null
  if (decider?.kind !== 'shootout') return regularLine
  if (decider.state === undefined) {
    return (
      <>
        {regularLine}
        {decider.score === null ? null : (
          <p className="text-center text-sm font-semibold" data-testid="shootout-summary">
            <FormattedMessage
              id="shootout.summary"
              values={{
                style: decider.style,
                home: teamName(teams.home),
                homeScore: decider.score.home,
                awayScore: decider.score.away,
                away: teamName(teams.away),
              }}
            />
          </p>
        )}
      </>
    )
  }
  const model: ShootoutModel = {
    style: decider.style,
    bestOf: decider.bestOf,
    first: decider.first,
    kicks: decider.kicks,
    state: decider.state,
    kick: noWrite,
    amend: noWrite,
    remove: noWrite,
    undo: noWrite,
  }
  return (
    <>
      {regularLine}
      <StageCard data-testid="shootout-summary">
        <ShootoutBoard
          model={model}
          teams={teams}
          people={{ home: squadOf(teams.home.lineup), away: squadOf(teams.away.lineup) }}
          squad={squad}
          keepers={{ home: undefined, away: undefined }}
          readOnly
        />
      </StageCard>
    </>
  )
}
