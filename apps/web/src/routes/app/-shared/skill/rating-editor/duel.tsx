import { displayName, skillScore, type Player, type SkillScore } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/format'
import { PlayerAvatar } from '../../player-avatar'

export type Rival = { player: Player; value: number }

/* How far past the group's ends someone better or worse than everyone lands. */
const beyond = 3

/** The rival in the middle of those still in range, so each answer halves it. */
function rivalIn(rivals: readonly Rival[], low: number, high: number): Rival | undefined {
  const inside = rivals.filter((rival) => rival.value >= low && rival.value <= high)
  return inside[Math.floor(inside.length / 2)]
}

function Side({
  player,
  detail,
  testId,
  onClick,
}: {
  player: Player
  detail?: string
  testId: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-border px-2 py-2 text-sm font-semibold hover:bg-surface-muted"
      onClick={onClick}
    >
      <PlayerAvatar player={player} size="sm" zoomable={false} />
      <span className="max-w-full truncate">{displayName(player)}</span>
      {detail === undefined ? null : (
        <span className="text-xs font-normal text-text-muted tabular-nums">{detail}</span>
      )}
    </button>
  )
}

/**
 * Places one player by either-or questions against those already on the
 * scale: nobody has to think of a number. Nothing is kept of the answers;
 * the result is one ordinary move (`onDone`).
 */
export function Duel({
  player,
  rivals,
  attribute,
  onDone,
  onStop,
}: {
  player: Player
  /** Everyone else rated for this number, lowest first. */
  rivals: readonly Rival[]
  /** The group's name, or left out for the overall. */
  attribute: string | undefined
  onDone: (score: SkillScore) => void
  onStop: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [range, setRange] = useState(() => ({
    low: Math.max(0, (rivals[0]?.value ?? 0) - beyond),
    high: Math.min(100, (rivals.at(-1)?.value ?? 100) + beyond),
    step: 1,
  }))
  const rival = rivalIn(rivals, range.low, range.high)

  function narrow(low: number, high: number): void {
    if (rivalIn(rivals, low, high) !== undefined) {
      setRange({ low, high, step: range.step + 1 })
      return
    }
    /* Between two neighbours with no rung between them: beside the one they beat. */
    onDone(skillScore(low > high ? low : (low + high) / 2))
  }

  if (rival === undefined) {
    return (
      <div className="flex flex-col gap-2" data-testid="scale-duel">
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ratingScale.duel.empty" />
        </p>
        <Button variant="secondary" size="sm" className="max-md:min-h-11" onClick={onStop}>
          <FormattedMessage id="ratingScale.duel.stop" />
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2" data-testid="scale-duel">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold">
          {attribute === undefined ? (
            <FormattedMessage id="ratingScale.duel.overall" />
          ) : (
            <FormattedMessage id="ratingScale.duel.group" values={{ attribute }} />
          )}
        </p>
        <p className="shrink-0 text-xs text-text-muted">
          <FormattedMessage id="ratingScale.duel.step" values={{ step: range.step }} />
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Side
          player={player}
          testId="scale-duel-me"
          onClick={() => {
            narrow(rival.value + 1, range.high)
          }}
        />
        <button
          type="button"
          data-testid="scale-duel-same"
          className="min-h-16 rounded-xl border border-border px-2 text-sm font-semibold hover:bg-surface-muted"
          onClick={() => {
            onDone(skillScore(rival.value))
          }}
        >
          <FormattedMessage id="ratingScale.duel.same" />
        </button>
        <Side
          player={rival.player}
          detail={format.score(rival.value)}
          testId="scale-duel-rival"
          onClick={() => {
            narrow(range.low, rival.value - 1)
          }}
        />
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="self-start max-md:min-h-11"
        data-testid="scale-duel-stop"
        onClick={onStop}
      >
        <FormattedMessage id="ratingScale.duel.stop" />
      </Button>
      <span className="sr-only" aria-live="polite">
        {intl.formatMessage({ id: 'ratingScale.duel.step' }, { step: range.step })}
      </span>
    </div>
  )
}
