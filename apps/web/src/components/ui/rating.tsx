import { Star } from 'lucide-react'
import { useId, useState } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

export type Stars = 1 | 2 | 3 | 4 | 5
const scale = [1, 2, 3, 4, 5] as const satisfies readonly Stars[]

/**
 * One to five stars, picked by tapping a star. Native radios underneath, so
 * arrow keys move between them. Nothing is chosen until one is; with `onClear`,
 * tapping the chosen star again clears it.
 */
export function Rating({
  label,
  value,
  onValueChange,
  onClear,
  disabled = false,
  testId,
}: {
  /** Shown above the stars, and names the group. */
  label: string
  value: number | undefined
  onValueChange: (value: Stars) => void
  onClear?: () => void
  disabled?: boolean
  testId?: string
}) {
  const intl = useIntl()
  const name = useId()
  /* The pointer previews what a tap would choose. */
  const [preview, setPreview] = useState<Stars | null>(null)
  const shown = preview ?? value ?? 0

  return (
    <fieldset className="flex flex-col gap-1" disabled={disabled} data-testid={testId}>
      <legend className="mb-1 text-sm font-semibold">{label}</legend>
      <div
        className="flex items-center"
        onPointerLeave={() => {
          setPreview(null)
        }}
      >
        {scale.map((stars) => (
          <label
            key={stars}
            className={cn(
              'flex size-11 cursor-pointer items-center justify-center rounded-lg md:size-9',
              'has-focus-visible:outline-2 has-focus-visible:outline-action',
              disabled && 'cursor-default opacity-60',
            )}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse' && !disabled) setPreview(stars)
            }}
          >
            <input
              type="radio"
              name={name}
              value={stars}
              checked={stars === value}
              data-testid={testId === undefined ? undefined : `${testId}-${String(stars)}`}
              onChange={() => {
                onValueChange(stars)
              }}
              onClick={() => {
                /* A click on the radio already checked fires no change. */
                if (stars === value && onClear !== undefined) onClear()
              }}
              className="sr-only"
            />
            <span className="sr-only">{intl.formatMessage({ id: 'rating.value' }, { stars })}</span>
            <Star
              aria-hidden="true"
              className={cn(
                'size-7 md:size-6',
                stars <= shown ? 'fill-action text-action' : 'text-text-muted',
              )}
            />
          </label>
        ))}
        <span aria-hidden="true" className="ms-2 min-w-8 text-sm text-text-muted tabular-nums">
          {value === undefined
            ? null
            : intl.formatMessage({ id: 'rating.short' }, { stars: value })}
        </span>
      </div>
    </fieldset>
  )
}
