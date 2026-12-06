import { type Match, type TeamId } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { recordDecider } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { teamNameById, useTeamName } from '@/lib/team-label'

/**
 * Who goes through a knockout tie this game left level, for an organizer:
 * shown wherever the game's result is worked on (its sheet, its page), and
 * nothing once it is said or not needed. How a level tie is decided is the
 * stage's rule, unchanged here.
 */
export function Decider({ championship, match }: { championship: Championship; match: Match }) {
  const teamName = useTeamName()
  const { view, teams } = championship
  /* The tie this game decides, when it is a knockout's last leg and level. */
  const tie = view.stages
    .flatMap((state) => [...state.bracket.flat(), ...state.lower.flat(), ...state.grandFinal])
    .find((row) => row.legs.at(-1)?.id === match.id)
  if (tie?.aggregate === undefined || tie.winner !== undefined || !tie.home || !tie.away) {
    return null
  }
  return (
    <div
      className="flex flex-col gap-2 rounded-2xl border border-border p-3"
      data-testid="game-decider"
    >
      <p className="font-semibold">
        <FormattedMessage id="competition.decider.title" />
      </p>
      <div className="grid grid-cols-2 gap-2">
        {[tie.home, tie.away].map((teamId: TeamId) => (
          <Button
            key={teamId}
            variant="secondary"
            data-testid={`decider-${teamId}`}
            onClick={() => {
              void recordDecider({ matchId: match.id, teamId })
            }}
          >
            {teamNameById(teamName, teams, teamId)}
          </Button>
        ))}
      </div>
    </div>
  )
}
