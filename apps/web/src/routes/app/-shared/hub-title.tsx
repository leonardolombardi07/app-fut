import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'

/* A finger gets the 44px it needs without the title's row growing. */
const coarse =
  'relative pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:inset-x-0'

/**
 * A hub's name, cut to fit its row. Cut short, it is a button that opens it
 * to its full text and closes it again (tap, click or keyboard); whole, it is
 * plain text. Only the cut state is measured: an open name always fits, and
 * must still close.
 */
export function HubTitle({
  text,
  cut,
  className,
  testId,
}: {
  text: string
  /** One line (`truncate`) or two (`line-clamp-2`). */
  cut: 'line' | 'lines'
  /** The heading's own: its place in the title grid and its type. */
  className: string
  testId: string
}) {
  const intl = useIntl()
  const hint = useId()
  const ref = useRef<HTMLSpanElement>(null)
  const [overflows, setOverflows] = useState(false)
  const [open, setOpen] = useState(false)
  const control = open || overflows
  const clamp = cut === 'line' ? 'truncate' : 'line-clamp-2 break-words'

  useLayoutEffect(() => {
    const element = ref.current
    if (open || element === null) return
    function check(): void {
      if (element === null) return
      setOverflows(
        element.scrollWidth > element.clientWidth + 1 ||
          element.scrollHeight > element.clientHeight + 1,
      )
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
    /* `control` moves the text into or out of the button: a new element to watch. */
  }, [text, open, control])

  return (
    <>
      <h1 className={cn('min-w-0', className)} data-testid={testId}>
        {control ? (
          <button
            type="button"
            aria-expanded={open}
            aria-describedby={hint}
            data-testid={`${testId}-toggle`}
            className={cn(
              'block w-full min-w-0 cursor-pointer rounded-sm text-left uppercase focus-visible:outline-2 focus-visible:outline-action',
              coarse,
            )}
            onClick={() => {
              setOpen(!open)
            }}
          >
            <span ref={ref} className={cn('block', open ? 'break-words' : clamp)}>
              {text}
            </span>
          </button>
        ) : (
          <span ref={ref} className={cn('block', clamp)}>
            {text}
          </span>
        )}
      </h1>
      {/* Apart from the heading, so the name it announces is the name alone. */}
      {control ? (
        <span id={hint} className="sr-only">
          {intl.formatMessage({ id: open ? 'hub.title.close' : 'hub.title.open' })}
        </span>
      ) : null}
    </>
  )
}
