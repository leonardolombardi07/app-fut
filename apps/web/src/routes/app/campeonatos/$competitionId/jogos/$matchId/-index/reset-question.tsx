import { resetTargets, scoringEvents, type Match, type MatchEvent } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { resetGame } from '@/lib/data'

/**
 * "Resetar jogo" asks first, naming what stops counting (C13.9): it cannot be
 * redone by hand, since every line, the score and the lineups go at once.
 * The log keeps them, voided. A short question answered by its footer alone.
 */
export function ResetQuestion({
  open,
  onOpenChange,
  match,
  events,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  events: readonly MatchEvent[]
}) {
  const intl = useIntl()
  const [resetting, setResetting] = useState(false)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'game.reset.title' })}
      description={intl.formatMessage(
        { id: 'game.reset.description' },
        { lost: lostOf(intl, events) },
      )}
      testId="game-reset-dialog"
      footer={
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            fullWidth
            pending={resetting}
            data-testid="game-reset-confirm"
            onClick={() => {
              setResetting(true)
              void resetGame({ matchId: match.id }).then(() => {
                setResetting(false)
                onOpenChange(false)
              })
            }}
          >
            <FormattedMessage id="game.reset.confirm" />
          </Button>
          <Button
            variant="ghost"
            fullWidth
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="game.reset.keep" />
          </Button>
        </div>
      }
    />
  )
}

/** What a reset takes away, counted, in words: "3 gols, 1 cartão e as escalações". */
function lostOf(intl: IntlShape, events: readonly MatchEvent[]): string {
  const lines = resetTargets(events)
  const goals = scoringEvents(events).length
  const cards = lines.filter((line) => line.type === 'card').length
  const others = lines.filter(
    (line) => line.type === 'moment' || line.type === 'substitution',
  ).length
  const parts = [
    goals > 0 ? intl.formatMessage({ id: 'game.reset.lost.goals' }, { count: goals }) : undefined,
    cards > 0 ? intl.formatMessage({ id: 'game.reset.lost.cards' }, { count: cards }) : undefined,
    others > 0
      ? intl.formatMessage({ id: 'game.reset.lost.others' }, { count: others })
      : undefined,
    lines.some((line) => line.type === 'lineup')
      ? intl.formatMessage({ id: 'game.reset.lost.lineups' })
      : undefined,
    lines.some((line) => line.type === 'walkover')
      ? intl.formatMessage({ id: 'game.reset.lost.walkover' })
      : undefined,
    lines.some((line) => line.type === 'abandoned')
      ? intl.formatMessage({ id: 'game.reset.lost.abandoned' })
      : undefined,
    lines.some(
      (line) =>
        line.type === 'decider' ||
        line.type === 'shootout' ||
        line.type === 'kick' ||
        line.type === 'period',
    )
      ? intl.formatMessage({ id: 'game.reset.lost.decider' })
      : undefined,
  ].filter((part) => part !== undefined)
  /* A game started and ended with nothing logged still loses its 0 x 0. */
  return intl.formatList(
    parts.length > 0 ? parts : [intl.formatMessage({ id: 'game.reset.lost.result' })],
    { type: 'conjunction' },
  )
}
