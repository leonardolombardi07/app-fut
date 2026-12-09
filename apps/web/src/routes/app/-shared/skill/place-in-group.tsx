import { type Attributes, type Position } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { comma } from '@/lib/punctuation'

/** Someone else in the group, as rated now: what the number being chosen sits among. */
export type RatedPeer = { attributes: Attributes; position: Position | undefined }

/* Fewer others than this and a place says nothing about the group. */
const fewest = 3

/** The others' values for one number, unknown ones left out (absent is not zero). */
export function peerValues(
  peers: readonly RatedPeer[],
  read: (peer: RatedPeer) => number | null,
): number[] {
  const values: number[] = []
  for (const peer of peers) {
    const value = read(peer)
    if (value !== null) values.push(value)
  }
  return values
}

function medianOf(sorted: readonly number[]): number {
  const middle = Math.floor(sorted.length / 2)
  const high = sorted[middle] ?? 0
  const low = sorted[sorted.length % 2 === 0 ? middle - 1 : middle] ?? high
  return Math.round((low + high) / 2)
}

/**
 * The quiet aid while rating (architecture.md, "Skill and friendship"):
 * where a number sits among the group's, so the order can be checked
 * without leaving the slider. Derived from what the screen has already read.
 */
export function PlaceInGroup({
  value,
  others,
  onOpen,
  testId,
}: {
  value: number | null
  /** Everyone else's value for the same number, the player being rated left out. */
  others: readonly number[]
  /** The whole ranking, where the host has room for it: the line becomes the way there. */
  onOpen?: (() => void) | undefined
  testId?: string
}) {
  const intl = useIntl()
  if (value === null) return null
  const text =
    others.length < fewest
      ? intl.formatMessage({ id: 'attribute.place.few' })
      : intl.formatMessage(
          { id: 'attribute.place' },
          {
            place: others.filter((other) => other > value).length + 1,
            total: others.length + 1,
            tied: others.filter((other) => other === value).length,
            median: medianOf([...others].sort((a, b) => a - b)),
          },
        )
  if (onOpen === undefined) {
    return (
      <p className="pb-1 text-xs text-text-muted tabular-nums" data-testid={testId}>
        {text}
      </p>
    )
  }
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onOpen}
      className={cn(
        'relative mb-1 block text-left text-xs text-text-muted tabular-nums underline-offset-2',
        'hover:text-text hover:underline focus-visible:text-text focus-visible:underline',
        /* A finger needs more than a line of small text; the line stays where it reads. */
        'after:absolute after:-inset-y-3 after:inset-x-0',
      )}
    >
      {text}
      <span className="sr-only">
        {comma}
        <FormattedMessage id="attribute.place.open" />
      </span>
    </button>
  )
}
