import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { space } from '@/lib/punctuation'

type Look = 'chip' | 'plain'

/*
 * Where it sits decides what it may do, never a guess from the page:
 * - left out: it is its own control. Hover or focus shows the full name, a
 *   tap shows it on touch (a tooltip alone never opens there).
 * - `control`: inside something already pressed, dragged or opened (a row
 *   that is a link, a card, a pitch spot, a filter chip). It is no control of
 *   its own, so a tap still reaches what holds it; a mouse resting on it still
 *   shows the name, and the full name is hidden text inside, so the holder's
 *   accessible name says it.
 * - `explained`: the full name is already in sight beside it, or a card of
 *   the holder says it (and a tooltip there would stack on the holder's):
 *   only the short form, read as it is shown.
 */
type Within = 'control' | 'explained'

const looks = {
  chip: 'rounded-full bg-position px-2 font-bold text-on-position',
  plain: '',
} as const satisfies Record<Look, string>

const sizes = {
  sm: 'text-xs leading-5',
  md: 'text-sm leading-6',
} as const

function Popup({ children }: { children: ReactNode }) {
  return (
    <BaseTooltip.Portal>
      <BaseTooltip.Positioner side="top" sideOffset={8} collisionPadding={8} className="z-50">
        <BaseTooltip.Popup className="max-w-xs rounded-md bg-action px-2 py-1 text-xs font-medium text-on-action">
          {children}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  )
}

/**
 * A short form (a position's "MC") that says its full name ("Meio-campista")
 * on hover, focus or tap. Its accessible name holds both.
 */
export function AbbreviationChip({
  short,
  name,
  look = 'chip',
  size = 'md',
  within,
  className,
  testId,
}: {
  short: string
  name: string
  look?: Look
  /** Only for the `chip` look: `plain` takes the type around it. */
  size?: keyof typeof sizes
  within?: Within | undefined
  className?: string
  testId?: string
}) {
  const style = cn(look === 'chip' && sizes[size], looks[look], className)
  if (within === 'explained') {
    return (
      <span className={style} data-testid={testId}>
        {short}
      </span>
    )
  }
  if (within === 'control') {
    return (
      <BaseTooltip.Root>
        <BaseTooltip.Trigger
          render={
            <span className={style} data-testid={testId}>
              {short}
              <span className="sr-only">
                {space}
                {name}
              </span>
            </span>
          }
        />
        <Popup>{name}</Popup>
      </BaseTooltip.Root>
    )
  }
  return <Pressable short={short} name={name} className={style} testId={testId} />
}

function Pressable({
  short,
  name,
  className,
  testId,
}: {
  short: string
  name: string
  className: string
  testId: string | undefined
}) {
  const [open, setOpen] = useState(false)
  /* A finger has no hover: its tap opens and closes the name, and nothing else does. */
  const touch = useRef(false)
  return (
    <BaseTooltip.Root
      open={open}
      onOpenChange={(next, details) => {
        const byTrigger =
          details.reason === 'trigger-press' ||
          details.reason === 'trigger-hover' ||
          details.reason === 'trigger-focus'
        if (touch.current && byTrigger) return
        setOpen(next)
      }}
    >
      <BaseTooltip.Trigger
        render={
          <button
            type="button"
            data-testid={testId}
            className={cn(
              /* The hit area reaches past the letters, toward a finger's size. */
              'relative cursor-help after:absolute after:-inset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
              className,
            )}
            onPointerDown={(event) => {
              touch.current = event.pointerType !== 'mouse'
            }}
            onClick={() => {
              if (touch.current) setOpen((shown) => !shown)
            }}
            /* So the next focus from a keyboard opens it again. */
            onBlur={() => {
              touch.current = false
              setOpen(false)
            }}
          >
            {short}
            <span className="sr-only">
              {space}
              {name}
            </span>
          </button>
        }
      />
      <Popup>{name}</Popup>
    </BaseTooltip.Root>
  )
}
