import { type PlayerId } from '@repo/domain'
import { Ban } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../player-avatar'
import { nameOf, type Squad } from '../use-squad'

/* One person to tap: a big target, the face first. */
const choice =
  'flex min-h-14 w-full min-w-0 items-center gap-2 rounded-xl border-2 border-border px-2 text-left font-semibold active:bg-surface-muted'

/**
 * Optional detail after a goal: who scored, then the assist. It never blocks:
 * another goal, "So o placar" or "Sem assistencia" leaves the score as it is.
 * Faces and big targets: it is tapped in a hurry, at the side of the pitch.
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
        <h3 className="text-xl font-semibold">
          <FormattedMessage id={`play.${step}.title`} />
        </h3>
        {/* Last in the DOM order would be a worse place for it: skipping is the common case. */}
        {step === 'scorer' ? (
          <Button variant="secondary" data-testid="scorer-skip" onClick={onSkip}>
            <FormattedMessage id="play.scorer.skip" />
          </Button>
        ) : null}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-2 @md/play:grid-cols-3">
        {/* No assist is an answer like any player, and the first one: most goals have none logged. */}
        {step === 'assist' ? (
          <li className="min-w-0">
            <button
              type="button"
              data-testid="assist-none"
              onClick={onSkip}
              className={cn(choice, 'border-dashed')}
            >
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted"
              >
                <Ban className="size-4" />
              </span>
              <span className="min-w-0 truncate">
                <FormattedMessage id="play.assist.none" />
              </span>
            </button>
          </li>
        ) : null}
        {people.map((playerId) => {
          const person = squad.byId.get(playerId)
          return (
            <li key={playerId} className="min-w-0">
              <button
                type="button"
                data-testid={`${step}-${playerId}`}
                onClick={() => {
                  onPick(playerId)
                }}
                className={choice}
              >
                {person === undefined ? null : (
                  <PlayerAvatar player={person.player} size="sm" zoomable={false} />
                )}
                <span className="min-w-0 truncate">{nameOf(squad, playerId)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
