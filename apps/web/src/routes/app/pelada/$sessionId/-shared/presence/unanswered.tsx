import {
  displayName,
  type Membership,
  type Player,
  type PlayerId,
  type Roster,
  type Session,
} from '@repo/domain'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { answerSession } from '@/lib/data'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'

/**
 * Members who have not answered. An organizer can confirm any of them; doing so
 * skips the entry policy for that person, and the app keeps a record of it.
 */
export function Unanswered({
  session,
  roster,
  memberships,
  players,
}: {
  session: Session
  roster: Roster
  memberships: Membership[]
  players: Map<PlayerId, Player>
}) {
  const intl = useIntl()
  const waiting = useMemo(() => {
    const answered = new Set(
      [...roster.confirmed, ...roster.waitlist, ...roster.out].map((row) => row.playerId),
    )
    return memberships
      .filter((membership) => !answered.has(membership.playerId))
      .flatMap((membership) => {
        const player = players.get(membership.playerId)
        return player ? [player] : []
      })
      .sort((a, b) => displayName(a).localeCompare(displayName(b), 'pt-BR'))
  }, [roster, memberships, players])

  if (waiting.length === 0) return null
  return (
    <Section
      title={intl.formatMessage(
        { id: 'session.roster.titleCount' },
        { title: intl.formatMessage({ id: 'session.unanswered' }), count: waiting.length },
      )}
    >
      <p className="text-sm text-text-muted">
        <FormattedMessage id="session.unanswered.hint" />
      </p>
      <ul className="divide-y divide-border" data-testid="unanswered">
        {waiting.map((player) => (
          <PlayerRow
            key={player.id}
            player={player}
            detail={<FormattedMessage id={`position.${player.position}`} />}
            trailing={
              <Button
                variant="secondary"
                size="sm"
                data-testid={`confirm-${player.id}`}
                onClick={() => {
                  void answerSession({ sessionId: session.id, playerId: player.id, answer: 'in' })
                }}
              >
                <FormattedMessage id="session.unanswered.confirm" />
              </Button>
            }
          />
        ))}
      </ul>
    </Section>
  )
}
