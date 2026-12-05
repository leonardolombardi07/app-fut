import { IdCard } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Switch } from '@/components/ui/switch'
import {
  changedCount,
  defaultCardDisplay,
  setCardDisplay,
  useCardDisplay,
  type CardPosition,
} from '../team-board/card-display'
import { ToolbarButton, ToolbarPanel } from './toolbar-panel'

/**
 * What the board's cards show, from the header: this person's way of reading
 * the board, kept on this device and never part of the teams. The button
 * counts the choices that differ from the usual card.
 */
export function CardDisplayPanel({
  games,
}: {
  /** The switch for how much each one played, on a board that knows it. */
  games?: { label: string } | undefined
}) {
  const intl = useIntl()
  const display = useCardDisplay()
  const count = changedCount(display, games !== undefined)
  const label = intl.formatMessage({ id: 'board.cards' })
  const positions: readonly { value: CardPosition; label: string }[] = [
    { value: 'formation', label: intl.formatMessage({ id: 'board.cards.position.formation' }) },
    { value: 'main', label: intl.formatMessage({ id: 'board.cards.position.main' }) },
    { value: 'none', label: intl.formatMessage({ id: 'board.cards.position.none' }) },
  ]
  return (
    <ToolbarPanel
      title={label}
      testId="teams-cards"
      trigger={
        <ToolbarButton
          label={label}
          testId="teams-cards-open"
          icon={<IdCard aria-hidden="true" className="size-5" />}
          count={count}
          countText={intl.formatMessage({ id: 'board.cards.count' }, { count })}
        />
      }
      {...(count === 0
        ? {}
        : {
            footer: (
              <Button
                variant="ghost"
                size="sm"
                data-testid="teams-cards-reset"
                onClick={() => {
                  setCardDisplay(defaultCardDisplay)
                }}
              >
                <FormattedMessage id="board.cards.reset" />
              </Button>
            ),
          })}
    >
      <p className="text-sm text-text-muted">
        <FormattedMessage id="board.cards.about" />
      </p>
      <Segmented
        label={intl.formatMessage({ id: 'board.cards.position' })}
        showLabel
        value={display.position}
        onValueChange={(position) => {
          setCardDisplay({ ...display, position })
        }}
        options={positions}
      />
      <Switch
        label={intl.formatMessage({ id: 'board.cards.score' })}
        checked={display.score}
        onCheckedChange={(score) => {
          setCardDisplay({ ...display, score })
        }}
      />
      <Switch
        label={intl.formatMessage({ id: 'board.cards.photo' })}
        checked={display.photo}
        onCheckedChange={(photo) => {
          setCardDisplay({ ...display, photo })
        }}
      />
      <Switch
        label={intl.formatMessage({ id: 'board.cards.notes' })}
        description={intl.formatMessage({ id: 'board.cards.notes.about' })}
        checked={display.notes}
        onCheckedChange={(notes) => {
          setCardDisplay({ ...display, notes })
        }}
      />
      {games === undefined ? null : (
        <Switch
          label={games.label}
          checked={display.games}
          onCheckedChange={(shown) => {
            setCardDisplay({ ...display, games: shown })
          }}
        />
      )}
    </ToolbarPanel>
  )
}
