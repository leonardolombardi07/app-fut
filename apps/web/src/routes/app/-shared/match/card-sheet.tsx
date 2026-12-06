import { squadOf, type Match, type PlayerId, type TeamSheet } from '@repo/domain'
import { useState, type ComponentProps } from 'react'
import { useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { recordCard } from '@/lib/data'
import { nameOf, type Squad } from '../use-squad'
import { buzz } from './buzz'
import { useTeamName } from '@/lib/team-label'

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function CardSheet(props: ComponentProps<typeof CardSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <CardSheetContent {...props} />
    </WhileOpen>
  )
}

/** Log a card: pick the colour and the team, then tap the player. */
function CardSheetContent({
  open,
  onOpenChange,
  match,
  home,
  away,
  squad,
  anyone,
  onLogged,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  home: TeamSheet
  away: TeamSheet
  squad: Squad
  /** Who may be named for a side logged with no lineup. */
  anyone: readonly PlayerId[]
  /** Called with the carded player's name and the colour. */
  onLogged: (name: string, card: 'yellow' | 'red') => void
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const [card, setCard] = useState<'yellow' | 'red'>('yellow')
  const [side, setSide] = useState<'home' | 'away'>('home')
  const team = side === 'home' ? home : away
  const members = squadOf(team.lineup)
  const people = members.length > 0 ? members : anyone

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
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
            { value: 'home', label: teamName(home) },
            { value: 'away', label: teamName(away) },
          ]}
        />
        <ul className="flex flex-wrap gap-2">
          {people.map((playerId) => {
            const name = nameOf(squad, playerId)
            return (
              <li key={playerId}>
                <Button
                  variant="secondary"
                  data-testid={`card-${playerId}`}
                  onClick={() => {
                    buzz()
                    void recordCard({ matchId: match.id, teamId: team.id, playerId, card })
                    onLogged(name, card)
                    onOpenChange(false)
                  }}
                >
                  {name}
                </Button>
              </li>
            )
          })}
        </ul>
      </div>
    </Sheet>
  )
}
