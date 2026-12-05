import { displayName, movePlayer, squadOf, type PlayerId, type Session } from '@repo/domain'
import { ArrowRightLeft } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { editTeams, useSessionTeams, usePlayers, useStanding, useViewer } from '@/lib/data'
import { sessionTeamName } from '@/lib/team-label'

/** Arriving from a session's teams, the decision can be taken right here. */
export function TradeTeams({ session, a, b }: { session: Session; a: PlayerId; b: PlayerId }) {
  const intl = useIntl()
  const viewer = useViewer()
  const players = usePlayers()
  const { can } = useStanding(session.groupId, viewer.playerId)
  const unsorted = useSessionTeams(session.id)
  const teams = useMemo(
    () => [...unsorted].sort((x, y) => x.order - y.order || x.id.localeCompare(y.id)),
    [unsorted],
  )
  if (!can('board.operate') || session.status === 'cancelled') return null

  const from = teams.find((team) => squadOf(team.lineup).includes(a))
  const to = teams.find((team) => squadOf(team.lineup).includes(b))
  if (!from || !to || from.id === to.id) return null
  const next = movePlayer(
    teams,
    { playerId: a, teamId: from.id },
    { kind: 'player', pick: { playerId: b, teamId: to.id } },
  )
  if (next === teams) return null

  function name(id: PlayerId): string {
    const player = players.get(id)
    return player ? displayName(player) : ''
  }

  return (
    <Button
      variant="secondary"
      fullWidth
      data-testid="compare-trade"
      onClick={() => {
        void editTeams({
          sessionId: session.id,
          before: teams,
          after: next,
          label: { id: 'change.team.trade', values: { a: name(a), b: name(b) } },
        })
      }}
    >
      <ArrowRightLeft aria-hidden="true" className="size-4" />
      <FormattedMessage
        id="compare.trade"
        values={{ a: sessionTeamName(intl, teams, from), b: sessionTeamName(intl, teams, to) }}
      />
    </Button>
  )
}
