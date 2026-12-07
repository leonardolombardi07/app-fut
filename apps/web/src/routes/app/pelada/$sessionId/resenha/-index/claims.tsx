import {
  claimPermissions,
  claimWitnesses,
  claimsOf,
  creditedGoals,
  displayName,
  mayClaim,
  participantsOf,
  sideStart,
  type Match,
  type MatchEvent,
  type Player,
  type PlayerId,
  type TeamSheet,
} from '@repo/domain'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { claimGoal, settleClaim } from '@/lib/data'
import { Section } from '../../../../-shared/screen'
import { PlayerLink } from '../../../../-shared/player-peek'
import { useTeamName } from '@/lib/team-label'

type Props = {
  viewerId: PlayerId
  /** The viewer may operate the board: they can settle any claim. */
  operatesBoard: boolean
  /** Who was at the session: they stand in where a match has no lineup. */
  attendees: readonly PlayerId[]
  /** Finished matches of the session, oldest first. */
  matches: Match[]
  eventsByMatch: ReadonlyMap<Match['id'], readonly MatchEvent[]>
  players: Map<PlayerId, Player>
}

/**
 * Post-session claims. A goal with no scorer can be claimed by someone on the
 * scoring side (anyone at the session where the match has no lineup). It
 * counts once someone other than the claimant confirms it: someone who was
 * there, or whoever operates the board.
 */
export function Claims({
  viewerId,
  operatesBoard,
  attendees,
  matches,
  eventsByMatch,
  players,
}: Props) {
  const teamName = useTeamName()
  const intl = useIntl()

  const { claimable, open } = useMemo(() => {
    const atSession = attendees.includes(viewerId)
    const claimableGoals: { match: Match; number: number; team: TeamSheet; goalId: string }[] = []
    const openClaims: {
      match: Match
      number: number
      team: TeamSheet
      claimId: string
      claimantId: PlayerId
      state: 'pending' | 'confirmed' | 'rejected'
      onPitch: readonly PlayerId[]
    }[] = []

    matches.forEach((match, index) => {
      const events = eventsByMatch.get(match.id) ?? []
      const claims = claimsOf(events)
      const taken = new Set(
        claims.filter((claim) => claim.state !== 'rejected').map((claim) => claim.event.targetId),
      )
      const played = participantsOf(match, events)
      const onPitch = claimWitnesses(played, attendees)
      for (const goal of creditedGoals(events)) {
        const side = goal.teamId === match.homeTeamId ? 'home' : 'away'
        const team = sideStart(match, events, side)
        if (!team || goal.scorerId !== undefined || taken.has(goal.id)) continue
        if (mayClaim({ playerId: viewerId, scoringSide: played[side], atSession })) {
          claimableGoals.push({ match, number: index + 1, team, goalId: goal.id })
        }
      }
      for (const claim of claims) {
        const goal = events.find((event) => event.id === claim.event.targetId)
        const team =
          goal?.type === 'goal'
            ? sideStart(match, events, goal.teamId === match.homeTeamId ? 'home' : 'away')
            : undefined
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
  }, [attendees, matches, eventsByMatch, viewerId])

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
                        name: (
                          <PlayerLink
                            playerId={claimant.id}
                            className="font-semibold underline-offset-4 hover:underline"
                          >
                            {displayName(claimant)}
                          </PlayerLink>
                        ),
                        team: teamName(claim.team),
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
                  values={{ team: teamName(goal.team), number: goal.number }}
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
