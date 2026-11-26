import { type Position } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { dot, space } from '@/lib/punctuation'

/** A position's short name as a pill: filled for the preferred one, outlined otherwise. */
function Pill({
  position,
  tone,
}: {
  position: Position
  tone: 'preferred' | 'alternative' | 'active'
}) {
  const intl = useIntl()
  return (
    <span
      className={cn(
        'inline-flex min-w-10 justify-center rounded-full border px-1.5 py-0.5 text-xs leading-none font-semibold tracking-wide',
        tone === 'active' && 'border-action bg-action text-on-action',
        tone === 'preferred' && 'border-transparent bg-surface-muted text-text',
        tone === 'alternative' && 'border-border text-text-muted',
      )}
    >
      {intl.formatMessage({ id: `position.short.${position}` })}
    </span>
  )
}

/** The hover card: every position the player has, each as a pill beside its name. */
function PositionsCard({
  preferred,
  alternatives,
  hint,
}: {
  preferred: Position
  alternatives: readonly Position[]
  hint: string
}) {
  const intl = useIntl()
  return (
    <div className="flex w-56 flex-col gap-2" data-testid="position-card">
      <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        {intl.formatMessage({ id: 'attribute.table.position.card' })}
      </p>
      <ul className="flex flex-col gap-1.5">
        <li className="flex items-center gap-2">
          <Pill position={preferred} tone="preferred" />
          <span className="min-w-0 flex-1 font-semibold">
            {intl.formatMessage({ id: `position.${preferred}` })}
          </span>
          <span className="text-xs text-text-muted">
            {intl.formatMessage({ id: 'attribute.table.position.preferredTag' })}
          </span>
        </li>
        {alternatives.map((position) => (
          <li key={position} className="flex items-center gap-2">
            <Pill position={position} tone="alternative" />
            <span className="min-w-0 flex-1">
              {intl.formatMessage({ id: `position.${position}` })}
            </span>
          </li>
        ))}
      </ul>
      {alternatives.length === 0 ? (
        <p className="text-xs text-text-muted">
          {intl.formatMessage({ id: 'attribute.table.position.none' })}
        </p>
      ) : null}
      <p className="border-t border-border pt-2 text-xs text-text-muted">{hint}</p>
    </div>
  )
}

/**
 * The preferred position as a short chip, with "+N" when there are
 * alternatives. Hovering opens a card with every position; pressing the chip
 * shows only who plays that position, as main or other, and pressing it again shows everyone.
 */
export function PositionChip({
  preferred,
  alternatives,
  filtered,
  onToggle,
}: {
  preferred: Position
  alternatives: readonly Position[]
  /** Whether the table is filtered to this position. */
  filtered: boolean
  onToggle: () => void
}) {
  const intl = useIntl()
  const name = intl.formatMessage({ id: `position.${preferred}` })
  /* The card's facts in words, for whoever does not see the card. */
  const facts = [
    intl.formatMessage({ id: 'attribute.table.position.preferred' }, { position: name }),
    ...(alternatives.length === 0
      ? []
      : [
          intl.formatMessage(
            { id: 'attribute.table.position.alternatives' },
            {
              positions: intl.formatList(
                alternatives.map((position) => intl.formatMessage({ id: `position.${position}` })),
              ),
            },
          ),
        ]),
  ].join(dot)
  const hint = intl.formatMessage(
    { id: filtered ? 'attribute.table.position.unfilter' : 'attribute.table.position.filter' },
    { position: name },
  )

  return (
    <Tooltip card={<PositionsCard preferred={preferred} alternatives={alternatives} hint={hint} />}>
      <button
        type="button"
        aria-pressed={filtered}
        data-testid={`position-chip-${preferred}`}
        className="group inline-flex min-h-11 items-center gap-0.5 px-0.5 md:min-h-8"
        onClick={onToggle}
      >
        <span className="rounded-full group-hover:ring-1 group-hover:ring-border">
          <Pill position={preferred} tone={filtered ? 'active' : 'preferred'} />
        </span>
        {alternatives.length > 0 ? (
          <span
            aria-hidden="true"
            className="text-xs leading-none text-text-muted"
            data-testid="position-alternatives"
          >
            {intl.formatMessage(
              { id: 'attribute.table.position.more' },
              { count: alternatives.length },
            )}
          </span>
        ) : null}
        <span className="sr-only">
          {space}
          {facts}
          {dot}
          {hint}
        </span>
      </button>
    </Tooltip>
  )
}
