import {
  claimPermissions,
  claimsOf,
  creditedGoals,
  displayName,
  type Match,
  type MatchEvent,
  type Player,
  type PlayerId,
  type SessionTeam,
} from '@repo/domain'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { claimGoal, settleClaim } from '@/lib/data'
import { Section } from '../../../../-shared/screen'

type Props = {
  viewerId: PlayerId
  /** The viewer may operate the board: they can settle any claim. */
  operatesBoard: boolean
  teams: SessionTeam[]
  /** Finished matches of the session, oldest first. */
  matches: Match[]
  eventsByMatch: ReadonlyMap<Match['id'], readonly MatchEvent[]>
  players: Map<PlayerId, Player>
}

/**
 * Post-session claims. A goal logged as score only can be claimed by someone
 * who played for the scoring team; it counts once a player who was in that
 * match, or the organizer, confirms it.
 */
export function Claims({ viewerId, operatesBoard, teams, matches, eventsByMatch, players }: Props) {
  const intl = useIntl()

  const { claimable, open } = useMemo(() => {
    const lineup = new Map(teams.map((team) => [team.id, team]))
    const claimableGoals: { match: Match; number: number; team: SessionTeam; goalId: string }[] = []
    const openClaims: {
      match: Match
      number: number
      team: SessionTeam
      claimId: string
      claimantId: PlayerId
      state: 'pending' | 'confirmed' | 'rejected'
      onPitch: PlayerId[]
    }[] = []

    matches.forEach((match, index) => {
      const events = eventsByMatch.get(match.id) ?? []
      const claims = claimsOf(events)
      const taken = new Set(
        claims.filter((claim) => claim.state !== 'rejected').map((claim) => claim.event.targetId),
      )
      const onPitch = [
        ...(lineup.get(match.homeTeamId)?.playerIds ?? []),
        ...(lineup.get(match.awayTeamId)?.playerIds ?? []),
      ]
      for (const goal of creditedGoals(events)) {
        const team = lineup.get(goal.teamId)
        if (!team || goal.scorerId !== undefined || taken.has(goal.id)) continue
        if (team.playerIds.includes(viewerId)) {
          claimableGoals.push({ match, number: index + 1, team, goalId: goal.id })
        }
      }
      for (const claim of claims) {
        const goal = events.find((event) => event.id === claim.event.targetId)
        const team = goal?.type === 'goal' ? lineup.get(goal.teamId) : undefined
        if (!team) continue
        openClaims.push({
          match,
          number: index + 1,
          team,
          claimId: claim.event.id,
          claimantId: claim.event.playerId,
          state: claim.state,
          onPitch,
        })
      }
    })
    return { claimable: claimableGoals, open: openClaims }
  }, [teams, matches, eventsByMatch, viewerId])

  if (claimable.length === 0 && open.length === 0) return null

  return (
    <Section title={intl.formatMessage({ id: 'claims.title' })}>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="claims.hint" />
      </p>

      {open.length === 0 ? null : (
        <ul className="divide-y divide-border" data-testid="claims-open">
          {open.map((claim) => {
            const claimant = players.get(claim.claimantId)
            if (!claimant) return null
            const may = claimPermissions({
              claim: { playerId: claim.claimantId },
              onPitch: claim.onPitch,
              playerId: viewerId,
              operatesBoard,
            })
            return (
              <li key={claim.claimId} className="flex flex-col gap-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <p>
                    <FormattedMessage
                      id="claims.row"
                      values={{
                        name: displayName(claimant),
                        team: claim.team.name,
                        number: claim.number,
                      }}
                    />
                  </p>
                  <Badge
                    tone={
                      claim.state === 'confirmed'
                        ? 'positive'
                        : claim.state === 'pending'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    <FormattedMessage id={`claims.state.${claim.state}`} />
                  </Badge>
                </div>
                {claim.state === 'pending' && (may.confirm || may.reject) ? (
                  <div className="flex gap-2">
                    {may.confirm ? (
                      <Button
                        size="sm"
                        data-testid={`claim-confirm-${claim.claimantId}`}
                        onClick={() => {
                          void settleClaim({
                            matchId: claim.match.id,
                            claimId: claim.claimId,
                            decision: 'confirm',
                          })
                        }}
                      >
                        <FormattedMessage id="claims.confirm" />
                      </Button>
                    ) : null}
                    {may.reject ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        data-testid={`claim-reject-${claim.claimantId}`}
                        onClick={() => {
                          void settleClaim({
                            matchId: claim.match.id,
                            claimId: claim.claimId,
                            decision: 'reject',
                          })
                        }}
                      >
                        <FormattedMessage id="claims.reject" />
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {claimable.length === 0 ? null : (
        <ul className="divide-y divide-border" data-testid="claims-mine">
          {claimable.map((goal) => (
            <li key={goal.goalId} className="flex min-h-14 items-center justify-between gap-3 py-2">
              <p>
                <FormattedMessage
                  id="claims.goal"
                  values={{ team: goal.team.name, number: goal.number }}
                />
              </p>
              <Button
                size="sm"
                variant="secondary"
                data-testid="claim-goal"
                onClick={() => {
                  void claimGoal({ matchId: goal.match.id, goalId: goal.goalId })
                }}
              >
                <FormattedMessage id="claims.mine" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
