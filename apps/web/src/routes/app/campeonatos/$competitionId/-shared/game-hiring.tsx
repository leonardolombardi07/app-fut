import { type CallRole, type Competition, type GroupId, type Match } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Hand, Megaphone } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { useNow, useOpenCalls, useStanding, useViewer } from '@/lib/data'
import { OpenCallSheet } from '../../../-shared/hiring/open-call-sheet'
import { competitionTeamNameById } from '@/lib/team-label'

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
  const intl = useIntl()
  const viewer = useViewer()
  const at = useNow()
  const { can } = useStanding(groupId, viewer.playerId)
  const [role, setRole] = useState<CallRole>()
  const allCalls = useOpenCalls()
  /* What was already asked for these two teams: shown, so nobody asks twice. */
  const open = useMemo(
    () =>
      allCalls.flatMap((call) =>
        call.kind === 'competitionTeam' &&
        call.competitionId === competition.id &&
        call.status === 'open' &&
        (call.teamId === match.homeTeamId || call.teamId === match.awayTeamId)
          ? [call]
          : [],
      ),
    [allCalls, competition.id, match.homeTeamId, match.awayTeamId],
  )
  if (!can('call.manage')) return null
  return (
    <section className="flex flex-col gap-3" data-testid="game-hiring">
      <div className="flex items-center gap-1">
        <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="game.hire.title" />
        </h3>
        <FieldHelp
          label={intl.formatMessage({ id: 'game.hire.title' })}
          help={intl.formatMessage({ id: 'game.hire.hint' })}
        />
      </div>
      {open.length === 0 ? null : (
        <ul className="flex flex-col gap-1 text-sm" data-testid="game-hiring-open">
          {open.map((call) => (
            <li key={call.id} className="flex items-center gap-2 font-semibold">
              {call.role === 'goalkeeper' ? (
                <Hand aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
              ) : (
                <Megaphone aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
              )}
              <FormattedMessage
                id="game.hire.open"
                values={{
                  role: call.role,
                  team: competitionTeamNameById(intl, competition, call.teamId),
                  count: call.applications.filter((row) => row.status === 'pending').length,
                }}
              />
            </li>
          ))}
        </ul>
      )}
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
          now={at}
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
