import { displayName, type Match, type Player, type PlayerId, type SessionTeam } from '@repo/domain'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { recordCard } from '@/lib/data'
import { buzz } from './buzz'

/** Log a card: pick the colour and the team, then tap the player. */
export function CardSheet({
  open,
  onOpenChange,
  match,
  home,
  away,
  players,
  onLogged,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  home: SessionTeam
  away: SessionTeam
  players: Map<PlayerId, Player>
  /** Called with the carded player's name and the colour. */
  onLogged: (name: string, card: 'yellow' | 'red') => void
}) {
  const intl = useIntl()
  const [card, setCard] = useState<'yellow' | 'red'>('yellow')
  const [side, setSide] = useState<'home' | 'away'>('home')
  const team = side === 'home' ? home : away

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'play.card.title' })}
    >
      <div className="flex flex-col gap-4">
        <Segmented
          label={intl.formatMessage({ id: 'play.card.colour' })}
          value={card}
          onValueChange={setCard}
          options={[
            { value: 'yellow', label: intl.formatMessage({ id: 'play.card.yellow' }) },
            { value: 'red', label: intl.formatMessage({ id: 'play.card.red' }) },
          ]}
        />
        <Segmented
          label={intl.formatMessage({ id: 'play.card.team' })}
          value={side}
          onValueChange={setSide}
          options={[
            { value: 'home', label: home.name },
            { value: 'away', label: away.name },
          ]}
        />
        <ul className="flex flex-wrap gap-2">
          {team.playerIds.map((playerId) => {
            const player = players.get(playerId)
            if (!player) return null
            return (
              <li key={playerId}>
                <Button
                  variant="secondary"
                  data-testid={`card-${playerId}`}
                  onClick={() => {
                    buzz()
                    void recordCard({ matchId: match.id, teamId: team.id, playerId, card })
                    onLogged(displayName(player), card)
                    onOpenChange(false)
                  }}
                >
                  {displayName(player)}
                </Button>
              </li>
            )
          })}
        </ul>
      </div>
    </Sheet>
  )
}
