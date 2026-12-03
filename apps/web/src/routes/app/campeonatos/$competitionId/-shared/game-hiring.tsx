import { type CallRole, type Competition, type GroupId, type Match } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Hand, Megaphone } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { now, useStanding, useViewer } from '@/lib/data'
import { OpenCallSheet } from '../../../-shared/hiring/open-call-sheet'

/**
 * Asking the network for a goalkeeper or a player for one of a game's two
 * teams, from the game itself: the same call as on Descobrir, already about
 * this championship and these teams. Only for a group's championship that is
 * running, a game still ahead, and who may open calls for the group.
 */
export function GameHiring({ competition, match }: { competition: Competition; match: Match }) {
  const { groupId } = competition
  if (groupId === undefined || competition.status !== 'running' || match.status !== 'scheduled') {
    return null
  }
  return <Hiring groupId={groupId} competition={competition} match={match} />
}

function Hiring({
  groupId,
  competition,
  match,
}: {
  groupId: GroupId
  competition: Competition
  match: Match
}) {
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const [role, setRole] = useState<CallRole>()
  if (!can('call.manage')) return null
  return (
    <section className="flex flex-col gap-3" data-testid="game-hiring">
      <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="game.hire.title" />
      </h3>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="game.hire.hint" />
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button
          variant="secondary"
          aria-haspopup="dialog"
          data-testid="game-hire-keeper"
          onClick={() => {
            setRole('goalkeeper')
          }}
        >
          <Hand aria-hidden="true" className="size-4" />
          <FormattedMessage id="game.hire.keeper" />
        </Button>
        <Button
          variant="secondary"
          aria-haspopup="dialog"
          data-testid="game-hire-outfield"
          onClick={() => {
            setRole('outfield')
          }}
        >
          <Megaphone aria-hidden="true" className="size-4" />
          <FormattedMessage id="game.hire.outfield" />
        </Button>
      </div>
      <Link
        to="/app/descobrir"
        search={{ aba: 'reforcos' }}
        className={buttonClass({ variant: 'ghost', size: 'sm' })}
      >
        <FormattedMessage id="game.hire.see" />
      </Link>
      {role === undefined ? null : (
        <OpenCallSheet
          groupId={groupId}
          now={now()}
          preset={{
            kind: 'competitionTeam',
            competitionId: competition.id,
            teamIds: [match.homeTeamId, match.awayTeamId],
            role,
          }}
          onClose={() => {
            setRole(undefined)
          }}
        />
      )}
    </section>
  )
}
