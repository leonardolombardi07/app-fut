import { displayName, type LookAlike, type Player, type PlayerId } from '@repo/domain'
import { useId, type Ref } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../player-avatar'

/**
 * Who in the group the name being typed is close to (`lookAlikes`), each with
 * the choice to use them instead. Creating anyway is one more tap: "É outra
 * pessoa" here, or Adicionar again once this has been pointed at.
 */
export function LookAlikes({
  ref,
  alikes,
  warned,
  onUse,
  onDifferent,
}: {
  /** Focused when Adicionar was tapped past it. */
  ref: Ref<HTMLDivElement>
  alikes: readonly LookAlike<Player>[]
  /** Adicionar was tapped once with this showing: the next tap creates. */
  warned: boolean
  onUse: (playerId: PlayerId) => void
  onDifferent: () => void
}) {
  const intl = useIntl()
  const titleId = useId()
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-labelledby={titleId}
      className={cn(
        'flex flex-col gap-2 rounded-xl border bg-surface-muted p-3 outline-none',
        warned ? 'border-action' : 'border-border',
      )}
      data-testid="person-look-alikes"
    >
      <p id={titleId} className="text-sm font-semibold">
        <FormattedMessage id="create.player.lookAlike.title" />
      </p>
      {warned ? (
        <p role="alert" className="text-sm" data-testid="person-look-alikes-warned">
          <FormattedMessage id="create.player.lookAlike.confirm" />
        </p>
      ) : null}
      <ul className="flex flex-col gap-1">
        {alikes.map(({ person }) => {
          const name = displayName(person)
          return (
            <li key={person.id} className="flex min-h-12 items-center gap-3">
              <PlayerAvatar player={person} size="sm" zoomable={false} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{name}</span>
                <span className="truncate text-xs text-text-muted">
                  {intl.formatMessage({ id: `position.${person.position ?? 'none'}` })}
                </span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                className="shrink-0 max-md:min-h-11"
                data-testid="person-look-alike-use"
                onClick={() => {
                  onUse(person.id)
                }}
              >
                <FormattedMessage id="create.player.lookAlike.use" values={{ name }} />
              </Button>
            </li>
          )
        })}
      </ul>
      <Button
        size="sm"
        variant="ghost"
        className="self-start max-md:min-h-11"
        data-testid="person-look-alike-different"
        onClick={onDifferent}
      >
        <FormattedMessage id="create.player.lookAlike.different" />
      </Button>
    </div>
  )
}
