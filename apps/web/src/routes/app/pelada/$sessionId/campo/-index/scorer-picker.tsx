import { type PlayerId } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { nameOf, type Squad } from '../../../../-shared/use-squad'

/**
 * Optional detail after a goal: who scored, then who passed. It never blocks:
 * another goal, or skipping, leaves the score as it is.
 */
export function ScorerPicker({
  step,
  people,
  squad,
  onPick,
  onSkip,
}: {
  step: 'scorer' | 'assist'
  people: readonly PlayerId[]
  squad: Squad
  onPick: (playerId: PlayerId) => void
  onSkip: () => void
}) {
  return (
    <section className="rounded-2xl border-2 border-text p-3" data-testid={`${step}-picker`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id={`play.${step}.title`} />
        </h3>
        {/* Last in the DOM order would be a worse place for it: skipping is the common case. */}
        <Button variant="ghost" size="sm" data-testid={`${step}-skip`} onClick={onSkip}>
          <FormattedMessage id={`play.${step}.skip`} />
        </Button>
      </div>
      <p className="text-sm text-text-muted">
        <FormattedMessage id={`play.${step}.hint`} />
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {people.map((playerId) => (
          <li key={playerId}>
            <Button
              variant="secondary"
              data-testid={`${step}-${playerId}`}
              onClick={() => {
                onPick(playerId)
              }}
            >
              {nameOf(squad, playerId)}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
